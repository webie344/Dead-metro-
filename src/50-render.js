/* ============================ RENDERER & SCENE ============================ */
const SUN_DIR = V3(-0.55, 0.42, -0.72).normalize();      // low golden-hour sun
const CHUNKS = [];
let sunLight, hemi, skyMesh, viewScene, viewCam, grade, flashLight;
const QUAL = {
  low:    { pr: 0.7, shadow: 0, bloom: false, aa: false, post: false, tex: 256, fogD: 0.0085, parts: 100, fireLights: false },
  medium: { pr: 1.0, shadow: 1024, bloom: false, aa: false, post: false, tex: 512, fogD: 0.0072, parts: 220, fireLights: false },
  high:   { pr: 1.6, shadow: 2048, bloom: true, aa: !TOUCH, post: true, tex: 512, fogD: 0.0066, parts: 420, fireLights: true },
};
const GRADE = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, hurt: { value: 0 }, vig: { value: 0.32 }, grain: { value: 0.035 }, sat: { value: 1.08 }, flash: { value: 0 }, low: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, hurt, vig, grain, sat, flash, low; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
  void main(){ vec2 d = vUv - 0.5; float r = dot(d,d); vec2 off = d * r * 0.012 * (1.0 + hurt*2.0);
    vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
    float l = dot(c, vec3(0.299,0.587,0.114)); c = mix(vec3(l), c, sat * (1.0 - low*0.6));
    c *= 1.0 - r * vig * 2.2; c += (h(vUv * 900.0) - 0.5) * grain;
    c = mix(c, vec3(0.75,0.03,0.03), hurt * smoothstep(0.1, 0.55, r) * 0.9); c += flash; gl_FragColor = vec4(c, 1.0); }`,
};
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN_DIR.clone() }, time: { value: 0 }, dim: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sun; uniform float time; uniform float dim;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*noise(p); p *= 2.03; a *= 0.5; } return s; }
    void main(){ vec3 d = normalize(vP); float y = max(d.y, 0.0);
      vec3 zen = vec3(0.26,0.42,0.68), hor = vec3(0.93,0.78,0.60), low = vec3(0.50,0.44,0.40);
      vec3 col = mix(hor, zen, pow(y, 0.55)); if (d.y < 0.0) col = mix(hor, low, clamp(-d.y*4.0, 0.0, 1.0));
      float sd = max(dot(d, normalize(sun)), 0.0); col += vec3(1.0,0.72,0.42) * (pow(sd, 6.0) * 0.45 + pow(sd, 220.0) * 3.0);
      if (d.y > 0.0) { vec2 uv = d.xz / (d.y + 0.25) * 1.3 + time * 0.004; float c = smoothstep(0.45, 0.8, fbm(uv * 2.2)); vec3 cc = mix(vec3(0.95,0.78,0.62), vec3(0.42,0.40,0.46), c*0.6); col = mix(col, cc, c * 0.7 * smoothstep(0.0, 0.25, d.y)); }
      col *= dim; if (dim < 0.9 && d.y > 0.04) { vec2 sp = floor(d.xz / (d.y + 0.3) * 140.0); col += vec3(step(0.9965, hash(sp))) * (1.0 - dim); } gl_FragColor = vec4(col, 1.0); }`,
  });
}
function initRenderer(canvas) {
  const q = QUAL[G.quality] || QUAL.medium;
  const r = new THREE.WebGLRenderer({ canvas, antialias: q.aa && !G.settings.noaa, powerPreference: 'high-performance', alpha: false, stencil: false });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = G.settings.brightness; r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = q.shadow > 1024 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; r.autoClear = false;
  G.renderer = r; G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(G.settings.fov, innerWidth / innerHeight, 0.05, 700);
  viewScene = new THREE.Scene(); viewCam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.02, 10);
  viewScene.add(new THREE.HemisphereLight(0xdfe8f5, 0x5a4a3a, 1.5)); const vd = new THREE.DirectionalLight(0xffe0b8, 2.4); vd.position.set(-0.5, 1, 0.8); viewScene.add(vd); viewScene.add(viewCam);
  applySize();
}
function applySize() {
  const r = G.renderer, q = QUAL[G.quality] || QUAL.medium, pr = Math.max(0.4, Math.min(devicePixelRatio || 1, q.pr) * (G.dyn || 1)); r.setPixelRatio(pr); r.setSize(innerWidth, innerHeight, false);
  G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); viewCam.aspect = G.camera.aspect; viewCam.updateProjectionMatrix();
  if (G.composer) { G.composer.setPixelRatio(pr); G.composer.setSize(innerWidth, innerHeight); }
  if (G.fx) G.fx.setScale();
}
function initPost() {
  const q = QUAL[G.quality] || QUAL.medium; G.composer = null; G.bloom = null; if (!q.post) return;
  try {
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: q.aa ? 4 : 0 });
    const c = new EffectComposer(G.renderer, rt); c.addPass(new RenderPass(G.scene, G.camera));
    const vp = new RenderPass(viewScene, viewCam); vp.clear = false; vp.clearDepth = true; G.viewPass = vp; c.addPass(vp);
    if (q.bloom) { G.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.7, 0.88); c.addPass(G.bloom); }
    grade = new ShaderPass(GRADE); c.addPass(grade); c.addPass(new OutputPass()); G.composer = c; applySize();
  } catch (e) { console.warn('post-processing off', e); G.composer = null; }
}
let _rf = 0, _cullT = 0;
function renderFrame() {
  const r = G.renderer; r.toneMappingExposure = G.settings.brightness; _rf++; r.shadowMap.needsUpdate = (_rf & 1) === 0;
  if (grade) { grade.uniforms.time.value = G.t % 100; }
  if (G.composer) { G.composer.render(); return; }
  r.clear(); r.render(G.scene, G.camera); if (G.state === 'play' || G.state === 'paused') { r.clearDepth(); r.render(viewScene, viewCam); }
}
function setupLighting() {
  const q = QUAL[G.quality] || QUAL.medium, s = G.scene;
  s.fog = new THREE.FogExp2(0xcdb89a, q.fogD); s.background = null;
  skyMesh = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), skyMaterial()); skyMesh.renderOrder = -10; skyMesh.frustumCulled = false; s.add(skyMesh);
  try { const pm = new THREE.PMREMGenerator(G.renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(100, 16, 12), skyMaterial())); s.environment = pm.fromScene(es, 0.02).texture; pm.dispose(); for (const m of Object.values(MAT)) if (m.envMapIntensity !== undefined) m.envMapIntensity = m === MAT.props ? 0.55 : 0.35; } catch (e) { console.warn('env map', e); }
  hemi = new THREE.HemisphereLight(0xb4c8e4, 0x6e5e4a, 1.25); s.add(hemi);
  sunLight = new THREE.DirectionalLight(0xffcf98, 3.4); sunLight.castShadow = q.shadow > 0;
  if (q.shadow) { sunLight.shadow.mapSize.set(q.shadow, q.shadow); const c = sunLight.shadow.camera; c.left = -48; c.right = 48; c.top = 48; c.bottom = -48; c.near = 1; c.far = 220; sunLight.shadow.bias = -0.0003; sunLight.shadow.normalBias = 0.05; }
  s.add(sunLight, sunLight.target);
  flashLight = new THREE.PointLight(0xffc070, 0, 14, 2); s.add(flashLight);
}
function updateSun(px, pz) {
  if (!sunLight) return; if (G.t - _cullT > 0.4) { _cullT = G.t; for (const m of CHUNKS) { if (!m.userData.cast) continue; const s = m.geometry.boundingSphere; m.castShadow = hyp(s.center.x - px, s.center.z - pz) - s.radius < 70; } } const step = 96 / (sunLight.shadow.mapSize.x || 1024); const sx = Math.round(px / step) * step, sz = Math.round(pz / step) * step;
  sunLight.target.position.set(sx, 0, sz); sunLight.position.set(sx + SUN_DIR.x * 120, SUN_DIR.y * 120, sz + SUN_DIR.z * 120); sunLight.target.updateMatrixWorld();
  if (skyMesh) { skyMesh.position.set(px, 0, pz); skyMesh.material.uniforms.time.value = G.t; }
}
/* turn the accumulated arrays into meshes */
function finalizeWorld() {
  const root = new THREE.Group(); root.name = 'city'; const noCast = new Set(['ground', 'roadH', 'asphalt', 'sidewalk', 'gravel', 'tile']);
  for (const k of Object.keys(ACC)) {
    const a = ACC[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(a.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(a.col, 3));
    g.setIndex(a.pos.length / 3 > 65000 ? new THREE.Uint32BufferAttribute(a.idx, 1) : new THREE.Uint16BufferAttribute(a.idx, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, MAT[a.mat]); m.userData.cast = !noCast.has(a.mat) && (QUAL[G.quality] || QUAL.medium).shadow > 0; m.castShadow = m.userData.cast; m.receiveShadow = true; root.add(m); CHUNKS.push(m);
  }
  for (const k of Object.keys(ACC)) delete ACC[k];
  // signs
  for (const s of SIGNS) { const t = signTexture(s.text, { w: 512, h: Math.round(512 * s.h / s.w), size: Math.round(52 * s.h / 1.4) + 12, ...s.o }); const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: t, color: 0xd8d8d8 })); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry; root.add(m); }
  // crashed ships
  for (const sp of SHIP_SPOTS) { const g = G.assets.ships[sp.i]; if (!g) continue; const o = g.scene.clone(true); o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); const p = new THREE.Group(); p.add(o); o.scale.setScalar(sp.sc); p.position.set(sp.x, sp.y + 0.15, sp.z); p.rotation.order = 'YXZ'; p.rotation.set(sp.pitch, sp.ry, sp.roll); root.add(p); }
  if (G.assets.car && CAR_SPOTS.length) {
    const src = G.assets.car.scene, bb = new THREE.Box3().setFromObject(src), sz = bb.getSize(V3()), long = Math.max(sz.x, sz.z), s = 4.4 / long, rot = sz.z > sz.x ? Math.PI / 2 : 0, ctr = bb.getCenter(V3());
    for (const c of CAR_SPOTS) { const o = src.clone(true), p = new THREE.Group(); o.scale.setScalar(s); o.rotation.y = rot; o.position.set(-ctr.x * s, -bb.min.y * s, -ctr.z * s); if (Math.abs(rot) > 0) { o.position.set(-ctr.z * s, -bb.min.y * s, ctr.x * s); } o.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; if (c.burnt) { q.material = q.material.clone(); q.material.color.multiplyScalar(0.18); } } }); p.add(o); p.position.set(c.x, 0.02, c.z); p.rotation.y = c.ry; root.add(p); }
  }
  G.scene.add(root); G.world = { root };
}
