// 7층 골목 벽보 (12/8, 팀: "전단지 직접 그려줘") — 1980년대 성채 벽에 붙은 종이를 캔버스로 그리고, 가까이서 보면 뜻을 읽어 준다
import * as THREE from 'three';
import { makePanel, figBox, figText, figWrap, figFonts, FIG } from './ui.js';

const SEAL = '"Noto Serif TC", "Songti TC", "PingFang TC", serif';

/** 벽보 종류: 종이 색·글자 색, 큰 한자, 작은 한자 줄, 한국어 뜻, 게임 귀띔(있으면 청록) */
export const POSTERS = [
  { id: 'rent', paper: '#b8241c', ink: '#f3e3c0', big: ['招', '租'], lines: ['七樓 單位', '月租 面議'], foot: 'TEL 3-218447',
    title: '세 놓음', body: '7층 방 하나, 월세는 만나서 정함.', hint: '' },
  { id: 'missing', paper: '#e9e2cf', ink: '#1d1a17', big: ['尋人', '啟事'], lines: ['陳家明 十六歲', '如有消息 重金酬謝'], face: true, foot: '1984',
    title: '사람을 찾습니다', body: '진가명, 16세. 지난달 도박장에 간 뒤로 소식이 없음. 알려 주면 크게 사례함.', hint: '' },
  { id: 'loan', paper: '#e6c23a', ink: '#7a0d08', big: ['即日', '放款'], lines: ['免抵押 免擔保', '利息 平'], foot: 'TEL 3-907713',
    title: '당일 대출', body: '담보도 보증인도 필요 없음. 이자 싸게.', hint: "급할 땐 이웃에게 '돈을 빌릴' 수도 있지만 이자가 붙는다." },
  { id: 'dentist', paper: '#dfe6e4', ink: '#163c6e', big: ['牙', '科'], lines: ['鑲牙 脫牙', '價錢 平'], tooth: true, foot: '7F',
    title: '치과', body: '이 해 넣기·이 뽑기, 값싸게. (성채에는 면허 없는 치과가 수십 곳)', hint: '' },
  { id: 'wanted', paper: '#ddd5bf', ink: '#141210', big: ['通', '緝'], lines: ['香港警察', '懸紅 五萬元'], face: true, stamp: '警', foot: 'R.H.K.P.',
    title: '현상수배 — 홍콩 경찰', body: '무기 밀매 용의자. 제보하면 현상금 5만 원.',
    hint: "의심도가 쌓이면 감시 → 순찰 → '급습'. 가방이나 총을 든 채 경찰 눈에 띄지 말 것." },
  { id: 'mahjong', paper: '#1f5a3a', ink: '#f0d78a', big: ['麻雀', '新張'], lines: ['歡迎光臨', '七樓 後座'], foot: '雀館',
    title: '마작관 새로 엶', body: '7층 안쪽, 어서 오세요.', hint: "도박장 주인과 친해지면 '지하 출구'로 빠져나갈 수 있다." },
  { id: 'repair', paper: '#e9e2cf', ink: '#0e4f5c', big: ['電器', '修理'], lines: ['收音機 風扇', '電視 電話'], foot: '7F 修理',
    title: '가전 수리 — 7층 수리점', body: '라디오·선풍기·TV·전화기 고칩니다. (당신 가게 광고)',
    hint: "이웃 물건을 고쳐 주면 신뢰가 쌓이고, '60' 이 넘으면 급습 때 그 이웃이 도망칠 길을 열어 준다." },
  { id: 'dog', paper: '#efe8d6', ink: '#3a2414', big: ['尋', '狗'], lines: ['黃色 唐狗', '名叫 旺財'], dog: true, foot: '酬謝',
    title: '개를 찾습니다', body: '누런 똥개, 이름은 왕차이. 찾아 주면 사례함.', hint: '' },
];

