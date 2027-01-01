# Project Eagle vehicles

A static site with every vehicle in the mod: pictures, IDs, colours and handling. No framework and no build step for the page itself. It also opens by double-clicking `index.html`.

## Put it on GitHub Pages

1. Make a new repository and push everything in this folder to it, including `.nojekyll`.
2. On GitHub: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.

## Links you can share

- `#aircraft`, `#cars`, `#planes`, `#helicopters`, `#bikes`, `#boats`, `#trains`, `#trailers`
- `#police`, `#cars/taxis`, `#cars/police/vice-city`: a group, and a region if you want
- `#v-411` opens one vehicle
- `#credits` goes to the authors

## Things you may want to change

At the top of `app.js`:

- `COPY_PREFIX`: text in front of a copied ID. `''` copies `411`, `'/v '` copies `/v 411`.
- `ROW`: the five vehicles in the first row. Run the builder again with `--redo --ids` for a new one, so it gets its larger picture.

The groups (Police, Taxis, Sports cars, ...) are in `data/groups.js`: a name and a list of vehicle IDs each. A new car that is in no group shows up under Everyday cars.

Colours and fonts are at the top of `style.css`.

## Update the vehicles

Needs Node.js, and Python with numpy and Pillow.

```
node tools/export_vehicles.js "C:\Games\GTA San Andreas"
python tools/build_site.py vehicles_upload
```

The builder skips pictures that already exist, so you can stop it and start it again. `--redo --ids 411` draws one vehicle again. Names, handling and colours are read fresh every time.

Don't push `vehicles_upload` to GitHub: those are other people's models. `.gitignore` already keeps it out.
