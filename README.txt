DEAD METRO · CITY BATTLE  v1.0
================================
First-person city battle for the browser (three.js r160 from jsDelivr, no build step).

FILES
  index.html  style.css  app.js          the game (as requested: 3 files)
  manifest.webmanifest  sw.js  icons/    makes it installable from Chrome (Add to Home screen / Install app)
  assets/guns/*.glb                      8 weapons converted from your Quaternius gun pack
  assets/ships/*.glb                     5 ships from your spaceship pack (crashed set pieces + patrol ships)

YOUR OWN FILES (optional, just drop them in)
  assets/car.glb        -> export your Skoda .blend as GLB (Blender: File > Export > glTF 2.0, .glb) and every
                           parked car in the city is swapped for it (scaled to ~4.4 m, burnt cars are darkened)

HOSTING
  Upload the whole folder to any static host (Vercel, Netlify, GitHub Pages). Chrome needs HTTPS for the
  install prompt. Open the site, tap the "Install" button in the lobby (or Chrome menu > Install app).
  When you change files, bump VER in sw.js so phones pick up the update.

CONTROLS
  Touch : left stick = move (push fully = sprint), drag right side = look, red button = fire (a second fire
          button on the left), scope = ADS, chevron = jump, running-man = crouch / slide, plus reload, swap,
          medkit/frag/UAV buttons.
  PC    : WASD, mouse, LMB fire, RMB aim, Shift sprint, C / Ctrl crouch-slide, Space jump, R reload, Q swap,
          G frag, F tactical, Esc pause.

GAMEPLAY
  Lobby: pick mode (Team Deathmatch / Free For All), bot skill, primary + secondary weapon, 3 perks,
  2 equipment slots, operator model and camo. Everything is saved on the device.
  Every enemy you drop turns into an ammo box: walk over it to refill. Kill streaks call a gunship.

KNOWN LIMITS
  - This build was verified with headless logic tests and a real-browser UI test, but the 3D scene itself
    could not be rendered on a GPU in my sandbox. If something looks off on your phone, send a screenshot.
  - Bots move on the ground floor; you can climb roofs and garage decks (they will shoot up at you).

v1.1 fixes
- Bots/characters now hold guns with TWO hands (left-hand IK), run upright (aim pose on the torso, run cycle on the legs), and every avatar (Soldier/Cop/Hero/Mannequin) faces the same way as its gun.
- First-person arms are the real arms of your selected avatar GLB (no more JS-made arms).
- Third-person camera: press V (or the person icon, top right) to switch view.
- Audio: fixed the non-finite AudioParam error.

v1.2: performance + update fixes
- Auto quality per device (phones start on LOW), automatic resolution scaling while playing, half-rate shadows limited to nearby buildings, bloom/MSAA only on HIGH, distant bots animate less often.
- Settings > Graphics can still be changed manually. Version shows bottom-left in the lobby (v1.2.0). If you still see an older number, clear site data / reinstall the PWA.


v1.3: custom characters + moves
- GLB mannequin/avatars REMOVED (they caused the lag). Every character is now built from code (light merged meshes), so graphics are back on HIGH by default.
- Operator tab: full customiser (skin, hair style/colour, headwear, face gear, top, shirt/trouser/vest colour, vest, backpack), 5 presets + Random.
- Guns are the same GLBs but smaller on characters.
- New moves: sprint-slide, PRONE (Z / button), DODGE ROLL (Alt or X / button, 1.5s cooldown, brief invulnerability), dolphin dive (sprint then prone), jump/land, mantle, throw, reload, hit-flinch, 4 death animations.
- 11 enemy types: Rifleman, Rusher, Heavy, Marksman, Riot (shield), Phantom, Medic (heals), Juggernaut (boss), Scout, Commando, Bandit. They slide, roll, hop, crouch and go prone.

v1.4: cars, realistic soldiers, new places
- DRIVABLE CARS (the two Turbo Rush cars) are parked around the streets and the desert yard. Walk up and press E (or the ENTER button) to get in/out.
  Drive: stick or WASD. Fire button = NITRO. Jump/Crouch = handbrake (drift). Mouse/right-stick looks around the chase camera. You can run enemies over.
  Parked cars also work as cover. You take half damage while inside. They are shown on the minimap (yellow; green when you are driving).
- Soldiers rebuilt with tactical detail: ACH/tactical helmets with NVG mount, boonie, balaclava, gas mask, gaiter, skull mask, radio headset, plate carrier with mag pouches/radio/MOLLE, knee pads, cargo pockets, tall boots, gloves with fingers, beards, and camo (desert/woodland/urban/snow/night). Customise everything in the Operator tab (6 presets + Random).
- Map grew from 232 m to 312 m: a desert yard rings the city with a refinery tower (climbable scaffold decks + gantry ramp), geodesic dome, water tower, armoured vehicle park, smokestacks and boiler house, hazard bunker, container fort with catwalk bridge, guard towers, dunes and dry brush. The ground is now sand coloured.

v1.5: STORY MODE
  Lobby > STORY tab: 10 very hard missions, each unlocked by finishing the one before.
  1 Black Roof (parachute onto a military base roof, kill 30 troops, plant the bomb in the engine room, escape)
  2 Dry Well (night oil depot, charges on 3 tanks, escape by vehicle)   3 Harbor Siege (free 5 hostages, kill the Harbour Master)
  4 Glass Tower (roof drop, steal intel, kill the Colonel, extract from the roof)   5 Radar Ridge (3 radar bombs, hold the LZ)
  6 Reactor Zero (shield troops, sabotage 4 pumps, arm the core)   7 Iron Convoy (destroy convoy, wire the bridge, drive across)
  8 Prison Break (free 6 prisoners, kill both wardens)   9 Fortress Khan (3 powder stores, juggernauts)   10 Dead Metro (General Voss, 2 devices, evac train)
  Enemies never respawn. You have limited lives (4 early, 3 late). Checkpoints heal you. Hold E / tap USE at glowing markers to plant, free, hack.
  Enemy skill rises from Veteran to the hidden Elite and Mythic levels.
