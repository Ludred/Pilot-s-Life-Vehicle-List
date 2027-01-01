'use strict';
// Text put in front of the ID when a plate is clicked. '' copies "287"; '/skin ' would copy "/skin 287".
const COPY_PREFIX = '';
const ROW = [61, 76, 49122, 287, 265, 48336, 48423, 49245, 49020, 277, 48750];          // the line-up at the top
const TYPES = [['all', 'All'], ['crew', 'Pilots and crew'], ['police', 'Police'], ['rescue', 'Fire and medics'], ['army', 'Army'], ['work', 'Workers'], ['business', 'Business'], ['casual', 'Casual'], ['sport', 'Sport and beach'], ['country', 'Countryside'], ['gangs', 'Gangs'], ['street', 'Street'], ['story', 'Story characters'], ['school', 'Bullworth school'], ['costume', 'Costumes']];
const PLACES = ['San Andreas', 'Vice City', 'Liberty City', 'Windybay (Midway)', 'Peachtree', 'Upstate', 'Carcer', 'Cottonmouth', 'Bullworth', 'Other'];
const NONE = { clothes: 'CJ looks like the clothes he wears', revealing: 'No picture: revealing outfit' };
const $ = id => document.getElementById(id), D = window.PEDS, V = D.list, byId = new Map(V.map(v => [v.id, v])), label = Object.fromEntries(TYPES);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), slug = s => plain(s).replace(/ /g, '-');
for (const v of V) v.find = ' ' + [v.name, v.model, v.id, v.region, v.group, label[v.type]].map(plain).join(' ') + ' ' + plain(v.name).replace(/ /g, '');
const state = { type: 'all', group: '', place: '', shown: [], n: 0, open: null }, STEP = 90;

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
const vskin = v => `/vskin ${v.id}`, copyVskin = v => copy(vskin(v), 'Copied ' + vskin(v));
const plate = v => { const b = el('button', { className: 'plate', textContent: v.id, title: 'Copy ID ' + v.id }); b.setAttribute('aria-label', 'Copy ID ' + v.id + ', ' + v.name); b.onclick = () => copyId(v); return b; };

// ---------- the list
function bay(v) {
  const p = el('button', { className: 'pic' + (v.none ? ' none' : '') }); p.setAttribute('aria-label', 'Open ' + v.name); p.onclick = () => go('p-' + v.id);
  if (v.none) p.textContent = NONE[v.none] || 'No picture'; else p.append(el('img', { src: 'peds/t/' + v.id + '.webp', alt: '', loading: 'lazy', width: 240, height: 336 }));
  return el('article', { className: 'bay' }, p, el('h2', { className: 'name', textContent: v.name }), el('div', { className: 'foot' }, plate(v), el('small', { textContent: v.model, title: v.model })));
}
function more() { const a = state.shown.slice(state.n, state.n + STEP); state.n += a.length; $('lot').append(...a.map(bay)); }
function score(v, q) { const n = plain(v.name); return String(v.id) === q || v.model === q ? 0 : n === q ? 1 : n.startsWith(q) ? 2 : n.includes(' ' + q) ? 3 : 4; }
const inType = (v, k) => k === 'all' || v.type === k, groupOf = v => slug(v.group);
function chips(box, L, on, pick) { const x = box.scrollLeft; box.hidden = !L.length; box.replaceChildren(...L.map(([k, text, n]) => { const b = el('button', {}, text, el('span', { textContent: n.toLocaleString('en') })); b.setAttribute('aria-pressed', k === on); b.onclick = () => pick(k === on ? '' : k); return b; })); box.scrollLeft = x; }
const count = (L, f) => { const m = new Map(); for (const v of L) { const k = f(v); if (k) m.set(k, (m.get(k) || 0) + 1); } return m; };
function draw() {
  const q = plain($('q').value), words = q.split(' ').filter(Boolean), who = $('who').value, { type, group, place } = state;
  const found = V.filter(v => (!who || v.women === (who === 'w')) && words.every(w => v.find.includes(w))), here = found.filter(v => !place || v.region === place), sect = here.filter(v => inType(v, type));
  for (const b of $('types').children) { b.lastChild.textContent = here.filter(v => inType(v, b.dataset.t)).length.toLocaleString('en'); b.setAttribute('aria-pressed', b.dataset.t === type); }
  const G = count(sect, v => v.group), names = new Map(V.map(v => [groupOf(v), v.group])); if (group && !G.has(names.get(group))) G.set(names.get(group), 0);
  chips($('groups'), type === 'all' ? [] : [...G].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g, n]) => [slug(g), g, n]), group, k => to({ group: k }));
  const P = count(found.filter(v => inType(v, type) && (!group || groupOf(v) === group)), v => v.region); chips($('places'), PLACES.filter(p => P.get(p) || p === place).map(p => [p, p, P.get(p) || 0]), place, k => to({ place: k }));
  $('region').value = place;
  const L = sect.filter(v => !group || groupOf(v) === group), byName = $('sort').value === 'name'; L.sort((a, b) => byName ? a.name.localeCompare(b.name) || a.id - b.id : (q ? score(a, q) - score(b, q) : 0) || a.id - b.id);
  const start = document.querySelector('main').offsetTop - $('bar').offsetHeight, deep = scrollY > start; state.shown = L; state.n = 0; $('lot').replaceChildren();
  const what = [group ? names.get(group) : type === 'all' ? '' : label[type], place].filter(Boolean).join(', '); $('count').textContent = (what ? what + ': ' : '') + (L.length === 1 ? '1 ped' : L.length.toLocaleString('en') + ' peds');
  if (L.length) more(); else { const b = el('button', { textContent: 'Clear search and filters' }); b.onclick = () => { $('q').value = ''; $('who').value = ''; to({ type: 'all', group: '', place: '' }); draw(); }; $('lot').append(el('div', { className: 'empty' }, el('div', { textContent: 'No ped matches that. Try one word, or an ID such as 287.' }), b)); }
  if (deep) scrollTo({ top: start, behavior: 'instant' });
}

