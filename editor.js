'use strict';
// Edits data/dealerships.js in the browser. Nothing is sent anywhere: copy the file and commit it on GitHub.
const REPO = 'Ludred/Pilot-s-Life-Vehicle-List';          // used when the page is not opened from github.io
const HEAD = '// Dealerships on the server. Easiest way to change this file: open editor.html, press "Copy file" and paste it here.\n';
const KEY = 'dealerships-draft', $ = id => document.getElementById(id), V = window.VEHICLES.list, byId = new Map(V.map(v => [v.id, v]));
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// the server's names (data/names.js); v.also keeps the name from the game files
for (const [i, n] of Object.entries(window.SERVER_NAMES || {})) { const v = byId.get(+i); if (v && plain(v.name) !== plain(n)) { if (plain(v.name).replace(/ /g, '') !== plain(n).replace(/ /g, '')) v.also = v.name; v.name = n; } }
const clean = L => L.map(s => ({ name: String(s.name || 'Dealership'), area: s.area || 'San Andreas', x: num(s.x), y: num(s.y), note: s.note || '', vehicles: (s.vehicles || []).map(v => ({ id: +v.id, price: num(v.price), ...(v.note ? { note: v.note } : {}) })) }));
function num(x) { return x === null || x === undefined || x === '' || !Number.isFinite(+x) ? null : +x; }
const file = L => HEAD + 'window.DEALERSHIPS = [\n' + L.map(s => '  { "name": ' + JSON.stringify(s.name) + ', "area": ' + JSON.stringify(s.area) + ', "x": ' + s.x + ', "y": ' + s.y + ', "note": ' + JSON.stringify(s.note) + ', "vehicles": [' + (s.vehicles.length ? '\n' + s.vehicles.map(v => '    ' + JSON.stringify(v)).join(',\n') + '\n  ' : '') + '] }').join(',\n') + '\n];\n';
const site = clean(window.DEALERSHIPS || []), base = file(site);
let D = site, cur = 0, world, timer;
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.list && file(clean(d.list)) !== base) { D = clean(d.list); if (d.base !== base) setTimeout(() => toast('The site has changed since this draft. Check it before you copy.')); } } catch { /* no storage here */ }
D = JSON.parse(JSON.stringify(D));
const S = () => D[cur];
function toast(t) { const b = $('toast'); b.textContent = t; b.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => b.classList.remove('on'), 2600); }

