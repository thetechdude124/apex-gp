// Game tuning in SI units. Gear speeds are metres/second at the rev limiter.
import { CAR } from './physics.js';

export const CLASSES = { formA: 'Grand Formula', formB: 'Formula Junior', proto1: 'Hypercar', proto2: 'LMP2', gtc: 'GT3' };
export const SETUPS = {
  low: { name: 'Low', detail: 'Straight-line speed', lift: 0.83, drag: 0.91 },
  balanced: { name: 'Medium', detail: 'Balanced', lift: 1, drag: 1 },
  high: { name: 'High', detail: 'Cornering grip', lift: 1.18, drag: 1.10 },
};

const gtc = {
  mass: 1290, Iz: 1660, h: 0.40, ClA: 2.05, CdA: 1.19, aeroBal: 0.43,
  mu: 1.53, rearGrip: 1.07, B: 16, steerP: 416e3, brakeForce: 30500,
  brakeGrip: 0.94, aeroGripX: 0.61,
  drsCd: 0, drsCl: 0, ersP: 0, ersCap: 0, rpmMax: 8500, rpmIdle: 2900,
  gears: [23, 35, 47, 59, 71, 84],
};

export const VEHICLES = {
  formA: { name: 'Cinderlark Redshift', classId: 'formA', params: {} },
  formB: { name: 'Kitewake Cadet', classId: 'formB', params: {
    mass: 795, Iz: 1020, a: 1.79, b: 1.34, h: 0.32, ClA: 3.15, CdA: 1.26, mu: 1.65,
    P: 420e3, steerP: 465e3, ersP: 0, ersCap: 0, drsCd: 0.35, drsCl: 0.57, brakeForce: 41500,
    driveGrip: 0.88, brakeGrip: 0.94, aeroGripX: 0.45,
    rpmMax: 8750, rpmIdle: 3000, gears: [25, 39, 52, 64, 77, 93.5],
  } },
  proto1: { name: 'Vesperweald Pike', classId: 'proto1', params: {
    mass: 892, Iz: 1225, a: 1.59, b: 1.36, h: 0.3, ClA: 4.12, CdA: 1.02, mu: 1.7,
    P: 435e3, steerP: 435e3, ersP: 205e3, ersCap: 5.5e6, drsCd: 0, drsCl: 0, brakeForce: 47000,
    // The original P1 used the full friction circle for traction and braking.
    driveGrip: 1, brakeGrip: 1, aeroGripX: 1,
    // Keep the normalized power curve and gear speeds of existing P1 races.
    rpmMax: 8770, rpmIdle: 3000 * 8770 / 9400, spinRpm: 1800 * 8770 / 9400, gears: [24, 36, 49, 61, 72, 83, 96],
  } },
  proto2: { name: 'Rillstone Dart', classId: 'proto2', params: {
    mass: 955, Iz: 1310, a: 1.61, b: 1.4, h: .33, ClA: 3.14, CdA: 1.07, mu: 1.6,
    P: 421e3, steerP: 407e3, ersP: 0, ersCap: 0, drsCd: 0, drsCl: 0, brakeForce: 39500,
    driveGrip: 0.90, brakeGrip: 0.94, aeroGripX: 0.62,
    rpmMax: 9000, rpmIdle: 2800, gears: [26, 39, 51, 63, 75, 88],
  } },
  falke: { name: 'Flintmere Quill', classId: 'gtc', params: {
    ...gtc, a: 1.46, b: 1.05, aeroBal: 0.40, rearGrip: 1.10,
    P: 362e3, driveGrip: 0.77,
  } },
  marlow: { name: 'Sablewick Swift', classId: 'gtc', params: {
    ...gtc, a: 1.52, b: 1.18, h: 0.37, Iz: 1490, CdA: 1.15, rpmMax: 7950,
    P: 365e3, driveGrip: 0.815,
  } },
  volante: { name: 'Emberfin Rondo', classId: 'gtc', params: {
    ...gtc, a: 1.48, b: 1.23, Iz: 1450, ClA: 2.19, aeroBal: 0.45,
    // The onboard shifts near 7,900 rpm. Scale the tachometer together
    // with idle, keeping the normalised torque curve and gear speeds.
    rpmMax: 8160, rpmIdle: gtc.rpmIdle * 8160 / 7400, spinRpm: 1800 * 8160 / 7400,
    P: 370e3, driveGrip: 0.84, brakeGrip: 0.95,
  } },
  ashford: { name: 'Alderrook Gale', classId: 'gtc', params: {
    ...gtc, a: 1.39, b: 1.32, mass: 1320, Iz: 1850, brakeBias: 0.62, rpmMax: 7200,
    P: 378e3, steerP: 425e3, driveGrip: 0.855, brakeGrip: 0.93,
  } },
  mercedes: { name: 'Ironthrush Toll', classId: 'gtc', params: {
    ...gtc, a: 1.36, b: 1.27, mass: 1285, Iz: 1730, h: .37, rpmMax: 7600, rpmIdle: 2400,
    P: 404e3, CdA: 1.26, brakeBias: .615, driveGrip: .83, gears: [28, 39, 50, 61, 72, 84],
  } },
};

