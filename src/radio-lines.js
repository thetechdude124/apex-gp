// Everything the race engineer can say. Each line is a recorded clip in assets/radio/ (made from
// this file by tools/radio/, see the README there), so the wording here and the audio always
// match: change a line, re-run the tool.
//
// A message is a few clips in a row, the way a pit wall talks: a phrase, then the number.
//   "Gap to Varga ahead,"  "one point two."  "You're catching him."
import { TEAMS } from './teams.js';

// lines with nothing to fill in: id -> the ways of saying it
export const FIXED = {
  radio_check: ['Radio check. Okay, good luck. Have a good one.'],
  start_good: ['Good start, good start.', 'Great launch. Well done.'],
  start_ok: ['Okay, clean start. Head down.', 'Good, tidy start. Settle in.'],
  start_bad: ['Okay, we lost a couple there. Head down, long race.'],
  lead: ["And that's the lead. You're P one.", "You're leading the race. Head down, hit your marks."],
  gain_pit: ["He's pitted. You gain the place."],
  drs_on: ['DRS enabled.', 'Okay, DRS is enabled.'],
  catching: ["You're catching him.", 'Closing. Keep pushing.', "You're quicker. Keep it coming."],
  away: ["He's pulling away. We need more pace.", "He's quicker at the moment. Dig in."],
  closing: ["He's closing.", "He's catching you. Pick it up."],
  pulling: ["You're pulling away. Good.", 'Gap is growing. Nice work.'],
  cover: ['Cover the inside.', 'Good exits. Keep him behind.'],
  clear: ['Pace is good. Keep it coming.', 'Okay, clear air. Head down, clean laps.', "Car looks good. Keep doing what you're doing.", 'Good rhythm. Keep it tidy.'],
  fastest: ["That's fastest lap. Purple. Well done.", 'Fastest lap of the race. Nice.'],
  pb: ["Good lap. That's your best.", 'Personal best. More of that.'],
  laps_10: ['Ten laps to go.'],
  laps_5: ['Five laps to go. Five laps.'],
  laps_3: ['Three laps remaining.'],
  laps_2: ['Two laps to go.'],
  half: ["Okay, that's half distance."],
  last_lap: ['Last lap. Last lap. Bring it home.', 'Okay, this is the last lap. Nice and clean.'],
  tyres_half: ['Tyres are about half way. Look after the rears on traction.', 'Tyre life is fifty percent. Manage the exits.'],
  tyres_low: ['Tyres are nearly gone. Think about boxing.', "We're seeing high wear. Box when you can."],
  box_tyres: ["Box this lap. These tyres won't make the end. Box, box."],
  box_last: ['Box, box, box. We have to stop this lap. Box now.'],
  window: ["Okay, pit window is open. Box when you're ready.", 'Pit window open. Your call, tell us when.'],
  early: ["It's early for a stop. We'd lose time. Stay out if you can."],
  no_stop: ["We haven't stopped. That'll be twenty seconds at the flag. Just bring it home."],
  limiter: ['Pit limiter. Hit your marks.', 'Limiter on. Watch the crew.'],
  stop_good: ['Good stop.', 'Nice stop from the crew.'],
  stop_slow: ["Sorry, slow stop. Let's get it back on track."],
  on_S: ["Softs on. They'll come in quick. Push."],
  on_M: ['Mediums on. Tyres are cold. Easy out of the pits.'],
  on_H: ['Hards on. Give them a lap to warm up.'],
  on_W: ['Wets on. Careful on the out lap.'],
  out: ["Okay, you're out in", 'Pit exit clear. You are'],
  out_clear: ['Clear track ahead. Push now.'],
  missed: ['You missed the entry. Stay out, stay out. Box next lap.'],
  rain_soon: ['Rain expected in a few minutes. Stay out for now.'],
  rain_easing: ['Rain is easing. Track will start to dry.'],
  rain_box: ["It's raining. Box this lap for wets. Box, box."],
  dry_box: ['Track is ready for slicks. Box this lap. Box, box.'],
  tl_1: ["Track limits. That's one strike.", 'Careful. Track limits. One strike.'],
  tl_2: ["Track limits again. That's two strikes."],
  tl_3: ['Three strikes for track limits. No more. Next one is a penalty.'],
  tl_pen: ['Three second penalty for track limits. We need a gap behind. Push.'],
  lap_deleted: ['Lap deleted. Track limits.'],
  jump: ["That's a jump start. We have a drive-through. Serve it within three laps."],
  dsq: ["We've been disqualified. Sorry. Bring the car back."],
  contact: ['You okay? Car looks fine on the data. Keep going.', 'We saw the contact. No damage. Carry on.'],
  pen_carry: ['Remember, we have a time penalty. We need a gap behind.'],
  win: ["Yes! Yes! P one! You've won the race! Brilliant drive, mate. Absolutely brilliant.", "Get in there! That's the win! What a drive."],
  p2: ["P two! That's a podium. Great job today. Great job."],
  p3: ['P three! On the podium. Really well driven.'],
  flag: ['Chequered flag.'],
  points: ['Good points today. Well done.'],
  nopoints: ["Tough one. We'll look at it and come back stronger."],
  quali_go: ['Okay, this is your lap. Give it everything.'],
};

// lines about another driver: {n} is his name; the second text is used when we have no recording
// of the name (a friend online)
export const NAMED = {
  ahead: ['Gap to {n} ahead,', 'Gap to the car ahead,'],
  behind: ['{n} behind,', 'Car behind,'],
  drs: ["You've got DRS on {n}. Go get him.", 'You have DRS. Go get him.'],
  def: ['{n} behind has DRS. Defend.', 'Car behind has DRS. Defend.'],
  passed: ['Good move on {n}.', 'Nice move. Well done.'],
  lostto: ['{n} got through. Stay with him.', 'Okay, lost the place. Stay with him.'],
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
