/* ============================ STORY MISSIONS 1-5 ============================ */
const OBJ = {
  kill: (n, label, tag) => ({ t: 'kill', n, tag, label }),
  use: (sites, hold, label, act, o = {}) => ({ t: 'use', act, sites, hold, label, ...o }),
  zone: (x, z, r, label, o = {}) => ({ t: 'zone', at: { x, z, y: o.y }, r, label, ...o }),
};
const wave = (n, tier, at, o = {}) => ({ n, tier, at, hunt: true, tag: 'wave', ...o });

/* ---- 1. BLACK ROOF : military base ---- */
MISSIONS.push({
  id: 1, name: 'BLACK ROOF', sub: 'Operation Dead Drop', diff: 2, lives: 4, half: 125, time: 1500, tier: 1, tags: ['Parachute drop', 'Bomb', '30 troops'],
  desc: 'Jump from the aircraft onto the roof of a fortified military base. Clear the 30 troops garrisoned in every department, plant the bomb in the engine room and get out through the gate before it blows.',
  look: { dim: 1, fogD: 0.0075 },
  build() {
    const M = newM(1), R = M.R; mGround([0.83, 0.71, 0.5]); const h = 4.2;
    const xs = [-60, -42, -24, 24, 42, 60], zs = [-34, -12, 12, 34];
    const names = ['BARRACKS A', 'ARMORY', 'ENGINE ROOM', 'COMMS', 'BRIEFING', 'MESS HALL', 'GYMNASIUM', 'OPERATIONS HALL', 'MEDICAL BAY', 'LABORATORY', 'BARRACKS B', 'SUPPLY DEPOT', 'COMMAND CENTRE', 'SERVER ROOM', 'GARAGE'];
    const kinds = ['bunks', 'racks', 'engine', 'consoles', '', 'tables', 'gym', 'consoles', 'med', 'lab', '', 'crates', 'consoles', 'server', 'crates'];
    const stA = { x: -58.2, zs: 32.9, dir: -1 }, stB = { x: 58.2, zs: -32.9, dir: 1 }, holes = [];
    holes.push({ x0: stA.x - 1.0, x1: stA.x + 1.0, z0: 27.6, z1: 33.5 }, { x0: stB.x - 1.0, x1: stB.x + 1.0, z0: -33.5, z1: -27.6 });
    const B = mBuilding(-60, -34, 60, 34, { h, xs, zs, names, kinds, seed: 11, holes, must: [[2, 7], [7, 12], [10, 11], [4, 9]], extraDoors: 0.45, ext: [{ s: 's', t: 60, w: 3.6 }, { s: 'w', t: 45, w: 3.2 }, { s: 'e', t: 45, w: 3.2 }] });
    steps(stA.zs, stA.x, 'z', -1, 1.8, 0, B.roofTop, 10, 0.5); steps(stB.zs, stB.x, 'z', 1, 1.8, 0, B.roofTop, 10, 0.5);
    mFurnishAll(B, R); mRoofProps(B, R, holes, 9); box('hazard', 0, B.roofTop, 6, 12, 0.05, 12, { col: false, c: 0xd9d06a });
    for (const k of [10, 4]) { const r = B.rooms[k]; crate(r.cx, r.cz, 1.2, 0, 0.4); crate(r.cx + 2, r.cz + 1, 1.0, 0, 1); }
    // yard
    mFence(-98, -72, 98, 100, { s: [{ t: 98, w: 12 }] }, { h: 3.2 });
    mPad(-6, 34, 6, 128, 'asphalt'); mPad(-6, 100, 6, 128, 'asphalt'); mPad(-98, 34, 98, 46, 'asphalt', [0.9, 0.9, 0.9]);
    for (const [x, z] of [[-92, -66], [92, -66], [-92, 94], [92, 94]]) mTower(x, z, 7.5);
    mHut(-14, 96, 4, 3); mHut(14, 96, 4, 3); sandbags(-8, 86, 6, 0, 1.1); sandbags(8, 86, 6, 0, 1.1); jersey(-4, 74, 0); jersey(4, 74, 0);
    for (let k = 0; k < 4; k++) container(-84 + k * 7, 0, -58, 0, 1 + (k % 4)); container(-84, 0, -55.4, 0.1, 2); container(80, 0, -60, 1.57, 3); container(80, 0, -52, 1.57, 1);
    mTank(80, 56, 5, 7, 0xc9c4b6); mTank(90, 56, 5, 7, 0xc9c4b6); mTank(-80, 58, 4.5, 6, 0xc9c4b6);
    for (const [x, z] of [[-70, 66], [-62, 66], [-54, 66]]) { box('plaster', x, 0, z, 6, 2.8, 5, { c: 0x77786a }); box('concrete', x, 2.8, z, 6.4, 0.25, 5.4, { c: 0x6a6a64 }); }
    barrel(30, 60); barrel(31, 61.2); crate(-30, 58, 1.2); crate(-31.4, 58.4, 1); sandbags(40, 52, 5, 0.3, 1.1); supplyCrate(-25, 40); supplyCrate(25, 40); supplyCrate(0, 56);
    mLights(-90, -60, 90, 90, 30); mDunes(R, 110, 24);
    M.veh.push({ x: 56, z: 72, yaw: Math.PI / 2 }, { x: 62, z: 72, yaw: Math.PI / 2 }, { x: -40, z: 70, yaw: 0 });
    // landing zone, extraction
    mPlaceSpawn(M, 0, 95, 126, 0, true); M.respawn = { x: 0, z: 6, y: B.roofTop, yaw: 0 }; M.navSeeds = [[0, 60], [0, 20]];
    mPad(-9, 104, 9, 122, 'hazard', [1, 0.9, 0.5], 0.02);
    // troops: 30 in departments
    const per = [3, 3, 3, 2, 2, 3, 2, 3, 1, 1, 2, 2, 3, 0, 0]; let got = 0;
    B.rooms.forEach((r, k) => { if (per[k]) got += mTroopsIn(M, r, per[k], k === 2 ? { archs: ['heavy', 'riot', 'commando'] } : k === 8 ? { archs: ['medic'] } : undefined); });
    mTroopsArea(M, -92, 50, 92, 90, 6, { tag: 'yard', r: 10 });
    M.engine = B.rooms[2];
    M.cps = [{ x: 0, z: 22, r: 3.5, name: 'Command Centre' }, { x: 0, z: -4, r: 3.5, name: 'Operations Hall' }];
    M.objs = [
      OBJ.kill(30, 'Eliminate the 30 troops in the base', 'troop'),
      OBJ.use([{ x: 0, z: -22.5, name: 'ENGINE ROOM' }], 8, 'Plant the bomb in the engine room', 'plant', { fuse: 100, onDone: [wave(10, 2, [{ x: 0, z: 90 }, { x: -50, z: 70 }, { x: 50, z: 70 }])] }),
      OBJ.zone(0, 113, 9, 'ESCAPE through the gate before it blows!'),
    ]; return M;
  },
});

