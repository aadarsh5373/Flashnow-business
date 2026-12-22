export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function bearingDegrees(from: LatLng, to: LatLng): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

export function angleDifferenceDeg(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/** Estimates city bike travel time in minutes (avg ~20 km/h + 2 min stop overhead). */
export function estimateTravelMinutes(distanceKm: number, includeStopOverhead = false): number {
  const avgSpeedKmPerMin = 20 / 60;
  const travel = distanceKm / avgSpeedKmPerMin;
  return Math.round(travel + (includeStopOverhead ? 2 : 0));
}

/** Computes extra detour minutes to visit `detourPoint` between `start` and `end`. */
export function estimateDetourMinutes(start: LatLng, detourPoint: LatLng, end: LatLng): number {
  const directKm = haversineKm(start, end);
  const viaKm = haversineKm(start, detourPoint) + haversineKm(detourPoint, end);
  const extraKm = Math.max(0, viaKm - directKm);
  return estimateTravelMinutes(extraKm, true);
}
