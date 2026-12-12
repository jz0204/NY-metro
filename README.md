# NYC Subway Simulator

Every line. Every station. Your train.

**[Play NYC Subway Simulator](https://jz0204.github.io/NY-metro/)** · [Vercel mirror](https://nyc-subway-simulator.vercel.app/)

[![Watch the 54-second NYC Subway Simulator trailer](film/poster.jpg)](https://nyc-subway-simulator.vercel.app/trailer.mp4)

Follow New York subway trains on a live map, walk the platforms, ride in the passenger car or drive from the cab. All playable views are first-person. The simulator runs in a browser with WebGL 2 and Web Audio. A recent desktop browser with hardware acceleration gives the best image and frame rate.

## Play

[Download the browser game](downloads/MetroSim-NYC.html?raw=true) · [Download the trailer](https://nyc-subway-simulator.vercel.app/trailer.mp4) · [High-bitrate MP4](https://nyc-subway-simulator.vercel.app/trailer-hq.mp4) · [English captions](downloads/MetroSim-NYC-Trailer.en.vtt) · [30-second first look](https://nyc-subway-simulator.vercel.app/first-look.mp4)

Open the downloaded HTML file in your browser to play. The [trailer](film/) combines captured browser gameplay with cinematic shots rendered offline from an earlier build.

On the map, select a moving train, search for a station, or choose a service in **Lines**. The train list includes runs whose markers are hidden at the current zoom. If a line has no active trains, select it for a practice run.

For a quick tour, choose **Lines → Scenic rides**. Select a practice run to begin with a window view, a train ready to board or a cab in motion. Each run follows an ordinary route. You can take control, walk and transfer as usual.

Try **Open gangway** to board a five-car R211T on the G at Bedford–Nostrand Avs. Walk forward between cars as the train moves. The sections of the connecting floor and side walls flex on curves. The choice of an open-gangway set is representative. A live G departure can use other equipment. **Stapleton** starts outside an R211S bound for St George on Staten Island Railway.

- **Track detail** zooms in on the selected train. Follow individual cars along the route, see mapped platforms, or select an entrance to inspect its station. Toggle the tracks and entrances layer in **Map layers**.
- **Entrances & exits** on the station panel shows street access points. Select one to mark it on the map. For a station with multiple entrances, the exit signs in the mezzanines use the street names near each simulated path to the surface. Walk through the fare gates and press **E** to return to the corresponding exit on the map.
- **Ride** boards at the estimated position of the selected train. The simulator operates it. Choose **Drive** to take over.
- **Walk** starts on the platform at the selected stop with the doors held open. Explore the platform, go up or down the stairs to the fare gates, inspect the train from the platform, or walk through an open doorway. The train waits for you. You can board a different car. Click a wooden bench or press **V** near one to sit. Press **G** to watch the train leave. Move to stand up.
- **Across the platform** on an island, face an open train at the far edge. Its route and destination appear in the HUD. Walk through a doorway, click it or press **E** to board that train. This requires an open car on the same mapped island platform. Use **Transfer** for other platforms.
- **Transfer** shows the next available departure in each direction at this station complex. Choose **Meet now** to start beside an open train or **Wait for arrival** to wait on the platform using the latest forecast. Press **E** to skip the wait and watch the approach. You can let a train leave and stay on the platform, then pick another departure. The walk between connecting platforms is skipped. Practice runs are available when a service has no reported departures.
- **Drive** puts you at the controls. Close the doors, wait for the interlock, and move the combined lever toward power. Return to coast or move into brake to slow down. Open the doors within 7 metres of the stop marker. Brake assist is on by default. Switch it off in the controls menu to handle the full approach.
- **Onboard map** shows your run and nearby traffic. Select a station for departures or another train to switch runs.
- **Express service** can run past local platforms. For example, ride an express 2 from Times Sq–42 St to 72 St and look for the 1 at 59 St–Columbus Circle. Only the scheduled calls count as stops on the train's strip map.
- **Commuters** walk along the platform and use the open doors. Some sit and read their phones. Choose Automatic, Regular, Light or Off in map settings or the pause menu. Your character has priority at seats and in doorways. The people are simulated locally and do not represent live passenger counts.
- **Outdoor light** uses the simulated date and time in New York for the sun, sky and city windows. Choose morning, midday, sunset or night in map settings or the pause menu to override it. This leaves the timetable and live data clock alone.
- The **?** menu has control help, announcements, brake assist, mode switching and a station reset. Tap the time multiplier to cycle through 1×, 2× and 4×. The graphics setting on the main map offers high detail and a lower-cost renderer.

| Input | Action |
| --- | --- |
| W A S D / Shift | Walk, strafe / run on foot |
| Drag / double-click / scroll | Look around / recenter / zoom |
| L | Toggle free mouse look in supported desktop browsers |
| E | Board, step out, hold at the next stop or exit at the fare gates |
| V | Sit or stand in a passenger car or next to a platform bench |
| 4 / 5 | Take a left or right window seat. You can also click the window |
| Z | Crouch or stand while exploring on foot |
| T | Open or close transfers while on the platform or in the mezzanine |
| R / G | Replay the approach / let the train leave while you stay on foot |
| C / F | Switch between cab and passenger / walk |
| X | Stand near the front of a stopped train with open doors |
| W or ↑ / S or ↓ | In the cab, increase or decrease power and brake by one notch |
| Space / D | In the cab, apply full service brake / operate the doors |
| B | Sound the horn from the driver's seat |
| K / I | Switch the headlights between bright and dim / toggle the cab light |
| J | Start or park the windshield wiper |
| M / H | Toggle onboard map / hide the controls |
| P / Esc | Pause or resume / close an overlay or leave the run |
| / | Search from the main map |

On touchscreens, steer with the left joystick and drag the scene to look around. The cab controls include an on-screen slider. You can also drag the physical master controller, tap the door buttons or yellow horn button in the cab, or interact with seats and open doorways in the car.

Look down from the driver's seat to toggle any of the eight switches above the horn. They control panel brightness, headlights, the cab light, the wiper, passenger lighting, announcements, ventilation and brake assist. The last three use the same audio and train systems as the rest of the simulation.

On R46, R62 and R68 family trains, a clip holds a paper run card with local arrival and departure times beside the analog speedometer. The two needles on the air gauge show approximate brake pipe and cylinder pressure. Newer cabs have an electronic stop display. Both layouts use a simplified combined controller and indicate the door interlock once the panels finish closing.

Each train family has a different arrangement of front lights and route displays. The R62 and R68 families have vertically stacked lamps and a sign behind the non-driving window. The R46 has horizontal pairs of lights. R142 and R188 trains have red lamp housings and an illuminated route above the center door. The R143, R160 and R179 share a black front panel. Route displays and markings are illustrations, and the shapes and controls are simplified.

On the R211A, R211S and R211T look for the diagonal light clusters, the destination sign above the front door and the route display behind the windshield. From the passenger compartment, green jamb lights mark open doors and turn red while closing. The connectors on the G include solid and pleated side panels depending on the selected car set.

Headphones bring out the differences between riding in a moving car, hearing a train approach on a platform and walking up the stairs. Motor pitch, rail contacts, curve squeal and braking follow the vehicle. The bell, door motion and latch are separate cues. Use the sound button to mute the game or the controls menu to turn off announcements.

For a skyline ride, board a Manhattan-bound Q between DeKalb Av and Canal St. Select **Sunset** in the outdoor light menu and take the left window seat. Look for the Brooklyn Bridge across the water and Lower Manhattan beyond it. The J, M and Z cross the Williamsburg Bridge. The 1 crosses the Manhattan Valley Viaduct and Broadway Bridge. The A crosses Jamaica Bay on its way to the Rockaways.

## Run from source

Use Node.js 24 LTS and npm. Maps, train textures, speech clips and the base timetable are included.

To rebuild the library of 22 synthesized effects, run `python3 scripts/foley.py` with NumPy and SciPy installed. The script writes `public/transit.wav` and the cue index in `src/foley.json`. No audio downloads are required.

The detailed renderer casts shadows from the sun, overhead platform strips or car lights and renders the station in the train windows and brushed metal. The lighter renderer skips these extra passes. Both include the train's moving doors and indicator lights. To rebuild the four packed surface textures and the platform bench material from [Poly Haven scans](public/map-data.md#surface-textures), install curl and ImageMagick with WebP support and run `npm run materials`.

```sh
npm ci
npm run dev
```

The default development port is 5173. Run `npm test` for the network, walking, train operation and forecast tests. Run `npm run build` followed by `npm start` for a production preview on port 4173. Both servers include a read-only proxy for eight public MTA GTFS Realtime feeds. No API key is needed.

For an optional WebGL check, leave the development server running and run `python3 scripts/check_renderer.py` with Playwright and Chromium installed. It checks an in-tunnel start, a platform stop, passenger visibility, all eight cab switches and a platform seat during departure in both renderers.

To regenerate the eight commuter models and their texture atlas, install `scripts/requirements-commuters.txt` into a Python 3.12 virtual environment. Run `python3 scripts/commuters.py` with curl available. The script caches a 281 MB clothing and materials archive and the base assets. On systems with GCC, set `CC=gcc CXX=g++` if the meshoptimizer wheel needs compiling.

### Package the browser game

- `npm run build:site` creates a static HTTPS site in `dist/site/`. Serve the contents at the root of the site, including attribution and license notices. The static edition requests feeds directly from the MTA.
- `npm run standalone` embeds the application, maps, fonts, timetable, imagery and audio in `dist/MetroSim-NYC.html`. Open the saved file in your browser. It works offline with scheduled traffic.
- `npm run package` refreshes both editions, copies the site into `site/` for the included hosting configuration, and puts a playable copy in `downloads/`.

### Deploy from GitHub to Vercel

The Vercel project `nyc-subway-simulator` is connected to `jz0204/NY-metro`. Push changes to `main` to update [the live game](https://nyc-subway-simulator.vercel.app/). Check **Deployments** for the commit SHA and **Ready** status. Other branches can have their own preview URLs.

Vercel reads `vercel.json`, installs the locked dependencies and runs `npm run build:site`. Only `dist/site` is published. The browser requests live data directly from the MTA. No API keys or server functions are required. The standalone HTML stays on GitHub. The Vercel build also runs `scripts/publish-trailers.sh` to publish three MP4 files. The game never requests them during play. When replacing the high-bitrate master, regenerate its two parts with `split --bytes=72MiB --numeric-suffixes=1 master.mp4 downloads/high-bitrate/trailer.mp4.part-`.

To deploy a fork, import your repository in [Vercel](https://vercel.com/new). Keep the root directory at the repository root. For an existing project, use **Settings → Git** to connect your repository.

## Traffic and fidelity

The app polls eight feeds every 20 seconds. The data menu shows feed ages. **Mixed** means some services use the base timetable. Reports older than 125 seconds age out. Station reports, stop predictions and route geometry give an estimate of a train's location and speed between stops. Network policy or a missed poll can affect coverage.

Boarding starts a local simulation. At regular speed, passenger mode adjusts its pace to updated MTA predictions when the selected trip and stops still match. The nearby traffic map continues following the feeds when you take control, pause or advance time. Your own run can diverge. The 3D scene shows up to two nearby trains on adjacent tracks, including passing express services and opposite-direction trains. Their positions and platform assignments are estimates based on common stops, local track geometry and service patterns. Where the base timetable supplies a single timing point, the simulator allows up to 12 seconds for a door cycle while retaining the scheduled arrival times.

The bundled MTA schedule includes 29 service IDs, including express variants, shuttles and Staten Island Railway. Its 496 parent stop IDs count some platforms in a station complex separately. The 261 patterns use directional track alignments at approximately real-world horizontal scale. Each car follows the track as a rigid body pivoting on two bogies. The 75-foot cars mix paired and longitudinal seats. Higher detail includes moving window reflections. Trains, lights, platforms, tunnels, stairs and building exteriors are reconstructed in 3D. These are representative environments. Platform layouts, vertical grades, signals, clearances and station finishes can differ from reality. Public feeds do not identify individual car sets. The equipment and consist length are selected by service. Representative car numbers come from the in-service fleet roster where available. The MTA track code in the cab is a geometric match to a public centerline. It cannot confirm which track a particular train is using. Train card images are illustrations. The sounds and PA voices are synthesized.

This independent project is for simulation. Consult the [MTA](https://www.mta.info/) for travel information.

## Data sources

- [MTA static feeds](https://www.mta.info/developers) supply routes, stops, service calendars, alignments and times. This build includes the base schedule for November 1, 2026 through May 15, 2027. Outside this range weekday and weekend patterns still provide simulation traffic.
- [MTA Subway Stations](https://data.ny.gov/Transportation/MTA-Subway-Stations/39hk-dx4f) provides station structures, divisions, complexes and wayfinding.
- [MTA Subway Track Line Reference System](https://data.ny.gov/d/dyuj-5if7) supplies 1,857 track geometries, split into 1,919 pieces. The game applies small horizontal adjustments to closely matching route segments. Staten Island uses OpenStreetMap tracks.
- [Station entrances and exits](https://data.ny.gov/d/i9wp-a4ja) and the [MTA fleet roster](https://data.ny.gov/d/kir5-i9xt) supply map markers and in-service car numbers.
- [MTA realtime feeds](https://api.mta.info/) supply vehicle and trip updates.
- The station reconstruction uses mapped platform levels and the alignments of neighboring services to position other platforms across the tracks. Selected deep stations have curved vaulted roofs. The historic IND band colors and row counts are based on [New York City Subway tiles](https://en.wikipedia.org/wiki/New_York_City_Subway_tiles#IND_tiles) and the [NYC Subway IND color guide](https://www.nycsubway.org/wiki/IND_Station_Tile_Colors). The color swatches, tesserae, vault dimensions and ornamentation are approximations.
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [BBBike](https://download.bbbike.org/osm/bbbike/NewYork/) and [OpenFreeMap](https://openfreemap.org/) supply tracks, building outlines, streets and shorelines. See [map data and licensing](public/map-data.md).
- [NYC Parks 2015 Street Tree Census](https://data.cityofnewyork.us/d/uvpi-gqnh) supplies tree locations and trunk diameters near open-air tracks. Foliage uses a compressed copy of the [Tree Small 02](https://polyhaven.com/a/tree_small_02) leaf texture from Poly Haven (CC0).
- Announcements are rendered offline using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) with synthetic voices. The game includes no official MTA recordings.

### Regenerate the optional datasets

The project already includes the compiled files. To rebuild them, install curl, Python 3 and GDAL with `ogr2ogr` and OpenFileGDB support, install `scripts/requirements.txt` in a virtual environment, then run `npm run data` and `npm run survey`. Data downloads are cached in `.cache/`. Move cached inputs aside to get fresh source releases. Service changes may require updates to the directional track matches. Review the generated data and run tests before packaging.

## License

The original game code is available under the [MIT License](LICENSE). Third-party libraries and data retain their own terms. See the [data sources](#data-sources) and [map credits](public/map-data.md).
