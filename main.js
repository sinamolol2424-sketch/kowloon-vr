// 구룡성채 수리점 웹 VR — 둘러보기, 가방 집기, 총 조립
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { Intro, PlaceCard } from './intro.js';
import { Posters, SPOTS as POSTER_SPOTS } from './posters.js';
import { Flyers } from './flyers.js';
import { RaidHelp } from './helpers.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { Bench, GUNS } from './assembly.js';
import { makePanel, makeRaidPanel, makeEscapePanel, makeRepairedPanel, makeGameOverPanel, sound, loopClip, preloadSounds, won, figWrap, CODE_HAN, figBox, figText, figBar, figFit, FIG } from './ui.js';
import { Game } from './game.js';
import { Nav } from './nav.js';
import { Police, Shutter, POLICE } from './police.js';
import { PoliceAlarm } from './alarm.js';
import { TrustPanel } from './trust.js';
import { Days } from './days.js';
import { Ledger } from './ledger.js';
import { Street } from './street.js';
import { Repair } from './repair.js';
import { Arrest } from './arrest.js';
import { loadHands, makeHand, HANDS } from './hands.js';
import { Guns, poseInHand } from './guns.js';
import { Customer } from './customer.js';
import { NAMES as NEIGHBOR_NAMES } from './dialogue.js';
import { Routes } from './routes.js';
import { Guide } from './guide.js';
import { settings, SettingsPanel } from './settings.js';

const LIGHT = 1.3;             // 구운 빛은 밝은 곳을 눌러 준 곡선(0~1)으로 저장되어 있다 (Tools/web_shop.py)
const EYE = 1.8;              // 건물을 높이 1.2배로 키워서 실제보다 조금 높다
const $ = id => document.getElementById(id);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;        // 유니티 화면 정도의 어두움. 설정판 '밝기'로 바꾼다
renderer.xr.enabled = true;
// 화질: 퀘스트 2·1 은 가볍게, 그 밖(퀘스트 3·PC)은 고화질. 주소 끝 ?q=lite / ?q=hq 로 바꿀 수 있다
const Q = new URLSearchParams(location.search).get('q');
const HQ = Q ? Q !== 'lite' : !/Quest 2|Quest;|Quest\)/.test(navigator.userAgent);
const HEADSET = /OculusBrowser|Quest/.test(navigator.userAgent);      // 실제 퀘스트 브라우저 (노트북 에뮬레이터는 해상도 배율을 제대로 처리하지 못해 화면이 비뚤어진다)
if (HEADSET && HQ) renderer.xr.setFramebufferScaleFactor(1.25);
renderer.xr.setFoveation(HEADSET ? (HQ ? 0.25 : 0.6) : 0);   // 0 = 가장자리도 흐리게 하지 않음 (에뮬레이터·PC)
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));
// 시작 화면 메뉴 02 VR로 들어가기 · 03 조작법 (12/7 팀 Figma 「01 시작 화면」)
let loaded = false, xrOk = null;                  // 건물을 다 불러오기 전에는 VR 로도 못 들어감
function vrReady() {
  const on = loaded && xrOk;
  $('vr').classList.toggle('off', !on);
  $('vrnote').textContent = xrOk === false ? '이 기기는 VR 안 됨' : !loaded ? '불러오는 중' : xrOk ? '헤드셋에서 바로' : '헤드셋 연결 필요';
  document.getElementById('VRButton')?.classList.toggle('off', !on);
}
navigator.xr?.isSessionSupported('immersive-vr').then(ok => { xrOk = ok; vrReady(); }).catch(() => { xrOk = false; vrReady(); });
if (!navigator.xr) xrOk = false;
vrReady();
$('vr').onclick = () => { if (loaded && !$('vr').classList.contains('off')) document.getElementById('VRButton')?.click(); };
$('howtoBtn').onclick = () => { $('howto').hidden = !$('howto').hidden; };

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0a09);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 60);
const rig = new THREE.Group();          // 발 위치. VR 에서는 헤드셋이 이 안에서 움직인다
const lift = new THREE.Group();         // 키 높이 설정
rig.add(lift);
lift.add(camera);
let liftY = 0, crouchK = 0, crouchOn = false;          // 수그리기 (낮은 덕트)
const CROUCH = 0.9;
/** 6층 기는 덕트 안 (map.js 의 strip 자리): 저절로 수그린다 */
function inDuct(p) { return p.y < 19 && Math.abs(p.x + 7.2) < 0.75 && Math.abs(p.z) < 4.6; }
/** 노트북 VR 에뮬레이터에서만: 마우스로 헤드셋을 돌리다 생기는 옆 기울기(roll)를 없앤다. 머리 위치를 축으로 lift 를 돌려 화면을 수평으로 */
const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3();
function levelView() {
  _q.copy(rig.quaternion).multiply(camera.quaternion);
  _e.setFromQuaternion(_q, 'YXZ');
  _t.setFromEuler(_e.set(_e.x, _e.y, 0, 'YXZ'));
  lift.quaternion.copy(rig.quaternion).invert().multiply(_t).multiply(_q.copy(camera.quaternion).invert());
  _p.copy(camera.position).applyQuaternion(lift.quaternion);
  lift.position.set(0, liftY - CROUCH * crouchK, 0).add(camera.position).sub(_p);
}
scene.add(rig);
scene.add(new THREE.HemisphereLight(0xffe2b8, 0x3a3430, 1.7));
// 사람·손에 든 물건만 비추는 불빛 (건물은 구운 빛이라 영향 없음). 내 머리에 붙어 따라다녀서 가까이 온 사람 얼굴이 보인다
const faceLight = new THREE.PointLight(0xffd6a0, 2.2, 7, 1.1);
faceLight.position.set(0, 0.25, 0.1);
camera.add(faceLight);
scene.fog = new THREE.FogExp2(0x0b0907, 0.02);     // 먼 골목이 어둠에 묻히게   // 손에 드는 물건용 (건물은 구운 빛)
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (!renderer.xr.isPresenting) renderer.setSize(innerWidth, innerHeight);
});

const zones = { z7: [], z6: [], zf: [], za: [] };
let flyers = null;       // 안 보이는 층은 그리지 않는다
// ---------- 불러오기 ----------
const loader = new GLTFLoader();
loader.setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/'));
let map, floor, portals = [];
const grabbables = [];       // 손에 들 수 있는 것: userData.kind = 'bag' | 'gun'
let routes = null, bench = null, bagModel = null, game = null, nav = null, police = null, shutter = null, solid = null, street = null, arrest = null, guns = null, repair = null, guide = null, help = null;

/** 사람 모델: 금속 값 때문에 어둠 속에서 거의 안 보여서, 금속을 빼고 피부·옷 색이 살짝 스스로 보이게 */
function personLook(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) {
      m.metalness = 0; m.metalnessMap = null; m.roughness = 0.85;
      if (m.map) { m.emissiveMap = m.map; m.emissive = new THREE.Color(0x4a4038); }
      m.needsUpdate = true;
    }
  });
  return root;
}
function bakedMaterial(m, mesh) {
  const lit = new THREE.MeshBasicMaterial({ map: m.map, color: m.color, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, vertexColors: !!mesh.geometry.attributes.color });
  if (lit.vertexColors) lit.color.multiplyScalar(LIGHT);
  if (m.emissive && m.emissive.getHex() !== 0 && (!m.emissiveMap || /CRT|Neon|Win_|Bulb/.test(m.name))) {        // 전구·네온·화면은 스스로 빛난다
    lit.vertexColors = false;
    lit.color.copy(m.emissive);
    lit.map = m.emissiveMap || m.map;
  }
  if (m.map) m.map.anisotropy = HQ ? 8 : 4;
  return lit;
}

// 12/9 팀: 수리점 한가운데 바닥 공구 상자에 몸이 끼임 → 지우고 그 자리를 걸을 수 있게 (유니티에서도 뺌, 건물을 다시 구우면 원래 없음)
// 12/9 팀: 음식점 뒷문 밖 8번 뒷골목의 쓰레기봉투·상자·에어컨·화분·종이 더미가 길을 막음 → 지우고 골목 바닥을 메움
const CUT = [
  { mesh: /^z7_metal_tool_chest$/, min: [-1.05, 21.5, -6.1], max: [-0.27, 22.4, -5.48], floor: [-0.66, -5.79], half: [0.45, 0.36] },
  { mesh: /^z7_(AC_Unit|Cardboard|Plant|Plastic_Red|TrashBag|Paint_Cream)$/, min: [5.0, 21.5, -20.62], max: [7.65, 22.8, -17.95], floor: [6.3, -19.6], half: [1.05, 0.8] },
  { mesh: /^z7_aiStandardSurface(3|5|6|7|8|9|10|1001)$/, min: [6.05, 21.5, -21.45], max: [7.1, 22.4, -20.45], floor: [6.55, -20.95], half: [0.6, 0.55] },   // 골목 끝 바닥 에어컨 실외기 (12/9: 끼임)
  { mesh: /^z7_metal_toolbox$/, min: [-13.1, 21.5, -14.78], max: [-12.3, 22.1, -14.13], floor: [-12.7, -14.45], half: [0.45, 0.38] },   // 고물상 창고 바닥 공구통 (은닉처 가는 길)
  { mesh: /^z7_door_6_Door_Dark$/, min: [4.3, 21.5, -21.7], max: [5.75, 23.6, -20.5], floor: [4.78, -21.75], along: [-0.65, -1.7], half: [1.0, 0.42] },   // 골목 끝 문 → 그 너머 사다리까지
];
const LAMP_SHADE = [0.42, 0.03, 0.02];
function cutProps(root) {
  const v = new THREE.Vector3();
  root.traverse(o => {
    const c = o.isMesh && CUT.find(c => c.mesh.test(o.name));
    if (!c) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    const inBox = i => { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); return v.x >= c.min[0] && v.x <= c.max[0] && v.y >= c.min[1] && v.y <= c.max[1] && v.z >= c.min[2] && v.z <= c.max[2]; };
    const n = idx ? idx.count : pos.count;
    let cut = 0;
    for (let t = 0; t < n; t += 3) {
      const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, d = idx ? idx.getX(t + 2) : t + 2;
      if (!(inBox(a) && inBox(b) && inBox(d))) continue;
      if (idx) { idx.setX(t + 1, a); idx.setX(t + 2, a); } else { for (const k of [b, d]) pos.setXYZ(k, pos.getX(a), pos.getY(a), pos.getZ(a)); }
      cut++;
    }
    if (idx) idx.needsUpdate = true; else pos.needsUpdate = true;
    g.computeBoundingSphere();
  });
}

