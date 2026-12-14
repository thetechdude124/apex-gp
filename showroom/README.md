# Apex GP showroom

Choose a car in the game menu, then open **Showroom**. For local development, run `python3 tools/dev/serve.py 8127` from the repository root and open [the showroom](http://127.0.0.1:8127/showroom/).

## Compare models

Each tab opens the **Current** race model. Select **Previous** to see the earlier body, or **Compare** to move both cameras together. In comparison mode the selected model appears first, on the left or above. Click either version card to put it first for feedback. **Game** returns to the same vehicle, always using the current body.

| Car | Current | Previous |
| --- | --- | --- |
| F1 and F2 | Approved open-wheel cars | December 8, 2026 |
| LMP1 | LMP1 Hybrid | December 8 Hybrid predecessor |
| LMP2 | LMP2 V8 | December 8 Hybrid predecessor |
| Porsche 911 RSR | 911 RSR-19 | December 8 911 GT3 R |
| McLaren, Ferrari and Aston Martin | 720S GT3, 296 GT3 and Vantage GT3 | December 8 versions of each car |

All four finishes share the RSR-19 body. The race model adds a [full-width rear light bar](http://127.0.0.1:8127/showroom/?car=porsche&view=lights), a [stepped splitter with twin dive planes](http://127.0.0.1:8127/showroom/?car=porsche&view=splitter) and a [five-channel rear diffuser](http://127.0.0.1:8127/showroom/?car=porsche&view=diffuser).

The historical models use the geometry from `22e19f4` with studio lighting and coordinated paint. LMP1 and LMP2 joined the game on December 11. Both use the earlier Hybrid prototype for comparison.

## Controls and feedback

- Press **1** for Current or **2** for Previous. Drag to orbit, scroll or pinch to zoom, and Shift-drag or right-drag to pan. Double-click to reset. With the viewer focused, the arrow keys rotate, **+** and **−** zoom and **Home** resets the view.
- **Floor** or **End** shows the underside. **Cockpit** and **Onboard** put the car on a reference straight with working mirrors. Drag to look around. Choose **¾** to return to the studio.
- Choose **Close-ups** to inspect a part. Try the [Porsche lights](http://127.0.0.1:8127/showroom/?car=porsche&view=headlamp) or the [F1 front wing](http://127.0.0.1:8127/showroom/?car=f1&view=splitter&compare=1). **Neutral paint** makes it easier to compare surfaces.
- Open **Feedback**, choose **Like**, **Change** or **Note** and select an aspect. **Pin on car** attaches a comment to the active model. **View pin** restores the camera and location.
- Notes, drafts and livery choices stay in the current browser for this host and port. The Porsche keeps a draft per finish. **Export** offers a summary and a JSON file containing camera positions and earlier reviews. Old pins stay with their original surfaces.

## References and construction

The [new body surfaces and assemblies](../src/render/designs/studies/) use the game's wheel, driver, glass and material systems. The meshes are built in code. The 3D listings below were reference material only.

- The [Porsche technical overview](https://newsroom.porsche.com/en_AU/motorsports/media-guide/race-cars/porsche-911-rsr.html) and [RSR-19 launch photos](https://www.carthrottle.com/news/latest-mid-engined-porsche-911-rsr-here-42-flat-six) guided the dimensions, side exits, lamp recesses and swan-neck wing supports.
- The [2019 clay model views](https://www.turbosquid.com/3d-models/3d-porsche-911-rsr-2019-gt3-gtlm-2014928), [2017 RSR model](https://www.renderhub.com/jdaniel-92/porsche-911-rsr-2017) and [RSR livery renders](https://www.behance.net/gallery/83247509/%282019%29-Porsche-911-RSR-green-livery-package) helped compare the rear shoulders, diffuser steps, exhaust positions and lit lenses.
- The Vantage uses [Aston Martin's GT3 overview](https://www.astonmartin.com/en/our-world/news/2024/2/12/state-of-the-art-aston-martin-vantage-gt3-spearheads-new-era-in-top-flight-gt-racing), [rear and side photographs](https://www.autoevolution.com/news/new-aston-martin-vantage-gt3-flaunts-revised-aero-package-suspension-electronics-229154.html) and [3D model views](https://www.renderhub.com/squir/aston-martin-vantage-gt3-2023) for the light bridge, side channels and outer diffuser returns.

## Development

The [showroom catalog](catalog.js) maps the [game lineup](../src/sim/vehicles.js) to dated comparisons. The [game catalog](../src/render/designs/catalog.js) selects the active geometry. The [inspection sheet](http://127.0.0.1:8127/tools/dev/showroom_views.html) renders multiple angles and version pairs. With the server running, regenerate the body previews and alternate Porsche liveries using `python3 tools/dev/showroom_previews.py 8127`. Run `node --test tests/race-models.test.mjs tests/showroom.test.mjs` to check the models, previews and review storage.