function save() {
  const same = file(D) === base; $('status').textContent = same ? 'Same as the site.' : 'You have changes that are not on the site yet.'; $('reset').disabled = same;
  try { if (same) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify({ list: D, base })); } catch { /* no storage here */ }
}
function list() {
  const areas = [...new Set(D.map(s => s.area))], item = (s, i) => { const b = el('button', { onclick: () => { cur = i; draw(true); } }, s.name || 'No name', el('span', { textContent: s.vehicles.length, title: 'Vehicles' })); b.setAttribute('aria-current', i === cur); return b; };
  $('list').replaceChildren(...areas.flatMap(a => [el('h2', { textContent: a }), ...D.map((s, i) => [s, i]).filter(([s]) => s.area === a).map(([s, i]) => item(s, i))]));
  $('areas').replaceChildren(...[...new Set([...areas, 'San Andreas', 'Liberty City', 'Vice City', 'Carcer', 'Bullworth', 'Cottonmouth', 'Windybay (Midway)', 'Peachtree', 'Upstate'])].map(a => el('option', { value: a })));
  $('n').textContent = S() ? S().vehicles.length || '' : ''; $('up').disabled = near(-1) < 0; $('down').disabled = near(1) < 0;
}
// the next one in the same area
function near(d) { for (let i = cur + d; D[i]; i += d) if (D[i].area === D[cur].area) return i; return -1; }
const pos = s => WorldMap.placed(s) ? s.x + ', ' + s.y : '';
function rows() {
  const s = S(); $('none').hidden = s.vehicles.length > 0; document.querySelector('table').hidden = !s.vehicles.length;
  $('rows').replaceChildren(...s.vehicles.map(x => {
    const v = byId.get(x.id), name = v ? v.name : 'Unknown vehicle', p = el('input', { value: x.price == null ? '' : x.price.toLocaleString('en'), inputMode: 'numeric', placeholder: 'Price' }), n = el('input', { value: x.note || '', placeholder: 'Optional' }), r = el('button', { textContent: 'Remove', onclick: () => { s.vehicles.splice(s.vehicles.indexOf(x), 1); rows(); list(); save(); } });
    p.setAttribute('aria-label', 'Price of ' + name); n.setAttribute('aria-label', 'Note for ' + name); r.setAttribute('aria-label', 'Remove ' + name);
    p.onchange = () => { const k = price(p.value); x.price = k; p.value = k == null ? '' : k.toLocaleString('en'); save(); }; n.onchange = () => { if (n.value.trim()) x.note = n.value.trim(); else delete x.note; save(); };
    return el('tr', {}, el('td', {}, v && v.pics ? el('img', { src: 'thumb/' + x.id + '.webp', alt: '', loading: 'lazy' }) : ''), el('td', {}, el('b', { textContent: name }), el('small', { textContent: v ? [v.also, v.model].filter(Boolean).join(', ') : '' })), el('td', { textContent: x.id }), el('td', {}, p), el('td', {}, n), el('td', {}, r));
  }));
}
async function draw(move) {
  $('form').hidden = !D.length; list(); save(); if (!D.length) return;
  const s = S(); $('name').value = s.name; $('area').value = s.area; $('pos').value = pos(s); $('note').value = s.note; rows();
  const w = await (world ||= WorldMap.make($('map'), { pick: q => { cur = D.indexOf(q); draw(); }, click: (x, y) => { S().x = x; S().y = y; $('pos').value = pos(S()); pins(); save(); } })); w.draw(D, s); if (move) w.show(D, WorldMap.placed(s) ? s : null, 5);
}
const pins = async () => (await world).draw(D, S());
$('name').oninput = () => { S().name = $('name').value; list(); pins(); save(); };
$('area').onchange = () => { S().area = $('area').value.trim() || 'San Andreas'; $('area').value = S().area; list(); save(); };
$('note').oninput = () => { S().note = $('note').value; save(); };
// "x, y", or a whole AddPlayerClass / CreateVehicle line: the first number there is the skin or the model
$('pos').onchange = async () => { let m = $('pos').value.match(/-?\d+(?:\.\d+)?/g); const s = S(); if (m && /AddPlayerClass|AddStaticVehicle|CreateVehicle/i.test($('pos').value)) m = m.slice(1); if (!$('pos').value.trim()) s.x = s.y = null; else if (m && m.length > 1) { s.x = +(+m[0]).toFixed(1); s.y = +(+m[1]).toFixed(1); } else toast('Write the position as x, y'); $('pos').value = pos(s); pins(); (await world).show(D, s, 5); save(); };
const swap = d => { const i = near(d); [D[cur], D[i]] = [D[i], D[cur]]; cur = i; list(); save(); };
$('up').onclick = () => swap(-1); $('down').onclick = () => swap(1);
$('add').onclick = () => { D.push({ name: 'New dealership', area: S() ? S().area : 'San Andreas', x: null, y: null, note: '', vehicles: [] }); cur = D.length - 1; draw(true); $('name').focus(); $('name').select(); };
$('del').onclick = () => { const s = S(); if (s.vehicles.length && !confirm('Remove ' + s.name + ', ' + s.area + ' and its ' + s.vehicles.length + ' vehicles?')) return; D.splice(cur, 1); cur = Math.max(0, cur - 1); draw(true); };