async function load() {
  map = await (await fetch('assets/map.json')).json();
  // Unity 에서는 몸으로 지나가지만 NavMesh 가 끊긴 곳: 6층 기는 덕트(높이 0.9 m), 주방 ↔ 8번 뒷골목 뒷문(음식점 주인 문)
  const strip = (c, along, half, deep, y) => {
    const u = new THREE.Vector3(along[0], 0, along[1]).normalize(), n = new THREE.Vector3(-u.z, 0, u.x), C = new THREE.Vector3(c[0], y, c[1]);
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => C.clone().addScaledVector(u, a * half).addScaledVector(n, b * deep).toArray());
    map.floor.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  };
  strip([-7.2, 0], [0, 1], 4.4, 0.55, 18.02);
  strip([7.7, -16.86], [0.848, -0.53], 0.7, 1.4, 21.6);
  strip([6.37, -18.98], [-2.66, -4.24], 2.6, 0.45, 21.6);       // 8번 뒷골목 안 (쓰레기봉투 사이) → 끝벽 출구
  for (const c of CUT) strip(c.floor, c.along ?? [1, 0], c.half[0], c.half[1], 21.6);      // 지운 소품 자리 바닥 메우기
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(map.floor.flat(), 3));
  floor = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  floor.updateMatrixWorld();

  let lastStep = performance.now();
  const stage = (text, pct) => { $('load').textContent = text; $('loadbar').style.width = `${pct}%`; $('play').style.setProperty('--p', `${pct}%`); $('playtxt').textContent = `불러오는 중 ${Math.floor(pct)}%`; lastStep = performance.now(); };
  const slow = setInterval(() => {          // 30초 넘게 아무 진척이 없으면 안내
    if ($('play').disabled === false) return clearInterval(slow);
    if (performance.now() - lastStep > 30000 && !$('load').textContent.includes('새로고침')) $('load').textContent += ' · 오래 걸리면 새로고침(Ctrl+Shift+R)';
  }, 5000);
  const progress = e => { const k = e.total ? Math.round(e.loaded / e.total * 100) : 0; stage(`건물 불러오는 중 · ${k}%`, k * 0.95); };
  // GitHub 웹 업로드는 한 파일 25MB 까지라 건물을 shop.glb.part1·part2 로 나눠 올린다. 조각이 있으면 이어 붙여 읽고, 없으면 shop.glb 하나
  async function loadShop() {
    const parts = [];
    for (let i = 1; ; i++) {
      const r = await fetch(`assets/shop.glb.part${i}`).catch(() => null);
      if (!r || !r.ok) break;
      parts.push(r);
    }
    if (!parts.length) return loader.loadAsync('assets/shop.glb', progress);
    const total = parts.reduce((a, r) => a + (+r.headers.get('content-length') || 0), 0);
    const chunks = []; let loaded = 0;
    for (const r of parts) {
      const reader = r.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); loaded += value.length; progress({ loaded: Math.min(loaded, total * 0.99), total }); }   // 압축 전송이면 total 이 작게 와서 100% 를 넘으므로 99% 에서 멈춤
    }
    const buf = await new Blob(chunks).arrayBuffer();
    stage('건물 짓는 중', 96);
    return loader.parseAsync(buf, 'assets/');
  }
  const shop = HQ ? await loader.loadAsync('assets/shop_hq.glb', progress).catch(loadShop) : await loadShop();
  // 건물 다음에 받는 사람·총·손 모델 20여 개: 99% 에서 멈춘 것처럼 보이지 않게 몇 개째인지 보여 준다
  let got = 0;
  const loadOne = loader.loadAsync.bind(loader);
  loader.loadAsync = (...a) => loadOne(...a).finally(() => { got++; if ($('play').disabled) stage(`사람·물건 불러오는 중 · ${got}개`, 96 + 4 * (1 - Math.exp(-got / 8))); });
  stage('사람·물건 불러오는 중', 96);
  shop.scene.traverse(o => { if (o.isMesh && o.material.name === 'LampShade') o.material.color.setRGB(...LAMP_SHADE); });   // 공개판 대신 등(갓) = 마작 탁자의 빨간 등 색
  shop.scene.updateMatrixWorld(true);
  cutProps(shop.scene);
  shop.scene.traverse(o => { if (o.isMesh) { o.userData.baseName = o.material.name; o.material = bakedMaterial(o.material, o); o.matrixAutoUpdate = false; o.updateMatrix(); } });
  // 문짝 (door_번호_재질): 원점이 경첩. 사람이 다가가면 저절로 열린다
  shop.scene.traverse(o => {
    const m = /door_(\d+)_/.exec(o.name);
    const d = m && map.doors?.[+m[1]];
    if (!o.isMesh || !d) return;
    (doors[+m[1]] ??= { nodes: [], c: new THREE.Vector3(...d.c), open: THREE.MathUtils.degToRad(d.open), a: 0 }).nodes.push(o);
    o.matrixAutoUpdate = true;
  });
  scene.add(shop.scene);
  shop.scene.traverse(o => { const z = /^(z7|z6|zf|za)_/.exec(o.name) ?? /^(z7|z6|zf|za)_/.exec(o.parent?.name ?? ''); if (o.isMesh && z) zones[z[1]].push(o); });
  solid = shop.scene;
  for (const o of zones.z7) if (/Slab|Floor_Tile/.test(o.name + ' ' + (o.parent?.name ?? ''))) o.userData.lid = true;
  try { const probes = [];                               // 7층 남·북 복도에서 벽 쪽으로 (빈 벽 찾기)
    for (let x = -18; x <= 18; x += 0.9) for (const [z, dz, h] of [[-3.6, -1, 1.5], [3.6, 1, 1.65]]) probes.push([new THREE.Vector3(x + (dz > 0 ? 0.45 : 0), 21.6 + h + ((Math.round(x * 7) % 3) * 0.08), z), new THREE.Vector3(0, 0, dz)]);
    for (let x = -17; x <= 17; x += 2.2) for (let z = -15; z <= 9; z += 2.2) if (Math.abs(z) > 3) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) probes.push([new THREE.Vector3(x, 21.6 + 1.55, z), new THREE.Vector3(dx, 0, dz)]);   // 방 안 벽
    flyers = new Flyers({ scene, zones, placeName, light: LIGHT, avoid: POSTER_SPOTS, solid: shop.scene, probes, extra: 10 }); } catch (e) { console.warn('전단지', e); }   // 모델의 옛 전단지 → 새 전단지 (12/8)

  bagModel = (await loader.loadAsync('assets/briefcase.glb')).scene;
  // 위층 총기 보관함 모델 (건물 구울 때 빼고 웹이 따로 그린다, 자리는 map.json locker)
  loader.loadAsync('assets/locker.glb').then(g => {
    const L = map.locker ?? { p: [-3.2, 21.6, -15.76], yaw: 0 };
    g.scene.position.fromArray(L.p);
    g.scene.rotation.y = THREE.MathUtils.degToRad(L.yaw);
    g.scene.scale.setScalar(L.scale ?? 0.978);
    g.scene.traverse(o => { if (o.isMesh) { o.material.metalness = Math.min(o.material.metalness, 0.4); o.material.color?.multiplyScalar(0.55); } });
    scene.add(g.scene);
      }).catch(e => console.error(e));
  bench = new Bench({
    scene, loader, position: map.bench, say, isVR: () => renderer.xr.isPresenting,
    onDone: (code, gun) => { gun.userData = { kind: 'gun', code }; grabbables.push(gun); game.assembled(code); if (renderer.xr.isPresenting) drop(gun); },
    onFail: () => game.fail('조립 시간 초과 · 부품을 못 쓰게 됐다'),
  });
  bench.baseYaw = THREE.MathUtils.degToRad(map.benchYaw);
  bench.stage.rotation.y = bench.baseYaw;

  const person = personLook((await loader.loadAsync('assets/customer.glb')).scene);
  nav = new Nav(map);
  shop.scene.updateMatrixWorld(true);
  shop.scene.traverse(o => { if (o.isMesh && /^Wall_/.test(o.userData.baseName ?? '')) nav.addWalls(o, 23.05); });
  const shutterModel = await loader.loadAsync('assets/shutter.glb').then(g => g.scene).catch(() => null);
  handModels = await loadHands(loader).catch(e => { console.error('hands', e); return null; });   // 주인공 팔뚝·손 (hands.js)
  for (const h of hands) dressHand(h);
  const cuffKit = await loader.loadAsync('assets/cuffs.glb').then(g => g.scene).catch(() => null);   // 체포 수갑 (Tools/web_cuffs.py)
  const copHand = await loader.loadAsync('assets/cop_hand.glb').then(g => g.scene).catch(() => null);   // 수갑 채우는 경찰 손 = 경찰 모델의 오른손 (Tools/web_cop_hand.py)
  shutter = new Shutter(scene, nav, map.shutter, shutterModel);
  const phone = (await loader.loadAsync('assets/phone.glb')).scene;
  game = new Game({
    scene, map, customerModel: person, phoneModel: phone,
    suspect: n => police.add(n), isRaid: () => police?.raid, policeTodo: () => police?.todo(), shopClosed: () => shutter.isDown, say, addBag, feet,
    viewer: () => camera.getWorldPosition(new THREE.Vector3()),
    isVR: () => renderer.xr.isPresenting,
    isBusy: () => rig.position.y < 20 || !!bench.code,
    heldGuns: () => grabbables.filter(g => g.userData.kind === 'gun').map(g => g.userData.code),
    assembling: () => bench.active ? `조립 ${bench.parts.filter(x => x.placed).length}/${bench.parts.length} · 남은 시간 ${Math.ceil(bench.left)}초` : '',
    repairTodo: () => { const v = repair?.visitor, sec = v && isFinite(v.left) ? ` · ${Math.ceil(v.left)}초` : ''; return !v || v.state !== 'waiting' ? '' : !v.given ? `${v.name}의 ${v.itemName} 받기` : repair.item?.userData.broken ? `${v.itemName} 수리${sec}` : `${v.name}에게 돌려주기${sec}`; },
    bagCount: () => grabbables.filter(g => g.userData.kind === 'bag').length,
  });
  gunPictures().then(p => game.setGunPics(p));
  police = new Police({
    scene, nav, shutter, game, say, feet, model: personLook((await loader.loadAsync('assets/police.glb')).scene),
    stairs: map.stairs.filter(s => groundAt(new THREE.Vector3(...s.to), 1.5) !== null),
    eye: () => camera.getWorldPosition(new THREE.Vector3()),
    evidence: lyingEvidence, confiscate: removeItem, seizeHeld: seizeHeldBags,
    handsBusy: carrying,
    onRaid: () => { raidPanel.userData.show(); game.onRaid(); if (heldPart) { bench.release(heldPart); heldPart = null; } for (const h of hands) if (h.part) h.letGo(); bench.clear(); },
    setOver: (title, text, win) => title === '체포' && arrest ? arrest.catch(text) : game.end(text, title, win),
  });
  const people = {};
  await Promise.all(['junk', 'food', 'dealer', 'clinic', 'gamble', 'resident'].map(async id => { people[id] = personLook((await loader.loadAsync(`assets/npc_${id}.glb`)).scene); }));
  street = new Street({
    scene, nav, game, police, shutter, say, feet, models: people, triadModel: person, isVR: () => renderer.xr.isPresenting,
    eye: () => camera.getWorldPosition(new THREE.Vector3()),
    handsBusy: carrying,
    buzz: (s, ms) => { for (const h of hands) buzz(h, s, ms); },
    visitor: () => repair?.visitor,
    look: () => camera.getWorldDirection(new THREE.Vector3()),
    trustOf: id => repair?.trust?.[id],
    addTrust: (id, n) => { if (repair?.trust?.[id] !== undefined) repair.addTrust(id, n); },
  });
  repair = new Repair({ scene, loader, solid, game, police, street, shutter, say, feet, grabbables, eye: () => camera.getWorldPosition(new THREE.Vector3()), buzz: (s, ms) => { for (const h of hands) buzz(h, s, ms); }, onFixed: name => { repairedPanel.userData.show(name); days.fixed++; } });
  police.friends = () => repair.friends();
  guns = new Guns({
    scene, camera, bench, police, game, say, hands, feet,
    buzz: (h, k, ms) => buzz(h, k, ms), xr: () => renderer.xr.isPresenting, pcHeld: () => held,
    onShot: r => {
      if (street.triadShot()) { police.add(40); return; }
      police.shot(r);
    },
  });
  guns.ready.then(() => { street.triadGun = guns.obj.clone(); street.triadGun.visible = true; });
  street.guns = guns;
  street.hurt = () => { fadeTo(() => {}); sound('bump'); };
  arrest = new Arrest({
    hands: handModels, cuffKit, copHand, scene, camera, game, police, repair, say, feet, place: () => placeName(feet()), ground: p => groundAt(p, 1.5), xr: () => renderer.xr.isPresenting,
    buzz: (k, ms) => { for (const h of hands) buzz(h, k, ms); },
    end: text => { days.onArrest(); game.end(text, '체포', false); },
    onFree: () => {                                 // 뿌리쳤다: 경찰이 잠깐 비틀거리고, 급습이 아니었으면 급습이 시작된다
      say('뿌리쳤다! 도망쳐!', 'good');
      if (police.raid) for (const c of police.cops) c.pause = 3;
      else police.set(3);
    },
  });
  arrest.tex.anisotropy = renderer.capabilities.getMaxAnisotropy();   // 신문 글씨가 비스듬히 보여도 덜 뭉개지게
  routes = new Routes({
    scene, map, police, repair, say, feet, nav, stairs: map.stairs, eye: () => camera.getWorldPosition(new THREE.Vector3()), ground: (p, r) => groundAt(p, r),
    travel: (to, yaw, text) => fadeTo(() => { const y = groundAt(to, 1.5); if (y !== null) to.y = y; goTo(to); if (text) say(text); }),
  });
  police.routes = routes;
  help = new RaidHelp({ scene, nav, police, repair, routes, models: people, say, feet, eye: () => camera.getWorldPosition(new THREE.Vector3()) });
  police.help = help;
  guide = new Guide({
    scene, map, game, police, repair, routes, bench, feet, settings, solid, stairs: police.stairs,
    look: () => camera.getWorldDirection(new THREE.Vector3()),
    eye: () => camera.getWorldPosition(new THREE.Vector3()), vr: () => renderer.xr.isPresenting, covered: () => trustPanel.open,
    held: () => held ?? hands.find(h => h.held)?.held,
    loose: kind => grabbables.find(g => g.userData.kind === kind && g.parent === scene),
  });
  applySettings();
  game.nextCall = Infinity;               // 시작 화면에서는 전화가 울리지 않는다

  portals = map.stairs.filter(s => groundAt(new THREE.Vector3(...s.to), 1.5) !== null);
  rig.position.fromArray(map.spawn);
  settle();
  yaw = Math.PI / 2;
  loader.loadAsync = loadOne;              // 게임 중에 받는 것은 셈하지 않음
  $('load').textContent = '준비됐어요'; $('loadbar').style.width = '100%';
  $('play').disabled = false; $('playtxt').textContent = 'PC로 들어가기';
  loaded = true; vrReady();
}

