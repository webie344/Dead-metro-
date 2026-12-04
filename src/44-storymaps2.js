/* ============================ STORY MISSIONS 6-10 =========================== */

/* ---- 6. REACTOR ZERO ---- */
MISSIONS.push({
  id: 6, name: 'REACTOR ZERO', sub: 'Operation Meltdown', diff: 4, lives: 4, half: 110, time: 2100, tier: 4, tags: ['Underground', 'Sabotage', 'Shields'],
  desc: 'Deep inside a hardened reactor complex, shield troops and commandos hold every corridor. Kill the garrison, sabotage four coolant pumps, arm the core charge and run for the tunnel.',
  look: { dim: 0.1, fog: 0x0a1014, fogD: 0.02, sun: 0.1, hemi: 0.5, env: 0.08, sunC: 0x6fa0b0 },
  build() {
    const M = newM(4), R = M.R; mGround([0.3, 0.3, 0.3]); const h = 5.2;
    const xs = [-84, -56, -28, 0, 28, 56, 84], zs = [-56, -28, 0, 28, 56];
    const names = ['ENTRY HALL', 'TURBINE A', 'TURBINE B', 'CONTROL ROOM', 'FUEL STORE', 'DECON', 'COOLANT A', 'REACTOR CORE', 'REACTOR CORE', 'COOLANT B', 'MAINTENANCE', 'SHIELD BAY', 'REACTOR CORE', 'REACTOR CORE', 'COOLANT C', 'GENERATORS', 'MONITORING', 'WASTE', 'PUMP HALL', 'COOLANT D', 'GUARD POST', 'BARRACKS', 'ARMORY', 'TUNNEL ACCESS'];
    const kinds = ['crates', 'engine', 'engine', 'consoles', 'racks', 'lab', 'engine', '', '', 'engine', 'crates', 'racks', '', '', 'engine', 'engine', 'consoles', 'crates', 'engine', 'engine', 'bunks', 'bunks', 'racks', 'crates'];
    const B = mBuilding(-84, -56, 84, 56, { h, xs, zs, names, kinds, seed: 61, roof: true, parapet: false, extraDoors: 0.5, must: [[1, 7], [2, 8], [7, 13], [8, 14], [13, 19], [14, 20], [20, 21]], win: false, c: 0x6a7076, ic: 0x7a8086, mat: 'concrete', floor: 0x55585c, ext: [{ s: 's', t: 14, w: 3.6 }, { s: 'w', t: 42, w: 3.4 }] });
    mFurnishAll(B, R);
    // central reactor core: columns of 4 rooms merged visually by a big cylinder
    emitCyl('metal', 0, 0, 0, 5, 9, { c: 0x2f7f86, seg: 24 }); addCollider(-4.6, 0, -4.6, 4.6, 5, 4.6); emitCyl('hazard', 0, 0, 0, 5.2, 0.4, { seg: 24, col: false });
    mPad(-6, 56, 6, 100, 'asphalt'); mFence(-96, -66, 96, 66, { s: [{ t: 96, w: 10 }] }, { h: 3, c: 0x6f726f });
    supplyCrate(0, 70); supplyCrate(-60, 44); supplyCrate(60, -44); mDunes(R, 105, 10);
    mPlaceSpawn(M, 0, 0, 100, 0, false); M.respawn = { x: 0, z: 92, yaw: 0 }; M.navSeeds = [[0, 80], [0, 90]];
    B.rooms.forEach((r, k) => { if (k === 7 || k === 8 || k === 12 || k === 13) { mTroopsIn(M, r, 2, { archs: ['riot', 'commando'] }); } else mTroopsIn(M, r, 2); });
    mTroopsArea(M, -90, 58, 90, 64, 4, { tag: 'yard', r: 8 });
    const pump = [B.rooms[6], B.rooms[9], B.rooms[14], B.rooms[19]].map((r, i) => ({ x: r.cx, z: r.cz, name: 'PUMP ' + (i + 1) }));
    M.cps = [{ x: -14, z: 41, r: 4, name: 'Entry Hall' }, { x: 0, z: 14, r: 4, name: 'Shield Bay' }];
    const tun = B.rooms[23]; M.objs = [
      OBJ.kill(44, 'Eliminate the reactor garrison', 'troop'),
      OBJ.use(pump, 8, 'Sabotage the four coolant pumps', 'sabotage'),
      OBJ.use([{ x: 0, z: 8, name: 'CORE' }], 8, 'Arm the core charge', 'plant', { fuse: 90, onDone: [wave(12, 4, [{ x: -40, z: 0 }, { x: 40, z: 0 }, { x: 0, z: -40 }])] }),
      OBJ.zone(0, 80, 9, 'ESCAPE through the south gate!'),
    ]; M.tunnel = tun; return M;
  },
});

