# Astral Atlas

Open index.html in Chrome. No server or build step is needed. Maps load from HoYoverse's servers, so you need an internet connection.

## Play with friends

Put the game on GitHub Pages (below), press Friends, enter a name, create a lobby and send the invite link. Up to 8 players. Your screenshots go straight from your browser to theirs, so keep your tab open.

## Put it online

1. Create a public repository on GitHub.
2. Upload index.html, style.css, app.js, map.js, maps.js, library.js and rooms.js.
3. In Settings, Pages, choose Deploy from a branch, main, / (root), and Save.
4. Optional: to let people play without you, Export your locations, rename the file to locations.json and upload it too. It is public, so hide your UID first.

## Add locations

1. Take in-game screenshots with the interface, and your UID, hidden.
2. Select Add screenshots, or Locations during a game, then Add images. You can also drop or paste them. Several at once is fine.
3. For each one, pick the world, area and floor, click where you stood, then select Save marker.
4. Select a saved image to move its marker or delete it.
5. Mark each one easy, medium or hard. During a game, pick a difficulty at the top to play only those.
6. Select Play. Each game uses up to 5 random locations.

Locations are saved in this Chrome profile, for this folder. Turn on auto backup under Locations to keep a copy in a file that updates after every change. Chrome may ask for permission to edit it again after a restart. To restore, use Import and choose that file. Import replaces the saved locations.

## Code

- app.js: rounds, scoring and the screenshot viewer. map.js: map view and area picker. library.js: the editor and storage (IndexedDB).
- rooms.js: lobbies and live rounds, over PeerJS.
- maps.js: the list of areas, taken from HoYoLAB's interactive map. After a game patch, refresh it with `node update-maps.mjs`.
- A guess within 2% of the map diagonal earns 5,000 points, then the score decays. The wrong area or floor earns zero.
- Tests: `node .test/check.cjs`, then `node .test/check-library.cjs` and `node .test/check-rooms.cjs` (needs internet), from this folder. Uses Chrome with an isolated profile.
