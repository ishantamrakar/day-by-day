// Core: where on Earth the Garden's sky is — an offline list of cities, and
// the rule for which coordinates to use.
//
// PORTABLE — no DOM, no browser APIs. Pure data and helpers. The setting
// (Settings → General → Your city) is read and written by js/ui/place.js;
// the sky itself is js/core/sky.js.
//
// No geolocation, no network (maintainer, 2026-12-16): the city is picked
// from this list, and without one the device's time zone stands in.
//
// Each row: [id, name, country, lat, lon, IANA time zone]. Coordinates are
// city centres to ~0.01°, plenty for a sunrise to the minute. Order matters
// once: within a time zone, the first city listed is that zone's stand-in
// (TZ_FALLBACK) unless a city is named after the zone; search ties also
// fall back to list order, so bigger cities come first in each region.

const ROWS = [
  // ── North America ──
  ['new-york', 'New York', 'United States', 40.7128, -74.0060, 'America/New_York'],
  ['washington-dc', 'Washington, D.C.', 'United States', 38.8951, -77.0364, 'America/New_York'],
  ['boston', 'Boston', 'United States', 42.3601, -71.0589, 'America/New_York'],
  ['philadelphia', 'Philadelphia', 'United States', 39.9526, -75.1652, 'America/New_York'],
  ['atlanta', 'Atlanta', 'United States', 33.7490, -84.3880, 'America/New_York'],
  ['miami', 'Miami', 'United States', 25.7617, -80.1918, 'America/New_York'],
  ['detroit', 'Detroit', 'United States', 42.3314, -83.0458, 'America/Detroit'],
  ['indianapolis', 'Indianapolis', 'United States', 39.7684, -86.1581, 'America/Indiana/Indianapolis'],
  ['chicago', 'Chicago', 'United States', 41.8781, -87.6298, 'America/Chicago'],
  ['houston', 'Houston', 'United States', 29.7604, -95.3698, 'America/Chicago'],
  ['dallas', 'Dallas', 'United States', 32.7767, -96.7970, 'America/Chicago'],
  ['austin', 'Austin', 'United States', 30.2672, -97.7431, 'America/Chicago'],
  ['minneapolis', 'Minneapolis', 'United States', 44.9778, -93.2650, 'America/Chicago'],
  ['new-orleans', 'New Orleans', 'United States', 29.9511, -90.0715, 'America/Chicago'],
  ['denver', 'Denver', 'United States', 39.7392, -104.9903, 'America/Denver'],
  ['salt-lake-city', 'Salt Lake City', 'United States', 40.7608, -111.8910, 'America/Denver'],
  ['boise', 'Boise', 'United States', 43.6150, -116.2023, 'America/Boise'],
  ['phoenix', 'Phoenix', 'United States', 33.4484, -112.0740, 'America/Phoenix'],
  ['los-angeles', 'Los Angeles', 'United States', 34.0522, -118.2437, 'America/Los_Angeles'],
  ['san-francisco', 'San Francisco', 'United States', 37.7749, -122.4194, 'America/Los_Angeles'],
  ['san-diego', 'San Diego', 'United States', 32.7157, -117.1611, 'America/Los_Angeles'],
  ['seattle', 'Seattle', 'United States', 47.6062, -122.3321, 'America/Los_Angeles'],
  ['portland', 'Portland', 'United States', 45.5152, -122.6784, 'America/Los_Angeles'],
  ['las-vegas', 'Las Vegas', 'United States', 36.1699, -115.1398, 'America/Los_Angeles'],
  ['anchorage', 'Anchorage', 'United States', 61.2181, -149.9003, 'America/Anchorage'],
  ['juneau', 'Juneau', 'United States', 58.3019, -134.4197, 'America/Juneau'],
  ['honolulu', 'Honolulu', 'United States', 21.3069, -157.8583, 'Pacific/Honolulu'],
  ['toronto', 'Toronto', 'Canada', 43.6532, -79.3832, 'America/Toronto'],
  ['montreal', 'Montréal', 'Canada', 45.5017, -73.5673, 'America/Toronto'],
  ['ottawa', 'Ottawa', 'Canada', 45.4215, -75.6972, 'America/Toronto'],
  ['winnipeg', 'Winnipeg', 'Canada', 49.8951, -97.1384, 'America/Winnipeg'],
  ['regina', 'Regina', 'Canada', 50.4452, -104.6189, 'America/Regina'],
  ['edmonton', 'Edmonton', 'Canada', 53.5461, -113.4938, 'America/Edmonton'],
  ['calgary', 'Calgary', 'Canada', 51.0447, -114.0719, 'America/Edmonton'],
  ['vancouver', 'Vancouver', 'Canada', 49.2827, -123.1207, 'America/Vancouver'],
  ['halifax', 'Halifax', 'Canada', 44.6488, -63.5752, 'America/Halifax'],
  ['st-johns', 'St. John\'s', 'Canada', 47.5615, -52.7126, 'America/St_Johns'],
  ['whitehorse', 'Whitehorse', 'Canada', 60.7212, -135.0568, 'America/Whitehorse'],
  ['yellowknife', 'Yellowknife', 'Canada', 62.4540, -114.3718, 'America/Yellowknife'],
  ['iqaluit', 'Iqaluit', 'Canada', 63.7467, -68.5170, 'America/Iqaluit'],
  ['nuuk', 'Nuuk', 'Greenland', 64.1814, -51.6941, 'America/Nuuk'],
  ['hamilton-bm', 'Hamilton', 'Bermuda', 32.2949, -64.7814, 'Atlantic/Bermuda'],
  ['mexico-city', 'Mexico City', 'Mexico', 19.4326, -99.1332, 'America/Mexico_City'],
  ['guadalajara', 'Guadalajara', 'Mexico', 20.6597, -103.3496, 'America/Mexico_City'],
  ['monterrey', 'Monterrey', 'Mexico', 25.6866, -100.3161, 'America/Monterrey'],
  ['tijuana', 'Tijuana', 'Mexico', 32.5149, -117.0382, 'America/Tijuana'],
  ['cancun', 'Cancún', 'Mexico', 21.1619, -86.8515, 'America/Cancun'],
  ['guatemala-city', 'Guatemala City', 'Guatemala', 14.6349, -90.5069, 'America/Guatemala'],
  ['san-salvador', 'San Salvador', 'El Salvador', 13.6929, -89.2182, 'America/El_Salvador'],
  ['tegucigalpa', 'Tegucigalpa', 'Honduras', 14.0723, -87.1921, 'America/Tegucigalpa'],
  ['managua', 'Managua', 'Nicaragua', 12.1150, -86.2362, 'America/Managua'],
  ['san-jose-cr', 'San José', 'Costa Rica', 9.9281, -84.0907, 'America/Costa_Rica'],
  ['panama-city', 'Panama City', 'Panama', 8.9824, -79.5199, 'America/Panama'],
  ['havana', 'Havana', 'Cuba', 23.1136, -82.3666, 'America/Havana'],
  ['nassau', 'Nassau', 'Bahamas', 25.0443, -77.3504, 'America/Nassau'],
  ['kingston', 'Kingston', 'Jamaica', 17.9714, -76.7920, 'America/Jamaica'],
  ['port-au-prince', 'Port-au-Prince', 'Haiti', 18.5944, -72.3074, 'America/Port-au-Prince'],
  ['santo-domingo', 'Santo Domingo', 'Dominican Republic', 18.4861, -69.9312, 'America/Santo_Domingo'],
  ['san-juan', 'San Juan', 'Puerto Rico', 18.4655, -66.1057, 'America/Puerto_Rico'],
  ['port-of-spain', 'Port of Spain', 'Trinidad and Tobago', 10.6549, -61.5019, 'America/Port_of_Spain'],

  // ── South America ──
  ['bogota', 'Bogotá', 'Colombia', 4.7110, -74.0721, 'America/Bogota'],
  ['medellin', 'Medellín', 'Colombia', 6.2442, -75.5812, 'America/Bogota'],
  ['caracas', 'Caracas', 'Venezuela', 10.4806, -66.9036, 'America/Caracas'],
  ['georgetown', 'Georgetown', 'Guyana', 6.8013, -58.1551, 'America/Guyana'],
  ['paramaribo', 'Paramaribo', 'Suriname', 5.8520, -55.2038, 'America/Paramaribo'],
  ['quito', 'Quito', 'Ecuador', -0.1807, -78.4678, 'America/Guayaquil'],
  ['guayaquil', 'Guayaquil', 'Ecuador', -2.1710, -79.9224, 'America/Guayaquil'],
  ['lima', 'Lima', 'Peru', -12.0464, -77.0428, 'America/Lima'],
  ['la-paz', 'La Paz', 'Bolivia', -16.4897, -68.1193, 'America/La_Paz'],
  ['santiago', 'Santiago', 'Chile', -33.4489, -70.6693, 'America/Santiago'],
  ['buenos-aires', 'Buenos Aires', 'Argentina', -34.6037, -58.3816, 'America/Argentina/Buenos_Aires'],
  ['cordoba-ar', 'Córdoba', 'Argentina', -31.4201, -64.1888, 'America/Argentina/Cordoba'],
  ['montevideo', 'Montevideo', 'Uruguay', -34.9011, -56.1645, 'America/Montevideo'],
  ['asuncion', 'Asunción', 'Paraguay', -25.2637, -57.5759, 'America/Asuncion'],
  ['sao-paulo', 'São Paulo', 'Brazil', -23.5505, -46.6333, 'America/Sao_Paulo'],
  ['rio-de-janeiro', 'Rio de Janeiro', 'Brazil', -22.9068, -43.1729, 'America/Sao_Paulo'],
  ['brasilia', 'Brasília', 'Brazil', -15.7975, -47.8919, 'America/Sao_Paulo'],
  ['salvador-br', 'Salvador', 'Brazil', -12.9777, -38.5016, 'America/Bahia'],
  ['recife', 'Recife', 'Brazil', -8.0476, -34.8770, 'America/Recife'],
  ['fortaleza', 'Fortaleza', 'Brazil', -3.7319, -38.5267, 'America/Fortaleza'],
  ['belem', 'Belém', 'Brazil', -1.4558, -48.4902, 'America/Belem'],
  ['manaus', 'Manaus', 'Brazil', -3.1190, -60.0217, 'America/Manaus'],

  // ── Europe ──
  ['london', 'London', 'United Kingdom', 51.5074, -0.1278, 'Europe/London'],
  ['manchester', 'Manchester', 'United Kingdom', 53.4808, -2.2426, 'Europe/London'],
  ['edinburgh', 'Edinburgh', 'United Kingdom', 55.9533, -3.1883, 'Europe/London'],
  ['dublin', 'Dublin', 'Ireland', 53.3498, -6.2603, 'Europe/Dublin'],
  ['reykjavik', 'Reykjavík', 'Iceland', 64.1466, -21.9426, 'Atlantic/Reykjavik'],
  ['lisbon', 'Lisbon', 'Portugal', 38.7223, -9.1393, 'Europe/Lisbon'],
  ['porto', 'Porto', 'Portugal', 41.1579, -8.6291, 'Europe/Lisbon'],
  ['ponta-delgada', 'Ponta Delgada', 'Portugal (Azores)', 37.7412, -25.6756, 'Atlantic/Azores'],
  ['madrid', 'Madrid', 'Spain', 40.4168, -3.7038, 'Europe/Madrid'],
  ['barcelona', 'Barcelona', 'Spain', 41.3851, 2.1734, 'Europe/Madrid'],
  ['las-palmas', 'Las Palmas', 'Spain (Canary Islands)', 28.1235, -15.4363, 'Atlantic/Canary'],
  ['paris', 'Paris', 'France', 48.8566, 2.3522, 'Europe/Paris'],
  ['lyon', 'Lyon', 'France', 45.7640, 4.8357, 'Europe/Paris'],
  ['marseille', 'Marseille', 'France', 43.2965, 5.3698, 'Europe/Paris'],
  ['brussels', 'Brussels', 'Belgium', 50.8503, 4.3517, 'Europe/Brussels'],
  ['amsterdam', 'Amsterdam', 'Netherlands', 52.3676, 4.9041, 'Europe/Amsterdam'],
  ['luxembourg', 'Luxembourg', 'Luxembourg', 49.6116, 6.1319, 'Europe/Luxembourg'],
  ['berlin', 'Berlin', 'Germany', 52.5200, 13.4050, 'Europe/Berlin'],
  ['hamburg', 'Hamburg', 'Germany', 53.5511, 9.9937, 'Europe/Berlin'],
  ['munich', 'Munich', 'Germany', 48.1351, 11.5820, 'Europe/Berlin'],
  ['frankfurt', 'Frankfurt', 'Germany', 50.1109, 8.6821, 'Europe/Berlin'],
  ['zurich', 'Zürich', 'Switzerland', 47.3769, 8.5417, 'Europe/Zurich'],
  ['geneva', 'Geneva', 'Switzerland', 46.2044, 6.1432, 'Europe/Zurich'],
  ['vienna', 'Vienna', 'Austria', 48.2082, 16.3738, 'Europe/Vienna'],
  ['rome', 'Rome', 'Italy', 41.9028, 12.4964, 'Europe/Rome'],
  ['milan', 'Milan', 'Italy', 45.4642, 9.1900, 'Europe/Rome'],
  ['naples', 'Naples', 'Italy', 40.8518, 14.2681, 'Europe/Rome'],
  ['valletta', 'Valletta', 'Malta', 35.8989, 14.5146, 'Europe/Malta'],
  ['copenhagen', 'Copenhagen', 'Denmark', 55.6761, 12.5683, 'Europe/Copenhagen'],
  ['oslo', 'Oslo', 'Norway', 59.9139, 10.7522, 'Europe/Oslo'],
  ['tromso', 'Tromsø', 'Norway', 69.6492, 18.9553, 'Europe/Oslo'],
  ['stockholm', 'Stockholm', 'Sweden', 59.3293, 18.0686, 'Europe/Stockholm'],
  ['helsinki', 'Helsinki', 'Finland', 60.1699, 24.9384, 'Europe/Helsinki'],
  ['tallinn', 'Tallinn', 'Estonia', 59.4370, 24.7536, 'Europe/Tallinn'],
  ['riga', 'Riga', 'Latvia', 56.9496, 24.1052, 'Europe/Riga'],
  ['vilnius', 'Vilnius', 'Lithuania', 54.6872, 25.2797, 'Europe/Vilnius'],
  ['warsaw', 'Warsaw', 'Poland', 52.2297, 21.0122, 'Europe/Warsaw'],
  ['krakow', 'Kraków', 'Poland', 50.0647, 19.9450, 'Europe/Warsaw'],
  ['prague', 'Prague', 'Czechia', 50.0755, 14.4378, 'Europe/Prague'],
  ['bratislava', 'Bratislava', 'Slovakia', 48.1486, 17.1077, 'Europe/Bratislava'],
  ['budapest', 'Budapest', 'Hungary', 47.4979, 19.0402, 'Europe/Budapest'],
  ['ljubljana', 'Ljubljana', 'Slovenia', 46.0569, 14.5058, 'Europe/Ljubljana'],
  ['zagreb', 'Zagreb', 'Croatia', 45.8150, 15.9819, 'Europe/Zagreb'],
  ['belgrade', 'Belgrade', 'Serbia', 44.7866, 20.4489, 'Europe/Belgrade'],
  ['sarajevo', 'Sarajevo', 'Bosnia and Herzegovina', 43.8563, 18.4131, 'Europe/Sarajevo'],
  ['bucharest', 'Bucharest', 'Romania', 44.4268, 26.1025, 'Europe/Bucharest'],
  ['sofia', 'Sofia', 'Bulgaria', 42.6977, 23.3219, 'Europe/Sofia'],
  ['athens', 'Athens', 'Greece', 37.9838, 23.7275, 'Europe/Athens'],
  ['nicosia', 'Nicosia', 'Cyprus', 35.1856, 33.3823, 'Asia/Nicosia'],
  ['istanbul', 'Istanbul', 'Türkiye', 41.0082, 28.9784, 'Europe/Istanbul'],
  ['ankara', 'Ankara', 'Türkiye', 39.9334, 32.8597, 'Europe/Istanbul'],
  ['kyiv', 'Kyiv', 'Ukraine', 50.4501, 30.5234, 'Europe/Kyiv'],
  ['chisinau', 'Chișinău', 'Moldova', 47.0105, 28.8638, 'Europe/Chisinau'],
  ['minsk', 'Minsk', 'Belarus', 53.9006, 27.5590, 'Europe/Minsk'],
  ['kaliningrad', 'Kaliningrad', 'Russia', 54.7104, 20.4522, 'Europe/Kaliningrad'],
  ['moscow', 'Moscow', 'Russia', 55.7558, 37.6173, 'Europe/Moscow'],
  ['saint-petersburg', 'Saint Petersburg', 'Russia', 59.9311, 30.3609, 'Europe/Moscow'],
  ['samara', 'Samara', 'Russia', 53.1959, 50.1002, 'Europe/Samara'],

  // ── Middle East, Caucasus, Central Asia, Russia east of the Urals ──
  ['tbilisi', 'Tbilisi', 'Georgia', 41.7151, 44.8271, 'Asia/Tbilisi'],
  ['yerevan', 'Yerevan', 'Armenia', 40.1792, 44.4991, 'Asia/Yerevan'],
  ['baku', 'Baku', 'Azerbaijan', 40.4093, 49.8671, 'Asia/Baku'],
  ['tehran', 'Tehran', 'Iran', 35.6892, 51.3890, 'Asia/Tehran'],
  ['baghdad', 'Baghdad', 'Iraq', 33.3152, 44.3661, 'Asia/Baghdad'],
  ['beirut', 'Beirut', 'Lebanon', 33.8938, 35.5018, 'Asia/Beirut'],
  ['damascus', 'Damascus', 'Syria', 33.5138, 36.2765, 'Asia/Damascus'],
  ['amman', 'Amman', 'Jordan', 31.9454, 35.9284, 'Asia/Amman'],
  ['jerusalem', 'Jerusalem', 'Israel', 31.7683, 35.2137, 'Asia/Jerusalem'],
  ['tel-aviv', 'Tel Aviv', 'Israel', 32.0853, 34.7818, 'Asia/Jerusalem'],
  ['gaza', 'Gaza', 'Palestine', 31.5017, 34.4668, 'Asia/Gaza'],
  ['riyadh', 'Riyadh', 'Saudi Arabia', 24.7136, 46.6753, 'Asia/Riyadh'],
  ['jeddah', 'Jeddah', 'Saudi Arabia', 21.4858, 39.1925, 'Asia/Riyadh'],
  ['kuwait-city', 'Kuwait City', 'Kuwait', 29.3759, 47.9774, 'Asia/Kuwait'],
  ['manama', 'Manama', 'Bahrain', 26.2285, 50.5860, 'Asia/Bahrain'],
  ['doha', 'Doha', 'Qatar', 25.2854, 51.5310, 'Asia/Qatar'],
  ['dubai', 'Dubai', 'United Arab Emirates', 25.2048, 55.2708, 'Asia/Dubai'],
  ['abu-dhabi', 'Abu Dhabi', 'United Arab Emirates', 24.4539, 54.3773, 'Asia/Dubai'],
  ['muscat', 'Muscat', 'Oman', 23.5880, 58.3829, 'Asia/Muscat'],
  ['kabul', 'Kabul', 'Afghanistan', 34.5553, 69.2075, 'Asia/Kabul'],
  ['tashkent', 'Tashkent', 'Uzbekistan', 41.2995, 69.2401, 'Asia/Tashkent'],
  ['ashgabat', 'Ashgabat', 'Turkmenistan', 37.9601, 58.3261, 'Asia/Ashgabat'],
  ['dushanbe', 'Dushanbe', 'Tajikistan', 38.5598, 68.7870, 'Asia/Dushanbe'],
  ['bishkek', 'Bishkek', 'Kyrgyzstan', 42.8746, 74.5698, 'Asia/Bishkek'],
  ['almaty', 'Almaty', 'Kazakhstan', 43.2220, 76.8512, 'Asia/Almaty'],
  ['astana', 'Astana', 'Kazakhstan', 51.1694, 71.4491, 'Asia/Almaty'],
  ['yekaterinburg', 'Yekaterinburg', 'Russia', 56.8389, 60.6057, 'Asia/Yekaterinburg'],
  ['omsk', 'Omsk', 'Russia', 54.9885, 73.3242, 'Asia/Omsk'],
  ['novosibirsk', 'Novosibirsk', 'Russia', 55.0084, 82.9357, 'Asia/Novosibirsk'],
  ['krasnoyarsk', 'Krasnoyarsk', 'Russia', 56.0153, 92.8932, 'Asia/Krasnoyarsk'],
  ['irkutsk', 'Irkutsk', 'Russia', 52.2870, 104.3050, 'Asia/Irkutsk'],
  ['yakutsk', 'Yakutsk', 'Russia', 62.0355, 129.6755, 'Asia/Yakutsk'],
  ['vladivostok', 'Vladivostok', 'Russia', 43.1155, 131.8855, 'Asia/Vladivostok'],
  ['magadan', 'Magadan', 'Russia', 59.5612, 150.8301, 'Asia/Magadan'],
  ['petropavlovsk', 'Petropavlovsk-Kamchatsky', 'Russia', 53.0452, 158.6511, 'Asia/Kamchatka'],

  // ── South Asia ──
  ['karachi', 'Karachi', 'Pakistan', 24.8607, 67.0011, 'Asia/Karachi'],
  ['lahore', 'Lahore', 'Pakistan', 31.5204, 74.3587, 'Asia/Karachi'],
  ['islamabad', 'Islamabad', 'Pakistan', 33.6844, 73.0479, 'Asia/Karachi'],
  ['kolkata', 'Kolkata', 'India', 22.5726, 88.3639, 'Asia/Kolkata'],
  ['new-delhi', 'New Delhi', 'India', 28.6139, 77.2090, 'Asia/Kolkata'],
  ['mumbai', 'Mumbai', 'India', 19.0760, 72.8777, 'Asia/Kolkata'],
  ['bengaluru', 'Bengaluru', 'India', 12.9716, 77.5946, 'Asia/Kolkata'],
  ['chennai', 'Chennai', 'India', 13.0827, 80.2707, 'Asia/Kolkata'],
  ['hyderabad', 'Hyderabad', 'India', 17.3850, 78.4867, 'Asia/Kolkata'],
  ['pune', 'Pune', 'India', 18.5204, 73.8567, 'Asia/Kolkata'],
  ['ahmedabad', 'Ahmedabad', 'India', 23.0225, 72.5714, 'Asia/Kolkata'],
  ['jaipur', 'Jaipur', 'India', 26.9124, 75.7873, 'Asia/Kolkata'],
  ['kathmandu', 'Kathmandu', 'Nepal', 27.7172, 85.3240, 'Asia/Kathmandu'],
  ['pokhara', 'Pokhara', 'Nepal', 28.2096, 83.9856, 'Asia/Kathmandu'],
  ['thimphu', 'Thimphu', 'Bhutan', 27.4728, 89.6390, 'Asia/Thimphu'],
  ['dhaka', 'Dhaka', 'Bangladesh', 23.8103, 90.4125, 'Asia/Dhaka'],
  ['colombo', 'Colombo', 'Sri Lanka', 6.9271, 79.8612, 'Asia/Colombo'],
  ['male', 'Malé', 'Maldives', 4.1755, 73.5093, 'Indian/Maldives'],

  // ── East and Southeast Asia ──
  ['shanghai', 'Shanghai', 'China', 31.2304, 121.4737, 'Asia/Shanghai'],
  ['beijing', 'Beijing', 'China', 39.9042, 116.4074, 'Asia/Shanghai'],
  ['guangzhou', 'Guangzhou', 'China', 23.1291, 113.2644, 'Asia/Shanghai'],
  ['shenzhen', 'Shenzhen', 'China', 22.5431, 114.0579, 'Asia/Shanghai'],
  ['chengdu', 'Chengdu', 'China', 30.5728, 104.0668, 'Asia/Shanghai'],
  ['wuhan', 'Wuhan', 'China', 30.5928, 114.3055, 'Asia/Shanghai'],
  ['xian', 'Xi\'an', 'China', 34.3416, 108.9398, 'Asia/Shanghai'],
  ['lhasa', 'Lhasa', 'China', 29.6520, 91.1721, 'Asia/Shanghai'],
  ['urumqi', 'Ürümqi', 'China', 43.8256, 87.6168, 'Asia/Urumqi'],
  ['hong-kong', 'Hong Kong', 'China', 22.3193, 114.1694, 'Asia/Hong_Kong'],
  ['macau', 'Macau', 'China', 22.1987, 113.5439, 'Asia/Macau'],
  ['taipei', 'Taipei', 'Taiwan', 25.0330, 121.5654, 'Asia/Taipei'],
  ['ulaanbaatar', 'Ulaanbaatar', 'Mongolia', 47.8864, 106.9057, 'Asia/Ulaanbaatar'],
  ['seoul', 'Seoul', 'South Korea', 37.5665, 126.9780, 'Asia/Seoul'],
  ['busan', 'Busan', 'South Korea', 35.1796, 129.0756, 'Asia/Seoul'],
  ['pyongyang', 'Pyongyang', 'North Korea', 39.0392, 125.7625, 'Asia/Pyongyang'],
  ['tokyo', 'Tokyo', 'Japan', 35.6762, 139.6503, 'Asia/Tokyo'],
  ['osaka', 'Osaka', 'Japan', 34.6937, 135.5023, 'Asia/Tokyo'],
  ['kyoto', 'Kyoto', 'Japan', 35.0116, 135.7681, 'Asia/Tokyo'],
  ['sapporo', 'Sapporo', 'Japan', 43.0618, 141.3545, 'Asia/Tokyo'],
  ['fukuoka', 'Fukuoka', 'Japan', 33.5902, 130.4017, 'Asia/Tokyo'],
  ['naha', 'Naha', 'Japan', 26.2124, 127.6809, 'Asia/Tokyo'],
  ['manila', 'Manila', 'Philippines', 14.5995, 120.9842, 'Asia/Manila'],
  ['cebu', 'Cebu', 'Philippines', 10.3157, 123.8854, 'Asia/Manila'],
  ['ho-chi-minh-city', 'Ho Chi Minh City', 'Vietnam', 10.8231, 106.6297, 'Asia/Ho_Chi_Minh'],
  ['hanoi', 'Hanoi', 'Vietnam', 21.0278, 105.8342, 'Asia/Ho_Chi_Minh'],
  ['bangkok', 'Bangkok', 'Thailand', 13.7563, 100.5018, 'Asia/Bangkok'],
  ['chiang-mai', 'Chiang Mai', 'Thailand', 18.7883, 98.9853, 'Asia/Bangkok'],
  ['phnom-penh', 'Phnom Penh', 'Cambodia', 11.5564, 104.9282, 'Asia/Phnom_Penh'],
  ['vientiane', 'Vientiane', 'Laos', 17.9757, 102.6331, 'Asia/Vientiane'],
  ['yangon', 'Yangon', 'Myanmar', 16.8409, 96.1735, 'Asia/Yangon'],
  ['kuala-lumpur', 'Kuala Lumpur', 'Malaysia', 3.1390, 101.6869, 'Asia/Kuala_Lumpur'],
  ['singapore', 'Singapore', 'Singapore', 1.3521, 103.8198, 'Asia/Singapore'],
  ['bandar-seri-begawan', 'Bandar Seri Begawan', 'Brunei', 4.9031, 114.9398, 'Asia/Brunei'],
  ['jakarta', 'Jakarta', 'Indonesia', -6.2088, 106.8456, 'Asia/Jakarta'],
  ['makassar', 'Makassar', 'Indonesia', -5.1477, 119.4327, 'Asia/Makassar'],
  ['denpasar', 'Denpasar (Bali)', 'Indonesia', -8.6705, 115.2126, 'Asia/Makassar'],
  ['jayapura', 'Jayapura', 'Indonesia', -2.5337, 140.7181, 'Asia/Jayapura'],
  ['dili', 'Dili', 'Timor-Leste', -8.5569, 125.5603, 'Asia/Dili'],

  // ── Oceania ──
  ['sydney', 'Sydney', 'Australia', -33.8688, 151.2093, 'Australia/Sydney'],
  ['canberra', 'Canberra', 'Australia', -35.2809, 149.1300, 'Australia/Sydney'],
  ['melbourne', 'Melbourne', 'Australia', -37.8136, 144.9631, 'Australia/Melbourne'],
  ['brisbane', 'Brisbane', 'Australia', -27.4698, 153.0251, 'Australia/Brisbane'],
  ['cairns', 'Cairns', 'Australia', -16.9186, 145.7781, 'Australia/Brisbane'],
  ['adelaide', 'Adelaide', 'Australia', -34.9285, 138.6007, 'Australia/Adelaide'],
  ['darwin', 'Darwin', 'Australia', -12.4634, 130.8456, 'Australia/Darwin'],
  ['perth', 'Perth', 'Australia', -31.9505, 115.8605, 'Australia/Perth'],
  ['hobart', 'Hobart', 'Australia', -42.8821, 147.3272, 'Australia/Hobart'],
  ['auckland', 'Auckland', 'New Zealand', -36.8485, 174.7633, 'Pacific/Auckland'],
  ['wellington', 'Wellington', 'New Zealand', -41.2865, 174.7762, 'Pacific/Auckland'],
  ['christchurch', 'Christchurch', 'New Zealand', -43.5321, 172.6362, 'Pacific/Auckland'],
  ['queenstown', 'Queenstown', 'New Zealand', -45.0312, 168.6626, 'Pacific/Auckland'],
  ['port-moresby', 'Port Moresby', 'Papua New Guinea', -9.4438, 147.1803, 'Pacific/Port_Moresby'],
  ['guam', 'Hagåtña', 'Guam', 13.4443, 144.7937, 'Pacific/Guam'],
  ['noumea', 'Nouméa', 'New Caledonia', -22.2758, 166.4580, 'Pacific/Noumea'],
  ['suva', 'Suva', 'Fiji', -18.1248, 178.4501, 'Pacific/Fiji'],
  ['apia', 'Apia', 'Samoa', -13.8507, -171.7514, 'Pacific/Apia'],
  ['nukualofa', 'Nukuʻalofa', 'Tonga', -21.1394, -175.2049, 'Pacific/Tongatapu'],
  ['papeete', 'Papeete', 'French Polynesia', -17.5516, -149.5585, 'Pacific/Tahiti'],

  // ── Africa ──
  ['cairo', 'Cairo', 'Egypt', 30.0444, 31.2357, 'Africa/Cairo'],
  ['alexandria', 'Alexandria', 'Egypt', 31.2001, 29.9187, 'Africa/Cairo'],
  ['casablanca', 'Casablanca', 'Morocco', 33.5731, -7.5898, 'Africa/Casablanca'],
  ['marrakesh', 'Marrakesh', 'Morocco', 31.6295, -7.9811, 'Africa/Casablanca'],
  ['algiers', 'Algiers', 'Algeria', 36.7538, 3.0588, 'Africa/Algiers'],
  ['tunis', 'Tunis', 'Tunisia', 36.8065, 10.1815, 'Africa/Tunis'],
  ['tripoli', 'Tripoli', 'Libya', 32.8872, 13.1913, 'Africa/Tripoli'],
  ['khartoum', 'Khartoum', 'Sudan', 15.5007, 32.5599, 'Africa/Khartoum'],
  ['addis-ababa', 'Addis Ababa', 'Ethiopia', 9.0300, 38.7400, 'Africa/Addis_Ababa'],
  ['mogadishu', 'Mogadishu', 'Somalia', 2.0469, 45.3182, 'Africa/Mogadishu'],
  ['nairobi', 'Nairobi', 'Kenya', -1.2921, 36.8219, 'Africa/Nairobi'],
  ['mombasa', 'Mombasa', 'Kenya', -4.0435, 39.6682, 'Africa/Nairobi'],
  ['kampala', 'Kampala', 'Uganda', 0.3476, 32.5825, 'Africa/Kampala'],
  ['kigali', 'Kigali', 'Rwanda', -1.9441, 30.0619, 'Africa/Kigali'],
  ['dar-es-salaam', 'Dar es Salaam', 'Tanzania', -6.7924, 39.2083, 'Africa/Dar_es_Salaam'],
  ['lagos', 'Lagos', 'Nigeria', 6.5244, 3.3792, 'Africa/Lagos'],
  ['abuja', 'Abuja', 'Nigeria', 9.0765, 7.3986, 'Africa/Lagos'],
  ['accra', 'Accra', 'Ghana', 5.6037, -0.1870, 'Africa/Accra'],
  ['abidjan', 'Abidjan', 'Côte d\'Ivoire', 5.3600, -4.0083, 'Africa/Abidjan'],
  ['dakar', 'Dakar', 'Senegal', 14.7167, -17.4677, 'Africa/Dakar'],
  ['bamako', 'Bamako', 'Mali', 12.6392, -8.0029, 'Africa/Bamako'],
  ['praia', 'Praia', 'Cabo Verde', 14.9330, -23.5133, 'Atlantic/Cape_Verde'],
  ['douala', 'Douala', 'Cameroon', 4.0511, 9.7679, 'Africa/Douala'],
  ['kinshasa', 'Kinshasa', 'DR Congo', -4.4419, 15.2663, 'Africa/Kinshasa'],
  ['lubumbashi', 'Lubumbashi', 'DR Congo', -11.6876, 27.5026, 'Africa/Lubumbashi'],
  ['luanda', 'Luanda', 'Angola', -8.8390, 13.2894, 'Africa/Luanda'],
  ['lusaka', 'Lusaka', 'Zambia', -15.3875, 28.3228, 'Africa/Lusaka'],
  ['harare', 'Harare', 'Zimbabwe', -17.8252, 31.0335, 'Africa/Harare'],
  ['maputo', 'Maputo', 'Mozambique', -25.9692, 32.5732, 'Africa/Maputo'],
  ['windhoek', 'Windhoek', 'Namibia', -22.5609, 17.0658, 'Africa/Windhoek'],
  ['gaborone', 'Gaborone', 'Botswana', -24.6282, 25.9231, 'Africa/Gaborone'],
  ['johannesburg', 'Johannesburg', 'South Africa', -26.2041, 28.0473, 'Africa/Johannesburg'],
  ['cape-town', 'Cape Town', 'South Africa', -33.9249, 18.4241, 'Africa/Johannesburg'],
  ['durban', 'Durban', 'South Africa', -29.8587, 31.0218, 'Africa/Johannesburg'],
  ['antananarivo', 'Antananarivo', 'Madagascar', -18.8792, 47.5079, 'Indian/Antananarivo'],
  ['port-louis', 'Port Louis', 'Mauritius', -20.1609, 57.5012, 'Indian/Mauritius'],
];

