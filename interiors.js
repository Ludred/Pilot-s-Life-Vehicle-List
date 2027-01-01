'use strict';
// Text put in front of the ID when a plate is clicked. '' copies "3"; '/setint ' would copy "/setint 3".
const COPY_PREFIX = '';
const ROW = ['mafcas', 'bar1', 'fdburg', 'pdomes2', 'mendez1'];                                 // the row at the top
const TYPES = [['all', 'All'], ['homes', 'Homes'], ['safe', 'Safehouses'], ['houses', 'Empty houses'], ['shops', 'Shops'], ['clothes', 'Clothes and barbers'], ['guns', 'Ammu-Nation'], ['food', 'Food'], ['night', 'Bars and clubs'], ['casino', 'Casinos'], ['sport', 'Gyms and stadiums'], ['police', 'Police'], ['public', 'Public'], ['work', 'Work'], ['planes', 'Planes']];
const PLACES = ['San Andreas', 'Vice City', 'Liberty City', 'Cottonmouth', 'Redland', 'Perra'];
const $ = id => document.getElementById(id), V = window.INTERIORS, byKey = new Map(V.map(v => [v.key, v])), label = Object.fromEntries(TYPES);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), slug = s => plain(s).replace(/ /g, '-');
V.forEach((v, i) => { v.n = i; v.doors = v.doors || []; v.all = v.doors.length + (v.house || 0); v.find = ' ' + [v.name, v.marker || '', v.interior, v.place, label[v.type], ...new Set(v.doors.map(d => d[0]))].map(plain).join(' ') + ' ' + plain(v.name).replace(/ /g, ''); });
const state = { type: 'all', place: '', shown: [], n: 0, open: null }, STEP = 60, ONE = Object.fromEntries(TYPES.map(([k], i) => [k, i]));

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
const copyId = v => copy(COPY_PREFIX + v.interior, 'Copied ' + COPY_PREFIX + v.interior);
const xyz = p => p.join(', '), copyPos = v => copy(xyz(v.pos), 'Copied the position in ' + v.name);
const pawn = v => `SetPlayerInterior(playerid, ${v.interior});\nSetPlayerPos(playerid, ${v.pos.map(x => x.toFixed(2)).join(', ')});\nSetPlayerFacingAngle(playerid, ${v.angle.toFixed(1)});`;
const cgoto = v => `/cgoto ${v.pos.map(x => x.toFixed(2)).join(' ')} ${v.interior}`, copyCgoto = v => copy(cgoto(v), 'Copied ' + cgoto(v));
const plate = (v, big = '') => { const b = el('button', { className: 'plate' + big, textContent: v.interior, title: 'Copy interior ID ' + v.interior }); b.setAttribute('aria-label', 'Copy interior ID ' + v.interior + ', ' + v.name); b.onclick = () => copyId(v); return b; };