// Public links use the class or make. Saved liveries, rooms and lap times keep their original keys.
const slugs = {
  formA: 'f1', formB: 'f2', proto1: 'cadillac', proto2: 'oreca', falke: 'porsche',
  marlow: 'mclaren', volante: 'ferrari', ashford: 'aston', mercedes: 'mercedes',
};
export const vehicleSlug = id => slugs[id] ?? id;
export const OLD_IDS = {
  ...Object.fromEntries(Object.entries(slugs).map(([id, slug]) => [slug, id])),
  hybrid: 'proto1', hypercar: 'proto1', lmp1: 'proto1', lmp2: 'proto2', amg: 'mercedes',
};
export function vehicleId(id, fallback = 'formA') {
  if (Object.hasOwn(OLD_IDS, id)) return OLD_IDS[id];
  return Object.hasOwn(VEHICLES, id) ? id : fallback;
}

// A class lock still allows different models within the host's class (e.g. two GT makes).
export function roomVehicle(requested, hostVehicle, fieldType) {
  const car = vehicleId(requested), host = vehicleId(hostVehicle);
  return fieldType === 'single' && VEHICLES[car].classId !== VEHICLES[host].classId ? host : car;
}

export function carParams(vehicle = 'formA', setup = 'balanced', human = false, steerLock) {
  const id = vehicleId(vehicle);
  const preset = Object.hasOwn(SETUPS, setup) ? setup : 'balanced';
  const p = { ...CAR, ...VEHICLES[id].params, downforce: preset, profileKey: id + '/' + preset };
  p.L = p.a + p.b;
  // The Fairmont hairpin needs more rack travel, even at walking speed.
  // Only change the mechanical stop. Steering at speed is still grip-limited.
  if (steerLock != null) p.steerMax = steerLock;
  p.ClA *= SETUPS[preset].lift;
  p.CdA *= SETUPS[preset].drag;
  if (human) {
    p.profileKey += '/human';
    p.aeroBal += 0.01;
    p.rearGrip -= 0.03;
    p.absTurn = 0.88;
  }
  return p;
}

const gtCars = Object.keys(VEHICLES).filter((id) => VEHICLES[id].classId === 'gtc');

// Fill the other classes first to maximize variety on short mixed grids.
export function rivalVehicle(index, playerCar, mixed) {
  const playerId = vehicleId(playerCar);
  const ownClass = VEHICLES[playerId].classId;
  const classes = mixed ? [...Object.keys(CLASSES).filter((id) => id !== ownClass), ownClass] : [ownClass];
  const cls = classes[index % classes.length];
  if (cls !== 'gtc') return cls;
  const offset = Math.max(0, gtCars.indexOf(playerId) + 1);
  return gtCars[(Math.floor(index / classes.length) + offset) % gtCars.length];
}

// What breaks when a car hits something nose first, in the words a team would use, by class:
// open-wheelers lose the front wing, prototypes the nose bodywork, GT cars the splitter and the
// front of the body. `title` for the HUD, `fix` for the pit board.
export function damagePart(vehicle) {
  const cls = VEHICLES[vehicleId(vehicle)]?.classId;
  if (cls === 'formA' || cls === 'formB') return { title: 'FRONT WING DAMAGE', fix: 'pit for a new front wing', wing: true };
  if (cls === 'proto1' || cls === 'proto2') return { title: 'NOSE DAMAGE', fix: 'pit for a new nose section', wing: false };
  return { title: 'FRONT-END DAMAGE', fix: 'pit for a new splitter and bumper', wing: false };
}
