# Will Z's Collection

A one-page site (records + Lego) hosted on Netlify at https://willsrecords.netlify.app.

## How it deploys

- Netlify publishes the branch `claude/lego-sets-inventory-tab-433xtc` automatically on every push.
- Always commit and push to **that branch**. A push to any other branch does not go live.
- There is no build step. `index.html` is the page; photos live in `img/` (record covers in `img/rec/<id>.jpg`). Also `og.png`, `forms.html`, `robots.txt`, `apple-touch-icon.png`, and the visit logger in `netlify/edge-functions/`.

## The "+ Add" buttons and the inbox

Each tab shows a "+ Add" button to every visitor. It opens a form where you snap a photo (record cover or Lego box) and can add an optional note. A one-time "add code" is asked the first time and remembered on that device; the server rejects anything without the right code, so only Will and Milli can actually add.

Record cards show their value (`lo`–`hi`) in purple under the album title, like the Lego cards.

The form posts to the Netlify Function `netlify/functions/add-item.mjs` (`/api/add`). That function uses the GitHub API to commit the photo to `img/inbox/<id>.jpg` and add an entry to `inbox.json` on the deploy branch, so it appears on the site as a "Just added" card about a minute later. It needs two Netlify environment variables: `GITHUB_TOKEN` (fine-grained token, Contents read/write on this repo only) and `ADD_CODE` (the add code).

### Processing the inbox

`inbox.json` is a list of `{"id","kind":"record"|"lego","img","note","by","at"}`. For each entry:

- Look at the photo (and the note). For a record, work out artist/composer, album/work and year; for Lego, the set number (and quantity if the note or photo says so, otherwise 1).
- Look up the value as described below and add it to `REC` or `LEGO` exactly as in the sections below. For a record, save the photo as `img/rec/<new id>.jpg` resized to about 600px (Pillow `thumbnail((600,600))`, quality 80). For Lego, raise `qty` if the set is already listed.
- Then delete `img/inbox/<id>.jpg` and remove the entry from `inbox.json` (leave `[]` when empty).
- If you really cannot identify an item, leave it in the inbox and add `"stuck":true` to its entry (the card then says Claude couldn't identify it yet) and say so in your report.

## Adding a Lego set

Lego cards render from the `const LEGO=[...]` array in `index.html` (inside the Lego tab panel). Add one object per set:

```js
{"num":"10316","name":"Rivendell","qty":1,"lo":450,"hi":550,"retired":false,"retire":"Dec 2027","retireKey":"2027-12","sellFrom":2029,"sellTo":2030,"sell":"Holiday 2029 to 2030"}
```

- `num`: the LEGO set number. The box photo loads automatically from Rebrickable using it, so no photo is needed.
- `qty`: number of sealed boxes Will owns. If he already has the set, raise `qty` instead of adding a duplicate.
- `lo` / `hi`: estimated new/sealed resale value **per box** in USD. Look it up (BrickEconomy, Brickfact, Brick Ranker, BrickPicker) and use a range that spans the trackers.
- `retired`: true once LEGO has stopped selling it. `retire` is shown as "Retired Nov 2024" or "Retiring est. Dec 2027"; `retireKey` is the same date as `YYYY-MM` for sorting.
- `sellFrom` / `sellTo`: holiday seasons to sell in, usually 2 to 4 years after retirement. `sell` is the label, e.g. "Holiday 2029 to 2030".
- Optional: `"paid":79.99` (price paid per box; the card then shows the gain), `"note":"Purchased at $79.99 each"` and `"chip":["confirm","Arrival and seals to confirm"]`.

Counts, totals, the Ready to sell row and the Retired / In stores filter all update from the array by themselves. Do not hand-edit those numbers.

## Adding a record

Records render from the `const REC=[...]` array in `index.html`. Each record needs a photo:

```js
{"id": 3852, "comp": "Bob Marley", "work": "Legend", "year": 1984, "lo": 20, "hi": 40, "fam": "Reggae", "sell": "Discogs / eBay", "img": "img/rec/3852.jpg"}
```

- `id`: any number not already used (use the highest existing id + 1).
- `comp`: artist or composer. `work`: album / work title.
- `lo` / `hi`: estimated value in USD (Discogs sold prices are the best guide); `null` if unknown.
- `fam`: the group it belongs to. Reuse a name from `FAM_ORDER` when it fits; a new name is fine and sorts after them.
- `img`: path to Will's photo of the cover, saved as `img/rec/<id>.jpg`, resized to about 600px on the long side, JPEG quality about 80 (Python + Pillow: open, `thumbnail((600,600))`, save). Do not inline base64 into `index.html`; it makes the page huge.

The Records stats (count, value, families) update by themselves.

## Sold items

Sold items are plain HTML cards in the "Sold" section of the Lego panel (`<article class="lego is-sold">`). Copy an existing card. Use the sale price before fees for "Sold for $X" and put the after-fees amount in the small line under it. The "Sold to date, after fees" stat and the `$X after fees` total in that section header add up what was actually received after fees (use the sale price when there were no fees, e.g. cash sales). Update both whenever an item sells.

## Style rules

- Never use em dashes in visible copy.
- Keep the existing design: fonts, colors and card styles are already defined in the `<style>` block.
- Two fonts only, the same on both tabs: Instrument Serif (`--display`) for headlines, big stats numbers, section titles and item names; Inter (`--cereal`, also `--serif`) for everything else: buttons, labels, prices and body text. Don't bring back Sora or a third font.
- Prices in the Lego tab are estimates; say "est." for retirement dates LEGO has not confirmed.

## Check before pushing

Open `index.html` in a browser (or a headless browser) and confirm the new item shows, the totals changed, and the console has no errors.
