// A forecast is drawn once, before qualifying. Only the advancing cursors and
// the current sky/road readings belong to the mutable simulation.
export const TIMES_OF_DAY = ['sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'night'];
export const WEATHER = ['sunny', 'partly', 'cloudy', 'rainy'];
export const LABEL = {
  sunrise: 'Sunrise', morning: 'Morning', midday: 'Midday', afternoon: 'Afternoon', sunset: 'Sunset', night: 'Night',
  sunny: 'Sunny', partly: 'Partly cloudy', cloudy: 'Cloudy', rainy: 'Rainy', random: 'Random',
};
export const GAP = 3;
const CLOUD = { sunny: 0, partly: .42, cloudy: .84, rainy: 1 };
const smooth = x => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;
const validWeather = w => WEATHER.includes(w) || w === 'random';
export const period = phase => TIMES_OF_DAY[Math.round(phase) % TIMES_OF_DAY.length];

// Also used at the storage and room boundaries. A time step has no editable
// destination, so even a stale setup can only move to the next period.
export function conditionsFor(def, settings = {}) {
  const time = settings.time || settings.trackTimes?.[def.id] || def.time;
  const w = settings.weather;
  const weather = validWeather(w) ? w : w === 'wet' || w === 'drying' ? 'rainy'
    : time === 'overcast' || (!w && def.weather === 'cloudy') ? 'cloudy' : 'sunny';
  const laps = Math.min(50, Math.floor(settings.laps ?? 5));
  function steps(rows, sky) {
    const out = [];
    let last = 1;
    if (Array.isArray(rows)) for (const row of rows.slice(0, 16)) {
      const lap = row?.lap;
      if (!Number.isInteger(lap) || lap < last + GAP || lap > laps) continue;
      if (sky && (!validWeather(row.weather) || (row.weather !== 'random' && row.weather === (out.at(-1)?.weather ?? weather)))) continue;
      out.push(sky ? { lap, weather: row.weather } : { lap });
      last = lap;
    }
    return out;
  }
  return {
    time: TIMES_OF_DAY.includes(time) || time === 'random' ? time : 'midday',
    weather, byLap: settings.byLap === true,
    timeSteps: steps(settings.timeSteps, false),
    weatherSteps: steps(settings.weatherSteps, true),
  };
}

export function forecastFor(T, opts = {}) {
  // One seed per event. Restarts, qualifying and every client in a room
  // get the same draw, independent of the order in which cars are built.
  let seed = opts.seed ?? Math.floor(Math.random() * 4294967296);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const draw = list => list[Math.floor(random() * list.length)];
  const setup = conditionsFor(T.def, opts);
  const phase = TIMES_OF_DAY.indexOf(setup.time === 'random' ? draw(TIMES_OF_DAY) : setup.time);
  // Random choices must leave room for a fixed target on either side.
  const chooseWeather = (value, before, after) => value === 'random'
    ? draw(WEATHER.filter(w => w !== before && w !== after)) : value;
  const trial = opts.mode === 'trial';
  const rows = trial || opts.moment ? [] : setup.weatherSteps;
  const start = chooseWeather(setup.weather, null, rows[0]?.weather);
  const span = T.length < 5000 ? 3 : 2;
  const duration = () => Math.min(120, Math.max(60, T.length * span / 150 + (random() - .5) * 22));
  const timing = (lap, prev) => {
    // Independent early/late arrivals, bounded by the previous actual start.
    const min = Math.max((prev?.at ?? 0) + GAP, lap - 1.3);
    return { at: mix(min, lap - .7, random()), seconds: duration() };
  };
  const timeSteps = [], weatherSteps = [];
  if (!trial && !opts.moment) {
    for (const row of setup.timeSteps) timeSteps.push(timing(row.lap, timeSteps.at(-1)));
  }
  let last = start;
  function change(weather, when) {
    if (weather === last) return;
    weatherSteps.push({ ...when, weather, waterSeconds: 120 + random() * 60 });
    last = weather;
  }
  // Older links and the two rolling-start challenges specify a single front.
  const legacy = opts.weather === 'raining' || opts.weather === 'drying';
  if (legacy && (opts.moment || trial || (opts.laps ?? 5) > GAP)) {
    const wetting = opts.weather === 'raining';
    const lap = trial ? GAP : Math.max(GAP, (opts.changeAt ?? .26 + random() * .3) * (opts.laps ?? 5));
    change(wetting ? 'rainy' : 'cloudy', { at: opts.moment ? 0 : lap, seconds: duration() });
    // These scripted last-lap challenges start in an existing shower.
    if (opts.moment) {
      weatherSteps[0].seconds = 8;
      weatherSteps[0].waterSeconds = wetting ? 38 : 55;
    }
  } else {
    rows.forEach((row, i) => {
      const sky = chooseWeather(row.weather, last, rows[i + 1]?.weather);
      change(sky, timing(row.lap, weatherSteps.at(-1)));
    });
  }
  const wetStart = start === 'rainy';
  const mixed = weatherSteps.some(row => (row.weather === 'rainy') !== wetStart);
  return { phase, start, span, byLap: setup.byLap && !legacy, timeSteps, weatherSteps, mixed, canRain: wetStart || mixed,
    hasNight: phase === 5 || phase + timeSteps.length >= 5,
    plan: mixed ? (wetStart ? 'drying' : 'raining') : (wetStart ? 'wet' : 'dry') };
}

export function initialConditions(forecast) {
  const { phase, start } = forecast;
  const rain = Number(start === 'rainy');
  return {
    dayPhase: phase, clouds: CLOUD[start], sky: start, rain, wetness: rain,
    timeIndex: 0, weatherIndex: 0, timeElapsed: 0, skyElapsed: 0, roadElapsed: 0, conditionsLaps: 0,
    changing: false, wetting: !!rain, roadStart: rain, waterSeconds: 0,
  };
}

// Use race seconds or the full circuit-dependent lap span. Keeping the
// phase unwrapped makes the night -> sunrise seam continuous even in replays.
export function advanceConditions(race, dt, progress) {
  const f = race.forecast;
  // A spin or a change of leader mustn't pause the sky or wind the clock back.
  const laps = race.conditionsLaps = Math.max(race.conditionsLaps, progress);
  const clock = f.timeSteps[race.timeIndex];
  if (clock && laps >= clock.at) {
    race.timeElapsed += dt;
    const travel = (laps - clock.at) / f.span;
    const t = Math.min(1, f.byLap ? travel : Math.max(race.timeElapsed / clock.seconds, travel));
    race.dayPhase = f.phase + race.timeIndex + smooth(t);
    if (t === 1) { race.timeIndex++; race.timeElapsed = 0; }
  }
  const front = f.weatherSteps[race.weatherIndex];
  if (front && laps >= front.at) {
    const target = front.weather === 'rainy';
    if (!race.skyElapsed) {
      race.changing = true;
      race.cloudStart = race.clouds;
      race.rainStart = race.rain;
      if (target !== race.wetting) {
        race.wetting = target;
        race.waterSeconds = front.waterSeconds;
        race.roadStart = race.wetness;
        race.roadElapsed = 0;
        if (!race.opts.moment) race.events.push({ t: race.time, type: 'radio',
          text: target ? 'RAIN IS ON THE WAY' : 'THE RAIN IS EASING' });
      }
    }
    race.skyElapsed += dt;
    const travel = (laps - front.at) / f.span;
    const timed = Math.min(1, Math.max(race.skyElapsed / front.seconds, travel));
    const t = f.byLap ? Math.min(1, travel) : timed;
    // Even on long laps, rain ramps up or tails off before the road finishes
    // soaking or drying. Rain brings cloud with it, then the sky settles.
    const cloudProgress = target ? mix(smooth(t), smooth(timed), .6) : smooth(t);
    race.clouds = mix(race.cloudStart, CLOUD[front.weather], cloudProgress);
    race.rain = mix(race.rainStart, Number(target), smooth(timed));
    if (t >= .5) race.sky = front.weather;
    if (t === 1) { race.weatherIndex++; race.skyElapsed = 0; }
  }
  // Water lags the sky. Ease in from the first drops, retain the film after
  // the rain stops and continue drying across any subsequent dry sky changes.
  if (race.waterSeconds) {
    race.roadElapsed += dt;
    const t = Math.min(1, race.roadElapsed / race.waterSeconds);
    race.wetness = mix(race.roadStart, Number(race.wetting), smooth(t));
    if (t === 1) race.waterSeconds = 0;
  }
}
