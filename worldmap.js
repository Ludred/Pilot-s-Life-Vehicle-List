'use strict';
// The 48,000 x 48,000 map, used by index.html and editor.html. Tiles are made by tools/build_map.py.
window.WorldMap = (() => {
  const M = window.MAP; let ready;
  const load = () => ready ||= new Promise((ok, no) => {
    const c = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'leaflet/leaflet.css' }), s = Object.assign(document.createElement('script'), { src: 'leaflet/leaflet.js', onload: ok, onerror: no }); document.head.prepend(c); document.head.append(s);
  });
  const at = s => [s.y, s.x], placed = s => Number.isFinite(s.x) && Number.isFinite(s.y);
  // shops: [{name, x, y}], pick(shop) on a pin, click(x, y) on the map
  async function make(box, { pick, click } = {}) {
    await load(); const L = window.L, k = M.grid * 256 / (2 * M.half) / 2 ** M.top, have = M.levels.map(([g, l]) => [g, new Set(l)]);
    const crs = L.extend({}, L.CRS.Simple, { transformation: new L.Transformation(k, k * M.half, -k, k * M.half) }), all = L.latLngBounds([-M.half, -M.half], [M.half, M.half]);
    const map = L.map(box, { crs, minZoom: 1, maxZoom: M.top + 2, zoomSnap: .5, maxBounds: all.pad(.05), scrollWheelZoom: false, wheelPxPerZoomLevel: 90, attributionControl: false });
    const Tiles = L.GridLayer.extend({ createTile(c, done) {
      const [g, s] = have[c.z] || [0, new Set()]; if (c.x < 0 || c.y < 0 || c.x >= g || c.y >= g || !s.has(c.y * g + c.x)) { setTimeout(done); return document.createElement('div'); }
      const i = document.createElement('img'); i.alt = ''; i.onload = () => done(null, i); i.onerror = () => done(1, i); i.src = 'map/' + c.z + '-' + c.x + '-' + c.y + '.webp'; return i; } });
    new Tiles({ maxNativeZoom: M.top, maxZoom: M.top + 2, bounds: all, keepBuffer: 3 }).addTo(map);
    box.style.background = M.sea; map.fitBounds([[-6500, -9500], [6500, 4500]]);
    if (click) map.on('click', e => click(Math.round(e.latlng.lng), Math.round(e.latlng.lat)));
    // the wheel zooms once the mouse moves over the map, so scrolling the page past the map does not get stuck in it
    if (click) map.scrollWheelZoom.enable(); else { box.addEventListener('mousemove', e => { if (e.movementX || e.movementY) map.scrollWheelZoom.enable(); }); box.addEventListener('mouseleave', () => map.scrollWheelZoom.disable()); }
    const pins = L.layerGroup().addTo(map);
    return { map,
      draw(shops, on) {
        pins.clearLayers();
        for (const [i, s] of shops.filter(placed).entries()) {
          const n = shops.filter(placed).slice(0, i).filter(o => Math.hypot(o.x - s.x, o.y - s.y) < 60).length, under = n % 2 === 1;      // same building: labels above, below, above the first one, ...
          const t = document.createElement('span'); t.textContent = s.name; if (n > 1) t.style.translate = '-50% ' + (under ? 1 : -1) * (n >> 1) * 29 + 'px';
          L.marker(at(s), { icon: L.divIcon({ className: 'pin' + (s === on ? ' on' : '') + (under ? ' under' : ''), html: t, iconSize: null }), title: s.name + (s.area ? ', ' + s.area : ''), alt: s.name, keyboard: true, zIndexOffset: s === on ? 1000 : 0 }).on('click', () => pick && pick(s)).addTo(pins);
        }
      },
      show(shops, on, zoom = M.top) {
        map.invalidateSize(); const p = shops.filter(placed);
        if (on && placed(on)) map.setView(at(on), Math.max(zoom, map.getZoom())); else if (!on && p.length) map.fitBounds(L.latLngBounds(p.map(at)).pad(.25), { maxZoom: M.top - 1 });
      } };
  }
  return { make, placed };
})();