/** 카운터에 부품 가방을 놓는다 (이미 있으면 그 위에) */
function addBag(code) {
  const stacked = grabbables.filter(g => g.userData.kind === 'bag' && Math.hypot(g.position.x - map.bags[0], g.position.z - map.bags[2]) < 0.4 && g.position.y > map.bags[1] - 0.1).length;
  const b = new THREE.Group();
  const look = bagModel.clone();
  look.rotation.x = Math.PI / 2;
  const box = new THREE.Box3().setFromObject(look), mid = box.getCenter(new THREE.Vector3());
  look.position.sub(mid);              // 한가운데가 손잡는 자리
  b.add(look);
  const top = (box.max.y - box.min.y) / 2;
  const tag = makePanel(0.26, 0.09, 256);
  tag.userData.set([{ text: CODE_HAN[code] ?? code, size: 62, face: 'seal' }]);   // 12/9 팀: 가방 꼬리표는 한자로
  tag.position.y = top + 0.006;
  tag.rotation.x = -Math.PI / 2;
  b.add(tag);
  b.position.fromArray(map.bags).y += top + stacked * (top * 2 + 0.004);
  b.position.x -= 0.02;
  b.rotation.y = THREE.MathUtils.degToRad(map.bagsYaw + (stacked ? 10 : -8));
  b.userData = { kind: 'bag', code };
  scene.add(b);
  grabbables.push(b);
}

// ---------- 총: 보관함·손님 ----------
function removeItem(g) {
  g.removeFromParent();
  grabbables.splice(grabbables.indexOf(g), 1);
}
/** 들고 있던 총을 여기(at)에서 놓았을 때: 손님에게 주거나 보관함에 넣었으면 true */
function handOver(g, at) {
  if (g.userData.kind === 'repair') return !game.over && repair.put(g, at);
  if (g.userData.kind !== 'gun' || game.over) return false;
  const c = game.customerNear(at);
  if (c && g.userData.fired) { say('"이거 쏜 총이잖아. 이런 건 안 사."', 'bad'); return false; }
  if (c) { removeItem(g); game.deliver(c, g.userData.code); return true; }
  if (game.nearVault(at) && g.userData.fired) { say('쏜 총은 보관함에 넣어도 팔 수 없다', 'bad'); return false; }
  if (game.nearVault(at)) { removeItem(g); game.store(g.userData.code); return true; }
  return false;
}
let taking = false;
/** 보관함에서 총을 하나 꺼내 준다 */
async function takeFromVault(give) {
  if (taking) return;
  const code = game.takeGun();
  if (!code) { say('보관함이 비어 있다', 'bad'); return; }
  taking = true;
  try {
    const gun = await bench.whole(code);
    gun.userData = { kind: 'gun', code };
    gun.position.copy((game.vaultNear(feetAtHand()) ?? game.vaults[0]).panel.position);
    scene.add(gun);
    grabbables.push(gun);
    give(gun);
  } catch (e) { console.error(e); game.stock.push(code); game.showVault(); }
  taking = false;
}
/** 처음부터 다시 */
function restart() {
  // 하루 진행: 결산·탈출 → 다음 날, 체포 → 같은 날 다시(벌), 게임 오버·전과 3범 → 처음부터
  const o = game.over, t = o?.title;
  const mode = !o || days.final || t === '게임 오버' ? 'full' : t === '체포' ? 'redo' : 'next';
  const stock = mode === 'next' ? [...game.stock] : [];       // 다음 날로는 보관함 총을 가져간다
  arrest?.reset();
  guns?.reset();
  for (const g of [...grabbables]) removeItem(g);
  held = heldPart = null;
  for (const h of hands) h.held = h.part = null;
  bench.clear();
  const keepRun = mode !== 'full';
  game.reset(keepRun);
  if (mode === 'next') { game.stock = stock; game.showVault(); }
  if (mode === 'redo') { days.punish(); game.showVault(); }
  police.reset();
  if (mode === 'redo') police.set(1);                        // 같은 날 다시: 경찰이 감시부터
  help?.stop();
  placeCard.hide(); posters.hide(); lastPlace = '';
  street.reset();
  repair.reset(keepRun);
  trustPanel.close();
  days.begin(mode);
  fadeTo(() => { goTo(new THREE.Vector3(...map.spawn)); settle(); say(days.startText(mode), mode === 'redo' ? 'bad' : 'good'); });
}
/** 하루가 끝남: 결산 신문 (체포 신문과 같은 판). [R]·클릭·방아쇠로 다음 날 */
function endDay() {
  const r = days.finish();
  game.end(r.final ? '조직이 등을 돌렸다' : '하루가 끝났다', '결산', !r.final);
  trustPanel.close();
  arrest.showPaper(c => days.drawLedger(c, r));
}
/** 처음 들어갈 때: 셔터가 내려진 채 오프닝 → 셔터를 올리며 시작 → 첫 손님(고물상 주인) 튜토리얼 → 끝나면 조직 전화 (12/8 교수님 피드백) */
function begin() {
  preloadSounds();
  if (!game || started || game.nextCall !== Infinity) return;
  started = true;
  if (shutter && !shutter.isDown) { shutter.isDown = true; shutter.t = 1; }
  intro.start(afterIntro, renderer.xr.isPresenting);
}
function afterIntro() {
  if (shutter?.isDown && !police.raid) shutter.toggle();
  days.begin('full', true);
  if (arrest) arrest.again = () => days.arrestLine();
  lastPlace = '';
  repair.begin();
  repair.tutorial(skipped => { if (skipped || game.over) return; game.nextCall = 6; say('카운터 전화가 곧 울립니다 · 조직의 일', 'good'); });
  setTimeout(() => guide.showBoard(), 1800);
}
function applySettings() {
  renderer.toneMappingExposure = 0.95 * settings.bright;
  liftY = renderer.xr.isPresenting ? settings.height : 0;
  lift.position.set(0, liftY - CROUCH * crouchK, 0);
  lift.quaternion.identity();
  bench?.raise(renderer.xr.isPresenting ? settings.table : 0);
  toast.scale.setScalar(settings.text);
  wrist.scale.setScalar(0.6 * settings.text);
  panel.mesh.scale.setScalar(0.62 * settings.text);
}

// ---------- 안내 글자 (PC = 화면 아래, VR = 눈앞) ----------
const toast = makePanel(0.5, 0.09, 768);
toast.position.set(0, -0.28, -0.9);
toast.material.depthTest = false;
toast.renderOrder = 998;
toast.visible = false;
camera.add(toast);
let toastLeft = 0, toastText = '', toastKind = 'normal';
const toastCtx = document.createElement('canvas').getContext('2d');
function toastLines(text) { return figWrap(toastCtx, text, 40, 768 * 0.9); }
function say(text, kind = 'normal') {
  toastText = text; toastKind = kind;
  toastLeft = 3.2;
  const long = String(text).replace(/'/g, '').length > 17;   // 길면 줄이지 말고 두 줄로 (VR 에서 읽히게)
  toast.userData.set(long ? toastLines(text).map(t => ({ text: t, size: 40 })) : [{ text, size: 44 }], { bad: '#ff7b5c', good: '#9dff8a', normal: '#e9a94a' }[kind]);
}

// ---------- 바닥 ----------
const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);
/** 그 자리의 바닥 높이. 걸을 수 없는 곳이면 null */
/** 들어갈 수 없는 이웃집·건너편 집 안 */
/** 지금 있는 곳 이름 (대략적인 구역, glTF 좌표) */
function placeName(p) {
  if (p.y < 16.2) return '골목 계단';
  if (p.y < 20) return p.z < -18.3 ? '뒷골목 지붕길' : p.z < -3.4 ? '6F · 비밀 작업실' : p.x < -10.5 ? '6F · 진료소 지하실' : p.x > 5.5 && p.z > 3 ? '6F · 도박장 지하' : '6F · 지하 통로';
  if (p.z < -16.6) return '7F · 뒷골목';
  if (p.z > 3) return p.x < -10 ? '7F · 진료소' : p.x < -2.7 ? '7F · 주민 집' : p.x < 6 ? '7F · 마약상' : '7F · 도박장';
  if (p.z > -2.9) return '7F · 골목길';
  return p.x < -6.3 ? '7F · 고물상' : p.x < 2.3 ? '7F · 수리점' : '7F · 음식점';
}
function closedOff(p) { return false; }          // 7층 전체를 내보낸 뒤로는 막힌 집이 없다 (2026-12-02)
function groundAt(p, reach = 0.8) {
  if (closedOff(p)) return null;
  ray.set(new THREE.Vector3(p.x, p.y + reach, p.z), down);
  ray.far = reach * 2;
  const hit = ray.intersectObject(floor)[0];
  ray.far = Infinity;
  return hit ? hit.point.y - 0.04 : null;
}
function settle() {
  const y = groundAt(rig.position, 1.5);
  if (y !== null) rig.position.y = y;
}
/** 머리(발)의 실제 위치: VR 에서는 방 안에서 걸은 만큼 더해진다 */
const doors = {};
/** 문: 나나 다른 사람이 1.6 m 안에 오면 열리고, 멀어지면 닫힌다 */
function tickDoors(dt) {
  const me = feet();
  for (const k in doors) {
    const d = doors[k];
    const near = (p) => Math.abs(p.y - d.c.y) < 1.6 && Math.hypot(p.x - d.c.x, p.z - d.c.z) < 1.6;
    let want = near(me);
    if (!want) for (const c of Customer.all) if (c.group.parent && near(c.group.position)) { want = true; break; }
    const target = want ? 1 : 0;
    if (d.a === target) continue;
    d.a = THREE.MathUtils.clamp(d.a + (want ? 1 : -1) * dt * 2.2, 0, 1);
    const ang = d.open * (1 - Math.pow(1 - d.a, 2));         // 처음에 빨리, 끝에서 천천히
    for (const n of d.nodes) n.rotation.y = ang;
  }
}
/** 녹음한 소리 (주은): 전화벨·사이렌은 울리는 동안, 발걸음은 걷는 동안 반복 */
const lastFeet = new THREE.Vector3();
let walkSpeed = 0;
function tickSounds(dt) {
  const playing = !!(game && map && ($('start').hidden || renderer.xr.isPresenting)) && !game.over;
  loopClip('ring', playing && !!game.call, 0.35);
  loopClip('siren', playing && !!police?.raid, 0.45);
  const f = feet();
  if (dt > 0) {
    const d = Math.hypot(f.x - lastFeet.x, f.z - lastFeet.z);
    if (d < 1) walkSpeed += (d / dt - walkSpeed) * Math.min(1, dt * 8);     // 순간이동(계단·통로)은 걸음으로 치지 않는다
  }
  lastFeet.copy(f);
  loopClip('steps', playing && walkSpeed > 0.6, 0.5, THREE.MathUtils.clamp(walkSpeed / 2.4, 0.8, 1.4));
}
function feet() {
  const p = new THREE.Vector3();
  if (renderer.xr.isPresenting) { camera.getWorldPosition(p); p.y = rig.position.y; } else p.copy(rig.position);
  return p;
}
/** VR 에서 몸(헤드셋)을 직접 움직여 벽이나 바닥 밖으로 들어가면 되밀어 낸다 */
const lastHead = new THREE.Vector3(), lastLocal = new THREE.Vector3();
let headOk = false, wallFade = 0;
function keepHeadInside(dt) {
  const h = new THREE.Vector3();
  camera.getWorldPosition(h);
  const local = h.clone().sub(rig.position);
  // 스틱·키보드로 걸은 건 tryMove 가 이미 바닥을 확인했다 → 머리가 몸(rig)에 대해 직접 움직였을 때만 잰다
  // (예전엔 걸을 때마다 거친 격자로 다시 재서 좁은 복도·계단에서 깜박이며 되밀렸다)
  const leaned = headOk ? Math.hypot(local.x - lastLocal.x, local.z - lastLocal.z) : 0;
  let ok = true, near = true;
  if (headOk && leaned > 0.01) {
    ok = groundAt(new THREE.Vector3(h.x, rig.position.y, h.z)) !== null;
    if (!ok) {                                       // 바닥 끝에서 20cm 까지 숙인 건 봐준다 (기준은 마지막으로 바닥 위였던 머리 자리 쪽)
      const toward = feetOnRig().sub(h).setY(0), d = toward.length();
      near = d < 0.2 || groundAt(new THREE.Vector3(h.x + toward.x / d * 0.2, rig.position.y, h.z + toward.z / d * 0.2)) !== null;
    }
  }
  if (ok) { lastHead.copy(h); lastLocal.copy(local); headOk = true; }
  if (ok || near) { wallFade = Math.max(0, wallFade - dt * 3); return; }
  rig.position.x -= local.x - lastLocal.x;          // 머리가 벽 안으로 들어간 만큼만 몸을 되돌린다
  rig.position.z -= local.z - lastLocal.z;
  wallFade = Math.min(0.6, wallFade + dt * 4);
}
/** 머리를 숙이기 전 몸 중심 (rig 원점 + 마지막으로 괜찮았던 머리 위치) */
function feetOnRig() { return rig.position.clone().add(lastLocal).setY(rig.position.y); }
function tryMove(dx, dz) {
  if (arrest?.active) return;
  const f = feet();
  // 정면이 막히면 축 방향, 그다음 30·60도 비스듬히(조금 짧게) → 바닥 물건·모서리에 닿아도 옆으로 미끄러져 지나간다
  const tries = [[dx, dz], [dx, 0], [0, dz]];
  for (const deg of [30, -30, 60, -60]) {
    const a = deg * Math.PI / 180, c = Math.cos(a) * 0.8, si = Math.sin(a) * 0.8;
    tries.push([dx * c - dz * si, dx * si + dz * c]);
  }
  for (const [x, z] of tries) {
    const y = groundAt(new THREE.Vector3(f.x + x, f.y, f.z + z));
    if (y === null || shutterBlocks(f, f.x + x, f.z + z) || street?.blocks(f, f.x + x, f.z + z)) continue;
    rig.position.x += x;
    rig.position.z += z;
    rig.position.y = y;
    return;
  }
}
/** 내려온 셔터를 넘어가려는지 */
function shutterBlocks(f, x, z) {
  if (!shutter?.closed || f.y < 20) return false;
  const { a, b } = shutter, side = (px, pz) => (b.x - a.x) * (pz - a.z) - (b.z - a.z) * (px - a.x);
  const t = ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / a.distanceToSquared(b);
  return t > -0.3 && t < 1.3 && (side(f.x, f.z) > 0) !== (side(x, z) > 0);
}
/** 셔터 손잡이 */
function useShutter() {
  if (police.raid && shutter.broken) { say('셔터가 부서졌다', 'bad'); return; }
  if (!shutter.isDown && game.customers.some(c => c.state !== 'leaving')) { say('손님이 있을 때는 셔터를 내릴 수 없다', 'bad'); return; }
  shutter.toggle();
  say(shutter.isDown ? '셔터를 내렸다 · 손님도 들어오지 못한다' : '셔터를 올렸다');
}
function aimedShutter() {
  aimRay();
  ray.far = 2.4;
  const hit = ray.intersectObjects([shutter.handle, shutter.plate, ...shutter.switches]).length > 0;
  ray.far = Infinity;
  return hit;
}
function goTo(point) {
  headOk = false;                                  // 순간 이동한 뒤에는 새 자리부터 다시 잰다
  const f = feet();
  rig.position.x += point.x - f.x;
  rig.position.z += point.z - f.z;
  rig.position.y = point.y;
}

