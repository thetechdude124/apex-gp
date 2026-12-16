# Engine recordings

These clips come from the supplied `formula b.m4a` and `grand formula.m4a` recordings. All files are mono at 48 kHz. Grand Formula is the default for the Cinderlark Redshift. Formula B is the default for the Kitewake Cadet. Existing Engine Lab bookmarks still take precedence.

| Clean run | Length | Start in the decoded source |
| --- | --- | --- |
| [Formula B](formula-b.ogg) | 17m 31.03s | 0s |
| [Grand Formula](grand-formula.ogg) | 8m 00.63s | 90s |

The Ogg Opus files preserve the timing of the driving sequences. The cleanup follows the changing engine pitch, attenuates sound between harmonics and softens sharp handling noises. The windiest straights in Formula B sound more tonal because the gusts masked some exhaust detail.

## Short samples

The [loops](loops/) and [one-shots](one-shots/) are lossless 16-bit FLAC. Decode a loop once and repeat the entire buffer. Each engine has six loops at nominal reference pitches of 140, 180, 204, 228, 252 and 280 Hz. The pitch labels track an audible engine tone. There was no RPM telemetry.

The game maps each car’s rev limit to 280 Hz and scales pitch with RPM. It uses `playbackRate = targetHz / referenceHz` and crossfades between the two nearest loops. Only the loops have been speed-adjusted to hold a steady pitch. The three pass-bys and the short Formula B idle have fades and play once.
