// Small persistent preferences (driver profile, key bindings, view settings), kept in this
// browser only. Storage may be unavailable: everything falls back to the defaults.
// What is read back is untrusted: every page on this origin shares the storage, so anything in it
// can have been written by something else. Values are validated where they are read (options.js,
// bindings.js) and escaped with esc() wherever they are put into markup.
const KEY = 'apex.prefs.v1';
let data = {};
try { data = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { data = {}; }
if (!data || typeof data !== 'object' || Array.isArray(data)) data = {}; // (a string or a list here would make every set() throw)

export const prefs = {
  get(k, dflt) { return data[k] == null ? dflt : data[k]; }, // (a stored null reads as "not set": callers index into what they get)
  set(k, v) { data[k] = v; try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ } },
};

// text on its way into innerHTML or an attribute (clean text, the usual case, is returned as it is)
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => { s = String(s ?? ''); return /[&<>"']/.test(s) ? s.replace(/[&<>"']/g, (c) => ESC[c]) : s; };
// a colour as the colour inputs write it, or the fallback
export const hexColor = (v, dflt) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : dflt);
