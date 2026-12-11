# Apex GP Engine Lab

Open [Engine Lab](https://thetechdude124.github.io/apex-gp/sound/) or choose **Engine Lab** beside **How to play** in the game menu.

For local listening, run `python3 tools/dev/serve.py 8123` from the repository root. Open [the local lab](http://127.0.0.1:8123/sound/) in a browser with AudioWorklet support. Use localhost or HTTPS so the browser can load the audio processor.

## Round 2

Press **1–4** for the new versions. **A** switches to the first pick from Round 1. **B** switches to the second pick where available. Press the same letter again to return to the numbered profile at the current RPM. The **Round 1** tab keeps the full original set, and links shared before Round 2 still play the same sounds.

| Car | A · Race default | B · Second pick |
| --- | --- | --- |
| F1 | 4 · Aston Martin airbox | 2 · Aston Martin Mercedes |
| F2 | 4 · Turbo inlet | 3 · Long headers |
| Prototype | 2 · Twin-turbo V6 | 3 · Twin-turbo V8 |
| Porsche | 4 · Endurance | 2 · Intake trumpets |
| McLaren | 3 · Long primaries | — |
| Ferrari | 3 · Split banks | — |
| Aston Martin GT3 | 4 · Endurance | 1 · Cross-plane V8 |

Use **1st** and **2nd** to rank new versions independently of what plays in races. Press a rank again to clear it. Open **Notes** for a copyable summary or export the review.

## Compare sounds

1. Pick one of the seven cars and press **Start engine**. Auto lap starts at idle, launches, runs through the gears and brakes.
2. Press **1–4** or select a profile to switch while the car keeps moving. **Hold RPM** lets you compare at a fixed speed and load. Try lifting the load slider after holding it at 100%.
3. **You drive** uses W / ↑ and S / ↓ for the throttle and brake. **Free rev** puts the car in neutral. Touch controls appear in both modes.
4. Press **C** to change the microphone, **M** to mute or **Space** to pause. Trackside follows a moving car through a fly-by. Restart returns Auto lap to the same standing start.
5. **Use in game** saves one choice per car. Load the game in the same browser on the same site and port to hear your choices. A bookmarked profile is saved. Clear it to return to the Round 1 winner for that car. Local choices and the hosted game have separate storage.

The address bar links to the current car, profile, microphone and mode. Sharing that link leaves the recipient’s game choices alone. **Notes** keeps comments per profile and can download a JSON review.

## What the profiles model

The sounds are original real-time syntheses. The original F1 profiles explore two engine characters from 2023–25, with a second take on each. The references for the hardware are the [Honda-powered Red Bull RB20](https://www.redbullracing.com/int-en/cars/rb20) and the [Mercedes-powered Aston Martin AMR24](https://www.astonmartinf1.com/en-GB/AMR24). Both rounds use turbo V6s with electric assist. Round 2 explores the two Aston Martin profiles.

The [2024 Formula Two car](https://www.fiaformula2.com/en/latest/article/on-the-cutting-edge-in-motorsport-tech-mecachromes-development-of-the-new-f2.7zJYXW0LlAlQy40XP5UMMB) uses a [3.4 L single-turbo Mecachrome V6](https://www.fiaformula2.com/en/information/the-championship-f2.ey1hQTCs7BVYMl34JLpxD). Its four profiles vary the exhaust, induction and turbo response. They all use the game’s 8,750 rpm limit.

The hybrid prototype’s second round focuses on the twin-turbo V6 and V8. Each GT3 retains its own layout across all four profiles. The game’s rev counter and the engine processor use the same crank speed.

## Development

- `src/sound/voices.js` defines both sets of profiles and the Round 1 rankings. The game uses the top pick unless the player saves a different profile.
- `src/sound/engine-worklet.js` generates the cylinder pulses, reflected waves in two exhaust pipes, intake, mechanical sounds, gearbox, electric motor and turbo. The game and lab both mix those channels through `src/sound/rig.js`.
- `sound/drive.js` exercises the engines with the game’s gear ratios, power, mass and drag. No race physics changes are needed.
- `sound/tools/renders.html` creates the static car art from the game models. Click a car to save its WebP into `sound/cars/`.

Run `node --test tests/sound.test.mjs tests/racing.test.mjs` on Node 22.7 or newer. To inspect a profile, open the [scripted-lap spectrogram](http://127.0.0.1:8123/sound/tools/measure.html?car=f1&opt=1&cam=COCKPIT&secs=15) or a [fixed-RPM spectrum](http://127.0.0.1:8123/sound/tools/measure.html?car=f2&opt=1&steady=7500,1,4). The option numbers match the keys in Round 2. Add `&round=1` to measure an original.
