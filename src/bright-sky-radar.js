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
    this.animating = false;
    this.animationFrameId = null;
    this.refreshIntervalId = null;
    this.animationSpeed = 200;
    this.canvas = null;
    this.ctx = null;
    this.statusLabel = null;
    this.timeLabel = null;
  }

  async connectedCallback() {
    this.initialize();
    this.connected = true;
    await this.fetchRadarData();
    this.startAnimation();
    this.startRefresh();
  }

  disconnectedCallback() {
    this.connected = false;
    this.stopAnimation();
    this.stopRefresh();
  }

  attributeChangedCallback(name, oldValue, newValue) {
    this.initialize();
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

  initialize() {
    if (this.initialized) {
      return;
    }
    this.innerHTML = '';

    const container = document.createElement('div');
    container.classList.add('bright-sky-radar-container');
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.alignItems = 'center';
    container.style.padding = '1rem';

    this.statusLabel = document.createElement('div');
    this.statusLabel.classList.add('bright-sky-radar-loading', 'bright-sky-radar-text');
    this.statusLabel.style.margin = '20px';
    this.statusLabel.style.fontSize = '16px';
    this.statusLabel.textContent = 'Loading radar data...';

    this.timeLabel = document.createElement('span');
    this.timeLabel.classList.add('bright-sky-radar-timeinfo', 'bright-sky-radar-text');
    this.timeLabel.style.minWidth = '200px';
    this.timeLabel.style.marginBottom = '10px';
    this.timeLabel.textContent = 'Loading...';

    const size = Number(this.getAttribute('size'));
    this.canvas = document.createElement('canvas');
    this.canvas.classList.add('bright-sky-radar-canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.canvas.style.border = '1px solid #ccc';
    this.canvas.style.imageRendering = 'pixelated';

    container.appendChild(this.statusLabel);
    container.appendChild(this.timeLabel);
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
      this.statusLabel.textContent = 'Rendering radar data...';
      this.statusLabel.style.display = 'block';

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

      this.statusLabel.style.display = 'none';
    }
    catch (error) {
      this.stopAnimation();
      this.statusLabel.style.display = 'block';
      this.statusLabel.textContent = `Error loading data: ${error.message}`;
      this.timeLabel.textContent = 'Unable to display radar data';
      console.error('Error:', error);
    }
  }

  updateDisplay() {
    if (this.radarCanvases.length === 0 || !this.ctx) {
      return;
    }

    this.timeLabel.textContent = `Record ${String(this.currentIndex + 1).padStart(2, '0')} of ${this.radarCanvases.length}: ${this.radarTimestamps[this.currentIndex]}`;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    const sourceCanvas = this.radarCanvases[this.currentIndex];
    this.ctx.globalAlpha = 1;
    this.ctx.drawImage(sourceCanvas, 0, 0, this.canvas.width, this.canvas.height);
  }

  startAnimation() {
    if (this.animating || this.radarCanvases.length === 0) {
      return;
    }
    this.animating = true;
    this.animate();
  }

  stopAnimation() {
    this.animating = false;
    if (this.animationFrameId) {
      clearTimeout(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  animate() {
    if (!this.animating || this.radarCanvases.length === 0) {
      return;
    }

    this.currentIndex++;
    if (this.currentIndex >= this.radarCanvases.length) {
      this.currentIndex = 0;
    }

    this.updateDisplay();
    this.animationFrameId = setTimeout(() => this.animate(), this.animationSpeed);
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
}

customElements.define('bright-sky-radar', BrightSkyRadar);

export default BrightSkyRadar;
