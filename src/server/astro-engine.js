import SwissEph from 'swisseph-wasm';

const RASHIS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'
];
const NAKSHATRAS = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu',
  'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta',
  'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha',
  'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada',
  'Uttara Bhadrapada', 'Revati'
];
const LORDS = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
const YEARS = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const NAK_SPAN = 360 / 27;
const YEAR_MS = 365.2425 * 86400000;
const BODY_NAMES = [
  ['Sun', 'SE_SUN'], ['Moon', 'SE_MOON'], ['Mercury', 'SE_MERCURY'],
  ['Venus', 'SE_VENUS'], ['Mars', 'SE_MARS'], ['Jupiter', 'SE_JUPITER'],
  ['Saturn', 'SE_SATURN'], ['Uranus', 'SE_URANUS'], ['Neptune', 'SE_NEPTUNE'],
  ['Pluto', 'SE_PLUTO']
];

let swissEph;
let initialization;

function norm(value) {
  return ((value % 360) + 360) % 360;
}

function requireNumber(value, name, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new Error(`${name} must be a number from ${min} to ${max}.`);
  }
  return number;
}

function parseBirthDate(date, time, offset) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Enter a valid birth date.');
  }
  if (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) {
    throw new Error('Enter a valid local birth time.');
  }

  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const localDate = new Date(0);
  localDate.setUTCFullYear(year, month - 1, day);
  localDate.setUTCHours(hour, minute, 0, 0);

  if (
    month < 1 || month > 12 || day < 1 ||
    localDate.getUTCFullYear() !== year ||
    localDate.getUTCMonth() !== month - 1 ||
    localDate.getUTCDate() !== day ||
    hour > 23 || minute > 59
  ) {
    throw new Error('Enter a real calendar date and time.');
  }

  return new Date(localDate.getTime() - offset * 3600000);
}

async function getSwissEph() {
  if (!initialization) {
    initialization = (async () => {
      const instance = new SwissEph();
      await instance.initSwissEph();
      if (typeof instance.set_sid_mode !== 'function') {
        throw new Error('Swiss Ephemeris does not expose sidereal mode configuration.');
      }
      instance.set_sid_mode(instance.SE_SIDM_LAHIRI, 0, 0);
      swissEph = instance;
    })();
  }
  await initialization;
  return swissEph;
}

function readHouseArray(result) {
  if (!result) return null;
  for (const candidate of [result.house, result.cusps, result.cusp]) {
    if (Array.isArray(candidate) || ArrayBuffer.isView(candidate)) {
      const values = Array.from(candidate);
      if (values.length >= 12) return values;
    }
  }
  return null;
}

function readAscendant(result, houses, ayanamsha) {
  const candidates = [
    result?.ascmc?.[0], result?.ascmc?.[1], result?.asc, result?.ascendant
  ];
  let tropicalAscendant = candidates.map(Number).find(Number.isFinite);
  if (!Number.isFinite(tropicalAscendant) && houses) {
    tropicalAscendant = Number(houses[houses.length >= 13 ? 1 : 0]);
  }
  if (!Number.isFinite(tropicalAscendant)) return NaN;
  return norm(Number.isFinite(ayanamsha) ? tropicalAscendant - ayanamsha : tropicalAscendant);
}

function nakshatraInfo(longitude) {
  const value = norm(longitude);
  const index = Math.min(26, Math.floor(value / NAK_SPAN));
  const within = value - index * NAK_SPAN;
  return { index, name: NAKSHATRAS[index], within, lordIndex: index % 9 };
}

function subLord(longitude) {
  const info = nakshatraInfo(longitude);
  let cursor = 0;
  for (let i = 0; i < 9; i++) {
    const lordIndex = (info.lordIndex + i) % 9;
    cursor += NAK_SPAN * YEARS[lordIndex] / 120;
    if (info.within < cursor + 1e-10) return LORDS[lordIndex];
  }
  return LORDS[info.lordIndex];
}

