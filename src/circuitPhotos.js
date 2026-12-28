// Bird's Eye captures from tools/dev/menu_circuits.py. Some tracks have an
// in-game name as well as a real-world layout people know by sight.
export const scenes = {
  monaco:       { landmark: 'Port Hercule' },
  indianapolis: { landmark: 'The Pagoda' },
  daytona:      { landmark: 'Tri-oval' },
  hallberg:     { landmark: 'Forest hairpin' },
  monza:        { landmark: 'Turn 1 · Rettifilo' },
  aerodrome:    { landmark: 'Maggots & Becketts', layout: 'Silverstone' },
  ardennes:     { landmark: 'Eau Rouge & Raidillon', layout: 'Spa-Francorchamps', short: 'Spa' },
  santerno:     { landmark: 'Variante Alta', layout: 'Imola' },
  valles:       { landmark: 'Turns 1–3', layout: 'Barcelona-Catalunya', short: 'Barcelona', card: 'Copper Loom' },
  styria:       { landmark: 'Turn 3', layout: 'Spielberg', card: 'Larch Lantern' },
  dunes:        { landmark: 'Pit straight', layout: 'Bahrain' },
  vallmar:      { landmark: 'The chicane' },
  meadow:       { landmark: 'Turn 2' },
};

export const circuitPhoto = (id, thumbnail = false) => `./assets/menu/${id}${thumbnail ? '-2' : ''}.webp?v=80`;
export const circuitLabel = ({ id, name }) => [name, scenes[id].layout].filter(Boolean).join(' · ');

// The photo tour has its own cursor. Only an explicit click can change the
// player's circuit, weather, leaderboard or practice settings.
export function createPhotoTour(tracks, select, visible) {
  const caption = document.getElementById('photoCaption');
  const choose = document.getElementById('photoChoose');
  const toggle = document.getElementById('photoToggle');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let front = document.getElementById('heroA'), back = document.getElementById('heroB');
  let selected, shown, pending, timer, index = 0, paused = motion.matches;

  function schedule() {
    clearTimeout(timer);
    if (paused || document.hidden) return;
    timer = setTimeout(() => {
      if (!visible() || choose.matches(':hover, :focus-visible')) return schedule();
      show((index + 1) % tracks.length);
    }, 7000);
  }

  function show(i) {
    clearTimeout(timer);
    index = i;
    const track = tracks[i];
    if (shown === track) {
      pending = null;
      choose.hidden = selected === track;
      return schedule();
    }
    const img = new Image();
    pending = img;
    img.onload = () => {
      if (pending !== img) return; // A faster click won the load race.
      shown = track;
      caption.textContent = circuitLabel(track) + ' · ' + scenes[track.id].landmark;
      choose.hidden = selected === track;
      choose.setAttribute('aria-label', 'Select ' + track.name);
      back.style.backgroundImage = `url("${img.src}")`;
      back.classList.add('on');
      front.classList.remove('on');
      [front, back] = [back, front];
      schedule();
    };
    img.onerror = () => {
      if (pending !== img) return;
      // Keep the previous photograph and caption together if both sizes fail.
      img.onerror = () => { if (pending === img) schedule(); };
      img.src = circuitPhoto(track.id, true);
    };
    img.src = circuitPhoto(track.id);
  }

  function setPaused(value) {
    paused = value;
    toggle.title = paused ? 'Play circuit slideshow' : 'Pause circuit slideshow';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.classList.toggle('paused', paused);
    schedule();
  }
  toggle.onclick = () => setPaused(!paused);
  choose.onclick = () => select(shown);
  motion.addEventListener('change', () => setPaused(motion.matches));
  document.addEventListener('visibilitychange', schedule);
  setPaused(paused);

  return track => {
    selected = track;
    choose.hidden = true;
    show(tracks.indexOf(track));
  };
}
