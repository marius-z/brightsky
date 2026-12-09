# BrightSkyRadar
A Web Component that fetches and displays [BrightSky](https://brightsky.dev/) radar precipitation data. (Germany only)

![WebApp](doc/example.png)

## Features

- The component fetches radar data from `https://api.brightsky.dev/radar`, renders data to canvases and creates an animation.
- Initial fetch loads one hour of history and one hour of forecast data.
- Incremental fetches load only load most recent data frame and new forecast.
- Incremental fetches triggered every 5 minutes.
- Interactive frame timeline, play/pause controls.

## Build

```bash
npm run build
```

- creates the `dist` folder containing
- `brightsky-radar.js`
- `inline.html`
- `index.html`

### Standalone html (inline.html)

- Open `inline.html` in a browser. 
- Copy and run anywhere

### Webserver html (index.html)

- Webserver serves `index.html` and `brightsky-radar.js`
```bash
npm run serve
```
- Open the address printed to console (e.g. `Server running at http://localhost:8003`)

### Include into your webpage

- Copy `brightsky-radar.js` to your project
- Add the script file
```html
  <script type="module" src="./brightsky-radar.js"></script>
```

- Add the element to your page
```html
  <brightsky-radar lat="48.8" lon="9.06" dist="100000" size="512"></brightsky-radar>
```

## BrightSkyRadar Element/Class overview:

### Public attributes

| Attribute | Required | Description |
|---|---:|---|
| `lat` | Yes | Latitude |
| `lon` | Yes | Longitude |
| `dist` | Yes | Distance/radius in meters |
| `size` | No | Maximum square canvas size in pixels; defaults to 800 |


## TODOs:
- include osm background & cache from ts version
- improve layouting / remove size attribute