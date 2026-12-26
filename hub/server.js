#!/usr/bin/env node
// The Graphite server. One small program on your own computer that
//   - serves the app, and tells an open app when a newer version of it is here,
//   - keeps a copy of everything the app saves, so the app and an assistant work on the same data,
//   - is an MCP server, at /mcp and (with --stdio) on standard input and output.
// It listens on this computer only, unless it is started with --lan.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir, networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createInterface } from 'node:readline';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { makeHub } from './core.js';
import { instructions, tools } from './tools.js';

// The version is the one in package.json. The build writes it into dist/graphite-hub.mjs, which runs away from that file.
export const VERSION = typeof HUB_VERSION !== 'undefined' ? HUB_VERSION : JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
export const PORT = 4190;
const here = dirname(fileURLToPath(import.meta.url));
const LOOP = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const ownAddresses = () => Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export async function startServer({ port = PORT, dataDir = join(homedir(), 'Graphite'), appFile = '', lan = false, log = () => {} } = {}) {
  mkdirSync(dataDir, { recursive: true });
  const hub = makeHub({ file: join(dataDir, 'data.json'), log });
  let key = '';
  if (lan) { const f = join(dataDir, 'key.txt'); if (!existsSync(f)) writeFileSync(f, randomBytes(18).toString('base64url')); key = readFileSync(f, 'utf8').trim(); }

  // ---------- the app ----------
  // The page is read again whenever its file changes, so putting a new build in place is all an update takes.
  const file = appFile || [join(here, 'index.html'), join(here, '..', 'dist', 'index.html')].find(existsSync) || join(here, 'index.html');
  let page = null, build = '', seen = -1;
  function readApp() {
    let m = 0; try { m = statSync(file).mtimeMs; } catch { /* not there */ }
    if (m === seen) return; seen = m;
    try {
      const html = readFileSync(file, 'utf8'), id = /<meta name="graphite-build" content="([^"]*)">/.exec(html)?.[1] || String(m);
      // The mark that tells the app it has a server to talk to.
      page = Buffer.from(html.replace('<meta name="graphite-build"', '<meta name="graphite-hub" content="1">\n<meta name="graphite-build"')); const changed = build && build !== id; build = id;
      if (changed) { log(`A new version of the app is in place (${id}).`); answer(); }
    } catch { page = null; }
  }
  readApp(); const watching = setInterval(readApp, 2000); watching.unref();

  // ---------- the app's copy of the data ----------
  // A request waits here until there is something newer than what the app already has.
  const waiting = new Set();
  const state = (since, theirs) => JSON.stringify({ epoch: hub.store.epoch, rev: hub.store.rev, build, built: Math.round(seen), docs: hub.store.since(theirs && theirs !== hub.store.epoch ? 0 : since) });
  function answer(all) { for (const w of [...waiting]) if (all || w.build !== build || hub.store.rev > w.since || w.epoch !== hub.store.epoch) { waiting.delete(w); clearTimeout(w.timer); json(w.res, 200, state(w.since, w.epoch)); } }
  hub.store.watch(() => answer());

  const json = (res, code, body) => { if (res.writableEnded) return; const text = typeof body === 'string' ? body : JSON.stringify(body); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(text); };
  const read = (req, max = 64 << 20) => new Promise((ok, no) => { const parts = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { no(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else parts.push(c); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8') || 'null')); } catch { no(Object.assign(new Error('not JSON'), { code: 400 })); } }); req.on('error', no); });

  // ---------- MCP ----------
  const ctx = { food: hub.food, work: hub.work, setFood: hub.setFood, setWork: hub.setWork, backup(name, text) { const dir = join(dataDir, 'backups'); mkdirSync(dir, { recursive: true }); 
    // Never over an earlier one.
    for (let i = 1; ; i++) { const f = join(dir, i > 1 ? name.replace(/(\.\w+)$/, `-${i}$1`) : name); try { writeFileSync(f, text, { flag: 'wx' }); return f; } catch (e) { if (e.code !== 'EEXIST') throw e; } } } };
  async function call(tool, args) {
    try { await hub.ready(); const out = tool.run(ctx, args || {}), warning = tool.kind === 'read' ? '' : await hub.settle(); return { content: [{ type: 'text', text: JSON.stringify(warning ? { ...out, warning } : out) }] }; }
    catch (e) { if (!e.told) log(e.stack || String(e)); return { isError: true, content: [{ type: 'text', text: e.told ? e.message : `Graphite could not do that (${e.message}).` }] }; }
  }
  // Each request stands alone: no sessions to lose when the server or the assistant restarts.
  async function mcp(req, res, body) {
    const server = new McpServer({ name: 'graphite', title: 'Graphite', version: VERSION }, { instructions });
    for (const t of tools) server.registerTool(t.name, { title: t.title, description: t.description, inputSchema: t.input, annotations: { title: t.title, readOnlyHint: t.kind === 'read', destructiveHint: t.kind === 'delete', idempotentHint: t.kind === 'read', openWorldHint: false } }, args => call(t, args));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    await server.connect(transport); await transport.handleRequest(req, res, body);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x'), path = url.pathname, local = LOOP.has(req.socket.remoteAddress), name = String(req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
      // Only this server's own names. A page on another site that points its name at this computer gets nothing.
      if (!['127.0.0.1', 'localhost', '::1', ...(lan ? ownAddresses() : [])].includes(name)) return json(res, 403, { error: 'This address is not allowed.' });
      if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
        readApp(); if (!page) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('The Graphite app file is missing next to the server.'); }
        const tag = `"${build}"`, head = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ETag: tag, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
        if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
        res.writeHead(200, head); return res.end(page);
      }
      if (req.method === 'GET' && path === '/api/health') return json(res, 200, { ok: true, name: 'graphite', version: VERSION, build, pid: process.pid });
      if (path !== '/mcp' && !path.startsWith('/api/')) return json(res, 404, { error: 'Not found.' });
      // A web page may only talk to the server it came from.
      if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return json(res, 403, { error: 'This origin is not allowed.' });
      // From another device, the key is needed.
      if (!local && !same(key, /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1] || req.headers['x-graphite-key'] || '')) return json(res, 401, { error: 'The key is missing or wrong.' });
      if (path === '/api/sync' && req.method === 'GET') {
        const since = Math.max(0, +url.searchParams.get('since') || 0), epoch = url.searchParams.get('epoch') || '', wait = Math.min(55, Math.max(0, +url.searchParams.get('wait') || 0));
        if (!wait || hub.store.rev > since || (epoch && epoch !== hub.store.epoch)) return json(res, 200, state(since, epoch));
        const w = { res, since, epoch, build, timer: setTimeout(() => { waiting.delete(w); json(res, 200, state(since, epoch)); }, wait * 1000) }; waiting.add(w);
        return void req.on('close', () => { waiting.delete(w); clearTimeout(w.timer); });
      }
      if (path === '/api/sync' && req.method === 'POST') {
        if (!/application\/json/i.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'Send JSON.' });
        const body = await read(req); if (!Array.isArray(body?.docs)) return json(res, 400, { error: 'docs is missing.' });
        let docs = body.docs.filter(d => Array.isArray(d) && d.length === 2);
        // A running workout is changed on both sides. An app that has not seen the newest version of it gets that first, and puts the two together.
        const unseen = Number.isFinite(body.rev) && (body.epoch !== hub.store.epoch || hub.store.since(body.rev)['state/run']), stale = unseen ? docs.filter(d => d[0] === 'state/run').map(d => d[0]) : [];
        if (stale.length) docs = docs.filter(d => d[0] !== 'state/run');
        hub.store.merge(docs); await hub.store.saved();
        return json(res, 200, { rev: hub.store.rev, ...(stale.length && { stale }) });
      }
      if (path === '/mcp') {
        if (req.method !== 'POST') { res.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null })); }
        return await mcp(req, res, await read(req, 8 << 20));
      }
      json(res, 404, { error: 'Not found.' });
    } catch (e) { const known = Number.isInteger(e.code); if (!known) log(e.stack || String(e)); if (!res.headersSent) json(res, known ? e.code : 500, { error: known ? e.message : 'Something went wrong in the Graphite server.' }); else res.end(); }
  });
  server.keepAliveTimeout = 65000;
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', ok); });
  const at = server.address().port;
  return {
    hub, key, port: at, url: `http://127.0.0.1:${at}/`, dataDir, appFile: file,
    phone: lan ? ownAddresses().map(a => `http://${a}:${at}/#key=${key}`) : [],
    async close() { clearInterval(watching); answer(true); hub.stop(); server.closeAllConnections?.(); await new Promise(r => server.close(r)); }
  };
}

