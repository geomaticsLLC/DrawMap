// geo.js - UTM <-> Lat/Lon (WGS 84 / GRS 80, northern hemisphere) and geodetic distance.
// Same rules as the desktop DrawMap: a coordinate pair is UTM when Y > 90 and |X| > 180;
// the zone comes from the .PRJ file ("UTM_Zone_19N"), zone 19 if none.

const A = 6378137.0;                  // Semi-major axis (m).
const F = 1 / 298.257223563;          // Flattening.
const K0 = 0.9996;                    // UTM scale factor.
const E2 = F * (2 - F);               // First eccentricity squared.
const EP2 = E2 / (1 - E2);            // Second eccentricity squared.
const E1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
const DEG = Math.PI / 180;

export const DEFAULT_UTM_ZONE = 19;

/** UTM zone named in .PRJ text ("UTM_Zone_19N"), or 19. */
export function utmZoneFromPrj(prjText) {
  const m = /UTM_Zone_(\d{1,2})/i.exec(prjText || '');
  if (m) {
    const z = parseInt(m[1], 10);
    if (z >= 1 && z <= 60) return z;
  }
  return DEFAULT_UTM_ZONE;
}

/** True when .PRJ text names Web Mercator (WGS_1984_Web_Mercator_Auxiliary_Sphere, EPSG:3857). */
export function isWebMercatorPrj(prjText) {
  return /Web_Mercator|Mercator_Auxiliary_Sphere|Pseudo[-_ ]Mercator|Popular_Visualisation/i.test(prjText || '');
}

const WM_R = 6378137.0;               // The sphere of Web Mercator.

/** Web Mercator meters to [lon, lat] in degrees. */
export function webMercatorToLatLon(x, y) {
  return [x / WM_R / DEG, Math.atan(Math.sinh(y / WM_R)) / DEG];
}

/** Lat/Lon (degrees) to Web Mercator [x, y]; latitudes are kept inside +/-85.06. */
export function latLonToWebMercator(lat, lon) {
  const phi = Math.max(-85.06, Math.min(85.06, lat)) * DEG;
  return [WM_R * lon * DEG, WM_R * Math.log(Math.tan(Math.PI / 4 + phi / 2))];
}

/** True when (x, y) are UTM meters rather than Lat/Lon degrees. */
export function isUtm(x, y) {
  return y > 90 && Math.abs(x) > 180;
}

/** UTM easting/northing (northern hemisphere) to [lon, lat] in degrees. */
export function utmToLatLon(easting, northing, zone) {
  const x = easting - 500000.0;
  const m = northing / K0;
  const mu = m / (A * (1 - E2 / 4 - 3 * E2 * E2 / 64 - 5 * E2 * E2 * E2 / 256));
  const phi1 = mu
    + (3 * E1 / 2 - 27 * E1 ** 3 / 32) * Math.sin(2 * mu)
    + (21 * E1 * E1 / 16 - 55 * E1 ** 4 / 32) * Math.sin(4 * mu)
    + (151 * E1 ** 3 / 96) * Math.sin(6 * mu)
    + (1097 * E1 ** 4 / 512) * Math.sin(8 * mu);
  const sin1 = Math.sin(phi1), cos1 = Math.cos(phi1), tan1 = Math.tan(phi1);
  const c1 = EP2 * cos1 * cos1;
  const t1 = tan1 * tan1;
  const w = 1 - E2 * sin1 * sin1;
  const n1 = A / Math.sqrt(w);
  const r1 = A * (1 - E2) / (w * Math.sqrt(w));
  const d = x / (n1 * K0);
  const lat = phi1 - (n1 * tan1 / r1) * (
    d * d / 2
    - (5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * EP2) * d ** 4 / 24
    + (61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * EP2 - 3 * c1 * c1) * d ** 6 / 720);
  const lon0 = ((zone - 1) * 6 - 180 + 3) * DEG;
  const lon = lon0 + (
    d
    - (1 + 2 * t1 + c1) * d ** 3 / 6
    + (5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * EP2 + 24 * t1 * t1) * d ** 5 / 120) / cos1;
  return [lon / DEG, lat / DEG];
}

/** Lat/Lon (degrees) to UTM [easting, northing] in the given zone (northern hemisphere). */
export function latLonToUtm(lat, lon, zone) {
  const phi = lat * DEG;
  const lam = lon * DEG;
  const lam0 = ((zone - 1) * 6 - 180 + 3) * DEG;
  const sinp = Math.sin(phi), cosp = Math.cos(phi), tanp = Math.tan(phi);
  const n = A / Math.sqrt(1 - E2 * sinp * sinp);
  const t = tanp * tanp;
  const c = EP2 * cosp * cosp;
  const a = cosp * (lam - lam0);
  const m = A * (
    (1 - E2 / 4 - 3 * E2 * E2 / 64 - 5 * E2 ** 3 / 256) * phi
    - (3 * E2 / 8 + 3 * E2 * E2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * phi)
    + (15 * E2 * E2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * phi)
    - (35 * E2 ** 3 / 3072) * Math.sin(6 * phi));
  const x = K0 * n * (a + (1 - t + c) * a ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * EP2) * a ** 5 / 120);
  const y = K0 * (m + n * tanp * (a * a / 2 + (5 - t + 9 * c + 4 * c * c) * a ** 4 / 24
    + (61 - 58 * t + t * t + 600 * c - 330 * EP2) * a ** 6 / 720));
  return [x + 500000.0, y];
}

/** Geodetic distance in meters between two Lat/Lon points (Vincenty inverse, WGS 84). */
export function geodeticDistance(lat1, lon1, lat2, lon2) {
  const b = A * (1 - F);
  const L = (lon2 - lon1) * DEG;
  const u1 = Math.atan((1 - F) * Math.tan(lat1 * DEG));
  const u2 = Math.atan((1 - F) * Math.tan(lat2 * DEG));
  const sinU1 = Math.sin(u1), cosU1 = Math.cos(u1), sinU2 = Math.sin(u2), cosU2 = Math.cos(u2);
  let lambda = L, iter = 0, sinSigma, cosSigma, sigma, cosSqAlpha, cos2SigmaM;
  for (;;) {
    const sinL = Math.sin(lambda), cosL = Math.cos(lambda);
    sinSigma = Math.sqrt((cosU2 * sinL) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosL) ** 2);
    if (sinSigma === 0) return 0;                       // Same point.
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosL;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = cosU1 * cosU2 * sinL / sinSigma;
    cosSqAlpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cosSqAlpha !== 0 ? cosSigma - 2 * sinU1 * sinU2 / cosSqAlpha : 0;
    const C = F / 16 * cosSqAlpha * (4 + F * (4 - 3 * cosSqAlpha));
    const prev = lambda;
    lambda = L + (1 - C) * F * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
    if (Math.abs(lambda - prev) < 1e-12) break;
    if (++iter > 200) return haversine(lat1, lon1, lat2, lon2);   // Nearly antipodal.
  }
  const uSq = cosSqAlpha * (A * A - b * b) / (b * b);
  const bigA = 1 + uSq / 16384 * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const bigB = uSq / 1024 * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma = bigB * sinSigma * (cos2SigmaM + bigB / 4 * (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)
    - bigB / 6 * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
  return b * bigA * (sigma - deltaSigma);
}

function haversine(lat1, lon1, lat2, lon2) {
  const r = 6371008.8;
  const dLat = (lat2 - lat1) * DEG, dLon = (lon2 - lon1) * DEG;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}
