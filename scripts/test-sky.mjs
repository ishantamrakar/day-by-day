// The Garden's sky and place: js/core/sky.js and js/core/places.js. Pure,
// node only: no browser, no server.
//
// Why this exists (2026-12-16): the Garden draws the real sun and moon for
// where you are. A slip in the astronomy (a sign, a degree/radian mix-up, a
// wrong epoch) doesn't crash anything; it just puts the sunset at the wrong
// hour or a full moon on a new-moon night, and nobody notices for months.
// These pin the sky to published values, and pin the place rule the
// maintainer set: a saved city counts only in the device's own time zone.
//
// Reference values (local clock time, to the minute), from timeanddate.com's
// sun tables, read 2026-12-16 (they use the same −0.833° horizon as NOAA):
//   Washington, D.C.  2024-06-20  sunrise 05:42  sunset 20:36  (EDT)
//                     2024-12-21  sunrise 07:23  sunset 16:49  (EST)
//   Kathmandu         2024-06-21  sunrise 05:08  sunset 19:02  (+05:45)
//                     2024-12-21  sunrise 06:50  sunset 17:13
//   Sydney            2024-06-21  sunrise 07:00  sunset 16:53  (AEST)
//                     2024-12-21  sunrise 05:40  sunset 20:05  (AEDT)
//   London            2024-06-21  sunrise 04:43  sunset 21:21  (BST)
// Tolerance ±10 minutes: the garden needs the hour right, and the method
// lands within a minute of every value above, so a real bug (a sign, a time
// zone) misses by far more. Moon phases: timeanddate.com's UTC phase tables
// (read 2026-12-16; new 2024-04-08 18:20, first quarter 2024-04-15 19:13,
// full 2024-04-23 23:48, full 2024-09-18 02:34, new 2025-01-29 12:35, full
// 2025-03-14 06:54), checked to ±0.03 of a cycle (~21 hours).
import { sunTimes, sunPosition, moonPhase, moonPosition, season, skyPhase, acrossSky } from '../js/core/sky.js';
import { CITIES, TZ_FALLBACK, searchCities, resolvePlace, cityById } from '../js/core/places.js';

const failures = [];
function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) console.log(`  ✓ ${label}`);
  else {
    console.log(`  ✗ ${label}\n      expected: ${e}\n      actual:   ${a}`);
    failures.push(label);
  }
}
const at = (iso) => new Date(iso);
// Minutes past local midnight of a Date, at a fixed offset (minutes east).
const localMinutes = (d, off) => {
  const m = ((+d / 60000 + off) % 1440 + 1440) % 1440;
  return Math.round(m);
};
const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const within = (a, b, tol) => Math.abs(a - b) <= tol;
// Distance between two phases around the cycle (0.99 and 0.01 are 0.02 apart).
const phaseDist = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };

console.log('\nSky: sunrise and sunset');
const SUN = [
  // name, lat, lon, date (local), tz offset (min east), sunrise, sunset
  ['Washington, D.C., June solstice', 38.8951, -77.0364, '2024-06-20', -240, '05:42', '20:36'],
  ['Washington, D.C., December solstice', 38.8951, -77.0364, '2024-12-21', -300, '07:23', '16:49'],
  ['Kathmandu, June solstice', 27.7172, 85.3240, '2024-06-21', 345, '05:08', '19:02'],
  ['Kathmandu, December solstice', 27.7172, 85.3240, '2024-12-21', 345, '06:50', '17:13'],
  ['Sydney, June solstice (its winter)', -33.8688, 151.2093, '2024-06-21', 600, '07:00', '16:53'],
  ['Sydney, December solstice (its summer)', -33.8688, 151.2093, '2024-12-21', 660, '05:40', '20:05'],
  ['London, June solstice', 51.5074, -0.1278, '2024-06-21', 60, '04:43', '21:21'],
];
for (const [name, lat, lon, day, off, rise, set] of SUN) {
  // Ask at local 09:00, so the "which day" logic is exercised, not bypassed.
  const asked = new Date(Date.parse(`${day}T09:00:00Z`) - off * 60000);
  const t = sunTimes(asked, lat, lon, off);
  const got = { rise: localMinutes(t.sunrise, off), set: localMinutes(t.sunset, off) };
  check(`${name}: sunrise ${rise}, sunset ${set} (±10 min)`,
    { rise: within(got.rise, hm(rise), 10), set: within(got.set, hm(set), 10) }, { rise: true, set: true });
}
{
  // Without an offset the day comes from the longitude: Sydney's evening of
  // 21 December is still 21 December there, though UTC says the 21st morning.
  const t = sunTimes(at('2024-12-21T08:00:00Z'), -33.8688, 151.2093);
  check('no offset given: the local day from the longitude', within(localMinutes(t.sunset, 660), hm('20:05'), 10), true);
}