// ---------- one ped
function show(v) {
  state.open = v; $('bname').textContent = v.name; $('bplate').textContent = v.id; $('bplate').setAttribute('aria-label', 'Copy ID ' + v.id); $('bplate').onclick = () => copyId(v); $('vskin').onclick = () => copyVskin(v);
  $('bimg').hidden = !!v.none; $('bnone').hidden = !v.none; if (v.none) { $('bimg').removeAttribute('src'); $('bnone').textContent = NONE[v.none] || 'No picture'; } else { $('bimg').src = 'peds/' + v.id + '.webp'; $('bimg').alt = v.name; }
  const F = [['Model name', v.model], ['Listed under', label[v.type] + (v.group ? ', ' + v.group : '')], ['Region', v.region], ['Height', v.height && v.height.toFixed(2) + ' m']];
  $('facts').replaceChildren(...F.filter(([, x]) => x).map(([k, x]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: x }))));
  $('paint').hidden = !v.colours; $('colours').replaceChildren(...(v.colours || []).map(c => el('li', {}, el('span', { className: 'sw' }, ...c.map(i => { const e = el('i'); e.style.background = D.palette[i] || 'transparent'; return e; })))));
  const i = state.shown.indexOf(v); $('prev').disabled = i < 1; $('next').disabled = i < 0 || i >= state.shown.length - 1;
  if (!$('box').open) $('box').showModal(); $('box').scrollTop = 0;
}
const step = d => { const n = state.shown[state.shown.indexOf(state.open) + d]; if (n) go('p-' + n.id); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('shut').onclick = () => $('box').close(); $('link').onclick = () => copy(location.href, 'Copied the link to ' + state.open.name);
$('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
$('box').addEventListener('close', () => { state.open = null; if (/^#p-/.test(location.hash)) go(link()); });
$('box').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

// ---------- links: #police, #police/swat, #gangs/ballas, #crew/vice-city, ... and #p-287
function go(h) { if (location.hash.slice(1) === h) return route(); if (h) location.hash = h; else { history.replaceState(null, '', location.pathname + location.search); route(); } }
const link = (x = state) => [x.type !== 'all' && x.type, x.group, x.place && slug(x.place)].filter(Boolean).join('/'), to = x => go(link({ ...state, ...x }));
function route() {
  const h = location.hash.slice(1), m = h.match(/^p-(\d+)$/); if (m && byId.has(+m[1])) { if (!state.shown.length) draw(); return show(byId.get(+m[1])); }
  if ($('box').open) $('box').close(); const n = { type: 'all', group: '', place: '' };
  for (const p of h.split('/')) { const place = PLACES.find(x => slug(x) === p); if (label[p] && p !== 'all') n.type = p; else if (place) n.place = place; else { const v = V.find(v => v.group && groupOf(v) === p && (n.type === 'all' || v.type === n.type)); if (v) { n.group = p; n.type = v.type; } } }
  if (n.type !== state.type || n.group !== state.group || n.place !== state.place || !state.shown.length) { Object.assign(state, n); draw(); }
}

// ---------- start
$('lead').textContent = V.length.toLocaleString('en') + ' skins. Click a plate to copy the ID.';
$('types').append(...TYPES.map(([k, l]) => { const b = el('button', {}, l, el('span')); b.dataset.t = k; b.onclick = () => to({ type: k, group: '' }); return b; }));
$('region').append(el('option', { value: '', textContent: 'All regions' }), ...PLACES.map(p => el('option', { value: p, textContent: p })));
$('row').append(...ROW.map(i => byId.get(i)).filter(v => v && !v.none).map(v => { const b = el('button', {}, el('img', { src: 'peds/t/' + v.id + '.webp', alt: '', width: 240, height: 336 })); b.setAttribute('aria-label', 'Open ' + v.name); b.onclick = () => go('p-' + v.id); return b; }));
let wait; $('q').oninput = () => { clearTimeout(wait); wait = setTimeout(draw, 90); }; $('sort').onchange = $('who').onchange = draw; $('region').onchange = () => to({ place: $('region').value });
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !$('box').open) { e.preventDefault(); $('q').focus(); } });
const seen = new IntersectionObserver(x => { if (x[0].isIntersecting && state.n < state.shown.length) { more(); seen.unobserve($('more')); seen.observe($('more')); } }, { rootMargin: '900px' }); seen.observe($('more'));
addEventListener('hashchange', route); route();
