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

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty'];
const num = (n) => (n < 20 ? WORDS[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + WORDS[n % 10] : ''));
export const MAX_TURN = 24;
// lines with nothing to fill in: id -> the ways of saying it
export const FIXED = {
  have_drs: ['You have DRS.', 'DRS available. Go get him.'],
  catch_by: ["You're catching him by", "You're quicker than him by"],
  close_by: ["He's closing by", "He's gaining"],
  away: ["He's pulling away.", "He's getting away from you."],
  pen_ahead: ["He's got a time penalty. Just stay with him.", 'He has a penalty. Stay within range.'],
  laps_10: ['Ten laps to go.', 'Ten to go.'],
  laps_5: ['Five laps to go.', 'Five to go.'],
  laps_3: ['Three laps to go.', 'Three to go.'],
  laps_2: ['Two laps to go.', 'Two to go.'],
  tyres_half: ['Tyres are about half gone.', "You've used half the tyre."],
  t_S: ["He's on softs.", "He's on the soft tyre."],
  t_M: ["He's on mediums.", "He's on the medium tyre."],
  t_H: ["He's on hards.", "He's on the hard tyre."],
  must_stop: ['He still has to stop.', "He hasn't stopped yet."],
  tyres_low: ['Tyres are nearly finished.', "These tyres don't have long left."],
  box_tyres: ['Box this lap. Tyres are done. Box, box.', 'Box, box. These tyres are finished.'],
  box_last: ['Box, box. We have to stop this lap.', 'Box this lap. This is the last chance.'],
  window: ['Pit window is open.', "We're in the pit window now."],
  early: ['Too early to stop. Stay out.', "Stay out, stay out. Tyres aren't ready."],
  no_stop: ["We didn't stop. That's twenty seconds at the flag."],
  out: ["You're out in", "You'll come out"],
  missed: ['You missed the entry. Stay out. Box next lap.'],
  rain_soon: ['Rain coming in a few minutes.', "We're expecting rain in a few minutes."],
  rain_easing: ['Rain is easing off. Track will dry.', "The rain's easing. It'll start to dry."],
  rain_box: ["It's raining. Box for wets. Box, box.", 'Box, box. Wets going on.'],
  dry_box: ["Track's ready for slicks. Box, box.", 'Box, box. Slicks going on.'],
  tl_1: ["Track limits. That's your first warning.", "Careful with track limits. That's one."],
  tl_2: ["Track limits again. That's two.", 'Second warning for track limits. Keep it clean.'],
  tl_3: ["That's three for track limits. One more and it's a penalty.", 'Third strike. No more track limits or we get a penalty.'],
  tl_pen: ["That's a three second penalty for track limits.", "We've got three seconds for track limits."],
  lap_deleted: ["That lap's deleted. Track limits.", "Track limits. That lap won't count."],
  jump: ["Jump start. We've got a drive-through. Serve it within three laps."],
  dsq: ["We've been disqualified. Bring the car back."],
  pen_carry: ['Remember the penalty. You need a gap to the car behind.', "Don't forget the penalty. Build a gap behind."],
  last_lap: ['Last lap.', 'This is the last lap.'],
  purple_1: ['Fastest of anyone in sector one.', "That's purple in sector one."],
  purple_2: ['Fastest of anyone in sector two.', "That's purple in sector two."],
  purple_3: ['Fastest of anyone in sector three.', "That's purple in sector three."],
  lose_1: ["You're losing most in sector one.", 'Sector one is where the time is.'],
  lose_2: ["You're losing most in sector two.", 'Sector two is where the time is.'],
  lose_3: ["You're losing most in sector three.", 'Sector three is where the time is.'],
  fastest: ["That's the fastest lap.", 'Fastest lap of the race.'],
  pb_1: ['Personal best sector one.'],
  pb_2: ['Personal best sector two.'],
  pb_3: ['Personal best sector three.'],
  win: ["P one! You've won it! Brilliant drive."],
  p2: ["P two. That's a podium. Great job."],
  p3: ['P three. Podium. Well done.'],
  flag: ['Chequered flag.'],
  yellow: ['Yellow flag ahead.', 'Yellows ahead. Careful.'],
  sc_out: ['Safety car, safety car. No overtaking.', 'Safety car is out. Hold position.'],
  sc_box: ['Safety car, safety car. Box now. Box, box.'],
  sc_in: ['Safety car in this lap.', "Safety car's coming in this lap. Get ready."],
  green: ['Green, green. Go.', 'Green flag. Go, go.'],
  sc_give: ['You overtook under the safety car. Give it back.'],
  sc_stay: ['Stay behind the safety car.'],
  sc_pen: ['Five second penalty. Overtaking under the safety car.'],
  dmg_box: ["You've got front wing damage. Box this lap for a new nose.", "Front wing's damaged. Box, box."],
  dmg_stay: ["You've got front wing damage. You'll have to manage it.", "Front wing's damaged. It'll understeer. Look after it."],
  out_me: ["Are you okay? That's the end of our race."],
  // driving: said after the corner's name ("Turn four." / "Last corner."), then how much
  brake_early: ["You're braking too early. You've got more than that.", 'You can go deeper on the brakes there.', "You're leaving time on the brakes."],
  over_slow: ["You're taking too much speed off.", "You're over-slowing it. Let the car roll.", 'Too slow at the apex.'],
  slow_exit: ["You're late on the power.", 'Poor exit. Get on the throttle earlier.', "You're losing it on exit. Earlier on the power."],
  too_hot: ["You're going in too hot.", 'Too much speed in. Bring it down a notch.', "You're overdriving the entry."],
  lost: ['That cost you', 'You dropped'],
  last_corner: ['Last corner.'],
};
for (let n = 1; n <= MAX_TURN; n++) FIXED[`turn_${n}`] = [`Turn ${num(n)}.`];
for (let m = 10; m <= 60; m += 10) { FIXED[`later_${m}`] = [`Try ${num(m)} metres later.`, `Brake ${num(m)} metres later.`]; if (m <= 40) FIXED[`earlier_${m}`] = [`Brake ${num(m)} metres earlier.`, `Try ${num(m)} metres earlier on the brakes.`]; }
for (let k = 5; k <= 30; k += 5) FIXED[`kmh_${k}`] = [`You can carry ${num(k)} k more.`, `There's ${num(k)} k more in the middle of the corner.`];

// lines about another driver: {n} is his name; the second text is used when we have no recording
// of the name (a friend online)
export const NAMED = {
  ahead: ['Gap to {n} ahead,', 'Gap to the car ahead,'],
  behind: ['{n} behind,', 'Car behind,'],
  def: ['{n} behind has DRS.', 'Car behind has DRS.'],
  quicker: ['{n} is quicker there,', 'The fastest car is quicker there,'],
  pitted: ['{n} has pitted.', 'He has pitted.'],
  crashed: ['{n} has crashed.', 'A car has crashed.'],
};

// drivers we have recordings for: timing code -> [name on screen, name as the voice should read it]
const READ = { SJO: 'Shurberg', IBA: 'Ee-barra', MAR: 'Marketty', MEH: 'Mayta', LEM: 'Luh-mair', WHI: 'Wittaker', FAB: 'Fabruh', VAR: 'Vargah' };
export const DRIVERS = Object.fromEntries(TEAMS.flatMap((t) => t.drivers.map(([name, code]) => { const last = name.split(' ').pop(); return [code, [last, READ[code] || last]]; })));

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