console.log('\nSky: polar day and night');
{
  const night = sunTimes(at('2024-12-21T12:00:00Z'), 69.6492, 18.9553, 60);   // Tromsø
  const day = sunTimes(at('2024-06-21T12:00:00Z'), 69.6492, 18.9553, 120);
  check('Tromsø in December: polar night, no sunrise or sunset',
    { rise: night.sunrise, set: night.sunset, polar: night.polar, noon: night.solarNoon instanceof Date }, { rise: null, set: null, polar: 'night', noon: true });
  check('Tromsø in June: midnight sun, no sunrise or sunset',
    { rise: day.sunrise, set: day.sunset, polar: day.polar }, { rise: null, set: null, polar: 'day' });
  const south = sunTimes(at('2024-06-21T12:00:00Z'), -77.8419, 166.6863, 720); // McMurdo
  check('Antarctica in June: polar night (the south flips)', south.polar, 'night');
}

console.log('\nSky: where the sun is');
{
  // Washington's solar noon on the June solstice: altitude 90 − 38.9 + 23.44.
  const p = sunPosition(at('2024-06-20T17:10:00Z'), 38.8951, -77.0364);
  check('solar noon at the June solstice: ~74.5° up, due south (±1°)',
    { alt: within(p.altitude, 74.55, 1), az: within(p.azimuth, 180, 3) }, { alt: true, az: true });
  const morning = sunPosition(at('2024-03-20T12:00:00Z'), 38.8951, -77.0364);
  check('a March morning: in the east (azimuth 90–135°), climbing',
    morning.azimuth > 90 && morning.azimuth < 135 && morning.altitude > 0, true);
}

// Placed by its azimuth, the sun stuck to one side and jumped at noon south of
// the equator, and in the tropics whenever it passed nearly overhead.
console.log('\nSky: the way across the view');
{
  const day = (d, lat, lon) => { // every 10 minutes the sun is up, from local midnight
    const start = +at(`${d}T00:00:00Z`) - lon * 240000, way = [];
    for (let m = 0; m < 1440; m += 10) {
      const p = sunPosition(new Date(start + m * 60000), lat, lon);
      if (p.altitude > 0) way.push({ side: acrossSky(p, lat), altitude: p.altitude });
    }
    return way;
  };
  const wrong = [];
  for (const [name, lat, lon] of [['Washington', 38.9, -77], ['Kathmandu', 27.7, 85.3], ['Singapore', 1.35, 103.8], ['Lima', -12, -77], ['Sydney', -33.9, 151.2]]) {
    for (const d of ['2026-03-20', '2026-06-21', '2026-09-23', '2026-12-21']) {
      const way = day(d, lat, lon), dir = lat < 0 ? -1 : 1;
      const steps = way.slice(1).map((p, i) => (p.side - way[i].side) * dir);
      const top = way.reduce((a, b) => (b.altitude > a.altitude ? b : a));
      if (!(way[0].side * dir < -.6 && way.at(-1).side * dir > .6)) wrong.push(`${name} ${d}: not from side to side`);
      if (Math.max(...steps) > .04 || Math.min(...steps) < 0) wrong.push(`${name} ${d}: jumps or turns back`);
      if (Math.abs(top.side) > .05) wrong.push(`${name} ${d}: highest off the middle`);
    }
  }
  check('all year, north, south and between: steadily across, highest in the middle, right to left in the south', wrong, []);
}

