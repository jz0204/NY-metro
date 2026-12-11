# Map data

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived basemap databases in `city.gz` and `outer.gz` are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Source vector tiles from [OpenFreeMap](https://openfreemap.org/), using the [OpenMapTiles](https://openmaptiles.org/) schema.

These files contain gzip-compressed JSON arrays. Each entry contains an x and y tile offset, extent and seven path groups for land use, green space, water, small paths and rail, minor roads, major roads and highways. Each path is a flat sequence of x and y pairs. Coordinates are Web Mercator tile coordinates at zoom 12, scaled by 4096 after subtracting the tile origin (1206, 1539). See `scripts/basemap.mjs` for the conversion.

## Directional tracks and buildings

The derived databases in `railway.gz` and `corridors.gz` include © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via the [BBBike New York extract](https://download.bbbike.org/osm/bbbike/NewYork/). Both databases are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The station and timetable match uses [MTA subway GTFS](https://www.mta.info/developers) and [New York State open station data](https://data.ny.gov/d/39hk-dx4f). MetroSim is an independent simulation. MTA has not endorsed it.

Both files contain gzip-compressed JSON. In `railway.gz`, each alignment stores directional point pairs in the map projection, platform records, successive cross sections, and the OSM relation ID. Pattern segments index an alignment and the two platform positions along it. Cross sections give distance, open-air flag and neighboring track offsets in metres. In `corridors.gz`, buildings are grouped in 128-unit tiles. Each record gives the height in metres, facade material, and a delta-encoded exterior ring in tenths of a map unit. Missing heights are estimated from building type and floor counts.
