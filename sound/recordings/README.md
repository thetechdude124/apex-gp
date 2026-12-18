# Engine recordings

These clips come from the supplied `formula b.m4a` and `grand formula.m4a` recordings (kept outside the repository along with the full cleaned runs and unused one-shots). All files are mono at 48 kHz. Grand Formula is the default for the Cinderlark Redshift. Formula B is the default for the Kitewake Cadet. Existing Engine Lab bookmarks still take precedence.

## Loops

The [loops](loops/) are lossless 16-bit FLAC. Decode a loop once and repeat the entire buffer. Each engine has six loops at nominal reference pitches of 140, 180, 204, 228, 252 and 280 Hz. The pitch labels track an audible engine tone. There was no RPM telemetry.

The game maps each car’s rev limit to 280 Hz and scales pitch with RPM (`targetHz / referenceHz`), crossfading between the two nearest loops inside `src/sound/engine-worklet.js`. Each loop has been speed-adjusted to hold a steady pitch.
