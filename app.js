'use strict';
// Text put in front of the ID when a plate is clicked. '' copies "411"; '/v ' would copy "/v 411".
const COPY_PREFIX = '';
const ROW = [30633, 30642, 30653, 411, 30647];          // vehicles in the first row
const TYPES = [                                          // link name, label, types from vehicles.ide
  ['all', 'All', null], ['aircraft', 'Aircraft', ['plane', 'heli']], ['cars', 'Cars and trucks', ['car', 'mtruck']],
  ['planes', 'Planes', ['plane']], ['helicopters', 'Helicopters', ['heli']], ['bikes', 'Bikes', ['bike', 'bmx', 'quad']],
  ['boats', 'Boats', ['boat']], ['trains', 'Trains', ['train']], ['trailers', 'Trailers', ['trailer']]];
const KIND = { car: 'Car or truck', mtruck: 'Monster truck', quad: 'Quad', heli: 'Helicopter', plane: 'Plane', boat: 'Boat', train: 'Train', trailer: 'Trailer', bike: 'Motorbike', bmx: 'Bicycle' };
const ANGLE = { '': 'Front', rear: 'Rear', side: 'Side' };
const $ = id => document.getElementById(id), D = window.VEHICLES, V = D.list, byId = new Map(V.map(v => [v.id, v]));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const num = (x, u = '') => x == null ? null : x.toLocaleString('en', { maximumFractionDigits: 1 }) + u;
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
for (const v of V) v.find = ' ' + [v.name, v.model, v.id, v.region].map(plain).join(' ') + ' ' + plain(v.name).replace(/ /g, '');
const state = { type: 'all', shown: [], n: 0, open: null };
const STEP = 72, allDrawn = V.every(v => v.pics);

// ---------- copy
let timer;
function toast(t) { const b = $('toast'); b.textContent = t; b.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => b.classList.remove('on'), 1800); }
async function copy(text, said) {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = el('textarea', { value: text }); t.style.position = 'fixed'; ($('box').open ? $('box') : document.body).append(t); t.select(); const ok = document.execCommand('copy'); t.remove();
    if (!ok) return toast('Copy was blocked. It is ' + text);
  }
  toast(said);
}
const copyId = v => copy(COPY_PREFIX + v.id, 'Copied ' + COPY_PREFIX + v.id);
const plate = v => { const b = el('button', { className: 'plate', textContent: v.id, title: 'Copy ID ' + v.id }); b.setAttribute('aria-label', 'Copy ID ' + v.id + ', ' + v.name); b.onclick = () => copyId(v); return b; };

// ---------- the lot
function bay(v) {
  const p = el('button', { className: 'pic' + (v.pics ? '' : ' none') }); p.setAttribute('aria-label', 'Open ' + v.name); p.onclick = () => go('v-' + v.id);
  if (v.pics) p.append(el('img', { src: 'thumb/' + v.id + '.webp', alt: '', loading: 'lazy', width: 360, height: 224 })); else p.textContent = 'No model in the game files';
  return el('article', { className: 'bay' }, p, el('h2', { className: 'name', textContent: v.name }), el('div', { className: 'foot' }, plate(v), el('small', { textContent: v.model, title: v.model })));
}
function more() { const a = state.shown.slice(state.n, state.n + STEP); state.n += a.length; $('lot').append(...a.map(bay)); }
function score(v, q) { const n = plain(v.name); return String(v.id) === q || v.model === q ? 0 : n === q ? 1 : n.startsWith(q) ? 2 : n.includes(' ' + q) ? 3 : 4; }
function draw() {
  const q = plain($('q').value), words = q.split(' ').filter(Boolean), r = $('region').value, s = $('sort').value, t = TYPES.find(x => x[0] === state.type)[2];
  const base = V.filter(v => (!r || v.region === r) && words.every(w => v.find.includes(w)));
  for (const b of $('types').children) { const k = TYPES.find(x => x[0] === b.dataset.t)[2]; b.lastChild.textContent = base.filter(v => !k || k.includes(v.type)).length.toLocaleString('en'); b.setAttribute('aria-pressed', b.dataset.t === state.type); }
  const L = base.filter(v => !t || t.includes(v.type)), by = { id: (a, b) => a.id - b.id, name: (a, b) => a.name.localeCompare(b.name) || a.id - b.id, mass: (a, b) => b.mass - a.mass, speed: (a, b) => b.speed - a.speed }[s];
  L.sort((a, b) => (q && s === 'id' ? score(a, q) - score(b, q) : 0) || (allDrawn ? 0 : !!b.pics - !!a.pics) || by(a, b));
  const start = document.querySelector('main').offsetTop - $('bar').offsetHeight, deep = scrollY > start;
  state.shown = L; state.n = 0; $('lot').replaceChildren();
  $('count').textContent = L.length === 1 ? '1 vehicle' : L.length.toLocaleString('en') + ' vehicles';
  if (L.length) more(); else { const b = el('button', { textContent: 'Clear search and filters' }); b.onclick = () => { $('q').value = ''; $('region').value = ''; state.type = 'all'; go(''); draw(); }; $('lot').append(el('div', { className: 'empty' }, el('div', { textContent: 'Nothing in the lot matches that. Try part of the name, or an ID such as 411.' }), b)); }
  if (deep) scrollTo({ top: start, behavior: 'instant' });
}

