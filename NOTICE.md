# Third-party notices

Kerbstone GP includes or was built from the third-party material below. This file lists what the repository's own files say they use. It does not set a licence for the game itself.

## Code shipped with the game

| Component | Where | Licence |
| --- | --- | --- |
| [three.js](https://github.com/mrdoob/three.js) r169, with the add-ons under `examples/jsm/` | `vendor/three/` | [MIT](vendor/three/LICENSE). Copyright © 2010-2024 three.js authors. |
| [Barlow and Barlow Condensed](https://github.com/jpt/barlow), Latin subset | `assets/fonts/` | [SIL Open Font License 1.1](assets/fonts/OFL.txt). Copyright 2017 The Barlow Project Authors. |

## Data shipped with the game

| Source | Used for | Where | Licence |
| --- | --- | --- | --- |
| [TUMFTM racetrack database](https://github.com/TUMFTM/racetrack-database), Technical University of Munich | Reference normals for the Rainbell Rise centreline. The checked-in data are a modified version. | [`src/sim/ardennes/ardennesLine.js`](src/sim/ardennes/ardennesLine.js) | [GNU LGPL v3](src/sim/ardennes/LGPL-3.0.txt), which incorporates the [GNU GPL v3](src/sim/ardennes/GPL-3.0.txt). The modified data stay under the LGPL v3. |
| [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), Copyright (c) 2019-2025 Tomislav Bacinger | Starting centrelines for Millrace Steps, Saffron Shelf, Larch Lantern Ring, Wickwind Field, Poplar Park, Kitsune Crossing and Cobalt Harbour, each refitted and rescaled, and the adapted infield road course at Tinderbox Oval | `src/sim/track_santerno.js`, `src/sim/track_dunes.js`, `src/sim/track_styria.js`, `src/sim/track_aerodrome.js`, `src/sim/track_monza.js`, `src/sim/track_suzuka.js`, `src/sim/track_monaco.js`, `src/render/indianapolis/roadCourse.js` | MIT. The full copyright and permission notice is at the top of each of those files. |
| [GSI Tiles, DEM5A](https://maps.gsi.go.jp/development/ichiran.html#dem5a), Geospatial Information Authority of Japan | Modified height samples for Kitsune Crossing, interpolated relative to the grid and adjusted at the bridge and pit straight | `src/sim/track_suzuka.js` | [GSI terms of use](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html) |
| [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) and [FIA 2025 Japanese GP circuit and pit maps](https://www.fia.com/system/files/decision-document/2025_japanese_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_and_red_zone.pdf) | Visual checks of the layout, pit markings, sector and DRS locations at Kitsune Crossing | `src/sim/track_suzuka.js`, `src/sim/suzuka_*.js`, `src/render/suzuka/` | Reference only. No map images or tiles are included. |
| © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | Adapted building footprints, roads and waterfront for Cobalt Harbour. Also used for landmark placement. | [City blocks and streets](src/render/monaco/blocks.js), [coast and pontoons](src/render/monaco/coast.js), [terraces](src/render/monaco/terraces.js), [chapel and viaduct](src/render/monaco/chapel.js), [modelling notes](src/render/monaco/README.md) | The adapted map data are available in those files under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). |
| [basemap.at](https://basemap.at/) orthophotos | Refitting the Larch Lantern Ring centreline | `src/sim/track_styria.js` | © basemap.at, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Environment Agency composite terrain model](https://environment.data.gov.uk/dataset/13787b9a-26a4-4775-8523-806d13af58fc), 2022, 1 m, tile SP64se | Elevation and crossfall at Wickwind Field | `src/sim/track_aerodrome.js` | Contains Environment Agency information © Environment Agency and/or database right. [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) |
| [Service public de Wallonie](https://geoportail.wallonie.be/catalogue/e257f5df-6c96-4118-b4d2-1e63e955df53.html): Relief de la Wallonie MNT 2021–2022 and the [spring 2025 orthophotos](https://geoservices.wallonie.be/arcgis/rest/services/IMAGERIE/ORTHO_2025_PRINTEMPS/MapServer) | Terrain heights and edge-line measurements at Rainbell Rise | `src/sim/ardennes/` | Not recorded in this repository. See the publisher's terms. |
| [Institut Cartogràfic i Geològic de Catalunya](https://www.icgc.cat/) orthophoto and MET2m terrain heights | Centreline check, elevation and crossfall at Copper Loom Circuit | `src/sim/valles/` | Not recorded in this repository. See the publisher's terms. |
| [IGN Spain / CNIG terrain model](https://servicios.idee.es/wcs-inspire/mdt?service=WCS&request=GetCapabilities&version=2.0.1), Elevacion25830_5 | Surrounding land at Copper Loom Circuit | `src/sim/valles/`, `src/render/valles/` | Not recorded in this repository. See the publisher's terms. |
| [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) | Terrain at Larch Lantern Ring | Larch Lantern Ring elevation | Not recorded in this repository. The registry page lists the attribution each underlying source needs. |
| [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) | Overhead reference for measuring several circuits. No tiles are distributed. | none | Esri terms of use |

The measurements are described per circuit in the [main README](README.md#circuit-notes) and in the [Ardennes](src/sim/ardennes/README.md), [Valles](src/sim/valles/README.md) and [Aerodrome](src/render/aerodrome/README.md) notes. FIA documents, circuit operators' plans, photographs and onboard videos linked there were consulted as references and are not distributed.

### Pelican Banks

The [Pelican Banks coordinates](src/sim/daytona/coordinates.js) are derived from [OpenStreetMap relation 5254136](https://www.openstreetmap.org/relation/5254136) and ways [11371365](https://www.openstreetmap.org/way/11371365) and [352070309](https://www.openstreetmap.org/way/352070309), via [Track Atlas](https://github.com/tobi/track-atlas/tree/main/tracks/daytona/raw). The points were projected into local metres, rotated to align the backstretch, smoothed and scaled for the game. **© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).** The modified coordinate data in that file remain available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

OpenStreetMap’s [pit road](https://www.openstreetmap.org/way/352067003), [road course pit exit](https://www.openstreetmap.org/way/198465570), buildings and service roads guided the placement of the pits and surrounding structures. [RaceCapture’s start/finish waypoint](https://github.com/autosportlabs/RaceCapture-Pro-firmware-mk1/blob/master/data/start_finish_points/sf_data.gpx) provided a check on the timing line. [Track Atlas road edges](https://github.com/tobi/track-atlas/blob/main/tracks/daytona/raw/surface-gp.json), measured from Florida’s 2021 county aerial imagery, served as a visual reference.

The infield lake outline and water level were estimated from the USGS National Elevation Dataset for Volusia County, Florida (2006, public domain), via [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) and [Track Atlas](https://github.com/tobi/track-atlas/tree/main/tracks/daytona/raw/context-sources). The game ships no aerial imagery, elevation tiles or waypoint files.

## Audio

| Source | Used for | Where | Licence |
| --- | --- | --- | --- |
| [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) v1.0, voice `bm_george` | The race engineer's voice. The clips are the model's output, pitched down 5%. The model itself is not distributed. | `assets/radio/` | [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) |

The Cinderlark Redshift and Kitewake Cadet use [Grand Formula and Formula B](sound/recordings/), personal recordings supplied for this project. The browser synthesizes the other engine profiles and the fallback for each recording. The earlier onboard banks were removed in build 43 because redistribution rights for those sources were never established. The project's own licence is in [LICENSE](LICENSE).

## Designs

Car names and circuit names are fictional. Model proportions, cockpit layouts and some paint schemes draw on real designs, documented in the [model references](showroom/README.md#model-construction-and-source-provenance). The game has no affiliation with or endorsement from any venue, series or manufacturer.