// ---------- started as a program ----------
const healthy = async port => { try { const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) }); return (await r.json()).name === 'graphite'; } catch { return false; } };

// For assistants that start an MCP server as a program and talk to it over standard input and output (Claude Desktop does).
// It passes every message on to the running server, and starts that server first if it is not running.
async function stdio(opts, args) {
  const url = `http://127.0.0.1:${opts.port}/mcp`, say = text => process.stderr.write(text + '\n'); let version = '';
  async function ensure() {
    if (await healthy(opts.port)) return true;
    spawn(process.execPath, [fileURLToPath(import.meta.url), ...args.filter(a => a !== '--stdio')], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 250)); if (await healthy(opts.port)) return true; }
    say('The Graphite server did not start.'); return false;
  }
  await ensure();
  const out = m => process.stdout.write(JSON.stringify(m) + '\n');
  async function pass(line, again = true) {
    let msg; try { msg = JSON.parse(line); } catch { return; }
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(version && msg.method !== 'initialize' && { 'MCP-Protocol-Version': version }) }, body: line });
      if (r.status === 202 || r.status === 204) return;
      const text = await r.text(), list = /event-stream/.test(r.headers.get('content-type') || '') ? text.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => JSON.parse(l.slice(5))) : [JSON.parse(text)];
      for (const m of list.flat()) { if (m?.result?.protocolVersion) version = m.result.protocolVersion; out(m); }
    } catch (e) {
      if (again && await ensure()) return pass(line, false);
      if (msg && msg.id !== undefined && msg.method) out({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: 'The Graphite server is not answering. Start it again and retry.' } });
    }
  }
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity }); let open = 0, ended = false;
  const done = () => { if (ended && !open) process.exit(0); };
  rl.on('line', line => { if (!line.trim()) return; open++; pass(line).finally(() => { open--; done(); }); });
  rl.on('close', () => { ended = true; done(); });
}

