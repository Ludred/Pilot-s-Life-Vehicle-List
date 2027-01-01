#!/usr/bin/env node
// Collects everything the other chat needs from a GTA SA / Project Eagle folder into zips of a size you can upload.
// It only READS the game folder. No npm packages needed, Node 16 or newer.
//
//   node export_vehicles.js "C:\Games\GTA San Andreas" [--ids 30600-30668,411] [--max-mb 150] [--out vehicles_upload]
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const arg = process.argv.slice(2), opt = { out: 'vehicles_upload', 'max-mb': '150', ids: '' }; let root = null;
for (let i = 0; i < arg.length; i++) { if (arg[i].startsWith('--')) { const k = arg[i].slice(2); if (!(k in opt)) die('unknown option ' + arg[i]); opt[k] = arg[++i] || ''; } else root = arg[i]; }
function die(m) { console.error(m); process.exit(1); }
if (!root || !fs.existsSync(root)) die('Usage: node export_vehicles.js "path to the game folder" [--ids 400-611] [--max-mb 150] [--out folder]');
const MAX = Math.max(5, Number(opt['max-mb']) || 150) * 1024 * 1024, OUT = path.resolve(opt.out);

// ---- find files
const imgs = [], loose = new Map(), data = [];
(function walk(d) {
  let L; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of L.sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)) {
    const p = path.join(d, e.name), l = e.name.toLowerCase();
    if (path.resolve(p) === OUT) continue;
    if (e.isDirectory()) { walk(p); continue; }
    if (l.endsWith('.img')) imgs.push(p);
    else if (/\.(dff|txd)$/.test(l)) { if (!loose.has(l)) loose.set(l, []); loose.get(l).push(p); }
    else if (/^(vehicles\.ide|handling\.cfg|carcols\.dat|veh_mods\.ide|carmods\.dat)$/.test(l) || /\.(gxt|fxt)$/.test(l)) data.push(p);
  }
})(root);
const ides = data.filter(p => path.basename(p).toLowerCase() === 'vehicles.ide').sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
if (!ides.length) die('No vehicles.ide found under ' + root);
if (ides.length > 1) console.log('More than one vehicles.ide, using the biggest: ' + ides[0]);

// ---- which vehicles
const want = new Set(), ranges = opt.ids.split(',').filter(Boolean).map(s => { const m = s.trim().match(/^(\d+)(?:-(\d+))?$/); if (!m) die('bad --ids part: ' + s); return [+m[1], +(m[2] || m[1])]; });
const veh = []; let on = false;
for (const line of fs.readFileSync(ides[0], 'latin1').split(/\r?\n/)) {
  const q = line.split('#')[0].trim(); if (/^cars$/i.test(q)) { on = true; continue; } if (/^end$/i.test(q)) { on = false; continue; }
  if (!on || !/^\d/.test(q)) continue;
  const a = q.split(/[,\s]+/), id = +a[0]; if (a.length < 11 || (ranges.length && !ranges.some(r => id >= r[0] && id <= r[1]))) continue;
  veh.push({ id, dff: a[1].toLowerCase() + '.dff', txd: a[2].toLowerCase() + '.txd' });
}
for (const v of veh) { want.add(v.dff); want.add(v.txd); }
if (!veh.length) die('No vehicle in vehicles.ide matches --ids ' + opt.ids);

