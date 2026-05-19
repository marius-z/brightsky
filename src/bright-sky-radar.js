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
    this.weatherLabel = null;
  }

  async connectedCallback() {
    this.initialize();
    this.connected = true;
    await this.fetchData();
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
      this.fetchData();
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

    this.statusLabel = document.createElement('div');
    this.statusLabel.classList.add('bright-sky-radar-loading', 'bright-sky-radar-text');
    this.statusLabel.style.margin = '1rem';
    this.statusLabel.textContent = 'Loading radar data...';

    this.timeLabel = document.createElement('div');
    this.timeLabel.classList.add('bright-sky-radar-timeinfo', 'bright-sky-radar-text');
    this.timeLabel.style.margin = '1rem';
    this.timeLabel.textContent = 'Loading radar data...';

    const size = Number(this.getAttribute('size'));
    this.canvas = document.createElement('canvas');
    this.canvas.classList.add('bright-sky-radar-canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.canvas.style.border = '1px solid #ccc';
    this.canvas.style.imageRendering = 'pixelated';

    this.weatherLabel = document.createElement('div');
    this.weatherLabel.classList.add('bright-sky-radar-weather', 'bright-sky-radar-text');
    this.weatherLabel.style.margin = '1rem';
    this.weatherLabel.textContent = 'Loading weather data...';

    container.appendChild(this.statusLabel);
    container.appendChild(this.timeLabel);
    container.appendChild(this.canvas);
    container.appendChild(this.weatherLabel);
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

  async fetchRadarJson() {
    const lat = this.getAttribute('lat');
    const lon = this.getAttribute('lon');
    const dist = this.getAttribute('dist');

    const response = await fetch(`https://api.brightsky.dev/radar?lat=${lat}&lon=${lon}&distance=${dist}&format=plain`);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  handleRadarData(data) {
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
  }

  async fetchWeatherJson() {
    const lat = this.getAttribute('lat');
    const lon = this.getAttribute('lon');
    const response = await fetch(`https://api.brightsky.dev/current_weather?lat=${lat}&lon=${lon}`);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  handleWeatherData(data) {
    if (!this.weatherLabel) {
      return;
    }

    const weather = data && typeof data === 'object' ? data.weather : null;
    if (!weather || typeof weather !== 'object') {
      this.weatherLabel.textContent = 'No weather data available';
      return;
    }

    const weatherParts = [];
    if (typeof weather.timestamp === 'string' && weather.timestamp.trim() !== '') {
      weatherParts.push(`${new Date(weather.timestamp).toLocaleTimeString()}`);
    }
    if (typeof weather.condition === 'string' && weather.condition.trim() !== '') {
      const normalizedCondition = weather.condition.trim().toLowerCase();
      const conditionSymbols = {
        dry: '☀',
        fog: '🌫',
        rain: '🌧',
        sleet: '🌨',
        snow: '❄',
        hail: '🧊',
        thunderstorm: '⛈'
      };
      const conditionSymbol = conditionSymbols[normalizedCondition];
      const conditionText = conditionSymbol ?? weather.condition;
      weatherParts.push(`${conditionText}`);
    }
    if (Number.isFinite(weather.temperature)) {
      weatherParts.push(`${weather.temperature.toFixed(1)} °C`);
    }
    if (Number.isFinite(weather.relative_humidity)) {
      weatherParts.push(`${Math.round(weather.relative_humidity)}%`);
    }
    if (Number.isFinite(weather.wind_speed_10)) {
      weatherParts.push(`Wind: ${weather.wind_speed_10.toFixed(1)} km/h`);
    }
    if (Number.isFinite(weather.precipitation_10)) {
      weatherParts.push(`Rain: ${weather.precipitation_10.toFixed(1)} mm`);
    }

    this.weatherLabel.textContent = weatherParts.length > 0
      ? weatherParts.join(' | ')
      : 'No detailed weather data available';
  }

  async fetchData() {
    if (!this.connected) {
      return;
    }

    try {
      this.statusLabel.textContent = 'Rendering radar data...';
      this.statusLabel.style.display = 'block';

      const radarData = await this.fetchRadarJson();
      this.handleRadarData(radarData);

      const weatherData = await this.fetchWeatherJson();
      this.handleWeatherData(weatherData);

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
    this.refreshIntervalId = setInterval(() => this.fetchData(), intervalMs);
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
