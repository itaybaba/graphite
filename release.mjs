// Makes a release that installed Android apps update themselves from: dist/release. Run `npm run release`, and with
// `-- --publish notes.md` it also goes to GitHub, where the apps look. The version is the one in package.json.
//
// The apps look in two places. The page that runs in them looks at the branch `updates` (src/updater.js), which holds only
// the newest page and a signed note about it. The app around the page looks at the last release, less often (Updater.java).
//
// The page is always new. The APK is made again only when the shell around the page changed (shell.mjs); otherwise the
// one of the last release goes along unchanged, so a phone only fetches the page.
//
// `--again` replaces the files of the version that is out now, for a change that keeps its number.
// `--tag <name>` names the release differently when the usual tag is taken.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { jdk, shell, signing } from './shell.mjs';
import { news } from './src/news.js';
import { isNewer } from './src/release.js';
import { version } from './version.mjs';

// The repository's first name, on purpose: it is now called graphite-calorie-tracker on GitHub, which still answers
// to this one, and the copies of Graphite that are out know no other (src/updater.js).
const REPO = 'itaybaba/graphite', releases = process.env.GRAPHITE_RELEASES || `https://github.com/${REPO}/releases`;
const named = process.argv.indexOf('--tag');
const out = resolve('dist/release'), tag = named > 0 ? process.argv[named + 1] : 'v' + version;
const sum = bytes => createHash('sha256').update(bytes).digest('hex');
const get = async url => { const r = await fetch(url); if (r.status === 404) return null; if (!r.ok) throw new Error(`${r.status} for ${url}`); return Buffer.from(await r.arrayBuffer()); };

const note = await get(`${releases}/latest/download/update.json`), last = note && JSON.parse(JSON.parse(note).data);
const again = process.argv.includes('--again');
if (again ? last?.version !== version : last?.version === version) throw new Error(again ? `${version} is not the last release.` : `${version} is already released. Raise the version in package.json.`);
// The letter of the entry in src/news.js tells releases of one version apart. Phones take only what is newer by it.
const release = JSON.parse(readFileSync('package.json', 'utf8')).version + /[a-z]?$/.exec(news[0][0])[0];
if (last?.release && !isNewer(release, last.release)) throw new Error(`${release} is not newer than ${last.release}, which is out. Give its entry in src/news.js another letter.`);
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
const data = JSON.stringify({ tag, version, release, news: news.slice(0, 12), page: { build: /<meta name="graphite-build" content="([^"]*)">/.exec(html)[1], built, needs: apk.code, file, sha256: sum(page), html: sum(html) }, apk });
writeFileSync(join(out, 'data'), data);
const sign = execFileSync(join(jdk, 'bin', 'java'), ['android/Sign.java', join(signing, 'graphite.jks'), join(signing, 'password.txt'), join(out, 'data')], { encoding: 'utf8' });
rmSync(join(out, 'data'));
writeFileSync(join(out, 'update.json'), JSON.stringify({ data, sign }));
copyFileSync('dist/index.html', join(out, 'page.html'));
console.log(`${tag}: ${last?.apk.shell === shell ? 'only the page is new (' + Math.round(page.length / 1024) + ' KB), the APK stays ' + apk.version : 'a new APK'}\n  ${out}`);

const at = process.argv.indexOf('--publish');
// The branch the page looks at. It has one commit without a past, replaced each time, so old pages do not pile up in the
// repository. It goes first: should the release fail after it, all of this can simply be run again.
if (at > 0) {
  const remote = process.env.GRAPHITE_REMOTE || `https://github.com/${REPO}.git`, who = { GIT_AUTHOR_NAME: 'itaybaba', GIT_AUTHOR_EMAIL: '215677502+itaybaba@users.noreply.github.com' };
  const git = (args, input) => execFileSync('git', ['-c', 'safe.directory=*', '-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', ...args],
    { input, encoding: 'utf8', env: { ...process.env, ...who, GIT_COMMITTER_NAME: who.GIT_AUTHOR_NAME, GIT_COMMITTER_EMAIL: who.GIT_AUTHOR_EMAIL } }).trim();
  const tree = git(['mktree'], ['page.html', 'update.json'].map(f => `100644 blob ${git(['hash-object', '-w', '--no-filters', join(out, f)])}\t${f}\n`).join(''));
  const commit = git(['commit-tree', tree, '-m', `Graphite ${version}, for the apps that update themselves`]);
  git(['push', '--force', remote, `${commit}:refs/heads/updates`]);
  if (!git(['ls-remote', remote, 'refs/heads/updates']).startsWith(commit)) throw new Error('The branch `updates` does not have the new page.');
  // What phones get from there has to be exactly this. It can take GitHub a moment.
  const same = async f => (await get(`https://raw.githubusercontent.com/${REPO}/${commit}/${f}`))?.equals(readFileSync(join(out, f)));
  if (!process.env.GRAPHITE_REMOTE) for (const f of ['page.html', 'update.json']) {
    for (let left = 6; await new Promise(r => setTimeout(r, 2000)), !await same(f);) if (!--left) throw new Error(`${f} on the branch \`updates\` is not the one that was made.`);
  }
  console.log(`Phones find it now: updates is at ${commit}.`);
}

const gh = (...args) => console.log(execFileSync('gh', ['release', ...args, '-R', REPO], { encoding: 'utf8' }));
if (at > 0 && again) {
  // update.json goes last: it names the other two, which have to be there by then.
  gh('upload', tag, '--clobber', ...[file, apk.file].map(f => join(out, f)));
  gh('upload', tag, '--clobber', join(out, 'update.json'));
  gh('edit', tag, '--notes-file', process.argv[at + 1]);
} else if (at > 0) gh('create', tag, '--latest', '--title', 'Graphite ' + version, '--notes-file', process.argv[at + 1], ...['update.json', file, apk.file].map(f => join(out, f)));
