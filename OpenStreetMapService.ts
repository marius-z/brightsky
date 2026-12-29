const TILE_SIZE = 256;
const OUTPUT_SIZE = 512;
const MAX_ZOOM = 19;

interface BoundingBox {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

export async function getOpenStreetMapBackground(
  latitude: number,
  longitude: number,
  distance: number
): Promise<string> {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new Error('Latitude must be between -90 and 90');
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('Longitude must be between -180 and 180');
  }
  if (!Number.isFinite(distance) || distance <= 0) {
    throw new Error('Distance must be greater than zero');
  }

  const zoom = chooseZoom(latitude, distance);
  const bbox = getBoundingBox(latitude, longitude, distance);
  const tileMinX = lonToTileX(bbox.minLon, zoom);
  const tileMaxX = lonToTileX(bbox.maxLon, zoom);
  const tileMinY = latToTileY(bbox.maxLat, zoom);
  const tileMaxY = latToTileY(bbox.minLat, zoom);
  const xStart = Math.floor(tileMinX);
  const xEnd = Math.floor(tileMaxX);
  const yStart = Math.max(0, Math.floor(tileMinY));
  const yEnd = Math.min((2 ** zoom) - 1, Math.floor(tileMaxY));

  if (xEnd - xStart + 1 > 32 || yEnd - yStart + 1 > 32) {
    throw new Error('The requested area requires too many map tiles');
  }

  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = (xEnd - xStart + 1) * TILE_SIZE;
  tileCanvas.height = (yEnd - yStart + 1) * TILE_SIZE;
  const tileContext = tileCanvas.getContext('2d');
  if (!tileContext) {
    throw new Error('Failed to create map canvas');
  }

  const tileCount = 2 ** zoom;
  for (let tileY = yStart; tileY <= yEnd; tileY++) {
    for (let tileX = xStart; tileX <= xEnd; tileX++) {
      const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
      const tile = await fetchTile(
        `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${tileY}.png`
      );
      tileContext.drawImage(
        tile,
        (tileX - xStart) * TILE_SIZE,
        (tileY - yStart) * TILE_SIZE,
        TILE_SIZE,
        TILE_SIZE
      );
    }
  }

  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = OUTPUT_SIZE;
  outputCanvas.height = OUTPUT_SIZE;
  const outputContext = outputCanvas.getContext('2d');
  if (!outputContext) {
    throw new Error('Failed to create output canvas');
  }

  const sourceX = (tileMinX - xStart) * TILE_SIZE;
  const sourceY = (tileMinY - yStart) * TILE_SIZE;
  const sourceWidth = Math.max(1, (tileMaxX - tileMinX) * TILE_SIZE);
  const sourceHeight = Math.max(1, (tileMaxY - tileMinY) * TILE_SIZE);
  outputContext.drawImage(
    tileCanvas,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    OUTPUT_SIZE,
    OUTPUT_SIZE
  );

  drawAttribution(outputContext);
  return outputCanvas.toDataURL('image/png');
}

function getBoundingBox(
  latitude: number,
  longitude: number,
  distance: number
): BoundingBox {
  const halfDistance = distance / 2;
  const latitudeDelta = halfDistance / 111320;
  const longitudeDelta =
    halfDistance / (111320 * Math.cos(latitude * Math.PI / 180));

  return {
    minLat: Math.max(-85.05112878, latitude - latitudeDelta),
    minLon: longitude - longitudeDelta,
    maxLat: Math.min(85.05112878, latitude + latitudeDelta),
    maxLon: longitude + longitudeDelta
  };
}

function chooseZoom(latitude: number, distance: number): number {
  let zoom = 0;
  for (let candidate = 1; candidate <= MAX_ZOOM; candidate++) {
    const metresPerPixel =
      156543.03392 * Math.cos(latitude * Math.PI / 180) / (2 ** candidate);
    if (OUTPUT_SIZE * metresPerPixel >= distance) {
      zoom = candidate;
    }
    else {
      break;
    }
  }
  return zoom;
}

function lonToTileX(longitude: number, zoom: number): number {
  return (longitude + 180) / 360 * (2 ** zoom);
}

function latToTileY(latitude: number, zoom: number): number {
  const latitudeRadians = latitude * Math.PI / 180;
  return (
    (1 -
      Math.log(
        Math.tan(latitudeRadians) +
          1 / Math.cos(latitudeRadians)
      ) /
        Math.PI) /
    2
  ) * (2 ** zoom);
}

async function fetchTile(url: string): Promise<HTMLImageElement> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch map tile: HTTP ${response.status}`);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);

  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode map tile'));
    };
    image.src = objectUrl;
  });
}

function drawAttribution(context: CanvasRenderingContext2D): void {
  const text = '© OpenStreetMap contributors';
  const fontSize = 12;
  const padding = 6;
  context.font = `${fontSize}px sans-serif`;
  context.textBaseline = 'bottom';
  context.fillStyle = 'rgba(255, 255, 255, 0.85)';
  context.fillRect(0, OUTPUT_SIZE - fontSize - padding * 2, 220, fontSize + padding * 2);
  context.fillStyle = '#222';
  context.fillText(text, padding, OUTPUT_SIZE - padding);
}
