# Circuit de Monaco

## Layout and scale

The [track definition](../../sim/track_monaco.js) starts with the [mc-1929 GeoJSON centreline](https://github.com/bacinger/f1-circuits/blob/master/circuits/mc-1929.geojson) by Tomislav Bacinger (MIT). The street layout uses local east and north in metres, with the origin at 7.42° E, 43.73° N. One degree of longitude is about 80,550 m here and a degree of latitude is about 111,100 m. Three.js uses (east, height, −north).

The refit keeps a common tangent through the grid boxes, rounds the street junctions and retains the tight hotel hairpin and the two direction changes by the swimming pool. The points are approximately 4 m apart. After smoothing and resampling, the centreline measures 3,337.01 m. The game uses one start and finish line. The road climbs from 3.5 m above the harbour to about 44 m at Casino Square, then descends in stages to Portier and the quays.

Widths, elevation, camber, surface repairs, timing and DRS positions are estimates. [Surface data](../../sim/monaco/surface.js) drive the painted edges, safety barriers and contact at each tyre. The hotel island and the raised chicane kerbs have distinct cross-sections. The [braking boards](perimeter.js) count back from turn-in in lap metres. Distances on the display and in the road data follow the centreline.

## Walls and escape roads

The [2023 qualifying onboard](https://www.youtube.com/watch?v=lZ0bHr8UW7k) shows the open inside of Sainte Dévote at 0:08, the street ahead at Mirabeau Haute at 0:25, the outside of Portier at 0:36, the through road at Nouvelle Chicane at 0:49 and the second pool chicane at 1:02. The [2025 FIA event documents](https://github.com/adrie-it/FIA-Decision-Documents/tree/main/2025/08%29%20Monaco%20Grand%20Prix) give the circuit and pit maps, Turn 1 detail in the race director’s notes, sector offsets and detection positions. The reconstruction uses the later white pit line. Individual rail positions, paint, kerb profiles and lengths of the side streets are visual estimates.

At those five junctions the [outer wall](../../sim/monaco/escapes.js) has its own plan coordinates. The regular shoulder ends at a seam. The [barriers](perimeter.js) and [vehicle contacts](../../sim/monaco/escapeContact.js) follow the same path around that opening. The rendering and physics share a triangulated road surface. Interpolating the lap position through the triangles avoids skipping between bends when a driver follows Boulevard Louis II through the chicane. The normal track limit rules still apply.

## Pit lane

The [pit route](../../sim/monaco/pit.js) uses signed metres relative to the line, with positive lateral offsets to the driver's left. Independent curves carry the entry past Anthony Noghès and bring the lane back to Boulevard Albert Ier. The [pit renderer](pits.js), assist, entry guide, multiplayer and AI share this geometry.

| Position relative to the line | Feature |
| --- | --- |
| −396 to −376 m | Open fork on the right after La Rascasse |
| −355 m | Speed limit begins |
| −200 to −47 m | Ten service positions at 17 m intervals, left of the fast lane |
| +8 m | End of the limit and handover to the player |
| +20 m | Divider ends on the start straight |
| +20 to +250 m | Shared asphalt, solid white line and inside route around the Sainte Dévote kerb |

These are reference positions on the lap. The driven distance between the speed gates is about 336 m. The pit building sits between the track and the fast lane with its garage doors facing Port Hercule. Dimensions, service positions and temporary installations are fitted to the game's cars and teams. [2025 race telemetry](https://github.com/TracingInsights-Archive/2025/tree/main/Monaco%20Grand%20Prix/Race) provided approximate pit paths. The video, maps and telemetry are reference material only.

## Map data and scenery

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The adapted data in [blocks.js](blocks.js), [coast.js](coast.js), [chapel.js](chapel.js) and [terraces.js](terraces.js) are available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The source is the April 2021 [Monaco extract in Planetiler](https://github.com/onthegomap/planetiler/blob/main/planetiler-core/src/test/resources/monaco-latest.osm.pbf). An [earlier extract in GraphHopper](https://github.com/graphhopper/graphhopper/blob/master/core/files/monaco.osm.gz) also helped locate landmarks.

* Each building record contains a way ID, storey count and counterclockwise outline in alternating east and north coordinates. The 827 outlines are simplified, rounded to metres and trimmed for clearance. The 16 Mareterra residences use the proposed footprints from that extract. Storey counts combine map tags with estimates. Street records give painted width and a polyline. The harbour outline follows the land edge with water on the right. Pontoons use two endpoints and a width.
* The façades, balconies, shutters, shop signs, terraces and night lighting are generated locally. Casino Square, the hotels, the chapel, the palace, the port and the pool have their own geometry. The gallery follows the tunnel portals on Boulevard Louis II. Beyond the exit, the stepped gardens, upper road and glazed spa fill the slope below Massenet. A separate stone embankment supports the hairpin approach above Mirabeau Bas. The viewpoints around the circuit use short sight lines to keep the buildings out of the way of the cameras.
* The hillside beyond the mapped blocks is an interpretation with seeded clusters of houses, pines and cypresses. The terrain, architecture, waterfront, moorings, advertising and stands represent an estimated race weekend. Recent redevelopment and event-specific changes may differ. No hosted map tiles or photography are needed at runtime.

## Verification

Run `node --test tests/monaco*.test.mjs` from the repository root. The tests include wet and dry laps in all five classes, manual and assisted pit manoeuvres, branch clearance, tyre contact, sight lines and terrain triangles under both roads at the hairpin. With the development server running, use `?auto=monaco&inspect=pit-entry`, `pit-boxes` or `pit-exit` as the inspection pose. Run `node --test tests/*.test.mjs` for the complete suite.
