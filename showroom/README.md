# Apex GP showroom

Choose a car in the game menu, then open **Showroom**. For local development, run `python3 tools/dev/serve.py 8127` from the repository root and open [the showroom](http://127.0.0.1:8127/showroom/).

## Compare models

Each tab opens the **Current** race model. On cars with a model history, select **Previous** to see the earlier body, or **Compare** to move both cameras together. In comparison mode the selected model appears first, on the left or above. Click either version card to put it first for feedback. **Game** returns to the same vehicle, always using the current body.

| Car | Current | Previous |
| --- | --- | --- |
| F1 | 2021 Ferrari SF21 | December 8 Formula A |
| Formula 2 | Dallara F2 2024 | December 8 Formula B |
| LMP1 | LMP1 Hybrid | December 8 Hybrid predecessor |
| LMP2 | ORECA 07 Gibson | December 8 Hybrid predecessor |
| [Mercedes-AMG GT3 Evo](https://thetechdude124.github.io/apex-gp/showroom/?car=mercedes) | C190, 2020 evolution | First release |
| Porsche 911 RSR | 911 RSR-19 | December 8 911 GT3 R |
| Ferrari 296 GT3 | 2023 competition car | December 8 mid-engine GT |
| McLaren | 720S GT3 EVO | December 8 GT |
| Aston Martin | 2024 Vantage GT3 | December 8 GT |

The Mercedes-AMG has four finishes with a shared aerodynamic package. Choose **Use livery** to save your selection independently of the other cars. The orange launch design has extra lamps for endurance racing. Silver, black and white are alternative game liveries.

The [AMG model](../src/render/designs/amg/body.js) follows the [Mercedes-AMG customer racing photos](https://www.mercedes-amg.com/en/mercedes-amg-gt3) and [2020 launch gallery](https://www.netcarshow.com/mercedes-benz/2020-amg_gt3/). The [technical brochure](https://www.mercedes-amg.com/media/files/e64bc3b65b061813a1b8754734dce54aa0a9ff63.pdf) lists a 4,746 × 2,049 × 1,238 mm envelope, 325/680-18 front and 325/705-18 rear tyres, and 390/355 mm brake discs. The hand-built surfaces use metres and a 2,630 mm wheelbase. The lamp internals, ducts, cockpit layout and wing sections are estimates from photographs.

The [296 GT3](http://127.0.0.1:8127/showroom/?car=ferrari) opens in Rosso Corsa. Use the swatches to try Giallo Modena, Blu Tour de France and Bianco Italia on the same body. Press **Use livery** to choose the finish for races. Mercedes-AMG, Ferrari, McLaren and Porsche selections are independent. Custom team colors take priority.

The [720S GT3 EVO](http://127.0.0.1:8127/showroom/?car=mclaren&livery=2) comes in four finishes. The default uses the papaya and carbon split from the launch car with number 59. Inspect the [headlamp recesses](http://127.0.0.1:8127/showroom/?car=mclaren&view=headlamp), [rear lighting and exhaust](http://127.0.0.1:8127/showroom/?car=mclaren&view=lights) and [swan-neck wing](http://127.0.0.1:8127/showroom/?car=mclaren&view=wing).

The [ORECA 07](http://127.0.0.1:8127/showroom/?car=oreca) opens in sun yellow and green. Its four race finishes share a body and have a separate livery preference.

All four Porsche finishes share the RSR-19 body. The race model adds a [full-width rear light bar](http://127.0.0.1:8127/showroom/?car=porsche&view=lights), a [stepped splitter with twin dive planes](http://127.0.0.1:8127/showroom/?car=porsche&view=splitter) and a [five-channel rear diffuser](http://127.0.0.1:8127/showroom/?car=porsche&view=diffuser).

The historical models use the geometry from `22e19f4` with studio lighting and coordinated paint. LMP1 and LMP2 joined the game on December 11. Both use the earlier Hybrid prototype for comparison.

## Dallara F2 2024

The [Monza launch specification and photographs](https://www.fiaformula2.com/Latest/6L7YrcVR1WQ7QCY5HPKW7r/fia-formula-2-next-generation-car-breaks-cover-in-monza) give a 5,284 mm length, 1,900 mm width, 1,097 mm height including the camera and a 3,135 mm wheelbase. The [series technical page](https://www.fiaformula2.com/en/information/the-car-and-engine-f2.14LCsEEMG9yyx5DkhcN1J8) lists the length as 5,285 mm. The rendered car follows the launch figure. The existing 3,130 mm simulation wheelbase, handling parameters, replay data and multiplayer vehicle key `formB` stay unchanged.

The [body](../src/render/designs/f2.js) and [wings and floor](../src/render/designs/f2-aero.js) use hand-fitted sections. Lukas Raich’s [side view](https://commons.wikimedia.org/wiki/File:FIA_F2_Austria_2024_Nr._10_Bortoleto_%28side%29.jpg) and [front three-quarter view](https://commons.wikimedia.org/wiki/File:FIA_F2_Austria_2024_Nr._10_Bortoleto.jpg) of Gabriel Bortoleto in Austria informed the radiator openings, nose, fin and wheel proportions. The internal tunnels and suspension pickups are estimates. The 18-inch O.Z. rims use the series widths of 12 and 13.7 inches. Team paint, driver numbers and tyre compounds remain dynamic.

The car has a halo, exposed wheels and a single rear rain light. The game retains its night lighting for visibility on dark circuits. Inspect the [front wing](http://127.0.0.1:8127/showroom/?car=f2&view=splitter), [diffuser](http://127.0.0.1:8127/showroom/?car=f2&view=diffuser) and [cockpit](http://127.0.0.1:8127/showroom/?car=f2&view=cockpit). Review exports keep pins from the retired body in the previous round.

## Controls and feedback

- Press **1** for Current or **2** for Previous. Drag to orbit, scroll or pinch to zoom, and Shift-drag or right-drag to pan. Double-click to reset. With the viewer focused, the arrow keys rotate, **+** and **−** zoom and **Home** resets the view.
- **Floor** or **End** shows the underside. **Cockpit** and **Onboard** put the car on a reference straight with working mirrors. Drag to look around. Choose **¾** to return to the studio.
- Choose **Close-ups** to inspect a part. Try the [Porsche lights](http://127.0.0.1:8127/showroom/?car=porsche&view=headlamp) or the [F1 front wing](http://127.0.0.1:8127/showroom/?car=f1&view=splitter&compare=1). **Neutral paint** makes it easier to compare surfaces.
- Open **Feedback**, choose **Like**, **Change** or **Note** and select an aspect. **Pin on car** attaches a comment to the active model. **View pin** restores the camera and location.
- Notes, drafts and livery choices stay in the current browser for this host and port. The ORECA and all five GTs each keep a draft per finish. **Export** offers a summary and a JSON file containing camera positions and earlier reviews. Old pins stay with their original surfaces.

## References and construction

The [new body surfaces and assemblies](../src/render/designs/studies/) use the game's wheel, driver, glass and material systems. The meshes are built in code. The 3D listings below were reference material only.

- The [SF21 launch gallery](https://www.formula1.com/en/latest/article/rapid-reaction-ferraris-two-pronged-attack-to-get-back-on-the-pace-with-the.3pGKdZUx6RL0gK8FFszkIr), [Bahrain race photos](https://www.formula1.com/en/latest/article/what-the-teams-said-race-day-in-bahrain-2021.2UUM5Z3u52CJvOGEYxmVGx) and [Ferrari's aero changes](https://www.formula1.com/en/latest/article/tech-tuesday-how-ferrari-cleverly-re-engineered-their-mediocre-2020-car-into.2PlKyThEmHYjLqwfvCVvXM) guided the thumb nose, cape, bargeboards, narrow rear bodywork and 2021 wings. The [published tyre sizes](https://www.ultimatecarpage.com/spec/8098/Ferrari-SF21.html) are 305/670-13 front and 405/670-13 rear. The model is 2.00 m wide and 5.64 m long. Panel stations are estimates scaled to the game's existing 3.60 m wheelbase. The SF21 uses a central rain light and two vertical wing lights. Unlit circuits retain the game's visibility lighting.
- The [Ferrari factory specifications and photographs](https://www.ferrari.com/en-EN/competizioni-gt/296-gt3) show the original 296 GT3 introduced for 2023. The [side elevation](https://ferrari.scene7.com/is/image/ferrari/62e285211321c5759c6caac4-296gt3_dynamics-desk-hotspot-new?wid=1600), [rear](https://ferrari.scene7.com/is/image/ferrari/62e24b1c6f23380616382d9f-296gt3_design-focus-2?wid=1600), [cockpit](https://ferrari.scene7.com/is/image/ferrari/638f97e028cbda0022ed7428-296gt3_interni_intro_desktop_v02?wid=1600) and [race photographs](https://commons.wikimedia.org/wiki/Category:Ferrari_296_GT3) guided the [body and cockpit](../src/render/designs/296/). The visual wheelbase is 2,660 mm, the tracks are 1,726 and 1,710 mm and the nominal tyre diameters are 680 and 710 mm. Body width targets 2,050 mm without mirrors. Curves, overhangs, the badges and the control layout are drawn by eye. The three numbered race designs are original color schemes. The simulation retains the existing GT balance, mass and 2.71 m handling wheelbase.
- McLaren’s [GT3 specification sheet](https://cms-assets-production.mclaren.com/716/McLaren-720S-GT3---Product-1.pdf) gives the base length of 4,664 mm, width of 2,040 mm, wheelbase of 2,696 mm and tracks of 1,745 and 1,716 mm. The wing, mirrors, endplates and diffuser extend outside the body dimensions. The [2023 EVO](https://www.mclaren.com/cars/gl_en/customer-racing/models-customer/720s-gt3-evo), [launch film](https://cms-assets-production.mclaren.com/6869/mclaren-gt3evo-hero-desktop.webm), [front](https://commons.wikimedia.org/wiki/File:McLaren_720S_GT3_Evo.jpg) and [Le Mans side view](https://commons.wikimedia.org/wiki/File:2025_24_Hours_of_Le_Mans_%2854917543059%29.jpg) informed the surfaces, roof height and aero. The team colours and graphics are game liveries.
- The [ORECA 07 model](../src/render/designs/oreca/) represents the 2017-generation closed LMP2 in ELMS circuit trim. [Specifications](https://en.wikipedia.org/wiki/Oreca_07) give a 4,745 × 1,895 × 1,045 mm body, 3,005 mm wheelbase, 1,570 mm front track and 1,550 mm rear track. The roof camera projects above the body. The visual axles use these measurements while the physics keeps the original rounded handling parameters.
- [Inter Europol at Barcelona](https://commons.wikimedia.org/wiki/File:Inter_Europol_LMP2_43.jpg) and the [side view](https://commons.wikimedia.org/wiki/File:Inter_Europol_LMP2_34.jpg) guided the fender openings, canopy and stance. [United Autosports at Portimão](https://commons.wikimedia.org/wiki/File:2022_4_Hours_of_Portim%C3%A3o_-_United_Autosports_Oreca_07.jpg) shows the stepped lights, dive planes and raised splitter. [ERA Motorsport](https://commons.wikimedia.org/wiki/File:DSC9389_%2852400993910%29.jpg) shows the central wing support, body exits, low lamp boxes and diffuser. The contours, cockpit fittings and four color schemes are interpretations. No photograph is part of the model.
- The [Porsche technical overview](https://newsroom.porsche.com/en_AU/motorsports/media-guide/race-cars/porsche-911-rsr.html) and [RSR-19 launch photos](https://www.carthrottle.com/news/latest-mid-engined-porsche-911-rsr-here-42-flat-six) guided the dimensions, side exits, lamp recesses and swan-neck wing supports.
- The [2019 clay model views](https://www.turbosquid.com/3d-models/3d-porsche-911-rsr-2019-gt3-gtlm-2014928), [2017 RSR model](https://www.renderhub.com/jdaniel-92/porsche-911-rsr-2017) and [RSR livery renders](https://www.behance.net/gallery/83247509/%282019%29-Porsche-911-RSR-green-livery-package) helped compare the rear shoulders, diffuser steps, exhaust positions and lit lenses.
- The [2024 Vantage GT3](https://www.astonmartin.com/en/our-world/news/2024/2/12/state-of-the-art-aston-martin-vantage-gt3-spearheads-new-era-in-top-flight-gt-racing) has the new clamshell, the shorter splitter, louvred front arches and a rear transaxle. The [factory gallery](https://media.astonmartin.com/state-of-the-art-aston-martin-vantage-gt3-spearheads-new-era-in-top-flight-gt-racing/?lang=eng) shows the lighting, side exit, wing, driver controls and launch colours. The [Spa winning car](https://www.astonmartin.com/en/our-world/brand-stories/aston-martin-vantage-gt3-24-hours-spa) provides additional racing views.
- The [Vantage road car dimensions](https://www.astonmartin.com/en/models/vantage-coupe) give a 2,705 mm wheelbase and 925 / 865 mm front and rear overhangs. The visible axles use that wheelbase. The race clamshell, beam, roof and aero profiles are estimates scaled from the photographs. The original simulation retains its 2.71 m wheelbase, suspension and contact points.

[Factory colours](http://127.0.0.1:8127/showroom/?car=aston&livery=3) use Aston Martin green with lime trim. Silver, carbon and Spa green are alternate game finishes on the same body. Choose **Use livery** to save a finish for races. Each other GT keeps its own setting. Custom driver colours still take priority.

## Development

The [showroom catalog](catalog.js) maps the [game lineup](../src/sim/vehicles.js) to dated comparisons. The [game catalog](../src/render/designs/catalog.js) selects the active geometry. The [inspection sheet](http://127.0.0.1:8127/tools/dev/showroom_views.html) renders multiple angles and version pairs. With the server running, regenerate the body previews and alternate liveries for the ORECA and all five GTs using `python3 tools/dev/showroom_previews.py 8127`. Run `node --test tests/race-models.test.mjs tests/showroom.test.mjs` to check the models, previews and review storage.
