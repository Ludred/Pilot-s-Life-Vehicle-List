'use strict';
// Text put in front of the ID when a plate is clicked. '' copies "24"; '/givegun ' would copy "/givegun 24".
const COPY_PREFIX = '';
const ROW = [348, 29876, 356, 29777, 360];                                  // model IDs of the row at the top
const TYPES = [['all', 'All'], ['pistols', 'Pistols'], ['shotguns', 'Shotguns'], ['smgs', 'Submachine guns'], ['assault', 'Assault rifles'], ['snipers', 'Snipers'], ['heavy', 'Heavy'], ['thrown', 'Thrown'], ['melee', 'Melee'], ['gear', 'Gear'], ['gifts', 'Gifts']];
const ORIGINS = ['San Andreas', 'Vice City', 'Vice City Stories', 'Liberty City', 'Liberty City Stories', 'GTA Underground', 'Bullworth', 'Carcer', 'Cottonmouth', 'Justyyy pack', 'Project Eagle'];
const NONE = { missing: 'No picture yet' }, LEVELS = ['Beginner', 'Trained', 'Expert'];
const $ = id => document.getElementById(id), V = window.WEAPONS, byId = new Map(V.map(v => [v.id, v])), label = Object.fromEntries(TYPES);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), slug = s => plain(s).replace(/ /g, '-');
for (const v of V) { v.weapon = v.weapon || []; v.code = v.code || []; v.find = ' ' + [v.name, v.model, v.id, ...v.weapon, ...v.code, v.origin, v.group, label[v.type]].map(plain).join(' ') + ' ' + plain(v.name).replace(/ /g, ''); }
const last = v => v.skill ? v.skill[v.skill.length - 1] : null, most = v => last(v) ? last(v).health : Array.isArray(v.hits) ? Math.max(...v.hits) : -1, order = (a, b) => (a.weapon[0] ?? 1e6) - (b.weapon[0] ?? 1e6) || a.id - b.id;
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
const copyId = i => copy(COPY_PREFIX + i, 'Copied ' + COPY_PREFIX + i);
const plates = (v, big = '') => v.weapon.length ? v.weapon.map(i => { const b = el('button', { className: 'plate' + big, textContent: i, title: 'Copy weapon ID ' + i }); b.setAttribute('aria-label', 'Copy weapon ID ' + i + ', ' + v.name); b.onclick = () => copyId(i); return b; }) : [el('span', { className: 'noid', textContent: 'No weapon ID' })];
const model = v => { const b = el('button', { className: 'model', title: 'Copy model ID ' + v.id }, 'Model ' + v.id); b.onclick = () => copy(String(v.id), 'Copied model ID ' + v.id); return b; };

