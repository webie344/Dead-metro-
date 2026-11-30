DEAD METRO · CITY BATTLE  v1.0
================================
First-person city battle for the browser (three.js r160 from jsDelivr, no build step).

FILES
  index.html  style.css  app.js          the game (as requested: 3 files)
  manifest.webmanifest  sw.js  icons/    makes it installable from Chrome (Add to Home screen / Install app)
  assets/UAL1_Standard.glb               mannequin = every bot
  assets/guns/*.glb                      8 weapons converted from your Quaternius gun pack
  assets/ships/*.glb                     5 ships from your spaceship pack (crashed set pieces + patrol ships)
  assets/avatars/cop.glb, hero.glb       selectable lobby operators (OPERATOR tab)

YOUR OWN FILES (optional, just drop them in)
  assets/Soldier.glb    -> appears as "Soldier" in the OPERATOR tab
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