// ---------- one vehicle
function picture(v, k) { $('bimg').src = 'img/' + v.id + (k ? '-' + k : '') + '.webp'; $('bimg').alt = v.name + ', ' + ANGLE[k].toLowerCase() + ' view'; for (const b of $('angles').children) b.setAttribute('aria-pressed', b.dataset.k === k); }
function show(v) {
  state.open = v; $('bname').textContent = v.name; $('bplate').textContent = v.id; $('bplate').setAttribute('aria-label', 'Copy ID ' + v.id); $('bplate').onclick = () => copyId(v);
  const ks = v.pics || []; $('bimg').hidden = !ks.length; $('bnone').hidden = !!ks.length;
  $('angles').replaceChildren(...(ks.length > 1 ? ks : []).map(k => { const b = el('button', { textContent: ANGLE[k] }); b.dataset.k = k; b.onclick = () => picture(v, k); return b; }));
  if (ks.length) picture(v, ks[0]); else $('bimg').removeAttribute('src');
  const F = [['Model name', v.model], ['Type', KIND[v.type] || v.type], ['Region', v.region], ['Weight', num(v.mass && Math.round(v.mass), ' kg')], ['Handling speed', num(v.speed, ' km/h')], ['Gears', num(v.gears)], ['Drive', { front: 'Front wheels', rear: 'Rear wheels', all: 'All wheels' }[v.drive]], ['Engine', v.engine && v.engine[0].toUpperCase() + v.engine.slice(1)]];
  const wheels = ['car', 'mtruck', 'quad', 'bike'].includes(v.type);
  $('facts').replaceChildren(...F.filter(([k, x]) => x != null && (wheels || !['Drive', 'Gears'].includes(k)) && !(v.type === 'bmx' && k === 'Engine')).map(([k, x]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: x }))));
  $('paint').hidden = !v.colours.length;
  $('colours').replaceChildren(...v.colours.map(c => { const w = el('span', { className: 'sw' }, ...c.map(i => { const e = el('i'); e.style.background = D.palette[i] || 'transparent'; return e; })); return el('li', {}, w, c.join(', ')); }));
  const i = state.shown.indexOf(v); $('prev').disabled = i < 1; $('next').disabled = i < 0 || i >= state.shown.length - 1;
  if (!$('box').open) $('box').showModal(); $('box').scrollTop = 0;
}
const step = d => { const n = state.shown[state.shown.indexOf(state.open) + d]; if (n) go('v-' + n.id); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('shut').onclick = () => $('box').close();
$('link').onclick = () => copy(location.href, 'Copied the link to ' + state.open.name);
$('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
$('box').addEventListener('close', () => { state.open = null; if (/^#v-/.test(location.hash)) go(state.type === 'all' ? '' : state.type); });
$('box').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

// ---------- links: #aircraft, #planes, ... and #v-411
function go(h) { if (location.hash.slice(1) === h) return route(); if (h) location.hash = h; else { history.replaceState(null, '', location.pathname + location.search); route(); } }
function route() {
  const h = location.hash.slice(1), m = h.match(/^v-(\d+)$/);
  if (m && byId.has(+m[1])) { if (!state.shown.length) draw(); return show(byId.get(+m[1])); }
  if ($('box').open) $('box').close();
  if (h === 'credits') return;
  const t = TYPES.some(x => x[0] === h) ? h : 'all'; if (t !== state.type || !state.shown.length) { state.type = t; draw(); }
}

// ---------- start
$('lead').textContent = V.length.toLocaleString('en') + ' vehicles. Click a plate to copy the ID.';
$('types').append(...TYPES.map(([k, l]) => { const b = el('button', {}, l, el('span')); b.dataset.t = k; b.onclick = () => go(k === 'all' ? '' : k); return b; }));
$('region').append(...[...new Set(V.map(v => v.region))].map(r => el('option', { value: r, textContent: r })));
$('row').append(...ROW.map(i => byId.get(i)).filter(v => v && v.pics).map(v => { const b = el('button', {}, el('img', { src: 'thumb/' + v.id + '-l.webp', alt: '', width: 640, height: 400 })); b.setAttribute('aria-label', 'Open ' + v.name); b.onclick = () => go('v-' + v.id); return b; }));
$('compiled').textContent = D.compiled ? 'Compiled by ' + D.compiled + '. Vehicle authors named in vehicles.ide:' : 'Vehicle authors named in vehicles.ide:';
$('authors').append(...D.authors.map(a => el('li', { textContent: a })));
let wait; $('q').oninput = () => { clearTimeout(wait); wait = setTimeout(draw, 90); }; $('region').onchange = $('sort').onchange = draw;
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !$('box').open) { e.preventDefault(); $('q').focus(); } });
const seen = new IntersectionObserver(x => { if (x[0].isIntersecting && state.n < state.shown.length) { more(); seen.unobserve($('more')); seen.observe($('more')); } }, { rootMargin: '900px' }); seen.observe($('more'));
addEventListener('hashchange', route); route();