// ---------- the list
function bay(v) {
  const p = el('button', { className: 'pic' + (v.none ? ' none' : '') }); p.setAttribute('aria-label', 'Open ' + v.name); p.onclick = () => go('i-' + v.key);
  if (v.none) p.textContent = 'No picture yet'; else p.append(el('img', { src: 'interiors/t/' + v.key + '.webp', alt: '', loading: 'lazy', width: 400, height: 250 }));
  const c = el('button', { className: 'model', textContent: 'Copy position', title: xyz(v.pos) }); c.onclick = () => copyPos(v);
  const g = el('button', { className: 'model', textContent: 'Copy /cgoto', title: cgoto(v) }); g.onclick = () => copyCgoto(v);
  return el('article', { className: 'bay' }, p, el('h2', { className: 'name' }, v.name, el('small', { textContent: v.place + (v.all ? ', ' + v.all + (v.all === 1 ? ' door' : ' doors') : v.open ? ', open map' : ', no door') })), el('div', { className: 'foot' }, plate(v), c, g));
}
function more() { const a = state.shown.slice(state.n, state.n + STEP); state.n += a.length; $('lot').append(...a.map(bay)); }
function score(v, q) { const n = plain(v.name); return String(v.interior) === q ? -1 : plain(v.marker || '') === q ? 0 : n === q ? 1 : n.startsWith(q) ? 2 : n.includes(' ' + q) ? 3 : 4; }
const inType = (v, k) => k === 'all' || v.type === k;
function draw() {
  const q = plain($('q').value), words = q.split(' ').filter(Boolean), { type, place } = state, by = $('sort').value, num = /^\d+$/.test(q);
  const found = V.filter(v => num ? String(v.interior) === q || v.find.includes(' ' + q) : words.every(w => v.find.includes(w))), here = found.filter(v => !place || v.place === place);
  for (const b of $('types').children) { b.lastChild.textContent = here.filter(v => inType(v, b.dataset.t)).length; b.setAttribute('aria-pressed', b.dataset.t === type); }
  for (const o of $('origin').options) if (o.value) o.textContent = o.value + ' (' + found.filter(v => inType(v, type) && v.place === o.value).length + ')';
  $('origin').value = place;
  const L = here.filter(v => inType(v, type)), list = (a, b) => ONE[a.type] - ONE[b.type] || a.n - b.n;
  L.sort((a, b) => by === 'name' ? a.name.localeCompare(b.name) : by === 'id' ? a.interior - b.interior || list(a, b) : by === 'doors' ? b.all - a.all || list(a, b) : (q ? score(a, q) - score(b, q) : 0) || list(a, b));
  const start = document.querySelector('main').offsetTop - $('bar').offsetHeight, deep = scrollY > start; state.shown = L; state.n = 0; $('lot').replaceChildren();
  const what = [type === 'all' ? '' : label[type], place].filter(Boolean).join(', '); $('count').textContent = (what ? what + ': ' : '') + (L.length === 1 ? '1 interior' : L.length + ' interiors');
  if (L.length) more(); else { const b = el('button', { textContent: 'Clear search and filters' }); b.onclick = () => { $('q').value = ''; to({ type: 'all', place: '' }); draw(); }; $('lot').append(el('div', { className: 'empty' }, el('div', { textContent: 'No interior matches that. Try one word, such as casino.' }), b)); }
  if (deep) scrollTo({ top: start, behavior: 'instant' });
}