// ---------- 화면 어둡게 (계단·순간이동) ----------
const veil = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false }));
veil.renderOrder = 999;
veil.visible = false;
camera.add(veil);
let fade = null;
function fadeTo(action) { if (!fade) fade = { t: 0, action, done: false }; }
function tickFade(dt) {
  if (!fade) return;
  fade.t += dt / 0.22;
  if (fade.t >= 1 && !fade.done) { fade.done = true; fade.action(); }
  veil.visible = true;
  veil.material.opacity = fade.t < 1 ? fade.t : Math.max(0, 2 - fade.t);
  if (fade.t >= 2) { fade = null; veil.visible = false; }
}

// ---------- 계단 ----------
let portalLock = null;
function tickPortals() {
  if (fade) return;
  const f = feet();
  let inside = null;
  for (const s of portals) {
    const d = new THREE.Vector3(f.x - s.p[0], 0, f.z - s.p[2]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -THREE.MathUtils.degToRad(s.yaw));
    if (Math.abs(f.y - (s.p[1] - s.size[1] / 2)) < 0.8 && Math.abs(d.x) < s.size[0] / 2 + 0.25 && Math.abs(d.z) < s.size[2] / 2 + 0.25) inside = s;
  }
  if (!inside) { portalLock = null; return; }
  if (portalLock) return;
  fadeTo(() => {
    const to = new THREE.Vector3(...inside.to);
    const y = groundAt(to, 1.5);
    if (y !== null) to.y = y;
    goTo(to);
    portalLock = inside;
  });
}

