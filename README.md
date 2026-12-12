# APEX GRAND PRIX

## Hallberg weekend test · December 11–13, 2026

Run this branch from your local copy of the repository. The published game uses the main branch.

```sh
git fetch origin
git switch codex/hallberg-weekend
git pull --ff-only origin codex/hallberg-weekend
python3 tools/dev/serve.py 8136
```

**C · Infield is the selected layout.** It adds 150 m before the Turn 8 hairpin, 50 m more than A and B. DRS opens on the exit of Turn 6. The links below start a dry F1 Time Trial.

| Drive | Lap | After the fast right-left |
| --- | --- | --- |
| [A · Chicane](http://127.0.0.1:8136/?auto=hallberg-a&mode=trial&vehicle=f1) | 4.804 km | Brake for a right-left chicane, then sweep left over the crest. |
| [B · West Loop](http://127.0.0.1:8136/?auto=hallberg-b&mode=trial&vehicle=f1) | 5.058 km | Take a sweeping right into a second hairpin. |
| [C · Infield](http://127.0.0.1:8136/?auto=hallberg-c&mode=trial&vehicle=f1&time=overcast) | 4.911 km | Link two medium bends, then brake for two tight turns. |

[Test the pits in a three-lap race on C](http://127.0.0.1:8136/?auto=hallberg-c&mode=race&vehicle=f1&time=overcast&laps=3&pits=required). When the pit window opens, stay left after Turn 14 and follow the blue arrows. Pit assist handles the stop. **Steer and accelerate from the green line under the pit exit sign.** Follow the white line to merge onto the straight.

Press the throttle to release the rolling start. Press **4** to repeat the approach from before Turn 4 or **3** to retry sector 3 just after the hairpin. You can also click the two buttons at the lower left. **R** still recovers the car nearby.

The timer restarts at the sector 3 line. Your split appears in the third sector box at the finish, where a full timed lap begins. The shortcuts and special starts apply only to solo Time Trials on A, B and C until midnight Eastern at the start of Monday, December 14. All three layouts stay available afterward.

[Fly over Hallberg C](http://127.0.0.1:8136/?auto=hallberg-c&inspect=overview&time=overcast) or choose **Bird’s eye** in the circuit picker or solo pause menu. Click the map to jump, drag to look, fly with **WASD** and change height with **Q/E**. Press **F** for the full circuit, **T** to look straight down and **Esc** to return. **Copy view** saves a link to the current camera angle.

Use the buttons below the map for [T5 · Slim](http://127.0.0.1:8136/?auto=hallberg-c&inspect=t5&time=overcast), [T13 · Wide](http://127.0.0.1:8136/?auto=hallberg-c&inspect=t13&time=overcast) and [T14 · Low](http://127.0.0.1:8136/?auto=hallberg-c&inspect=t14&time=overcast). In the car, try riding just the red and white strip first, then clipping the yellow shoulder. Listen in stereo for the front and rear tyres hitting it in turn.

## Game guide

A browser racing game with fictional teams and a mix of original and real-world circuits. Race F1, F2, hybrid prototypes, or a GT3 from Porsche, McLaren, Ferrari, or Aston Martin. Choose **My class only** or **Multi-class** on the grid menu. Mixed grids show both overall and in-class positions.

[Play Apex Grand Prix](https://thetechdude124.github.io/apex-gp/)

[Engine Lab](https://thetechdude124.github.io/apex-gp/sound/) has four new engine sounds per car in Round 3, including a [Porsche straight-cut gearbox comparison](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=porsche&cam=1&opt=2). Press **Start engine** and switch with **1–4**. Use **A** or **B** to compare the previous picks. Choose **Use in game** to save a sound for that car in this browser. [Local setup and listening controls](sound/README.md)

In **Play with friends**, new rooms start with **Each driver chooses**. The host can switch **Car class rule** to **Lock to host’s class**. A GT3 lock still lets drivers choose different GT3 makes.

Press W, the up arrow, or the controller trigger after lights-out to launch. A new throttle press while all five red lights are on earns a drive-through. An earlier press is free, even if held through the fifth light. Release and press again after lights-out to launch from a hold. Follow the blue pit-entry arrows by the end of lap three, or by the finish on a shorter race, to avoid disqualification. The penalty clears at pit exit. A required tyre change needs its own visit.

A/D or the arrow keys steer. S brakes. Space opens DRS on F1 and F2 in eligible zones. Shift deploys electric boost on F1 and hybrid prototypes. C changes camera and H opens the driving guide.

Choose low, balanced, or high downforce before a session. In **Advanced settings → Driving aids**, adjust differential openness from 0% (most stable) to 100% (most rotation).

Enter your driver name and choose a random or custom starting position. With Random weather selected, check the forecasts to include in the draw.

Imola follows the 4.909 km Grand Prix layout. The [mapped centerline](https://github.com/bacinger/f1-circuits/blob/master/circuits/it-1953.geojson) was refit against [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) and the [circuit plan](https://www.autodromoimola.it/wp-content/uploads/2025/04/mappaTracciatoAUTO.jpg). The [operator’s elevations](https://www.autodromoimola.it/downloads/Presentazione_MICE_Autodromo_2021_EN.pdf) guide the climb to Piratella and the descent into Acque Minerali. Timing and DRS follow the [2024 FIA map](https://www.fia.com/sites/default/files/decision-document/2024%20Imola%20Event%20-%20Circuit%20Map%20Imola%202024.pdf). The five kerb profiles and trackside details draw on [Piastri’s 2025 pole lap](https://www.formula1.com/en/latest/article/watch-ride-onboard-with-piastri-for-pole-position-at-the-emilia-romagna.7j1NXF0VV3DOa6JlLhg2Gy). Each tyre follows the raised kerb faces, including the yellow anti-cuts at Gresini. Widths, camber, bumps, kerb dimensions and scenery are hand-modelled estimates. Run the circuit checks with `node --test tests/imola.test.mjs`.

Spa-Francorchamps follows the 7.004 km 2025 Belgian Grand Prix course. Choose **Day** or **Night**. The road climbs from Eau Rouge through Raidillon, with 102 m of relief across the lap. The tyre model follows six kerb profiles and recessed gravel traps. The pit exit takes its own route inside La Source. [Spa survey and sources](src/sim/spa/README.md)

Circuit de Barcelona-Catalunya replaces the earlier Montmeló layout. The 4.657 km Spanish GP circuit has 14 turns, two DRS zones and the fast final sector. The track and tyre contact use the same pavement mesh. Existing Montmeló links still work. [Barcelona survey and sources](src/sim/barcelona/README.md)

Bahrain International Circuit uses a [mapped centerline](https://github.com/bacinger/f1-circuits/blob/master/circuits/bh-2002.geojson) scaled to the 5.412 km Sakhir Grand Prix layout. Choose **Day** or floodlit **Night**. The road widens under braking for Turn 1 and drops away through Turn 10. Each wheel follows the raised kerbs, and grip changes across the painted runoff, artificial turf, gravel and sand. The widths, banking, roughly 18 m of elevation change, bumps and trackside structures are hand-modelled estimates.

The Red Bull Ring at Spielberg follows the **2024 Austrian GP** layout. The 4.318 km lap climbs 65 m to the crest after Remus. The [FIA circuit map and event notes](https://www.fia.com/news/f1-2024-austrian-grand-prix-preview) set the sector splits, three DRS zones and gravel widths. ApexGP uses a single timing line for the start and finish. The pit entrance branches off after Turn 9 and the exit rejoins beyond Turn 1.

The [mapped centerline](https://github.com/bacinger/f1-circuits/blob/master/circuits/at-1969.geojson) was refitted using [basemap.at orthophotos](https://basemap.at/) (© basemap.at, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) and [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9). The [circuit operator’s specifications and footage](https://www.redbullring.com/en/track/red-bull-ring-f1-motogp-track/), [terrain tiles](https://registry.opendata.aws/terrain-tiles/) and [2024 pole lap onboard](https://www.formula1.com/en/video/onboard-max-verstappens-2024-pirelli-pole-position-award-lap-at-the-austrian-grand-prix.1803213321050954546) informed the reconstruction. Local slopes, cambers, bumps, kerb cross-sections and structures are estimates. Run `node --test tests/spielberg.test.mjs` to check tyre contact, boundaries, pit dividers and full dry and wet laps.

Silverstone Circuit follows the [2025 British Grand Prix](https://www.formula1.com/en/racing/2025/great-britain) layout over 5.891 km. The road climbs from Club to Maggots, then drops into the Vale braking zone after Stowe. The two DRS zones run along Wellington and Hangar straights. Each tyre follows the same kerb ribs and raised blocks visible from the cockpit. [Silverstone sources and modelling notes](src/render/silverstone/README.md)

Run locally with `python3 -m http.server 8000 --bind 127.0.0.1` from the repository and open [the local game](http://localhost:8000/). Run the simulation checks with `node --test tests/*.test.mjs` using Node 22.7 or newer.

Built with three.js ([MIT license](vendor/three/LICENSE)).
