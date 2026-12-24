// Makes a release that installed Android apps update themselves from: dist/release. Run `npm run release`, and with
// `-- --publish notes.md` it also goes to GitHub, where the apps look. The version is the one in package.json.
//
// The page is always new. The APK is made again only when the shell around the page changed (shell.mjs); otherwise the
// one of the last release goes along unchanged, so a phone only fetches the page.
//
// `--again` replaces the files of the version that is out now, for a change that keeps its number.
// `--tag v0.33b` names the release differently when the usual tag is taken.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { jdk, shell, signing } from './shell.mjs';
import { version } from './version.mjs';

const REPO = 'itaybaba/graphite', releases = process.env.GRAPHITE_RELEASES || `https://github.com/${REPO}/releases`;
const named = process.argv.indexOf('--tag');
const out = resolve('dist/release'), tag = named > 0 ? process.argv[named + 1] : 'v' + version;
const sum = bytes => createHash('sha256').update(bytes).digest('hex');
const get = async url => { const r = await fetch(url); if (r.status === 404) return null; if (!r.ok) throw new Error(`${r.status} for ${url}`); return Buffer.from(await r.arrayBuffer()); };

const note = await get(`${releases}/latest/download/update.json`), last = note && JSON.parse(JSON.parse(note).data);
const again = process.argv.includes('--again');
if (again ? last?.version !== version : last?.version === version) throw new Error(again ? `${version} is not the last release.` : `${version} is already released. Raise the version in package.json and in hub/server.js.`);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

let apk, built = Date.now();
if (last?.apk.shell === shell) {
  execFileSync(process.execPath, ['build.mjs'], { stdio: 'inherit' });
  apk = last.apk;
  const bytes = await get(`${releases}/download/${last.tag}/${apk.file}`);
  if (!bytes || sum(bytes) !== apk.sha256) throw new Error('The APK of the last release could not be fetched.');
  writeFileSync(join(out, apk.file), bytes);
} else {
  execFileSync(process.execPath, ['build-apk.mjs'], { stdio: 'inherit' });
  const made = JSON.parse(readFileSync('dist/apk.json', 'utf8')), bytes = readFileSync(join('dist', made.file));
  apk = { code: made.code, version, file: made.file, sha256: sum(bytes), shell }; built = made.built;
  writeFileSync(join(out, apk.file), bytes);
}
const html = readFileSync('dist/index.html'), page = gzipSync(html, { level: 9 }), file = 'graphite-page.html.gz';
writeFileSync(join(out, file), page);
const data = JSON.stringify({ tag, version, page: { build: /<meta name="graphite-build" content="([^"]*)">/.exec(html)[1], built, needs: apk.code, file, sha256: sum(page) }, apk });
writeFileSync(join(out, 'data'), data);
const sign = execFileSync(join(jdk, 'bin', 'java'), ['android/Sign.java', join(signing, 'graphite.jks'), join(signing, 'password.txt'), join(out, 'data')], { encoding: 'utf8' });
rmSync(join(out, 'data'));
writeFileSync(join(out, 'update.json'), JSON.stringify({ data, sign }));
console.log(`${tag}: ${last?.apk.shell === shell ? 'only the page is new (' + Math.round(page.length / 1024) + ' KB), the APK stays ' + apk.version : 'a new APK'}\n  ${out}`);

const at = process.argv.indexOf('--publish');
const gh = (...args) => console.log(execFileSync('gh', ['release', ...args, '-R', REPO], { encoding: 'utf8' }));
if (at > 0 && again) {
  // update.json goes last: it names the other two, which have to be there by then.
  gh('upload', tag, '--clobber', ...[file, apk.file].map(f => join(out, f)));
  gh('upload', tag, '--clobber', join(out, 'update.json'));
  gh('edit', tag, '--notes-file', process.argv[at + 1]);
} else if (at > 0) gh('create', tag, '--latest', '--title', 'Graphite ' + version, '--notes-file', process.argv[at + 1], ...['update.json', file, apk.file].map(f => join(out, f)));