export const CITIES = ROWS.map(([id, name, country, lat, lon, tz]) => ({ id, name, country, lat, lon, tz }));
const BY_ID = new Map(CITIES.map((c) => [c.id, c]));
export const cityById = (id) => BY_ID.get(id) || null;

// Old and alternative names a device may report for a zone in the list.
// Browsers differ (Chrome still says Asia/Calcutta and Asia/Katmandu on some
// systems); without this, an Indian device would miss India's fallback and
// a saved Indian city would count as "another time zone".
const TZ_ALIASES = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Ulan_Bator': 'Asia/Ulaanbaatar',
  'Asia/Dacca': 'Asia/Dhaka',
  'Asia/Thimbu': 'Asia/Thimphu',
  'Asia/Macao': 'Asia/Macau',
  'Asia/Tel_Aviv': 'Asia/Jerusalem',
  'Asia/Chongqing': 'Asia/Shanghai',
  'Asia/Harbin': 'Asia/Shanghai',
  'Europe/Kiev': 'Europe/Kyiv',
  'Europe/Nicosia': 'Asia/Nicosia',
  'America/Godthab': 'America/Nuuk',
  'America/Montreal': 'America/Toronto',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Fort_Wayne': 'America/Indiana/Indianapolis',
  'America/Ensenada': 'America/Tijuana',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Pacific/Samoa': 'Pacific/Pago_Pago',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Mountain': 'America/Denver',
  'US/Pacific': 'America/Los_Angeles',
  'US/Alaska': 'America/Anchorage',
  'US/Hawaii': 'Pacific/Honolulu',
  'US/Arizona': 'America/Phoenix',
  'US/Michigan': 'America/Detroit',
  'Canada/Eastern': 'America/Toronto',
  'Canada/Central': 'America/Winnipeg',
  'Canada/Mountain': 'America/Edmonton',
  'Canada/Pacific': 'America/Vancouver',
  'Canada/Atlantic': 'America/Halifax',
  'Canada/Newfoundland': 'America/St_Johns',
  'Australia/ACT': 'Australia/Sydney',
  'Australia/NSW': 'Australia/Sydney',
  'Australia/Canberra': 'Australia/Sydney',
  'Australia/Victoria': 'Australia/Melbourne',
  'Australia/Queensland': 'Australia/Brisbane',
  'Australia/West': 'Australia/Perth',
  'Australia/South': 'Australia/Adelaide',
  'Australia/North': 'Australia/Darwin',
  'Australia/Tasmania': 'Australia/Hobart',
  'NZ': 'Pacific/Auckland',
  'GB': 'Europe/London',
  'Eire': 'Europe/Dublin',
  'Japan': 'Asia/Tokyo',
  'PRC': 'Asia/Shanghai',
  'ROK': 'Asia/Seoul',
  'ROC': 'Asia/Taipei',
  'Singapore': 'Asia/Singapore',
  'Hongkong': 'Asia/Hong_Kong',
  'Iran': 'Asia/Tehran',
  'Israel': 'Asia/Jerusalem',
  'Egypt': 'Africa/Cairo',
  'Turkey': 'Europe/Istanbul',
  'Asia/Istanbul': 'Europe/Istanbul',
  'Brazil/East': 'America/Sao_Paulo',
  'Mexico/General': 'America/Mexico_City',
  'Cuba': 'America/Havana',
  'Jamaica': 'America/Jamaica',
  'Iceland': 'Atlantic/Reykjavik',
  'Portugal': 'Europe/Lisbon',
  'Poland': 'Europe/Warsaw',
  'W-SU': 'Europe/Moscow',
  'Africa/Asmera': 'Africa/Asmara',
  'America/Louisville': 'America/Kentucky/Louisville',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Enderbury': 'Pacific/Kanton',
};
export const canonicalTz = (tz) => TZ_ALIASES[tz] || tz;

