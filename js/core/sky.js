// Core: the real sky for the Garden — sun, moon, season, time of day.
//
// PORTABLE — no DOM, no browser APIs, no dependencies. Pure functions of a
// Date and a place (latitude north +, longitude east +, degrees). Where the
// place comes from is js/core/places.js; the city setting, js/ui/place.js.
//
// Low precision on purpose (maintainer, 2026-12-16): the garden needs "the
// sun is setting", not an ephemeris. Accuracy, as tested in
// scripts/test-sky.mjs: sunrise/sunset within a couple of minutes of NOAA's
// tables away from the poles; moon phase within about an hour of the true
// new/full moon. All angles are degrees outside the trig helpers.
//
// Methods (our own implementation of published formulas):
//   - Sun: NOAA's solar calculator (the "General Solar Position" equations
//     from Meeus, Astronomical Algorithms, as in NOAA's spreadsheet):
//     declination and the equation of time from Julian centuries.
//   - Moon: Meeus, Astronomical Algorithms ch. 47, truncated to the largest
//     periodic terms (longitude ~0.1°, latitude ~0.05°, distance ~300 km),
//     then the usual ecliptic → equatorial → horizontal steps with Greenwich
//     mean sidereal time (Meeus ch. 12) and the moon's parallax.
//   - Phase: the moon's elongation from the sun along the ecliptic, not a
//     mean synodic month from a known new moon. The mean-month shortcut
//     drifts up to ~14 hours from the true phase; this doesn't.

const RAD = Math.PI / 180;
const sin = (d) => Math.sin(d * RAD);
const cos = (d) => Math.cos(d * RAD);
const tan = (d) => Math.tan(d * RAD);
const asin = (x) => Math.asin(Math.max(-1, Math.min(1, x))) / RAD;
const acos = (x) => Math.acos(Math.max(-1, Math.min(1, x))) / RAD;
const atan2 = (y, x) => Math.atan2(y, x) / RAD;
const norm360 = (d) => ((d % 360) + 360) % 360;

const DAY_MS = 86400000;
const J2000 = 2451545; // Julian day of 2000-01-01 12:00 TT (TT ≈ UTC here)
const julianDay = (ms) => ms / DAY_MS + 2440587.5;
const centuries = (ms) => (julianDay(ms) - J2000) / 36525;

// Sunrise and sunset are when the sun's upper edge meets a flat horizon,
// refraction included: −0.833° (NOAA's and every almanac's convention).
const HORIZON = -0.833;
// Civil twilight: dawn and dusk are while the sun is between this and HORIZON.
const CIVIL_TWILIGHT = -6;

// ── Sun (NOAA) ─────────────────────────────────────────────────────────

function sunParams(ms) {
  const T = centuries(ms);
  const L0 = norm360(280.46646 + T * (36000.76983 + T * 0.0003032)); // mean longitude
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);           // mean anomaly
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);      // orbit eccentricity
  const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * sin(omega);            // apparent longitude
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * cos(omega);                           // corrected obliquity
  const decl = asin(sin(eps) * sin(lambda));
  const y = tan(eps / 2) ** 2;
  // Equation of time, minutes: how far the real sun runs ahead of clock noon.
  const eqTime = 4 * (y * sin(2 * L0) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L0)
    - 0.5 * y * y * sin(4 * L0) - 1.25 * e * e * sin(2 * M)) / RAD;
  return { decl, eqTime, lambda: norm360(lambda), eps };
}

// Altitude and azimuth (from north, clockwise) for a declination and a local
// hour angle (degrees west of the meridian), which is returned too, −180..180:
// below 0 while the body climbs, 0 at its highest.
function horizontal(decl, hourAngle, lat) {
  const altitude = asin(sin(lat) * sin(decl) + cos(lat) * cos(decl) * cos(hourAngle));
  const azimuth = norm360(atan2(sin(hourAngle), cos(hourAngle) * sin(lat) - tan(decl) * cos(lat)) + 180);
  return { altitude, azimuth, hourAngle: norm360(hourAngle + 180) - 180 };
}

function sunHourAngle(ms, lon, eqTime) {
  const utcMinutes = (((ms % DAY_MS) + DAY_MS) % DAY_MS) / 60000;
  const trueSolarMinutes = utcMinutes + eqTime + 4 * lon;
  return trueSolarMinutes / 4 - 180;
}

