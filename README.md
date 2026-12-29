# BrightSkyRadar
A web component that fetches and displays [BrightSky](https://brightsky.dev/) radar precipitation data for Germany.

![BrightSky web component example](doc/example.png)

Disclaimer: The example latitude and longitude do not represent the developer’s actual location.

## Features

- It fetches radar data from the BrightSky radar API, renders frames on canvas elements, and creates an animation.
- Initial fetch loads one hour of history and one hour of forecast data.
- Incremental fetches load only the most recent data frame and updated forecast.
- Incremental fetches are triggered every five minutes.
- Provides an interactive frame timeline and play/pause controls.

## Build

```bash
npm run build
```

- This creates a `dist` folder containing:
- `brightsky-radar.js`
- `inline.html`
- `index.html`

### Standalone HTML (inline.html)

- Open `inline.html` in a browser. 
- Copy and run anywhere

### Webserver HTML (index.html)

- The web server serves `index.html` and `brightsky-radar.js`
```bash
npm run serve
```
- Open the address printed to the terminal (e.g. `Server running at http://localhost:8003`)
- Use **Build HTML** to download a standalone `brightsky-radar.html` file.
- The downloaded file includes the HTML component implementation dispays it using the selected latitude, longitude, distance, and size values; it does not require `brightsky-radar.js` or the repository's other files.

### Include into your webpage

- Copy `brightsky-radar.js` to your project
- Include the component using a module script
```html
  <script type="module" src="./brightsky-radar.js"></script>
```

- Add the custom element to the page
```html
  <brightsky-radar lat="48.8" lon="9.06" dist="100000" size="512"></brightsky-radar>
```

## BrightSkyRadar element overview

### Public attributes

| Attribute | Required | Description |
|---|---:|---|
| `lat` | Yes | Latitude |
| `lon` | Yes | Longitude |
| `dist` | Yes | Distance/radius in meters |
| `size` | No | Maximum square canvas size in pixels; defaults to 800 |
| `background-src` | No | Image data URL or URL drawn behind the radar canvas |

Size is also constrained by the elements available width.


## Roadmap:
- improve layouting / remove size attribute