/* ---- 2. DRY WELL : oil depot at night ---- */
MISSIONS.push({
  id: 2, name: 'DRY WELL', sub: 'Operation Black Gold', diff: 3, lives: 4, half: 130, time: 1500, tier: 2, tags: ['Night', 'Fuel tanks', 'Vehicle escape'],
  desc: 'A fortified refinery feeds the enemy war machine. Clear the depot, set charges on three storage tanks and escape in a vehicle through the north gate before the whole field goes up.',
  look: { dim: 0.18, fog: 0x0e131c, fogD: 0.012, sun: 0.35, hemi: 0.45, env: 0.15, sunC: 0x8fa8ff },
  build() {
    const M = newM(2), R = M.R; mGround([0.42, 0.37, 0.3]); mPad(-8, -128, 8, 128, 'asphalt'); mPad(-110, -10, 110, 6, 'asphalt');
    mFence(-110, -100, 110, 100, { s: [{ t: 110, w: 12 }], n: [{ t: 110, w: 12 }] }, { h: 3.2, c: 0x8f8a80 });
    const tanks = [[-64, -56], [-34, -64], [46, -58], [72, -48], [-70, 62]]; for (const [x, z] of tanks) mTank(x, z, 11, 9.5, 0xb3aea2);
    for (const [x, z] of [[-64, -56], [-34, -64], [46, -58]]) mPad(x - 14, z - 14, x + 14, z + 14, 'concrete', [0.8, 0.8, 0.78]);
    const pump = mBuilding(-30, 14, 30, 46, { h: 4.4, cols: 3, rows: 1, names: ['PUMP HALL', 'MANIFOLD', 'CONTROL'], kinds: ['engine', 'crates', 'consoles'], seed: 21, extraDoors: 0.6, ext: [{ s: 'n', t: 15, w: 3.6 }, { s: 'n', t: 45, w: 3.2 }, { s: 's', t: 30, w: 3.2 }], xs: [-30, -6, 12, 30], zs: [14, 46] });
    const admin = mBuilding(52, 20, 100, 56, { h: 4.2, cols: 3, rows: 2, names: ['OFFICES', 'DISPATCH', 'SECURITY', 'ARCHIVE', 'BREAK ROOM', 'LOCKERS'], kinds: ['office', 'consoles', 'racks', 'crates', 'tables', 'crates'], seed: 22, extraDoors: 0.5, ext: [{ s: 'w', t: 18, w: 3.4 }, { s: 'n', t: 24, w: 3.2 }] });
    const wh = mBuilding(-102, 24, -52, 56, { h: 6, cols: 2, rows: 2, names: ['WAREHOUSE', 'REPAIR BAY', 'PARTS STORE', 'FOREMAN'], kinds: ['crates', 'crates', 'racks', 'office'], seed: 23, extraDoors: 0.5, ext: [{ s: 'e', t: 14, w: 4 }, { s: 'n', t: 25, w: 3.4 }] });
    for (const B of [pump, admin, wh]) mFurnishAll(B, R);
    for (let x = -50; x < 56; x += 6) box('metal', x, 0, -34, 0.6, 0.7, 5.6, { c: 0x6a5a40 });         // pipe run
    for (let k = 0; k < 5; k++) container(-100 + k * 7, 0, -90, 0, 1 + k % 4); mTower(-104, -94, 8); mTower(104, -94, 8); mTower(-104, 94, 8); mTower(104, 94, 8);
    mHut(-14, 94, 4, 3); mHut(14, 94, 4, 3); mHut(-14, -94, 4, 3); mHut(14, -94, 4, 3); sandbags(-6, 80, 5, 0, 1.1); sandbags(6, -80, 5, 0, 1.1); sandbags(30, -20, 4, 0.8, 1.1); sandbags(-24, -22, 4, -0.5, 1.1);
    for (let k = 0; k < 10; k++) barrel(rr(-90, 90), rr(-14, 12)); for (const [x, z] of [[-20, -30], [22, -26], [60, -12], [-52, 8]]) crate(x, z, 1.3, 0, rr(0, 3)); supplyCrate(-6, 70); supplyCrate(8, -72); supplyCrate(60, 6);
    mLights(-100, -90, 100, 90, 28); mDunes(R, 125, 22);
    M.veh.push({ x: -10, z: 100 - 22, yaw: 0 }, { x: 14, z: 76, yaw: 0 }, { x: 40, z: -8, yaw: Math.PI / 2 }, { x: -44, z: -10, yaw: -Math.PI / 2 }, { x: 8, z: -66, yaw: Math.PI }, { x: -6, z: -20, yaw: 0 });
    mPlaceSpawn(M, 0, 0, 122, 0, false); M.respawn = { x: 0, z: 112, yaw: 0 }; M.navSeeds = [[0, 100], [0, 0]];
    mTroopsArea(M, -100, -80, 100, -20, 14, { r: 9 }); mTroopsArea(M, -100, -8, 100, 10, 4, { r: 9 }); mTroopsIn(M, pump.rooms[0], 3); mTroopsIn(M, pump.rooms[1], 1); mTroopsIn(M, pump.rooms[2], 2);
    admin.rooms.forEach((r) => mTroopsIn(M, r, 1)); wh.rooms.forEach((r) => mTroopsIn(M, r, 2)); mTroopsArea(M, -100, 60, 100, 90, 4, { r: 9 });
    M.cps = [{ x: 0, z: 60, r: 4, name: 'Main Road' }, { x: 0, z: -2, r: 4, name: 'Cross Road' }];
    const site = (x, z) => ({ x, z: z + 13.5 });
    M.objs = [
      OBJ.kill(30, 'Clear the depot of enemy troops', 'troop'),
      OBJ.use([{ ...site(-64, -56), name: 'TANK 1' }, { ...site(-34, -64), name: 'TANK 2' }, { ...site(46, -58), name: 'TANK 3' }], 7, 'Set charges on the three fuel tanks', 'plant', { fuse: 110, onDone: [wave(10, 3, [{ x: 0, z: -92 }, { x: 0, z: 90 }, { x: -90, z: 0 }])] }),
      OBJ.zone(0, -122, 9, 'ESCAPE by VEHICLE through the north gate', { veh: true }),
    ]; return M;
  },
});