// Geometric altitude (no refraction), azimuth and hour angle of the sun's centre.
export function sunPosition(date, lat, lon) {
  const ms = +date;
  const { decl, eqTime } = sunParams(ms);
  return horizontal(decl, sunHourAngle(ms, lon, eqTime), lat);
}

// The local calendar day `date` falls in, at the place. tzOffsetMinutes is
// the place's offset east of UTC (Kathmandu +345); left out, it's taken from
// the longitude (solar time), which picks the same day almost everywhere.
// Returns that day's start as UTC ms of 00:00 "on the clock face", i.e.
// Date.UTC(y, m, d).
function localDayStart(ms, lon, tzOffsetMinutes) {
  const off = tzOffsetMinutes ?? Math.round(lon / 15) * 60;
  const local = new Date(ms + off * 60000);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
}

// Sunrise, sunset and solar noon on the place's local day containing `date`.
// Each is refined once: the sun's place is recomputed at the first estimate,
// which takes the error from ~1 minute to seconds. Polar day/night: no
// sunrise or sunset (null), and `polar` says which; solarNoon is always set.
export function sunTimes(date, lat, lon, tzOffsetMinutes) {
  const day = localDayStart(+date, lon, tzOffsetMinutes);
  // Solar noon in UTC minutes after the day's 00:00 UTC.
  const noonAt = (ms) => 720 - 4 * lon - sunParams(ms).eqTime;
  let noon = noonAt(day + (720 - 4 * lon) * 60000);
  noon = noonAt(day + noon * 60000);

  // Hour angle of the sun on HORIZON, or NaN when it never gets there.
  const ha = (ms) => {
    const { decl } = sunParams(ms);
    const c = (sin(HORIZON) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
    return c < -1 ? -Infinity : c > 1 ? Infinity : acos(c);
  };
  const event = (sign) => {
    let t = noon + sign * 4 * ha(day + noon * 60000);
    if (!isFinite(t)) return null;
    const h = ha(day + t * 60000);
    if (!isFinite(h)) return null;
    t = noonAt(day + t * 60000) + sign * 4 * h;
    return new Date(day + t * 60000);
  };
  const solarNoon = new Date(day + noon * 60000);
  const h0 = ha(+solarNoon);
  const polar = h0 === Infinity ? 'night' : h0 === -Infinity ? 'day' : null;
  return {
    sunrise: polar ? null : event(-1),
    sunset: polar ? null : event(1),
    solarNoon,
    polar,
  };
}

// ── Moon (Meeus ch. 47, truncated) ─────────────────────────────────────

// Geocentric ecliptic longitude/latitude (degrees) and distance (km).
function moonEcliptic(ms) {
  const T = centuries(ms);
  const Lp = 218.3164477 + 481267.88123421 * T; // mean longitude
  const D = 297.8501921 + 445267.1114034 * T;   // mean elongation
  const M = 357.5291092 + 35999.0502909 * T;    // sun's mean anomaly
  const Mp = 134.9633964 + 477198.8675055 * T;  // moon's mean anomaly
  const F = 93.2720950 + 483202.0175233 * T;    // argument of latitude
  const E = 1 - 0.002516 * T;                   // eccentricity factor for M terms
  const lon = Lp
    + 6.288774 * sin(Mp)
    + 1.274027 * sin(2 * D - Mp)
    + 0.658314 * sin(2 * D)
    + 0.213618 * sin(2 * Mp)
    - 0.185116 * E * sin(M)
    - 0.114332 * sin(2 * F)
    + 0.058793 * sin(2 * D - 2 * Mp)
    + 0.057066 * E * sin(2 * D - M - Mp)
    + 0.053322 * sin(2 * D + Mp)
    + 0.045758 * E * sin(2 * D - M)
    - 0.040923 * E * sin(M - Mp)
    - 0.034720 * sin(D)
    - 0.030383 * E * sin(M + Mp)
    + 0.015327 * sin(2 * D - 2 * F)
    + 0.010980 * sin(Mp - 2 * F)
    + 0.010675 * sin(4 * D - Mp);
  const lat = 5.128122 * sin(F)
    + 0.280602 * sin(Mp + F)
    + 0.277693 * sin(Mp - F)
    + 0.173237 * sin(2 * D - F)
    + 0.055413 * sin(2 * D - Mp + F)
    + 0.046271 * sin(2 * D - Mp - F);
  const dist = 385000.56
    - 20905.355 * cos(Mp)
    - 3699.111 * cos(2 * D - Mp)
    - 2955.968 * cos(2 * D)
    - 569.925 * cos(2 * Mp);
  return { lon: norm360(lon), lat, dist };
}

const PHASE_NAMES = ['new', 'waxing crescent', 'first quarter', 'waxing gibbous',
  'full', 'waning gibbous', 'last quarter', 'waning crescent'];

// phase: 0 new → 0.25 first quarter → 0.5 full → 0.75 last quarter → 1.
// illumination: the lit fraction of the disc, 0..1. name: the eighth of the
// cycle it's in, each name centred on its point (so "full" is 0.4375–0.5625).
export function moonPhase(date) {
  const ms = +date;
  const moon = moonEcliptic(ms);
  const sun = sunParams(ms);
  const elong = norm360(moon.lon - sun.lambda);
  const phase = elong / 360;
  // The true elongation (latitude included) sets the lit fraction.
  const cosPsi = cos(moon.lat) * cos(moon.lon - sun.lambda);
  const illumination = (1 - cosPsi) / 2;
  return {
    phase,
    illumination,
    name: PHASE_NAMES[Math.floor(phase * 8 + 0.5) % 8],
    waxing: phase < 0.5,
  };
}

// Topocentric altitude (parallax corrected, no refraction), azimuth and hour angle.
export function moonPosition(date, lat, lon) {
  const ms = +date;
  const m = moonEcliptic(ms);
  const { eps } = sunParams(ms);
  const ra = norm360(atan2(sin(m.lon) * cos(eps) - tan(m.lat) * sin(eps), cos(m.lon)));
  const decl = asin(sin(m.lat) * cos(eps) + cos(m.lat) * sin(eps) * sin(m.lon));
  const jd = julianDay(ms);
  const T = (jd - J2000) / 36525;
  const gmst = norm360(280.46061837 + 360.98564736629 * (jd - J2000) + 0.000387933 * T * T - T * T * T / 38710000);
  const pos = horizontal(decl, gmst + lon - ra, lat);
  // The moon is close enough that where on Earth you stand moves it ~1°.
  const parallax = asin(6378.14 / m.dist);
  return { ...pos, altitude: pos.altitude - parallax * cos(pos.altitude) };
}

// Where a body stands across the view, −1 (left) to 1 (right), 0 at its
// highest. You face the equator, so south of it east is on the right and the
// sun crosses right to left. By the hour angle, never the azimuth: that swings
// from east to west within minutes when the body passes nearly overhead, and
// through north in the south, so the sun stuck to one side and jumped at noon.
export function acrossSky({ hourAngle }, lat) {
  return Math.max(-1, Math.min(1, hourAngle / 100)) * (lat < 0 ? -1 : 1);
}

// ── Season and time of day ─────────────────────────────────────────────

// Astronomical seasons: from the sun's apparent longitude, so they turn at
// the real equinoxes and solstices (0° March, 90° June, 180° September,
// 270° December). South of the equator they are the other way round; the
// equator itself counts as north.
const NORTH_SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export function season(date, lat) {
  const q = Math.floor(sunParams(+date).lambda / 90) % 4;
  return NORTH_SEASONS[lat < 0 ? (q + 2) % 4 : q];
}

// 'day' while any of the sun shows (above HORIZON); 'dawn' / 'dusk' in civil
// twilight, before or after solar noon; 'night' below CIVIL_TWILIGHT.
export function skyPhase(date, lat, lon) {
  const ms = +date;
  const { decl, eqTime } = sunParams(ms);
  const hourAngle = norm360(sunHourAngle(ms, lon, eqTime) + 180) - 180; // −180..180, <0 morning
  const { altitude } = horizontal(decl, hourAngle, lat);
  if (altitude >= HORIZON) return 'day';
  if (altitude < CIVIL_TWILIGHT) return 'night';
  return hourAngle < 0 ? 'dawn' : 'dusk';
}