// ---------- PC 조작 ----------
let yaw = 0, pitch = 0;
const keys = new Set();
// 노트북 VR 에뮬레이터용 키: V = 권총 꺼내기/넣기(오른손), Space = 쏘기 (헤드셋에서는 그립·방아쇠)
addEventListener('keydown', e => {
  if (renderer.xr.isPresenting && e.code === 'Space' && arrest?.active) { e.preventDefault(); arrest.press(); return; }
  if (!renderer.xr.isPresenting || !guns?.obj || e.repeat || game?.over) return;
  const right = hands.find(h => h.source?.handedness === 'right') || hands[1] || hands[0];
  if (e.code === 'KeyV') {
    if (guns.hand) { guns.holster(); return; }
    if (guns.where === 'drawer' && !guns.nearDrawer(guns.feet().setY(guns.feet().y + 1))) { say('호신용 권총은 카운터 밑 서랍에 있다', 'bad'); return; }
    if (right.held || right.part) { say('오른손을 비우고 꺼내세요', 'bad'); return; }
    say(`호신용 권총 · ${guns.ammo}발 · Space 쏘기 · V 허리에 차기`, 'good');
    guns.draw(right);
  }
  if (e.code === 'Space' && guns.hand) { e.preventDefault(); guns.fire(guns.hand); }
});
addEventListener('keydown', e => { keys.add(e.code); if ((e.code === 'KeyE' && !renderer.xr.isPresenting || e.code === 'KeyF' && renderer.xr.isPresenting) && !e.repeat) toggleHeld(); if (e.code === 'KeyR' && game?.over) restart(); if (/^Digit[123]$/.test(e.code)) street?.choose(+e.code[5] - 1); if (e.code === 'KeyG') police?.bribe(); if (e.code === 'KeyB' && !e.repeat && started && !intro.active && !game?.over) trustPanel.toggle(); if (e.code === 'KeyQ' && !e.repeat && guns && !renderer.xr.isPresenting) guns.pcToggle(!held && !heldPart); if (e.code === 'KeyC' && !e.repeat && renderer.xr.isPresenting) { crouchOn = !crouchOn; say(crouchOn ? '수그림' : '일어섬'); } if (e.code === 'KeyP' && !game?.over && !e.repeat) police?.set(police.phase + 1); if (e.code === 'KeyY' && game?.call && rig.position.y > 20) game.answer(); });
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('mousedown', e => { if (e.button === 0 && document.pointerLockElement === renderer.domElement) { clickedAt = performance.now(); if (!arrest?.active && guns?.heldGun() && guns.fire()) return; toggleHeld(); } });
addEventListener('mouseup', e => { if (e.button === 0 && heldPart && document.pointerLockElement === renderer.domElement && performance.now() - clickedAt > 260) toggleHeld(); });   // 누른 채 끌어 놓기
addEventListener('blur', () => keys.clear());
// 마우스 잠금이 안 되는 창(미리보기 등)에서는 끌어서 둘러본다
let dragLook = false, dragging = false, dragged = 0;
async function lock() {
  if (dragLook) return;
  try { await renderer.domElement.requestPointerLock(); } catch { dragLook = true; $('start').hidden = true; }
}
$('play').onclick = () => { begin(); $('start').hidden = true; lock(); };
renderer.domElement.addEventListener('mousedown', () => { if (dragLook) { dragging = true; dragged = 0; } });
addEventListener('mouseup', () => { if (dragging && dragged < 4) { if (!(guns?.heldGun() && guns.fire())) toggleHeld(); } dragging = false; });
renderer.domElement.addEventListener('click', () => { if (!renderer.xr.isPresenting && document.pointerLockElement !== renderer.domElement) lock(); });
document.addEventListener('pointerlockchange', () => { if (!renderer.xr.isPresenting && !dragLook) $('start').hidden = document.pointerLockElement === renderer.domElement; });
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== renderer.domElement && !dragging) return;
  const k = dragging ? -0.005 : 0.0022;
  dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
  yaw -= e.movementX * k;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * k, -1.45, 1.45);
});
/** 바라보는 방향 (PC = 조준점, VR = 머리) */
function aimRay() {
  if (!renderer.xr.isPresenting) { ray.setFromCamera(new THREE.Vector2(), camera); return; }
  camera.getWorldPosition(ray.ray.origin);
  camera.getWorldDirection(ray.ray.direction);
}
let held = null;
function aimed() {
  aimRay();
  ray.far = 2.6;
  const hit = ray.intersectObjects(grabbables, true)[0];
  ray.far = Infinity;
  return hit ? grabbables.find(g => { let o = hit.object; while (o) { if (o === g) return true; o = o.parent; } }) : null;
}
let heldPart = null;                 // PC 에서 집은 총 부품: 작업대 위에서 조준점을 따라온다
const tablePlane = new THREE.Plane();
function setTablePlane() {
  tablePlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0).transformDirection(bench.stage.matrixWorld), bench.stage.localToWorld(new THREE.Vector3(0, 0.1, 0)));
}
let clickedAt = 0;
function hold(g) {
  held = g;
  delete g.userData.fall;
  camera.attach(g);
  if (g.userData.kind === 'gun') { g.position.set(0.25, -0.28, -0.75); g.rotation.set(0, -Math.PI / 2 - 0.15, 0); }
  else if (g.userData.kind === 'repair') { g.position.set(0.24, -0.42, -0.75 - g.userData.size.z / 2); g.rotation.set(0, 0.3, 0); }
  else { g.position.set(0.28, -0.4, -0.75); g.rotation.set(0, 0.3, 0); }
  if (g === repair.item) repair.clearScrews();          // 다시 들면 나사 작업은 취소
  sound('pick');
}
function aimedScrew(r, pad = 0.12) {
  let best = null, dist = 3.2;
  for (const s of repair.screws) { const d = r.distanceToPoint(s.position), far = s.position.distanceTo(r.origin); if (d < pad && far < dist) { dist = far; best = s; } }
  return best;
}
/** 물건을 든 의뢰인을 보고 있는지 */
function aimedVisitor(r) {
  const v = repair.visitor;
  if (!v?.carry || v.state !== 'waiting') return false;
  const c = v.group.position.clone().setY(v.group.position.y + 1.2);
  return r.distanceToPoint(c) < 0.4 && c.distanceTo(r.origin) < 3.2;
}
/** 조준점이 전화기를 보는지 */
function aimedPhone() {
  aimRay();
  ray.far = 3;
  const hit = ray.intersectObject(game.phone, true).length > 0;
  ray.far = Infinity;
  return hit;
}
/** 들고 있는 총을 건넬 위치: 1.2 m 앞 */
function handAt() {
  const p = feetAtHand();
  return p.addScaledVector(camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), 1.2);
}
function toggleHeld() {
  if (!police) return;
  if (intro.active) { intro.skip(); return; }
  if (arrest?.active) { arrest.press(); return; }
  if (game.over) { if (renderer.xr.isPresenting) restart(); return; }
  if (ledger.viewing) { ledger.toggleView(); return; }         // 펼친 장부 닫기
  if (renderer.xr.isPresenting) gaze.visible = true;         // VR 에서 키보드 F = 바라보는 것 집기 (에뮬레이터용)
  if (street?.open) { aimRay(); const i = street.hit(ray.ray); if (i >= 0) { street.choose(i); return; } }
  if (game.call && !heldPart && aimedPhone()) { game.answer(); return; }
  if (heldPart) { bench.release(heldPart); heldPart = null; return; }
  if (held) {
    const g = held;
    held = null;
    if (g.userData.kind === 'bag' && bench.near(feetAtHand())) { useBag(g); return; }
    if (handOver(g, handAt()) || handOver(g, feetAtHand())) return;
    drop(g);
    return;
  }
  if (bench.active) {
    aimRay();
    const p = bench.hit(ray);
    if (p) { heldPart = p; bench.grab(p, bench); return; }
  }
  aimRay();
  const s = aimedScrew(ray.ray);
  if (s) { repair.turn(s); return; }
  if (aimedVisitor(ray.ray)) { const it = repair.take(); if (it) { hold(it); return; } }
  if (ledger.aimedBy(ray.ray)) { trustPanel.close(); ledger.toggleView(); sound('pick'); return; }   // 카운터 장부를 보고 F(에뮬레이터)·E
  const g = aimed();
  if (!g && routes?.near() && routes.use()) return;           // 사다리·비밀 벽·창문 앞이면 그것부터
  if (!g && aimedShutter()) { useShutter(); return; }
  if (g) hold(g);
  else if (game.nearVault(feetAtHand()) && game.stock.length) takeFromVault(hold);
  else if (street?.talkTo(street.personAt(ray.ray))) return;        // 이웃에게 말 걸기
  else routes?.use();
}
function feetAtHand() { const p = feet(); p.y += 1; return p; }
/** 부품 가방을 작업대에 놓았을 때 */
function useBag(g) {
  if (bench.code) { say('먼저 하던 조립을 끝내세요', 'bad'); drop(g); return; }
  const code = g.userData.code;
  g.removeFromParent();
  grabbables.splice(grabbables.indexOf(g), 1);
  // 작업대에 남은 총은 안쪽으로 밀어 둔다
  grabbables.filter(x => x.userData.kind === 'gun' && x.parent === scene && x.position.distanceTo(bench.origin) < 0.9).forEach((x, i) => {
    const away = new THREE.Vector3().subVectors(bench.origin, feet()).setY(0).normalize();
    x.position.copy(bench.origin).addScaledVector(away, 0.42 - i * 0.02).add(new THREE.Vector3(-away.z, 0, away.x).multiplyScalar((i % 3 - 1) * 0.4)).y += 0.05 + Math.floor(i / 3) * 0.06;
    delete x.userData.fall;
  });
  bench.vr = renderer.xr.isPresenting;
  if (bench.vr) sitAtBench();
  bench.start(code, feet()).catch(e => { console.error(e); bench.clear(); addBag(code); say('총 모델을 불러오지 못했다', 'bad'); });
}
/** 멀리서 집은 부품: 컨트롤러가 가리키는 곳, 작업대를 벗어나면 바라보는 곳 */
function tickFarPart(hand, dt) {
  const p = hand.part;
  if (!p.holder) { hand.part = null; return; }
  if (p.holder !== bench) return;
  setTablePlane();
  const beam = new THREE.Ray(hand.c.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(0, 0, -1).transformDirection(hand.c.matrixWorld));
  let at = beam.intersectPlane(tablePlane, new THREE.Vector3());
  if (!at || at.distanceTo(bench.origin) > 1.2) { aimRay(); at = ray.ray.intersectPlane(tablePlane, new THREE.Vector3()); }
  if (!at || at.distanceTo(bench.origin) > 1.4) return;
  const k = 1 - Math.exp(-16 * dt);
  p.body.position.lerp(bench.stage.worldToLocal(at).sub(p.offset), k);
  p.body.quaternion.slerp(p.target.quat, k);
}
/** VR: 화면을 잠깐 어둡게 하고 작업대 앞에 정면으로 세운다 */
function sitAtBench() {
  const me = feet(), yawOf = v => Math.atan2(v.x, v.z);
  const side = Math.round((Math.atan2(me.x - bench.origin.x, me.z - bench.origin.z) - bench.baseYaw) / Math.PI) * Math.PI + bench.baseYaw;
  const out = new THREE.Vector3(Math.sin(side), 0, Math.cos(side));
  fadeTo(() => {
    const spot = bench.origin.clone().addScaledVector(out, 0.95).setY(rig.position.y);
    for (let d = 0.95; d < 1.6; d += 0.08) { spot.copy(bench.origin).addScaledVector(out, d).setY(rig.position.y); if (groundAt(spot) !== null) break; }
    const look = camera.getWorldDirection(new THREE.Vector3());
    rig.rotation.y += yawOf(out.clone().negate()) - yawOf(look);
    rig.updateMatrixWorld(true);
    goTo(spot);
  });
}
function tickPart(dt) {
  if (!heldPart) return;
  if (!heldPart.holder) { heldPart = null; return; }       // 붙었거나 시간이 끝났다
  aimRay();
  setTablePlane();
  const at = ray.ray.intersectPlane(tablePlane, new THREE.Vector3());
  if (!at || at.distanceTo(bench.origin) > 1.4) return;
  const want = bench.stage.worldToLocal(at);
  const p = heldPart, k = 1 - Math.exp(-22 * dt);
  p.body.position.lerp(want.sub(p.offset), k);
  p.body.quaternion.slerp(p.target.quat, k);
}
/** 총이나 부품 가방을 손에 들고 있는지 (수리 물건은 괜찮다) */
/** 경찰에게 들킨 게 부품 가방뿐이면 그 가방만 빼앗기고 끝 (12/9 팀: 체포 대신 압수). 총·꺼낸 권총이 있으면 false = 체포 */
function seizeHeldBags() {
  const items = [held, ...hands.map(h => h.held)].filter(g => g && g.userData.kind !== 'repair');
  if (guns?.drawn || !items.length || items.some(g => g.userData.kind !== 'bag')) return false;
  for (const g of items) removeItem(g);
  if (items.includes(held)) held = null;
  for (const h of hands) if (items.includes(h.held)) h.held = null;
  return true;
}
function carrying() { return !!guns?.drawn || [held, ...hands.map(h => h.held)].some(g => g && g.userData.kind !== 'repair'); }
/** 경찰 눈에 띄면 안 되는데 바닥·선반에 놓인 것: 총, 카운터 밖의 부품 가방 (7층) */
function lyingEvidence() {
  return grabbables.filter(g => g.parent === scene && g.position.y > 20
    && (g.userData.kind === 'gun' || g.userData.kind === 'bag' && Math.hypot(g.position.x + 0.64, g.position.z + 8.46) > 1.5));
}
/** 놓으면 아래 물건(카운터·작업대·바닥) 위에 내려앉는다 */
function drop(g) {
  scene.attach(g);
  const p = g.getWorldPosition(new THREE.Vector3());
  ray.set(p.clone().setY(p.y + 0.12), down);
  ray.far = 4;
  const hit = ray.intersectObject(solid, true)[0];          // 사람·부채꼴·글자판에는 얹히지 않는다
  ray.far = Infinity;
  const turn = new THREE.Euler().setFromQuaternion(g.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
  g.rotation.set(g.userData.kind === 'gun' ? -Math.PI / 2 : 0, turn, 0, 'YXZ');      // 총은 옆으로 눕힌다
  let half = g.userData.half ?? 0.065;
  if (g.userData.kind === 'gun') {                           // 총은 실제 두께로 (스텐처럼 탄창이 옆으로 나온 총이 판에 묻히지 않게)
    g.position.copy(p); g.updateMatrixWorld(true);
    half = Math.max(half, p.y - new THREE.Box3().setFromObject(g).min.y + 0.005);
  }
  g.userData.fall = hit ? hit.point.y + half : rig.position.y + half;
}

// ---------- VR 컨트롤러 ----------
const factory = new XRControllerModelFactory();
const marker = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x28f1f1, transparent: true, opacity: 0.85 }));
marker.visible = false;
scene.add(marker);
const hands = [0, 1].map(i => {
  const c = renderer.xr.getController(i);
  const grip = renderer.xr.getControllerGrip(i);
  const ctrlModel = factory.createControllerModel(grip);
  grip.add(ctrlModel);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -5)]), new THREE.LineBasicMaterial({ color: 0xffb84d }));
  line.visible = false;
  c.add(line);
  lift.add(c, grip);
  const hand = { c, grip, line, aiming: false, target: null, held: null, part: null, source: null, ctrlModel };
  c.addEventListener('connected', e => { hand.source = e.data; grip.userData.side = e.data.handedness === 'left' ? 'L' : 'R'; if (e.data.handedness === 'left') attachWrist(hand); dressHand(hand); });
  c.addEventListener('disconnected', () => { hand.source = null; });
  c.addEventListener('selectstart', () => {
    if (intro.active) { intro.skip(); return; }
    if (arrest?.active) { arrest.press(); return; }
    if (guns?.heldGun(hand) && !game?.over) { guns.fire(hand); return; }
    if (game?.over) { if (!arrest?.paper || arrest.t > 1.2) restart(); return; }
    if (pickChoice(hand)) return;
    if (bench?.active && !hand.part && !hand.held) {          // 방아쇠를 누른 채 부품을 끌어 맞추기
      const t = pointed(hand);
      if (t?.kind === 'part') { grabPointed(hand, t); hand.dragging = true; return; }
    }
    if (bench?.active && bench.near(feetAtHand())) return;      // 조립 중에는 순간이동하지 않는다
    hand.aiming = true;
  });
  c.addEventListener('selectend', () => {
    if (hand.dragging) { hand.dragging = false; if (hand.part) hand.letGo(); return; }
    hand.aiming = false;
    line.visible = false;
    if (hand.target) { const t = hand.target; hand.target = null; fadeTo(() => goTo(t)); }
  });
  const letGo = () => {
    if (ledger.hand === hand) { ledger.release(); return; }     // 장부는 놓으면 카운터로 돌아가 덮인다
    if (hand.part) { if (hand.part.holder === grip || hand.part.holder === bench) bench.release(hand.part); hand.part = null; }
    if (!hand.held) return;
    const g = hand.held, spots = [grip.getWorldPosition(new THREE.Vector3()), feetAtHand(), handAt()];
    hand.held = null;
    if (g.userData.kind === 'bag' && spots.some(p => bench.near(p))) useBag(g);
    else if (!spots.some(p => handOver(g, p))) drop(g);
  };
  hand.letGo = letGo;
  c.addEventListener('squeezestart', () => {
    if (intro.active) { intro.skip(); return; }
    if (arrest?.active) { arrest.press(); return; }
    if (pickChoice(hand)) return;
    if (ledger.hand === hand) { if (settings.toggle) ledger.release(); return; }
    if (guns && !hand.held && !hand.part && guns.hand !== hand && guns.vrGrab(hand, grip.getWorldPosition(new THREE.Vector3()))) { buzz(hand, 0.5, 60); return; }
    if (guns?.hand === hand) { if (settings.toggle) guns.holster(); return; }
    if (hand.part && !hand.part.holder) hand.part = null;       // 이미 붙은 부품
    if (hand.held || hand.part) { if (settings.toggle) letGo(); return; }
    const p = grip.getWorldPosition(new THREE.Vector3());
    const part = bench?.active ? bench.nearest(p) : null;
    if (part) { hand.part = part; bench.grab(part, grip); buzz(hand, 0.3, 30); return; }
    if (ledger.grab(hand, grip, p)) { trustPanel.close(); sound('pick'); buzz(hand, 0.3, 40); return; }   // 이웃 장부를 집으면 펼쳐진다
    let best = null, dist = 0.45;
    for (const g of grabbables) {
      const d = new THREE.Box3().setFromObject(g).distanceToPoint(p);
      if (d < dist) { dist = d; best = g; }
    }
    const screw = repair?.screwNear(p);
    if (screw) { repair.turn(screw); return; }
    if (repair?.visitor?.carry && repair.visitor.carry.getWorldPosition(new THREE.Vector3()).distanceTo(p) < 0.4) best = repair.take() ?? best;
    if (game?.call && game.phone.getWorldPosition(new THREE.Vector3()).distanceTo(p) < 0.4) { game.answer(); buzz(hand, 0.6, 80); return; }
    if (!best && routes?.near() && !pointed(hand)) { routes.use(); buzz(hand, 0.5, 60); return; }
    if (!best && shutter && shutter.touching(p)) { useShutter(); buzz(hand, 0.6, 60); return; }
    const far = best ? null : pointed(hand);
    if (far) { grabPointed(hand, far); return; }
    if (!best && street?.talkTo(street.personAt(new THREE.Ray(c.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld))))) { buzz(hand, 0.3, 40); return; }   // 이웃을 가리키고 그립 = 말 걸기
    if (!best) {
      if (game && !game.over && game.stock.length && game.nearVault(p)) takeFromVault(gun => {
        gun.position.copy(grip.getWorldPosition(new THREE.Vector3()));
        hand.held = gun;
        grip.attach(gun);
        poseInHand(gun);                              // 보관함에서 꺼낸 총은 바로 쥔 자세로
        buzz(hand, 0.4, 40);
      });
      return;
    }
    for (const h of hands) if (h.held === best) h.held = null;
    hand.held = best;
    if (best === repair?.item) repair.clearScrews();
    delete best.userData.fall;
    grip.attach(best);
    if (best.userData.kind === 'gun') poseInHand(best);
    buzz(hand, 0.4, 40);
  });
  c.addEventListener('squeezeend', () => { if (guns?.hand === hand && !settings.toggle) { guns.holster(); return; } if (!settings.toggle) letGo(); });
  grip.userData.onSnap = () => buzz(hand, 0.9, 90);          // 부품이 붙는 순간 손이 떨린다
  return hand;
});
// 왼손 손목: 돈·신뢰도·할 일 / 설정판
const wrist = makePanel(0.24, 0.15, 512);
const panel = new SettingsPanel(applySettings);
// 손목 상태판 자리: 빈손이면 주먹 위, 왼손에 총·가방·물건을 들면 팔뚝 쪽으로 물러나 든 것이 판을 뚫지 않게 (12/8 팀: 총을 들면 UI 가 뚫림)
const WRIST = { free: new THREE.Vector3(0.05, 0.13, 0.02), held: new THREE.Vector3(0.06, 0.07, 0.24) };
function tickWrist(dt) {
  const hand = wrist.parent && hands.find(h => h.grip === wrist.parent);
  if (!hand) return;
  const busy = !!(hand.held || hand.part || guns?.hand === hand);
  wrist.position.lerp(busy ? WRIST.held : WRIST.free, Math.min(1, dt * 10));
}
function attachWrist(hand) {
  // 주먹 위에 떠 있는 판 (주먹 가운데 = 손 공간 원점). 손등보다 높이 띄워 손이 판을 뚫지 않게, 기울기는 처음 그대로
  wrist.position.copy(WRIST.free);                // 몸 가운데 쪽으로 조금 (왼손에만 붙는다)
  wrist.rotation.x = -0.5;
  panel.mesh.position.set(0, 0.32, -0.1);         // 설정판(X)은 상태판보다 위
  panel.mesh.rotation.x = -0.35;
  hand.grip.add(wrist, panel.mesh);
}
const intro = new Intro(camera);                  // 오프닝 (1984 九龍城寨 소개, 12/8)
const placeCard = new PlaceCard(camera);          // 방에 처음 들어가면 이름표
const posters = new Posters(scene, camera);       // 골목 벽보 (가까이서 보면 뜻)
let started = false, lastPlace = '';
const days = new Days({ get game() { return game; }, get repair() { return repair; }, get police() { return police; }, vr: () => renderer.xr.isPresenting });   // 하루 진행 (12/9)
const ledger = new Ledger({ scene, camera, get repair() { return repair; }, get game() { return game; } });   // 카운터 위 이웃 장부 (12/9 팀)
const trustPanel = new TrustPanel({ camera, get repair() { return repair; }, get game() { return game; }, vr: () => renderer.xr.isPresenting });   // 이웃 신뢰도 창 (B / 오른손 A, 12/9)
const policeAlarm = new PoliceAlarm(camera);      // 경찰 인근 도달 경고 (팀 Figma, 12/9)
const raidPanel = makeRaidPanel(0.95);           // 급습 창 (팀 Figma), 눈앞 1.2 m
raidPanel.position.set(0, 0.06, -1.2);
camera.add(raidPanel);
let escapeT = 0;
const ESCAPE_PAPER = 4;                         // 도주 성공 창을 몇 초 보여 주고 결산 신문으로
const escapePanel = makeEscapePanel(0.95);       // 탈출 창 (팀 Figma), 도주에 성공하면 결과판 위에 계속
escapePanel.position.set(0, 0.17, -1.2);
camera.add(escapePanel);
const gameOverPanel = makeGameOverPanel(0.95);    // 게임 오버 창 (팀 Figma, 조직에게 버림받았을 때)
gameOverPanel.position.set(0, 0.02, -1.2);
camera.add(gameOverPanel);
/** 총기 보관함 창에 넣을 총 그림: 총 모델을 옆에서 찍는다 (한 번, VR 들어가기 전) */
async function gunPictures() {
  const pics = {}, W = 512, H = 200;
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0x404040, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(1, 2, 3); sc.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  for (const code of Object.keys(GUNS)) {
    try {
      const gun = await bench.whole(code);
      const box = new THREE.Box3().setFromObject(gun), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const long = size.x >= size.z;                         // 총열이 놓인 축을 옆에서
      const half = Math.max((long ? size.x : size.z) / 2 / (W / H), size.y / 2) * 1.08;
      cam.left = -half * W / H; cam.right = half * W / H; cam.top = half; cam.bottom = -half; cam.updateProjectionMatrix();
      cam.position.copy(mid).add(long ? new THREE.Vector3(0, 0, 10) : new THREE.Vector3(10, 0, 0)); cam.lookAt(mid);
      sc.add(gun);
      const was = renderer.getRenderTarget(), xr = renderer.xr.enabled, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
      renderer.xr.enabled = false;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
      const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
      renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); renderer.xr.enabled = xr;
      sc.remove(gun);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const img = cv.getContext('2d').createImageData(W, H);
      for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);   // 위아래 뒤집기
      cv.getContext('2d').putImageData(img, 0, 0);
      pics[code] = cv;
    } catch { /* 공개판에 없는 총(홍곤·독아)은 그림 없이 */ }
  }
  rt.dispose();
  return pics;
}
const repairedPanel = makeRepairedPanel(0.55);    // 수리 완료 창 (팀 Figma), 4초
repairedPanel.position.set(0, 0.12, -1.2);
camera.add(repairedPanel);
const overPanel = makePanel(1.1, 0.5, 768);
overPanel.position.set(0, 0, -1.6);
overPanel.visible = false;
overPanel.material.depthTest = false;
overPanel.renderOrder = 997;
camera.add(overPanel);
function drawStatus() {
  const money = won(game.money);
  // 위계 (12/9 팀: "정보가 너무 많고 다 같은 크기"): ① 오늘(일차·남은 시간·목표 막대) ② 할 일 ③ 돈 ④ 작은 줄(조직·경고·전과) + 경찰 칸
  const dayOn = days.running, late = dayOn && days.left < 60, goalK = dayOn ? Math.min(1, days.earned / days.goal) : 0;
  const small = [`조직 ${game.trust}`, `경고 ${game.warnings}/3`, days.strikes ? `전과 ${days.strikes}` : '', guns?.owned ? `권총 ${guns.ammo}발` : ''].filter(Boolean).join(' · ');
  const copText = police.raid ? (police.bribed ? '급습 · 매수함' : `급습 · ${renderer.xr.isPresenting ? '오른손 A' : '[G]'} 매수 ${won(POLICE.bribe)}`) : police.phase ? police.name : '';
  // VR 손목판 (헤드셋에서 보는 상태판): ① 일차·남은 시간 ② 목표 막대 ③ 할 일 ④ 작은 줄 + 경찰 칸
  const vrKey = ['wrist2', dayOn && days.day, dayOn && days.clock(), late, Math.round(goalK * 40), money, small, copText, police.phase, game.todo(), renderer.xr.isPresenting];
  wrist.userData.paint(vrKey, (c, W, H) => {
    figBox(c, 2, 2, W - 4, H - 4, { lw: 2 });
    const p = W * 0.07;
    if (dayOn) {
      figText(c, `DAY ${String(days.day).padStart(2, '0')}`, p, H * 0.15, H * 0.075, { face: 'en', align: 'left', color: FIG.dim });
      figText(c, days.clock(), W - p, H * 0.17, H * 0.15, { face: 'en', align: 'right', color: late ? FIG.red : FIG.text });
      figBar(c, p, H * 0.29, W - p * 2, H * 0.03, goalK, goalK >= 1 ? FIG.cyan : FIG.text);
      figText(c, `목표 ${won(days.earned)} / ${won(days.goal)}`, p, H * 0.4, H * 0.065, { align: 'left', color: FIG.dim });
    } else figText(c, money, W / 2, H * 0.2, H * 0.12, { face: 'en' });
    if (game.todo()) figFit(c, game.todo(), W / 2, H * 0.58, H * 0.095, { bold: true, color: FIG.cyan, max: W - p * 2 });
    figText(c, `보유 ${money} · ${small}`, p, H * 0.79, H * 0.058, { align: 'left', color: FIG.dim, max: W * 0.62 });
    const sw = W * 0.055;
    for (let i = 1; i <= 3; i++) { c.fillStyle = i <= police.phase ? FIG.red : FIG.track; c.fillRect(W - p - (4 - i) * (sw + 4), H * 0.77, sw, H * 0.035); }
    if (copText) figText(c, copText, W - p, H * 0.89, H * 0.052, { align: 'right', color: FIG.red, max: W - p * 2 });
    else figText(c, 'X 설정 · A 이웃 신뢰도', W - p, H * 0.89, H * 0.048, { align: 'right', color: FIG.dim });
  });
  { const st = $('status'), el = (cls, text = '') => { const d = document.createElement('div'); d.className = cls; d.textContent = text; return d; };   // 06 오른쪽 위 상태
    const segK = i => i <= police.phase ? 1 : i === police.phase + 1 ? Math.min(1, police.suspicion / POLICE.perPhase) : 0;   // 다음 칸은 의심도만큼 차오름
    const key = [days.day, dayOn && days.clock(), Math.round(goalK * 50), money, small, copText, police.phase, Math.round(segK(police.phase + 1) * 10), game.todo()].join('|');
    if (st.dataset.key !== key) {
      st.dataset.key = key;
      const kids = [];
      if (dayOn) {
        const day = el('day'); day.append(el('d', `DAY ${String(days.day).padStart(2, '0')}`), el(late ? 't late' : 't', days.clock()));
        const goal = el('goal'); const bar = el('bar'); const fill = el(goalK >= 1 ? 'fill done' : 'fill'); fill.style.width = `${goalK * 100}%`; bar.append(fill);
        goal.append(bar, el('cap', `목표 ${won(days.earned)} / ${won(days.goal)}`));
        kids.push(day, goal);
      }
      if (game.todo()) kids.push(el('todo', game.todo()));
      kids.push(el('money', money));
      const cop = el('cop'); cop.append(el('en', 'POLICE'), ...[1, 2, 3].map(i => { const sg = el(i <= police.phase ? 'seg on' : 'seg'); const k = segK(i); if (k > 0 && k < 1) sg.style.background = `linear-gradient(90deg, rgba(255,13,0,.55) ${k * 100}%, rgba(233,226,211,.2) ${k * 100}%)`; return sg; }));
      kids.push(el('info', small), cop);
      if (copText) kids.push(el('phase bad', copText));
      st.replaceChildren(...kids);
    } }
  const lost = game.over?.title === '게임 오버';
  if (lost) gameOverPanel.userData.show({ text: `${game.over.text} · ${days.day}일 버팀`, money, sold: game.sold, key: renderer.xr.isPresenting ? 'TRIGGER' : '[R]' });
  else if (gameOverPanel.visible) gameOverPanel.userData.hide();
  overPanel.visible = !!game.over && !arrest?.paper && !lost;
  overPanel.position.y = game.over?.title === '탈출 성공' ? -0.3 : 0;   // 탈출이면 위에 탈출 창, 아래 작은 결과판
  if (game.over?.title === '탈출 성공') overPanel.userData.set([{ text: game.over.text, size: 42, bold: true }, { text: `번 돈 ${money} · 판매 ${game.sold}건`, size: 36, color: '#a3a3a3' }, { text: `${renderer.xr.isPresenting ? '방아쇠' : '[R]'} — ${days.final ? '처음부터' : `${days.day + 1}일차 시작`}`, size: 34, color: '#28f1f1' }]);
  else if (game.over) overPanel.userData.set([{ text: game.over.title, size: 72, bold: true, color: game.over.win ? '#28f1f1' : '#ff7b5c' }, { text: game.over.text, size: 38 }, { text: `번 돈 ${money} · 판매 ${game.sold}건`, size: 36, color: '#a3a3a3' }, { text: renderer.xr.isPresenting ? '방아쇠를 당기면 다시 시작' : '[R] 다시 시작', size: 34, color: '#28f1f1' }], game.over.win ? '#28f1f1' : '#ff7b5c');
}
// VR 에서 바라보는 점 (키보드 F 를 썼을 때만)
const gaze = new THREE.Mesh(new THREE.CircleGeometry(0.006, 16), new THREE.MeshBasicMaterial({ color: 0x28f1f1, depthTest: false, toneMapped: false }));
gaze.position.z = -1;
gaze.renderOrder = 999;
gaze.visible = false;
camera.add(gaze);
/** 컨트롤러가 가리키는, 멀리서 잡을 수 있는 것 (4 m) */
function pointed(hand) {
  if (!police || hand.held || hand.part || hand.aiming || game.over) return null;
  const from = hand.c.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(0, 0, -1).transformDirection(hand.c.matrixWorld);
  const beam = new THREE.Ray(from, dir), at = new THREE.Vector3(), list = [];
  const add = (o, kind, label, pad = 0.06, target = o) => list.push({ o, kind, label, pad, target });
  if (bench.active) for (const p of bench.parts) if (!p.placed && !p.holder) add(p.body, 'part', `${p.name} 잡기`, 0.03, p);
  for (const g of grabbables) if (g.parent === scene) add(g, 'item', g.userData.kind === 'bag' ? `'${g.userData.code}' 부품 가방 잡기` : g.userData.kind === 'repair' ? `${g.userData.name} 잡기` : `'${g.userData.code}' 총 잡기`);
  for (const s of repair.screws) add(s, 'screw', '나사 조이기', 0.1);
  if (repair.visitor?.carry && repair.visitor.state === 'waiting') add(repair.visitor.carry, 'visitor', `${repair.visitor.itemName} 받기`, 0.12);
  if (game.call) add(game.phone, 'phone', '전화 받기', 0.1);
  for (const o of [shutter.handle, ...shutter.switches]) add(o, 'shutter', shutter.isDown ? '셔터 올리기' : '셔터 내리기', 0.08);
  const cast = (beam, extra) => {
    let best = null, dist = 4, screw = false;
    for (const t of list) {
      if (!beam.intersectBox(new THREE.Box3().setFromObject(t.o).expandByScalar(t.pad + extra), at)) continue;
      const d = at.distanceTo(beam.origin), s = t.kind === 'screw';      // 나사는 그 뒤의 물건보다 먼저 잡힌다
      if (d > 4 || (screw && !s)) continue;
      if ((s && !screw) || d < dist) { dist = d; screw = s; best = { ...t, distance: at.distanceTo(from) }; }
    }
    return best;
  };
  const hit = cast(beam, 0);
  if (hit || hand.source?.handedness === 'left') return hit;
  aimRay();                                        // 오른손은 바라보는 것도 잡힌다
  const seen = cast(ray.ray, 0.08);
  return seen && { ...seen, gaze: true };
}
/** 시비 선택지: 가리키거나(오른손은 바라봐도) 방아쇠·그립으로 고른다 */
function aimedChoice(hand) {
  if (!street?.open) return -1;
  const i = street.hit(new THREE.Ray(hand.c.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(0, 0, -1).transformDirection(hand.c.matrixWorld)));
  if (i >= 0 || hand.source?.handedness === 'left') return i;
  aimRay();
  return street.hit(ray.ray);
}
function pickChoice(hand) {
  const i = aimedChoice(hand);
  if (i < 0) return false;
  buzz(hand, 0.5, 40);
  return street.choose(i);
}
function grabPointed(hand, t) {
  if (t.kind === 'screw') { repair.turn(t.target); return; }
  if (t.kind === 'visitor') { const it = repair.take(); if (!it) return; t = { ...t, kind: 'item', target: it }; }
  if (t.kind === 'phone') game.answer();
  else if (t.kind === 'shutter') useShutter();
  else if (t.kind === 'part') {
    hand.part = t.target;                          // 멀리서 집은 부품은 가리키는(바라보는) 작업대 위를 따라온다
    bench.grab(t.target, bench);
  } else {
    hand.held = t.target;
    if (t.target === repair.item) repair.clearScrews();
    delete t.target.userData.fall;
    hand.grip.attach(t.target);
    if (t.target.userData.kind === 'gun') poseInHand(t.target);
    else t.target.position.set(0, -0.06, -0.1);
  }
  buzz(hand, 0.5, 50);
}
/** VR 컨트롤러 대신 주인공 손을 보인다 (hands.glb 를 못 읽었으면 컨트롤러 그대로) */
let handModels = null;
function dressHand(hand) {
  if (!handModels || !hand.source || hand.model) return;
  const src = handModels[hand.source.handedness === 'left' ? 'L' : 'R'];
  if (!src) return;
  hand.model = makeHand(src, HANDS.tilt, HANDS.idleTilt);
  hand.grip.add(hand.model);
  hand.ctrlModel.visible = false;
}
function buzz(hand, strength, ms) { hand.source?.gamepad?.hapticActuators?.[0]?.pulse?.(strength, ms); }
let turnReady = true;
let testCombo = false;
/** 시연용 (퀘스트에는 P 키가 없어서): 양손 위 버튼 B·Y 를 함께 누르면 경찰 단계를 한 칸 넘긴다. 각 손의 수그리기 전환은 두 번 일어나 제자리 */
function tickTestCombo() {
  const both = hands.length === 2 && hands.every(h => h.source?.gamepad?.buttons?.[5]?.pressed);
  if (both && !testCombo && started && !intro.active && !game?.over && police && !police.raid) {
    crouchOn = false;                                // 먼저 누른 손이 바꾼 수그리기는 되돌린다
    police.set(police.phase + 1);
    say(`[시연] 경찰 단계 → ${police.name}`, 'bad');
  }
  testCombo = both;
}
function tickVR(dt) {
  marker.visible = false;
  tickWrist(dt);
  tickTestCombo();
  for (const h of hands) {
    if (h.part) tickFarPart(h, dt);
    if (h.model?.userData.rigged) {                  // 손가락: 빈손은 살짝 펴고, 집으면 쥐고, 총은 검지를 방아쇠에 걸었다가 쏠 때(Space) 당긴다
      const btn = h.source?.gamepad?.buttons ?? [];
      const gun = guns?.heldGun(h);
      const full = h.held || h.part || gun || btn[1]?.pressed;
      const want = full ? HANDS.fist : HANDS.open;
      const wantIdx = gun ? (btn[0]?.pressed ? HANDS.trigger : HANDS.onTrigger) : want;
      const u = h.model.userData, k = Math.min(1, dt * 14);
      if (Math.abs(want - u.grip) > 0.005 || Math.abs(wantIdx - (u.idx ?? 0)) > 0.005 || !!gun !== !!u.gun) {
        const g = u.grip + (want - u.grip) * k;
        u.pose(g, g, (u.idx ?? 0) + (wantIdx - (u.idx ?? 0)) * k, !!gun);
      }
    }
    const axes = h.source?.gamepad?.axes ?? [];
    const x = axes[2] ?? axes[0] ?? 0, y = axes[3] ?? axes[1] ?? 0;
    const menu = h.source?.gamepad?.buttons?.[4]?.pressed;         // 왼손 X
    if (h.source?.handedness === 'left' && menu && !h.menu) panel.toggle();
    h.menu = menu;
    const duck = h.source?.gamepad?.buttons?.[5]?.pressed || h.source?.gamepad?.buttons?.[3]?.pressed;   // B·Y 또는 스틱 누르기 = 수그리기
    if (duck && !h.duck && !testCombo) { crouchOn = !crouchOn; say(crouchOn ? '수그림' : '일어섬'); }
    h.duck = duck;
    const a = h.source?.gamepad?.buttons?.[4]?.pressed && h.source.handedness === 'right';      // 오른손 A = 급습 중엔 경찰 매수, 평소엔 이웃 신뢰도 창
    if (a && !h.a) { if (police?.raid) police.bribe(); else if (started && !intro.active && !game?.over) trustPanel.toggle(); }
    h.a = a;
    if (h.source?.handedness === 'left' && panel.open) { panel.stick(x, y); h.target = null; continue; }
    if (h.source?.handedness === 'right') {
      if (Math.abs(x) < 0.3) turnReady = true;
      else if (Math.abs(x) > 0.7 && turnReady) {         // 정해진 각도씩 딱딱 끊어 돌기 (멀미가 덜하다)
        turnReady = false;
        const f = feet(), a = -Math.sign(x) * THREE.MathUtils.degToRad(settings.turn);
        rig.rotation.y += a;
        const d = new THREE.Vector3().subVectors(rig.position, f).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a);
        rig.position.x = f.x + d.x;
        rig.position.z = f.z + d.z;
      }
    } else if (!(bench.active && bench.near(feetAtHand()) && Math.hypot(x, y) < 0.6) && settings.smooth && Math.hypot(x, y) > 0.15) {
      const look = camera.getWorldDirection(new THREE.Vector3());
      look.y = 0;
      look.normalize();
      const side = new THREE.Vector3(-look.z, 0, look.x);
      tryMove((side.x * x - look.x * y) * settings.speed * (crouchK > 0.5 ? 0.55 : 1) * dt, (side.z * x - look.z * y) * settings.speed * (crouchK > 0.5 ? 0.55 : 1) * dt);
    }
    h.target = null;
    h.look = (h.look ?? 0) - dt;
    if (h.look <= 0) { h.look = 0.1; h.far = pointed(h); if (h.far && toastLeft <= 0.2) { say(`그립 버튼 · ${h.far.label}`); toastLeft = 0.35; } }
    h.line.visible = !!h.far && !h.far.gaze && !h.aiming;
    if (h.line.visible) h.line.scale.z = h.far.distance / 5 / rig.scale.x;
    if (!h.aiming) continue;
    h.line.scale.z = 1;
    h.line.visible = true;
    const from = h.c.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, -1).transformDirection(h.c.matrixWorld);
    ray.set(from, dir);
    ray.far = 8;
    const hit = ray.intersectObject(floor)[0];
    ray.far = Infinity;
    if (!hit || Math.abs(hit.point.y - rig.position.y) > 1 || shutterBlocks(feet(), hit.point.x, hit.point.z)) continue;
    h.target = hit.point.clone().setY(hit.point.y - 0.04);
    marker.position.copy(hit.point).y += 0.02;
    marker.visible = true;
  }
}
renderer.xr.addEventListener('sessionstart', () => { if (!loaded) { renderer.xr.getSession()?.end(); return; }   // 에뮬레이터 'Enter XR' 등으로 불러오기 전에 들어오면 돌려보냄
  $('start').hidden = true; rig.rotation.y = yaw; rig.scale.setScalar(1.15); camera.rotation.set(0, 0, 0); applySettings(); begin(); });
