// CrazyGames SDK bridge (https://docs.crazygames.com/sdk/intro/).
//
// The SDK script is fetched only when the page is running on CrazyGames (or with ?useLocalSdk=true,
// their local test mode, or ?crazygames=1): on the game's own hosting nothing is loaded from them.
// Everything here is safe to call when the SDK is missing, blocked or has disabled itself: every
// method then does nothing, so the same build runs in both places.
//
//   await platform.init()                 once, before the game module loads
//   platform.loading(true | false)        while a session is being built
//   platform.gameplay(true | false)       called every frame with "is the player driving now"
//   await platform.adBreak({ mute })      a break between races; resolves when play may go on
//   platform.inviteLink(code)             the room link to share, or null to use the page's own
//   platform.inviteCode()                 the room code this page was opened with, if any
//   platform.onJoin((code) => ...)        a friend's invite was accepted while the game is open
//   platform.room(code, joinable) / platform.leftRoom()
//   platform.onMute((muted) => ...)       the site's own sound switch
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const sdk = () => window.CrazyGames?.SDK;
const flag = (q, key) => { const v = q.get(key); return v !== null && v !== '0' && v !== 'false'; };
function wanted() {
  const q = new URLSearchParams(location.search);
  return /(^|\.)(crazygames\.(com(\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})|1001juegos\.com)$/.test(location.hostname)
    || flag(q, 'useLocalSdk') || flag(q, 'crazygames');
}
const load = () => new Promise((done) => {
  let settled = false;
  const finish = (ok) => { if (settled) return; settled = true; clearTimeout(timer); done(ok); };
  const s = document.createElement('script');
  s.src = SDK_URL; s.onload = () => finish(true); s.onerror = () => finish(false);
  const timer = setTimeout(() => finish(false), 8000); // a blocked or slow SDK must not keep the game from starting
  document.head.appendChild(s);
});
const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('sdk init timeout')), ms);
  Promise.resolve(promise).then(
    (v) => { clearTimeout(timer); resolve(v); },
    (e) => { clearTimeout(timer); reject(e); },
  );
});
const safe = (fn, fallback) => { try { return fn(); } catch (e) { return fallback; } };

let on = false, playing = false, loading = false, roomKey = '', pendingAd = null;

export const platform = {
  get active() { return on; },
  get instantMultiplayer() { return on && !!safe(() => sdk().game.isInstantMultiplayer, false); },

  async init() {
    try {
      if (!sdk() && !(wanted() && await load() && sdk())) return;
      await withTimeout(sdk().init(), 8000);
      on = sdk().environment !== 'disabled';
    } catch (e) { on = false; }
  },

  loading(now) {
    if (!on || loading === now) return;
    loading = now;
    safe(() => (now ? sdk().game.loadingStart() : sdk().game.loadingStop()));
  },

  gameplay(now) {
    if (!on || playing === now) return;
    playing = now;
    safe(() => (now ? sdk().game.gameplayStart() : sdk().game.gameplayStop()));
  },

  celebrate() { if (on) safe(() => sdk().game.happytime()); },

  // mute(true) is called when an advert starts and mute(false) when the break is over
  adBreak({ mute } = {}) {
    if (!on) return Promise.resolve();
    if (pendingAd) return pendingAd;
    this.gameplay(false);
    pendingAd = new Promise((done) => {
      let over = false, started = false;
      const end = () => {
        if (over) return;
        over = true;
        clearTimeout(guard);
        pendingAd = null;
        if (started) mute?.(false);
        done();
      };
      const guard = setTimeout(end, 90000); // never leave the player stuck behind a break that did not report back
      try {
        sdk().ad.requestAd('midgame', {
          adStarted: () => { if (!over) { started = true; mute?.(true); } },
          adFinished: end,
          adError: end,
        });
      } catch (e) { end(); }
    });
    return pendingAd;
  },

  inviteLink(code) { return on ? safe(() => sdk().game.inviteLink({ room: code }), null) : null; },
  inviteCode() { return on ? safe(() => sdk().game.getInviteParam('room'), null) : null; },
  onJoin(fn) { if (on) safe(() => sdk().game.addJoinRoomListener((p) => { if (p?.room) fn(String(p.room)); })); },

  room(code, joinable) {
    const key = `${code}:${joinable}`;
    if (!on || key === roomKey) return;
    roomKey = key;
    safe(() => sdk().game.updateRoom({ roomId: code, isJoinable: joinable, inviteParams: { room: code } }));
  },
  leftRoom() {
    if (!on || !roomKey) return;
    roomKey = '';
    safe(() => sdk().game.leftRoom());
  },

  onMute(fn) {
    if (!on) return;
    safe(() => {
      fn(!!sdk().game.settings.muteAudio);
      sdk().game.addSettingsChangeListener((s) => safe(() => fn(!!s?.muteAudio)));
    });
  },
};