function makeDashaPeriods(start, end, startLordIndex) {
  const total = end.getTime() - start.getTime();
  const periods = [];
  let cursor = new Date(start);
  for (let i = 0; i < 9; i++) {
    const lordIndex = (startLordIndex + i) % 9;
    const periodEnd = i === 8
      ? new Date(end)
      : new Date(cursor.getTime() + total * YEARS[lordIndex] / 120);
    periods.push({
      lord: LORDS[lordIndex],
      start: cursor.toISOString(),
      end: periodEnd.toISOString()
    });
    cursor = periodEnd;
  }
  return periods;
}

function calculateDashas(moonLongitude, birthDate) {
  const info = nakshatraInfo(moonLongitude);
  const startLord = info.lordIndex;
  const elapsedYears = YEARS[startLord] * info.within / NAK_SPAN;
  let start = new Date(birthDate.getTime() - elapsedYears * YEAR_MS);
  const dashas = [];
  for (let i = 0; i < 9; i++) {
    const lordIndex = (startLord + i) % 9;
    const end = new Date(start.getTime() + YEARS[lordIndex] * YEAR_MS);
    dashas.push({
      lord: LORDS[lordIndex],
      start: start.toISOString(),
      end: end.toISOString(),
      antardashas: makeDashaPeriods(start, end, lordIndex)
    });
    start = end;
  }
  return dashas;
}

function calculateDivisionalSign(longitude, varga) {
  const sign = Math.floor(norm(longitude) / 30);
  const degree = norm(longitude) - sign * 30;
  const part = Math.min(varga - 1, Math.floor(degree * varga / 30 + 1e-9));
  const oddSign = sign % 2 === 0;
  const movable = sign % 3 === 0;
  const fixed = sign % 3 === 1;

  switch (varga) {
    case 1: return sign;
    case 2: return oddSign ? (part === 0 ? 4 : 3) : (part === 0 ? 3 : 4);
    case 3: return (sign + part * 4) % 12;
    case 4: return (sign + part * 3) % 12;
    case 7: return (sign + (oddSign ? 0 : 6) + part) % 12;
    case 9: return (sign * 9 + part) % 12;
    case 10: return (sign + (oddSign ? 0 : 8) + Math.floor(degree / 3 + 1e-9)) % 12;
    case 12: return (sign + part) % 12;
    case 16: return ((movable ? 0 : fixed ? 4 : 8) + part) % 12;
    case 20: return ((movable ? 0 : fixed ? 8 : 4) + part) % 12;
    case 24: return ((oddSign ? 4 : 3) + part) % 12;
    case 27: return ((movable ? 0 : fixed ? 3 : 6) + part) % 12;
    case 30:
      if (oddSign) {
        if (degree < 5) return 0;
        if (degree < 10) return 10;
        if (degree < 18) return 8;
        if (degree < 25) return 2;
        return 6;
      }
      if (degree < 5) return 1;
      if (degree < 12) return 5;
      if (degree < 20) return 11;
      if (degree < 25) return 9;
      return 7;
    case 40: return ((oddSign ? 0 : 6) + part) % 12;
    case 45: return ((movable ? 0 : fixed ? 4 : 8) + part) % 12;
    case 60: return (sign + (oddSign ? 0 : 6) + part) % 12;
    default: return sign;
  }
}

