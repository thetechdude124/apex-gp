const sessionStartsAt = Date.parse('2026-12-08T20:26:00-05:00');
const sessionEndsAt = Date.parse('2026-12-08T20:45:00-05:00');
const reopensAt = Date.parse('2026-12-10T11:30:00-05:00');
const reopening = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
}).format(reopensAt);

function closeSessionAfter(delay) {
  const deadline = Date.now() + delay;
  const reload = () => window.location.reload();
  setTimeout(reload, delay);
  // A sleeping device or a background tab may have suspended the timer.
  function checkDeadline() {
    if (Date.now() >= deadline) reload();
  }
  window.addEventListener('pageshow', checkDeadline);
  document.addEventListener('visibilitychange', checkDeadline);
}

function waitToRecheck(delay) {
  return new Promise(resolve => {
    const events = new AbortController();
    const timer = setTimeout(wake, delay);
    function wake() {
      clearTimeout(timer);
      events.abort();
      resolve();
    }
    window.addEventListener('online', wake, { signal: events.signal });
    window.addEventListener('pageshow', wake, { signal: events.signal });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) wake();
    }, { signal: events.signal });
  });
}

async function waitForReopening() {
  const title = document.getElementById('hoursTitle');
  const message = document.getElementById('hoursMessage');
  for (;;) {
    let delay = 30_000;
    try {
      // Use a fresh Pages response so changing a device clock cannot end the break.
      const url = new URL('../index.html', import.meta.url);
      url.searchParams.set('clock', Math.random().toString(36).slice(2));
      const response = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(8000) });
      const now = Date.parse(response.headers.get('Date'));
      if (!response.ok || !Number.isFinite(now)) throw new Error('Site time unavailable');
      const inSession = now >= sessionStartsAt && now < sessionEndsAt;
      if (inSession || now >= reopensAt) {
        if (inSession) closeSessionAfter(sessionEndsAt - now);
        title.textContent = 'Loading…';
        message.textContent = '';
        return;
      }
      const nextOpening = now < sessionStartsAt ? sessionStartsAt : reopensAt;
      delay = Math.min(nextOpening - now, 24 * 60 * 60 * 1000);
      message.textContent = `Racing reopens ${reopening}. Good luck on finals!`;
    } catch {
      message.textContent = `Racing reopens ${reopening}. Reconnect to check the time. This page retries automatically.`;
    }
    title.textContent = 'Pit stop for finals';
    await waitToRecheck(delay);
  }
}

export const finalsBreak = waitForReopening();
