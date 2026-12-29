export class BrightSkyRadar extends HTMLElement {
  static TAG = 'brightsky-radar';
  static observedAttributes = ['lat', 'lon', 'dist', 'size', 'background-src'];
  static MIN_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
  static HISTORIC_OFFSET = 1 * 60 * 60 * 1000;
  static FORECAST_OFFSET = 1 * 60 * 60 * 1000;

  constructor() {
    super();
    this.lat = null;
    this.lon = null;
    this.dist = null;
    this.size = null;
    this.initialized = false;
    this.connected = false;
    this.radarCanvases = [];
    this.currentDate = null;
    this.currentIndex = 0;
    this.animating = false;
    this.animationFrameId = null;
    this.refreshIntervalId = null;
    this.resizeObserver = null;
    this.animationSpeed = 200;
    this.canvas = null;
    this.ctx = null;
    this.statusLabel = null;
    this.timeLabel = null;
    this.frameSlider = null;
    this.playPauseButton = null;
    this.nowButton = null;
    this.userPausedAnimation = false;
    this.backgroundSourceValue = null;
    this.backgroundImage = null;
    this.backgroundLoadId = 0;
    Object.defineProperty(this, 'backgroundSrc', {
      configurable: true,
      enumerable: true,
      get: () => this.backgroundSourceValue,
      set: (value) => {
        const source = typeof value === 'string' && value.trim()
          ? value.trim()
          : null;

        if (source === this.backgroundSourceValue) {
          return;
        }

        if (source) {
          this.setAttribute('background-src', source);
        }
        else {
          this.removeAttribute('background-src');
        }
      }
    });
  }

  async connectedCallback() {
    this.initialize();
    this.connected = true;
    this.startObservingResize();
    this.resizeCanvas();
    await this.fetchData();
    this.startRefresh();
  }

  disconnectedCallback() {
    this.connected = false;
    this.stopAnimation();
    this.stopRefresh();
    this.stopObservingResize();
  }

  attributeChangedCallback(name, oldValue, newValue) {
    this.initialize();
    if (oldValue === newValue) {
      return;
    }

    if (name === 'lat') {
      this.lat = newValue !== null ? Number(newValue) : null;
    }
    else if (name === 'lon') {
      this.lon = newValue !== null ? Number(newValue) : null;
    }
    else if (name === 'dist') {
      this.dist = newValue !== null ? Number(newValue) : null;
    }
    else if (name === 'size') {
      this.size = newValue !== null ? Number(newValue) : null;
      this.resizeCanvas();
    }
    else if (name === 'background-src') {
      this.setBackgroundSource(newValue);
    }

    if (['lat', 'lon', 'dist'].includes(name)) {
      this.stopAnimation();
      this.radarCanvases = [];
      this.currentDate = null;
      this.currentIndex = 0;
      this.fetchData();
    }
  }

  initialize() {
    if (this.initialized) {
      return;
    }
    this.innerHTML = '';

    this.style.display = 'block';
    this.style.boxSizing = 'border-box';

    const container = document.createElement('div');
    container.classList.add('brightsky-radar-container');
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.alignItems = 'center';
    container.style.width = '100%';
    container.style.boxSizing = 'border-box';

    this.statusLabel = document.createElement('div');
    this.statusLabel.classList.add('brightsky-radar-loading', 'brightsky-radar-text');
    this.statusLabel.style.margin = '0.75rem 1rem 0.5rem';
    this.statusLabel.style.textAlign = 'center';
    this.statusLabel.style.maxWidth = '100%';
    this.statusLabel.textContent = 'Loading radar data...';
    this.statusLabel.style.display = 'block';

    this.timeLabel = document.createElement('div');
    this.timeLabel.classList.add('brightsky-radar-timeinfo', 'brightsky-radar-text');
    this.timeLabel.style.margin = '0';
    this.timeLabel.style.textAlign = 'left';
    this.timeLabel.style.maxWidth = '100%';
    this.timeLabel.style.flex = '1 1 auto';
    this.timeLabel.textContent = 'Loading radar data...';

    const timeControlsRow = document.createElement('div');
    timeControlsRow.classList.add('brightsky-radar-time-controls-row');
    timeControlsRow.style.width = '100%';
    timeControlsRow.style.maxWidth = '100%';
    timeControlsRow.style.boxSizing = 'border-box';
    timeControlsRow.style.padding = '0 1rem';
    timeControlsRow.style.margin = '0.5rem 0 0.4rem';
    timeControlsRow.style.display = 'flex';
    timeControlsRow.style.alignItems = 'center';
    timeControlsRow.style.justifyContent = 'space-between';
    timeControlsRow.style.gap = '0.5rem';
    timeControlsRow.style.flexWrap = 'wrap';

    const sliderContainer = document.createElement('div');
    sliderContainer.classList.add('brightsky-radar-slider-container');
    sliderContainer.style.width = '100%';
    sliderContainer.style.maxWidth = '100%';
    sliderContainer.style.boxSizing = 'border-box';
    sliderContainer.style.padding = '0 1rem';
    sliderContainer.style.margin = '0 0 0.5rem';

    this.frameSlider = document.createElement('input');
    this.frameSlider.classList.add('brightsky-radar-slider');
    this.frameSlider.type = 'range';
    this.frameSlider.min = '0';
    this.frameSlider.max = '0';
    this.frameSlider.step = '1';
    this.frameSlider.value = '0';
    this.frameSlider.style.width = '100%';
    this.frameSlider.style.cursor = 'pointer';
    this.frameSlider.addEventListener('input', () => this.handleSliderInput());
    this.frameSlider.addEventListener('change', () => this.handleSliderInput());
    sliderContainer.appendChild(this.frameSlider);

    const controlsContainer = document.createElement('div');
    controlsContainer.classList.add('brightsky-radar-controls');
    controlsContainer.style.display = 'flex';
    controlsContainer.style.alignItems = 'center';
    controlsContainer.style.justifyContent = 'flex-end';
    controlsContainer.style.gap = '0.5rem';
    controlsContainer.style.margin = '0';
    controlsContainer.style.flexWrap = 'wrap';

    this.playPauseButton = document.createElement('button');
    this.playPauseButton.classList.add('brightsky-radar-button', 'brightsky-radar-playpause');
    this.playPauseButton.type = 'button';
    this.playPauseButton.style.minWidth = '6rem';
    this.playPauseButton.style.padding = '0.35rem 0.65rem';
    this.playPauseButton.style.border = '1px solid #999';
    this.playPauseButton.style.borderRadius = '4px';
    this.playPauseButton.style.background = '#f8f8f8';
    this.playPauseButton.style.cursor = 'pointer';
    this.playPauseButton.addEventListener('click', () => this.toggleAnimation());

    this.nowButton = document.createElement('button');
    this.nowButton.classList.add('brightsky-radar-button', 'brightsky-radar-now');
    this.nowButton.type = 'button';
    this.nowButton.style.minWidth = '5rem';
    this.nowButton.style.padding = '0.35rem 0.65rem';
    this.nowButton.style.border = '1px solid #999';
    this.nowButton.style.borderRadius = '4px';
    this.nowButton.style.background = '#f8f8f8';
    this.nowButton.style.cursor = 'pointer';
    this.nowButton.addEventListener('click', () => this.jumpToNowAndPause());

    controlsContainer.appendChild(this.playPauseButton);
    controlsContainer.appendChild(this.nowButton);
    timeControlsRow.appendChild(this.timeLabel);
    timeControlsRow.appendChild(controlsContainer);

    this.canvas = document.createElement('canvas');
    this.canvas.classList.add('brightsky-radar-canvas');
    this.canvas.width = 1;
    this.canvas.height = 1;
    this.canvas.style.display = 'block';
    this.canvas.style.maxWidth = '100%';
    this.canvas.style.width = '100%';
    this.canvas.style.height = 'auto';
    this.canvas.style.boxSizing = 'border-box';
    this.canvas.style.border = '1px solid #ccc';
    this.canvas.style.imageRendering = 'pixelated';

    container.appendChild(this.statusLabel);
    container.appendChild(this.canvas);
    container.appendChild(timeControlsRow);
    container.appendChild(sliderContainer);
    this.appendChild(container);
    this.ctx = this.canvas.getContext('2d');
    this.updateControlsState();
    this.initialized = true;
  }

  setStatus(message = null) {
    if (!this.statusLabel) {
      throw new Error('Status label element is not initialized');
    }
    this.statusLabel.textContent = message ?? '';
    this.statusLabel.style.display = message ? 'block' : 'none';
  }

  updateControlsState() {
    const hasFrames = this.radarCanvases.length > 0;
    const maxIndex = Math.max(0, this.radarCanvases.length - 1);

    if (this.radarCanvases.length > 0 && this.currentIndex >= this.radarCanvases.length) {
      this.currentIndex = this.radarCanvases.length - 1;
    }

    if (!this.frameSlider) {
      throw new Error('Frame slider element is not initialized');
    }
    this.frameSlider.disabled = !hasFrames;
    this.frameSlider.min = '0';
    this.frameSlider.max = String(maxIndex);
    this.frameSlider.step = '1';
    this.frameSlider.value = String(Math.max(0, Math.min(this.currentIndex, maxIndex)));
    this.frameSlider.title = hasFrames ? 'Select radar frame timeline' : 'Radar timeline unavailable';
    this.frameSlider.setAttribute('aria-label', 'Radar timeline slider');
    this.frameSlider.style.opacity = hasFrames ? '1' : '0.6';
    this.frameSlider.style.cursor = hasFrames ? 'pointer' : 'default';

    if (!this.playPauseButton) {
      throw new Error('Play/pause button element is not initialized');
    }
    this.playPauseButton.disabled = !hasFrames;
    this.playPauseButton.style.opacity = hasFrames ? '1' : '0.6';
    this.playPauseButton.style.cursor = hasFrames ? 'pointer' : 'default';
    if (this.animating) {
      this.playPauseButton.textContent = '|| Pause';
      this.playPauseButton.title = 'Pause animation';
      this.playPauseButton.setAttribute('aria-label', 'Pause radar animation');
    }
    else {
      this.playPauseButton.textContent = '> Play';
      this.playPauseButton.title = 'Resume animation';
      this.playPauseButton.setAttribute('aria-label', 'Play radar animation');
    }

    if (!this.nowButton) {
      throw new Error('Now button element is not initialized');
    }
    this.nowButton.disabled = !hasFrames;
    this.nowButton.style.opacity = hasFrames ? '1' : '0.6';
    this.nowButton.style.cursor = hasFrames ? 'pointer' : 'default';
    this.nowButton.textContent = '>| Now';
    this.nowButton.title = 'Show latest radar frame and pause';
    this.nowButton.setAttribute('aria-label', 'Show latest radar frame and pause animation');
  }

  toggleAnimation() {
    if (this.radarCanvases.length === 0) {
      return;
    }

    if (this.animating) {
      this.userPausedAnimation = true;
      this.stopAnimation();
      return;
    }

    this.userPausedAnimation = false;
    this.startAnimation();
  }

  handleSliderInput() {
    if (!this.frameSlider) {
      throw new Error('Frame slider element is not initialized');
    }
    if (this.radarCanvases.length === 0) {
      return;
    }

    const maxIndex = this.radarCanvases.length - 1;
    const parsedValue = Number(this.frameSlider.value);
    const sliderIndex = Number.isFinite(parsedValue) ? Math.floor(parsedValue) : 0;

    this.userPausedAnimation = true;
    this.stopAnimation();
    this.currentIndex = Math.max(0, Math.min(maxIndex, sliderIndex));
    this.updateDisplay();
  }

  jumpToNowAndPause() {
    if (this.radarCanvases.length === 0) {
      return;
    }

    this.userPausedAnimation = true;
    this.stopAnimation();
    this.currentIndex = this.getNowCanvasIndex();
    this.updateDisplay();
  }

  getTargetSize() {
    const requestedSize = this.size ?? Number(this.getAttribute('size'));
    const maxSize = Number.isFinite(requestedSize) && requestedSize > 0
      ? Math.floor(requestedSize)
      : 800;
    const availableWidth = Math.floor(
      this.clientWidth ||
      this.parentElement?.clientWidth ||
      maxSize
    );
    return Math.max(1, Math.min(maxSize, availableWidth));
  }

  resizeCanvas() {
    if (!this.canvas || !this.ctx) {
      return;
    }

    const targetSize = this.getTargetSize();
    this.canvas.width = targetSize;
    this.canvas.height = targetSize;
    this.canvas.style.width = '100%';
    this.canvas.style.height = 'auto';

    if (this.radarCanvases.length > 0) {
      this.updateDisplay();
    }
  }

  get backgroundSrc() {
    return this.backgroundSourceValue;
  }

  set backgroundSrc(value) {
    const source = typeof value === 'string' && value.trim()
      ? value.trim()
      : null;

    if (source === this.backgroundSourceValue) {
      return;
    }

    if (source) {
      this.setAttribute('background-src', source);
    }
    else {
      this.removeAttribute('background-src');
    }
  }

  setBackgroundSource(value) {
    const source = typeof value === 'string' && value.trim()
      ? value.trim()
      : null;
    const loadId = ++this.backgroundLoadId;

    this.backgroundSourceValue = source;
    this.backgroundImage = null;
    this.updateDisplay();

    if (!source) {
      return;
    }

    const image = new Image();
    image.onload = () => {
      if (loadId !== this.backgroundLoadId ||
        source !== this.backgroundSourceValue) {
        return;
      }

      this.backgroundImage = image;
      this.updateDisplay();
    };
    image.onerror = () => {
      if (loadId !== this.backgroundLoadId ||
        source !== this.backgroundSourceValue) {
        return;
      }

      const error = new Error('Could not load radar background image.');
      this.backgroundImage = null;
      this.updateDisplay();
      console.error(error);
    };
    image.src = source;
  }

  startObservingResize() {
    if (this.resizeObserver) {
      return;
    }
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', this.handleWindowResize);
      return;
    }

    this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
    this.resizeObserver.observe(this);
  }

  stopObservingResize() {
    window.removeEventListener('resize', this.handleWindowResize);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  handleWindowResize = () => {
    this.resizeCanvas();
  };

  getColor(value) {
    const stops = [
      { value: 0, rgb: { r: 0, g: 255, b: 0 } },
      { value: 400, rgb: { r: 0, g: 0, b: 255 } },
      { value: 800, rgb: { r: 255, g: 0, b: 0 } },
      { value: 1200, rgb: { r: 255, g: 255, b: 0 } }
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

  renderRadarCanvas(precipitationData, precipitationDate = null) {
    if (!Array.isArray(precipitationData) ||
      precipitationData.length === 0 ||
      !Array.isArray(precipitationData[0])) {
      throw new Error('Invalid precipitation data');
    }

    const tempCanvas = document.createElement('canvas');
    const height = precipitationData.length;
    const width = precipitationData[0].length;
    tempCanvas.width = width;
    tempCanvas.height = height;

    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) {
      throw new Error('Failed to get canvas context');
    }
    const imgData = tempCtx.createImageData(width, height);
    const pixelData = imgData.data;
    const alphaFadeStartPrecipitation = 0;
    const alphaFadeEndPrecipitation = 50;
    const alphaRange = Math.max(1, alphaFadeEndPrecipitation - alphaFadeStartPrecipitation);
    const alphaMinValue = 96;
    const alphaMaxValue = 255;

    // Precipitation
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const precipitation = precipitationData[y][x];
        const rgb = this.getColor(precipitation);
        const idx = (y * width + x) * 4;
        pixelData[idx] = rgb.r;
        pixelData[idx + 1] = rgb.g;
        pixelData[idx + 2] = rgb.b;
        const normalizedPrecipitation = (precipitation - alphaFadeStartPrecipitation) / alphaRange;
        const clampedAlpha = Math.max(0, Math.min(1, normalizedPrecipitation));
        pixelData[idx + 3] = precipitation === 0
          ? 0
          : Math.round(alphaMinValue + clampedAlpha * (alphaMaxValue - alphaMinValue));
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
    tempCtx.fillStyle = 'rgba(255, 0, 0, 1)';
    tempCtx.font = '8px sans-serif';
    tempCtx.textAlign = 'center';
    tempCtx.textBaseline = 'bottom';
    tempCtx.fillText('50 km', centerX, centerY - radiusPixels);

    const dateLabel = precipitationDate
      ? precipitationDate.toLocaleString('de-de', { timeStyle: 'short' })
      : null;
    if (dateLabel) {
      const labelFontSize = Math.max(12, Math.floor(width * 0.02));
      const labelFontPadding = Math.floor(labelFontSize * 0.2);

      tempCtx.font = `bold ${labelFontSize}px sans-serif`;
      tempCtx.textAlign = 'center';
      tempCtx.textBaseline = 'top';

      const metrics = tempCtx.measureText(dateLabel);
      const labelWidth = metrics.width;
      const labelHeight = labelFontSize;
      const labelBackgroundWidth = Math.ceil(labelWidth + labelFontPadding);
      const labelBackgroundHeight = Math.ceil(labelHeight + labelFontPadding);
      const labelBackgroundX = Math.floor((width - labelBackgroundWidth) / 2);

      tempCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      tempCtx.fillRect(labelBackgroundX, 0, labelBackgroundWidth, labelBackgroundHeight);
      tempCtx.fillStyle = '#000';
      tempCtx.fillText(dateLabel, Math.floor(width / 2), labelFontPadding);
    }

    return tempCanvas;
  }

  async fetchRadarJson(requestStart, requestEnd, signal = undefined) {
    if (this.lat === null || this.lon === null || this.dist === null) {
      throw new Error('Radar location attributes are missing');
    }

    const params = new URLSearchParams({
      lat: String(this.lat),
      lon: String(this.lon),
      distance: String(this.dist),
      format: 'plain',
      date: requestStart.toISOString(),
      last_date: requestEnd.toISOString()
    });

    const response = await fetch(`https://api.brightsky.dev/radar?${params.toString()}`, { signal });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  handleRadarData(data, startDate) {
    const radar = Array.isArray(data.radar) ? data.radar : [];
    if (radar.length === 0) {
      throw new Error('No radar data returned');
    }

    const newRadarCanvases = [];
    for (let i = 0; i < radar.length; i++) {
      const radarRecord = radar[i];
      if (!Array.isArray(radarRecord.precipitation_5)) {
        continue;
      }

      const recordDate = new Date(radarRecord.timestamp);
      if (!Number.isFinite(recordDate.getTime())) {
        continue;
      }
      if (recordDate.getTime() < startDate.getTime()) {
        continue;
      }

      newRadarCanvases.push({
        ...radarRecord,
        date: recordDate,
        canvas: this.renderRadarCanvas(radarRecord.precipitation_5, recordDate)
      });
    }

    for (let i = 0; i < newRadarCanvases.length; i++) {
      const newRecord = newRadarCanvases[i];
      const existingIndex = this.radarCanvases.findIndex(radarCanvas => radarCanvas.timestamp === newRecord.timestamp);
      if (existingIndex !== -1) {
        this.radarCanvases[existingIndex] = newRecord;
      }
      else {
        this.radarCanvases.push(newRecord);
      }
    }

    this.radarCanvases = this.radarCanvases.filter(radarCanvas =>
      radarCanvas.date.getTime() >= startDate.getTime()
    );

    this.radarCanvases.sort((first, second) => first.date.getTime() - second.date.getTime());
  }

  roundDownToFiveMinutes(date) {
    const stepMs = BrightSkyRadar.MIN_REFRESH_INTERVAL_MS;
    return new Date(Math.floor(date.getTime() / stepMs) * stepMs);
  }

  getNowCanvasIndex() {
    if (this.radarCanvases.length === 0) {
      return 0;
    }

    const now = (this.currentDate ?? this.roundDownToFiveMinutes(new Date())).getTime();
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let i = 0; i < this.radarCanvases.length; i++) {
      const timestamp = this.radarCanvases[i].date.getTime();
      if (!Number.isFinite(timestamp)) {
        continue;
      }

      const distance = Math.abs(timestamp - now);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }

    return bestIndex;
  }

  async fetchData() {
    if (!this.connected ||
      this.lat === null ||
      this.lon === null ||
      this.dist === null ||
      !Number.isFinite(this.lat) ||
      !Number.isFinite(this.lon) ||
      !Number.isFinite(this.dist)) {
      return;
    }

    this.fetchAbortController?.abort();
    const abortController = new AbortController();
    this.fetchAbortController = abortController;
    const requestId = (this.fetchRequestId = (this.fetchRequestId ?? 0) + 1);
    const isStale = () => !this.connected || requestId !== this.fetchRequestId;

    try {
      this.setStatus('Rendering radar data...');

      const newCurrentDate = this.roundDownToFiveMinutes(new Date());
      const newStartDate = new Date(newCurrentDate.getTime() - BrightSkyRadar.HISTORIC_OFFSET);
      const newEndDate = new Date(newCurrentDate.getTime() + BrightSkyRadar.FORECAST_OFFSET);

      if (this.currentDate && this.currentDate.getTime() === newCurrentDate.getTime()) {
        this.setStatus();
        this.updateControlsState();
        return;
      }

      let requestStart = newStartDate;
      if (this.currentDate && this.currentDate.getTime() > newStartDate.getTime()) {
        requestStart = new Date(this.currentDate.getTime() + BrightSkyRadar.MIN_REFRESH_INTERVAL_MS);
      }

      const radarData = await this.fetchRadarJson(requestStart, newEndDate, abortController.signal);
      if (isStale()) {
        return;
      }
      if (!radarData ||
        !Array.isArray(radarData.radar) ||
        radarData.radar.length === 0) {
        throw new Error('Radar data is empty or invalid');
      }
      this.handleRadarData(radarData, newStartDate);

      this.currentDate = newCurrentDate;
      this.updateControlsState();
      this.setStatus();

      if (this.radarCanvases.length === 0) {
        this.stopAnimation();
        this.timeLabel.textContent = 'No radar data available';
        this.updateControlsState();
        return;
      }

      this.currentIndex = this.getNowCanvasIndex();
      if (this.userPausedAnimation) {
        this.updateDisplay();
      }
      else {
        this.startAnimation();
      }
      this.updateControlsState();
    }
    catch (error) {
      if (isStale() || (error && typeof error === 'object' && error?.name === 'AbortError')) {
        return;
      }
      this.stopAnimation();
      this.setStatus(`Error loading data: ${error instanceof Error ? error.message : 'Unknown error'}`);
      this.timeLabel.textContent = 'Unable to display radar data';
      this.updateControlsState();
      console.error('Error:', error);
    }
  }

  updateDisplay() {
    if (this.radarCanvases.length === 0 || !this.ctx) {
      return;
    }
    if (!this.timeLabel) {
      throw new Error('Time label element is not initialized');
    }
    if (!this.frameSlider) {
      throw new Error('Frame slider element is not initialized');
    }
    if (!this.canvas) {
      throw new Error('Canvas element is not initialized');
    }

    const radarCanvas = this.radarCanvases[this.currentIndex];
    if (!radarCanvas) {
      return;
    }

    const currentIndexLabel = String(this.currentIndex + 1).padStart(2, '0');
    this.timeLabel.textContent =
      `${currentIndexLabel}/${this.radarCanvases.length} - ` +
      radarCanvas.date.toLocaleString('de-DE', { timeStyle: 'short' });
    this.frameSlider.value = String(this.currentIndex);
    this.frameSlider.setAttribute('aria-valuetext', `${currentIndexLabel} of ${this.radarCanvases.length}`);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.backgroundImage) {
      this.ctx.drawImage(
        this.backgroundImage,
        0,
        0,
        this.canvas.width,
        this.canvas.height
      );
    }

    this.ctx.drawImage(radarCanvas.canvas, 0, 0, this.canvas.width, this.canvas.height);
  }

  startAnimation() {
    if (this.animating ||
      this.radarCanvases.length === 0 ||
      this.userPausedAnimation) {
      return;
    }
    this.animating = true;
    this.updateControlsState();
    this.animate();
  }

  stopAnimation() {
    this.animating = false;
    if (this.animationFrameId) {
      clearTimeout(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.updateControlsState();
  }

  animate() {
    if (!this.animating || this.radarCanvases.length === 0) {
      return;
    }

    this.updateDisplay();
    this.animationFrameId = setTimeout(() => this.animate(), this.animationSpeed);
    this.currentIndex++;
    if (this.currentIndex >= this.radarCanvases.length) {
      this.currentIndex = 0;
    }
  }

  startRefresh(intervalMs = BrightSkyRadar.MIN_REFRESH_INTERVAL_MS) {
    if (this.refreshIntervalId) {
      return;
    }
    this.refreshIntervalId = setInterval(
      () => this.fetchData(),
      Math.max(intervalMs, BrightSkyRadar.MIN_REFRESH_INTERVAL_MS)
    );
  }

  stopRefresh() {
    if (!this.refreshIntervalId) {
      return;
    }
    clearInterval(this.refreshIntervalId);
    this.refreshIntervalId = null;
  }
}

customElements.define(BrightSkyRadar.TAG, BrightSkyRadar);

export default BrightSkyRadar;