/* ---- 7. IRON CONVOY ---- */
MISSIONS.push({
  id: 7, name: 'IRON CONVOY', sub: 'Operation Roadkill', diff: 5, lives: 4, half: 135, time: 2100, tier: 4, tags: ['Convoy', 'Bridge', 'Vehicle escape'],
  desc: 'A heavily armed convoy crawls along the desert highway. Destroy its escort, wire the bridge with charges and race across it in a captured vehicle before the span drops.',
  look: { dim: 0.9, fog: 0xd8b890, fogD: 0.0065, sun: 1.1 },
  build() {
    const M = newM(4), R = M.R; mGround([0.86, 0.72, 0.5]); mPad(-135, -8, 135, 8, 'asphalt', [0.8, 0.8, 0.82]); box('hazard', 0, 0, 0, 270, 0.02, 0.3, { col: false, c: 0xd9d06a });
    for (let k = 0; k < 8; k++) { const x = -100 + k * 26 + (k % 2) * 4, z = k % 2 ? 3 : -3; box('metal', x, 0.6, z, 12, 3.4, 3.0, { c: [0x5a6048, 0x6a6a58, 0x4a5440][k % 3] }); box('metal', x - 7.5, 0.6, z, 3.2, 2.4, 3.0, { c: 0x3a4030 }); for (const wx of [-4, 0, 4]) for (const wz of [-1.6, 1.6]) box('props', x + wx, 0, z + wz, 1.2, 1.2, 0.4, { c: 0x111111, col: false }); }
    for (let k = 0; k < 14; k++) { const x = -120 + k * 18, side = k % 2 ? 1 : -1; sandbags(x, side * 14, 5, 0, 1.1); if (k % 3 === 0) box('metal', x + 4, 0, side * 18, 4, 2.2, 2.2, { c: 0x4a5a3a }); }
    for (let k = 0; k < 10; k++) { const x = -120 + k * 26; box('concrete', x, 0, -26, 3, 2.2, 2.4, { c: 0xa89c80 }); box('concrete', x + 8, 0, 28, 2.4, 1.8, 2.0, { c: 0xa89c80 }); }
    for (const x of [78, 94, 110]) { for (const z of [-12, 12]) { box('concrete', x, 0, z, 3, 9, 3, { c: 0x9a948a }); } box('concrete', x, 9, 0, 3.4, 0.6, 28, { col: false, c: 0x8a847a }); }
    box('concrete', 94, 8.9, 0, 40, 0.6, 18, { col: false, c: 0x8c867c }); wallRun('concrete', 74, -9.6, 114, -9.6, 0, 1.3, 0.5, [], { c: 0xb0aa9e }); wallRun('concrete', 74, 9.6, 114, 9.6, 0, 1.3, 0.5, [], { c: 0xb0aa9e });
    for (const z of [-34, 34]) mTower(-128, z, 8); mTower(120, -30, 8); mTower(120, 30, 8); mHut(-120, 18, 4, 3); mHut(-120, -18, 4, 3); supplyCrate(-110, 12); supplyCrate(0, 14); supplyCrate(60, -14);
    mLights(-120, -20, 120, 20, 40); mDunes(R, 135, 16);
    for (const x of [-124, -116, -108, -100]) M.veh.push({ x, z: -12, yaw: 0 }); M.veh.push({ x: -112, z: 12, yaw: 0 }, { x: -96, z: 12, yaw: Math.PI });
    mPlaceSpawn(M, -128, 0, 0, -Math.PI / 2, false); M.respawn = { x: -126, z: 0, yaw: -Math.PI / 2 }; M.navSeeds = [[-126, 0], [0, 12]];
    mTroopsArea(M, -112, -24, 70, 24, 56, { r: 9 }); mTroopsArea(M, 70, -24, 118, 24, 6, { r: 8, tag: 'bridge' });
    M.cps = [{ x: -60, z: 0, r: 5, name: 'Convoy Head' }, { x: 40, z: 0, r: 5, name: 'Highway' }];
    M.objs = [
      OBJ.kill(52, 'Destroy the convoy escort', 'troop'),
      OBJ.use([{ x: 78, z: -14, name: 'PYLON A' }, { x: 94, z: 14, name: 'PYLON B' }, { x: 110, z: -14, name: 'PYLON C' }], 6, 'Wire the bridge with charges', 'plant', { fuse: 70, onDone: [wave(10, 4, [{ x: 60, z: 0 }, { x: -20, z: 0 }, { x: 0, z: 20 }])] }),
      OBJ.zone(128, 0, 9, 'DRIVE across the bridge — ESCAPE by vehicle', { veh: true }),
    ]; return M;
  },
});

