# Kerbstone GP Engine Lab

Open [Engine Lab](https://thetechdude124.github.io/apex-gp/sound/) or choose **Engine Lab** beside **How to play** in the game menu.

For local listening, run `python3 tools/dev/serve.py 8123` from the repository root. Open `http://127.0.0.1:8123/sound/` in a browser with AudioWorklet support. Use localhost or HTTPS so the browser can load the audio processor.

## Round 3

Start with the [Flintmere Quill Spa cockpit](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=porsche&cam=1&opt=4&mode=auto) and press **Start engine**. Switch between **Full mix**, **Gears only** and **Gears off** while the same lap plays. The gears are silent at a standstill and in Free rev. These listening controls only affect the lab.

| Flintmere Quill profile | What to listen for |
| --- | --- |
| 1 · Six-speed | The gear pitch drops on upshifts while the flat-six climbs back through the revs. |
| 2 · Sprint | The strongest whine under power, with a sharper top end. |
| 3 · Overrun | The whine comes forward on lift and under engine braking. |
| 4 · Quill onboard | Listen for the stereo flat-six opening up on throttle and the final drive climbing through the ignition cut. |

Press **1–4** for the original options or **5** for the Vesperweald and Rillstone onboards in Round 3, **A** for the first pick from the previous round and **B** for the second. Press the same letter again to return at the current RPM. Earlier rounds and links keep their sounds.

| Car | Race default (Round 3 unless marked) | A · Round 2 favorite | B · Round 2 runner-up |
| --- | --- | --- | --- |
| Cinderlark Redshift | 1 · Grand Formula | 3 · Customer V6 Long inlet | 2 · Customer V6 Paired pulses |
| Kitewake Cadet | 2 · Formula B | 3 · Cadet Long inlet | 4 · Cadet Overrun |
| Vesperweald Pike | 5 · Pike V8 onboard | 2 · V6 Endurance | 3 · V8 Low boost |
| LMP2 | 5 · Rillstone Dart onboard | 2 · V8 Endurance | 3 · V8 Low end |
| Ironthrush Toll | 4 · Toll onboard | 1 · Side pipes Pulse | 3 · Short primaries Attack |
| Flintmere Quill | 4 · Quill onboard | 4 · Long trumpets | 1 · Endurance Flat-six |
| Sablewick Swift | 1 · Sablewick Swift Onboard | 1 · Long primaries Pulse | 2 · Long primaries Bass |
| Emberfin Rondo | 4 · Emberfin Rondo Onboard | 1 · Split banks Pulse | 2 · Split banks Low growl |
| Alderrook Gale | 2 · Onboard | 2 · Endurance Long pipes | 4 · Cross-plane Torque |

Use **1st** and **2nd** to rank versions independently for each round. Press a rank again to clear it. Open **Notes** to copy the current round’s results or export all your reviews.

## Compare sounds

1. Pick a car and press **Start engine**. Auto lap starts at idle, launches, runs through the gears and brakes.
2. Press **1–4** (**1–5** for Round 3 LMP2) or select a profile to switch while the car keeps moving. **Hold RPM** lets you compare at a fixed speed and load. Try lifting the load slider after holding it at 100%.
3. **You drive** uses W / ↑ and S / ↓ for the throttle and brake. **Free rev** puts the car in neutral. Touch controls appear in both modes.
4. Press **C** to change the microphone, **M** to mute or **Space** to pause. Trackside follows a moving car through a fly-by. Restart returns Auto lap to the same standing start.
5. **Use in game** saves one choice per car. Load the game in the same browser on the same site and port to hear your choices. Clear a bookmark to return to the race default listed above. Local choices and the hosted game have separate storage.

The address bar links to the current car, profile, microphone and mode. Sharing that link leaves the recipient’s game choices alone. **Notes** keeps comments per profile and can download a JSON review.

## Audio source provenance and construction

The [Cinderlark Redshift](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=f1&cam=1&opt=1&mode=auto) uses Grand Formula. The [Kitewake Cadet](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=f2&cam=1&opt=2&mode=auto) uses Formula B. These are personal recordings supplied for the game. [Listen to the cleaned runs and inspect the loops](recordings/).

The game loads just six short FLAC loops per recorded profile. Each car follows its own RPM, throttle, ignition cuts and Doppler pitch. The gearbox stays on a separate channel. If loading or decoding fails, the same profile falls back to its synthesized engine.

## Historical sound banks

The remaining notes describe the earlier onboard banks removed in build 43. Their builders and reference descriptions are preserved for historical context. The other profiles use real-time synthesis.

The original F1 profiles explore two engine characters from 2023–25, with a second take on each. The references for the hardware are the [Honda-powered Red Bull RB20](https://www.redbullracing.com/int-en/cars/rb20) and the [Mercedes-powered Aston Martin AMR24](https://www.astonmartinf1.com/en-GB/AMR24). All rounds use turbo V6s with electric assist. The earlier synthesized variants remain available through their saved IDs.

The [2024 Formula Two car](https://www.fiaformula2.com/en/latest/article/on-the-cutting-edge-in-motorsport-tech-mecachromes-development-of-the-new-f2.7zJYXW0LlAlQy40XP5UMMB) uses a [3.4 L single-turbo Mecachrome V6](https://www.fiaformula2.com/en/information/the-championship-f2.ey1hQTCs7BVYMl34JLpxD). Its four profiles vary the exhaust, induction and turbo response. They all use the game’s 8,750 rpm limit.

The Cadillac pairs a seven-speed sequential gearbox with electric boost. Round 3 retains the four earlier prototype sounds alongside the new race default. All three LMP2 rounds use a naturally aspirated 4.2 L V8 with a six-speed sequential gearbox. Each GT3 retains its own layout across all four profiles. The Spa profile maps the recorded shift pitch to the game’s rev range.

Round 3 adds a reflected pressure wave from the exhaust collector and varies its response when power returns. The 911 RSR models a six-speed straight-cut transaxle with separate gear and final-drive tones. Each depends on wheel speed, load and the direction of torque. Gear tooth counts and housing resonances are approximations for the game.

## Ferrari SF21 onboard

[Round 3, option 1](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=f1&cam=1&opt=1&mode=auto) uses the supplied 489-second `f1.m4a`. There is no telemetry or confirmed chassis ID in the source. RPM and load are estimates. The game retains its existing 4,000–12,500 rpm range, ratios and simulation. The earlier `cu-sweep` selection still works.

The [builder](tools/build-sf21.py) follows the harmonic peaks in selected pull, part-load and lift passages. It resamples in crank angle, measures integer orders over eight cycles and subtracts the local inter-order floor. Only phase-aligned cycles are stored, with eight measured phase patterns for each of 15 RPM points and three loads. The game interpolates them on a continuous crank clock. This keeps the timing of speech, road impacts and kerbs out of the asset. Tyre contacts still come from `src/sound/contacts.js`. The transmission, pressure noise, shifts and spool are modeled separately. A clear low idle was unavailable, so the lowest measured spectrum is extended below about 6,000 rpm. High partial throttle blends the two load extremes above 11,640 rpm.

As the turbo spools up, it adds a little intake noise that follows the V6 firing pulses. A 3.6 kHz low-pass filter softens just that noise, preserving the recorded harmonics and gearbox sound. Run `node --test tests/sf21-sound.test.mjs` to test the mix for a 6 kHz whistle at both 44.1 and 48 kHz sample rates.

To rebuild locally, install NumPy and put FFmpeg on PATH. Run `python3 sound/tools/build-sf21.py /path/to/f1.m4a` with the untrimmed source, then bump `sf21Revision` in `src/sound/sf21-bank.js` when publishing a changed bank or processor. The original audio stays outside this repository. The worklet falls back to the existing V6 generator if the bank cannot load.

## Mercedes-AMG GT3 Evo onboard

Choose [Round 3, option 4](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=mercedes&cam=1&opt=4&mode=auto). Listen for the prominent 1.5 crank order at part load and the transaxle whine rising above it on a long pull. **Gears only** isolates the transaxle. **Gears off** leaves both engine channels.

The [bank builder](tools/build-amg.py) estimates crank speed from the first 158 seconds of the supplied stereo onboard. It follows a comb of harmonics every 10 ms, then resamples in crank angle. Six-cycle windows separate the repeating engine pressure from energy between the harmonics. Median power over multiple passes, a coherence gate and subtraction of the local noise floor prevent isolated road impacts from becoming repeating events.

The bank contains a shared stereo phase reference, 15 speeds from 2,400 to 7,600 rpm and separate power and overrun tables. The [worklet](../src/sound/amg-worklet.js) interpolates at the same crank angle across all four neighbours. Only the upper frequencies use regenerated texture. The transmission combines measured lines at 10.5 and 21 times crank speed with tones following road speed. Shift messages trigger engagement, and tyre contact drives the separate surface voice. The idle, unloaded extremes, engagement transients and exterior perspectives are modeled. RPM and gear are estimates from audio. No telemetry accompanied the recording.

The race downloads `assets/sound/mercedes.bin` only for this voice. A synthesised cross-plane V8 covers loading failures. To regenerate the bank from the local file, install FFmpeg, NumPy and SciPy and run the following commands from the repository root.

```sh
python3 sound/tools/build-amg.py /path/to/merc.m4a
node --test tests/amg-sound.test.mjs tests/surfaceSound.test.mjs
```

The sustained test measures ten seconds at each band and every adjacent midpoint at both sample rates and three throttle positions. It checks stereo peaks, full-band level and low-frequency level independently of the rest of the mix.

## Ferrari 296 GT3 onboard

[Round 3, option 4](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=ferrari&cam=1&opt=4&mode=auto) is the default for the 2,992 cc, 120° twin-turbo V6. Start in **Cockpit**. The scripted lap goes through a standing start, upshifts, braking, downshifts, coasting and a partial-throttle exit. Use **Gears only** to isolate the transmission. A saved selection for another profile still takes precedence.

The supplied stereo `ferrari.m4a` changes character around 156 seconds. The [extraction script](tools/build-296.py) uses 17 loaded and 12 trailing-throttle excerpts from the opening section. It tracks harmonic spacing every 5 ms and resamples into 720° cycles. Six firing pulses per cycle put the main firing order at 350 Hz around 7,000 rpm. The 15th harmonic of the same cycle reaches 875 Hz there. The falling and rising lines near 1.36, 2.72 and 4.09 kHz informed the separate speed-driven whine.

Loud outlier windows are discarded. Median order energy above the local background and interchannel phase guide the stereo reconstruction. The sidebands and engagement ticks are generated so no full-band snippets of the lap play back. The worklet blends adjacent pitches and loads in phase and varies the texture at whole-cycle offsets. The surface renderer handles kerbs independently. The stereo bank loads only for the onboard voice, with a synthesized V6 fallback if the download fails.

RPM, shift points and tooth counts are estimates from sound. The lowest clean lift and pull sections start near 4,270 and 4,730 rpm. Playback below them and above the last recorded bands uses the nearest spectrum. The tachometer spans the recorded upshifts near 7,900 rpm with an 8,160 rpm limit. Gear speeds and normalized power delivery are unchanged. Part throttle interpolates between the measured load states.

To rebuild `assets/sound/296.bin`, run `python3 sound/tools/build-296.py path/to/ferrari.m4a` with FFmpeg, SciPy and NumPy installed. The source recording is private. Run `node --test tests/ferrari-sound.test.mjs tests/surfaceSound.test.mjs` to check ten-second steady holds, texture repetition, shifts and actual kerb contacts.

## Dallara F2 2024 onboard

[Round 3, option 2](https://thetechdude124.github.io/apex-gp/sound/?car=f2&round=3&opt=2&cam=1&mode=auto) is the race default. It retains the saved `fb-punch` ID. Other selections still work. If the bank or processor fails to load, the game uses the V6 synthesizer.

The [builder](tools/build-f2.py) follows a weighted harmonic comb through clean parts of the supplied stereo `f2.m4a`. Six firings per 720 degrees put the main line at RPM divided by 20. It measures 96 harmonics in overlapping eight-cycle windows, subtracts the local noise floor and takes medians across nearby windows. A shared phase reference keeps the firing pulses aligned across all loads. Only periodic pressure data and variation components enter the bank. No timed excerpts, including shift recordings, enter playback.

The [worklet](../src/sound/f2-worklet.js) interpolates 11 coast, 8 light-load and 14 acceleration rows on one crank clock. It measures how much the engine cycles reinforce each other before blending, so a steady pedal does not produce a swell between bands. The weaker low orders vary in phase independently of the firing line. Wheel speed drives the six-speed gear whine. A shift event triggers the cut or blip and dog engagement. Tyre contact supplies kerb sounds through a separate [surface renderer](../src/sound/surface.js).

There is no pedal or gearbox telemetry in the supplied audio. The light-load estimate, effective gear mesh ratios and shift transients are approximations. The simulation idles at 3,000 rpm. The recorded idle is near 2,920 rpm and the highest clean acceleration windows are near 8,600 rpm. The processor interpolates between available measurements and follows the game to 8,750 rpm.

To regenerate `assets/sound/f2.bin` with FFmpeg, NumPy and SciPy installed, run `python3 sound/tools/build-f2.py path/to/f2.m4a`. Bump `f2Revision` when publishing a changed bank or processor. Run `node --test tests/f2-sound.test.mjs tests/surfaceSound.test.mjs` for the sustained RPM, transition and kerb checks.

## McLaren 720S GT3 EVO onboard

[Round 3, option 1](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=mclaren&cam=1&opt=1&mode=auto) uses the supplied stereo onboard. The player, nearby opponents and Engine Lab use the same [worklet](../src/sound/marlow-worklet.js). The car retains its internal ID `marlow`, profile key `long-beat`, ratios and 7,950 rpm limit. The previous V8 synthesizer remains available if the bank cannot load.

The [builder](tools/build-marlow.py) tracks a 720° cycle with 32 half-orders in overlapping 4,096-sample windows. It resamples ten pulls and ten lift passages against crank angle, measures the median energy at 148 orders over five-cycle windows and subtracts a local spectral noise estimate. The first strong pulse at 7,200 rpm is 240 Hz, with the eight-cylinder firing order at 480 Hz. The stereo cycles share phases across load and speed. The processor varies upper harmonics and synthesizes intake turbulence. There are no lap loops or recorded gear-change clips. The gear tone tracks engine speed and the higher whine follows road speed through a shift. Their ratios are estimates from the recording.

The clean windows span roughly 4,000–7,550 rpm. The end cycles extend in pitch to idle and the limiter. Part throttle blends the pull and coast maps. Exterior microphones use camera mixes of the onboard. Kerbs and other surfaces enter through live tyre contacts.

To rebuild the 246 kB bank from the untrimmed recording, install FFmpeg, NumPy and SciPy and run `python3 sound/tools/build-marlow.py /path/to/mclaren.m4a`. Run `node --test tests/marlow-sound.test.mjs tests/surfaceSound.test.mjs` for ten-second isolated holds, upshifts, downshifts and kerb contacts on the eleven road circuits and smooth apron contacts at Indianapolis.

## Cadillac V-Series.R

[Round 3, option 5](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=cadillac&cam=1&opt=5&mode=auto) uses a [5.5 L V8](https://www.24h-lemans.com/en/news/enjoy-a-lap-of-the-circuit-des-24-heures-du-mans-on-board-the-cadillac-v-series-r-57781). The onboard has two useful perspectives. The [builder](tools/build-cadillac.py) follows the 720° cycle in selected windows before and after the perspective change at 232.5 s. It rejects shifts and impacts, estimates energy between orders and measures 170 harmonics per channel. The bank stores a common phase reference, three loads and 22 crank speeds. The [worklet](../src/sound/cadillac-worklet.js) blends those cycles at a shared crank angle. It generates the varying high-frequency component, shift events and transmission tones separately. The race surface mixer supplies kerbs. The low-speed exhaust, exact rpm, pedal position and gear ratios are estimates.

To reproduce the bank, install FFmpeg, NumPy and SciPy. From the repository root run `python3 sound/tools/build-cadillac.py /path/to/prototype.m4a`. Increase `cadillacRevision` in [the loader](../src/sound/cadillac-bank.js) when changing the bank or processor. The source recording stays outside the game.

Run `node sound/tools/check-cadillac.mjs > holds.csv` for 215 ten-second holds. Each speed and midpoint runs at 0, 20, 40, 70 and 100 percent load. The checks measure peaks, variation in bass energy over four-cycle windows and recurring modulation of the high-frequency envelope. They use the engine processor alone at 48 kHz.

## ORECA 07 Gibson

[Round 3, option 5](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=oreca&cam=1&opt=5&mode=auto) is the race default. It has a separate ID so all twelve existing LMP2 choices still play. **Hold RPM** sweeps between overrun, part throttle and full power. Try 7,620 and 7,980 RPM to hear the second crank order give way to the higher harmonics. **Gears only** isolates the transmission.

The [builder](tools/build-gibson.py) follows the supplied 101.54-second stereo onboard. A 4,096-sample Hann window and 32 weighted half orders track the speed every 10 ms. In four-stroke terms one cycle is 720 degrees, so the strong fourth harmonic of that cycle is twice the crankshaft frequency. The eighth harmonic is the firing frequency of the V8. No telemetry came with the recording. Load assignments and gear engagement times are inferred.

Each clean span is resampled by crank angle. Eight-cycle windows provide the stereo phase and the energy of each engine order. The builder subtracts the estimated local floor and reconstructs the upper sidebands with fresh phases. The bank contains 16 power, six part-throttle and nine overrun spectra. It stores no timeline, shift clips or residual microphone track. Below the lowest sample and above the highest sample in each load range, the processor extends the nearest spectrum to the game's RPM. The six-speed whine, casing resonances, cuts and shift transients are modeled. The transmission ratios are approximations. The dry and wet contact sounds still come from the game's tyre positions.

Use Python with NumPy, SciPy and ffmpeg to rebuild from the original audio. Only the processed bank ships with the game.

```sh
python3 sound/tools/build-gibson.py /path/to/lmp2.m4a
GIBSON_REPORT=1 node --test tests/gibson-sound.test.mjs
```

The extended test holds each RPM band and midpoint for ten seconds, including the two load blends. It reports peak amplitude and the range of bass and full-band levels in dB over five-cycle windows. Bump `gibsonRevision` in [the loader](../src/sound/gibson-bank.js) whenever either the binary or processor changes. The procedural V8 backs up the onboard if either file fails to load.

## Porsche 911 RSR onboard

Round 3, option 4 uses the supplied [Le Mans Ultimate Porsche 911 GT3 R (LMGT3) gameplay at Spa](https://www.youtube.com/watch?v=VkwMZ-4gl6g). The visual reference is the RSR-19. The recording determines the sound. The game keeps its 8,500 rpm limiter, existing gear ratios and saved profile IDs.

The [bank builder](tools/build-falke.py) follows 32 harmonics of the engine cycle with a 4,096-sample Hann window. It takes nine acceleration and eight lift-off passages from the cockpit section, reduces the strongest transmission tones and aligns the engine harmonics before blending. It also extracts two short gear changes. [The audio processor](../src/sound/falke-worklet.js) varies speed with RPM and mixes the two banks with throttle. Whole-cycle jumps with a short crossfade break up repetition at constant RPM. The final drive follows wheel speed independently of engine revs.

The loops exclude the rumble near 53.6 seconds and the impact near 82.5 seconds. After aligning the recording to the crank, the builder reduces low-frequency sound between the engine harmonics by about 18 dB. This preserves the exhaust pulses and leaves the timing of kerb sounds to the four tyre contacts. The upshift and downshift clips bypass this filter.

Upshifts in the recording cluster near 78 cycles per second. At 80 cycles per second at the limiter, the game reaches that pitch just before shifting. The lowest clean lift-off passage is 44.81 cycles per second, about 4,760 game rpm. Low revs and idle use slower playback with slight speed variation. The source has no isolated idle.

The game fetches `assets/sound/falke.bin` only when this profile is used. If the bank or its processor fails to load, the previous synthesized flat-six remains available. To rebuild the derived audio from the original, untrimmed M4A, install FFmpeg, NumPy and SciPy, then run `python3 sound/tools/build-falke.py path/to/onboard.m4a`. The source recording is not required for playback.

## Aston Martin Vantage GT3 onboard

Choose [Round 3, option 2 in the cockpit](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=aston&cam=1&opt=2&mode=auto). Try the gearbox on its own and with the engine. Coasting brings out the two main whine lines. The game drives those lines from wheel speed and the shift cut from the actual gearchange. The former synthesized V8 remains the fallback if the bank or processor cannot load.

The [Vantage builder](tools/build-vantage.py) tracks 27 harmonics of the 720° cycle. It resamples clean pulls, part load and overrun into crank angle, measures six cycles at a time, then takes the median at each of twelve speeds. Each stereo waveform keeps the measured order amplitudes, pulse phase and microphone delay. The texture between lines uses new random phases. No recorded time segments or impacts play back. The coherent cycles share a phase reference across all loads and speeds. Paired sidebands introduce small variations in firing time. Only the generated variation changes playback offsets.

The original AAC file has no tachometer, pedal or wheel telemetry. The load groups and gearing are estimates. Below roughly 3,500 rpm the timbre extends the lowest clean cycles to idle. In the original pull starting around 120 seconds the 1.5, 4 and 5.5 crank orders are particularly strong. At 6,000 rpm those are 150, 400 and 550 Hz.

Rebuild with `python3 sound/tools/build-vantage.py /path/to/aston.m4a` using FFmpeg, NumPy and SciPy. Keep the recording outside the repository. Bump `vantageRevision` in `src/sound/vantage-bank.js` when changing the processor or bank. The [steady-state analyser](https://thetechdude124.github.io/apex-gp/sound/tools/measure.html?car=aston&opt=2&steady=6000,1,3&gearbox=off&secs=10) renders the game rig. Run `node --test tests/vantage-sound.test.mjs tests/surfaceSound.test.mjs` for ten-second holds, transition sweeps and separate wheel-contact checks.

## Development

- `src/sound/voices.js` defines all three rounds, their reference pairs and the race defaults.
- `src/sound/engine-worklet.js` generates the cylinder pulses, reflected waves in two exhaust pipes, intake, mechanical sounds, gearbox, electric motor and turbo. The game and lab both mix those channels through `src/sound/rig.js`.
- `sound/drive.js` exercises the engines with the game’s gear ratios, power, mass and drag. No race physics changes are needed.
- Engine Lab reuses the shared static previews in `showroom/previews/<id>-current.webp` (regenerate them with `python3 tools/dev/showroom_previews.py`, or inspect ad-hoc renders with `sound/tools/renders.html`).

Run `node --test tests/sound.test.mjs tests/audio-*.test.mjs tests/surfaceSound.test.mjs tests/racing.test.mjs` on Node 22.15 or newer. To inspect a profile, open the [scripted-lap spectrogram](https://thetechdude124.github.io/apex-gp/sound/tools/measure.html?car=porsche&opt=4&cam=COCKPIT&secs=22) or a [fixed-RPM spectrum](https://thetechdude124.github.io/apex-gp/sound/tools/measure.html?car=porsche&opt=4&steady=8075,1,4). The option numbers match the keys in Round 3. Add `&round=1` or `&round=2` to measure an earlier version.