renderer.xr.addEventListener('sessionend', () => { $('start').hidden = false; yaw = rig.rotation.y; rig.rotation.y = 0; rig.scale.setScalar(1); camera.position.set(0, EYE, 0); applySettings(); });

// ---------- 조립할 때 작업대를 내려다보기 (PC 만. VR 은 시점을 움직이면 멀미가 난다) ----------
let viewK = 0, stillFor = 0, wasView = false;
function assemblyView(dt) {
  const on = bench.active && bench.near(feetAtHand()) && stillFor > 0.35;
  viewK = THREE.MathUtils.damp(viewK, on ? 1 : 0, 5, dt);
  const eye = new THREE.Vector3(0, EYE - CROUCH * crouchK, 0);
  if (viewK > 0.002) {
    const spot = bench.stage.localToWorld(new THREE.Vector3(0, 1.12, 0.62)).sub(rig.position);
    eye.lerp(spot, viewK);
  }
  camera.position.copy(eye);
  if (on && !wasView) aimIn = 0.7;
  wasView = on;
  if (aimIn <= 0) return;
  aimIn -= dt;
  const at = bench.stage.localToWorld(new THREE.Vector3(0, 0, 0.1)).sub(bench.stage.localToWorld(new THREE.Vector3(0, 1.12, 0.62)));
  const wantYaw = Math.atan2(-at.x, -at.z), k = 1 - Math.exp(-7 * dt);
  yaw += Math.atan2(Math.sin(wantYaw - yaw), Math.cos(wantYaw - yaw)) * k;
  pitch += (Math.atan2(at.y, Math.hypot(at.x, at.z)) - pitch) * k;
}
let aimIn = 0;