async function main() {
  const args = process.argv.slice(2), value = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  if (args.includes('--help') || args.includes('-h')) return console.log('Graphite server\n\n  node graphite-hub.mjs            start it (this computer only)\n  node graphite-hub.mjs --lan      also let other devices on your network in, with a key\n  node graphite-hub.mjs --stdio    MCP over standard input and output, for assistants that start a program\n\n  --port 4190   --data <folder, default ~/Graphite>   --app <index.html>');
  const opts = { port: +(value('--port') || process.env.GRAPHITE_PORT || PORT), dataDir: resolve(value('--data') || process.env.GRAPHITE_DATA || join(homedir(), 'Graphite')), appFile: value('--app') ? resolve(value('--app')) : '', lan: args.includes('--lan') };
  if (args.includes('--stdio')) return stdio(opts, args);
  try {
    const s = await startServer({ ...opts, log: text => console.error(text) });
    console.log(`Graphite is running.\n  App   ${s.url}\n  MCP   ${s.url}mcp\n  Data  ${join(s.dataDir, 'data.json')}`);
    for (const p of s.phone) console.log(`  Phone ${p}`);
    const stop = () => { s.hub.stop(); process.exit(0); }; process.on('SIGINT', stop); process.on('SIGTERM', stop); process.on('SIGHUP', stop);
  } catch (e) {
    if (e.code === 'EADDRINUSE' && await healthy(opts.port)) return console.log(`Graphite is already running at http://127.0.0.1:${opts.port}/`);
    console.error(e.code === 'EADDRINUSE' ? `Port ${opts.port} is taken by another program. Start with --port and another number.` : e.stack || String(e)); process.exit(1);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