// Zones with no city in the list: a representative spot, so a device there
// still gets its own sun. [lat, lon, name].
const EXTRA_ZONES = {
  'America/Kentucky/Louisville': [38.2527, -85.7585, 'Louisville'],
  'America/Indiana/Knox': [41.2959, -86.6250, 'Knox'],
  'America/Menominee': [45.1078, -87.6143, 'Menominee'],
  'America/North_Dakota/Center': [47.1164, -101.2996, 'Center'],
  'America/Sitka': [57.0531, -135.3300, 'Sitka'],
  'America/Nome': [64.5011, -165.4064, 'Nome'],
  'America/Adak': [51.8800, -176.6581, 'Adak'],
  'America/Moncton': [46.0878, -64.7782, 'Moncton'],
  'America/Glace_Bay': [46.1969, -59.9570, 'Glace Bay'],
  'America/Goose_Bay': [53.3017, -60.3261, 'Goose Bay'],
  'America/Dawson_Creek': [55.7596, -120.2353, 'Dawson Creek'],
  'America/Rankin_Inlet': [62.8090, -92.0853, 'Rankin Inlet'],
  'America/Chihuahua': [28.6320, -106.0691, 'Chihuahua'],
  'America/Mazatlan': [23.2494, -106.4111, 'Mazatlán'],
  'America/Hermosillo': [29.0729, -110.9559, 'Hermosillo'],
  'America/Merida': [20.9674, -89.5926, 'Mérida'],
  'America/Belize': [17.2510, -88.7590, 'Belmopan'],
  'America/Barbados': [13.0969, -59.6145, 'Bridgetown'],
  'America/Martinique': [14.6161, -61.0588, 'Fort-de-France'],
  'America/Guadeloupe': [16.2650, -61.5510, 'Basse-Terre'],
  'America/Curacao': [12.1696, -68.9900, 'Willemstad'],
  'America/Aruba': [12.5211, -69.9683, 'Oranjestad'],
  'America/Cayenne': [4.9224, -52.3135, 'Cayenne'],
  'America/Punta_Arenas': [-53.1638, -70.9171, 'Punta Arenas'],
  'America/Argentina/Mendoza': [-32.8895, -68.8458, 'Mendoza'],
  'America/Argentina/Ushuaia': [-54.8019, -68.3030, 'Ushuaia'],
  'America/Noronha': [-3.8547, -32.4247, 'Fernando de Noronha'],
  'America/Cuiaba': [-15.6014, -56.0979, 'Cuiabá'],
  'America/Porto_Velho': [-8.7612, -63.9004, 'Porto Velho'],
  'America/Rio_Branco': [-9.9754, -67.8249, 'Rio Branco'],
  'America/Thule': [76.5312, -68.7031, 'Pituffik'],
  'Pacific/Easter': [-27.1127, -109.3497, 'Hanga Roa'],
  'Pacific/Galapagos': [-0.7432, -90.3157, 'Puerto Ayora'],
  'Pacific/Pago_Pago': [-14.2756, -170.7020, 'Pago Pago'],
  'Pacific/Chatham': [-43.9535, -176.5597, 'Waitangi'],
  'Pacific/Norfolk': [-29.0408, 167.9547, 'Kingston (Norfolk)'],
  'Pacific/Efate': [-17.7333, 168.3273, 'Port Vila'],
  'Pacific/Guadalcanal': [-9.4456, 159.9729, 'Honiara'],
  'Pacific/Tarawa': [1.4518, 172.9717, 'Tarawa'],
  'Pacific/Kiritimati': [1.8721, -157.4278, 'Kiritimati'],
  'Pacific/Majuro': [7.0897, 171.3803, 'Majuro'],
  'Pacific/Palau': [7.3419, 134.4792, 'Koror'],
  'Pacific/Rarotonga': [-21.2292, -159.7763, 'Avarua'],
  'Pacific/Marquesas': [-8.9100, -140.0997, 'Taiohae'],
  'Australia/Lord_Howe': [-31.5553, 159.0821, 'Lord Howe Island'],
  'Australia/Eucla': [-31.6774, 128.8892, 'Eucla'],
  'Australia/Broken_Hill': [-31.9539, 141.4539, 'Broken Hill'],
  'Atlantic/Faroe': [62.0079, -6.7900, 'Tórshavn'],
  'Atlantic/Madeira': [32.6669, -16.9241, 'Funchal'],
  'Atlantic/South_Georgia': [-54.2811, -36.5092, 'Grytviken'],
  'Atlantic/Stanley': [-51.6977, -57.8517, 'Stanley'],
  'Europe/Andorra': [42.5063, 1.5218, 'Andorra la Vella'],
  'Europe/Monaco': [43.7384, 7.4246, 'Monaco'],
  'Europe/Gibraltar': [36.1408, -5.3536, 'Gibraltar'],
  'Europe/Vaduz': [47.1410, 9.5209, 'Vaduz'],
  'Europe/San_Marino': [43.9424, 12.4578, 'San Marino'],
  'Europe/Vatican': [41.9029, 12.4534, 'Vatican City'],
  'Europe/Podgorica': [42.4304, 19.2594, 'Podgorica'],
  'Europe/Skopje': [41.9981, 21.4254, 'Skopje'],
  'Europe/Tirane': [41.3275, 19.8187, 'Tirana'],
  'Europe/Volgograd': [48.7080, 44.5133, 'Volgograd'],
  'Europe/Simferopol': [44.9521, 34.1024, 'Simferopol'],
  'Europe/Isle_of_Man': [54.1523, -4.4861, 'Douglas'],
  'Europe/Jersey': [49.1858, -2.1100, 'St Helier'],
  'Europe/Guernsey': [49.4542, -2.5361, 'St Peter Port'],
  'Asia/Aden': [12.7855, 45.0187, 'Aden'],
  'Asia/Hebron': [31.5326, 35.0998, 'Hebron'],
  'Asia/Aqtobe': [50.2839, 57.1660, 'Aktobe'],
  'Asia/Qyzylorda': [44.8488, 65.4823, 'Kyzylorda'],
  'Asia/Samarkand': [39.6270, 66.9750, 'Samarkand'],
  'Asia/Barnaul': [53.3548, 83.7698, 'Barnaul'],
  'Asia/Tomsk': [56.4846, 84.9476, 'Tomsk'],
  'Asia/Chita': [52.0515, 113.4712, 'Chita'],
  'Asia/Sakhalin': [46.9591, 142.7380, 'Yuzhno-Sakhalinsk'],
  'Asia/Anadyr': [64.7337, 177.5089, 'Anadyr'],
  'Asia/Kuching': [1.5533, 110.3592, 'Kuching'],
  'Asia/Pontianak': [-0.0263, 109.3425, 'Pontianak'],
  'Asia/Hovd': [48.0056, 91.6419, 'Khovd'],
  'Asia/Kashgar': [39.4704, 75.9898, 'Kashgar'],
  'Indian/Reunion': [-20.8821, 55.4507, 'Saint-Denis'],
  'Indian/Mahe': [-4.6191, 55.4513, 'Victoria (Seychelles)'],
  'Indian/Comoro': [-11.7172, 43.2473, 'Moroni'],
  'Indian/Mayotte': [-12.7806, 45.2279, 'Mamoudzou'],
  'Indian/Chagos': [-7.3195, 72.4229, 'Diego Garcia'],
  'Africa/Juba': [4.8594, 31.5713, 'Juba'],
  'Africa/Asmara': [15.3229, 38.9251, 'Asmara'],
  'Africa/Djibouti': [11.5880, 43.1450, 'Djibouti'],
  'Africa/Blantyre': [-15.7861, 35.0058, 'Blantyre'],
  'Africa/Maseru': [-29.3151, 27.4869, 'Maseru'],
  'Africa/Mbabane': [-26.3054, 31.1367, 'Mbabane'],
  'Africa/Bujumbura': [-3.3614, 29.3599, 'Bujumbura'],
  'Africa/Brazzaville': [-4.2634, 15.2429, 'Brazzaville'],
  'Africa/Libreville': [0.4162, 9.4673, 'Libreville'],
  'Africa/Malabo': [3.7504, 8.7371, 'Malabo'],
  'Africa/Bangui': [4.3947, 18.5582, 'Bangui'],
  'Africa/Ndjamena': [12.1348, 15.0557, 'N\'Djamena'],
  'Africa/Niamey': [13.5116, 2.1254, 'Niamey'],
  'Africa/Ouagadougou': [12.3714, -1.5197, 'Ouagadougou'],
  'Africa/Porto-Novo': [6.4969, 2.6289, 'Porto-Novo'],
  'Africa/Lome': [6.1256, 1.2254, 'Lomé'],
  'Africa/Conakry': [9.6412, -13.5784, 'Conakry'],
  'Africa/Freetown': [8.4657, -13.2317, 'Freetown'],
  'Africa/Monrovia': [6.3156, -10.8074, 'Monrovia'],
  'Africa/Bissau': [11.8817, -15.6170, 'Bissau'],
  'Africa/Banjul': [13.4549, -16.5790, 'Banjul'],
  'Africa/Nouakchott': [18.0735, -15.9582, 'Nouakchott'],
  'Africa/El_Aaiun': [27.1418, -13.1880, 'Laayoune'],
  'Africa/Sao_Tome': [0.3302, 6.7333, 'São Tomé'],
  'Africa/Ceuta': [35.8894, -5.3213, 'Ceuta'],
  'Antarctica/McMurdo': [-77.8419, 166.6863, 'McMurdo'],
  'America/Anguilla': [18.2206, -63.0686, 'The Valley'],
  'America/Antigua': [17.1274, -61.8468, 'St. John\'s (Antigua)'],
  'America/Cayman': [19.2866, -81.3744, 'George Town'],
  'America/Dominica': [15.3010, -61.3870, 'Roseau'],
  'America/Grenada': [12.0561, -61.7488, 'St. George\'s'],
  'America/St_Kitts': [17.3026, -62.7177, 'Basseterre'],
  'America/St_Lucia': [14.0101, -60.9875, 'Castries'],
  'America/St_Vincent': [13.1600, -61.2248, 'Kingstown'],
  'America/St_Thomas': [18.3419, -64.9307, 'Charlotte Amalie'],
  'America/Tortola': [18.4286, -64.6185, 'Road Town'],
  'America/Montserrat': [16.7425, -62.1874, 'Brades'],
  'America/Grand_Turk': [21.4675, -71.1389, 'Cockburn Town'],
  'America/Kralendijk': [12.1443, -68.2655, 'Kralendijk'],
  'America/Lower_Princes': [18.0510, -63.0470, 'Philipsburg'],
  'America/Marigot': [18.0708, -63.0501, 'Marigot'],
  'America/St_Barthelemy': [17.8962, -62.8498, 'Gustavia'],
  'America/Campo_Grande': [-20.4697, -54.6201, 'Campo Grande'],
  'America/Araguaina': [-7.1920, -48.2075, 'Araguaína'],
  'America/Maceio': [-9.6658, -35.7353, 'Maceió'],
  'America/Boa_Vista': [2.8235, -60.6758, 'Boa Vista'],
  'America/Santarem': [-2.4385, -54.6996, 'Santarém'],
  'America/Ciudad_Juarez': [31.6904, -106.4245, 'Ciudad Juárez'],
  'America/Matamoros': [25.8690, -97.5027, 'Matamoros'],
  'America/Bahia_Banderas': [20.8042, -105.2469, 'Bahía de Banderas'],
  'America/Swift_Current': [50.2851, -107.7972, 'Swift Current'],
  'America/Inuvik': [68.3607, -133.7230, 'Inuvik'],
  'Arctic/Longyearbyen': [78.2232, 15.6267, 'Longyearbyen'],
  'Atlantic/St_Helena': [-15.9244, -5.7181, 'Jamestown'],
  'Europe/Astrakhan': [46.3479, 48.0336, 'Astrakhan'],
  'Europe/Saratov': [51.5331, 46.0342, 'Saratov'],
  'Europe/Ulyanovsk': [54.3142, 48.4031, 'Ulyanovsk'],
  'Europe/Kirov': [58.6035, 49.6680, 'Kirov'],
  'Europe/Busingen': [47.6965, 8.6904, 'Büsingen'],
  'Europe/Mariehamn': [60.0973, 19.9348, 'Mariehamn'],
  'Asia/Famagusta': [35.1149, 33.9192, 'Famagusta'],
  'Asia/Aqtau': [43.6355, 51.1690, 'Aktau'],
  'Asia/Atyrau': [47.0945, 51.9238, 'Atyrau'],
  'Asia/Oral': [51.2333, 51.3667, 'Oral'],
  'Asia/Qostanay': [53.2144, 63.6246, 'Kostanay'],
  'Asia/Novokuznetsk': [53.7557, 87.1099, 'Novokuznetsk'],
  'Pacific/Saipan': [15.1778, 145.7509, 'Saipan'],
  'Pacific/Chuuk': [7.4256, 151.7847, 'Weno'],
  'Pacific/Pohnpei': [6.9248, 158.1611, 'Palikir'],
  'Pacific/Kosrae': [5.3096, 162.9815, 'Tofol'],
  'Pacific/Kwajalein': [8.7167, 167.7333, 'Kwajalein'],
  'Pacific/Nauru': [-0.5477, 166.9209, 'Yaren'],
  'Pacific/Funafuti': [-8.5211, 179.1983, 'Funafuti'],
  'Pacific/Kanton': [-2.8059, -171.6728, 'Kanton'],
  'Pacific/Wallis': [-13.2825, -176.1736, 'Mata-Utu'],
  'Pacific/Niue': [-19.0544, -169.8672, 'Alofi'],
  'Pacific/Fakaofo': [-9.3803, -171.2188, 'Fakaofo'],
  'Pacific/Pitcairn': [-25.0662, -130.1006, 'Adamstown'],
  'Pacific/Gambier': [-23.1200, -134.9700, 'Rikitea'],
  'Pacific/Bougainville': [-6.2300, 155.5600, 'Arawa'],
  'Pacific/Midway': [28.2072, -177.3735, 'Midway'],
  'Pacific/Wake': [19.2823, 166.6470, 'Wake Island'],
  'Indian/Christmas': [-10.4475, 105.6904, 'Flying Fish Cove'],
  'Indian/Cocos': [-12.1880, 96.8295, 'West Island'],
};

