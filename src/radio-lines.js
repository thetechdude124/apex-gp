// Everything the race engineer can say. Each line is a recorded clip in assets/radio/ (made from
// this file by tools/radio/, see the README there), so the wording here and the audio always
// match: change a line, re-run the tool.
//
// A message is a few clips in a row, the way a pit wall talks: a phrase, then the number.
//   "Gap to Varga ahead,"  "one point two."  "You're catching him."
// He only speaks when he has something the driver can use: who is attacking and whether they have
// DRS, a gap that is moving, what tyres the car in front is on, pit calls, penalties, the weather,
// yellow flags and the safety car, and where time is going in the corners. No praise, no commentary.
import { TEAMS } from './teams.js';

// lines with nothing to fill in: id -> the ways of saying it
export const FIXED = {
  have_drs: ['You have DRS.'],
  catch_by: ["You're catching him by"],
  close_by: ["He's closing by"],
  away: ["He's pulling away."],
  pen_ahead: ['He has a time penalty. Stay close.'],
  laps_10: ['Ten laps to go.'],
  laps_5: ['Five laps to go.'],
  laps_3: ['Three laps to go.'],
  laps_2: ['Two laps to go.'],
  tyres_half: ['Tyre wear fifty percent.'],
  t_S: ["He's on softs."],
  t_M: ["He's on mediums."],
  t_H: ["He's on hards."],
  must_stop: ['He still has to stop.'],
  brake_early: ['Braking too early there. Brake later.', "You're early on the brakes into that one."],
  slow_exit: ['Slow exit there. Get on the power earlier.', 'Slow on that exit. Earlier on the power.'],
  over_slow: ["You're over-slowing there. Carry more speed in.", 'Too slow at the apex there. Less brake.'],
  tyres_low: ['Tyres are nearly gone.'],
  box_tyres: ['Box this lap. Tyres are gone. Box, box.'],
  box_last: ['Box, box. We have to stop this lap.'],
  window: ['Pit window is open.'],
  early: ['Too early to stop. Stay out.'],
  no_stop: ['No stop made. Twenty seconds at the flag.'],
  out: ["You're out in"],
  missed: ['Missed the entry. Stay out. Box next lap.'],
  rain_soon: ['Rain in a few minutes.'],
  rain_easing: ['Rain is easing. Track will dry.'],
  rain_box: ['Rain. Box for wets. Box, box.'],
  dry_box: ['Ready for slicks. Box, box.'],
  tl_1: ['Track limits. One strike.'],
  tl_2: ['Track limits. Two strikes.'],
  tl_3: ['Track limits. Three strikes. Next one is a penalty.'],
  tl_pen: ['Three second penalty. Track limits.'],
  lap_deleted: ['Lap deleted. Track limits.'],
  jump: ['Jump start. Drive-through. Serve it within three laps.'],
  dsq: ['We are disqualified. Bring the car back.'],
  pen_carry: ['Remember the penalty. You need the gap behind.'],
  last_lap: ['Last lap.'],
  purple_1: ['Fastest of anyone in sector one.'],
  purple_2: ['Fastest of anyone in sector two.'],
  purple_3: ['Fastest of anyone in sector three.'],
  lose_1: ['You lose most in sector one.'],
  lose_2: ['You lose most in sector two.'],
  lose_3: ['You lose most in sector three.'],
  fastest: ['That is the fastest lap.'],
  pb_1: ['Personal best sector one.'],
  pb_2: ['Personal best sector two.'],
  pb_3: ['Personal best sector three.'],
  win: ['P one! You won the race! Brilliant drive.'],
  p2: ['P two. Podium. Great job.'],
  p3: ['P three. Podium. Well done.'],
  flag: ['Chequered flag.'],
  yellow: ['Yellow flag ahead.'],
  sc_out: ['Safety car, safety car. No overtaking.'],
  sc_box: ['Safety car, safety car. Box now. Box, box.'],
  sc_in: ['Safety car in this lap.'],
  green: ['Green, green. Go.'],
  sc_give: ['You overtook under the safety car. Give it back.'],
  sc_stay: ['Stay behind the safety car.'],
  sc_pen: ['Five second penalty. Overtaking under the safety car.'],
  lost: ['You lost'],
};