/* ---- 3. HARBOR SIEGE ---- */
MISSIONS.push({
  id: 3, name: 'HARBOR SIEGE', sub: 'Operation Lifeline', diff: 3, lives: 4, half: 135, time: 1800, tier: 2, tags: ['Hostages', 'Boss', 'Dockyard'],
  desc: 'Five hostages are held across the dockyard. Free them from the warehouses and containers, take down the Harbour Master and reach the pier for extraction.',
  look: { dim: 0.7, fog: 0x8aa0b0, fogD: 0.009, sun: 0.85 },
  build() {
    const M = newM(2), R = M.R; mGround([0.52, 0.5, 0.47]); mPad(-130, -130, 96, 130, 'asphalt', [0.62, 0.62, 0.64]);
    emitQuad('tile', 96, -200, 330, 200, -0.35, (x, z) => [x / 9, z / 9], [0.1, 0.22, 0.3]);
    wallRun('concrete', 97, -130, 97, -6, 0, 2.6, 1.0, [], { c: 0x8f8d86 }); wallRun('concrete', 97, 6, 97, 130, 0, 2.6, 1.0, [], { c: 0x8f8d86 });
    box('wood', 112, 0, 0, 30, 0.5, 9, { c: 0x7a6548 }); for (let x = 100; x < 126; x += 6) { box('wood', x, 0.5, -4.2, 0.4, 0.9, 0.4, { c: 0x4a3a28 }); box('wood', x, 0.5, 4.2, 0.4, 0.9, 0.4, { c: 0x4a3a28 }); }
    box('metal', 150, -3, -40, 90, 9, 22, { c: 0x2c3a46, col: false }); box('metal', 150, 6, -40, 70, 6, 14, { c: 0x9aa0a4, col: false });
    mFence(-130, -130, 96, 130, { s: [{ t: 113, w: 12 }] }, { h: 3.0, c: 0x8d8a82 });
    const w1 = mBuilding(-110, -100, -50, -50, { h: 6.2, cols: 3, rows: 2, names: ['COLD STORE', 'LOADING', 'CUSTOMS', 'OFFICE', 'CAGE', 'STORES'], kinds: ['crates', 'crates', 'office', 'office', 'crates', 'racks'], seed: 31, extraDoors: 0.5, ext: [{ s: 's', t: 15, w: 4 }, { s: 'e', t: 12, w: 4 }] });
    const w2 = mBuilding(-30, -110, 40, -60, { h: 6.2, cols: 3, rows: 2, names: ['BOND STORE', 'PACKING', 'CAGE', 'WATCH ROOM', 'TOOLS', 'FREEZER'], kinds: ['crates', 'crates', 'crates', 'consoles', 'racks', 'crates'], seed: 32, extraDoors: 0.5, ext: [{ s: 's', t: 35, w: 4 }, { s: 'w', t: 12, w: 4 }] });
    const w3 = mBuilding(-110, 40, -50, 90, { h: 6.2, cols: 3, rows: 2, names: ['WAREHOUSE', 'SORTING', 'CAGE', 'PORT OFFICE', 'LOCKERS', 'ARCHIVE'], kinds: ['crates', 'crates', 'crates', 'office', 'crates', 'racks'], seed: 33, extraDoors: 0.5, ext: [{ s: 'n', t: 15, w: 4 }, { s: 'e', t: 38, w: 4 }] });
    const hm = mBuilding(40, 30, 84, 62, { h: 4.4, cols: 2, rows: 2, names: ['HARBOUR MASTER', 'RADIO ROOM', 'CHART ROOM', 'CREW QUARTERS'], kinds: ['consoles', 'consoles', 'tables', 'bunks'], seed: 34, extraDoors: 0.6, ext: [{ s: 'w', t: 14, w: 3.4 }, { s: 'e', t: 16, w: 3.2 }] });
    for (const B of [w1, w2, w3, hm]) mFurnishAll(B, R);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { if ((r + k) % 3 === 0 && r) continue; container(-20 + k * 14, 0, -20 + r * 7, 0, 1 + ((r + k) % 4)); if (R() < 0.4) container(-20 + k * 14, 2.6, -20 + r * 7, 0.05, 1 + ((r + 2 * k) % 4)); }
    for (const [x, z] of [[70, -80], [70, 80]]) { for (const [a, b] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) box('metal', x + a, 0, z + b, 0.7, 18, 0.7, { c: 0xc9772a }); box('metal', x, 18, z, 8, 0.8, 10, { c: 0xc9772a }); box('metal', x + 14, 17, z, 30, 0.7, 0.7, { c: 0xc9772a, col: false }); }
    mHut(104, -110, 4, 3); mTower(-122, -122, 8); mTower(88, -122, 8); mTower(-122, 122, 8); mTower(88, 122, 8);
    for (let k = 0; k < 8; k++) barrel(rr(-100, 80), rr(-30, 30)); for (const [x, z] of [[20, 50], [-20, 20], [30, -50], [-70, -20]]) { crate(x, z, 1.3, 0, rr(0, 3)); sandbags(x + 4, z + 3, 4, rr(0, 3), 1.1); } supplyCrate(-5, 100); supplyCrate(60, 0); supplyCrate(-40, 0);
    mLights(-120, -120, 90, 120, 30); mDunes(R, 135, 14);
    M.veh.push({ x: 8, z: 90, yaw: 0 }, { x: -20, z: 100, yaw: 0 });
    mPlaceSpawn(M, 0, 0, 126, 0, false); M.respawn = { x: 0, z: 118, yaw: 0 }; M.navSeeds = [[0, 110], [20, 0]];
    mTroopsIn(M, w1.rooms[0], 2); w1.rooms.slice(1).forEach((r) => mTroopsIn(M, r, 2)); w2.rooms.forEach((r) => mTroopsIn(M, r, 2)); w3.rooms.forEach((r) => mTroopsIn(M, r, 2));
    mTroopsArea(M, -20, -30, 80, 30, 6, { r: 8 }); mTroopsArea(M, -30, 30, 36, 110, 5, { r: 8 }); hm.rooms.slice(1).forEach((r) => mTroopsIn(M, r, 2));
    const mr = hm.rooms[0]; mTroopsIn(M, mr, 1, { archs: ['juggernaut'], tag: 'boss' }); mTroopsIn(M, mr, 2, { archs: ['commando'] });
    const hs = [[w1.rooms[4], 'COLD STORE'], [w2.rooms[2], 'BOND STORE'], [w3.rooms[2], 'CAGE'], [w3.rooms[5], 'ARCHIVE'], [w2.rooms[5], 'FREEZER']].map(([r, n]) => ({ x: r.cx, z: r.cz, name: n }));
    M.hostages = hs; M.cps = [{ x: 0, z: 100, r: 4, name: 'Gate' }, { x: 20, z: 0, r: 4, name: 'Container Yard' }];
    M.objs = [
      OBJ.use(hs, 4, 'Free the five hostages', 'free', { onStart: [] }),
      OBJ.kill(1, 'Take down the Harbour Master', 'boss'),
      OBJ.zone(122, 0, 8, 'Reach the pier for extraction'),
    ]; return M;
  },
});