// ---- where they are (loose files win over archives, like with modloader; among archives the last one wins)
const src = new Map(), dup = [];
for (const p of imgs) {
  const f = fs.openSync(p, 'r'), h = Buffer.alloc(8); fs.readSync(f, h, 0, 8, 0);
  if (h.toString('latin1', 0, 4) !== 'VER2') { console.log('skipped (not a VER2 archive): ' + p); fs.closeSync(f); continue; }
  const n = h.readUInt32LE(4), d = Buffer.alloc(32 * n); fs.readSync(f, d, 0, d.length, 8); let c = 0;
  for (let i = 0; i < n; i++) {
    const o = 32 * i, nm = d.toString('latin1', o + 8, o + 32).split('\0')[0].toLowerCase(); if (!want.has(nm)) continue;
    if (src.has(nm)) dup.push(nm + ': ' + path.basename(src.get(nm).p) + ' -> ' + path.basename(p));
    src.set(nm, { p, pos: d.readUInt32LE(o) * 2048, len: (d.readUInt16LE(o + 4) || d.readUInt16LE(o + 6)) * 2048 }); c++;
  }
  fs.closeSync(f); if (c) console.log(String(c).padStart(5) + ' files in ' + path.relative(root, p));
}
for (const nm of want) if (loose.has(nm)) { const L = loose.get(nm), p = L[L.length - 1]; if (src.has(nm) || L.length > 1) dup.push(nm + ': loose file ' + path.relative(root, p)); src.set(nm, { p, pos: 0, len: fs.statSync(p).size }); }
const read = s => { const f = fs.openSync(s.p, 'r'), b = Buffer.alloc(s.len); let g = 0; while (g < s.len) { const r = fs.readSync(f, b, g, s.len - g, s.pos + g); if (!r) break; g += r; } fs.closeSync(f); return b.subarray(0, g); };

// ---- zip writer
const CT = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
class Zip {
  constructor(fn) { this.fn = path.join(OUT, fn); this.f = fs.openSync(this.fn, 'w'); this.n = 0; this.pos = 0; this.cd = []; }
  w(b) { fs.writeSync(this.f, b, 0, b.length, null); this.pos += b.length; }
  add(name, z) {
    const nm = Buffer.from(name, 'utf8'), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(z.crc, 14); h.writeUInt32LE(z.d.length, 18); h.writeUInt32LE(z.size, 22); h.writeUInt16LE(nm.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(this.pos, 42); this.cd.push(c, nm); this.n++; this.w(h); this.w(nm); this.w(z.d);
  }
  end() { const s = this.pos, b = Buffer.concat(this.cd), e = Buffer.alloc(22); this.w(b); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(this.n, 8); e.writeUInt16LE(this.n, 10); e.writeUInt32LE(b.length, 12); e.writeUInt32LE(s, 16); this.w(e); fs.closeSync(this.f); console.log(path.basename(this.fn) + '  ' + (this.pos / 1048576).toFixed(1) + ' MB, ' + this.n + ' files'); }
}
const pack = b => ({ crc: crc(b), size: b.length, d: zlib.deflateRawSync(b, { level: 6 }) });

// ---- write
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/^vehicles_(data|\d+)\.zip$/.test(f)) fs.unlinkSync(path.join(OUT, f));
const missing = [...want].filter(n => !src.has(n)).sort(), Z = new Zip('vehicles_data.zip'), used = new Set();
Z.add('vehicles.ide', pack(fs.readFileSync(ides[0]))); used.add('vehicles.ide');
for (const p of data) { let n = path.basename(p).toLowerCase(); if (n === 'vehicles.ide') continue; if (used.has(n)) n = path.relative(root, p).replace(/[\\/]+/g, '__').toLowerCase(); used.add(n); Z.add(n, pack(fs.readFileSync(p))); }
if (loose.has('vehicle.txd')) Z.add('vehicle.txd', pack(read({ p: loose.get('vehicle.txd')[0], pos: 0, len: fs.statSync(loose.get('vehicle.txd')[0]).size }))); else console.log('WARNING: models\\generic\\vehicle.txd not found, tyres and lights will have no texture');
const rep = ['vehicles asked for: ' + veh.length, 'files missing: ' + missing.length, ...missing, '', 'found more than once (last one used): ' + dup.length, ...dup, '', 'data files:', ...data.map(p => path.relative(root, p))].join('\r\n');
Z.add('export_report.txt', pack(Buffer.from(rep))); Z.end();
let k = 1, z = null; const done = new Set();
for (const v of veh) for (const n of [v.dff, v.txd]) {
  if (done.has(n) || !src.has(n)) continue; done.add(n); const q = pack(read(src.get(n)));
  if (z && z.pos + q.d.length + 65536 > MAX) { z.end(); z = null; }
  if (!z) z = new Zip('vehicles_' + String(k++).padStart(2, '0') + '.zip'); z.add(n, q);
}
if (z) z.end();
console.log('\n' + veh.length + ' vehicles, ' + missing.length + ' files missing (see export_report.txt in vehicles_data.zip)\nUpload everything in ' + OUT);
