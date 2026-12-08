// 이웃 장부 (12/9 팀: "카운터에 노트를 두고 그걸 확인") — 수리점 카운터 위의 낡은 장부.
// 평소엔 카운터 위에 펼쳐진 채 비스듬히 놓여 있어 그냥 내려다봐도 읽힌다 (12/9 팀: "그냥 펼쳐지기도 해야").
// VR: 그립으로 집으면 손 위로 들어 올려 얼굴 쪽을 봄, 놓으면 카운터로 돌아감.
// 키보드(에뮬레이터 F · PC E): 장부 가까이(1.8 m)에서 그쪽을 보고 누르면 눈앞에 크게, 다시 누르면 제자리.
// 펼친 면 = 팀 Figma 「이웃 신뢰도_VR용 장부」(12/9): 누런 종이·폴라로이드 사진·막대(60% 붉은 눈금). 표지는 예전 그대로. 사진은 assets/ui/ledger_faces.jpg.
import * as THREE from 'three';
import { TRUST } from './trust.js';

export const LEDGER = {
  spot: [-0.62, 22.6, -8.4],    // 카운터 윗면 빈자리 (금전등록기·전화기와 부품 가방 사이 — 파이프 램프에 안 가림)
  rest: 0.85,                    // 놓여 있을 때 크기 (들면 1)
  yaw: -90,                      // 글 위쪽이 +X(가게 안쪽) → 카운터 앞(서쪽)에 선 사람이 바로 읽음
  lean: 0.3,                     // 놓인 장부 위쪽을 들어 올린 각 (rad, 독서대처럼)
  near: 1.8, look: 35,           // 키보드로 펼칠 수 있는 거리(m)·시선 각(도)
  size: [0.22, 0.3],            // 한 쪽 크기 (m) — 펼치면 0.44 × 0.3
  thick: 0.035,
  grab: 0.32,                    // 그립이 이 거리 안이면 집힘
  handUp: 0.09, handFwd: 0.06,  // 손에 든 장부: 손보다 조금 위·앞
  view: 0.48,                    // 키보드로 펼칠 때 눈앞 거리
  open: 60,
  // 이웃마다 도주로 (12/9 팀: 이웃이 말로 알려 주면 알림이 많아서 장부에 적어 둠). 급습 때 바닥 청록 점이 이 길로 안내
  routes: { dealer: '환기구 → 배수로', food: '주방 뒷문 → 사다리 → 지붕길 비상구', gamble: '계단 → 도박장 지하 출구', clinic: '지하 비밀 벽 → 환자 이송 위장', junk: '고물상 창고 은닉처' },
  names: { dealer: '마약상', food: '음식점 아주머니', gamble: '도박상', clinic: '불법 의료인', junk: '고물상', org: '조직' },   // Figma 장부 이름
};
const KR = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', HEAD = `"Black Han Sans", ${KR}`, SEAL = '"Noto Serif TC", "Songti TC", serif';
const PAGE = '#d3c3aa', CYAN = '#28f1f1';   // Figma 장부 종이색·강조