/* ---- 4. GLASS TOWER : roof drop, steal intel, kill colonel, back to the roof ---- */
MISSIONS.push({
  id: 4, name: 'GLASS TOWER', sub: 'Operation Skyfall', diff: 4, lives: 4, half: 120, time: 1800, tier: 3, tags: ['Parachute drop', 'Intel', 'Assassination'],
  desc: 'Drop onto the roof of the enemy headquarters. Break into the vault, steal the launch codes, eliminate Colonel Rhode — then fight your way back UP to the roof for extraction.',
  look: { dim: 0.45, fog: 0x2a3140, fogD: 0.0085, sun: 0.55, hemi: 0.7, env: 0.5, sunC: 0xa6b8ff },
  build() {
    const M = newM(3), R = M.R; mGround([0.4, 0.38, 0.34]); const h = 6.0;
    const xs = [-72, -48, -24, 0, 24, 48, 72], zs = [-40, -13, 13, 40];
    const names = ['LOBBY', 'CAFETERIA', 'LEGAL', 'FINANCE', 'MARKETING', 'MAIL ROOM', 'SECURITY', 'DATA CENTRE', 'THE VAULT', 'BOARDROOM', 'SERVER FARM', 'ARCHIVE', 'HR', 'COLONEL RHODE', 'EXECUTIVE SUITE', 'RECEPTION', 'GYM', 'SUPPLY'];
    const kinds = ['tables', 'tables', 'office', 'office', 'office', 'crates', 'consoles', 'server', 'racks', 'tables', 'server', 'racks', 'office', 'consoles', 'office', 'tables', 'gym', 'crates'];
    const stA = { x: -70.2, zs: 38.8, dir: -1 }, stB = { x: 70.2, zs: -38.8, dir: 1 }, holes = [{ x0: stA.x - 1, x1: stA.x + 1, z0: 33.5, z1: 39.4 }, { x0: stB.x - 1, x1: stB.x + 1, z0: -39.4, z1: -33.5 }];
    const B = mBuilding(-72, -40, 72, 40, { h, xs, zs, names, kinds, seed: 41, holes, must: [[7, 13], [13, 14], [8, 9], [6, 7], [14, 15]], extraDoors: 0.45, bigWin: true, ext: [{ s: 's', t: 72, w: 4 }, { s: 'w', t: 53, w: 3.4 }] });
    steps(stA.zs, stA.x, 'z', -1, 1.8, 0, B.roofTop, 11, 0.5); steps(stB.zs, stB.x, 'z', 1, 1.8, 0, B.roofTop, 11, 0.5);
    B.rooms[12].kind = ''; B.rooms[0].kind = ''; B.rooms[5].kind = 'crates'; B.rooms[17].kind = 'crates'; mFurnishAll(B, R); mRoofProps(B, R, holes, 10); box('hazard', 0, B.roofTop, 0, 14, 0.05, 14, { col: false, c: 0xd9d06a });
    mPad(-90, 40, 90, 64, 'asphalt'); mPad(-8, 40, 8, 125, 'asphalt');
    for (let k = 0; k < 7; k++) { const x = -60 + k * 20; box('concrete', x, 0, 52, 4, 0.6, 3, { c: 0x6a6a68 }); tree(x, 46, 4.6); }
    for (const [x, z] of [[-96, -30], [96, -30], [-96, 30], [96, 30]]) { box('plaster', x, 0, z, 10, 4, 14, { c: 0x55585c }); box('concrete', x, 4, z, 10.6, 0.3, 14.6, { c: 0x4a4a48 }); }
    for (let k = 0; k < 6; k++) { car(-60 + k * 8, 58, 0.1, { burnt: k % 3 === 0 }); } jersey(-6, 66, 0); jersey(6, 66, 0); sandbags(0, 72, 6, 0, 1.1); supplyCrate(-20, 56); supplyCrate(30, 56);
    mLights(-80, -60, 80, 90, 28); mDunes(R, 118, 12);
    M.veh.push({ x: 20, z: 80, yaw: 0 });
    mPlaceSpawn(M, 0, 100, 112, 0, true); M.respawn = { x: 0, z: 4, y: B.roofTop, yaw: 0 }; M.navSeeds = [[0, 90], [0, 50]];
    const per = [3, 3, 3, 2, 3, 2, 3, 3, 3, 3, 3, 2, 2, 3, 2, 2, 2, 2];
    B.rooms.forEach((r, k) => { if (k === 13) { mTroopsIn(M, r, 1, { archs: ['juggernaut'], tag: 'boss' }); mTroopsIn(M, r, 3, { archs: ['commando'] }); } else if (k === 8) mTroopsIn(M, r, 3, { archs: ['riot', 'heavy', 'commando'] }); else if (per[k]) mTroopsIn(M, r, per[k]); });
    mTroopsArea(M, -80, 44, 80, 62, 8, { tag: 'yard', r: 10 });
    M.cps = [{ x: 0, z: 30, r: 4, name: 'Lobby' }, { x: 0, z: 0, r: 4, name: 'Floor Centre' }];
    const v = B.rooms[8]; M.objs = [
      OBJ.use([{ x: v.cx, z: v.cz, name: 'VAULT TERMINAL' }], 10, 'Download the launch codes in the vault', 'intel'),
      OBJ.kill(1, 'Eliminate Colonel Rhode', 'boss'),
      OBJ.zone(0, 0, 8, 'Return to the ROOF for extraction (hold 20s)', { y: B.roofTop, hold: 20, onStart: [wave(12, 3, [{ x: 0, z: 30 }, { x: -50, z: 0 }, { x: 50, z: 0 }])] }),
    ]; return M;
  },
});