/** 붙일 자리: glTF 좌표 [x, 눈높이 y, z, 벽이 보는 방향(도), 벽보 번호, 기울기(도)] — 7층 골목 양쪽 벽 */
// (12/8 브라우저에서 벽에 광선을 쏴서 잰 자리: 유리·문·환풍구를 피한 맨벽, 벽보 귀퉁이까지 벽에 닿게)
export const SPOTS = [
  // 북쪽 복도 (수리점·고물상·음식점 쪽 벽, 남쪽을 봄)
  [-7.55, 23.15, -6.297, 0.2, 4, -2], [-6.75, 23.05, -6.353, 0.2, 1, 3],
  [1.55, 23.1, -4.662, -0.4, 6, -1], [2.1, 22.95, -4.58, -0.4, 0, 4], [3.45, 23.2, -4.718, -0.4, 2, -3],
  [6.201, 23.05, -5.102, 7.4, 7, 2],
  [12.75, 23.1, -5.795, 0, 3, 1], [13.3, 23.25, -5.795, 0, 0, -4], [15.4, 23.05, -5.795, 0, 1, 2], [17.2, 23.15, -5.795, 0, 2, -2],
  // 남쪽 복도 (진료소·주민 집·마약상·도박장 쪽 벽, 북쪽을 봄)
  [-17.401, 23.1, 5.763, -174.4, 7, 3], [-9.95, 23.05, 5.022, 177.9, 3, -2], [-3.249, 23.15, 6.57, 172.9, 4, 2],
  [4.85, 23.1, 5.407, -178.9, 1, -3], [5.45, 23.0, 5.303, -178.9, 2, 4], [11.852, 23.1, 6.867, 165.7, 5, 0],
];