console.log('\nSky: dawn, day, dusk, night (Washington, 2024-06-20, EDT)');
{
  const dc = (iso) => skyPhase(at(iso), 38.8951, -77.0364);
  check('05:30 dawn, 13:00 day, 20:50 dusk, 01:00 night',
    [dc('2024-06-20T09:30:00Z'), dc('2024-06-20T17:00:00Z'), dc('2024-06-21T00:50:00Z'), dc('2024-06-20T05:00:00Z')],
    ['dawn', 'day', 'dusk', 'night']);
}

console.log('\nSky: the moon');
const MOONS = [
  ['new', '2024-04-08T18:20:00Z', 0],   // the total solar eclipse
  ['full', '2024-04-23T23:48:00Z', 0.5],
  ['full', '2024-09-18T02:34:00Z', 0.5],  // a partial lunar eclipse
  ['new', '2025-01-29T12:35:00Z', 0],
  ['full', '2025-03-14T06:54:00Z', 0.5],  // a total lunar eclipse
];
for (const [name, iso, want] of MOONS) {
  const m = moonPhase(at(iso));
  check(`${name} moon ${iso.slice(0, 16)}Z: phase ${want} (±0.03), named "${name}"`,
    { near: phaseDist(m.phase, want) <= 0.03, name: m.name, lit: name === 'full' ? m.illumination > 0.97 : m.illumination < 0.03 },
    { near: true, name, lit: true });
}
{
  const q = moonPhase(at('2024-04-15T19:13:00Z')); // first quarter
  check('first quarter 2024-04-15: phase 0.25, half lit, waxing',
    { near: phaseDist(q.phase, 0.25) <= 0.03, half: within(q.illumination, 0.5, 0.05), waxing: q.waxing, name: q.name },
    { near: true, half: true, waxing: true, name: 'first quarter' });
  const w = moonPhase(at('2024-04-27T12:00:00Z'));
  check('four days after full: waning gibbous', { name: w.name, waxing: w.waxing }, { name: 'waning gibbous', waxing: false });
  // A full moon rises around sunset and sets around sunrise: on the night of
  // 2024-04-23 in Washington it is up in the south-east by 22:00 EDT, and
  // below the horizon at noon.
  const up = moonPosition(at('2024-04-24T02:00:00Z'), 38.8951, -77.0364);
  const down = moonPosition(at('2024-04-23T16:00:00Z'), 38.8951, -77.0364);
  check('the full moon: up in the south-east that evening, below the horizon at noon',
    { up: up.altitude > 5 && up.azimuth > 100 && up.azimuth < 180, down: down.altitude < 0 }, { up: true, down: true });
}

console.log('\nSky: seasons, by hemisphere');
{
  const both = (iso) => [season(at(iso), 40), season(at(iso), -34)];
  check('July: summer north, winter south', both('2024-07-01T00:00:00Z'), ['summer', 'winter']);
  check('January: winter north, summer south', both('2024-01-15T00:00:00Z'), ['winter', 'summer']);
  check('October: autumn north, spring south', both('2024-10-15T00:00:00Z'), ['autumn', 'spring']);
  // The March equinox of 2024 was 03:06 UTC on the 20th.
  check('turns at the real equinox: 19 March winter, 20 March 06:00 UTC spring',
    [season(at('2024-03-19T12:00:00Z'), 40), season(at('2024-03-20T06:00:00Z'), 40)], ['winter', 'spring']);
}