// Every zone → where its sky is drawn from. A zone in the list uses the city
// named after it (America/Chicago → Chicago) or else its first city.
export const TZ_FALLBACK = (() => {
  const out = {};
  const zoneCity = (tz) => tz.split('/').pop().replace(/_/g, ' ').toLowerCase();
  for (const c of CITIES) {
    const named = fold(c.name) === fold(zoneCity(c.tz));
    if (!out[c.tz] || (named && !out[c.tz].named)) out[c.tz] = { lat: c.lat, lon: c.lon, name: c.name, named };
  }
  for (const v of Object.values(out)) delete v.named;
  // After the list's own zones, so a sibling search (siblingZone) meets a
  // listed city first.
  for (const [tz, [lat, lon, name]] of Object.entries(EXTRA_ZONES)) out[tz] = out[tz] || { lat, lon, name };
  return out;
})();

// ── Search ─────────────────────────────────────────────────────────────

// Lower case, accents off ("Zürich" → "zurich", "São" → "sao"), so people
// can type without them; ʻ and ' dropped ("Nukuʻalofa" → "nukualofa").
function fold(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[ʻ'’.]/g, '').toLowerCase().trim();
}
const SEARCH = CITIES.map((c, i) => ({
  c, i, name: fold(c.name), country: fold(c.country), words: fold(c.name).split(/[\s\-(),]+/).filter(Boolean),
}));

// Best first: the name itself, the name's start, a word in the name's start
// ("york" → New York), the country's start ("nepal"), then anywhere in the
// name, then anywhere in "name, country" ("paris fr"). Ties keep list
// order, which puts the bigger city first ("san" → San Francisco before
// San Salvador). Empty query → no results, not all of them.
export function searchCities(query, limit = 8) {
  const q = fold(query).replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!q) return [];
  const ranked = [];
  for (const s of SEARCH) {
    let rank;
    if (s.name === q) rank = 0;
    else if (s.name.startsWith(q)) rank = 1;
    else if (s.words.some((w) => w.startsWith(q))) rank = 2;
    else if (s.country.startsWith(q)) rank = 3;
    else if (s.name.includes(q)) rank = 4;
    else if (`${s.name} ${s.country}`.replace(/,/g, '').includes(q)) rank = 5;
    else continue;
    ranked.push({ rank, i: s.i, c: s.c });
  }
  ranked.sort((a, b) => a.rank - b.rank || a.i - b.i);
  return ranked.slice(0, limit).map((r) => r.c);
}

