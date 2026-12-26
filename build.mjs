import {build, transform} from 'esbuild';
import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {version} from './version.mjs';
import {isNewer, updating} from './src/release.js';
import {news} from './src/news.js';

// Keep the preview portable. All UI, fonts and scripts travel in one HTML file.
const source = async file => readFile(file, 'utf8');
// A theme is written with nested rules, which older phones cannot read. Here they are written out one by one.
const flat = async file => (await transform(await source(file),{loader:'css',minify:true,target:['chrome100','safari16']})).code;
const themes = {name:'themes', setup(b) { b.onLoad({filter:/workout[\\/]highlighter\.css$/}, async args=>({contents:await flat(args.path),loader:'text'})); }};
// The exercise steps leave the code and travel as plain text in the page, so starting the app never has to read them.
let steps = [];
const lean = {name:'lean-exercises', setup(b) {
  b.onLoad({filter:/workout[\\/]exercises\.js$/}, async args=>{
    const {EX} = await import(pathToFileURL(args.path).href);
    steps = EX.map(e=>e[6]);
    return {contents:'export const EX = JSON.parse('+JSON.stringify(JSON.stringify(EX.map(e=>e.slice(0,6))))+');', loader:'js'};
  });
}};
const output = await build({
  plugins: [lean,themes],
  entryPoints: ['src/main.jsx'], jsx: 'automatic', bundle: true, minify: true,
  loader: {'.css':'text'}, write: false, target: ['chrome100','safari16'], legalComments: 'none',
  define: {'process.env.NODE_ENV': '"production"', APP_VERSION: JSON.stringify(version)}
});
const font = await readFile('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2');
const rubik = {LATIN:await readFile('src/fonts/rubik-latin.woff2','base64'),HEBREW:await readFile('src/fonts/rubik-hebrew.woff2','base64')};
const css = ((await source('src/styles.css'))+(await source('src/home/home.css'))+(await source('src/home/editor.css'))+(await source('src/home/gallery.css'))+(await flat('src/highlighter.css')))
  .replace('INTER_WOFF',font.toString('base64'))
  .replace(/RUBIK_(LATIN|HEBREW)/g,(_,part)=>rubik[part]);
const licenses = await Promise.all(['react','react-dom','scheduler','lucide-react','@fontsource-variable/inter']
  .map(async name => name+'\n'+await source('node_modules/'+name+'/LICENSE')));
licenses.push('react-native-body-highlighter (muscle map shapes)\n'+await source('src/workout/body-LICENSE.txt'));
licenses.push('Rubik (font of the Highlighter theme)\n'+await source('src/fonts/rubik-LICENSE.txt'));
licenses.push('TinyTrain (exercise list)\n'+await source('src/workout/tinytrain-LICENSE.txt'));
// Which release this is: the version in package.json, with the letter of its entry in news.js if it has one (a version
// that was released a second time).
const pkg = JSON.parse(await source('package.json'));
const release = pkg.version+(/[a-z]?$/.exec(news[0][0])[0]);
const handover = (await transform((await source('src/handover.js')).replace('UPDATING(',()=>'('+updating+')(').replace('NEWER(',()=>'('+isNewer+')('),{minify:true,target:['chrome100','safari16']})).code.trim();
const page = id => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">
<meta name="description" content="Graphite is a free, offline calorie and macro tracker and workout log. No account, no ads, no analytics.">
<meta name="theme-color" content="#09090b">
<meta name="color-scheme" content="dark">
<meta name="mobile-web-app-capable" content="yes">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23171719'/%3E%3Cpath d='M17 46a20 20 0 1 1 30 0' fill='none' stroke='white' stroke-width='6' stroke-linecap='round'/%3E%3Ccircle cx='32' cy='33' r='7' fill='%23ff974a'/%3E%3C/svg%3E">
<title>Graphite ${version} · Food</title>
<meta name="graphite-build" content="${id}">
<meta name="graphite-release" content="${release}">
<meta name="graphite-starts" content="1">
<script>try { document.documentElement.dataset.theme = (window.GraphiteNative ? GraphiteNative.get('graphite.theme') : localStorage.getItem('graphite.theme')) || 'graphite' } catch {} // the theme, before anything is drawn (src/theme.js)</script>
<style>${css}</style>
<script>${handover}</script>
<script>document.fonts.load('16px '+(document.documentElement.dataset.theme==='highlighter'?'Rubik':'Inter')) // start on the font now, so the first screen is drawn once, in the right font</script>
</head>
<body><div id="root"></div><script>document.body.insertAdjacentHTML('beforeend',graphiteUpdating())</script><noscript>Turn on JavaScript to open your food log.</noscript>
<script type="application/json" id="graphite-steps">${JSON.stringify(steps).replaceAll('<','\\u003c')}</script>
<script>${output.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>
<!-- ${licenses.join('\n').replaceAll('-->', '-- >')} -->
</body></html>`;
// The build id changes whenever anything in the page does. The app compares it with the server's to know about an update.
const html = page(createHash('sha256').update(page('')).digest('hex').slice(0,12));
await mkdir('dist',{recursive:true});
await writeFile('dist/index.html',html);
// The Graphite server (app, sync and MCP) as one file that runs with plain Node, next to the page it serves.
const hub = await build({
  entryPoints: ['hub/server.js'], bundle: true, minify: true, platform: 'node', format: 'esm', target: 'node20', legalComments: 'none', write: false, metafile: true,
  define: {HUB_VERSION: JSON.stringify(pkg.version)},
  outfile: 'dist/graphite-hub.mjs', banner: {js: "#!/usr/bin/env node\nimport {createRequire as __cr} from 'node:module'; const require = __cr(import.meta.url);"}
});
// The licenses of every package that ended up inside it go along, at the end of the file.
const used = [...new Set(Object.keys(hub.metafile.inputs).map(f=>/^(?:.*\/)?node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(f)?.[0]).filter(Boolean))].sort();
const notices = [];
for (const dir of used) {
  const file = (await readdir(dir)).find(f=>/^licen[sc]e/i.test(f));
  notices.push(dir.replace(/^.*node_modules\//,'').replace(/\/$/,'')+'\n'+(file ? await source(dir+file) : 'License: '+JSON.parse(await source(dir+'package.json')).license));
}
await writeFile('dist/graphite-hub.mjs', hub.outputFiles[0].text.replace(/^#![^\n]*\n(?=#!)/,'')+'\n/*\n'+notices.join('\n\n').replaceAll('*/','* /')+'\n*/\n');
if (process.argv.includes('--serve')) {
  const port = Number(process.env.PORT || 4187);
  createServer(async (req,res) => {
    if (req.url.split('?')[0] !== '/') return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    res.end(await readFile('dist/index.html'));
  }).listen(port,'127.0.0.1',()=>console.log('Graphite ready at http://127.0.0.1:'+port+'/'));
}