console.log('\nPlaces: the list');
{
  check('about 200 cities or more, each with a known zone fallback',
    { many: CITIES.length >= 200, allZones: CITIES.every((c) => TZ_FALLBACK[c.tz]) }, { many: true, allZones: true });
  const zones = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles',
    'America/Anchorage', 'Pacific/Honolulu', 'America/Halifax', 'America/St_Johns', 'America/Regina', 'Europe/London',
    'Europe/Berlin', 'Asia/Kolkata', 'Asia/Kathmandu', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney',
    'Australia/Perth', 'Australia/Adelaide', 'Pacific/Auckland', 'America/Sao_Paulo', 'Africa/Lagos',
    'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Tehran'];
  check('every major zone has a city in the list', zones.filter((z) => !CITIES.some((c) => c.tz === z)), []);
  check('a zone stands in with the city it\'s named after', TZ_FALLBACK['America/Chicago'].name, 'Chicago');
  check('unique ids', new Set(CITIES.map((c) => c.id)).size, CITIES.length);
}

console.log('\nPlaces: search');
{
  const names = (q, n = 3) => searchCities(q, n).map((c) => c.name);
  check('accents optional both ways: "zurich" finds Zürich, "São" finds São Paulo',
    [names('zurich', 1), names('São', 1), names('SAO PAULO', 1)], [['Zürich'], ['São Paulo'], ['São Paulo']]);
  check('a name\'s start before a word in it: "san" → San Francisco first', names('san', 1), ['San Francisco']);
  check('a word in the name counts: "york" → New York', names('york', 1), ['New York']);
  check('the exact name wins over a longer one starting with it: "Paris" not Paramaribo',
    names('par', 2).includes('Paris') && names('paris', 1)[0] === 'Paris', true);
  check('the country finds its cities: "nepal" → Kathmandu, Pokhara', names('nepal'), ['Kathmandu', 'Pokhara']);
  check('name and country together: "portland united"', names('portland united', 1), ['Portland']);
  check('nothing typed: nothing listed', searchCities('  '), []);
  check('the limit holds', searchCities('a', 4).length, 4);
}

console.log('\nPlaces: which place the sky uses');
{
  const r = (...a) => { const p = resolvePlace(...a); return [p.source, p.name]; };
  check('a saved city in the device\'s zone: the city', r('pokhara', 'Asia/Kathmandu'), ['city', 'Pokhara']);
  check('…an old name for the same zone still matches (Asia/Katmandu)', r('pokhara', 'Asia/Katmandu'), ['city', 'Pokhara']);
  check('a saved city in another zone: ignored, the device\'s zone stands in', r('pokhara', 'America/Chicago'), ['timezone', 'Chicago']);
  check('no city: the zone\'s city', r(null, 'Australia/Perth'), ['timezone', 'Perth']);
  check('an id no longer in the list: as if none', r('atlantis', 'Europe/Paris'), ['timezone', 'Paris']);
  check('an alias zone: India\'s fallback (Asia/Calcutta)', r(null, 'Asia/Calcutta'), ['timezone', 'Kolkata']);
  check('an unlisted zone in a listed state: its neighbour (America/Indiana/Vevay)', r(null, 'America/Indiana/Vevay'), ['timezone', 'Indianapolis']);
  const unknown = resolvePlace(null, 'Mars/Olympus', -300);
  check('an unknown zone: the default, on the meridian of the UTC offset',
    { source: unknown.source, lon: unknown.lon, lat: unknown.lat > 30 && unknown.lat < 60 }, { source: 'default', lon: -75, lat: true });
  check('Etc/GMT+5 is UTC−5 (POSIX signs)', resolvePlace(null, 'Etc/GMT+5').lon, -75);
  check('a city with no device zone to compare: the city', r('kathmandu', null), ['city', 'Kathmandu']);
  check('the city\'s own coordinates are used', (({ lat, lon }) => [lat, lon])(resolvePlace('tromso', 'Europe/Oslo')),
    [cityById('tromso').lat, cityById('tromso').lon]);
}

if (failures.length) {
  console.error(`\n❌ Sky and places: ${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\n✅ Sky and places');
