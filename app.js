'use strict';
// Text put in front of the ID when a plate is clicked. '' copies "411"; '/v ' would copy "/v 411".
const COPY_PREFIX = '';
const ROW = [30633, 30642, 30653, 411, 30647];          // vehicles in the first row
const TYPES = [                                          // link name, label, types from vehicles.ide
  ['all', 'All', null], ['dealerships', 'Dealerships', null], ['pilots-life', 'Pilot\'s Life', null], ['aircraft', 'Aircraft', ['plane', 'heli']], ['cars', 'Cars and trucks', ['car', 'mtruck']],
  ['planes', 'Planes', ['plane']], ['helicopters', 'Helicopters', ['heli']], ['bikes', 'Bikes', ['bike', 'bmx', 'quad']],
  ['boats', 'Boats', ['boat']], ['trains', 'Trains', ['train']], ['trailers', 'Trailers', ['trailer']]];
const JOIN = { 'Vice City Stories': 'Vice City', 'Liberty City Stories': 'Liberty City' };      // regions shown together
const PLACES = ['Vice City', 'Liberty City', 'Windybay (Midway)', 'Carcer', 'Bullworth', 'Cottonmouth', 'Peachtree', 'Upstate', 'Base game', 'Project Eagle'];      // region buttons, the list has all regions
const KIND = { car: 'Car or truck', mtruck: 'Monster truck', quad: 'Quad', heli: 'Helicopter', plane: 'Plane', boat: 'Boat', train: 'Train', trailer: 'Trailer', bike: 'Motorbike', bmx: 'Bicycle' };
const ANGLE = { '': 'Front', rear: 'Rear', side: 'Side' };
const $ = id => document.getElementById(id), D = window.VEHICLES, V = D.list, byId = new Map(V.map(v => [v.id, v]));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const num = (x, u = '') => x == null ? null : x.toLocaleString('en', { maximumFractionDigits: 1 }) + u;
const ids = s => s.trim().split(/\s+/).flatMap(x => { const [a, b = a] = x.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// the server's names (data/names.js); v.also keeps the name from the game files
for (const [i, n] of Object.entries(window.SERVER_NAMES || {})) { const v = byId.get(+i); if (v && plain(v.name) !== plain(n)) { if (plain(v.name).replace(/ /g, '') !== plain(n).replace(/ /g, '')) v.also = v.name; v.name = n; } }
// ---------- dealerships (data/dealerships.js)
const SHOPS = (window.DEALERSHIPS || []).map(s => ({ ...s, area: s.area || 'San Andreas' })), AREAS = [...new Set(SHOPS.map(s => s.area))];
for (const [i, s] of SHOPS.entries()) { const k = plain(s.area + ' ' + s.name).replace(/ /g, '-'); let n = 1; s.key = k; while (SHOPS.slice(0, i).some(x => x.key === s.key)) s.key = k + '-' + ++n; }
const full = s => s.name + (AREAS.length > 1 ? ', ' + s.area : '');
const money = n => Number.isFinite(n) ? '$' + n.toLocaleString('en') : null;
for (const v of V) v.sold = [];
for (const s of SHOPS) for (const x of s.vehicles || []) { const v = byId.get(x.id); if (v) v.sold.push({ shop: s, price: x.price, note: x.note }); else console.warn('dealerships.js: no vehicle', x.id, 'in', s.name); }
// what a vehicle costs in the open dealership, or the lowest price anywhere
const offer = v => state.shop ? v.sold.find(x => x.shop.key === state.shop) : v.sold.filter(x => state.type !== 'dealerships' || !state.place || x.shop.area === state.place).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))[0];
// ---------- groups (data/groups.js) and regions
const G = window.GROUPS.map(g => ({ ...g })), slug = s => plain(s).replace(/ /g, '-');
for (const v of V) { v.groups = []; v.place = JOIN[v.region] || v.region; }
for (const g of G) if (g.ids) for (const i of ids(g.ids)) { const v = byId.get(i); if (v) v.groups.push(g); else console.warn('groups.js: no vehicle', i, 'in', g.label); }
for (const g of G) if (g.key === 'hovercraft') for (const v of V) if (v.groups.includes(g)) { v.kind = 'Hovercraft'; v.type = 'boat'; v.angles = true; }
for (const g of G) if (g.rest) { const t = TYPES.find(x => x[0] === g.rest)[2]; for (const v of V) if (!v.groups.length && t.includes(v.type)) v.groups.push(g); }
// ---------- Pilot's Life sections (data/pilotslife.js)
const PL = (window.PILOTS_LIFE || []).map(g => ({ ...g, key: 'pl-' + slug((g.part === 'Missions' ? 'missions ' : '') + g.label) })), EVERY = [...G, ...PL];
for (const v of V) v.pl = [];
for (const g of PL) for (const i of ids(g.ids)) { const v = byId.get(i); if (v) v.pl.push(g); else console.warn('pilotslife.js: no vehicle', i, 'in', g.label); }
const inGroup = (v, k) => v.groups.some(g => g.key === k) || v.pl.some(g => g.key === k);
for (const v of V) v.find = ' ' + [v.name, v.also || '', v.model, v.id, v.region, ...v.groups.filter(g => !g.rest).map(g => g.label), ...v.pl.filter(g => g.part === 'Missions').map(g => g.label + ' missions')].map(plain).join(' ') + ' ' + plain(v.name).replace(/ /g, '');
const state = { type: 'all', group: null, place: '', shop: null, shown: [], n: 0, open: null };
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
const tag = v => { const o = offer(v), t = o && [money(o.price), state.shop && o.note].filter(Boolean).join(', '); return t ? [el('p', { className: 'price', textContent: t })] : []; };
function bay(v) {
  const p = el('button', { className: 'pic' + (v.pics ? '' : ' none') }); p.setAttribute('aria-label', 'Open ' + v.name); p.onclick = () => go('v-' + v.id);
  if (v.pics) p.append(el('img', { src: 'thumb/' + v.id + '.webp', alt: '', loading: 'lazy', width: 360, height: 224 })); else p.textContent = 'No model in the game files';
  return el('article', { className: 'bay' }, p, el('h2', { className: 'name' }, v.name, ...(v.also ? [' ', el('small', { textContent: v.also })] : [])), ...tag(v), el('div', { className: 'foot' }, plate(v), el('small', { textContent: v.model, title: v.model })));
}
function more() { const a = state.shown.slice(state.n, state.n + STEP); state.n += a.length; $('lot').append(...a.map(bay)); }
function score(v, q) { const n = plain(v.name); return String(v.id) === q || v.model === q ? 0 : n === q || plain(v.also || '') === q ? 1 : n.startsWith(q) ? 2 : n.includes(' ' + q) ? 3 : 4; }
const inType = (v, k) => { if (k === 'dealerships') return v.sold.length > 0; if (k === 'pilots-life') return v.pl.length > 0; const t = TYPES.find(x => x[0] === k)[2]; return !t || t.includes(v.type); };
function chips(box, L, on, pick, title) { const x = box.scrollLeft; box.hidden = !L.length; box.replaceChildren(...(title && L.length ? [el('b', { textContent: title })] : []), ...L.map(([k, label, n]) => { const b = el('button', {}, label, el('span', { textContent: n.toLocaleString('en') })); b.dataset.k = k; b.setAttribute('aria-pressed', k === on); b.onclick = () => pick(k === on ? null : k); return b; })); box.scrollLeft = x;
  const b = box.querySelector('[aria-pressed=true]'); if (b) { const l = b.offsetLeft - box.offsetLeft; if (l < box.scrollLeft || l + b.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = l - 14; } }
function draw() {
  const q = plain($('q').value), words = q.split(' ').filter(Boolean), s = $('sort').value, { type, group, place } = state, deal = type === 'dealerships', shop = deal && SHOPS.find(x => x.key === state.shop) || null;
  const found = V.filter(v => words.every(w => v.find.includes(w))), at = o => (!shop || o.shop === shop) && (!place || o.shop.area === place), here = deal ? found : found.filter(v => !place || v.place === place), sect = here.filter(v => inType(v, type));
  const lots = SHOPS.filter(x => !place || x.area === place);
  for (const b of $('types').children) if (b.dataset.t === 'dealerships') { b.lastChild.textContent = SHOPS.length; b.setAttribute('aria-pressed', deal); } else { b.lastChild.textContent = here.filter(v => inType(v, b.dataset.t)).length.toLocaleString('en'); b.setAttribute('aria-pressed', b.dataset.t === type); }
  // groups of this section, then the places that have any of it
  const some = V.filter(v => inType(v, type)), C = new Map(G.map(g => [g, 0])); for (const v of sect) for (const g of v.groups) C.set(g, C.get(g) + 1);
  const ours = type === 'pilots-life', plRow = part => PL.filter(g => g.part === part).map(g => [g.key, g.label, sect.filter(v => v.pl.includes(g)).length]).filter(([k, , n]) => n || k === group);
  chips($('missions'), ours ? plRow('Missions') : [], group, k => to({ group: k }), 'Missions');
  const mine = G.filter(g => type === 'all' ? g.shared || g.key === group : some.some(v => v.groups.includes(g)));
  if (deal) chips($('groups'), lots.map(x => [x.key, SHOPS.filter(y => y.name === x.name).length > 1 && !place ? full(x) : x.name, sect.filter(v => v.sold.some(o => o.shop === x)).length]), state.shop, k => to({ shop: k }));
  else if (ours) chips($('groups'), plRow('Vehicles'), group, k => to({ group: k }), 'Vehicles');
  else chips($('groups'), mine.length > 1 || type === 'all' ? mine.filter(g => C.get(g) || g.key === group).map(g => [g.key, g.label, C.get(g)]) : [], group, k => to({ group: k }));
  const wide = found.filter(v => inType(v, type) && (!group || inGroup(v, group))), P = new Map(); for (const v of wide) P.set(v.place, (P.get(v.place) || 0) + 1);
  const spots = [...new Set([...PLACES, place])].filter(x => x && (P.get(x) || x === place)).map(x => [x, x, P.get(x) || 0]);
  if (deal) chips($('places'), AREAS.length > 1 ? AREAS.map(x => [x, x, SHOPS.filter(y => y.area === x).length]) : [], place, k => to({ place: k || '', shop: null }));
  else chips($('places'), spots, place, k => to({ place: k || '' }));
  if (deal) $('groups').before($('places')); else $('missions').after($('places'));
  regions(deal);
  $('region').value = place;
  const L = sect.filter(v => (!deal || v.sold.some(at)) && (!group || inGroup(v, group))), by = { id: (a, b) => a.id - b.id, name: (a, b) => a.name.localeCompare(b.name) || a.id - b.id, mass: (a, b) => b.mass - a.mass, speed: (a, b) => b.speed - a.speed, price: (a, b) => (offer(a)?.price ?? Infinity) - (offer(b)?.price ?? Infinity) || a.id - b.id }[s];
  L.sort((a, b) => (q && s === 'id' ? score(a, q) - score(b, q) : 0) || (allDrawn ? 0 : !!b.pics - !!a.pics) || by(a, b));
  const start = document.querySelector('main').offsetTop - $('bar').offsetHeight, deep = scrollY > start;
  state.shown = L; state.n = 0; $('lot').replaceChildren();
  const g = EVERY.find(x => x.key === group), what = (deal ? [shop ? full(shop) : place] : [g && (g.part === 'Missions' ? g.label + ' missions' : g.label), place]).filter(Boolean).join(', ');
  $('count').textContent = (what ? what + ': ' : '') + (L.length === 1 ? '1 vehicle' : L.length.toLocaleString('en') + ' vehicles');
  lotMap(deal, shop, lots);
  if (L.length) more(); else if (deal && !q) $('lot').append(el('div', { className: 'empty' }, el('div', { textContent: shop ? 'No vehicles added to this dealership yet.' : 'No vehicles added to the dealerships yet.' }))); else { const b = el('button', { textContent: 'Clear search and filters' }); b.onclick = () => { $('q').value = ''; to({ type: 'all', group: null, place: '', shop: null }); draw(); }; $('lot').append(el('div', { className: 'empty' }, el('div', { textContent: 'Nothing in the lot matches that. Try part of the name, or an ID such as 411.' }), b)); }
  if (deep) scrollTo({ top: start, behavior: 'instant' });
}

// ---------- dealership map
let world;
async function lotMap(on, shop, lots) {
  $('shops').hidden = !on; $('row').hidden = on; if (!on) return;
  $('shopinfo').replaceChildren(...(shop ? [el('h2', { textContent: full(shop) }), ...(shop.note ? [el('p', { textContent: shop.note })] : []), el('p', { className: 'soft', textContent: WorldMap.placed(shop) ? 'Position ' + Math.round(shop.x) + ', ' + Math.round(shop.y) : 'The position is not added yet.' })] : []));
  if (!window.MAP) { $('map').hidden = true; return; }
  const w = await (world ||= WorldMap.make($('map'), { pick: s => to({ shop: s.key }) })); w.draw(SHOPS, shop); w.show(lots, shop);
}

// ---------- one vehicle
function picture(v, k) { $('bimg').src = 'img/' + v.id + (k ? '-' + k : '') + '.webp'; $('bimg').alt = v.name + ', ' + ANGLE[k].toLowerCase() + ' view'; for (const b of $('angles').children) b.setAttribute('aria-pressed', b.dataset.k === k); }
function show(v) {
  state.open = v; $('bname').textContent = v.name; $('bplate').textContent = v.id; $('bplate').setAttribute('aria-label', 'Copy ID ' + v.id); $('bplate').onclick = () => copyId(v);
  const ks = v.pics || []; $('bimg').hidden = !ks.length; $('bnone').hidden = !!ks.length;
  $('angles').replaceChildren(...(ks.length > 1 ? ks : []).map(k => { const b = el('button', { textContent: ANGLE[k] }); b.dataset.k = k; b.onclick = () => picture(v, k); return b; }));
  if (ks.length) picture(v, ks[0]); else $('bimg').removeAttribute('src');
  const F = [['Name in the game', v.also], ['Model name', v.model], ['Type', v.kind || KIND[v.type] || v.type], ['Listed under', v.groups.map(g => g.label).join(', ') || null], ['Pilot\'s Life', v.pl.map(g => g.label + (g.part === 'Missions' ? ' missions' : '')).join(', ') || null], ['Region', v.region], ['Weight', num(v.mass && Math.round(v.mass), ' kg')], ['Handling speed', num(v.speed, ' km/h')], ['Gears', num(v.gears)], ['Drive', { front: 'Front wheels', rear: 'Rear wheels', all: 'All wheels' }[v.drive]], ['Engine', v.engine && v.engine[0].toUpperCase() + v.engine.slice(1)]];
  const wheels = ['car', 'mtruck', 'quad', 'bike'].includes(v.type);
  $('facts').replaceChildren(...F.filter(([k, x]) => x != null && (wheels || !['Drive', 'Gears'].includes(k)) && !(v.type === 'bmx' && k === 'Engine')).map(([k, x]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: x }))));
  $('sold').hidden = !v.sold.length;
  $('soldat').replaceChildren(...v.sold.map(o => { const b = el('button', {}, full(o.shop), el('span', { textContent: [money(o.price), o.note].filter(Boolean).join(', ') })); b.onclick = () => to({ type: 'dealerships', group: null, place: '', shop: o.shop.key }); return b; }));
  $('paint').hidden = !v.colours.length;
  $('colours').replaceChildren(...v.colours.map(c => { const w = el('span', { className: 'sw' }, ...c.map(i => { const e = el('i'); e.style.background = D.palette[i] || 'transparent'; return e; })); return el('li', {}, w, c.join(', ')); }));
  const i = state.shown.indexOf(v); $('prev').disabled = i < 1; $('next').disabled = i < 0 || i >= state.shown.length - 1;
  if (!$('box').open) $('box').showModal(); $('box').scrollTop = 0;
}
const step = d => { const n = state.shown[state.shown.indexOf(state.open) + d]; if (n) go('v-' + n.id); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('shut').onclick = () => $('box').close();
$('link').onclick = () => copy(location.href, 'Copied the link to ' + state.open.name);
$('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
$('box').addEventListener('close', () => { state.open = null; if (/^#v-/.test(location.hash)) go(link()); });
$('box').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

// ---------- links: #aircraft, #police, #cars/police, #cars/police/vice-city, ... and #v-411
function go(h) { if (location.hash.slice(1) === h) return route(); if (h) location.hash = h; else { history.replaceState(null, '', location.pathname + location.search); route(); } }
const link = (x = state) => (x.type === 'dealerships' ? ['dealerships', x.shop || x.place && slug(x.place)] : [x.type !== 'all' && x.type, x.group, x.place && slug(x.place)]).filter(Boolean).join('/');
const to = x => go(link({ ...state, ...x }));
function route() {
  const h = location.hash.slice(1), m = h.match(/^v-(\d+)$/);
  if (m && byId.has(+m[1])) { if (!state.shown.length) draw(); return show(byId.get(+m[1])); }
  if ($('box').open) $('box').close();
  if (h === 'credits') { if (!state.shown.length) draw(); return; }
  const n = { type: 'all', group: null, place: '', shop: null };
  for (const p of h.split('/')) {
    const t = TYPES.find(x => x[0] === p), d = n.type === 'dealerships', s = d && SHOPS.find(x => x.key === p), a = d && AREAS.find(x => slug(x) === p), g = EVERY.find(x => x.key === p), v = V.find(x => slug(x.place) === p);
    if (t) n.type = p; else if (s) { n.shop = p; n.place = AREAS.length > 1 && state.type === 'dealerships' && state.place === s.area ? s.area : ''; } else if (d) n.place = a || ''; else if (g) { n.group = p; if (g.part) n.type = 'pilots-life'; } else if (v) n.place = v.place;
  }
  if (n.type !== state.type || n.group !== state.group || n.place !== state.place || n.shop !== state.shop || !state.shown.length) { Object.assign(state, n); draw(); }
}

// ---------- start
$('lead').textContent = V.length.toLocaleString('en') + ' vehicles. Click a plate to copy the ID.';
$('types').append(...TYPES.map(([k, l]) => { const b = el('button', {}, l, el('span')); b.dataset.t = k; b.onclick = () => to({ type: k, group: null, shop: null, place: (k === 'dealerships') === (state.type === 'dealerships') ? state.place : '' }); return b; }));
const REGIONS = [...new Set(V.map(v => v.place))];
function regions(deal) { const b = $('region'), m = deal ? 'areas' : 'regions'; if (b.dataset.m === m) return; b.dataset.m = m; b.replaceChildren(el('option', { value: '', textContent: 'All ' + m }), ...(deal ? AREAS : REGIONS).map(r => el('option', { value: r, textContent: r }))); }
$('row').append(...ROW.map(i => byId.get(i)).filter(v => v && v.pics).map(v => { const b = el('button', {}, el('img', { src: 'thumb/' + v.id + '-l.webp', alt: '', width: 640, height: 400 })); b.setAttribute('aria-label', 'Open ' + v.name); b.onclick = () => go('v-' + v.id); return b; }));
$('compiled').textContent = D.compiled ? 'Compiled by ' + D.compiled + '. Vehicle authors named in vehicles.ide:' : 'Vehicle authors named in vehicles.ide:';
$('authors').append(...D.authors.map(a => el('li', { textContent: a })));
let wait; $('q').oninput = () => { clearTimeout(wait); wait = setTimeout(draw, 90); }; $('sort').onchange = draw; $('region').onchange = () => to({ place: $('region').value, shop: null });
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !$('box').open) { e.preventDefault(); $('q').focus(); } });
const seen = new IntersectionObserver(x => { if (x[0].isIntersecting && state.n < state.shown.length) { more(); seen.unobserve($('more')); seen.observe($('more')); } }, { rootMargin: '900px' }); seen.observe($('more'));
addEventListener('hashchange', route); route();
