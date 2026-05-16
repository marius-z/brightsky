class BrightSkyRadar extends HTMLElement {
  static observedAttributes = ['lat', 'lon', 'dist', 'size'];

  constructor() {
    super();
    this.initialized = false;
    this.connected = false;
    this.radarData = [];
    this.radarCanvases = [];
    this.radarTimestamps = [];
    this.currentIndex = 0;
    this.isAnimating = false;
    this.animationFrameId = null;
    this.refreshIntervalId = null;
    this.animationSpeed = 100;
    this.canvas = null;
    this.mapMosaicCanvas = null;
    this.mapSourceRect = null;
    this.currentViewportBounds = null;
    this.mapZoom = 7;
    this.mapTileMargin = 0;
    this.radarCellKm = 1;
    this.ctx = null;
    this.loading = null;
    this.timeInfo = null;
  }

  connectedCallback() {
    if (!this.initialized) {
      this.render();
    }
    this.connected = true;
    this.fetchRadarData();
    this.startRefresh();
  }

  disconnectedCallback() {
    this.connected = false;
    this.stopAnimation();
    this.stopRefresh();
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (!this.initialized) {
      this.render();
    }
    if (oldValue === newValue) {
      return;
    }

    if (['lat', 'lon', 'dist'].includes(name)) {
      this.fetchRadarData();
    }
    else if (name === 'size') {
      const sizeVal = Number(newValue);
      if (this.canvas && Number.isFinite(sizeVal) && sizeVal > 0) {
        this.canvas.width = sizeVal;
        this.canvas.height = sizeVal;
        this.canvas.style.width = sizeVal + 'px';
        this.canvas.style.height = sizeVal + 'px';
        this.updateDisplay();
      }
    }
  }

  render() {
    this.innerHTML = '';

    const container = document.createElement('div');
    container.classList.add('bright-sky-radar-container');
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.alignItems = 'center';
    container.style.padding = '1rem';

    this.loading = document.createElement('div');
    this.loading.classList.add('bright-sky-radar-loading', 'bright-sky-radar-text');
    this.loading.style.margin = '20px';
    this.loading.style.fontSize = '16px';
    this.loading.textContent = 'Loading radar data...';

    this.timeInfo = document.createElement('span');
    this.timeInfo.classList.add('bright-sky-radar-timeinfo', 'bright-sky-radar-text');
    this.timeInfo.style.minWidth = '200px';
    this.timeInfo.style.marginBottom = '10px';
    this.timeInfo.textContent = 'Loading...';

    this.canvas = document.createElement('canvas');
    this.canvas.classList.add('bright-sky-radar-canvas');
    const size = Number(this.getAttribute('size'));
    this.canvas.width = size;
    this.canvas.height = size;
    this.canvas.style.border = '1px solid #ccc';
    this.canvas.style.imageRendering = 'pixelated';

    container.appendChild(this.loading);
    container.appendChild(this.timeInfo);
    container.appendChild(this.canvas);
    this.appendChild(container);
    this.ctx = this.canvas.getContext('2d');
    this.initialized = true;
  }

  getColor(value) {
    const stops = [
      { value: 0, rgb: { r: 0, g: 255, b: 0 } },
      { value: 100, rgb: { r: 0, g: 0, b: 255 } },
      { value: 200, rgb: { r: 255, g: 0, b: 0 } }
    ];

    if (!Number.isFinite(value) || value <= stops[0].value) {
      return stops[0].rgb;
    }

    for (let i = 1; i < stops.length; i++) {
      const from = stops[i - 1];
      const to = stops[i];
      if (value <= to.value) {
        const t = (value - from.value) / (to.value - from.value);
        const clamped = Math.max(0, Math.min(1, t));
        return {
          r: Math.round(from.rgb.r + (to.rgb.r - from.rgb.r) * clamped),
          g: Math.round(from.rgb.g + (to.rgb.g - from.rgb.g) * clamped),
          b: Math.round(from.rgb.b + (to.rgb.b - from.rgb.b) * clamped)
        };
      }
    }

    return stops[stops.length - 1].rgb;
  }

  renderRadarCanvas(precipitationData) {
    const tempCanvas = document.createElement('canvas');
    const height = precipitationData.length;
    const width = precipitationData[0].length;
    tempCanvas.width = width;
    tempCanvas.height = height;

    const tempCtx = tempCanvas.getContext('2d');
    const imgData = tempCtx.createImageData(width, height);
    const pixelData = imgData.data;

    // Percipitation
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const precipitation = precipitationData[y][x];
        const rgb = this.getColor(precipitation);
        const idx = (y * width + x) * 4;
        pixelData[idx] = rgb.r;
        pixelData[idx + 1] = rgb.g;
        pixelData[idx + 2] = rgb.b;
        pixelData[idx + 3] = precipitation === 0 ? 0 : 255;
      }
    }
    tempCtx.putImageData(imgData, 0, 0);

    // Central marker
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const centerSize = 3;
    const centerOffset = Math.floor(centerSize / 2);
    const centerImgData = tempCtx.createImageData(centerSize, centerSize);
    const centerImgPixels = centerImgData.data.length / 4;
    for (let i = 0; i < centerImgPixels; i++) {
      centerImgData.data[i * 4] = 255;
      centerImgData.data[i * 4 + 1] = 0;
      centerImgData.data[i * 4 + 2] = 0;
      centerImgData.data[i * 4 + 3] = 255;
    }
    tempCtx.putImageData(centerImgData, centerX - centerOffset, centerY - centerOffset);

    // 50km circle
    const radiusPixels = 50;
    tempCtx.strokeStyle = 'rgba(255, 0, 0, 1)';
    tempCtx.lineWidth = 1;
    tempCtx.beginPath();
    tempCtx.arc(centerX, centerY, radiusPixels, 0, 2 * Math.PI);
    tempCtx.stroke();

    return tempCanvas;
  }

  async fetchRadarData() {
    if (!this.connected) {
      return;
    }
    try {
      const lat = this.getAttribute('lat');
      const lon = this.getAttribute('lon');
      const dist = this.getAttribute('dist');
      this.loading.textContent = 'Rendering radar data...';
      this.loading.style.display = 'block';

      const response = await fetch(`https://api.brightsky.dev/radar?lat=${lat}&lon=${lon}&distance=${dist}&format=plain`);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      const radar = Array.isArray(data.radar) ? data.radar : [];
      if (radar.length === 0) {
        throw new Error('No radar data returned');
      }
      this.radarData = radar;

      this.radarCanvases = [];
      this.radarTimestamps = [];
      for (let i = 0; i < this.radarData.length; i++) {
        const radarRecord = this.radarData[i];
        if (!Array.isArray(radarRecord.precipitation_5)) {
          continue;
        }

        this.radarCanvases.push(this.renderRadarCanvas(radarRecord.precipitation_5));
        this.radarTimestamps.push(new Date(radarRecord.timestamp).toLocaleString());
      }

      if (this.radarCanvases.length === 0) {
        throw new Error('No valid precipitation data found');
      }

      this.loading.style.display = 'none';
      // const firstFrame = this.renderedCanvases[0];
      // const distMeters = Number(dist);
      // this.currentViewportBounds = Number.isFinite(distMeters) && distMeters > 0
      //   ? this.buildViewportBoundsFromDistance(Number(lat), Number(lon), distMeters)
      //   : this.buildViewportBounds(Number(lat), Number(lon), firstFrame.height, firstFrame.width);
      // await this.loadMapTilesForBounds(this.currentViewportBounds, this.mapZoom);
      // this.updateDisplay();
      this.startAnimation();
    }
    catch (error) {
      this.stopAnimation();
      this.loading.style.display = 'block';
      this.loading.textContent = `Error loading data: ${error.message}`;
      this.timeInfo.textContent = 'Unable to display radar data';
      console.error('Error:', error);
    }
  }

  updateDisplay() {
    if (this.radarCanvases.length === 0 || !this.ctx) {
      return;
    }

    this.timeInfo.textContent = `Record ${String(this.currentIndex + 1).padStart(2, '0')} of ${this.radarCanvases.length}: ${this.radarTimestamps[this.currentIndex]}`;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.mapMosaicCanvas && this.mapSourceRect) {
      this.ctx.drawImage(
        this.mapMosaicCanvas,
        this.mapSourceRect.x,
        this.mapSourceRect.y,
        this.mapSourceRect.width,
        this.mapSourceRect.height,
        0,
        0,
        this.canvas.width,
        this.canvas.height
      );
    }
    const sourceCanvas = this.radarCanvases[this.currentIndex];
    this.ctx.globalAlpha = 0.75;
    this.ctx.drawImage(sourceCanvas, 0, 0, this.canvas.width, this.canvas.height);
    this.ctx.globalAlpha = 1;
  }

  startAnimation() {
    if (this.isAnimating || this.radarCanvases.length === 0) {
      return;
    }
    this.isAnimating = true;
    this.animate();
  }

  stopAnimation() {
    this.isAnimating = false;
    if (this.animationFrameId) {
      clearTimeout(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  startRefresh(intervalMs = 5 * 60 * 1000) {
    if (this.refreshIntervalId) {
      return;
    }
    this.refreshIntervalId = setInterval(() => this.fetchRadarData(), intervalMs);
  }

  stopRefresh() {
    if (!this.refreshIntervalId) {
      return;
    }
    clearInterval(this.refreshIntervalId);
    this.refreshIntervalId = null;
  }

  animate() {
    if (!this.isAnimating || this.radarCanvases.length === 0) {
      return;
    }

    this.currentIndex++;
    if (this.currentIndex >= this.radarCanvases.length) {
      this.currentIndex = 0;
    }

    this.updateDisplay();
    this.animationFrameId = setTimeout(() => this.animate(), this.animationSpeed);
  }

  lonToTileX(lon, zoom) {
    return ((lon + 180) / 360) * Math.pow(2, zoom);
  }

  latToTileY(lat, zoom) {
    const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
    const latRad = clampedLat * Math.PI / 180;
    return (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * Math.pow(2, zoom);
  }

  buildViewportBounds(centerLat, centerLon, rows, cols) {
    const totalHeightKm = rows * this.radarCellKm;
    const totalWidthKm = cols * this.radarCellKm;
    const halfHeightKm = totalHeightKm / 2;
    const halfWidthKm = totalWidthKm / 2;
    const latPerKm = 1 / 110.574;
    const lonPerKm = 1 / (111.320 * Math.max(0.2, Math.cos(centerLat * Math.PI / 180)));
    const latOffset = halfHeightKm * latPerKm;
    const lonOffset = halfWidthKm * lonPerKm;

    return {
      minLat: centerLat - latOffset,
      maxLat: centerLat + latOffset,
      minLon: centerLon - lonOffset,
      maxLon: centerLon + lonOffset
    };
  }

  buildViewportBoundsFromDistance(centerLat, centerLon, distMeters) {
    const distKm = distMeters / 1000;
    const latPerKm = 1 / 110.574;
    const lonPerKm = 1 / (111.320 * Math.max(0.2, Math.cos(centerLat * Math.PI / 180)));
    const latOffset = distKm * latPerKm;
    const lonOffset = distKm * lonPerKm;

    return {
      minLat: centerLat - latOffset,
      maxLat: centerLat + latOffset,
      minLon: centerLon - lonOffset,
      maxLon: centerLon + lonOffset
    };
  }

  loadTileImage(zoom, tileX, tileY) {
    const tileCount = Math.pow(2, zoom);
    if (tileY < 0 || tileY >= tileCount) {
      return Promise.resolve(null);
    }

    const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
    const img = new Image();
    img.src = `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${tileY}.png`;

    return new Promise((resolve) => {
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
    });
  }

  async loadMapTilesForBounds(bounds, zoom) {
    const corners = [
      { x: this.lonToTileX(bounds.minLon, zoom), y: this.latToTileY(bounds.maxLat, zoom) }, // NW
      { x: this.lonToTileX(bounds.maxLon, zoom), y: this.latToTileY(bounds.maxLat, zoom) }, // NE
      { x: this.lonToTileX(bounds.minLon, zoom), y: this.latToTileY(bounds.minLat, zoom) }, // SW
      { x: this.lonToTileX(bounds.maxLon, zoom), y: this.latToTileY(bounds.minLat, zoom) }  // SE
    ];

    const tileXs = corners.map((corner) => Math.floor(corner.x));
    const tileYs = corners.map((corner) => Math.floor(corner.y));
    const tileXMin = Math.min(...tileXs);
    const tileXMax = Math.max(...tileXs);
    const tileYMin = Math.min(...tileYs);
    const tileYMax = Math.max(...tileYs);

    const tileWidth = (tileXMax - tileXMin) + 1;
    const tileHeight = (tileYMax - tileYMin) + 1;
    const mosaicCanvas = document.createElement('canvas');
    mosaicCanvas.width = tileWidth * 256;
    mosaicCanvas.height = tileHeight * 256;
    const mosaicCtx = mosaicCanvas.getContext('2d');

    const loads = [];
    const uniqueEdgeTiles = new Set();
    for (const corner of corners) {
      const tileX = Math.floor(corner.x);
      const tileY = Math.floor(corner.y);
      uniqueEdgeTiles.add(`${tileX},${tileY}`);
    }

    for (const tileKey of uniqueEdgeTiles) {
      const [tileX, tileY] = tileKey.split(',').map(Number);
      loads.push(
        this.loadTileImage(zoom, tileX, tileY).then((img) => ({ img, tileX, tileY }))
      );
    }

    const results = await Promise.all(loads);
    for (const result of results) {
      if (!result.img) {
        continue;
      }

      const drawX = (result.tileX - tileXMin) * 256;
      const drawY = (result.tileY - tileYMin) * 256;
      mosaicCtx.drawImage(result.img, drawX, drawY, 256, 256);
    }

    const sourceX = (corners[0].x - tileXMin) * 256;
    const sourceY = (corners[0].y - tileYMin) * 256;
    const sourceWidth = (corners[1].x - corners[0].x) * 256;
    const sourceHeight = (corners[2].y - corners[0].y) * 256;

    this.mapMosaicCanvas = mosaicCanvas;
    this.mapSourceRect = {
      x: Math.max(0, sourceX),
      y: Math.max(0, sourceY),
      width: Math.max(1, Math.min(mosaicCanvas.width, sourceWidth)),
      height: Math.max(1, Math.min(mosaicCanvas.height, sourceHeight))
    };

    if (this.radarCanvases.length > 0) {
      this.updateDisplay();
    }
  }
}

customElements.define('bright-sky-radar', BrightSkyRadar);

export default BrightSkyRadar;