/** 지금 할 수 있는 것 */
function hintText() {
  if (guns?.drawn) return renderer.xr.isPresenting ? '' : `[클릭] 쏘기 · [Q] 허리에 차기 · ${guns.ammo}발`;
  if (guns && guns.where === 'drawer' && !held && guns.nearDrawer(feetAtHand())) return '[Q] 카운터 밑 호신용 권총 꺼내기';
  if (!held && !heldPart && !bench.active) { aimRay(); if (aimedScrew(ray.ray)) return '[E·클릭] 나사 조이기'; if (aimedVisitor(ray.ray)) return `[E] ${repair.visitor.itemName} 받기`; }
  if (held?.userData.kind === 'repair') return held.userData.broken ? (repair.nearBench(feetAtHand()) || repair.nearBench(handAt()) ? '[E] 수리 작업대에 놓기' : '[E] 내려놓기') : repair.nearOwner(handAt()) || repair.nearOwner(feetAtHand()) ? `[E] ${held.userData.name} 돌려주기` : '[E] 내려놓기';
  if (street.open) return street.hover >= 0 ? '[E·클릭] 고르기' : '선택지를 바라보고 [E·클릭] 또는 숫자 1 2 3';
  const way = !held && !heldPart && !bench.active ? routes?.near() : null;
  if (way) return renderer.xr.isPresenting ? `그립 버튼 · ${way.label}` : `[E] ${way.label}`;
  const g = held || heldPart ? null : aimed();
  aimRay();
  const part = !held && !heldPart && bench.active ? bench.hit(ray) : null;
  return heldPart ? `[E·클릭] ${heldPart.name} 놓기 · 같은 모양의 흐린 자리로 가져가세요`
    : held && held.userData.kind === 'gun' && (game.customerNear(handAt()) || game.customerNear(feetAtHand())) ? `[E] 손님에게 '${held.userData.code}' 건네기`
    : held && held.userData.kind === 'gun' && game.nearVault(feetAtHand()) ? '[E] 총기 보관함에 넣기'
    : held ? (held.userData.kind === 'bag' && bench.near(feetAtHand()) ? `[E] '${held.userData.code}' 조립 시작` : '[E] 내려놓기')
    : part ? `[E·클릭] ${part.name} 집기` : g ? (g.userData.kind === 'bag' ? `[E] '${g.userData.code}' 부품 가방 들기` : g.userData.kind === 'repair' ? `[E] ${g.userData.name} 들기` : `[E] '${g.userData.code}' 총 들기`)
    : aimedShutter() ? (shutter.isDown ? '[E] 셔터 올리기' : '[E] 셔터 내리기') : game.call && aimedPhone() ? '[E] 전화 받기' : game.nearVault(feetAtHand()) && game.stock.length ? `[E] '${game.nextGun()}' 총 꺼내기`
    : (() => { const p = street.personAt(ray.ray); return p?.id && NEIGHBOR_NAMES[p.id] ? (p.wantsFavor ? `[E] ${NEIGHBOR_NAMES[p.id]}의 부탁 듣기` : `[E] ${NEIGHBOR_NAMES[p.id]}에게 말 걸기`) : ''; })();
}

