// The version, from package.json, written the way it is shown: 0.2.8 there is 0.28 in the app, and 0.3.0 is 0.3.
import {readFileSync} from 'node:fs';
export const shown = v => v.replace(/^(\d+\.\d+)\.(\d+)$/, (_, main, small) => +small ? main+small : main);
export const version = shown(JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')).version);
