/**
 * farmBoundaryService — finds a farm boundary polygon around a GPS point.
 *
 * Detection priority:
 *   1. Parcel sources (REAL_PARCEL_SOURCES) — plug a cadastral / land-record
 *      provider in here later. None is configured today.
 *   2. OpenStreetMap farmland polygon that contains the point
 *      (free, community-mapped — NOT a verified legal boundary).
 *   3. Nothing found → { status: 'not_found' }. The caller may then offer a
 *      clearly labelled DEMO shape (getDemoBoundary) or manual drawing.
 *
 * Every result carries `source` + `isDemo` so the UI can never present a demo
 * or OSM shape as a verified boundary.
 */
import { fetchLandusePolygons } from '../api/osmApi';
import {
  coordsToPolygonGeometry, offsetMetersToCoord, pointInCoords,
} from '../utils/farmGeometryUtils';

export const BOUNDARY_SOURCE = {
  PARCEL: 'parcel_registry',   // verified land-record data (future)
  OSM:    'openstreetmap',     // community-mapped farmland polygon
  DEMO:   'demo',              // generated sample shape
  MANUAL: 'manual',            // drawn by the farmer
};

export const SOURCE_LABEL = {
  [BOUNDARY_SOURCE.PARCEL]: 'Verified parcel data',
  [BOUNDARY_SOURCE.OSM]:    'OpenStreetMap farmland (approximate, not a legal boundary)',
  [BOUNDARY_SOURCE.DEMO]:   'DEMO boundary — not your real farm',
  [BOUNDARY_SOURCE.MANUAL]: 'Drawn manually',
};

/**
 * Future real-data hook. Each provider is an async (lat, lon) => coords[] | null,
 * where coords is [{latitude, longitude}]. Leave empty until a parcel API exists.
 */
export const REAL_PARCEL_SOURCES = [];

// Irregular demo shapes in local metres [east, north] around the farmer's
// position. Each contains the origin (0,0). Approx. 6 – 9 acres.
const DEMO_SHAPES = [
  {
    id: 'demo-a', name: 'Demo Farm A (irregular)',
    pts: [[-110, -70], [-20, -95], [95, -60], [130, 20], [70, 85], [-30, 100], [-120, 40]],
  },
  {
    id: 'demo-b', name: 'Demo Farm B (L-shaped)',
    pts: [[-90, -80], [60, -80], [60, -10], [140, -10], [140, 75], [-90, 75]],
  },
  {
    id: 'demo-c', name: 'Demo Farm C (narrow strip)',
    pts: [[-160, -35], [-40, -55], [90, -40], [170, -15], [150, 40], [20, 55], [-120, 45]],
  },
  {
    id: 'demo-d', name: 'Demo Farm D (pentagon)',
    pts: [[-85, -60], [40, -90], [115, -5], [55, 85], [-70, 60]],
  },
];

export const DEMO_BOUNDARY_OPTIONS = DEMO_SHAPES.map(({ id, name }) => ({ id, name }));

function buildResult({ status, source, isDemo, coords, label, message }) {
  return {
    status, source, isDemo,
    label,
    message,
    coords,
    geometry: coords ? coordsToPolygonGeometry(coords) : null,
  };
}

/** Build a demo polygon centred on the farmer's position. */
export function getDemoBoundary(latitude, longitude, demoId) {
  const shape = DEMO_SHAPES.find(s => s.id === demoId) ?? DEMO_SHAPES[0];
  const origin = { latitude, longitude };
  const coords = shape.pts.map(([e, n]) => offsetMetersToCoord(origin, e, n));
  return buildResult({
    status: 'found', source: BOUNDARY_SOURCE.DEMO, isDemo: true, coords,
    label: shape.name,
    message: 'This is a DEMO shape placed around your location. Adjust the corners to match your real farm.',
  });
}

async function findOsmFarmland(latitude, longitude) {
  const region = { latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 };
  const polygons = await fetchLandusePolygons(region);
  const here = { latitude, longitude };
  const hits = polygons
    .filter(p => ['farmland', 'farm', 'orchard', 'vineyard', 'meadow'].includes(p.type))
    .filter(p => pointInCoords(here, p.coords));
  if (!hits.length) return null;
  // Smallest containing polygon = most specific parcel.
  hits.sort((a, b) => a.coords.length - b.coords.length);
  const c = hits[0].coords;
  return isClosed(c) ? c.slice(0, -1) : c;   // drop OSM's duplicated closing node
}

function isClosed(c) {
  const f = c[0], l = c[c.length - 1];
  return f.latitude === l.latitude && f.longitude === l.longitude;
}

/**
 * @param {number} latitude
 * @param {number} longitude
 * @returns {Promise<{status:'found'|'not_found', source?:string, isDemo:boolean,
 *   coords:Array|null, geometry:object|null, label:string, message:string}>}
 */
export async function detectFarmBoundary(latitude, longitude) {
  // 1. Verified parcel providers
  for (const provider of REAL_PARCEL_SOURCES) {
    try {
      const coords = await provider(latitude, longitude);
      if (coords?.length >= 3) {
        return buildResult({
          status: 'found', source: BOUNDARY_SOURCE.PARCEL, isDemo: false, coords,
          label: 'Verified parcel', message: SOURCE_LABEL[BOUNDARY_SOURCE.PARCEL],
        });
      }
    } catch { /* try next provider */ }
  }

  // 2. OpenStreetMap farmland polygon
  try {
    const coords = await findOsmFarmland(latitude, longitude);
    if (coords) {
      return buildResult({
        status: 'found', source: BOUNDARY_SOURCE.OSM, isDemo: false, coords,
        label: 'OpenStreetMap farmland', message: SOURCE_LABEL[BOUNDARY_SOURCE.OSM],
      });
    }
  } catch { /* offline / Overpass busy → fall through to not_found */ }

  // 3. Nothing real available
  return buildResult({
    status: 'not_found', source: undefined, isDemo: false, coords: null,
    label: 'No boundary found',
    message: 'No mapped farm boundary exists at this location.',
  });
}
