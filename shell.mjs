// What the Android app is made of besides the page. While this stays the same, an update is only a page.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const parts = ['android/AndroidManifest.xml', 'build-apk.mjs', ...['android/java', 'android/res'].flatMap(dir => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile()).map(f => join(f.parentPath, f.name).replaceAll('\\', '/')))].sort();
const hash = createHash('sha256');
for (const f of parts) hash.update(f + '\n' + readFileSync(f, 'utf8').replaceAll('\r\n', '\n') + '\n');
export const shell = hash.digest('hex').slice(0, 16);

export const jdk = [process.env.GRAPHITE_JDK, 'C:/Program Files/Android/Android Studio/jbr', process.env.JAVA_HOME].find(p => p && existsSync(p));
// The key that signs the app and its updates. It is kept outside the project, next to the server's data.
export const signing = resolve(process.env.GRAPHITE_SIGNING || join(homedir(), 'Graphite', 'signing'));