/** 벽보 한 장을 캔버스에 그린다 (누렇게 바랜 종이·테이프·찢긴 귀퉁이) */
function drawPoster(p, seed) {
  const W = 512, H = 720, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  // 종이 (아래 한 귀퉁이는 찢김)
  g.beginPath();
  g.moveTo(10, 14); g.lineTo(W - 12, 8);
  const torn = rnd() < 0.6;
  if (torn) { g.lineTo(W - 8, H * 0.78); for (let x = W - 8; x > W * 0.55; x -= 14) g.lineTo(x, H * 0.78 + (W - x) * 0.4 + rnd() * 16); g.lineTo(W * 0.5, H - 10); }
  else g.lineTo(W - 6, H - 12);
  g.lineTo(8, H - 6); g.closePath();
  g.fillStyle = p.paper; g.fill();
  g.save(); g.clip();
  // 얼룩·바램
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W, y = rnd() * H, r = 20 + rnd() * 90;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rnd() < 0.5 ? '70,50,20' : '255,250,230'},${0.05 + rnd() * 0.09})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const edge = g.createLinearGradient(0, 0, 0, H);
  edge.addColorStop(0, 'rgba(60,40,10,.25)'); edge.addColorStop(0.15, 'rgba(0,0,0,0)'); edge.addColorStop(0.85, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(60,40,10,.35)');
  g.fillStyle = edge; g.fillRect(0, 0, W, H);
  // 테두리 줄
  g.strokeStyle = p.ink; g.globalAlpha = 0.85; g.lineWidth = 6; g.strokeRect(30, 34, W - 60, H - 70);
  g.lineWidth = 2; g.strokeRect(42, 46, W - 84, H - 94); g.globalAlpha = 1;
  // 큰 한자 (두 줄)
  g.fillStyle = p.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  const bigSize = p.big[0].length === 1 ? 190 : 140;
  g.font = `900 ${bigSize}px ${SEAL}`;
  let y = p.face || p.tooth || p.dog ? 120 : 150;
  for (const t of p.big) { g.fillText(t, W / 2, y); y += bigSize * (p.face || p.tooth || p.dog ? 0.78 : 1.02); }
  // 그림 (사람 얼굴·이·개)
  if (p.face) {
    const cx = W / 2, cy = y + 50;
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(cx - 70, cy - 78, 140, 160);
    g.fillStyle = p.ink; g.globalAlpha = 0.8;
    g.beginPath(); g.ellipse(cx, cy - 12, 38, 48, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx, cy + 80, 66, 42, 0, Math.PI, 0); g.fill();
    g.globalAlpha = 1; y += 150;
  } else if (p.tooth) {
    const cx = W / 2, cy = y + 40;
    g.fillStyle = '#ffffff'; g.strokeStyle = p.ink; g.lineWidth = 6;
    g.beginPath(); g.moveTo(cx - 50, cy - 40); g.quadraticCurveTo(cx, cy - 70, cx + 50, cy - 40); g.quadraticCurveTo(cx + 60, cy + 10, cx + 36, cy + 66);
    g.quadraticCurveTo(cx + 18, cy + 20, cx, cy + 20); g.quadraticCurveTo(cx - 18, cy + 20, cx - 36, cy + 66); g.quadraticCurveTo(cx - 60, cy + 10, cx - 50, cy - 40);
    g.fill(); g.stroke(); y += 130;
  } else if (p.dog) {
    const cx = W / 2, cy = y + 40;
    g.fillStyle = p.ink; g.globalAlpha = 0.85;
    g.beginPath(); g.ellipse(cx, cy + 10, 70, 32, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + 70, cy - 22, 26, 22, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(cx + 62, cy - 40); g.lineTo(cx + 70, cy - 66); g.lineTo(cx + 82, cy - 38); g.fill();
    for (const dx of [-44, -20, 26, 50]) g.fillRect(cx + dx, cy + 30, 10, 40);
    g.lineWidth = 8; g.strokeStyle = p.ink; g.beginPath(); g.moveTo(cx - 66, cy); g.lineTo(cx - 96, cy - 30); g.stroke();
    g.globalAlpha = 1; y += 120;
  }
  // 작은 한자 줄
  g.font = `900 46px ${SEAL}`; g.fillStyle = p.ink;
  for (const t of p.lines) { g.fillText(t, W / 2, y + 10); y += 62; }
  g.font = `400 30px "Black Ops One", Impact, sans-serif`; g.globalAlpha = 0.8;
  g.fillText(p.foot, W / 2, Math.min(H - 78, y + 26)); g.globalAlpha = 1;
  // 빨간 도장
  if (p.stamp) {
    g.save(); g.translate(W - 120, H - 170); g.rotate(-0.2);
    g.strokeStyle = 'rgba(200,20,10,.8)'; g.lineWidth = 7; g.strokeRect(-46, -46, 92, 92);
    g.fillStyle = 'rgba(200,20,10,.8)'; g.font = `900 70px ${SEAL}`; g.fillText(p.stamp, 0, 4); g.restore();
  }
  // 긁힘·찢긴 줄
  g.strokeStyle = 'rgba(255,250,235,.35)'; g.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const x = rnd() * W, y0 = rnd() * H; g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (rnd() - 0.5) * 80, y0 + rnd() * 50); g.stroke(); }
  g.restore();
  // 테이프 (위 두 귀퉁이)
  for (const [x, yy, a] of [[40, 22, -0.6], [W - 44, 18, 0.55]]) {
    if (rnd() < 0.15) continue;
    g.save(); g.translate(x, yy); g.rotate(a);
    g.fillStyle = 'rgba(232,220,180,.75)'; g.fillRect(-48, -14, 96, 28);
    g.restore();
  }
  return c;
}