/* ---- 8. PRISON BREAK ---- */
MISSIONS.push({
  id: 8, name: 'PRISON BREAK', sub: 'Operation Open Door', diff: 5, lives: 3, half: 130, time: 2400, tier: 4, tags: ['Prisoners', 'Wardens', 'Cell blocks'],
  desc: 'Six prisoners are locked in three cell blocks guarded by juggernaut wardens. Break them out, put down both wardens and escape by the north breach.',
  look: { dim: 0.3, fog: 0x1c222c, fogD: 0.0105, sun: 0.5, hemi: 0.55, env: 0.25, sunC: 0x9ab0ff },
  build() {
    const M = newM(4), R = M.R; mGround([0.38, 0.36, 0.33]); mPad(-120, -120, 120, 120, 'asphalt', [0.5, 0.5, 0.52]);
    mFence(-120, -110, 120, 110, { s: [{ t: 120, w: 10 }], n: [{ t: 120, w: 12 }] }, { h: 5, c: 0x77746c, th: 0.9 });
    const mk = (x0, z0, x1, z1, tag, seed) => mBuilding(x0, z0, x1, z1, { h: 4.6, cols: 4, rows: 2, names: Array.from({ length: 8 }, (_, i) => tag + (i + 1)), kinds: Array(8).fill('cell'), seed, extraDoors: 0.2, mat: 'concrete', c: 0x8d8a84, ic: 0x9a978f, floor: 0x55555a, ext: [{ s: 's', t: 20, w: 3.4 }, { s: 'n', t: 20, w: 3.2 }], win: false });
    const A = mk(-100, -80, -40, -50, 'CELL A', 81), Bk = mk(-30, -80, 30, -50, 'CELL B', 82), C = mk(40, -80, 100, -50, 'CELL C', 83);
    const adm = mBuilding(-40, 40, 40, 90, { h: 4.6, cols: 3, rows: 2, names: ['GATEHOUSE', 'WARDEN OFFICE', 'ARMORY', 'GUARD ROOM', 'CCTV', 'INTAKE'], kinds: ['office', 'consoles', 'racks', 'bunks', 'consoles', 'tables'], seed: 84, extraDoors: 0.5, ext: [{ s: 'n', t: 40, w: 3.6 }, { s: 's', t: 40, w: 3.6 }] });
    const can = mBuilding(-100, 40, -56, 80, { h: 4.4, cols: 2, rows: 2, names: ['KITCHEN', 'CANTEEN', 'STORES', 'LAUNDRY'], kinds: ['tables', 'tables', 'crates', 'crates'], seed: 85, extraDoors: 0.5, ext: [{ s: 'e', t: 20, w: 3.4 }] });
    const wk = mBuilding(56, 40, 100, 80, { h: 4.4, cols: 2, rows: 2, names: ['WORKSHOP', 'LIBRARY', 'CHAPEL', 'GYM'], kinds: ['crates', 'office', 'tables', 'gym'], seed: 86, extraDoors: 0.5, ext: [{ s: 'w', t: 20, w: 3.4 }] });
    for (const B of [A, Bk, C, adm, can, wk]) mFurnishAll(B, R);
    for (const [x, z] of [[-114, -104], [114, -104], [-114, 104], [114, 104], [0, -104], [0, 104]]) mTower(x, z, 9);
    for (let k = 0; k < 6; k++) { sandbags(-70 + k * 28, -20, 5, 0, 1.1); box('metal', -70 + k * 28, 0, 8, 6, 2.4, 0.3, { c: 0x6a6e6a }); } for (let k = 0; k < 5; k++) { barrel(-80 + k * 40, 0); crate(-60 + k * 30, -34, 1.2, 0, R() * 3); }
    supplyCrate(0, -30); supplyCrate(-60, 24); supplyCrate(60, 24); supplyCrate(0, 100); mLights(-100, -100, 100, 100, 28); mDunes(R, 125, 10);
    M.veh.push({ x: 0, z: 118, yaw: 0 });
    mPlaceSpawn(M, 0, 0, 122, 0, false); M.respawn = { x: 0, z: 116, yaw: 0 }; M.navSeeds = [[0, 110], [0, 0]];
    for (const B of [A, Bk, C]) B.rooms.forEach((r) => mTroopsIn(M, r, 1)); [adm, can, wk].forEach((B) => B.rooms.forEach((r) => mTroopsIn(M, r, 2)));
    mTroopsIn(M, adm.rooms[1], 1, { archs: ['juggernaut'], tag: 'boss' }); mTroopsIn(M, Bk.rooms[5], 1, { archs: ['juggernaut'], tag: 'boss' });
    mTroopsArea(M, -110, -40, 110, 30, 22, { r: 10 }); mTroopsArea(M, -100, 92, 100, 104, 6, { r: 8 });
    const hs = [[A.rooms[1], 'CELL A'], [A.rooms[6], 'CELL A'], [Bk.rooms[2], 'CELL B'], [Bk.rooms[7], 'CELL B'], [C.rooms[0], 'CELL C'], [C.rooms[5], 'CELL C']].map(([r, n], i) => ({ x: r.cx, z: r.cz, name: 'PRISONER ' + (i + 1) }));
    M.hostages = hs; M.cps = [{ x: 0, z: 100, r: 4, name: 'Front Gate' }, { x: 0, z: 20, r: 4, name: 'Prison Yard' }];
    M.objs = [
      OBJ.use(hs, 4, 'Break out the six prisoners', 'free'),
      OBJ.kill(2, 'Put down both wardens', 'boss'),
      OBJ.zone(0, -122, 10, 'Escape through the north breach', {}),
    ]; return M;
  },
});

