# Pilot's Life Vehicles

A static site with every vehicle on the server: pictures, IDs, colours, handling, dealerships and prices. No framework and no build step for the page itself. It also opens by double-clicking `index.html`.

## Change dealerships and prices

1. Open `editor.html` on the site (add `editor.html` to the end of the address).
2. Pick a dealership or add one, set its area and position, add vehicles and prices. Two dealerships can have the same name in different areas, such as Sports Cars in San Andreas and in Liberty City.
3. Press **Copy file**, then **Open the file on GitHub**. Select everything there, paste, and commit.

The site updates by itself a minute later. The editor sends nothing anywhere and keeps your draft in your browser. The data is in `data/dealerships.js`.

## Peds

`peds.html` shows every ped and skin. The data is in `data/peds.js`, one line per ped, and can be changed by hand: `name`, `type` (the section), `group` and `region`. A ped with `"none":"revealing"` is listed without a picture. Pictures are in `peds/`, the small ones in `peds/t/`, all drawn to the same scale.

Links you can share: `peds.html#crew`, `#police/swat`, `#gangs/ballas`, `#army/vice-city`, and `#p-287` for one ped. `COPY_PREFIX` at the top of `peds.js` is the text in front of a copied ID, for example `'/skin '`.

## Weapons

`weapons.html` shows every weapon and item. The data is in `data/weapons.js`, one line per model, and can be changed by hand: `name`, `type` (the section), `group` and `origin`. `id` is the model ID, `weapon` the weapon ID or IDs. The damage, magazine and range come from `weapon.dat` and `melee.dat`. Pictures are in `weapons/`, the small ones in `weapons/t/`.

Links you can share: `weapons.html#pistols`, `#pistols/revolvers`, `#melee/knives`, `#smgs/vice-city`, and `#w-348` for one weapon (its model ID). `COPY_PREFIX` at the top of `weapons.js` is the text in front of a copied ID.

## Interiors

`interiors.html` shows the interiors. The data is in `data/interiors.js`, one line per interior, and can be changed by hand: `name`, `type` (the section) and `place` (the map). `interior` is the interior ID, `pos` where a player stands, `angle` the way he faces, `doors` the places outside that lead in. Pictures are in `interiors/`: `carls.webp` from the door, `carls-top.webp` from above, and the small ones in `interiors/t/`.

Links you can share: `interiors.html#food`, `#shops/vice-city`, and `#i-carls` for one interior. `COPY_PREFIX` at the top of `interiors.js` is the text in front of a copied ID.

## Edit the GPS roads

Open `gps.html` on the site (the link is at the top of the front page), and open your `pecore_gps_graph.pegg` in it. The file is not uploaded: the page works on your own computer and saves the changed file there. Keep a backup of the original. The page is a single file and also works by double-clicking it. On the site it uses the same map as the dealerships.

## Update the map

Needs Python with numpy and Pillow.

```
python tools/build_map.py radar.img
```

It reads the game's `radar.img` (radar00.txd and so on) and rewrites `map/` and `data/map.js`. To lay extra tiles on top, add `--over PL_radar_txd.zip SKP_radar_txd.zip`.

## Links you can share

- `#dealerships`, `#dealerships/liberty-city`, `#dealerships/san-andreas-sports-cars`
- `#aircraft`, `#cars`, `#planes`, `#helicopters`, `#bikes`, `#boats`, `#trains`, `#trailers`
- `#police`, `#cars/taxis`, `#cars/police/vice-city`: a group, and a region if you want
- `#v-411` opens one vehicle
- `#credits` goes to the authors

## Things you may want to change

- `data/pilotslife.js`: how Pilot's Life sorts the custom vehicles, for shops and for missions. Same format as the groups.
- `data/names.js`: the server's names where they differ from the game files (409 is Limousine on the server, Stretch in the game). The site shows both and search finds both.
- `data/groups.js`: the groups (Police, Taxis, Sports cars, ...), a name and a list of vehicle IDs each. A new car that is in no group shows up under Everyday cars.
- `COPY_PREFIX` at the top of `app.js`: text in front of a copied ID. `''` copies `411`, `'/v '` copies `/v 411`.
- `ROW` at the top of `app.js`: the five vehicles in the first row. Run the builder again with `--redo --ids` for a new one, so it gets its larger picture.
- Colours and fonts are at the top of `style.css`.

## Update the vehicles

Needs Node.js, and Python with numpy and Pillow.

```
node tools/export_vehicles.js "C:\Games\GTA San Andreas"
python tools/build_site.py vehicles_upload
```

The builder skips pictures that already exist, so you can stop it and start it again. `--redo --ids 411` draws one vehicle again. Names, handling and colours are read fresh every time.

Don't push `vehicles_upload` or `radar.img` to GitHub: those are other people's files. `.gitignore` already keeps them out.

The map view uses Leaflet (BSD 2-Clause, see `leaflet/LICENSE.txt`).