/** 벽보: 골목 벽에 붙이고, 가까이서 쳐다보면 아래쪽에 뜻을 보여 준다 */
export class Posters {
  constructor(scene, camera, spots = SPOTS) {
    this.camera = camera;
    this.items = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    const geo = new THREE.PlaneGeometry(0.42, 0.59);
    const make = () => {
      for (const m of this.items) { m.material.map.dispose(); m.material.map = new THREE.CanvasTexture(drawPoster(m.userData.p, m.userData.seed)); m.material.map.colorSpace = THREE.SRGBColorSpace; m.material.needsUpdate = true; }
    };
    spots.forEach(([x, y, z, yaw, k, roll = 0], i) => {
      const p = POSTERS[k % POSTERS.length];
      const tex = new THREE.CanvasTexture(drawPoster(p, i + 1));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: 0x7d766b, transparent: true, alphaTest: 0.5 }));
      mesh.position.set(x, y, z);
      mesh.rotation.set(0, THREE.MathUtils.degToRad(yaw), THREE.MathUtils.degToRad(roll));
      mesh.userData = { p, seed: i + 1 };
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      this.group.add(mesh); this.items.push(mesh);
    });
    figFonts().then(() => document.fonts.load(`900 40px ${SEAL}`, POSTERS.map(p => p.big.join('') + p.lines.join('') + p.foot + (p.stamp ?? '')).join(''))).then(make).catch(() => {});
    // 읽기 판 (화면 아래)
    this.panel = makePanel(0.7, 0.3, 1000);           // VR 에서 읽히게 본문을 두 줄로 (12/8)
    this.panel.material.depthTest = false;
    this.panel.renderOrder = 994;
    this.panel.position.set(0, -0.4, -1.1);       // 벽보를 가리지 않게 아래쪽
    this.panel.visible = false;
    camera.add(this.panel);
    this.cur = null; this.look = 0; this.a = 0; this.fit = 1;
    this.read = new Set();
  }
  /** 눈 위치 eye 에서 1.6 m 안, 시선 30° 안에 있는 벽보 */
  facing(eye) {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion()));
    let best = null, bd = 1.6;
    for (const m of this.items) {
      const d = m.position.clone().sub(eye), len = d.length();
      if (len > bd) continue;
      const n = new THREE.Vector3(0, 0, 1).applyEuler(m.rotation);
      if (n.dot(d) > 0) continue;                       // 벽 뒤쪽
      if (fwd.dot(d.divideScalar(len)) < 0.86) continue;
      best = m; bd = len;
    }
    return best;
  }
  tick(dt, eye, busy) {
    const m = busy ? null : this.facing(eye);
    if (m !== this.cur) { this.look = 0; if (m) this.show(m); this.cur = m; }
    this.look += dt;
    const want = m && this.look > 0.4 ? 1 : 0;
    this.a += Math.sign(want - this.a) * Math.min(Math.abs(want - this.a), dt * 4);
    this.panel.visible = this.a > 0.01;
    this.panel.material.opacity = this.a;
    this.panel.scale.setScalar(this.fit);
    if (m && this.look > 0.4) this.read.add(m.userData.p.id);
  }
  show(m) {
    const p = m.userData.p;
    this.panel.userData.paint(['poster', p.id], (c, W, H) => {
      figBox(c, 2, 2, W - 4, H - 4, { lw: W / 250 });
      const big = p.big.join('');
      figText(c, big, W * 0.045, H * 0.5, H * 0.22, { face: 'seal', align: 'left', color: FIG.red });
      const x = W * 0.045 + (big.length > 2 ? H * 0.95 : H * 0.55), max = W - x - W * 0.04;
      figText(c, 'NOTICE · 벽보', x, H * 0.12, H * 0.06, { face: 'en', align: 'left', color: FIG.dim, spacing: 0.2 });
      figText(c, p.title, x, H * 0.27, H * 0.12, { bold: true, align: 'left', max });
      let y = H * 0.45;
      for (const l of figWrap(c, p.body, H * 0.078, max)) { figText(c, l, x, y, H * 0.078, { align: 'left', color: FIG.dim, max }); y += H * 0.105; }
      if (p.hint) for (const l of figWrap(c, p.hint, H * 0.072, max)) { y += H * 0.01; figText(c, l, x, y, H * 0.072, { align: 'left', max }); y += H * 0.09; }
    });
  }
  hide() { this.cur = null; this.a = 0; this.panel.visible = false; }
}
