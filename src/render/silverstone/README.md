# Silverstone GP

The reference event is the 2025 British Grand Prix. The [Formula 1 circuit map](https://www.formula1.com/en/racing/2025/great-britain) and [FIA event preview](https://www.fia.com/news/f1-2025-british-grand-prix-preview) establish corner numbering, sector and DRS locations, and changes to Abbey and Club. The right apex at Abbey has no kerb. Club retains its black and white kerb without the former raised red block.

## Measurements and estimates

- [Tomislav Bacinger’s centreline](https://github.com/bacinger/f1-circuits/blob/master/circuits/gb-1948.geojson) supplied the initial path. Its MIT notice is in [track_silverstone.js](../../sim/track_silverstone.js). The path was adjusted against the painted margins in [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer), then scaled after spline smoothing. Cloud obscures parts of Wellington and the National Straight. The finished lap measures 5,891 m to the nearest metre.
- Elevation and crossfall derive from the [Environment Agency composite terrain model](https://environment.data.gov.uk/dataset/13787b9a-26a4-4775-8523-806d13af58fc), 2022 edition, 1 m resolution, tile SP64se. Centre samples and paired samples 3–5 m to either side were filtered, then reduced to 50 m stations. In-game heights are relative to 144 m above Ordnance Datum. The pit apron uses a single slope. The resulting elevation range is about 11.3 m. Small bumps and local camber transitions are estimates.
- Contains Environment Agency information © Environment Agency and/or database right. Licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
- The aerial views and [Driver61’s annotated onboard frames](https://driver61.com/circuit-guide/silverstone-gp/) informed the corners and surrounding pavement. Kerb profiles, barrier positions, runoff depths, surface wear, vegetation and buildings are estimates. The [Wing photographs by Populous](https://populous.com/showcases/silverstone-circuit) and [Silverstone’s hotel photos](https://www.silverstone.co.uk/venue-hire/accommodation/hilton) informed the skyline. Temporary race branding uses in-game graphics.

## Editing and verification

The start of Hamilton Straight's grid is station zero, with positive lateral distance to the driver's left. The control line 134 m before the start is painted. ApexGP uses one timing reference at the start for lap counting, the grid and pit scripts.

Change the path, zones, pit controls and survey stations in [track_silverstone.js](../../sim/track_silverstone.js). [silverstone_surface.js](../../sim/silverstone_surface.js) builds both edges, the bump profile and the kerb rows. [road.js](road.js) uses those rows and the same triangle diagonals as the per-wheel contact sampler. [perimeter.js](perimeter.js) places the barrier faces at the collision limits. The pit entrance has its own road between Vale and the Wing.

Run `node --test tests/silverstone.test.mjs` from the repository root. The tests cover turn direction, scale, elevation, DRS, barrier clearance, tyre contact, a full pit stop and dry and wet AI laps. For a cockpit session, serve the repository and use `/?auto=silverstone&mode=trial&cam=1`. Append `&wet=1` for wet conditions or `&autopilot=1` to follow the AI.