export class Ledger {
  /** env: { scene, camera, repair, game, say } (repair·game 은 나중에 생겨도 됨) */
  constructor(env) {
    this.env = env;
    const [w, h] = LEDGER.size, t = LEDGER.thick;
    this.root = new THREE.Group();
    // 덮인 장부: 붉은 갈색 천 표지 + 종이 옆면
    this.closed = new THREE.Group();
    const cover = new THREE.MeshStandardMaterial({ color: 0x5a1f17, roughness: 0.85 });
    const paper = new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.95 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, t, h), [paper, cover, cover, cover, paper, paper]);
    body.position.y = t / 2;
    const lab = this.label();
    lab.position.y = t + 0.0015;
    this.closed.add(body, lab);
    this.root.add(this.closed);
    // 펼친 장부: 표지 판 + 두 쪽 (가운데가 살짝 접힘)
    this.opened = new THREE.Group();
    this.canvas = document.createElement('canvas');
    this.canvas.width = 2048; this.canvas.height = Math.round(2048 * h / (w * 2));
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const page = (side) => {
      const tx = this.tex.clone(); tx.repeat.set(0.5, 1); tx.offset.set(side < 0 ? 0 : 0.5, 0); tx.needsUpdate = true;
      this.pages.push(tx);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false, fog: false }));
      const pivot = new THREE.Group();
      m.position.x = side * w / 2;
      pivot.rotation.y = -side * 0.12;              // 책 가운데가 살짝 들어감
      pivot.add(m);
      return pivot;
    };
    this.pages = [];
    const back = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 0.02, h + 0.02, 0.006), cover);
    back.position.z = -0.012;
    this.opened.add(back, page(-1), page(1));
    this.opened.visible = false;
    this.root.add(this.opened);
    env.scene.add(this.root);
    this.photos = new Image();                   // 팀 Figma 장부의 폴라로이드 사진 6장 (229×288, 마약상·음식점·도박상·의료인·고물상·조직)
    this.photos.onload = () => { this.key = ''; };
    this.photos.src = 'assets/ui/ledger_faces.jpg';
    this.hand = null; this.viewing = false; this.key = '';
    this.putBack();
  }
  /** 표지 글: 賬簿 + 이웃 */
  label() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 340;
    const x = c.getContext('2d');
    x.fillStyle = '#e8dcc0'; x.fillRect(58, 40, 140, 200);
    x.strokeStyle = '#3a2a1e'; x.lineWidth = 4; x.strokeRect(66, 48, 124, 184);
    x.fillStyle = '#2a1d14'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `900 64px ${SEAL}`; x.fillText('賬', 128, 100); x.fillText('簿', 128, 172);
    x.font = `600 22px ${KR}`; x.fillText('이웃', 128, 218);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    this.labelTex = tx;
    document.fonts?.ready.then(() => { x.clearRect(0, 0, 256, 340); x.fillStyle = '#e8dcc0'; x.fillRect(58, 40, 140, 200); x.strokeRect(66, 48, 124, 184); x.fillStyle = '#2a1d14'; x.font = `900 64px ${SEAL}`; x.fillText('賬', 128, 100); x.fillText('簿', 128, 172); x.font = `600 22px ${KR}`; x.fillText('이웃', 128, 218); tx.needsUpdate = true; });
    const [w, h] = LEDGER.size;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.9 }));
    return m;
  }
  get busy() { return !!this.hand || this.viewing; }
  /** 카운터 위에 덮어 둔다 */
  putBack() {
    this.hand = null; this.viewing = false;
    this.env.scene.attach(this.root);
    this.root.position.fromArray(LEDGER.spot);
    this.root.scale.setScalar(LEDGER.rest);
    this.root.position.y += LEDGER.rest * LEDGER.size[1] / 2 * Math.sin(LEDGER.lean) + 0.012;   // 아래 모서리가 카운터에 닿게
    this.root.rotation.set(-Math.PI / 2 + LEDGER.lean, THREE.MathUtils.degToRad(LEDGER.yaw), 0, 'YXZ');
    this.open();                                        // 덮지 않고 펼친 채로 둔다
  }
  open() { this.closed.visible = false; this.opened.visible = true; this.paint(); }
  /** VR 그립: 손 가까이면 집는다 */
  grab(hand, grip, p) {
    if (this.busy || new THREE.Box3().setFromObject(this.opened).distanceToPoint(p) > LEDGER.grab) return false;
    this.viewing = false;
    this.hand = hand; this.grip = grip;
    this.open();
    return true;
  }
  release() { this.putBack(); }
  /** 키보드(F·E): 바라보는 장부를 눈앞에 펼침 / 닫음 */
  aimedBy(ray) {
    if (this.hand) return false;
    const box = new THREE.Box3().setFromObject(this.opened).expandByScalar(0.06);
    const hit = ray.intersectBox(box, new THREE.Vector3());
    if (hit && hit.distanceTo(ray.origin) < 2.6) return true;
    // 정확히 겨누지 않아도: 가까이 서서 대략 그쪽을 보고 있으면 (에뮬레이터는 손 방향 맞추기가 어려움)
    const cam = this.env.camera, eye = cam.getWorldPosition(new THREE.Vector3()), to = box.getCenter(new THREE.Vector3()).sub(eye);
    return to.length() < LEDGER.near && to.normalize().angleTo(cam.getWorldDirection(new THREE.Vector3())) < THREE.MathUtils.degToRad(LEDGER.look);
  }
  toggleView() {
    if (this.viewing) { this.putBack(); return; }
    this.viewing = true; this.hand = null;
    this.open();
  }
  tick() {
    if (!this.busy) { this.paint(); return; }          // 카운터 위: 신뢰도가 바뀌면 다시 그림
    const cam = this.env.camera, eye = cam.getWorldPosition(new THREE.Vector3());
    this.root.scale.setScalar(1);
    if (this.hand) {                                    // 손 위에 펼쳐 들고, 늘 내 얼굴 쪽으로
      const g = this.grip.getWorldPosition(new THREE.Vector3());
      const toEye = eye.clone().sub(g).setY(0).normalize();
      this.root.position.copy(g).addScaledVector(toEye, LEDGER.handFwd).y += LEDGER.handUp;
    } else {                                            // 눈앞에 (조금 아래)
      const dir = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      this.root.position.copy(eye).addScaledVector(dir, LEDGER.view).y -= 0.1;
    }
    this.root.rotation.order = 'XYZ';
    this.root.lookAt(eye);
    this.root.rotateX(-0.12);                           // 살짝 뒤로 젖혀 읽기 편하게
    this.paint();
  }
  values() {
    const t = this.env.repair?.trust ?? {}, g = this.env.game;
    return TRUST.slots.map(s => Math.round(s.id === 'org' ? g?.trust ?? 0 : t[s.id] ?? 0));
  }
  /** 펼친 두 쪽 그리기 (바뀐 게 있을 때만) — 팀 Figma 「이웃 신뢰도_VR용 장부」 (2029×1364) 좌표 그대로 */
  paint() {
    const vals = this.values(), key = vals.join(',') + this.photos.complete;
    if (key === this.key) return;
    this.key = key;
    const c = this.canvas.getContext('2d'), W = this.canvas.width, H = this.canvas.height;
    const k = W / 2029;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = PAGE; c.fillRect(0, 0, W, H);
    c.setTransform(k, 0, 0, k, 0, (H - 1364 * k) / 2);
    // 가운데 접힘: 가는 선 + 옅은 그림자
    const fold = c.createLinearGradient(984, 0, 1044, 0);
    fold.addColorStop(0, 'rgba(70,50,25,0)'); fold.addColorStop(0.5, 'rgba(70,50,25,.16)'); fold.addColorStop(1, 'rgba(70,50,25,0)');
    c.fillStyle = fold; c.fillRect(984, -40, 60, 1450);
    c.fillStyle = 'rgba(60,45,30,.45)'; c.fillRect(1013, -40, 2.4, 1450);
    const text = (t, x, y, size, { font = HEAD, weight = 400, color = '#000', align = 'left' } = {}) => { c.font = `${weight} ${size}px ${font}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(t, x, y); return c.measureText(t).width; };
    text('이웃 장부', 75, 132, 100);
    // 사람 칸: 왼쪽 마약상·음식점·도박상, 오른쪽 불법 의료인·고물상·조직
    const order = ['dealer', 'food', 'gamble', 'clinic', 'junk', 'org'];
    const ROW = [221, 578, 948], COL = [85, 1103];
    order.forEach((id, n) => {
      const i = TRUST.slots.findIndex(s => s.id === id), s = TRUST.slots[i], v = vals[i];
      const x = COL[n < 3 ? 0 : 1], y = ROW[n % 3] + (n >= 3 && n % 3 === 0 ? 9 : 0);
      // 폴라로이드 사진 (229×288)
      c.fillStyle = '#fff'; c.fillRect(x, y, 229, 288);
      if (this.photos.complete && this.photos.naturalWidth) c.drawImage(this.photos, n * 229 + 2, 2, 225, 284, x + 2, y + 2, 225, 284);
      c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(x + 3, y + 3, 223, 282);
      // 이름 · 막대 · %
      const nx = x + 262, open = v >= LEDGER.open, by = [357.6, 722.9, 1088.2][n % 3];
      text(LEDGER.names[id] ?? s.name, nx, [284, 646, 1009][n % 3], 58);
      c.strokeStyle = '#000'; c.lineWidth = 2; c.strokeRect(nx, by, 436, 45);
      const inner = 419, fill = inner * Math.min(100, Math.max(0, v)) / 100;
      c.fillStyle = open ? CYAN : '#000'; c.fillRect(nx + 8.5, by + 7.6, fill, 30.3);
      const tx = nx + 8.5 + inner * LEDGER.open / 100;            // 60% 붉은 눈금 (넘으면 청록)
      c.fillStyle = open ? CYAN : '#ff0d00'; c.fillRect(tx - 1.5, by - 18, 3, 81);
      text(`${v}%`, x + 743, by + 24, 52);
      const route = LEDGER.routes[id];
      if (route) {                                             // 도주로 (60 넘으면 진하게)
        const lw = text('도주로', nx, by + 95, 34, { font: KR, weight: 700, color: open ? '#000' : '#6b5c49' });
        text(route, nx + lw + 14, by + 95, 33, { font: KR, weight: 500, color: open ? '#000' : '#6b5c49' });
      }
    });
    text('*붉은 눈금(60%)을 넘긴 이웃은 급습 때 길을 막아 주고 도주 루트를 알려 준다.', 90, 1305, 29, { font: KR, weight: 500, color: '#2a2119' });
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const tx of this.pages) tx.needsUpdate = true;
    this.tex.needsUpdate = true;
  }
}
