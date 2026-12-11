# Circuit de Spa-Francorchamps

The 2025 Belgian Grand Prix survey starts on the Bus Stop approach. The [game adapter](../track_spa.js) puts the start at 560 m and converts positive right offsets to positive left. [Kerbs and gravel beds](spaSurface.js) share their profiles and triangle diagonals with the [renderer](../../render/spa/road.js). The [separate exit](spaExit.js) passes inside La Source before merging on the descent. The venue uses the game’s pit building, grandstand kit and endurance lighting.

Run `node --test tests/spa.test.mjs tests/racing.test.mjs` from the repository root to check dry and wet laps, timing, wall clearance, wheel contact and the pit route.

## Reference material

- The [FIA event map](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf) and [media kit](https://www.fia.com/sites/default/files/media_kit_-_2025_belgian_grand_prix.pdf) establish the lap distance, turn order, sector and DRS offsets. The [race director’s notes](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_race_directors_event_notes_v3.pdf) identify work at Turns 1, 2, 3 and 15.
- [Esri World Imagery](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) provided the satellite overview. [SPW spring 2025 orthophotos](https://geoservices.wallonie.be/arcgis/rest/services/IMAGERIE/ORTHO_2025_PRINTEMPS/MapServer) provided the close view of the edge lines, pavement changes, gravel, wall lines, pit turn and building footprints. [Circuit photography](https://www.spa-francorchamps.be/en/the-circuit) supplied oblique views. The published [Driver61 onboard frames](https://driver61.com/circuit-guide/spa/) show approach sightlines and compressions. They predate the recent changes, so the 2025 imagery takes precedence for runoff and buildings.
- [Service public de Wallonie, Relief de la Wallonie, MNT 2021–2022](https://geoportail.wallonie.be/catalogue/e257f5df-6c96-4118-b4d2-1e63e955df53.html) supplied terrain heights. The grid spacing is 50 cm. The checked-in survey stores smoothed, resampled measurements in metres relative to 417 m.
- The [TUMFTM racetrack database](https://github.com/TUMFTM/racetrack-database) (Technical University of Munich, LGPL-3.0) supplied the original reference normals. The modified survey is in [spaLine.js](spaLine.js). The modified centreline data retain the [LGPL v3](LGPL-3.0.txt), incorporating [GPL v3](GPL-3.0.txt).

## Registration and timing

Work in Belgian Lambert 72 (EPSG 31370). The trace origin is approximately 263666.21 E, 126346.82 N. The local axes point approximately east and south with a 0.01615 radian rotation in the ortho image. Sample the two white edges across the course, correct for shadows and the multiple white lines at the two grids, then filter the tangents with shorter windows at tight bends. Remove the residual before closing the curve. Resample at 4 m and normalise the loop to 7,004 m. The game samples the curve every 2 m and the shoulders every metre.

Station zero is on the approach to the Bus Stop. The common race clock uses one start/finish position at 560 m. The separate control stripe 124 m earlier and the endurance grid on the descent are visual markings. Sector and DRS positions are estimates registered to this trace using the FIA offsets.

| Feature | Station in metres |
| --- | ---: |
| First and second sector loops | 2,687 and 5,493 |
| Kemmel detection and activation | 1,228 and 2,075 |
| Pit straight detection and activation | 11 and 301 |
| GP pit wall | 380–740 |
| Separated exit inside La Source | 740–912 |
| End of assisted merge | 1,020 |

## Surface and scene

The centre heights were sampled every 10 m. Samples 4 m either side every 40 m give crossfall. The 350 elevation and 175 bank keys interpolate periodically through the join. Relief spans about 102 m. The terrain predates some resurfacing. Short bumps, block dimensions, paint, rubber, barrier setbacks and the extent of resurfacing are modelled estimates. Off-track relief and canopy use a coarser 40 m grid derived from the terrain colour scale and spring orthophoto. Buildings, stands, forest edges and night lighting are authored approximations. The game supplies its existing fictional sponsors, weather and session lighting.