/* ---- 9. FORTRESS KHAN ---- */
MISSIONS.push({
  id: 9, name: 'FORTRESS KHAN', sub: 'Operation Iron Gate', diff: 5, lives: 3, half: 125, time: 2700, tier: 5, tags: ['Fortress', 'Powder stores', 'Juggernauts'],
  desc: 'A walled stronghold guarded by elite commandos and juggernauts. Break the garrison, blow the three powder stores and fight your way out through the main gate.',
  look: { dim: 0.55, fog: 0x7a6a58, fogD: 0.0095, sun: 0.75, sunC: 0xffb070 },
  build() {
    const M = newM(5), R = M.R; mGround([0.76, 0.62, 0.42]); mPad(-8, 70, 8, 130, 'gravel', [0.85, 0.8, 0.7]);
    mFence(-96, -96, 96, 96, { s: [{ t: 96, w: 14 }] }, { h: 6, th: 1.4, c: 0xa8987a });
    for (const [x, z] of [[-96, -96], [96, -96], [-96, 96], [96, 96], [0, -96], [-48, 96], [48, 96]]) { box('plaster', x, 0, z, 9, 11, 9, { c: 0xb4a484 }); box('concrete', x, 11, z, 10, 0.4, 10, { c: 0x8a7e66, col: false }); }
    const keep = mBuilding(-36, -70, 36, -12, { h: 5.2, cols: 4, rows: 2, names: ['GREAT HALL', 'ARMORY', 'WAR ROOM', 'POWDER STORE A', 'BARRACKS', 'KITCHEN', 'TREASURY', 'CHAPEL'], kinds: ['tables', 'racks', 'consoles', 'crates', 'bunks', 'tables', 'crates', 'tables'], seed: 91, extraDoors: 0.5, must: [[0, 1], [1, 2], [2, 3]], c: 0xbcae8e, ic: 0xc8bc9e, ext: [{ s: 's', t: 36, w: 4 }, { s: 's', t: 14, w: 3.4 }] });
    const arm = mBuilding(-84, -40, -50, 0, { h: 4.4, cols: 2, rows: 2, names: ['POWDER STORE B', 'MUNITIONS', 'SMITHY', 'STABLES'], kinds: ['crates', 'racks', 'crates', 'crates'], seed: 92, extraDoors: 0.5, c: 0xbcae8e, ic: 0xc8bc9e, ext: [{ s: 'e', t: 20, w: 3.4 }, { s: 's', t: 17, w: 3.4 }] });
    const bar = mBuilding(50, -40, 84, 0, { h: 4.4, cols: 2, rows: 2, names: ['POWDER STORE C', 'MESS', 'QUARTERS', 'GUARDHOUSE'], kinds: ['crates', 'tables', 'bunks', 'consoles'], seed: 93, extraDoors: 0.5, c: 0xbcae8e, ic: 0xc8bc9e, ext: [{ s: 'w', t: 20, w: 3.4 }, { s: 's', t: 17, w: 3.4 }] });
    const gh = mBuilding(-30, 40, 30, 76, { h: 4.4, cols: 3, rows: 1, names: ['GATE GUARD', 'CAPTAIN', 'ARMS RACK'], kinds: ['bunks', 'office', 'racks'], seed: 94, extraDoors: 0.6, c: 0xbcae8e, ic: 0xc8bc9e, ext: [{ s: 'n', t: 15, w: 3.4 }, { s: 'n', t: 45, w: 3.2 }, { s: 's', t: 30, w: 3.6 }] });
    for (const B of [keep, arm, bar, gh]) mFurnishAll(B, R);
    for (let k = 0; k < 8; k++) { const x = -70 + k * 20; box('wood', x, 0, 20 + (k % 2) * 8, 3.2, 2.2, 2.4, { c: 0x6b4a2a }); box('plaster', x, 2.2, 20 + (k % 2) * 8, 3.6, 0.2, 2.8, { c: 0xb03a2a, col: false }); }
    for (let k = 0; k < 6; k++) { sandbags(-70 + k * 28, 30, 5, 0, 1.1); barrel(-72 + k * 28, 34); } box('concrete', 0, 0, 0, 5, 1.1, 5, { c: 0x8a7e66 }); emitCyl('concrete', 0, 1.1, 0, 1.4, 1.2, { c: 0x7a7058, seg: 12 });
    supplyCrate(0, 14); supplyCrate(-40, 30); supplyCrate(40, 30); supplyCrate(0, -4); supplyCrate(0, 88); mDunes(R, 125, 12);
    M.veh.push({ x: -16, z: 112, yaw: 0 });
    mPlaceSpawn(M, 0, 0, 120, 0, false); M.respawn = { x: 0, z: 112, yaw: 0 }; M.navSeeds = [[0, 100], [0, 20]];
    keep.rooms.forEach((r, k) => mTroopsIn(M, r, k === 0 ? 4 : 3)); [arm, bar].forEach((B) => B.rooms.forEach((r) => mTroopsIn(M, r, 3))); gh.rooms.forEach((r) => mTroopsIn(M, r, 3));
    for (const r of [keep.rooms[2], arm.rooms[1], bar.rooms[1]]) mTroopsIn(M, r, 1, { archs: ['juggernaut'] });
    mTroopsArea(M, -90, -90, 90, -8, 12, { r: 9 }); mTroopsArea(M, -90, 4, 90, 36, 16, { r: 9 }); mTroopsArea(M, -90, 80, 90, 92, 6, { r: 8 });
    M.cps = [{ x: 0, z: 90, r: 4, name: 'Gatehouse' }, { x: 0, z: 14, r: 4, name: 'Courtyard' }];
    const pa = keep.rooms[3], pb = arm.rooms[0], pc = bar.rooms[0];
    M.objs = [
      OBJ.kill(70, 'Break the fortress garrison', 'troop'),
      OBJ.use([{ x: pa.cx, z: pa.cz, name: 'POWDER A' }, { x: pb.cx, z: pb.cz, name: 'POWDER B' }, { x: pc.cx, z: pc.cz, name: 'POWDER C' }], 8, 'Plant charges in the three powder stores', 'plant', { fuse: 130, onDone: [wave(14, 5, [{ x: 0, z: 30 }, { x: -60, z: 20 }, { x: 60, z: 20 }])] }),
      OBJ.zone(0, 114, 10, 'Break out through the main gate!'),
    ]; return M;
  },
});

