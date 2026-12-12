# Map data

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived basemap databases in `city.gz` and `outer.gz` are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Source vector tiles from [OpenFreeMap](https://openfreemap.org/), using the [OpenMapTiles](https://openmaptiles.org/) schema.

These files contain gzip-compressed JSON arrays. Each entry contains an x and y tile offset, extent and seven path groups for land use, green space, water, small paths and rail, minor roads, major roads and highways. Each path is a flat sequence of x and y pairs. Coordinates are Web Mercator tile coordinates at zoom 12, scaled by 4096 after subtracting the tile origin (1206, 1539). See `scripts/basemap.mjs` for the conversion.

## Directional tracks and buildings

The derived databases in `railway.gz` and `corridors.gz` include © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via the [BBBike New York extract](https://download.bbbike.org/osm/bbbike/NewYork/). Both databases are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The station and timetable match uses [MTA subway GTFS](https://www.mta.info/developers) and [New York State open station data](https://data.ny.gov/d/39hk-dx4f). NYC Subway Simulator is an independent simulation. MTA has not endorsed it.

Both files contain gzip-compressed JSON. In `railway.gz`, each alignment stores directional point pairs in the map projection, platform records, successive cross sections, and the OSM relation ID. Pattern segments index an alignment and the two platform positions along it. Cross sections give distance, open-air flag and neighboring track offsets in metres. In `corridors.gz`, buildings are grouped in 128-unit tiles. Each record gives the height in metres, facade material, and a delta-encoded exterior ring in tenths of a map unit. Missing heights are estimated from building type and floor counts.

## Streets and trees

The `streets` object in `corridors.gz` combines the OSM extract and the [2015 NYC Parks Street Tree Census](https://data.cityofnewyork.us/d/uvpi-gqnh). Its tiles contain roads, trees, green space or water, and surface railways. Coordinates are in tenths of a map unit. Road entries contain the two endpoints, half width in decimetres, lane count (negative for one way), an index into the names table and two intersection bits. Each tree stores a point and trunk diameter in inches, capped at 46. Polygons start with a water flag. The simulation approximates street widths, vegetation and parked vehicles. See `scripts/streets.py` and `scripts/street_trees.py`. Leaf imagery comes from Poly Haven's [Tree Small 02](https://polyhaven.com/a/tree_small_02) under CC0.

## Track detail and entrances

The derived database in `survey.gz` uses © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via BBBike, the [MTA track linear referencing system](https://data.ny.gov/d/dyuj-5if7), [stations](https://data.ny.gov/d/39hk-dx4f), [entrances and exits](https://data.ny.gov/d/i9wp-a4ja) and [rolling stock data](https://data.ny.gov/d/kir5-i9xt). The combined database is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

This gzip-compressed JSON file contains named track centerlines, platform outlines, station complex groupings and entrance points in the same projection as the basemap. Entrance records list coordinates, facility type, associated stop IDs and access bits (1 for entry, 2 for exit). Corrections are indexed by OSM relation. Each contains a list of distances and track indexes, followed by vertex indexes and lateral adjustments in hundredths of a map unit. A negative track index indicates no match. Fleet entries pack the car number in the high bits and an A-car flag in the low bit. See `scripts/infrastructure.py` for the conversion.

`scripts/access.py` adds the nearest road names to each entrance where possible. These labels are approximate. The `stations` table associates a reported opening year and level with each matched stop ID. The `levels` and `stairs` tables index the OSM platform way, using the same map coordinates for landing points with a flag for escalators. Only stairways with a corresponding platform level and landing within two metres of the polygon are retained. The simulated geometry groups nearby landings and snaps them to the structural grid. It uses neighboring street access for approximate placement where the platform connection is unknown.

In the simulation, `src/crossSections.js` combines nearby parallel service patterns at each stop. Where both platforms have level tags, only matching levels are included. The cross sections use the stop's own frame to distinguish the left and right platform edges and to keep express bypass tracks clear. They are a local reconstruction and simplify curves and junctions.

The 3D renderer also draws matched platforms at non-stopping stations from `src/passing.js`. A local train's cross section must match the express alignment, direction and mapped vertical level. The simulation can omit a passing platform if that evidence is missing.

`railway.gz` also retains platform faces without current service in the `unused` index. These are keyed by alignment and list a stop index and a station ID. The Flushing-bound local way 813466508 shares a deck on Roosevelt Avenue with the other tracks. The conversion normalizes that span to layer 2 and leaves the 111 St express flyover on layer 3.

## Surface textures

The relief maps in `img/relief-*.webp` use normal, roughness and occlusion channels from four [CC0](https://polyhaven.com/license) Poly Haven materials. [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) supplies the grain of the rolled metal, [Concrete Floor Worn 001](https://polyhaven.com/a/concrete_floor_worn_001) the slab wear, [Concrete Layers](https://polyhaven.com/a/concrete_layers) the tunnel surface and [Gravel Floor](https://polyhaven.com/a/gravel_floor) the track bed. See `scripts/relief.mjs` for the channel packing and the original file checksums.

The wood grain on the platform benches uses a lightened, compressed copy of [Wood Table Worn](https://polyhaven.com/a/wood_table_worn) from Poly Haven (CC0).

## Commuters

`commuters.gz` and `img/commuters.webp` use [MakeHuman CC0 assets](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md) and the [CC0 system pack](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). Credits include the MakeHuman community, Data Collection AB, Joel Palmius, Jonas Hauquier and Manuel Bastioni. The fitted meshes, clothing, atlas and movement are assembled by this project. No MakeHuman application code is included.

Each character has a skeleton with 20 joints, two index buffers for near and far views and a shared texture atlas. The simulation uses a local seating and walking model. It only represents a sample of riders in sight. It can hide characters close to the camera or at an occupied seat. No personal or crowding data is requested.

## Skyline, rivers and bridges

`scripts/landmarks.py` reads the same OSM extract. The additional yard, spur and siding ways are used for the perpendicular track samples in `railway.gz`. They are excluded from passenger service patterns.

- `towers` in `corridors.gz` contains oriented, simplified blocks for 10,546 tall buildings or building parts. Records use projected metres for centre, length, width and heights, with rotation in hundredths of a radian and a facade index. Individual parts are extended to the ground to close gaps between levels at a distance. The `frontage` tiles use the same units for 11,111 additional low-rise structures near selected waterfronts.
- `water` contains simplified water polygons from the OpenFreeMap water layer of the basemap. The tile key uses units of 512 map units. Each polygon stores a perimeter followed by any interior rings in projected metres. `piers` gives bridge support centroids from OSM in the same projection as the stops.
- `src/crossings.js` locates the supports along each train's route. The arches, towers, tracks beside the running line, roadways, cables and vertical clearances in the scene are approximations. The Brooklyn Bridge is a visible landmark. No subway line runs on it.
