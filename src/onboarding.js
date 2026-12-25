// First visit, coaching prompts and unranked results. The reference guide
// (Tutorial) stays available from the menu or a paused game.
import { bindings } from './bindings.js';
import { prefs, esc } from './prefs.js';

const $ = id => document.getElementById(id);

export function offerFirstDrive(query, platform) {
  if (['auto', 'host', 'room', 'vehicle', 'track', 'leaderboard', 'inspect', 'bench'].some(k => query.has(k))
      || platform.inviteCode() || platform.instantMultiplayer) return false;
  // Old builds opened the illustrated guide automatically and migrated
  // the lap count once. Either marker identifies an established profile.
  if (prefs.get('experience') || prefs.get('laps5') || prefs.get('cfg')?.laps != null) return false;
  try { return !localStorage.getItem('apex.tutorial'); }
  catch { return true; } // still playable with storage disabled
}

export function chooseExperience(drive, skip) {
  const dialog = $('experience');
  const choose = level => {
    prefs.set('experience', level);
    dialog.close();
    if (level === 'skip') skip();
    else drive(level === 'experienced');
  };
  $('beginner').onclick = () => choose('beginner');
  $('experienced').onclick = () => choose('experienced');
  $('skipIntro').onclick = () => choose('skip');
  dialog.oncancel = event => { event.preventDefault(); choose('skip'); };
  dialog.showModal();
}

function controls(gamepad) {
  const key = (action, pad) => {
    const labels = bindings.keys(action).filter(Boolean).map(code => esc(bindings.label(code)));
    if (!labels.length || gamepad) labels.push(pad);
    return labels.map(label => '<kbd>' + label + '</kbd>').join(' or ');
  };
  return {
    gas: () => key('throttle', 'RT'), brake: () => key('brake', 'LT'),
    left: () => key('left', 'stick ←'), right: () => key('right', 'stick →'),
  };
}

function lessonCue(step, { gas, brake, right }, lessonOnly) {
  switch (step) {
    case 'go': return [1, 'Accelerate', 'Hold ' + gas() + ' to build speed.', 'green'];
    case 'stop': return [2, 'Brake to a stop', 'Come off the gas and hold ' + brake() + '.', 'red'];
    case 'reverse': return [3, 'Reverse', 'Keep holding ' + brake() + ' until you roll backwards.'];
    case 'line': return [4, 'Green means go', 'Hold ' + gas() + '. The arrows show the racing line.', 'green'];
    case 'lift': return [5, 'Yellow means lift', 'Let go of ' + gas() + ' as you approach the bend.', 'yellow'];
    case 'brake': return [6, 'Brake on red', 'Hold ' + brake() + ' before you turn.', 'red'];
    case 'turn': return [7, 'Turn right', 'Release the brake and steer ' + right() + ' into the bend.'];
    case 'corner': return [7, 'Follow the arrows', 'Aim for the inside of the turn, then straighten up.'];
    case 'exit': return [8, 'Power out', 'Hold ' + gas() + (lessonOnly ? ' on green, then choose a race.' : ' on green. Next up, your first race!'), 'green'];
  }
}

function raceCue(race, { gas, left, right }) {
  const p = race.player;
  if (p.finCross != null) return [0, p.pos === 1 ? 'You won!' : 'Chequered flag', 'P' + p.pos, 'green'];
  if (race.waiting) return [0, race.time ? 'Ready to continue?' : 'Chase down the leader',
    'Release the brake and hold ' + gas() + (race.time ? ' to resume.' : ' to take over.'), 'green'];
  if (race.finishDist - p.dist < 400) return [0, p.pos === 1 ? 'You’re leading!' : 'Sprint to the flag!',
    'Hold ' + gas() + ' all the way to the line.', 'green'];
  if (race.time < 2) return [0, 'Chase down the leader', 'Steer with ' + left() + ' and ' + right() + '.'];
  if (race.time < race.passUntil) return [0, p.pos === 2 ? 'One car to beat!' : 'Up to P' + p.pos + '!',
    'Follow the arrows through the next bend.', 'green'];
  if (p.lap === race.laps && race.time - p.lapStart < 3) return [0, 'Final lap', 'Keep chasing the cars ahead.', 'yellow'];
  if (p.input?.brake > .15) race.brakingUntil = race.time + .4;
  if (race.time < race.brakingUntil) return [0, 'Braking', 'The assist helps you slow down for this bend.', 'red'];
  const bend = race.line.kappa[(p.idx + 12) % race.T.N];
  if (Math.abs(bend) > .005) return bend > 0
    ? [0, 'Steer left', left() + ' Follow the arrows.']
    : [0, 'Steer right', right() + ' Follow the arrows.'];
  return [0, 'Keep accelerating', 'Hold ' + gas() + ' and aim for the green arrows.', 'green'];
}

export function showCoach(race, lessonOnly, gamepad) {
  const p = race.player;
  if (!race.lesson && p.pos < race.bestPosition) {
    race.bestPosition = p.pos;
    race.passUntil = race.time + 2.3;
  }
  const keys = controls(gamepad);
  const [n, action, hint, color] = race.lesson ? lessonCue(race.lesson, keys, lessonOnly) : raceCue(race, keys);
  const title = n ? 'Driving lesson · ' + n + ' / 8' : p.lap >= race.laps ? 'Final lap' : '2 laps left';
  const message = '<span class="step">' + title + '</span><strong>' + action + '</strong>' + hint;
  const el = $('driveCue');
  if (el.dataset.cue !== message) {
    el.dataset.cue = message;
    el.className = color || '';
    el.innerHTML = message;
  }
}

export function firstDriveResult(el, race, result, retry, menu) {
  const p = race.player, second = race.order[1];
  const gap = result.success && second.finCross != null ? ' · Won by ' + (second.finCross - p.finCross).toFixed(3) + ' s' : '';
  el.innerHTML = `<div class="momentResult">
    <span class="step">Larch Lantern Ring · Guided race · Unranked</span>
    <h2 class="up">${result.success ? 'FIRST VICTORY!' : 'FIRST RACE COMPLETE'}</h2>
    <div>Started P${p.startPos} &nbsp; → &nbsp; <strong>${result.finish}</strong>${gap}</div>
    <p>${result.success ? 'Ready for a Grand Prix?' : 'Try holding the accelerator out of the last corner.'}
      The extra steering and braking help ends here.</p>
    <div class="btns"><button class="go" id="resMenu">MAIN MENU</button><button id="resRestart">RACE AGAIN</button></div>
  </div>`;
  el.style.display = 'block';
  $('resRestart').onclick = retry;
  $('resMenu').onclick = menu;
  $('resMenu').focus();
}
