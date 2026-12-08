// 이웃 장부 (12/9 팀: "카운터에 노트를 두고 그걸 확인") — 수리점 카운터 위의 낡은 장부.
// 평소엔 카운터 위에 펼쳐진 채 비스듬히 놓여 있어 그냥 내려다봐도 읽힌다 (12/9 팀: "그냥 펼쳐지기도 해야").
// VR: 그립으로 집으면 손 위로 들어 올려 얼굴 쪽을 봄, 놓으면 카운터로 돌아감.
// 키보드(에뮬레이터 F · PC E): 장부 가까이(1.8 m)에서 그쪽을 보고 누르면 눈앞에 크게, 다시 누르면 제자리.
// 펼친 면 = 팀 Figma 「신뢰도 UI」 배치를 종이 장부로: 왼쪽 3명 · 오른쪽 2명 + 조직. 얼굴은 assets/ui/faces.webp.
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
  open: 60, low: 20,
};
const KR = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', HEAD = `"Black Han Sans", ${KR}`, SEAL = '"Noto Serif TC", "Songti TC", serif';
const INK = '#2a2119', RED = '#b0261c', BLUE = '#1f4f6b';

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
    this.faces = new Image();
    this.faces.onload = () => { this.key = ''; };
    this.faces.src = 'assets/ui/faces.webp';
    this.org = new Image();
    this.org.onload = () => { this.key = ''; };
    this.org.src = 'assets/ui/face_org.webp';   // 조직 얼굴 (12/9 팀 Figma)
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
  /** 펼친 두 쪽 그리기 (바뀐 게 있을 때만) */
  paint() {
    const vals = this.values(), key = vals.join(',') + this.faces.complete + this.org.complete;
    if (key === this.key) return;
    this.key = key;
    const c = this.canvas.getContext('2d'), W = this.canvas.width, H = this.canvas.height, half = W / 2;
    // 종이 + 누렇게 바랜 가장자리 + 가운데 접힘 그림자
    c.fillStyle = '#efe4cb'; c.fillRect(0, 0, W, H);
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(110,80,40,.35)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const fold = c.createLinearGradient(half - 70, 0, half + 70, 0);
    fold.addColorStop(0, 'rgba(60,40,20,0)'); fold.addColorStop(0.5, 'rgba(60,40,20,.35)'); fold.addColorStop(1, 'rgba(60,40,20,0)');
    c.fillStyle = fold; c.fillRect(half - 70, 0, 140, H);
    // 줄 공책 선
    c.strokeStyle = 'rgba(70,110,150,.22)'; c.lineWidth = 2;
    for (let y = 230; y < H - 60; y += 64) { c.beginPath(); c.moveTo(60, y); c.lineTo(half - 60, y); c.moveTo(half + 60, y); c.lineTo(W - 60, y); c.stroke(); }
    c.strokeStyle = 'rgba(176,38,28,.35)'; c.beginPath(); c.moveTo(150, 40); c.lineTo(150, H - 40); c.moveTo(half + 150, 40); c.lineTo(half + 150, H - 40); c.stroke();
    const text = (t, x, y, size, { font = KR, weight = 600, color = INK, align = 'left' } = {}) => { c.font = `${weight} ${size}px ${font}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(t, x, y); };
    text('이웃 장부', 180, 120, 78, { font: HEAD, weight: 400 });
    text('鄰居', half - 80, 122, 64, { font: SEAL, weight: 900, color: RED, align: 'right' });
    text('누가 우리 편인가', half + 180, 120, 44, { weight: 600, color: '#6b5c49' });
    // 사람 칸: 왼쪽 쪽 3명, 오른쪽 쪽 2명 + 조직
    const order = ['dealer', 'food', 'gamble', 'clinic', 'junk', 'org'];
    const rowH = 300, top = 260;
    order.forEach((id, n) => {
      const i = TRUST.slots.findIndex(s => s.id === id), s = TRUST.slots[i], v = vals[i];
      const x0 = n < 3 ? 0 : half, y = top + (n % 3) * rowH + rowH / 2;
      // 얼굴 (붙여 둔 사진처럼)
      const fx = x0 + 250, r = 92;
      c.save(); c.translate(fx, y); c.rotate(((n * 37) % 7 - 3) * 0.015);
      c.fillStyle = '#fbf7ee'; c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 10; c.fillRect(-r - 14, -r - 14, r * 2 + 28, r * 2 + 40); c.shadowColor = 'transparent';
      const fi = TRUST.faces.indexOf(id);
      const org = id === 'org' && this.org.complete && this.org.naturalWidth;
      if (org || fi >= 0 && this.faces.complete && this.faces.naturalWidth) {
        c.beginPath(); c.rect(-r, -r, r * 2, r * 2); c.clip();
        c.fillStyle = '#cfc6b6'; c.fillRect(-r, -r, r * 2, r * 2);
        if (org) c.drawImage(this.org, -r, -r, r * 2, r * 2);
        else c.drawImage(this.faces, fi * 96, 0, 96, 96, -r, -r, r * 2, r * 2);
      } else { c.fillStyle = RED; c.fillRect(-r, -r, r * 2, r * 2); c.font = `900 120px ${SEAL}`; c.fillStyle = '#f3e6cf'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('組', 0, 6); }
      c.restore();
      // 이름 · 신뢰도 막대(잉크) · 숫자
      const nx = x0 + 400, open = v >= LEDGER.open, low = v < LEDGER.low;
      text(s.name, nx, y - 62, 58, { font: HEAD, weight: 400 });
      const bw = 470, bx = nx, by = y + 10;
      c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(bx, by, bw, 34);
      c.fillStyle = open ? BLUE : low ? RED : INK; c.fillRect(bx + 4, by + 4, Math.max(0, (bw - 8) * v / 100), 26);
      c.fillStyle = 'rgba(176,38,28,.8)'; c.fillRect(bx + (bw - 8) * LEDGER.open / 100 + 4, by - 10, 4, 54);   // 60% 눈금
      text(`${v}%`, bx + bw + 30, by + 18, 60, { font: HEAD, weight: 400, color: open ? BLUE : low ? RED : INK });
      const note = id === 'org' ? (v <= 25 ? '조직이 의심한다' : '조직의 신뢰') : open ? '급습 때 도와준다' : low ? '나를 못 믿는다' : `${LEDGER.open - v}% 더 쌓으면 도와준다`;
      text(note, nx, y + 100, 38, { weight: 600, color: open && id !== 'org' ? BLUE : '#6b5c49' });
      if (open && id !== 'org') {                     // 도움 도장
        c.save(); c.translate(x0 + half - 130, y - 50); c.rotate(-0.25);
        c.strokeStyle = RED; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 58, 0, Math.PI * 2); c.stroke();
        c.font = `900 58px ${SEAL}`; c.fillStyle = RED; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('友', 0, 4);
        c.restore();
      }
    });
    text('붉은 눈금(60%)을 넘긴 이웃은 급습 때 길을 막아 주고 도주 루트를 알려 준다', 180, H - 70, 34, { weight: 500, color: '#6b5c49' });
    text('수리 의뢰를 들어주면 +20', half + 180, H - 70, 34, { weight: 500, color: '#6b5c49' });
    for (const tx of this.pages) tx.needsUpdate = true;
    this.tex.needsUpdate = true;
  }
}
