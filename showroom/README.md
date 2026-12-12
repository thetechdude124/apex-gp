# Apex GP showroom · Round 6

Open **Showroom** from the game menu. For local development, run `python3 tools/dev/serve.py 8127` from the repository root and open [the showroom](http://127.0.0.1:8127/showroom/).

This round starts fresh with two cars. Each has four numbered candidates with different geometry. Start with [the Porsche from behind](http://127.0.0.1:8127/showroom/?car=porsche&design=1&round=6&view=quarter) or [the Aston Martin head-on](http://127.0.0.1:8127/showroom/?car=aston&design=1&round=6&view=front).

| Candidate | Porsche 911 RSR | Aston Martin Vantage GT3 |
| --- | --- | --- |
| 1 | Split 991-style lamps, high center outlet and four diffuser vanes | Paired projectors, recessed grille and continuous rear light bridge |
| 2 | Taller rear lip, larger diffuser and louvered hood ducts | Narrower grille, twin light guides and taller rear lip |
| 3 | Wider body, twin front dive planes and six diffuser vanes | Wider arches, braced wing mounts and six diffuser vanes |
| 4 | Longer tail, slim lamps and extended splitter | Slim headlights, lower wing and bronze trim |

## What is in the game

The game starts with the approved Round 5 cars. Porsche and Aston Martin are provisional. **Candidate 4 in Round 6 is a new design for both cars.** Browsing, starring and leaving feedback keep the race models unchanged.

| Car | Round 5 candidate |
| --- | --- |
| F1 | 3 |
| F2 | 2 |
| LMP1 | 3 |
| LMP2 | 2 |
| Porsche | 4 |
| McLaren | 3 |
| Ferrari | 2 |
| Aston Martin | 4 |

**Use in game** tries the current body on that car in the next session in this browser, with team colors and numbers. Click the flagged card and **In game · Clear** to return to the approved race model. The RSR is a visual study of a GTE car in the existing Porsche GT3 slot. These choices keep the same physics, class and sound.

## Reviewing a design

- Select a card or press **1–4**. Drag to orbit, scroll or pinch to zoom, and Shift-drag or right-drag to pan. Double-click to reset. With the viewer focused, the arrow keys rotate, **+** and **−** zoom and **Home** resets the view.
- **Rear ¾** shows how the lamps meet the fenders. **Floor** or **End** shows the underside. **Cockpit** and **Onboard** put the car on a fixed reference straight with mirrors. Drag to look around. Choose **¾** to return to the studio.
- Choose **Compare** for linked cameras. The first selector controls which car receives feedback. **Neutral paint** makes the profiles easier to compare. Try [Porsche 1 and 3 from the rear](http://127.0.0.1:8127/showroom/?car=porsche&design=1&compare=3&round=6&view=rear) or [Aston Martin 2 and 4 from the front](http://127.0.0.1:8127/showroom/?car=aston&design=2&compare=4&round=6&view=front).
- Open **Feedback**, choose **Like**, **Change** or **Note**, select an aspect and type a comment. **Pin on car** attaches it to the active model. Click **Add comment**. **View pin** restores the angle and location.
- Stars, local race choices, drafts and notes stay in the current browser for this host and port. **Export review** offers a short summary or a JSON file containing the camera positions and archived reviews. Old pins remain with their original bodies. Export before clearing browser data.

## References and construction

The [new body surfaces and assemblies](../src/render/designs/studies/) use the game's wheel, driver, glass and material systems. All eight meshes are built in code. The 3D listings below were reference material only.

- The RSR-19 proportions, exhausts ahead of the rear wheels and deep diffuser follow the [Porsche press information](https://newsroom.porsche.com/dam/jcr%3Acb514a9c-0ecb-4f43-86f3-9724cf2d2738/PI20190706e_The%20new%20911%20RSR.pdf). The separated lamps and center outlet follow the [launch photographs](https://www.topgear.com/car-news/motorsport/new-mid-engined-510bhp-porsche-911-rsr-has-arrived). The [911 RSR GTE model listing](https://sketchfab.com/3d-models/porsche-911-rsr-gte-2020-8ed2267ab5a745f695e4ea9bf0272712) gives another reference for the body.
- The Vantage uses [Aston Martin's GT3 description](https://www.astonmartin.com/en/our-world/news/2024/2/12/state-of-the-art-aston-martin-vantage-gt3-spearheads-new-era-in-top-flight-gt-racing) and [front, side and rear photographs](https://www.topgear.com/car-news/motorsport/youve-seen-new-aston-martin-vantage-now-check-out-its-gt3-cousin) for the grille returns, diagonal projectors and stepped tail. See also the [Vantage GT3 model listing](https://sketchfab.com/3d-models/aston-martin-vantage-gt3-fbd3494e950c40ecb536f1335296345d).

## Development

The [inspection sheet](http://127.0.0.1:8127/tools/dev/showroom_views.html) renders multiple angles, candidate pairs and driver views without changing any choices. Keep the [approved catalog](../src/render/designs/catalog.js) independent of the [active review catalog](../src/render/designs/studies/catalog.js). With the server running, regenerate the eight WebP previews using `python3 tools/dev/showroom_previews.py 8127`. Run `node --test tests/race-models.test.mjs tests/showroom.test.mjs` to check both sets of models and review storage.
