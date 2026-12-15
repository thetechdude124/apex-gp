// Game tuning in SI units. Gear speeds are metres/second at the rev limiter.
import { CAR } from './physics.js';

export const CLASSES = { formA: 'F1', formB: 'F2', proto1: 'HYP', proto2: 'P2', gtc: 'GT' };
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
  formA: { name: 'Ferrari SF21 (2021)', classId: 'formA', params: {} },
  formB: { name: 'Dallara F2 2024', classId: 'formB', params: {
    mass: 795, Iz: 1020, a: 1.79, b: 1.34, h: 0.32, ClA: 3.15, CdA: 1.26, mu: 1.65,
    P: 420e3, steerP: 465e3, ersP: 0, ersCap: 0, drsCd: 0.35, drsCl: 0.57, brakeForce: 41500,
    driveGrip: 0.88, brakeGrip: 0.94, aeroGripX: 0.45,
    rpmMax: 8750, rpmIdle: 3000, gears: [25, 39, 52, 64, 77, 93.5],
  } },
  proto1: { name: 'Cadillac V-Series.R', classId: 'proto1', params: {
    mass: 892, Iz: 1225, a: 1.59, b: 1.36, h: 0.3, ClA: 4.12, CdA: 1.02, mu: 1.7,
    P: 435e3, steerP: 435e3, ersP: 205e3, ersCap: 5.5e6, drsCd: 0, drsCl: 0, brakeForce: 47000,
    // The original P1 used the full friction circle for traction and braking.
    driveGrip: 1, brakeGrip: 1, aeroGripX: 1,
    // Keep the normalized power curve and gear speeds of existing P1 races.
    rpmMax: 8770, rpmIdle: 3000 * 8770 / 9400, spinRpm: 1800 * 8770 / 9400, gears: [24, 36, 49, 61, 72, 83, 96],
  } },
  proto2: { name: 'ORECA 07 Gibson', classId: 'proto2', params: {
    mass: 955, Iz: 1310, a: 1.61, b: 1.4, h: .33, ClA: 3.14, CdA: 1.07, mu: 1.6,
    P: 421e3, steerP: 407e3, ersP: 0, ersCap: 0, drsCd: 0, drsCl: 0, brakeForce: 39500,
    driveGrip: 0.90, brakeGrip: 0.94, aeroGripX: 0.62,
    rpmMax: 9000, rpmIdle: 2800, gears: [26, 39, 51, 63, 75, 88],
  } },
  falke: { name: 'Porsche 911 RSR', classId: 'gtc', params: {
    ...gtc, a: 1.46, b: 1.05, aeroBal: 0.40, rearGrip: 1.10,
    P: 362e3, driveGrip: 0.77,
  } },
  marlow: { name: 'McLaren 720S GT3 EVO', classId: 'gtc', params: {
    ...gtc, a: 1.52, b: 1.18, h: 0.37, Iz: 1490, CdA: 1.15, rpmMax: 7950,
    P: 365e3, driveGrip: 0.815,
  } },
  volante: { name: 'Ferrari 296 GT3', classId: 'gtc', params: {
    ...gtc, a: 1.48, b: 1.23, Iz: 1450, ClA: 2.19, aeroBal: 0.45,
    // The onboard shifts near 7,900 rpm. Scale the tachometer together
    // with idle, keeping the normalised torque curve and gear speeds.
    rpmMax: 8160, rpmIdle: gtc.rpmIdle * 8160 / 7400, spinRpm: 1800 * 8160 / 7400,
    P: 370e3, driveGrip: 0.84, brakeGrip: 0.95,
  } },
  ashford: { name: 'Aston Martin Vantage GT3', classId: 'gtc', params: {
    ...gtc, a: 1.39, b: 1.32, mass: 1320, Iz: 1850, brakeBias: 0.62, rpmMax: 7200,
    P: 378e3, steerP: 425e3, driveGrip: 0.855, brakeGrip: 0.93,
  } },
  mercedes: { name: 'Mercedes-AMG GT3 Evo', classId: 'gtc', params: {
    ...gtc, a: 1.36, b: 1.27, mass: 1285, Iz: 1730, h: .37, rpmMax: 7600, rpmIdle: 2400,
    P: 404e3, CdA: 1.26, brakeBias: .615, driveGrip: .83, gears: [28, 39, 50, 61, 72, 84],
  } },
};

// Car ids before the cars were renamed, still found in saved settings and shared links.
export const OLD_IDS = { f1: 'formA', f2: 'formB', cadillac: 'proto1', lmp1: 'proto1', lmp2: 'proto2', oreca: 'proto2', porsche: 'falke', mclaren: 'marlow', ferrari: 'volante', aston: 'ashford', amg: 'mercedes' };
export function vehicleId(id) {
  // Old links, saved grids and rooms used the retired prototype ID.
  if (id === 'hybrid') return 'proto1';
  if (Object.hasOwn(OLD_IDS, id)) return OLD_IDS[id];
  return Object.hasOwn(VEHICLES, id) ? id : 'formA';
}

// Public links use the make, while saved liveries, rooms and lap times keep their original keys.
export const vehicleSlug = id => id === 'proto1' ? 'cadillac' : id === 'falke' ? 'porsche' : id === 'marlow' ? 'mclaren' : id === 'volante' ? 'ferrari' : id === 'proto2' ? 'oreca' : id === 'formB' ? 'f2' : id === 'ashford' ? 'aston' : id;

// A class lock still allows different models within the host's class (e.g. two GT makes).
export function roomVehicle(requested, hostVehicle, fieldType) {
  const car = vehicleId(requested), host = vehicleId(hostVehicle);
  return fieldType === 'single' && VEHICLES[car].classId !== VEHICLES[host].classId ? host : car;
}

export function carParams(vehicle = 'formA', setup = 'balanced', human = false) {
  const id = vehicleId(vehicle);
  const preset = Object.hasOwn(SETUPS, setup) ? setup : 'balanced';
  const p = { ...CAR, ...VEHICLES[id].params, downforce: preset, profileKey: id + '/' + preset };
  p.L = p.a + p.b;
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
  const ownClass = VEHICLES[vehicleId(playerCar)].classId;
  const classes = mixed ? [...Object.keys(CLASSES).filter((id) => id !== ownClass), ownClass] : [ownClass];
  const cls = classes[index % classes.length];
  if (cls !== 'gtc') return cls;
  const offset = Math.max(0, gtCars.indexOf(playerCar) + 1);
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
