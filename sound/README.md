# Apex GP Engine Lab

Open [Engine Lab](https://thetechdude124.github.io/apex-gp/sound/) or choose **Engine Lab** beside **How to play** in the game menu.

For local listening, run `python3 tools/dev/serve.py 8123` from the repository root. Open [the local lab](http://127.0.0.1:8123/sound/) in a browser with AudioWorklet support. Use localhost or HTTPS so the browser can load the audio processor.

## Compare sounds

1. Pick one of the seven cars and press **Start engine**. Auto lap starts at idle, launches, runs through the gears and brakes.
2. Press **1–4** or select a profile to switch while the car keeps moving. **Hold RPM** lets you compare at a fixed speed and load. Try lifting the load slider after holding it at 100%.
3. **You drive** uses W / ↑ and S / ↓ for the throttle and brake. **Free rev** puts the car in neutral. Touch controls appear in both modes.
4. Press **C** to change the microphone, **M** to mute or **Space** to pause. Trackside follows a moving car through a fly-by. Restart returns Auto lap to the same standing start.
5. **Use in game** saves one choice per car. Load the game in the same browser on the same site and port to hear your choices. A bookmarked profile is saved. Clear it to return to the first profile. Local choices and the hosted game have separate storage.

The address bar links to the current car, profile, microphone and mode. Sharing that link leaves the recipient’s game choices alone. **Notes** keeps comments per profile and can download a JSON review.

## What the profiles model

The sounds are original real-time syntheses. The F1 profiles explore two engine characters from 2023–25, with a second take on each. The references for the hardware are the [Honda-powered Red Bull RB20](https://www.redbullracing.com/int-en/cars/rb20) and the [Mercedes-powered Aston Martin AMR24](https://www.astonmartinf1.com/en-GB/AMR24). All four use a turbo V6 with electric assist. The default is the first Red Bull-inspired profile.

The [2024 Formula Two car](https://www.fiaformula2.com/en/latest/article/on-the-cutting-edge-in-motorsport-tech-mecachromes-development-of-the-new-f2.7zJYXW0LlAlQy40XP5UMMB) uses a [3.4 L single-turbo Mecachrome V6](https://www.fiaformula2.com/en/information/the-championship-f2.ey1hQTCs7BVYMl34JLpxD). Its four profiles vary the exhaust, induction and turbo response. They all use the game’s 8,750 rpm limit.

The hybrid prototype offers four different engine layouts. Each GT3 retains its own layout across all four profiles. The game’s rev counter and the engine processor use the same crank speed.

## Development

- `src/sound/voices.js` defines the four profiles for each vehicle. The first is the default.
- `src/sound/engine-worklet.js` generates the cylinder pulses, reflected waves in two exhaust pipes, intake, mechanical sounds, gearbox, electric motor and turbo. The game and lab both mix those channels through `src/sound/rig.js`.
- `sound/drive.js` exercises the engines with the game’s gear ratios, power, mass and drag. No race physics changes are needed.
- `sound/tools/renders.html` creates the static car art from the game models. Click a car to save its WebP into `sound/cars/`.

Run `node --test tests/sound.test.mjs tests/racing.test.mjs` on Node 22.7 or newer. To inspect a profile, open the [scripted-lap spectrogram](http://127.0.0.1:8123/sound/tools/measure.html?car=f1&opt=1&cam=COCKPIT&secs=15) or a [fixed-RPM spectrum](http://127.0.0.1:8123/sound/tools/measure.html?car=f2&opt=1&steady=7500,1,4). The option numbers match the keys on the listening page.
