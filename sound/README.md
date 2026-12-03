# Engine sound showroom

A review page for the engine sounds. The synth itself lives in `src/sound/` and the game uses it too: the voice each car plays in the game is the `PICKS` table at the bottom of `src/sound/voices.js`. This folder is only the page for comparing options.

## Open it

From the repository root:

    python3 tools/dev/serve.py 8123

Then open http://127.0.0.1:8123/sound/ and press **Start engine**. Use headphones or real speakers: laptop speakers cannot reproduce anything below about 200 Hz, which is where the V8s live.

## Review

Each car has a tab. The first card is what the game plays today; below it are three or four candidates.

1. Pick a car, then switch between options with the number keys. The car keeps driving, so you hear the same moment of the lap in each.
2. Change where you listen from with **C** or the buttons: T-cam (roof cam on the GT cars), cockpit, chase, far chase, trackside. Trackside is a fly-by, with Doppler.
3. **Auto lap** drives a standing start, straights and braking zones. **You drive** gives you the throttle (W or up) and the brake (S or down). **Free rev** puts it in neutral.
4. Press **Pick this one** on the best option for each car and write what is wrong with it in the notes box.
5. Type your name and press **Export review**. Send the file back.

## How the sounds are made

Nothing is a recording. `src/sound/engine-worklet.js` computes each engine sample by sample from its layout:

- every cylinder fires in its real order and throws a pressure pulse into its own bank's exhaust;
- each bank's pipe rings at fixed frequencies set by its length, so the note sweeps through resonances as the revs climb;
- a turbo, where the engine has one, smooths the pulses and adds its own whistle, rush of air and blow-off or flutter;
- off the throttle the pipe pops and crackles, or (blown diffuser options) the engine keeps firing late with cylinders dropped;
- the gearbox whine is the tooth-mesh frequency of the engaged gear plus the final drive, cut up by the engine's own firing pulses.

Exhaust, intake, mechanical noise, transmission and turbo leave on separate channels. `src/sound/rig.js` mixes them differently for each camera (helmet, cabin, behind the car, trackside) and adds wind, wing and floor noise that follow speed and DRS.

`src/sound/voices.js` holds the options: one block of numbers per voice. `drive.js` is the straight-line car used to exercise them, built from the game's own gear ratios, power and mass.

## Measuring

    http://127.0.0.1:8123/sound/tools/measure.html?car=porsche&opt=1&cam=COCKPIT&secs=20
    http://127.0.0.1:8123/sound/tools/measure.html?car=porsche&opt=1&steady=7500,1,4

The first draws a spectrogram of the scripted lap. The second holds revs, throttle and gear and reports the level of every engine order, which is how to check a voice against its firing order (a six should peak at the 3rd order, an eight at the 4th).