// ── Which place the sky uses ───────────────────────────────────────────

// With no city and an unknown zone: the meridian the device's UTC offset
// points at, at a temperate northern latitude (most people live there).
// Without even an offset: Greenwich.
const DEFAULT_LAT = 51.48;

// Etc/GMT+5 means UTC−5 (the sign is POSIX's, backwards). → minutes east.
function etcOffset(tz) {
  const m = /^Etc\/GMT([+-])(\d{1,2})$/.exec(tz || '');
  return m ? (m[1] === '+' ? -1 : 1) * Number(m[2]) * 60 : null;
}

// A zone missing from the tables but in a state or province that isn't
// (America/Indiana/Vevay → Indianapolis, America/Argentina/Salta → Buenos
// Aires): its neighbour's sky beats the offset-only default.
function siblingZone(tz) {
  const parts = tz.split('/');
  if (parts.length < 3) return null;
  const prefix = parts.slice(0, -1).join('/') + '/';
  const key = Object.keys(TZ_FALLBACK).find((k) => k.startsWith(prefix));
  return key ? TZ_FALLBACK[key] : null;
}

// The saved city is used only while it's in the device's own time zone
// (maintainer, 2026-12-16: "from city in settings but use the local time
// zone if they are mismatched"). Travelling, or a backup restored on a
// device elsewhere, the sky follows where the device is, not a stale city.
// The match is by zone name (aliases folded), not offset: Toronto on a
// device set to America/New_York counts as elsewhere and gets New York's
// sky, a few hundred km off, which the garden can't show.
// deviceOffsetMinutes (east of UTC) is only for a zone not in the tables.
export function resolvePlace(savedCityId, deviceTz, deviceOffsetMinutes) {
  const tz = deviceTz ? canonicalTz(deviceTz) : null;
  const city = savedCityId ? cityById(savedCityId) : null;
  // No zone to compare with (no Intl on the platform): trust the city.
  if (city && (!tz || canonicalTz(city.tz) === tz)) {
    return { lat: city.lat, lon: city.lon, source: 'city', name: city.name, tz, cityId: city.id };
  }
  const zone = tz && (TZ_FALLBACK[tz] || siblingZone(tz));
  if (zone) return { lat: zone.lat, lon: zone.lon, source: 'timezone', name: zone.name, tz };
  const off = etcOffset(tz) ?? (Number.isFinite(deviceOffsetMinutes) ? deviceOffsetMinutes : 0);
  return { lat: DEFAULT_LAT, lon: off / 4, source: 'default', name: null, tz };
}
