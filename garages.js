'use strict';
// Garages: one list, filtered by region and kind. Position is the bottom-left corner of the garage.
const TYPES = { 1: 'Script garage', 3: 'Save garage', 4: 'Park save garage', 5: 'Army warehouse', 6: "Pay 'n' Spray", 7: 'Bomb shop (timed)', 9: 'Bomb shop (remote)', 16: 'Safehouse garage' };
const $ = id => document.getElementById(id), G = window.GARAGES;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const kind = g => TYPES[g.type] || 'Type ' + g.type;
const carsText = g => g.cars < 0 ? 'No car limit' : g.cars === 1 ? '1 car' : g.cars + ' cars';
const xyz = p => p.map(x => x.toFixed(2)).join(', ');
G.forEach(g => { g.find = ' ' + [g.name, g.garage, g.region, kind(g)].map(plain).join(' ') + ' ' + plain(g.name).replace(/ /g, ''); });

// ---------- copy
let timer;
function toast(t) { const b = $('toast'); b.textContent = t; b.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => b.classList.remove('on'), 1800); }
async function copy(text, said) {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = el('textarea', { value: text }); t.style.position = 'fixed'; document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove();
    if (!ok) return toast('Copy was blocked. It is ' + text);
  }
  toast(said);
}

// ---------- filters
function fill(sel, first, L) { sel.replaceChildren(el('option', { value: '', textContent: first }), ...L.map(([v, t]) => el('option', { value: v, textContent: t }))); }
const regions = [...new Set(G.map(g => g.region))].sort((a, b) => a.localeCompare(b));
const kinds = [...new Set(G.map(kind))].sort((a, b) => a.localeCompare(b));
fill($('region'), 'All regions', regions.map(r => [r, r]));
fill($('type'), 'All kinds', kinds.map(k => [k, k]));

// ---------- list
function row(g) {
  const b = el('button', { className: 'gcopy', textContent: 'Copy position', title: xyz(g.pos) });
  b.setAttribute('aria-label', 'Copy position of ' + g.name + ', ' + g.region);
  b.onclick = () => copy(xyz(g.pos), 'Copied the position of ' + g.name);
  return el('article', { className: 'gbay' },
    el('div', { className: 'ginfo' },
      el('h2', { className: 'gname', textContent: g.name }),
      el('p', { className: 'gmeta', textContent: g.region + ' · ' + kind(g) + ' · ' + carsText(g) + (g.name !== g.garage ? ' · ' + g.garage : '') })),
    b);
}
function draw() {
  const q = plain($('q').value), r = $('region').value, k = $('type').value;
  const words = q.split(' ').filter(Boolean);
  const L = G.filter(g => (!r || g.region === r) && (!k || kind(g) === k) && (!q || words.every(w => g.find.includes(' ' + w)))).sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name));
  $('count').textContent = L.length === 1 ? '1 garage' : L.length + ' garages';
  if (L.length) $('list').replaceChildren(...L.map(row));
  else $('list').replaceChildren(el('div', { className: 'empty', textContent: 'No garage matches that. Try one word, such as pay.' }));
}
['q', 'region', 'type'].forEach(id => $(id).addEventListener('input', draw));
draw();