// ---------- one interior
function picture(v, top) { $('bimg').src = 'interiors/' + v.key + (top ? '-top' : '') + '.webp'; $('bimg').alt = v.name + (top ? ', from above' : ', from the door'); $('bimg').classList.toggle('above', top); for (const b of $('angles').children) b.setAttribute('aria-pressed', (b.dataset.k === 'top') === top); }
function show(v) {
  state.open = v; $('bname').textContent = v.name; $('bplate').replaceChildren(plate(v, ' big')); $('bimg').hidden = !!v.none; $('bnone').hidden = !v.none;
  $('angles').replaceChildren(...(v.top ? [['in', 'Inside'], ['top', 'From above']] : []).map(([k, t]) => { const b = el('button', { textContent: t }); b.dataset.k = k; b.onclick = () => picture(v, k === 'top'); return b; }));
  if (v.none) { $('bimg').removeAttribute('src'); $('bnone').textContent = 'No picture yet'; } else picture(v, false);
  const F = [['Interior ID', v.interior], ['Position', xyz(v.pos)], ['Facing', v.angle + '°'], ['Marker name', v.marker], ['Listed under', label[v.type]], ['Map', v.place]];
  $('facts').replaceChildren(...F.filter(([, x]) => x !== undefined && x !== '').map(([k, x]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: x }))));
  const note = t => el('p', { className: 'soft', textContent: t }), inHouses = v.house ? [note((v.doors.length ? 'Also ' : '') + v.house + ' house doors. They are built into the house models, in the game and on the Pilot\'s Life maps.')] : [];
  $('doors').replaceChildren(...(v.doors.length ? [el('h3', { textContent: v.doors.length === 1 ? 'Door outside' : v.doors.length + ' doors outside' }), note('Click one to copy its position.'), el('ul', { className: 'doors' }, ...v.doors.map(d => { const b = el('button', {}, el('b', { textContent: d[0] || 'Outside' }), ' ' + xyz(d.slice(1))); b.onclick = () => copy(xyz(d.slice(1)), 'Copied the door position'); return el('li', {}, b); })), ...inHouses] : inHouses.length ? inHouses : [note(v.open ? 'It stands in the open map, in interior ' + v.interior + '.' : v.broken ? 'Its door does not work with the current files. Use the position to get in.' : 'No door outside leads here. Use the position to get in.')]));
  const i = state.shown.indexOf(v); $('prev').disabled = i < 1; $('next').disabled = i < 0 || i >= state.shown.length - 1;
  if (!$('box').open) $('box').showModal(); $('box').scrollTop = 0;
}
const step = d => { const n = state.shown[state.shown.indexOf(state.open) + d]; if (n) go('i-' + n.key); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('shut').onclick = () => $('box').close(); $('link').onclick = () => copy(location.href, 'Copied the link to ' + state.open.name); $('pos').onclick = () => copyPos(state.open); $('pawn').onclick = () => copy(pawn(state.open), 'Copied the Pawn code'); $('cgoto').onclick = () => copyCgoto(state.open);
$('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
$('box').addEventListener('close', () => { state.open = null; if (/^#i-/.test(location.hash)) go(link()); });
$('box').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

// ---------- links: #food, #shops/vice-city, #casino, ... and #i-carls for one interior
function go(h) { if (location.hash.slice(1) === h) return route(); if (h) location.hash = h; else { history.replaceState(null, '', location.pathname + location.search); route(); } }
const link = (x = state) => [x.type !== 'all' && x.type, x.place && slug(x.place)].filter(Boolean).join('/'), to = x => go(link({ ...state, ...x }));
function route() {
  const h = decodeURIComponent(location.hash.slice(1)), v = h.startsWith('i-') && byKey.get(h.slice(2)); if (v) { if (!state.shown.length) draw(); return show(v); }
  if ($('box').open) $('box').close(); const n = { type: 'all', place: '' };
  for (const p of h.split('/')) { const place = PLACES.find(x => slug(x) === p); if (label[p]) n.type = p; else if (place) n.place = place; }
  if (n.type !== state.type || n.place !== state.place || !state.shown.length) { Object.assign(state, n); draw(); }
}

// ---------- start
$('lead').textContent = V.length + ' interiors. Click a plate to copy the interior ID.';
$('types').append(...TYPES.map(([k, l]) => { const b = el('button', {}, l, el('span')); b.dataset.t = k; b.onclick = () => to({ type: k }); return b; }));
$('origin').append(el('option', { value: '', textContent: 'All maps' }), ...PLACES.map(p => el('option', { value: p, textContent: p })));
$('row').append(...ROW.map(i => byKey.get(i)).filter(v => v && !v.none).map(v => { const b = el('button', {}, el('img', { src: 'interiors/' + v.key + '.webp', alt: '', width: 960, height: 600 })); b.setAttribute('aria-label', 'Open ' + v.name); b.onclick = () => go('i-' + v.key); return b; }));
let wait; $('q').oninput = () => { clearTimeout(wait); wait = setTimeout(draw, 90); }; $('sort').onchange = draw; $('origin').onchange = () => to({ place: $('origin').value });
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !$('box').open) { e.preventDefault(); $('q').focus(); } });
const seen = new IntersectionObserver(x => { if (x[0].isIntersecting && state.n < state.shown.length) { more(); seen.unobserve($('more')); seen.observe($('more')); } }, { rootMargin: '900px' }); seen.observe($('more'));
addEventListener('hashchange', route); route();
