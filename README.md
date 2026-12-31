# KERBSTONE GP

A browser racing game with nine fictional cars, fourteen circuits and single-class or mixed racing. Race the 2021 Cinderlark Redshift, the Kitewake Cadet, two prototypes or one of five GT3 cars. The Vesperweald Pike competes in Hypercar and the Rillstone Dart in LMP2. The GT3 field includes the 2024 Alderrook Gale, [Ironthrush Toll](https://thetechdude124.github.io/apex-gp/?vehicle=mercedes), Emberfin Rondo, Sablewick Swift and Flintmere Quill. Under **Rival cars**, choose **Same class as mine** or **Multi-class**. Mixed grids show both overall and in-class positions.

[Play Kerbstone GP](https://thetechdude124.github.io/apex-gp/)

**Seeing the track from above?** When WebGL 2 is unavailable, the game switches to a 2D overhead view. You can race with the usual controls. Press **C** to switch between two zoom levels. Cockpit views, mirrors and the free camera require 3D.

For 3D in Chrome, open `chrome://settings/system`, turn on **Use graphics acceleration when available** and relaunch Chrome. If the game still opens in overhead view, check **WebGL2** under **Graphics Feature Status** at `chrome://gpu`. Device policy or a graphics driver can also disable it.

Choose a circuit from the photos on the main menu. The slideshow visits all fourteen circuits, starting with your selection. Each caption names the circuit and the corner or landmark in view. Press **Select circuit** to drive at the featured venue, or pause the slideshow to keep a photo on screen. The selected circuit stays the same until you change it. The slideshow starts paused if you prefer reduced motion.

**First drive?** [Practice solo on Meadow Loop](https://thetechdude124.github.io/apex-gp/?auto=meadow&mode=practice) or [race five rivals](https://thetechdude124.github.io/apex-gp/?auto=meadow&mode=practice&opps=5). Hold **W** or **↑** to go. Follow the yellow arrows with **A** and **D** or **←** and **→**. At each red **BRAKE** sign, let go of the throttle and press **S** or **↓**. Aim for **90 km/h** at the tight right on Turn 2 and **100 km/h** at the left on Turn 4.

[Race at Tinderbox Oval](https://thetechdude124.github.io/apex-gp/?auto=indianapolis&mode=race&vehicle=f1) or [fly over the brick finish line](https://thetechdude124.github.io/apex-gp/?auto=indianapolis&inspect=pagoda).

[Inspect the Kitewake Cadet](https://thetechdude124.github.io/apex-gp/showroom/?car=f2) or [hear its Cadet V6](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=f2&cam=1&opt=2&mode=auto). The showroom uses the launch blue. Your race car wears the team colours and number you choose.

You drive for a random team on each visit until you pick one, and your car wears that team's colours. Pick a team from the list or its colour swatch, or press **Shuffle** for another. **Settings → Driver & Car → Paint** switches to your **Showroom** finish (the red and burgundy #16 launch livery on the Cinderlark Redshift) or to **My Colours**. The existing `formA` ID keeps lap times, online grids and audio choices compatible.

Choose a car with the arrows or from its name on the menu. Open **Showroom** to inspect that model, switch cars or pin feedback to the bodywork. Both prototypes and all five GT3 cars have four liveries each. Select **Use livery** to race in a finish instead of your team's colours, then **Game** to return to the race picker with that car selected. [Explore all nine cars and showroom controls](showroom/README.md)

[Engine Lab](https://thetechdude124.github.io/apex-gp/sound/) includes the [Alderrook Gale onboard](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=aston&cam=1&opt=2&mode=auto), [Cinderlark Redshift · Grand Formula](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=f1&cam=1&opt=1&mode=auto), [Kitewake Cadet · Formula B](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=f2&cam=1&opt=2&mode=auto), [Ironthrush V8](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=mercedes&cam=1&opt=4&mode=auto), [Vesperweald 5.5 L V8](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=cadillac&cam=1&opt=5&mode=auto), [Rillstone Dart V8](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=oreca&cam=1&opt=5&mode=auto), [Emberfin Rondo onboard](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=ferrari&cam=1&opt=4&mode=auto), [Sablewick twin-turbo V8](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=mclaren&cam=1&opt=1&mode=auto) and [Flintmere Quill onboard](https://thetechdude124.github.io/apex-gp/sound/?round=3&car=porsche&cam=1&opt=4&mode=auto). Press **Start engine** and switch with **1–4** or **5** for the Vesperweald and Rillstone onboards in Round 3. Use **A** or **B** to compare the previous picks. Choose **Use in game** to save a sound for that car in this browser. [Local setup and listening controls](sound/README.md)

Choose **Race Moments** beside Grand Prix and Time Trial to take over a moving car with one to four laps left. Pick any of the ten challenges, select **Drive Moment**, then press the throttle or brake to take control. You stay on the same set of tyres to the flag. Your finishing position after penalties decides the result. **Retry Moment** in the pause menu or on the results screen restores the same starting field and conditions. Completed challenges are saved in this browser.

Grand Prix starts with **19 single-class opponents** or **29 multi-class opponents**. Adjust each total separately in **Settings → Race rules**. Choose up to **39 AI rivals** for a 40-car grid including your car. Races start from a random grid slot. For a qualifying lap first, choose **Change → Starting grid → Qualify**. Larger fields take longer to qualify.

In **Grand Prix → Change → Fine tuning → Rival cars → Multi-class**, set the number of AI rivals for each model. **Clear** starts you with an empty field. **Auto** restores a balanced mix using your multi-class total. The game remembers your mix in this browser.

Mixed grids start in order from front to back — **Grand Formula → Hypercar → Formula Junior → LMP2 → GT3**. Qualifying times decide positions within each class. Random and chosen starting positions stay within your class too.

Press **T** during a race to switch the timing tower. **Standings** shows each driver's interval to the car one position ahead. On large grids the top three stay visible above the cars around you. **On track** is the default for mixed races. It shows nearby cars ahead ↑ and behind ↓ relative to you, including lapped traffic. **P** gives overall race position and the coloured badge identifies the class. Gaps use metres until the car ahead has passed the same point, then seconds. A valid lap time replaces that driver's gap for three seconds.

In **Play with friends**, new rooms start with **Each driver chooses**. Under **Computer drivers**, **Auto** adds 29 AI rivals in mixed rooms or 19 in single-class rooms, up to the available seats. **Fill the grid** brings the total to 40 cars. The host can select **Choose by car** to set the AI mix for the available seats, or switch **Car class rule** to **Lock to host’s class**. A GT3 lock lets drivers choose any of the five GT3 cars.

**Difficulty** sets the pace of the field. At 50, individual rivals can range from 42 to 58. Each keeps their own braking style, preferred line and base reaction time through qualifying, the race and restarts. How well they get the power down varies at each start. Each rival has a 1% chance of bogging down. Drivers who get away well look for gaps on the run to Turn 1. At 110 the field is closer together, and drivers push harder on corner exits and straights.

Press W, the up arrow, or the controller trigger after lights-out to launch. A new throttle press while all five red lights are on earns a drive-through. An earlier press is free, even if held through the fifth light. A throttle held from before the lights launches the car by itself 0.35 seconds after lights-out, so a press timed on the lights is the quicker start. Follow the blue pit-entry arrows by the end of lap three, or by the finish on a shorter race, to avoid disqualification. The penalty clears at pit exit. A required tyre change needs its own visit.

A/D or the arrow keys steer. S brakes. Space opens DRS on both single-seaters in eligible zones. Shift deploys electric boost on the Cinderlark Redshift and the Vesperweald Pike. C changes camera and H opens the driving guide.

Hold **J** to look left or **K** to look right, then release to return to the driving view. D-pad left and right work too. Rebind the keys in **Settings → Controls**. In cockpit, TV pod and both chase views, **Settings → Graphics & View → Look to apex** adjusts how far the camera turns into each corner. It defaults to 35%. Set it to 0% to turn it off. Manual looks take priority.

Press **G** or **D-pad up** for an engineer update. Rebind G under **Settings → Controls → Engineer update**. The engineer checks flags, pit decisions and nearby rivals. In clear air you can ask for your position. In Time Trial and qualifying you can get a sector update or the next braking corner. Wait for the radio to clear before asking again. **Settings → Race rules → Race engineer → Text only** keeps the callout without the voice.

Drive the [Cinderlark Redshift at Hallberg](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&vehicle=f1&cam=1) from the cockpit. The red bar shows braking and the green bar shows throttle. **E** shows remaining battery charge and turns green during deployment. Both wing mirrors show live views from their own positions. In tight turns a small speed and gear display appears while the wheel is tilted. Rain beads on the helmet visor.

Drive the [Rillstone Dart at Hallberg](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&vehicle=oreca&cam=1). Its display turns with the wheel. Read braking on the red bar and throttle on the green bar. The shift strip lights blue for an upshift. Lap time, tyre compound and remaining tyre life sit below the digits. **RIGHT CAM** repeats the right mirror on the dashboard. During tight turns a compact speed and gear readout returns to the HUD. Try the [wet cockpit at night](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&vehicle=oreca&cam=1&time=night&wet=1) to see the automatic wiper.

Drive the [Vesperweald Pike at Hallberg](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&vehicle=cadillac&cam=1). The wheel display shows speed, gear, RPM, lap time, tyre life and battery charge. The red bar tracks braking and the green bar tracks throttle. The lights flash blue for an upshift or the pit limiter. The left panel shows energy in MJ, lap delta or a warning. **RIGHT CAM** shares the right mirror's live feed. The mirror shortcut toggles the optional wide rear view in a race. The wiper responds to rain and spray.

Drive the [Alderrook Gale at Larch Lantern Ring](https://thetechdude124.github.io/apex-gp/?auto=styria&vehicle=aston&mode=trial&cam=1) or take it out [in the rain at night](https://thetechdude124.github.io/apex-gp/?auto=ardennes&vehicle=aston&mode=trial&cam=1&time=night&wx=wet). The fixed display shows speed, gear, RPM, brake pressure in red, throttle in green, tyre compound and life, lap time and delta. A warning takes the place of the delta. **RIGHT CAM** shows the right door mirror, including traffic off the rear quarter. The centre mirror stays live when the extra HUD strip is hidden. Press **V** during a race to toggle the strip. In rain or spray the wiper clears the windscreen automatically.

Drive the [Sablewick Swift at Larch Lantern Ring](https://thetechdude124.github.io/apex-gp/?auto=styria&mode=trial&vehicle=mclaren&cam=1). Read the gear in amber with RPM above it and speed below. The red **B** and green **T** bars show braking and throttle. Blue lights call for an upshift. The outer lamps warn of wheel lock and wheelspin. **RIGHT CAM** shares the right mirror’s live view. A compact speed and gear readout returns in tight turns. Try the [wet cockpit](https://thetechdude124.github.io/apex-gp/?auto=dunes&mode=trial&vehicle=mclaren&cam=1&wet=1) to see the automatic wiper.

Try the [Flintmere Quill cockpit at Hallberg](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&vehicle=porsche&cam=1). The display stays level as you steer. The red bar shows braking, the green bar shows throttle and the lights across the top turn blue when it's time to shift up. You can also [inspect the Flintmere Quill cockpit in the showroom](https://thetechdude124.github.io/apex-gp/showroom/?car=porsche&view=cockpit).

Try the [Emberfin Rondo at Hallberg in the rain](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&vehicle=ferrari&cam=1&wet=1). The fixed dash display shows lap time on the left, session information, warnings or lap delta in the middle, and the tyre compound and life remaining on the right. The wiper sweeps automatically in rain and spray. **RIGHT CAM** repeats the live right mirror. Each wing camera looks back from its own housing. In tight turns, a small speed and gear readout returns while your gloves cross the instruments. The mirror shortcut toggles an extra rear strip in a race.

[Drive the Ironthrush Toll in the rain](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&vehicle=mercedes&cam=1&wx=wet) or [inspect its cockpit in the showroom](https://thetechdude124.github.io/apex-gp/showroom/?car=mercedes&view=cockpit). The fixed display shows elapsed lap time under speed and tyre compound and remaining life under RPM. The red and green bars beside the gear show brake and throttle. **RIGHT CAM** repeats the passenger mirror. Press V to bring up the optional rear-view strip. The wiper starts automatically in rain or heavy spray.

**Graphics** controls how far away rivals and the time-trial ghost keep their detail. Each of the nine cars has three progressively lighter models. Your own car always uses the most detailed of the three. On Low and Medium its curved panels are built from fewer segments, and a change of Graphics reaches your car at the next session. In the default chase view, the switches happen at these approximate distances from the camera.

| Graphics | Simplified body and wheels | Coarser bodywork | Long-range silhouette |
| --- | ---: | ---: | ---: |
| Low | 12 m | 34 m | 78 m |
| Medium | 18 m | 52 m | 120 m |
| Ultra | 28 m | 80 m | 190 m |

Zoomed cameras keep more detail at a distance. The rear-view mirror chooses detail independently. A car moving closer crosses each threshold by 10% before switching back, so small changes in the gap don't make it flicker between models.

**Graphics** also sets the resolution, viewing distance and refresh rate of the rear cameras. The dashboard monitor shares the right mirror. In GT3 cockpits the optional strip shares the centre mirror. The table shows updates per second at 60 game FPS. They scale with the game frame rate, and Auto follows the active preset.

| Graphics | GT3 cockpit mirrors | Prototype and single-seater mirrors | Independent rear strip |
| --- | ---: | ---: | ---: |
| Low | 20 | 20 | 30 |
| Medium | 24 | 30 | 40 |
| Ultra | 30 | 40 | 60 |

Drive Hallberg Waldring [by day](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&time=midday&wx=cloudy) or [at night](https://thetechdude124.github.io/apex-gp/?auto=hallberg&mode=trial&time=night). Hallberg defaults to **Midday** and **Cloudy**. Choose **Night** for a floodlit main straight and softer lighting around the grandstands and along the second DRS zone from Turn 6 to the hairpin. Headlights pick out the braking boards in the forest. Turns 10 and 11 share a 200 m countdown. The pit exit returns control at the green line. [See the full 4.890 km circuit from above](https://thetechdude124.github.io/apex-gp/?auto=hallberg&inspect=overview).

Select **Fly over it** under the circuit map to open Bird’s Eye above the start/finish straight. Press **F** for the full circuit or click the map to jump. On Hallberg, use the buttons below the map to inspect the raised yellow kerb at Turn 5 and the wide one at Turn 13. The 100 m and 50 m braking boards before Turn 12 are on the left. **Esc** returns to the picker.

On any circuit, pause a single-player **Time Trial** or **Grand Prix** race with **Esc**. Choose **Options · Controls → View → Open Bird’s Eye**, or use **Bird’s Eye** on the pause menu. The session stays paused while you explore. The camera is unavailable during qualifying, replays and online races.

Click the map to jump to a corner. Move with **WASD**, descend with **Q**, climb with **E**, and hold **Shift** to fly faster. Scroll or press **− / +** to adjust speed. Drag or use the arrow keys to look around. **T** switches between tilted and overhead views, **R** returns to your section of track, and **H** hides the controls for screenshots. **Copy view** links to the same camera position and angle in a new paused session. **Esc** returns to the pause menu.

Choose low, medium or high downforce before a session. In **Advanced settings → Driving aids**, adjust differential openness from 0% (most stable) to 100% (most rotation).

**Time Trial** starts on the approach to the final turns on most circuits. Meadow Loop starts on the straight, 250 m before the timing line. At Rainbell Rise you start 100 m before the first apex of the final chicane. Cross the timing line to start your first flying lap.

**Show ghost car** is off by default. Turn it on in the Time Trial menu or on the leaderboard to see your fastest valid lap this session or the record ghost you selected. You can also pause and change **Settings → Graphics & View → Time Trial ghost car**. Your browser remembers the choice. Hiding the car keeps your lap recordings and sharing settings intact.

At Hallberg, Time Trial starts at 4,172 m, just after T13. T14 and T15 form one long left onto the pit straight. To enter the pits, take the left fork **before T14** and follow the white lines across the infield. The entry road has open grass verges until the pit wall separates it from the main straight.

Drive into the pit lane on any lap. Press **P** for blue entry arrows or press it again to cancel the request. Stop in your box to open the garage. Use **Setup** to change downforce, or open **Leaderboard** to compare valid laps from this session and the downforce used for each. Choose **Return to track** for fresh tyres and wait for green. The clock restarts when you finish the out lap. Your best time and ghost carry over.

**[Global leaderboard](https://thetechdude124.github.io/apex-gp/?leaderboard=1)** opens the top 100 for each circuit supported by the leaderboard service, split by class and dry or wet conditions. In the Time Trial garage, choose **Leaderboard → Session** for this run or **Global** for the worldwide ranking. Your personal best and rank appear even outside the top 100. All GT3 cars share one class. Equal times are ordered by when they were posted.

Valid flying laps post automatically with track limits on in fixed dry or wet conditions. Laps with a reset, flashback or autopilot stay local. If the server is unreachable, you can keep driving and the game tries again on the next lap. Open **Settings → Driver & Car** to set a public name or use the assigned alias. Uncheck **Share times and record ghosts publicly** before driving to keep new runs local. No account is needed. Your driver key stays in this browser’s site storage, so clearing site data, switching browsers or switching between the local and hosted game gives you a new identity.

**Race record ghost** starts a Time Trial with the record car and downforce. In the garage, **Use record ghost** keeps your own car and setup. **Use session ghost** switches back to your fastest valid lap. **Download ghost** saves the leader’s replay data as JSON. The [leaderboard service](tools/leaderboard/README.md) runs separately from online rooms.

Enter your driver name and choose a random or custom starting position.

## Race conditions

Choose **Time of day** and **Weather** on the main race setup. Every circuit supports every combination and remembers your choices. **Random** draws a starting condition for that setting. Qualifying uses the starting conditions, and Time Trial keeps them fixed.

In **Change → Fine tuning → Race conditions**, use **+ Change** to schedule the clock and weather separately. The first three laps stay fixed. You can schedule changes on laps 4, 7 and 10 of a ten-lap race, for example. The clock advances one step at a time through Sunrise → Morning → Midday → Afternoon → Sunset → Night → Sunrise. Weather can change in any direction between Clear, Partly cloudy, Cloudy and Rainy. Choose Random on a weather change for a surprise.

Each change can start a little early or late, keeping at least three laps between starts on the same schedule. **Transition length** blends the sky and lighting over **1–2 minutes** by default. Choose **2–3 laps** to follow the leader’s progress for three laps on circuits shorter than 5 km and two on longer ones. Rain intensity still builds or eases over one to two minutes. Headlights respond automatically to darkness and rain.

Watch the surface reading as well as the sky. Light rain can fall on dry asphalt, and a wet track can stay slippery under clearing skies. Wetting and drying each take about two to three minutes. Grip changes continuously as the track goes through **Dry**, **Damp**, **Wet** and **Soaked**. You can pit before the engineer calls for a tyre change.

## Pit stops

**Advanced Settings → Driving Aids → Pit assist** is on by default. Follow the blue arrows and steer through the pit approach. The assist brakes as needed, drives from the entry line through your stop and gives you control at the marked exit. Each driver can turn it off, including in multiplayer.

**Advanced Settings → Race → Pit speed limit** defaults to **60 km/h**. As soon as you turn into the pit lane, the HUD shows the limit, your speed and the distance to the entry line. Blue means you're above the limit and the limiter will brake for the line. Red means it is braking and green means you're within the limit.

Slow to **60 km/h** on the pit approach and the HUD will show **LIMITER ON**, even before the entry line. You can hold the throttle to maintain pit speed. The limiter keeps electric boost off until the exit line. Arrive faster and the limiter brakes the car for the entry line itself, with pit assist on or off, and the HUD shows **LIMITER BRAKING**. There is no penalty and no hold for arriving fast. A car that dives into the lane too late to slow for the line is braked inside the lane, then runs below pit speed for a moment so that the late dive gains nothing. Choose **Unlimited** to remove the limiter. The host sets this rule for everyone in a room.

With pit assist off, steer into your numbered box along the blue arrows. On keyboard, tap toward the box when **TAP LEFT** or **TAP RIGHT** appears. The car lines up along the arrows until you steer away. Switch from throttle to brake when **BRAKE** appears and aim to stop on the yellow mark. The prompt leads the red bar slightly to give you time to switch keys.

A perfect stop takes 2.15 seconds, 0.35 seconds quicker than an assisted stop. Braking early or late and parking off-centre cost time. If you overshoot, hold the brake to reverse and use the throttle to select first again.

Hold the brake while the light is red. Releasing early or pressing the throttle makes the car lurch and adds 1.5 seconds. Accelerate on green and follow the green arrows back to the fast lane. A drive-through skips the box.

## Circuit notes

The menu photos come from the game's Bird’s Eye camera. With the [development server](tools/dev/serve.py) running on port 8123, run `python3 tools/dev/menu_circuits.py 8123` in the game root to capture them in Chrome on macOS. Append circuit IDs such as `monaco ardennes` to capture just those tracks. Each view produces a 1920 × 1080 WebP and a 384 × 216 thumbnail (`-2.webp`). When adding a circuit, include its view in [the capture script](tools/dev/menu_circuits.py), add its [caption](src/circuitPhotos.js) and [rebuild the leaderboard service](tools/leaderboard/README.md#updating-the-service).

**[Kitsune Crossing](https://thetechdude124.github.io/apex-gp/?auto=suzuka&mode=trial&vehicle=f1)** follows the 5.807 km Suzuka GP layout in Mie, Japan. The opening turns descend from the grid, the esses climb the hillside, and the road dives [under the back straight](https://thetechdude124.github.io/apex-gp/?auto=suzuka&inspect=bridge) after the second Degner. The lap returns across the bridge into 130R. Look for the [Ferris wheel](https://thetechdude124.github.io/apex-gp/?auto=suzuka&inspect=wheel) over the last turn. Heights, widths and trackside buildings are approximations. The game uses one line for the grid and lap timing.

Press **P** for guidance. Finish the left half of the final chicane, then take the [right fork](https://thetechdude124.github.io/apex-gp/?auto=suzuka&inspect=pit-entry) between the markers. Brake for the limiter line before the [garages](https://thetechdude124.github.io/apex-gp/?auto=suzuka&inspect=pit-boxes). Pit assist hands back control at the [green stripe](https://thetechdude124.github.io/apex-gp/?auto=suzuka&inspect=pit-exit), while the divider is still on your left. Follow the solid white line downhill, check traffic at the [merge](https://thetechdude124.github.io/apex-gp/?auto=suzuka&inspect=pit-merge) and brake for Turn 1.

Run `node --test tests/suzuka*.test.mjs` for pit, crossover clearance, rendering and lap checks. See [the map and elevation credits](NOTICE.md) for the references.

**Tinderbox Oval** uses the counterclockwise 2.5-mile (4.023 km) oval. Each lap links two 5/8-mile straights and two 1/8-mile short chutes with four quarter-mile turns. The road widens from 50 to 60 feet as the banking rises to 9°12′. There are no raised kerbs or DRS zones. [Time Trial](https://thetechdude124.github.io/apex-gp/?auto=indianapolis&mode=trial) starts on the backstretch before Turn 3. The scoring pylon beside the timing tower shows car numbers in race order, or your times in Time Trial.

Press **P** for guidance and go left onto the flat apron between Turns 3 and 4. Follow the yellow edge through Turn 4 and brake for the **PIT ENTRY** sign. Pit assist releases you at the green stripe. Stay low through Turns 1 and 2, then check traffic and merge right onto the backstretch.

Explore [pit road](https://thetechdude124.github.io/apex-gp/?auto=indianapolis&inspect=pits), [Turn 1](https://thetechdude124.github.io/apex-gp/?auto=indianapolis&inspect=t1) and the [infield](https://thetechdude124.github.io/apex-gp/?auto=indianapolis&inspect=infield) in Bird’s Eye. The [mapped road course](https://github.com/bacinger/f1-circuits/blob/master/circuits/us-1909.geojson) has been adapted as infield scenery. The oval uses analytic arcs and straights. Banking transitions, pit layout, buildings and neighbourhood are estimates. The grid, ten team boxes and optional 60 km/h pit limit follow the game’s race rules. Run the oval checks with `node --test tests/indianapolis*.test.mjs`.

**Meadow Loop** is a flat, 2.902 km driving school circuit with four sweeping bends and two tighter turns. The road is 24 m wide, with low kerbs and paved space to steer back on. Press **R** to reset on the road if you get lost.

**Practice solo** starts you from rest. **Race 5 rivals** puts you third on the grid for three laps against beginner drivers. Wait for the red lights to go out before accelerating. An early press carries no penalty here.

Both beginner sessions have a 180 km/h cap, automatic gears and gentler steering. The first lap shows when to steer. Braking prompts stay on every lap and you control the brakes. Damage and track limit penalties are off, and practice times stay local. Choose **Grand Prix** or **Time Trial** for full speed and your usual settings.

[Drive Cobalt Harbour](https://thetechdude124.github.io/apex-gp/?auto=monaco&mode=trial&vehicle=f1&cam=1). The 3.337 km street lap has 19 turns. Climb past the chapel to the casino and use the extra low-speed steering lock at the hotel hairpin. Look for the **200** board on the right at the tunnel exit. The braking zone drops towards the harbour chicane. One DRS zone crosses the start line. If you miss the right turn before the hairpin, there’s an escape road straight ahead. Cutting either chicane invalidates a timed lap.

For the pits, press **P** to see the guide. Take the **right fork just after the penultimate corner**, before the last corner. The standard limit is 60 km/h. The garages face the harbour, so in manual mode **turn left** from the fast lane to reach your box. The pit wall ends just beyond the start line. Stay to the right of the solid white line along the shared straight, take the inside of the red-and-white island at Turn 1 and rejoin on the climb. Inspect [pit entry](https://thetechdude124.github.io/apex-gp/?auto=monaco&inspect=pit-entry), [the boxes](https://thetechdude124.github.io/apex-gp/?auto=monaco&inspect=pit-boxes) or [pit exit](https://thetechdude124.github.io/apex-gp/?auto=monaco&inspect=pit-exit) in Bird’s Eye.

The [Cobalt Harbour modelling notes](src/render/monaco/README.md) cover the mapped centreline, city blocks, harbour, elevation estimates and pit geometry. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Run `node --test tests/monaco*.test.mjs` for the circuit checks.

[Drive Poplar Park](https://thetechdude124.github.io/apex-gp/?auto=monza&mode=trial&vehicle=f1&cam=1). The 5.793 km Grand Prix layout has 11 turns. Watch for the 300 m board on the left before the first chicane. The first two chicanes have raised yellow kerbs and marked escape roads. The first DRS zone runs from the second of the twin rights towards the esses, under the old banked oval. The other is on the pit straight.

Stay right out of the long last corner and follow the blue **PIT IN** sign. Press **P** for the entry guide. The game’s standard 60 km/h limit applies between the white entry stripe and the green release line unless you select **Unlimited**. With assist on, take the wheel at the green line, stay right of the wall and merge left when the line turns dashed and the straight is clear. In Bird’s Eye, jump to [pit entry](https://thetechdude124.github.io/apex-gp/?auto=monza&inspect=pit-entry), the [garages](https://thetechdude124.github.io/apex-gp/?auto=monza&inspect=pit-boxes) or [pit exit](https://thetechdude124.github.io/apex-gp/?auto=monza&inspect=pit-exit).

Poplar Park’s [mapped centreline](https://github.com/bacinger/f1-circuits/blob/master/circuits/it-1922.geojson) was refitted through the first two chicanes and scaled to the lap distance after smoothing. The game uses one start/finish line. Elevation, camber, widths, kerb profiles, timing loops, pit dimensions and buildings are modelled estimates. Run the circuit checks with `node --test tests/monza*.test.mjs`.

[Drive the Vesperweald Pike at Pelican Banks](https://thetechdude124.github.io/apex-gp/?auto=daytona&vehicle=cadillac&mode=trial&cam=1). The 5.729 km (3.56 mi) sports car course links two infield horseshoes with the speedway’s 31° banking. Time Trial starts on the backstretch just before the back-straight chicane. Aim for a clean exit to carry speed all the way to the 18° tri-oval and the timing line.

To pit, move left onto the flat apron at **PIT ENTRY** as you come off the final banking. The default limit is 60 km/h. The numbered boxes are on the left. Pit assist hands back control at the green **END LIMIT** sign (**PIT EXIT** with the limiter disabled). Stay in the separate lane through the opening bends, check for traffic on your right and merge before the first infield horseshoe. Use [Bird’s Eye](https://thetechdude124.github.io/apex-gp/?auto=daytona&inspect=pit-boxes) to inspect the entry, boxes, exit and merge.

Run `node --test tests/daytona*.test.mjs` for the circuit checks.

Pelican Banks’ centreline uses data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Road widths, banking transitions, kerbs, pits and scenery are hand-modelled estimates. Sector splits and the backstretch DRS zone are game settings. [Pelican Banks sources and modelling notes](NOTICE.md#pelican-banks)

Millrace Steps (Emilia-Romagna, Italy) is 4.909 km. The [mapped centerline](https://github.com/bacinger/f1-circuits/blob/master/circuits/it-1953.geojson) was refit against [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) and the [circuit plan](https://www.autodromoimola.it/wp-content/uploads/2025/04/mappaTracciatoAUTO.jpg). The [operator’s elevations](https://www.autodromoimola.it/downloads/Presentazione_MICE_Autodromo_2021_EN.pdf) guide the climb to Piratella and the descent into Acque Minerali. Timing and DRS follow the [2024 FIA map](https://www.fia.com/sites/default/files/decision-document/2024%20Imola%20Event%20-%20Circuit%20Map%20Imola%202024.pdf). The kerb paint and trackside details draw on [Piastri’s 2025 pole lap](https://www.formula1.com/en/latest/article/watch-ride-onboard-with-piastri-for-pole-position-at-the-emilia-romagna.7j1NXF0VV3DOa6JlLhg2Gy). Each tyre follows one of seven kerb profiles. Climbing the yellow kerbs at Piratella and the upper chicane pushes the car back towards the track. Widths, camber, bumps, kerb dimensions and scenery are hand-modelled estimates.

At Millrace Steps, follow the **PIT** arrows on the right after the last double left. The pit assist hands control back at the green line under the **PIT EXIT** lights. Stay right of the wall and follow the arrows to the merge. Run the circuit checks with `node --test tests/santerno*.test.mjs`.

Rainbell Rise (Belgium) is 7.004 km. The road climbs out of the valley over a blind crest, with 102 m of relief across the lap. The tyre model follows six kerb profiles and recessed gravel traps. [Ardennes survey and sources](src/sim/ardennes/README.md)

At Rainbell Rise, one pit exit opens automatically for the whole grid. If every car is a single-seater, merge just past the first hairpin. If any other class joins, everyone continues past the downhill garages. **Take the wheel at the green PIT EXIT line.** On the longer route, drive the separate lane up through the two back straights when clear.

Copper Loom Circuit (Catalonia, Spain) replaces the earlier layout. The 4.657 km circuit has 14 turns, two DRS zones and the fast final sector. The track and tyre contact use the same pavement mesh. Existing Valles links still work. [Valles survey and sources](src/sim/valles/README.md)

At Copper Loom Circuit, stay right under **PIT ENTRY** and drive through the bend to the **60 km/h** boards. If enabled, pit assist takes over at the white line between the boards and releases at the white line beside the green **PIT EXIT** light. Follow the exit lane and merge left when clear.

Saffron Shelf (Saffron Dunes) uses a [mapped centerline](https://github.com/bacinger/f1-circuits/blob/master/circuits/bh-2002.geojson) scaled to 5.412 km. It defaults to a floodlit **Night** start. The road widens under braking for Turn 1 and drops away through Turn 10. Each wheel follows the raised kerbs, and grip changes across the painted runoff, artificial turf, gravel and sand. The widths, banking, roughly 18 m of elevation change, bumps and trackside structures are hand-modelled estimates.

Larch Lantern Ring (Austria) is 4.318 km. The lap climbs 65 m to the crest after the uphill hairpin. The [FIA circuit map and event notes](https://www.fia.com/news/f1-2024-austrian-grand-prix-preview) set the sector splits, three DRS zones and gravel widths. Kerbstone GP uses a single timing line for the start and finish. The pit entrance branches off after Turn 9 and the exit rejoins beyond Turn 1.

The [mapped centerline](https://github.com/bacinger/f1-circuits/blob/master/circuits/at-1969.geojson) was refitted using [basemap.at orthophotos](https://basemap.at/) (© basemap.at, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) and [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9). The [circuit operator’s specifications and footage](https://www.redbullring.com/en/track/red-bull-ring-f1-motogp-track/), [terrain tiles](https://registry.opendata.aws/terrain-tiles/) and [2024 pole lap onboard](https://www.formula1.com/en/video/onboard-max-verstappens-2024-pirelli-pole-position-award-lap-at-the-austrian-grand-prix.1803213321050954546) informed the reconstruction. Local slopes, cambers, bumps, kerb cross-sections and structures are estimates. Run `node --test tests/styria.test.mjs` to check tyre contact, boundaries, pit dividers and full dry and wet laps.

Wickwind Field (Northamptonshire, Great Britain) is 5.891 km. The road climbs gently through the first half of the lap, then drops into the heavy braking zone before the pits. The two DRS zones run along the back straights. Each tyre follows the same kerb ribs and raised blocks visible from the cockpit. [Aerodrome sources and modelling notes](src/render/aerodrome/README.md)

On Mac, double-click **Play Kerbstone GP.command** and leave its Terminal window open while playing. You can also run `python3 tools/dev/serve.py 8756` from the repository and open `http://127.0.0.1:8756/` in your browser. Opening `index.html` directly will take you there when the server is running.

Run the simulation checks with `node --test tests/*.test.mjs` using Node 22.16 or newer. Each circuit has its own files, for example `node --test tests/santerno*.test.mjs`.

## Credits

Made by Aditya Dewan and Nico Dascombe. The game has no affiliation with or endorsement from any venue, series or manufacturer.

- Rendering: three.js ([MIT license](vendor/three/LICENSE)).
- Race engineer voice: synthesised with Kokoro v1.0 (Apache 2.0), voice `bm_george`.
- Circuit centrelines: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT) and the [TUMFTM racetrack database](https://github.com/TUMFTM/racetrack-database) ([LGPL-3.0](src/sim/ardennes/LGPL-3.0.txt), see [the Ardennes notes](src/sim/ardennes/README.md)); orthophotos © basemap.at (CC BY 4.0); terrain data from the Environment Agency (OGL v3).
- Every third-party source and its licence is listed in [NOTICE.md](NOTICE.md).

Car names and circuit names are fictional. Legacy link parameters, storage keys, filenames and model identifiers retain their historical values. Model proportions, cockpit layouts and some paint schemes draw on real designs. The [model references](showroom/README.md#model-construction-and-source-provenance) and [recording notes](sound/README.md#audio-source-provenance-and-construction) document their origins. The two formula cars use new [engine recordings](sound/recordings/) by default. The original onboard banks were removed in build 43. Redistribution rights for the reference-derived designs have not been established. The game is not open source: see [LICENSE](LICENSE).
