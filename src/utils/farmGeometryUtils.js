/**
 * farmGeometryUtils — pure geospatial helpers for farm boundaries.
 *
 * Coordinate conventions:
 *   • react-native-maps  → { latitude, longitude }
 *   • GeoJSON / Turf     → [longitude, latitude]   (lng FIRST)
 * All conversions between the two live in this file only.
 */
import * as turf from '@turf/turf';

export const SQM_PER_ACRE    = 4046.8564224;
export const SQM_PER_HECTARE = 10000;

/** [{latitude, longitude}] → closed GeoJSON ring [[lng, lat], ...] */
export function coordsToRing(coords) {
  const ring = coords.map(c => [c.longitude, c.latitude]);
  const first = ring[0];
  const last  = ring[ring.length - 1];
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) ring.push([...first]);
  return ring;
}

/** [{latitude, longitude}] → GeoJSON Polygon geometry (closed), or null if < 3 points */
export function coordsToPolygonGeometry(coords) {
  if (!Array.isArray(coords) || coords.length < 3) return null;
  return { type: 'Polygon', coordinates: [coordsToRing(coords)] };
}

/** GeoJSON Polygon geometry → [{latitude, longitude}] (outer ring, closing point dropped) */
export function polygonGeometryToCoords(geometry) {
  const ring = geometry?.coordinates?.[0];
  if (!Array.isArray(ring) || ring.length < 4) return [];
  return ring.slice(0, -1).map(([lng, lat]) => ({ latitude: lat, longitude: lng }));
}

/**
 * Area + perimeter from the real geometry (geodesic, via Turf — never pixels).
 * @returns {{sqm:number, acres:number, hectares:number, perimeterM:number} | null}
 */
export function computeFarmMetrics(coords) {
  const geometry = coordsToPolygonGeometry(coords);
  if (!geometry) return null;
  try {
    const feature = turf.feature(geometry);
    const sqm = turf.area(feature);
    const perimeterM = turf.length(turf.polygonToLine(feature), { units: 'meters' });
    return {
      sqm,
      acres:    sqm / SQM_PER_ACRE,
      hectares: sqm / SQM_PER_HECTARE,
      perimeterM,
    };
  } catch {
    return null;
  }
}

/**
 * Validate polygon geometry.
 * @returns {{valid:boolean, reason?:string}}
 */
export function validateFarmPolygon(coords) {
  if (!Array.isArray(coords) || coords.length < 3) {
    return { valid: false, reason: 'A boundary needs at least 3 corners.' };
  }
  const geometry = coordsToPolygonGeometry(coords);
  try {
    const feature = turf.feature(geometry);
    if (turf.area(feature) < 1) return { valid: false, reason: 'Boundary area is too small.' };
    if (turf.kinks(feature).features.length > 0) {
      return { valid: false, reason: 'Boundary edges cross each other. Move a corner to fix it.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Boundary geometry is invalid.' };
  }
}

/** True when {latitude, longitude} lies inside the polygon coords. */
export function pointInCoords(point, coords) {
  const geometry = coordsToPolygonGeometry(coords);
  if (!geometry) return false;
  return turf.booleanPointInPolygon(
    turf.point([point.longitude, point.latitude]),
    turf.feature(geometry),
  );
}

/** Centroid-free bounds: { south, west, north, east } */
export function getBounds(coords) {
  const lats = coords.map(c => c.latitude);
  const lons = coords.map(c => c.longitude);
  return {
    south: Math.min(...lats), north: Math.max(...lats),
    west:  Math.min(...lons), east:  Math.max(...lons),
  };
}

/**
 * Insert a new vertex on the polygon edge closest to `point`.
 * Returns a new coords array.
 */
export function insertVertexOnNearestEdge(coords, point) {
  if (coords.length < 2) return [...coords, point];
  const p = turf.point([point.longitude, point.latitude]);
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const a = coords[i];
    const b = coords[(i + 1) % coords.length];
    const line = turf.lineString([[a.longitude, a.latitude], [b.longitude, b.latitude]]);
    const d = turf.pointToLineDistance(p, line, { units: 'meters' });
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const next = [...coords];
  next.splice(best + 1, 0, point);
  return next;
}

/** Translate a local metre offset [east, north] to lat/lon around an origin. */
export function offsetMetersToCoord(origin, eastM, northM) {
  const dLat = northM / 111320;
  const dLon = eastM / (111320 * Math.cos(origin.latitude * Math.PI / 180));
  return { latitude: origin.latitude + dLat, longitude: origin.longitude + dLon };
}

export function formatNumber(n, digits = 2) {
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  });
}