export async function calculateChart(input) {
  const offset = requireNumber(input.utcOffset, 'UTC offset', -12, 14);
  const latitude = requireNumber(input.latitude, 'Latitude', -90, 90);
  const longitude = requireNumber(input.longitude, 'Longitude', -180, 180);
  const nodeType = input.nodeType === undefined ? 'true' : input.nodeType;
  if (nodeType !== 'true' && nodeType !== 'mean') {
    throw new Error('Lunar node must be "true" or "mean".');
  }

  const birthDate = parseBirthDate(input.date, input.time, offset);
  const swe = await getSwissEph();
  const utcHours = birthDate.getUTCHours() + birthDate.getUTCMinutes() / 60;
  const jd = swe.julday(
    birthDate.getUTCFullYear(),
    birthDate.getUTCMonth() + 1,
    birthDate.getUTCDate(),
    utcHours
  );
  const flags = swe.SEFLG_SWIEPH | swe.SEFLG_SIDEREAL | swe.SEFLG_SPEED;
  const bodies = BODY_NAMES.map(([name, id]) => [name, swe[id]]);
  bodies.push(['Rahu', nodeType === 'true' ? (swe.SE_TRUE_NODE ?? swe.SE_MEAN_NODE) : swe.SE_MEAN_NODE]);

  const positions = bodies.map(([name, id]) => {
    const result = swe.calc_ut(jd, id, flags);
    const longitudeValue = norm(Number(result[0]));
    const info = nakshatraInfo(longitudeValue);
    const sign = Math.floor(longitudeValue / 30);
    return {
      name,
      longitude: longitudeValue,
      latitude: Number(result[1]),
      speed: Number(result[3]),
      sign,
      signName: RASHIS[sign],
      nakshatra: info.name,
      pada: Math.min(4, Math.floor(info.within / (NAK_SPAN / 4)) + 1),
      subLord: subLord(longitudeValue)
    };
  });
  const rahu = positions.find(planet => planet.name === 'Rahu');
  positions.push({
    name: 'Ketu',
    longitude: norm(rahu.longitude + 180),
    latitude: 0,
    speed: -rahu.speed
  });

  const ayanamsha = typeof swe.get_ayanamsa_ut === 'function'
    ? Number(swe.get_ayanamsa_ut(jd))
    : Number(swe.get_ayanamsa(jd));
  const houseResult = swe.houses(jd, latitude, longitude, 'P');
  const rawHouses = readHouseArray(houseResult);
  let ascendantLongitude = readAscendant(houseResult, rawHouses, ayanamsha);
  let houses = [];

  if (rawHouses) {
    const oneBased = rawHouses.length >= 13;
    for (let i = 1; i <= 12; i++) {
      const raw = Number(rawHouses[oneBased ? i : i - 1]);
      if (!Number.isFinite(raw)) continue;
      const cusp = norm(Number.isFinite(ayanamsha) ? raw - ayanamsha : raw);
      houses.push({ house: i, longitude: cusp, sign: Math.floor(cusp / 30) });
    }
  }

  if (!Number.isFinite(ascendantLongitude) && houses.length) {
    ascendantLongitude = houses[0].longitude;
  }
  if (!Number.isFinite(ascendantLongitude)) {
    throw new Error('Could not calculate the Ascendant for this date and location.');
  }
  if (!houses.length) {
    houses = Array.from({ length: 12 }, (_, index) => {
      const cusp = norm(ascendantLongitude + index * 30);
      return { house: index + 1, longitude: cusp, sign: Math.floor(cusp / 30) };
    });
  }

  const ascendantSign = Math.floor(norm(ascendantLongitude) / 30);
  positions.forEach(planet => {
    planet.wholeSignHouse = ((Math.floor(planet.longitude / 30) - ascendantSign + 12) % 12) + 1;
  });

  const vargas = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]
    .map(varga => ({
      division: `D${varga}`,
      ascendantSign: calculateDivisionalSign(ascendantLongitude, varga),
      planets: positions.map(planet => ({
        name: planet.name,
        sign: calculateDivisionalSign(planet.longitude, varga)
      }))
    }));

  return {
    birthDateUtc: birthDate.toISOString(),
    julianDay: jd,
    ayanamsha,
    ascendantLongitude,
    ascendantSign,
    ascendantSignName: RASHIS[ascendantSign],
    positions,
    houses,
    dashas: calculateDashas(positions.find(planet => planet.name === 'Moon').longitude, birthDate),
    vargas
  };
}