// ---------- 매 프레임 ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  {                                                     // 수그리기: VR 은 B·Y·스틱, PC 는 C·Ctrl 누르는 동안, 덕트 안은 저절로
    const want = crouchOn || (!renderer.xr.isPresenting && (keys.has('KeyC') || keys.has('ControlLeft'))) || (map && inDuct(feet()));
    const k = THREE.MathUtils.damp(crouchK, want ? 1 : 0, 9, dt);
    if (Math.abs(k - crouchK) > 1e-4) { crouchK = k; if (renderer.xr.isPresenting) { lift.position.y = liftY - CROUCH * crouchK; } }
  }
  tickSounds(dt);
  tickDoors(dt);
  for (const bp of [raidPanel, escapePanel, gameOverPanel]) {           // PC 는 화면 폭의 70%, VR 도 비슷하게 1.65 m 폭(퀘스트 2 시야 약 90도의 70%, 12/6 팀: VR 이 작음)
    if (!bp.visible) continue;
    const hw = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect * 1.2 * 2;
    bp.userData.fit = renderer.xr.isPresenting ? 1.65 / 0.95 : Math.min(2, hw * 0.7 / 0.95);
    bp.userData.tick(dt);
  }
  if (repairedPanel.visible) {                              // 수리 완료 창은 작게: VR 0.9 m, PC 화면 폭 40%
    const hw = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect * 1.2 * 2;
    repairedPanel.userData.fit = renderer.xr.isPresenting ? 1.0 / 0.55 : Math.min(1.6, hw * 0.4 / 0.55);
    repairedPanel.userData.tick(dt);
    if (game?.over || arrest?.active || raidPanel.visible) repairedPanel.userData.hide();
  }
  {                                                        // 오프닝·공간 이름표 크기: VR 은 그대로, PC 는 화면 폭에 맞춤
    const hw = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect * 1.2 * 2, vr = renderer.xr.isPresenting;
    intro.fit = vr ? 1 : Math.min(1.1, hw * 0.92 / 1.6);
    placeCard.fit = vr ? 1.5 : Math.min(1.4, hw * 0.34 / 0.62);
    intro.tick(dt); placeCard.tick(dt);
    posters.fit = vr ? 1.35 : placeCard.fit; posters.tick(dt, camera.getWorldPosition(new THREE.Vector3()), !started || intro.active || !!game?.over || !!arrest?.active);
    document.body.classList.toggle('intro', intro.active);        // 오프닝 동안 PC 화면 글자 숨김
    if (game?.over || arrest?.active || police?.raid) placeCard.hide();
  }
  const escaped = game?.over?.title === '탈출 성공';
  if (escaped && arrest && !arrest.paper) {                  // 도주 성공 창을 잠깐 보여 준 뒤 결산 신문 (12/9 팀: 탈출해도 신문이 나와야)
    escapeT += dt;
    if (escapeT > ESCAPE_PAPER) { const r = days.finish(true); arrest.showPaper(c => days.drawLedger(c, r)); }
  } else if (!escaped) escapeT = 0;
  const showEscape = escaped && !arrest?.paper;
  if (showEscape && !escapePanel.visible) escapePanel.userData.show(Infinity);
  if (!showEscape && escapePanel.visible) escapePanel.userData.hide();
  if (game?.over || arrest?.active) raidPanel.userData.hide();
  if (game?.over || arrest?.active || intro.active || police?.raid) trustPanel.close();
  trustPanel.tick();
  if ((game?.over || arrest?.active || intro.active) && ledger.busy) ledger.putBack();
  ledger.tick();
  policeAlarm.tick(dt, feet(), police?.cops, !started || intro.active || !!game?.over || !!arrest?.active, renderer.xr.isPresenting, !!police?.raid, game ? [game.lockerAt, game.vaultAt] : []);   // 평소엔 작업실 근처만, 급습 땐 계단·가까이 (12/9)
  if (map && floor && guide) {
    arrest?.tick(dt);
    { const cuffed = !!arrest?.fx.visible; for (const h of hands) h.grip.visible = !cuffed; }   // 수갑 장면에서는 수갑 찬 두 손만 (VR 손은 숨김)
    guns?.tick(dt);
    if (($('start').hidden || renderer.xr.isPresenting) && !arrest?.active && !intro.active) { game.tick(dt); if (!game.over && days.tick(dt)) endDay(); if (!game.over) { police.tick(dt); if (!game.over) street.tick(dt); if (!game.over) repair.tick(dt); } guide.tick(dt); }
    const up = rig.position.y > 20, outside = rig.position.z < -18.3 && !up;      // 뒷골목 지붕길에서는 건물이 다 보인다
    for (const k in zones) for (const o of zones[k]) o.visible = outside || k === 'za' || (k === 'z6' ? !up : up || o.userData.lid);   // 지하에서도 7층 바닥판(지하 천장)은 보인다
    routes.tick();
    if (!arrest?.active && !game?.over) help?.tick(dt); else if (game?.over && help?.on) help.stop();
    drawStatus();
    if (street.open) {                              // 고르려는 선택지를 밝게
      let i = -1;
      if (renderer.xr.isPresenting) { for (const h of hands) if (i < 0) i = aimedChoice(h); } else { aimRay(); i = street.hit(ray.ray); }
      street.hover = i;
    }
    tickPart(dt);
    bench.tick(dt);
    toastLeft -= dt;
    toast.visible = toastLeft > 0 && renderer.xr.isPresenting;
    if (renderer.xr.isPresenting) {
      if (!HEADSET) levelView();
      tickVR(dt);
      keepHeadInside(dt);
      if (!fade) { veil.visible = wallFade > 0.01; veil.material.opacity = wallFade; }
      if (gaze.visible && toastLeft <= 0) { const t = hintText(); if (t) { say(t); toastLeft = 0.25; } }
      else if (toastLeft <= 0 && !hands.some(h => h.held || h.part)) {
        const w = routes.near();
        if (w) { say(`그립 버튼 · ${w.label}`); toastLeft = 0.35; }
        else if (guns?.drawerCue()) { say(`청록 고리에 손을 대고 그립 · 호신용 권총 꺼내기${HEADSET ? '' : ' (에뮬레이터 V)'}`); toastLeft = 0.35; }
      }
    }
    else {
      assemblyView(dt);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      arrest?.view(camera);                       // 붙잡힐 때 화면 흔들림·밀쳐짐
      const x = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), z = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
      stillFor = x || z ? 0 : stillFor + dt;
      if (x || z) {
        const v = new THREE.Vector3(x, 0, z).normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).multiplyScalar((crouchK > 0.5 ? 1.2 : keys.has('ShiftLeft') ? 4 : 2.4) * dt);
        tryMove(v.x, v.z);
      }
      // 알림(#toast)과 지금 할 수 있는 행동(#hint)을 따로 보여 준다 — 알림이 [E] 안내를 가리지 않게 (12/9)
      const show = (h, t, kind) => {                // 팀 Figma: 좋은 일은 청록, 나쁜 일은 빨강 테두리
        if (h.dataset.text !== t) { h.dataset.text = t; h.replaceChildren(...String(t).split(/'([^']+)'/).map((p, i) => { if (!(i % 2)) return p; const b = document.createElement('b'); b.textContent = p; return b; }).filter(p => p !== '')); }   // '…' 안은 청록
        h.dataset.kind = kind; };                    // UI 규칙: 왼쪽 띠 — 좋은 일 청록, 나쁜 일 빨강 (index.html)
      show($('toast'), toastLeft > 0 ? toastText : '', toastKind);
      show($('hint'), hintText(), 'normal');
    }
    tickPortals();
    { const pn = placeName(rig.position); $('where').textContent = pn;
      if (pn !== lastPlace && started && !intro.active && !police?.raid && !game?.over) { lastPlace = pn; placeCard.enter(pn); } }
    for (const g of grabbables) if (g.userData.fall !== undefined) {
      g.position.y = Math.max(g.userData.fall, g.position.y - 4 * dt);
      if (g.position.y <= g.userData.fall) delete g.userData.fall;
    }
  }
  tickFade(dt);
  renderer.render(scene, camera);
});
load().catch(e => { $('load').textContent = '불러오지 못했어요: ' + e.message; console.error(e); });
window.dev = { get days() { return days; }, trustPanel, rig, camera, goTo, get posters() { return posters; }, get flyers() { return flyers; }, get wallFade() { return wallFade; }, keepHeadInside, tickVR, levelView, get guns() { return guns; }, get arrest() { return arrest; }, tickFarPart, sitAtBench, get game() { return game; }, get police() { return police; }, get shutter() { return shutter; }, get street() { return street; }, get repair() { return repair; }, get guide() { return guide; }, zones, get nav() { return nav; }, begin, restart, takeFromVault, handOver, hold, panel, settings, wrist, attachWrist };
window.game = { rig, camera, renderer, scene, tryMove, goTo, groundAt, look: (y, p) => { yaw = y; pitch = p; }, get map() { return map; }, get portals() { return portals; }, grabbables, toggleHeld, useBag, drop, hands, get bench() { return bench; } };
