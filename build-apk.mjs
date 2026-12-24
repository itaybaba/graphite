// Builds the Android app: dist/Graphite-<version>.apk. Run `node build-apk.mjs` (add --debug for a build the page of which can be
// inspected from a computer). It needs the Android SDK (platform 35 and build-tools) and a JDK, nothing else: the app is
// one small screen around the page, so the SDK's own tools build it in a few seconds without Gradle.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { jdk, shell, signing } from './shell.mjs';
import { version } from './version.mjs';

const debug = process.argv.includes('--debug');
const first = (...paths) => paths.find(p => p && existsSync(p));
const sdk = first(process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), 'Android', 'Sdk'), join(homedir(), 'AppData', 'Local', 'Android', 'Sdk'));
if (!sdk || !jdk) throw new Error('The Android SDK or a JDK was not found. Set ANDROID_HOME and JAVA_HOME.');
const tools = join(sdk, 'build-tools', readdirSync(join(sdk, 'build-tools')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop());
const platform = join(sdk, 'platforms', 'android-35', 'android.jar');
const exe = name => name + (process.platform === 'win32' ? '.exe' : '');
const java = join(jdk, 'bin', exe('java')), javac = join(jdk, 'bin', exe('javac')), keytool = join(jdk, 'bin', exe('keytool'));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', ...opts });
const files = (dir, end) => readdirSync(dir, { recursive: true }).map(f => join(dir, String(f))).filter(f => f.endsWith(end));

// The page first. The app carries exactly the file that `npm run build` makes.
run(process.execPath, ['build.mjs']);
const html = readFileSync('dist/index.html', 'utf8'), page = /<meta name="graphite-build" content="([^"]*)">/.exec(html)[1];
const now = Date.now();
// Android installs an update only over a lower number. Minutes since 2026 always grows.
const code = Math.floor((now - Date.UTC(2026, 0, 1)) / 60000);

const out = resolve('android/build');
rmSync(out, { recursive: true, force: true });
for (const d of ['assets', 'gen/app/graphite/tracker', 'classes', 'dex']) mkdirSync(join(out, d), { recursive: true });
cpSync('dist/index.html', join(out, 'assets/index.html'));
// When this app was built, so the app can tell whether a page from GitHub or the server is newer than the one inside it.
writeFileSync(join(out, 'gen/app/graphite/tracker/BuildInfo.java'),
  `package app.graphite.tracker;\n\nfinal class BuildInfo {\n    static final long BUILT = ${now}L;\n    static final int VERSION_CODE = ${code};\n    static final String PAGE = "${page}";\n}\n`);

// Resources and the manifest. The name under the icon carries the version.
cpSync('android/res', join(out, 'res'), { recursive: true });
const names = join(out, 'res/values/values.xml'), plain = '<string name="app_name">Graphite</string>', xml = readFileSync(names, 'utf8');
if (!xml.includes(plain)) throw new Error('The app name was not found in values.xml.');
writeFileSync(names, xml.replace(plain, `<string name="app_name">Graphite ${version}</string>`));
run(join(tools, exe('aapt2')), ['compile', '--dir', join(out, 'res'), '-o', join(out, 'res.zip')]);
run(join(tools, exe('aapt2')), ['link', '-o', join(out, 'base.apk'), '-I', platform, '--manifest', 'android/AndroidManifest.xml', '-A', join(out, 'assets'), '--java', join(out, 'gen'),
  '--min-sdk-version', '26', '--target-sdk-version', '35', '--version-code', String(code), '--version-name', `${version} (${page})`, '-0', 'html', ...(debug ? ['--debug-mode'] : []), join(out, 'res.zip')]);
// The code.
run(javac, ['-source', '17', '-target', '17', '-Xlint:-options', '-encoding', 'UTF-8', '-classpath', platform, '-d', join(out, 'classes'), ...files('android/java', '.java'), ...files(join(out, 'gen'), '.java')]);
run(java, ['-cp', join(tools, 'lib', 'd8.jar'), 'com.android.tools.r8.D8', debug ? '--debug' : '--release', '--lib', platform, '--min-api', '26', '--output', join(out, 'dex'), ...files(join(out, 'classes'), '.class')]);
run(join(tools, exe('aapt')), ['add', join('..', 'base.apk'), 'classes.dex'], { cwd: join(out, 'dex') });
run(join(tools, exe('zipalign')), ['-f', '4', join(out, 'base.apk'), join(out, 'aligned.apk')]);

// The signature. Android installs an update only when it is signed with the same key as the app already on the phone,
// so the key is made once and kept outside the project, next to the server's data. Losing it means the next version
// cannot be installed over the old one.
const store = join(signing, 'graphite.jks'), pass = join(signing, 'password.txt');
if (!existsSync(store)) {
  mkdirSync(signing, { recursive: true });
  writeFileSync(pass, randomBytes(24).toString('base64url'));
  run(keytool, ['-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-storepass:file', pass, '-alias', 'graphite', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=Graphite']);
  console.log('Made a signing key in ' + signing + '. Keep this folder.');
}
const apk = resolve('dist', `Graphite-${version}${debug ? '-debug' : ''}.apk`);
run(java, ['-jar', join(tools, 'lib', 'apksigner.jar'), 'sign', '--ks', store, '--ks-pass', 'file:' + pass, '--ks-key-alias', 'graphite', '--out', apk, join(out, 'aligned.apk')]);
run(java, ['-jar', join(tools, 'lib', 'apksigner.jar'), 'verify', apk]);
rmSync(apk + '.idsig', { force: true });
// What release.mjs has to know about it.
if (!debug) writeFileSync('dist/apk.json', JSON.stringify({ file: basename(apk), code, built: now, shell }));
console.log(`${apk}\n  version ${version} (${page}), code ${code}${debug ? ', debug' : ''}`);