// ---------- the list
function bay(v) {
  const p = el('button', { className: 'pic' + (v.none ? ' none' : '') }); p.setAttribute('aria-label', 'Open ' + v.name); p.onclick = () => go('w-' + v.id);
  if (v.none) p.textContent = NONE[v.none] || 'No picture'; else p.append(el('img', { src: 'weapons/t/' + v.id + '.webp', alt: '', loading: 'lazy', width: 360, height: 224 }));
  return el('article', { className: 'bay' }, p, el('h2', { className: 'name' }, v.name, el('small', { textContent: v.origin })), el('div', { className: 'foot' }, plates(v)[0], model(v)));
}
function more() { const a = state.shown.slice(state.n, state.n + STEP); state.n += a.length; $('lot').append(...a.map(bay)); }
function score(v, q) { const n = plain(v.name); return v.weapon.some(i => String(i) === q) ? -1 : String(v.id) === q || v.model === q ? 0 : n === q ? 1 : n.startsWith(q) ? 2 : n.includes(' ' + q) ? 3 : 4; }
const inType = (v, k) => k === 'all' || v.type === k, groupOf = v => slug(v.group);
function chips(box, L, on, pick) { const x = box.scrollLeft; box.hidden = !L.length; box.replaceChildren(...L.map(([k, text, n]) => { const b = el('button', {}, text, el('span', { textContent: n.toLocaleString('en') })); b.setAttribute('aria-pressed', k === on); b.onclick = () => pick(k === on ? '' : k); return b; })); box.scrollLeft = x; }
const count = (L, f) => { const m = new Map(); for (const v of L) { const k = f(v); if (k) m.set(k, (m.get(k) || 0) + 1); } return m; };
function draw() {
  const q = plain($('q').value), words = q.split(' ').filter(Boolean), { type, group, place } = state;
  const found = V.filter(v => words.every(w => v.find.includes(w))), here = found.filter(v => !place || v.origin === place), sect = here.filter(v => inType(v, type));
  for (const b of $('types').children) { b.lastChild.textContent = here.filter(v => inType(v, b.dataset.t)).length.toLocaleString('en'); b.setAttribute('aria-pressed', b.dataset.t === type); }
  const G = count(sect, v => v.group), names = new Map(V.filter(v => v.group).map(v => [groupOf(v), v.group])); if (group && !G.has(names.get(group))) G.set(names.get(group), 0);
  chips($('groups'), type === 'all' || G.size < 2 && !group ? [] : [...G].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g, n]) => [slug(g), g, n]), group, k => to({ group: k }));
  const P = count(found.filter(v => inType(v, type) && (!group || groupOf(v) === group)), v => v.origin); for (const o of $('origin').options) if (o.value) o.textContent = o.value + ' (' + (P.get(o.value) || 0) + ')';
  $('origin').value = place;
  const L = sect.filter(v => !group || groupOf(v) === group), by = $('sort').value; L.sort((a, b) => by === 'name' ? a.name.localeCompare(b.name) || order(a, b) : by === 'health' ? most(b) - most(a) || order(a, b) : (q ? score(a, q) - score(b, q) : 0) || order(a, b));
  const start = document.querySelector('main').offsetTop - $('bar').offsetHeight, deep = scrollY > start; state.shown = L; state.n = 0; $('lot').replaceChildren();
  const what = [group ? names.get(group) : type === 'all' ? '' : label[type], place].filter(Boolean).join(', '); $('count').textContent = (what ? what + ': ' : '') + (L.length === 1 ? '1 weapon' : L.length.toLocaleString('en') + ' weapons');
  if (L.length) more(); else { const b = el('button', { textContent: 'Clear search and filters' }); b.onclick = () => { $('q').value = ''; to({ type: 'all', group: '', place: '' }); draw(); }; $('lot').append(el('div', { className: 'empty' }, el('div', { textContent: 'No weapon matches that. Try one word, or an ID such as 24.' }), b)); }
  if (deep) scrollTo({ top: start, behavior: 'instant' });
}