/* ---- 10. DEAD METRO : final assault ---- */
MISSIONS.push({
  id: 10, name: 'DEAD METRO', sub: 'Operation Final Stop', diff: 5, lives: 3, half: 135, time: 3600, tier: 5, tags: ['Final', 'General Voss', 'Doomsday device'],
  desc: 'The last stand. Fight through the metro citadel, execute General Voss, arm both doomsday devices and reach the evac train before the station is wiped from the map.',
  look: { dim: 0.12, fog: 0x1a0f12, fogD: 0.0125, sun: 0.3, hemi: 0.45, env: 0.1, sunC: 0xff7050 },
  build() {
    const M = newM(5), R = M.R; mGround([0.3, 0.26, 0.26]); mPad(-130, -130, 130, 130, 'asphalt', [0.4, 0.4, 0.42]);
    const xs = [-80, -54, -28, 0, 28, 54, 80], zs = [-60, -30, 0, 30, 60];
    const names = ['PLATFORM A', 'TICKET HALL', 'CONCOURSE', 'CONTROL', 'CONCOURSE', 'TICKET HALL', 'PLATFORM B', 'SIGNAL ROOM', 'MAINTENANCE', 'GENERATORS', 'SERVER HUB', 'ARMORY', 'BARRACKS', 'DEVICE ROOM A', 'POWER HALL', 'COMMAND BUNKER', 'GENERAL VOSS', 'SECURITY', 'BARRACKS II', 'DEVICE ROOM B', 'DEPOT', 'LOCKERS', 'MESS', 'WAR ROOM'];
    const kinds = ['crates', 'tables', 'tables', 'consoles', 'tables', 'tables', 'crates', 'consoles', 'crates', 'engine', 'server', 'racks', 'bunks', '', 'engine', 'consoles', 'consoles', 'consoles', 'bunks', '', 'crates', 'crates', 'tables', 'consoles'];
    const B = mBuilding(-80, -60, 80, 60, { h: 5.4, xs, zs, names, kinds, seed: 101, extraDoors: 0.5, must: [[3, 9], [9, 15], [15, 16], [14, 15], [16, 17], [13, 14], [19, 20], [8, 14]], mat: 'concrete', c: 0x6a6460, ic: 0x7a746e, floor: 0x4a4848, parapet: false, ext: [{ s: 's', t: 80, w: 4.4 }, { s: 'w', t: 75, w: 3.4 }, { s: 'e', t: 75, w: 3.4 }, { s: 'n', t: 80, w: 3.4 }] });
    mFurnishAll(B, R);
    for (const z of [-6, 6]) box('metal', 0, 0, z * 0 + (z < 0 ? -58 : 58), 150, 0.3, 0.3, { col: false, c: 0x333333 });
    mPad(-6, 60, 6, 132, 'asphalt'); mPad(-6, -132, 6, -60, 'asphalt'); mFence(-110, -110, 110, 110, { s: [{ t: 110, w: 12 }], n: [{ t: 110, w: 12 }] }, { h: 4, c: 0x5a5856 });
    // evac train
    box('metal', 0, 0.5, -122, 40, 3.2, 3.4, { c: 0x8a2a2a }); for (let k = -18; k <= 18; k += 6) box('props', k, 1.6, -123.8, 3.0, 1.0, 0.05, { c: 0xd9c070, col: false }); box('metal', 22, 0.5, -122, 6, 3.2, 3.4, { c: 0x2a2f36 });
    for (const [x, z] of [[-104, -104], [104, -104], [-104, 104], [104, 104]]) mTower(x, z, 9);
    for (let k = 0; k < 10; k++) { sandbags(-90 + k * 20, 76, 5, 0, 1.1); sandbags(-90 + k * 20, -76, 5, 0, 1.1); } for (let k = 0; k < 6; k++) { car(-80 + k * 30, 90, 0.2, { burnt: true }); barrel(-70 + k * 26, 82); }
    supplyCrate(0, 80); supplyCrate(-60, -76); supplyCrate(60, -76); supplyCrate(0, -84); supplyCrate(-40, 20); supplyCrate(40, -20); mLights(-100, -100, 100, 100, 30); mDunes(R, 135, 8);
    M.veh.push({ x: -12, z: 120, yaw: 0 }, { x: 12, z: 120, yaw: 0 });
    mPlaceSpawn(M, 0, 0, 126, 0, false); M.respawn = { x: 0, z: 118, yaw: 0 }; M.navSeeds = [[0, 100], [0, 70]];
    B.rooms.forEach((r, k) => { if (k === 16) { mTroopsIn(M, r, 1, { archs: ['general'], tag: 'general' }); mTroopsIn(M, r, 4, { archs: ['commando', 'juggernaut'] }); } else if (k === 13 || k === 19) mTroopsIn(M, r, 3, { archs: ['commando', 'riot'] }); else mTroopsIn(M, r, 3); });
    mTroopsArea(M, -105, 64, 105, 105, 14, { r: 10 }); mTroopsArea(M, -105, -105, 105, -64, 10, { r: 10 });
    const da = B.rooms[13], db = B.rooms[19];
    M.cps = [{ x: 0, z: 90, r: 4, name: 'Station Forecourt' }, { x: 0, z: 40, r: 4, name: 'Concourse' }];
    M.objs = [
      OBJ.kill(70, 'Break the citadel garrison', 'troop'),
      OBJ.kill(1, 'Execute General Voss', 'general'),
      OBJ.use([{ x: da.cx, z: da.cz, name: 'DEVICE A' }, { x: db.cx, z: db.cz, name: 'DEVICE B' }], 9, 'Arm both doomsday devices', 'plant', { fuse: 90, onDone: [wave(14, 5, [{ x: 0, z: 90 }, { x: 0, z: -90 }, { x: -90, z: 0 }, { x: 90, z: 0 }])] }),
      OBJ.zone(0, -114, 9, 'Reach the EVAC TRAIN!'),
    ]; return M;
  },
});