// lines about another driver: {n} is his name; the second text is used when we have no recording
// of the name (a friend online)
export const NAMED = {
  ahead: ['Gap to {n} ahead,', 'Gap to the car ahead,'],
  behind: ['{n} behind,', 'Car behind,'],
  def: ['{n} behind has DRS.', 'Car behind has DRS.'],
  quicker: ['{n} is quicker there,', 'The fastest car is quicker there,'],
  pitted: ['{n} has pitted.', 'He has pitted.'],
  stopped: ['{n} has stopped on track.', 'A car has stopped on track.'],
};

// drivers we have recordings for: timing code -> [name on screen, name as the voice should read it]
const READ = { SJO: 'Shurberg', IBA: 'Ee-barra', MAR: 'Marketty', MEH: 'Mayta', LEM: 'Luh-mair', WHI: 'Wittaker', FAB: 'Fabruh', VAR: 'Vargah' };
export const DRIVERS = Object.fromEntries(TEAMS.flatMap((t) => t.drivers.map(([name, code]) => { const last = name.split(' ').pop(); return [code, [last, READ[code] || last]]; })));

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty'];
const num = (n) => (n < 20 ? WORDS[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + WORDS[n % 10] : ''));
export const MAX_POS = 22, MAX_SEC = 40;

// a clip is { id, text }: the file assets/radio/<id>.mp3 and what the on-screen callout shows
const memo = {};
export function fixed(id) {
  const v = FIXED[id]; let k = Math.floor(Math.random() * v.length);
  if (v.length > 1 && memo[id] === k) k = (k + 1) % v.length;
  memo[id] = k;
  return { id: `${id}_${k}`, text: v[k] };
}
export function named(id, e) {
  const d = e && !e.remote && DRIVERS[e.short];
  return d ? { id: `${id}_${e.short}`, text: NAMED[id][0].replace('{n}', d[0]) } : { id: `${id}_X`, text: NAMED[id][1] };
}
// a gap or a stop time: "four tenths", "one point two", "twelve seconds"
export function gap(x) {
  if (x >= 9.95) { const n = Math.min(MAX_SEC, Math.round(x)); return { id: `sec_${n}`, text: `${n} seconds.` }; }
  const t = Math.max(1, Math.round(x * 10));
  return { id: `gap_${t}`, text: `${(t / 10).toFixed(1)}.` };
}
export function pos(n) { n = Math.max(1, Math.min(MAX_POS, n)); return { id: `p_${n}`, text: `P${n}.` }; }

// every clip there is, with the words to record: [{ id, say }]
export function allClips() {
  const out = [];
  for (const [id, v] of Object.entries(FIXED)) v.forEach((text, k) => out.push({ id: `${id}_${k}`, say: text }));
  for (const [id, [withName, plain]] of Object.entries(NAMED)) {
    out.push({ id: `${id}_X`, say: plain });
    for (const [code, [, read]] of Object.entries(DRIVERS)) out.push({ id: `${id}_${code}`, say: withName.replace('{n}', read) });
  }
  for (let t = 1; t < 100; t++) out.push({ id: `gap_${t}`, say: t < 10 ? `${num(t)} tenth${t > 1 ? 's' : ''}.` : `${num(Math.floor(t / 10))} point ${num(t % 10)}.` });
  for (let n = 10; n <= MAX_SEC; n++) out.push({ id: `sec_${n}`, say: `${num(n)} seconds.` });
  for (let n = 1; n <= MAX_POS; n++) out.push({ id: `p_${n}`, say: `P ${num(n)}.` });
  return out;
}