// ---------- one weapon
const num = x => String(Math.round(x * 10) / 10);
function stats(v) {
  const S = v.skill; if (!S) return v.hits && v.hits !== 'own' ? [el('p', { className: 'soft', textContent: 'The numbers are the hits of its combo. They come from the game files, the server can change them.' })] : [];
  const pellets = v.type === 'shotguns', many = S.length > 1, row = (tag, ...c) => el('tr', {}, ...c.map((x, i) => el(many && !i && tag === 'td' ? 'th' : tag, { textContent: x })));
  const t = el('table', { className: 'skill' }, el('thead', {}, row('th', ...(many ? ['Skill'] : []), pellets ? 'Health per pellet' : 'Health per hit', 'Magazine', 'Range')), el('tbody', {}, ...S.map(s => row('td', ...(many ? [LEVELS[s.level]] : []), num(s.health), s.clip + (s.two ? ' (two guns)' : ''), num(s.range) + ' m'))));
  return [t, el('p', { className: 'soft', textContent: 'From the game files. The server can change the damage.' })];
}
function show(v) {
  state.open = v; $('bname').textContent = v.name; $('bplate').replaceChildren(...plates(v, ' big'));
  $('bimg').hidden = !!v.none; $('bnone').hidden = !v.none; if (v.none) { $('bimg').removeAttribute('src'); $('bnone').textContent = NONE[v.none] || 'No picture'; } else { $('bimg').src = 'weapons/' + v.id + '.webp'; $('bimg').alt = v.name; }
  const F = [['Model ID', Object.assign(model(v), { textContent: v.id })], ['Model name', v.model], ['Name in the game files', v.code.join(', ')], ['Listed under', label[v.type] + (v.group && plain(v.group) !== plain(label[v.type]) ? ', ' + v.group.toLowerCase() : '')], ['Comes from', v.origin], ['Length', v.length && v.length + ' cm'], ['Health per hit', v.hits === 'own' ? 'Uses your own fighting style' : v.hits && [...new Set(v.hits)].map(num).join(', ')]];
  $('facts').replaceChildren(...F.filter(([, x]) => x).map(([k, x]) => el('div', {}, el('dt', { textContent: k }), el('dd', {}, x))));
  $('stats').replaceChildren(...stats(v));
  const i = state.shown.indexOf(v); $('prev').disabled = i < 1; $('next').disabled = i < 0 || i >= state.shown.length - 1;
  if (!$('box').open) $('box').showModal(); $('box').scrollTop = 0;
}
const step = d => { const n = state.shown[state.shown.indexOf(state.open) + d]; if (n) go('w-' + n.id); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('shut').onclick = () => $('box').close(); $('link').onclick = () => copy(location.href, 'Copied the link to ' + state.open.name);
$('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
$('box').addEventListener('close', () => { state.open = null; if (/^#w-/.test(location.hash)) go(link()); });
$('box').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

// ---------- links: #pistols, #pistols/revolvers, #melee/knives, #smgs/vice-city, ... and #w-348 (model ID)
function go(h) { if (location.hash.slice(1) === h) return route(); if (h) location.hash = h; else { history.replaceState(null, '', location.pathname + location.search); route(); } }
const link = (x = state) => [x.type !== 'all' && x.type, x.group, x.place && slug(x.place)].filter(Boolean).join('/'), to = x => go(link({ ...state, ...x }));
function route() {
  const h = location.hash.slice(1), m = h.match(/^w-(\d+)$/); if (m && byId.has(+m[1])) { if (!state.shown.length) draw(); return show(byId.get(+m[1])); }
  if ($('box').open) $('box').close(); const n = { type: 'all', group: '', place: '' };
  for (const p of h.split('/')) { const place = ORIGINS.find(x => slug(x) === p); if (label[p] && p !== 'all') n.type = p; else if (place) n.place = place; else { const v = V.find(v => v.group && groupOf(v) === p && (n.type === 'all' || v.type === n.type)); if (v) { n.group = p; n.type = v.type; } } }
  if (n.type !== state.type || n.group !== state.group || n.place !== state.place || !state.shown.length) { Object.assign(state, n); draw(); }
}

// ---------- start
$('lead').textContent = V.length.toLocaleString('en') + ' weapons and items. Click a plate to copy the weapon ID.';
$('types').append(...TYPES.map(([k, l]) => { const b = el('button', {}, l, el('span')); b.dataset.t = k; b.onclick = () => to({ type: k, group: '' }); return b; }));
$('origin').append(el('option', { value: '', textContent: 'From anywhere' }), ...ORIGINS.map(p => el('option', { value: p, textContent: p })));
$('row').append(...ROW.map(i => byId.get(i)).filter(v => v && !v.none).map(v => { const b = el('button', {}, el('img', { src: 'weapons/t/' + v.id + '.webp', alt: '', width: 360, height: 224 })); b.setAttribute('aria-label', 'Open ' + v.name); b.onclick = () => go('w-' + v.id); return b; }));
let wait; $('q').oninput = () => { clearTimeout(wait); wait = setTimeout(draw, 90); }; $('sort').onchange = draw; $('origin').onchange = () => to({ place: $('origin').value });
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !$('box').open) { e.preventDefault(); $('q').focus(); } });
const seen = new IntersectionObserver(x => { if (x[0].isIntersecting && state.n < state.shown.length) { more(); seen.unobserve($('more')); seen.observe($('more')); } }, { rootMargin: '900px' }); seen.observe($('more'));
addEventListener('hashchange', route); route();
