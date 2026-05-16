# BrightSkyRadar
A Web Component that fetches and displays BrightSky radar precipitation data as an animated overlay on OpenStreetMap tiles.
```js
`<bright-sky-radar lat="48.8" lon="9.08" dist="100000" size="512"></bright-sky-radar>`
```

## Disclaimer
Component was built in a hurry, mainly by AI and still needs to be cleaned up.

## test build

```bash
npm run test
```

- Run to build  `test/test.html`.
- Open `test/test.html` in a browser to view the `bright-sky-radar` component.

Notes:
- The component fetches data from `https://api.brightsky.dev/radar` and map tiles from `https://tile.openstreetmap.org/`.
- Network access is required to load radar data and map tiles.

## usage

- Include `src/bright-sky-radar.js`
- Add the element to your page: `<bright-sky-radar lat="48.8" lon="9.06" dist="100000" size="512"></bright-sky-radar>`.

## BrightSkyRadar Class overview:

### Methods overview

- `constructor()` : initializes internal state and member variables.
- `connectedCallback()` : renders the component, starts fetching data and starts the refresh timer.
- `disconnectedCallback()` : stops animation and refresh timers when element is removed.
- `attributeChangedCallback(name, oldValue, newValue)` : responds to `lat`, `lon`, `dist`, and `size` changes.
- `render()` : creates DOM elements (container, loading, timeInfo, canvas) and assigns them to members.
- `fetchRadarData()` : downloads radar JSON from BrightSky, processes frames, prepares canvases and timestamps, loads map tiles, and starts animation.
- `renderRadarToCanvas(data)` : renders a 2D precipitation array to an offscreen canvas and returns it.
- `updateDisplay()` : draws the map mosaic and current radar frame onto the visible canvas and updates the time label.
- `startAnimation()` / `stopAnimation()` : control playback of radar frames; `animate()` advances frames on a timer.
- `startRefresh(intervalMs)` / `stopRefresh()` : start/stop the periodic data refresh interval (default 5 minutes).
- `loadMapTilesForBounds(bounds, zoom)` : downloads required OSM tiles, composes a mosaic canvas, and computes a source rectangle for cropping.
- `loadTileImage(zoom, tileX, tileY)` : helper that returns a Promise resolving to an Image or null for missing tiles.
- Tile/projection helpers: `lonToTileX(lon, zoom)`, `latToTileY(lat, zoom)`, `buildViewportBounds(...)`, and `buildViewportBoundsFromDistance(...)`.

These methods expose a compact API for embedding and controlling the `bright-sky-radar` Web Component in pages.

## TODOs:
- clean up slop / validity checks etc
- cache openstreetmap tiles
- ensure openstreetmap TOS / referer etc correct 