/* ---- 5. RADAR RIDGE ---- */
MISSIONS.push({
  id: 5, name: 'RADAR RIDGE', sub: 'Operation Blind Eye', diff: 4, lives: 4, half: 130, time: 2100, tier: 3, tags: ['Trenches', 'Bombs', 'Last stand'],
  desc: 'Fight across the fortified ridge, destroy three radar installations, then hold the extraction point against wave after wave of reinforcements.',
  look: { dim: 0.85, fog: 0xc8a888, fogD: 0.0075, sun: 1.0 },
  build() {
    const M = newM(3), R = M.R; mGround([0.8, 0.66, 0.46]);
    // trench lines and rock walls give the ridge its layered feel
    for (const z of [-14, 22, 58]) for (let k = 0; k < 7; k++) { if (k === 3) continue; box('concrete', -108 + k * 36, 0, z, 18, 1.5, 1.2, { c: 0xa28c6a }); sandbags(-108 + k * 36, z + 1.2, 12, 0, 1.0); }
    mPad(-6, 0, 6, 128, 'asphalt');
    const dish = (x, z) => { emitCyl('metal', x, 0, z, 1.6, 6, { c: 0x9a9fa3, seg: 12 }); addCollider(x - 1.6, 0, z - 1.6, x + 1.6, 6, z + 1.6); emitCyl('metal', x, 6, z, 7, 1.6, { c: 0xd7d9d6, seg: 20, r2: 1.2 }); addCollider(x - 5, 5.5, z - 5, x + 5, 8, z + 5); box('hazard', x, 0, z + 3.6, 7, 0.08, 1.0, { col: false }); box('props', x, 0, z - 4.5, 3, 2, 2, { c: 0x4d5a3a }); };
    dish(-70, -88); dish(0, -96); dish(70, -88);
    const B1 = mBuilding(-110, -64, -62, -20, { h: 4.2, cols: 2, rows: 2, names: ['BARRACKS', 'MESS', 'OPS', 'RADIO'], kinds: ['bunks', 'tables', 'consoles', 'consoles'], seed: 51, extraDoors: 0.5, ext: [{ s: 's', t: 12, w: 3.4 }, { s: 'e', t: 22, w: 3.2 }] });
    const B2 = mBuilding(62, -64, 110, -20, { h: 4.2, cols: 2, rows: 2, names: ['ARMORY', 'GENERATORS', 'BUNKS', 'MEDICAL'], kinds: ['racks', 'engine', 'bunks', 'med'], seed: 52, extraDoors: 0.5, ext: [{ s: 's', t: 36, w: 3.4 }, { s: 'w', t: 22, w: 3.2 }] });
    const B3 = mBuilding(-20, -64, 20, -40, { h: 4.2, cols: 2, rows: 1, names: ['CONTROL', 'ANALYSIS'], kinds: ['consoles', 'server'], seed: 53, extraDoors: 0.5, ext: [{ s: 's', t: 20, w: 3.4 }] });
    for (const B of [B1, B2, B3]) mFurnishAll(B, R);
    for (let k = 0; k < 6; k++) { mBunker(-100 + k * 40, 70, 0); mBunker(-90 + k * 36, 36, 0); } for (let k = 0; k < 8; k++) { sandbags(-80 + k * 22, 18, 4, 0, 1.1); barrel(-90 + k * 25, 22); }
    mFence(-120, -120, 120, 120, {}, { h: 2.4, c: 0x8a8070 }); for (const [x, z] of [[-114, 112], [114, 112], [-114, -112], [114, -112]]) mTower(x, z, 8);
    supplyCrate(-30, 60); supplyCrate(30, 60); supplyCrate(0, 30); supplyCrate(-40, -30); supplyCrate(40, -30); mLights(-100, -100, 100, 100, 40); mDunes(R, 130, 14);
    M.veh.push({ x: -10, z: 118, yaw: Math.PI }, { x: 12, z: 118, yaw: Math.PI });
    mPlaceSpawn(M, 0, 0, 116, 0, false); M.respawn = { x: 0, z: 110, yaw: 0 }; M.navSeeds = [[0, 100], [0, 20]];
    [B1, B2, B3].forEach((B) => B.rooms.forEach((r) => mTroopsIn(M, r, 3)));
    mTroopsArea(M, -110, 28, 110, 108, 18, { r: 10 }); mTroopsArea(M, -110, 4, 110, 40, 10, { r: 8 }); mTroopsArea(M, -100, -110, 100, -70, 8, { r: 8 });
    M.cps = [{ x: 0, z: 50, r: 4, name: 'Lower Terrace' }, { x: 0, z: 10, r: 4, name: 'Middle Terrace' }, { x: 0, z: -60, r: 4, name: 'Summit' }];
    M.objs = [
      OBJ.kill(45, 'Clear the ridge of troops', 'troop'),
      OBJ.use([{ x: -70, z: -80, name: 'RADAR 1' }, { x: 0, z: -88, name: 'RADAR 2' }, { x: 70, z: -80, name: 'RADAR 3' }], 8, 'Plant charges on the three radar dishes', 'plant', { fuse: 150 }),
      OBJ.zone(0, 100, 10, 'Defend the extraction point (hold 45s)', { hold: 45, onStart: [wave(10, 3, [{ x: -90, z: 60 }, { x: 90, z: 60 }, { x: 0, z: 60 }]), wave(10, 4, [{ x: -90, z: 30 }, { x: 90, z: 30 }], { delay: 18 }), wave(8, 4, [{ x: 0, z: 40 }], { delay: 32 })] }),
    ]; return M;
  },
});
