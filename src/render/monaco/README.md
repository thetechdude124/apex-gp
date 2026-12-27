# Circuit de Monaco

## Layout and scale

The [track definition](../../sim/track_monaco.js) starts with the [mc-1929 GeoJSON centreline](https://github.com/bacinger/f1-circuits/blob/master/circuits/mc-1929.geojson) by Tomislav Bacinger (MIT). The street layout uses local east and north in metres, with the origin at 7.42° E, 43.73° N. One degree of longitude is about 80,550 m here and a degree of latitude is about 111,100 m. Three.js uses (east, height, −north).

The refit keeps a common tangent through the grid boxes, rounds the street junctions and retains the tight hotel hairpin and the two direction changes by the swimming pool. The points are approximately 4 m apart. After smoothing and resampling, the centreline measures 3,337.01 m. The game uses one start and finish line. The road climbs from 3.5 m above the harbour to about 44 m at Casino Square, then descends in stages to Portier and the quays.

Widths, elevation, camber, surface repairs, timing and DRS positions are estimates. [Surface data](../../sim/monaco/surface.js) drive the painted edges, safety barriers and contact at each tyre. The hotel island and the raised chicane kerbs have distinct cross-sections. The [braking boards](perimeter.js) count back from turn-in in lap metres. Distances on the display and in the road data follow the centreline.

## Pit lane

The [pit route](../../sim/monaco/pit.js) uses signed metres relative to the line, with positive lateral offsets to the driver's left. Offsetting the main road around the two tight corners would fold the branch over itself. The approach and exit instead have their own curves, tangents, heights and collision projections. The [pit renderer](pits.js), assist, entry guide, multiplayer and AI share that geometry.

| Position relative to the line | Feature |
| --- | --- |
| −394 to −372 m | Open fork on the right after La Rascasse |
| −216 m | Speed limit begins |
| −171 to +9 m | Ten service positions at 20 m intervals, left of the fast lane |
| +54 m | End of the limit and handover to the player |
| +258 to +330 m | Merge uphill after Sainte Dévote |

These are reference positions on the lap. The driven distance through the pit lane differs. The pit building sits between the track and the fast lane with its garage doors facing Port Hercule. Dimensions, service positions and temporary installations are modelled for the game's cars and teams.

## Map data and scenery

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The adapted data in [blocks.js](blocks.js) and [coast.js](coast.js) are available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The source is the April 2021 [Monaco extract in Planetiler](https://github.com/onthegomap/planetiler/blob/main/planetiler-core/src/test/resources/monaco-latest.osm.pbf). An [earlier extract in GraphHopper](https://github.com/graphhopper/graphhopper/blob/master/core/files/monaco.osm.gz) also helped locate landmarks.

* Each building record contains a way ID, storey count and counterclockwise outline in alternating east and north coordinates. The 811 outlines are simplified, rounded to metres and trimmed for clearance. Storey counts combine map tags with estimates. Street records give painted width and a polyline. The harbour outline follows the land edge with water on the right. Pontoons use two endpoints and a width.
* The façades, balconies, shutters, shop signs, terraces and night lighting are generated locally. Casino Square, the hotels, the chapel, the palace, the port and the pool have their own geometry. The gallery follows the tunnel portals on Boulevard Louis II. The viewpoints around the circuit use short sight lines to keep the buildings out of the way of the cameras.
* The hillside beyond the mapped blocks is an interpretation with seeded clusters of houses, pines and cypresses. The terrain, architecture, waterfront, moorings, advertising and stands represent an estimated race weekend. Recent redevelopment and event-specific changes may differ. No hosted map tiles or photography are needed at runtime.

## Verification

Run `node --test tests/monaco*.test.mjs` from the repository root. The tests include wet and dry laps in all five classes, manual and assisted pit manoeuvres, branch clearance, tyre contact, sight lines and terrain triangles under both roads at the hairpin. With the development server running, use `?auto=monaco&inspect=pit-entry`, `pit-boxes` or `pit-exit` as the inspection pose. Run `node --test tests/*.test.mjs` for the complete suite.