// ---------- vehicles
function price(t) {
  t = String(t).toLowerCase().replace(/[$€\s]/g, ''); if (!t) return null; const m = t.match(/^([\d.,]+)([km]?)$/); if (!m) return null;
  return m[2] ? Math.round(parseFloat(m[1].replace(',', '.')) * (m[2] === 'k' ? 1e3 : 1e6)) : parseInt(m[1].replace(/[.,]\d{1,2}$/, '').replace(/[.,]/g, ''), 10);
}
function put(id, p) { const s = S(), x = s.vehicles.find(v => v.id === id); if (x) { if (p != null) x.price = p; return false; } s.vehicles.push({ id, price: p }); return true; }
for (const v of V) v.find = ' ' + [v.name, v.also || '', v.model, v.id, v.region].map(plain).join(' ') + ' ' + plain(v.name).replace(/ /g, '');
let H = [], h = 0;
function hits() {
  const q = plain($('find').value), w = q.split(' ').filter(Boolean), rank = v => String(v.id) === q || v.model === q ? 0 : plain(v.name) === q ? 1 : plain(v.name).startsWith(q) ? 2 : 3;
  H = w.length ? V.filter(v => w.every(x => v.find.includes(x))).sort((a, b) => rank(a) - rank(b) || a.id - b.id).slice(0, 12) : []; h = 0; $('hits').hidden = !H.length;
  $('hits').replaceChildren(...H.map((v, i) => { const b = el('button', { type: 'button', className: i ? '' : 'on', onclick: () => take(v) }, v.pics ? el('img', { src: 'thumb/' + v.id + '.webp', alt: '' }) : el('span'), el('span', { textContent: v.name + (S().vehicles.some(x => x.id === v.id) ? ' (already here)' : '') }), el('span', { textContent: v.id })); b.setAttribute('role', 'option'); return b; }));
}
function take(v) { const fresh = put(v.id, null); $('find').value = ''; hits(); rows(); list(); save(); const i = S().vehicles.findIndex(x => x.id === v.id); $('rows').children[i].querySelector('input').focus(); if (!fresh) toast(v.name + ' is already in this dealership'); }
$('find').oninput = hits;
$('find').onkeydown = e => { if (e.key === 'Enter' && H[h]) { e.preventDefault(); take(H[h]); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); h = Math.max(0, Math.min(H.length - 1, h + (e.key === 'ArrowDown' ? 1 : -1))); [...$('hits').children].forEach((b, i) => { b.classList.toggle('on', i === h); if (i === h) b.scrollIntoView({ block: 'nearest' }); }); } else if (e.key === 'Escape') { $('find').value = ''; hits(); } };
$('rows').onkeydown = e => { if (e.key === 'Enter') { e.target.blur(); $('find').focus(); } };
// "411 250000", "Infernus $250,000", "411, Infernus, 250k", "{411, 250000},"
// names the server uses that differ from the ones in the game files
const ALSO = { limousine: 409, 'hotring regular': 494, 'hotring racer a': 502, 'hotring racer b': 503, 'bloodring banger a': 504, 'monster a': 556, 'monster b': 557, 'monster truck': 444, 'picador': 600, 'police car lspd': 596, 'police car sfpd': 597, 'police car lvpd': 598, 'police ranger': 599, 'firetruck': 407, 'firetruck ladder': 544, 'trashmaster': 408, 'article trailer': 435, 'article trailer 2': 450, 'article trailer 3': 591, 'petrol trailer': 584, 'bf injection': 424, 'fbi rancher': 490, 'blista compact': 496, 'mr whoopee': 423, 'dft 30': 578, 'hotdog': 588, 'tow truck': 525, 'quad': 471, 'news van': 582, 'cement truck': 524 };
function one(t) {
  const q = plain(t); if (!q) return null; if (ALSO[q] && byId.has(ALSO[q])) return { v: byId.get(ALSO[q]), n: 1 }; const lead = t.match(/^\D{0,2}(\d{3,5})\b/); if (lead && byId.has(+lead[1])) return { v: byId.get(+lead[1]), n: 1 };
  let m = V.filter(v => plain(v.name) === q || plain(v.also || '') === q || plain(v.model) === q); if (!m.length) m = V.filter(v => plain(v.name).replace(/ /g, '') === q.replace(/ /g, '')); return m.length ? { v: m[0], n: m.length } : null;
}
function line(t) {
  t = t.replace(/[{}()[\];"']/g, ' ').replace(/[\s,]+$/, '').trim(); if (/^\d{3,5}$/.test(t) || !/\d\s*[km]?\s*\$?$/i.test(t)) { const r = one(t); return r && { ...r, p: null }; }
  const m = t.match(/^(.*?)[\s,:|=\t-]+\$?\s*(\d[\d.,]*\s*[km]?)\s*\$?$/i); if (m) { const r = one(m[1].replace(/\$$/, '')); if (r) return { ...r, p: price(m[2]) }; }
  const r = one(t); return r && { ...r, p: null };
}
$('dobulk').onclick = () => {
  const left = [], twice = []; let n = 0, u = 0;
  for (const t of $('bulk').value.split('\n')) { if (!t.trim()) continue; const r = line(t); if (!r) { left.push(t); continue; } if (put(r.v.id, r.p)) n++; else u++; if (r.n > 1) twice.push(r.v.name + ': ' + r.n + ' vehicles have this name, took ' + r.v.id); }
  $('bulk').value = left.join('\n'); $('bulkmsg').textContent = [n + ' added' + (u ? ', ' + u + ' already here (price updated)' : '') + '.', left.length && left.length + ' not found, left in the box above. Try the ID.', ...twice].filter(Boolean).join('\n'); rows(); list(); save();
};

// ---------- the file
async function text(t) { try { await navigator.clipboard.writeText(t); return true; } catch { const a = el('textarea', { value: t }); document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } }
$('copy').onclick = async () => toast(await text(file(D)) ? 'Copied. On GitHub: select everything, paste, commit.' : 'Copy was blocked. Use Download file.');
$('down2').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob([file(D)], { type: 'text/javascript' })), download: 'dealerships.js' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
$('reset').onclick = () => { if (!confirm('Go back to what is on the site now?')) return; D = JSON.parse(JSON.stringify(site)); cur = 0; draw(true); };
const io = location.hostname.match(/^([\w-]+)\.github\.io$/), rp = location.pathname.split('/')[1];
$('gh').href = 'https://github.com/' + (io && rp && !rp.endsWith('.html') ? io[1] + '/' + rp : REPO) + '/edit/main/data/dealerships.js';
addEventListener('click', e => { if (!e.target.closest('.adder')) { $('hits').hidden = true; } });
draw(true);
