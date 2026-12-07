// 건물 곳곳에 붙은 전단지 (12/8 팀: 모델에 있던 뜻 없는 한자 전단지 32장을 새 디자인으로).
// 1984 년 성채 안 생활 광고: 캔버스로 그리고, 모델 전단지(Poster_0~4)를 대신한다. 한자를 새로 쓰면 index.html 의 Noto 글꼴 text= 에 추가.
import * as THREE from 'three';

export const SERIF = '"Noto Serif TC", "Songti TC", serif';
export const SANS = '"Noto Sans TC", "PingFang TC", "Heiti TC", sans-serif';

/** 전단지 8종. 그리는 함수는 아래 DRAW */
export const FLYERS = [
  { id: 'club', ko: '나이트클럽 「금봉황」 — 매일 밤 9시 노래와 춤' },
  { id: 'bonesetter', ko: '이씨 접골원 — 뼈 맞춤·안마, 조상 대대로 내려온 비방' },
  { id: 'buyold', ko: '헌 가전 삽니다 — TV·냉장고·라디오, 비싸게 (떼어 가는 전화번호)' },
  { id: 'hiring', ko: '어묵 공장 여공 구함 — 숙식 제공' },
  { id: 'moving', ko: '빠른 이삿짐 — 이사·배달, 성채 안 어디든' },
  { id: 'tutor', ko: '중·영·수 과외 — 초등·중등 (손글씨, 떼어 가는 번호)' },
  { id: 'police', ko: '경찰 알림 — 불법 총기를 신고하세요, 999 (게임과 이어짐)' },
  { id: 'movie', ko: '구룡극장 오늘 밤 상영 「용성호담」 (지어낸 무협 영화)' },
];

// ---------- 그리기 도구 ----------
function rnd(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
function font(c, px, face = SANS, w = 900) { c.font = `${w} ${px}px ${face}`; }
function text(c, s, x, y, px, { face = SANS, color = '#111', align = 'center', w = 900, max } = {}) {
  font(c, px, face, w); c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  if (max) { const m = c.measureText(s).width; if (m > max) { font(c, px * max / m, face, w); } }
  c.fillText(s, x, y);
}
function vtext(c, s, x, y, px, opts = {}) { [...s].forEach((ch, i) => text(c, ch, x, y + i * px * 1.05, px, opts)); }
/** 종이: 바탕색 + 얼룩 + 누런 가장자리 */
function paper(c, W, H, color, r, { stains = 6, grime = 0.18 } = {}) {
  c.fillStyle = color; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.05})`; c.fillRect(r() * W, r() * H, 2 + r() * 3, 2 + r() * 3); }
  for (let i = 0; i < stains; i++) {
    const x = r() * W, y = r() * H, s = 30 + r() * 90, g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, `rgba(120,85,30,${0.10 + r() * 0.12})`); g.addColorStop(1, 'rgba(120,85,30,0)');
    c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2);
  }
  const e = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  e.addColorStop(0, 'rgba(60,40,10,0)'); e.addColorStop(1, `rgba(60,40,10,${grime})`);
  c.fillStyle = e; c.fillRect(0, 0, W, H);
}
/** 찢긴 가장자리·접힌 자국 (알파로 깎음) */
function wear(c, W, H, r, { tear = true, fold = true } = {}) {
  if (fold) {
    c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, H * (0.45 + r() * 0.1)); c.lineTo(W, H * (0.45 + r() * 0.1)); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.beginPath(); c.moveTo(W * (0.48 + r() * 0.04), 0); c.lineTo(W * (0.48 + r() * 0.04), H); c.stroke();
  }
  c.save(); c.globalCompositeOperation = 'destination-out';
  if (tear) {                                         // 한쪽 귀퉁이가 뜯김
    const cx = r() < 0.5 ? W : 0, cy = r() < 0.5 ? H : 0, s = 50 + r() * 60;
    c.beginPath(); c.moveTo(cx, cy);
    for (let i = 0; i <= 8; i++) { const a = i / 8; c.lineTo(cx + (cx ? -1 : 1) * s * a + (r() - 0.5) * 10, cy + (cy ? -1 : 1) * s * (1 - a) + (r() - 0.5) * 10); }
    c.closePath(); c.fill();
  }
  for (let x = 0; x < W; x += 6) { c.fillRect(x, 0, 6, r() * 3); c.fillRect(x, H - r() * 3, 6, 3); }   // 거친 가장자리
  for (let y = 0; y < H; y += 6) { c.fillRect(0, y, r() * 3, 6); c.fillRect(W - r() * 3, y, 3, 6); }
  c.restore();
}
function tape(c, x, y, w, h, rot) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.fillStyle = 'rgba(235,225,190,.55)'; c.fillRect(-w / 2, -h / 2, w, h);
  c.strokeStyle = 'rgba(0,0,0,.08)'; c.strokeRect(-w / 2, -h / 2, w, h);
  c.restore();
}
/** 아래쪽 떼어 가는 전화번호 띠 (몇 개는 이미 떼어 감) */
function tabs(c, W, H, h, label, r, color = '#123', face = SANS) {
  const n = 7, w = W / n, y = H - h;
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.setLineDash([5, 5]); c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
  for (let i = 1; i < n; i++) { c.beginPath(); c.moveTo(i * w, y); c.lineTo(i * w, H); c.stroke(); }
  c.setLineDash([]);
  for (let i = 0; i < n; i++) {
    c.save(); c.translate(i * w + w / 2, y + h / 2); c.rotate(-Math.PI / 2);
    text(c, label, 0, 0, w * 0.42, { color, face, w: 700, max: h * 0.9 });
    c.restore();
  }
  c.save(); c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) if (r() < 0.4) c.fillRect(i * w + 1, y + 2, w - 2, h);
  c.restore();
}
function star(c, x, y, r1, r2, n, color) {
  c.fillStyle = color; c.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, rr = i % 2 ? r2 : r1; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fill();
}

// ---------- 8종 ----------
const DRAW = {
  club(c, W, H, r) {                                   // 검정·분홍 실크스크린, 별
    paper(c, W, H, '#141014', r, { stains: 3, grime: 0.3 });
    for (let i = 0; i < 14; i++) star(c, r() * W, r() * H * 0.55, 3 + r() * 6, 1.5, 4, `rgba(255,${150 + r() * 80},${200 + r() * 55},.8)`);
    const g = c.createLinearGradient(0, H * 0.12, 0, H * 0.42); g.addColorStop(0, '#ff5fa8'); g.addColorStop(1, '#ffd36b');
    c.save(); c.shadowColor = '#ff2f8a'; c.shadowBlur = 24;
    text(c, '金鳳凰', W / 2, H * 0.2, W * 0.27, { color: '#ffd36b', face: SERIF });
    text(c, '夜總會', W / 2, H * 0.37, W * 0.24, { color: '#ff5fa8', face: SERIF });
    c.restore();
    c.fillStyle = '#ff5fa8'; c.fillRect(W * 0.1, H * 0.48, W * 0.8, 6);
    text(c, '歌 舞 表 演', W / 2, H * 0.57, W * 0.11, { color: '#fff' });
    text(c, '每晚九時 · 樂隊伴奏', W / 2, H * 0.68, W * 0.07, { color: '#ffd36b', w: 700 });
    text(c, 'GOLDEN PHOENIX NIGHT CLUB', W / 2, H * 0.78, W * 0.045, { color: '#ff9cc8', face: 'Impact, "Arial Black", sans-serif', w: 400 });
    text(c, '城寨東頭村道', W / 2, H * 0.88, W * 0.06, { color: '#bbb', w: 700 });
  },
  bonesetter(c, W, H, r) {                             // 누런 종이, 붉은 명조 세로쓰기
    paper(c, W, H, '#e6cf86', r);
    c.strokeStyle = '#a3140e'; c.lineWidth = 8; c.strokeRect(W * 0.05, H * 0.04, W * 0.9, H * 0.92);
    c.lineWidth = 2; c.strokeRect(W * 0.075, H * 0.058, W * 0.85, H * 0.884);
    vtext(c, '李氏跌打', W * 0.7, H * 0.14, W * 0.19, { color: '#a3140e', face: SERIF });
    vtext(c, '正骨推拿', W * 0.42, H * 0.18, W * 0.11, { color: '#222', face: SERIF });
    vtext(c, '祖傳秘方', W * 0.24, H * 0.18, W * 0.11, { color: '#222', face: SERIF });
    c.fillStyle = '#a3140e'; c.beginPath(); c.arc(W * 0.32, H * 0.8, W * 0.1, 0, Math.PI * 2); c.fill();
    text(c, '診', W * 0.32, H * 0.8, W * 0.11, { color: '#e6cf86', face: SERIF });
    text(c, '三樓 · 長期應診', W * 0.6, H * 0.89, W * 0.055, { color: '#333', w: 700 });
  },
  buyold(c, W, H, r) {                                 // 흰 종이, 파랑 고딕, 떼어 가는 번호
    paper(c, W, H, '#ece9df', r, { stains: 4 });
    c.fillStyle = '#1a3f9c'; c.fillRect(0, H * 0.04, W, H * 0.17);
    text(c, '高價收買', W / 2, H * 0.125, W * 0.17, { color: '#fff' });
    text(c, '舊電器', W / 2, H * 0.31, W * 0.2, { color: '#1a3f9c' });
    ['電視機', '雪櫃', '收音機', '風扇'].forEach((s, i) => {
      const x = W * (0.27 + (i % 2) * 0.46), y = H * (0.45 + Math.floor(i / 2) * 0.1);
      c.fillStyle = '#d0261d'; c.fillRect(x - W * 0.2, y - H * 0.035, W * 0.4, H * 0.07);
      text(c, s, x, y, W * 0.075, { color: '#fff' });
    });
    text(c, '壞機亦收 · 即時現金', W / 2, H * 0.65, W * 0.07, { color: '#222' });
    tabs(c, W, H, H * 0.25, '3-551920', r, '#1a3f9c');
  },
  hiring(c, W, H, r) {                                 // 연두 종이, 굵은 검정
    paper(c, W, H, '#b9d18a', r);
    text(c, '請', W * 0.28, H * 0.17, W * 0.3, { color: '#111' });
    text(c, '人', W * 0.72, H * 0.17, W * 0.3, { color: '#c0180f' });
    c.fillStyle = '#111'; c.fillRect(W * 0.08, H * 0.3, W * 0.84, 5);
    text(c, '魚蛋廠', W / 2, H * 0.41, W * 0.17, { color: '#111' });
    text(c, '女工 · 包裝', W / 2, H * 0.53, W * 0.1, { color: '#111', w: 700 });
    c.fillStyle = '#c0180f'; c.fillRect(W * 0.14, H * 0.6, W * 0.72, H * 0.1);
    text(c, '包 食 宿', W / 2, H * 0.65, W * 0.1, { color: '#fff' });
    text(c, '日薪 · 有經驗優先', W / 2, H * 0.78, W * 0.068, { color: '#222', w: 700 });
    text(c, '光明街後巷', W / 2, H * 0.88, W * 0.065, { color: '#333', w: 700 });
  },
  moving(c, W, H, r) {                                 // 주황, 트럭 그림
    paper(c, W, H, '#f19a2e', r);
    text(c, '快捷', W / 2, H * 0.13, W * 0.2, { color: '#111' });
    text(c, '搬運', W / 2, H * 0.3, W * 0.25, { color: '#fff', face: SERIF });
    c.fillStyle = '#111';                              // 트럭
    const tx = W * 0.18, ty = H * 0.44;
    c.fillRect(tx, ty, W * 0.42, H * 0.12); c.fillRect(tx + W * 0.43, ty + H * 0.04, W * 0.2, H * 0.08);
    c.fillStyle = '#f19a2e'; c.fillRect(tx + W * 0.47, ty + H * 0.05, W * 0.08, H * 0.03);
    c.fillStyle = '#111';
    for (const x of [0.08, 0.32, 0.55]) { c.beginPath(); c.arc(tx + W * x, ty + H * 0.13, W * 0.045, 0, Math.PI * 2); c.fill(); }
    text(c, '搬屋 · 送貨 · 起樓梯', W / 2, H * 0.68, W * 0.075, { color: '#111' });
    text(c, '城寨內外 隨叫隨到', W / 2, H * 0.78, W * 0.068, { color: '#111', w: 700 });
    text(c, 'TEL 3-280416', W / 2, H * 0.89, W * 0.08, { color: '#fff', face: 'Impact, "Arial Black", sans-serif', w: 400 });
  },
  tutor(c, W, H, r) {                                  // 줄 공책 종이, 손글씨 느낌(살짝 기울임)
    paper(c, W, H, '#f3f0e6', r, { stains: 3 });
    c.strokeStyle = 'rgba(70,110,190,.35)'; c.lineWidth = 2;
    for (let y = H * 0.1; y < H * 0.72; y += H * 0.055) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.strokeStyle = 'rgba(200,40,40,.4)'; c.beginPath(); c.moveTo(W * 0.1, 0); c.lineTo(W * 0.1, H * 0.75); c.stroke();
    c.save(); c.translate(W / 2, H * 0.36); c.rotate(-0.04);
    text(c, '補習', 0, -H * 0.2, W * 0.22, { color: '#1f3b8a', face: SERIF });
    text(c, '中 · 英 · 數', 0, -H * 0.03, W * 0.12, { color: '#1f3b8a', w: 700 });
    text(c, '小學 · 中學', 0, H * 0.1, W * 0.09, { color: '#222', w: 700 });
    text(c, '大學生任教 · 收費平', 0, H * 0.22, W * 0.065, { color: '#c0180f', w: 700 });
    c.restore();
    tabs(c, W, H, H * 0.24, '補習 3-662071', r, '#1f3b8a');
  },
  police(c, W, H, r) {                                 // 관공서 공고: 흰 바탕, 남색 띠, 휘장
    paper(c, W, H, '#f2f2ee', r, { stains: 3, grime: 0.12 });
    c.fillStyle = '#162a5c'; c.fillRect(0, 0, W, H * 0.2);
    c.fillStyle = '#f2f2ee'; c.beginPath(); c.arc(W * 0.16, H * 0.1, W * 0.08, 0, Math.PI * 2); c.fill();
    star(c, W * 0.16, H * 0.1, W * 0.06, W * 0.025, 5, '#162a5c');
    text(c, '警方呼籲', W * 0.58, H * 0.1, W * 0.15, { color: '#fff', face: SERIF });
    text(c, '舉報', W / 2, H * 0.31, W * 0.16, { color: '#c0180f' });
    text(c, '非法槍械', W / 2, H * 0.45, W * 0.17, { color: '#111' });
    c.strokeStyle = '#111'; c.lineWidth = 4;           // 권총 실루엣 + 금지 표시
    c.fillStyle = '#111'; c.fillRect(W * 0.36, H * 0.56, W * 0.3, H * 0.04); c.fillRect(W * 0.36, H * 0.56, W * 0.07, H * 0.1);
    c.strokeStyle = '#c0180f'; c.lineWidth = 9; c.beginPath(); c.arc(W * 0.5, H * 0.6, W * 0.17, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(W * 0.38, H * 0.52); c.lineTo(W * 0.62, H * 0.68); c.stroke();
    text(c, '一經查實 · 重金獎賞', W / 2, H * 0.78, W * 0.07, { color: '#111', w: 700 });
    c.fillStyle = '#c0180f'; c.fillRect(W * 0.2, H * 0.84, W * 0.6, H * 0.09);
    text(c, '熱線 999', W / 2, H * 0.885, W * 0.09, { color: '#fff' });
  },
  movie(c, W, H, r) {                                  // 지어낸 무협 영화 포스터: 붉은 하늘·검은 실루엣
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2a0705'); g.addColorStop(0.55, '#b3200f'); g.addColorStop(1, '#f0a020');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    paper(c, W, H, 'rgba(0,0,0,0)', r, { stains: 2, grime: 0.25 });
    c.fillStyle = '#f4e1b0'; c.beginPath(); c.arc(W * 0.66, H * 0.42, W * 0.16, 0, Math.PI * 2); c.fill();   // 해
    c.fillStyle = '#0d0605';                           // 성채 지붕선 + 칼 든 사람
    c.beginPath(); c.moveTo(0, H * 0.72);
    for (let x = 0; x <= W; x += W / 12) c.lineTo(x, H * (0.6 + r() * 0.1));
    c.lineTo(W, H); c.lineTo(0, H); c.fill();
    c.save(); c.translate(W * 0.36, H * 0.6);
    c.beginPath(); c.arc(0, -H * 0.17, W * 0.04, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(-W * 0.05, -H * 0.13); c.lineTo(W * 0.05, -H * 0.13); c.lineTo(W * 0.08, H * 0.04); c.lineTo(-W * 0.08, H * 0.04); c.fill();
    c.fillRect(W * 0.04, -H * 0.12, W * 0.24, 5); c.restore();
    vtext(c, '龍城虎膽', W * 0.14, H * 0.08, W * 0.15, { color: '#f4e1b0', face: SERIF });
    text(c, '九龍戲院', W * 0.66, H * 0.1, W * 0.1, { color: '#f4e1b0', face: SERIF });
    text(c, '今晚上映', W * 0.66, H * 0.2, W * 0.075, { color: '#fff' });
    text(c, '武打巨製 · 國語對白', W / 2, H * 0.84, W * 0.07, { color: '#f4e1b0', w: 700 });
    text(c, '早場 · 午夜場', W / 2, H * 0.92, W * 0.06, { color: '#f4e1b0', w: 700 });
  },
};

/** 전단지 하나를 캔버스에 (W×H, 약 0.71 비율). seed 로 얼룩·뜯김이 달라짐 */
export function drawFlyer(c, W, H, id, seed = 1) {
  const r = rnd(seed);
  c.clearRect(0, 0, W, H);
  DRAW[id](c, W, H, r);
  wear(c, W, H, r, { tear: r() < 0.6 });
  if (r() < 0.7) tape(c, W * (0.2 + r() * 0.6), 10, W * 0.22, 26, (r() - 0.5) * 0.4);
}
let fontsReady = null;
export function flyerTexture(id, seed, W = 512, H = 720) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const draw = () => drawFlyer(cv.getContext('2d'), W, H, id, seed);
  draw();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  fontsReady ??= Promise.all([document.fonts.load(`900 40px ${SANS}`, '電器'), document.fonts.load(`700 40px ${SANS}`, '電器'), document.fonts.load(`900 40px ${SERIF}`, '電器')]).catch(() => {});
  fontsReady.then(() => { draw(); t.needsUpdate = true; });   // 글꼴이 늦게 오면 다시 그림
  return t;
}

// ---------- 건물에 붙이기 ----------
/** 자리 이름(placeName) → 어울리는 전단지 */
const BY_PLACE = [
  [/수리점/, ['buyold', 'police']], [/고물상/, ['buyold', 'moving']], [/음식점/, ['hiring', 'club']], [/도박장/, ['club', 'movie']],
  [/진료소/, ['bonesetter', 'police']], [/마약상/, ['club', 'bonesetter', 'movie']], [/주민/, ['tutor', 'moving']],
  [/6F/, ['hiring', 'club', 'police', 'movie']], [/./, ['police', 'tutor', 'hiring', 'movie', 'moving', 'buyold', 'club', 'bonesetter']],
];
export const FLYER = { w: 0.45, h: 0.63, eye: 1.45, eyeRand: 0.3, roll: 4, gap: 0.95, off: 0.012, floors: { z7: 21.6, z6: 18 } };

/** 모델 전단지(Poster_0~4) 32장: 내가 다니는 7층·6층은 떼고 같은 벽 눈높이에 새로, 먼 건물(zf)은 그림만 바꾼다 */
export class Flyers {
  constructor({ scene, zones, placeName, light = 1, avoid = [], solid = null, probes = [], extra = 10 }) {
    this.list = []; this.skipped = [];
    const used = {}, V = THREE.Vector3;
    const ray = new THREE.Raycaster();
    const wallHit = (from, dir, far) => {             // 옛 전단지 자신은 빼고 벽만
      if (!solid) return null;
      ray.set(from, dir); ray.near = 0; ray.far = far;
      const near = near3(from);
      return ray.intersectObjects(near, false).find(h => !/Poster_\d/.test(h.object.name + ' ' + (h.object.userData.baseName ?? '')) && h.object.material?.visible !== false) ?? null;
    };
    const spheres = [];                               // 근처 물체만 광선 검사 (건물 전체는 느림)
    solid?.traverse(o => { if (!o.isMesh || !o.geometry) return; o.geometry.computeBoundingSphere?.(); const sp = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); spheres.push([o, sp]); });
    const near3 = p => spheres.filter(([, sp]) => sp.center.distanceTo(p) < sp.radius + 1.2).map(([o]) => o);
    const pick = (p) => { const ids = BY_PLACE.find(([re]) => re.test(placeName(p)))[1]; const k = ids.join(); used[k] = (used[k] ?? 0) + 1; return ids[used[k] % ids.length]; };
    let seed = 11;
    for (const z of ['z7', 'z6', 'zf']) for (const o of zones[z]) {
      const m = /Poster_(\d)/.exec(o.name + ' ' + (o.userData.baseName ?? ''));
      if (!m || !o.geometry) continue;
      if (z === 'zf') {                                // 먼 건물: 자리는 그대로, 그림만
        o.material.map = flyerTexture(FLYERS[+m[1] % FLYERS.length].id, seed++, 256, 360);
        o.material.needsUpdate = true;
        continue;
      }
      o.material.visible = false;                      // 떼어 냄 (층 보이기 끄기·켜기가 mesh.visible 을 쓰므로 재질로 숨김)
      for (const pc of pieces(o)) {
        const floor = FLYER.floors[z];
        const c = pc.c.clone().setY(floor + FLYER.eye + ((seed * 37) % 100) / 100 * FLYER.eyeRand);
        if (Math.abs(pc.n.y) > 0.5) continue;
        if (this.list.some(f => f.position.distanceTo(c) < FLYER.gap)) continue;
        if (avoid.some(a => Math.hypot(a[0] - c.x, a[2] - c.z) < 0.6 && Math.abs(a[1] - c.y) < 1)) continue;
        const n = pc.n.clone().setY(0).normalize();
        // 앞쪽 = 그쪽에서 벽 쪽으로 쐈을 때 벽면이 바로 이 자리에 있는 쪽 (벽은 방 쪽 면만 광선에 맞는다)
        const faceAt = d => { const h = wallHit(c.clone().addScaledVector(d, 0.7), d.clone().negate(), 1.3); return h ? h.point.clone().sub(c).dot(d) : null; };
        const a1 = faceAt(n), a2 = faceAt(n.clone().negate());
        const okA = v => v !== null && v > -0.12 && v < 0.25;
        if (!okA(a1) && okA(a2)) n.negate();
        // 눈높이부터 조금씩 올려 보며: 뒤에 벽이 있고 앞 0.6 m 가 비어 있는 높이 (선반·가구 뒤에 숨지 않게)
        let ok = !solid;
        for (const up of [0, 0.3, 0.6]) {
          const t = c.clone(); t.y = Math.min(t.y + up, floor + 2.3);
          const wall = wallHit(t.clone().addScaledVector(n, 0.7), n.clone().negate(), 1.3);
          const ahead = wall ? wall.point.clone().sub(t).dot(n) : 0;     // 벽면이 원래 자리보다 얼마나 앞에 있나
          if (!wall || ahead > 0.25) { this.skipped.push([t.toArray().map(v => +v.toFixed(2)), up, wall ? 'front ' + ahead.toFixed(2) + ' ' + wall.object.name : 'nowall']); continue; }
          const p = wall.point.clone().addScaledVector(n, 0.02);
          const blk = [-0.18, 0, 0.18].map(dx => wallHit(p.clone().add(new V(-n.z * dx, -0.2, n.x * dx)), n, 0.45)).find(h => h && h.distance > 0.06);
          if (blk) { this.skipped.push([t.toArray().map(v => +v.toFixed(2)), up, 'block@' + blk.distance.toFixed(2) + ' ' + blk.object.name]); continue; }
          c.copy(wall.point); ok = true; break;
        }
        if (!ok) continue;
        this.list.push(this.make(scene, zones, z, c, n, null, pick(c), seed++, light, pc.light));
      }
    }
    // 더 붙일 자리: 복도를 따라 벽 쪽으로 쏴서, 전단지 크기만큼 평평한 빈 벽(창문·문·환풍구가 아닌 Wall 재질)을 찾는다
    const cands = []; const st = this.probeStats = { hit: 0, name: 0, facing: 0, flat: 0, clear: 0, names: {} };
    for (const [o, d] of probes) {
      const h = wallHit(o, d, 4);
      if (h) { st.hit++; st.names[h.object.name] = (st.names[h.object.name] ?? 0) + 1; }
      if (!h || !/Wall|Plaster|Brick|Concrete/i.test(h.object.name)) continue; st.name++;
      const nn = h.face.normal.clone().transformDirection(h.object.matrixWorld).setY(0).normalize();
      if (nn.dot(d) > -0.8) continue;                  // 정면 벽만
      st.facing++;
      const flat = [[-0.25, -0.33], [0.25, -0.33], [-0.25, 0.33], [0.25, 0.33]].every(([u, v]) => {
        const q = h.point.clone().addScaledVector(nn, 0.3).add(new V(-nn.z * u, v, nn.x * u));
        const k = wallHit(q, nn.clone().negate(), 0.4);
        return k && Math.abs(k.distance - 0.3) < 0.04 && k.object === h.object;
      });
      if (!flat) continue;
      st.flat++;
      const p = h.point.clone().addScaledVector(nn, 0.02);
      if ([-0.18, 0, 0.18].some(dx => { const b = wallHit(p.clone().add(new V(-nn.z * dx, -0.2, nn.x * dx)), nn, 0.45); return b && b.distance > 0.06; })) continue;
      st.clear++; cands.push([h.point.clone(), nn]);
    }
    // 이미 붙은 전단지·벽보에서 가장 먼 후보부터 (한 방에 몰리지 않게)
    const taken = () => [...this.list.map(f => f.position), ...avoid.map(a => new V(a[0], a[1], a[2]))];
    const ok = cands.filter(([c]) => !avoid.some(a => Math.hypot(a[0] - c.x, a[2] - c.z) < 0.75 && Math.abs(a[1] - c.y) < 1));
    for (let added = 0; added < extra; added++) {
      const t = taken();
      let best = null, bd = 1.3;
      for (const cand of ok) { const d = Math.min(...t.map(p => p.distanceTo(cand[0]))); if (d > bd) { bd = d; best = cand; } }
      if (!best) break;
      this.list.push(this.make(scene, zones, 'z7', best[0], best[1], null, pick(best[0]), seed++, light, null));
    }
  }
  make(scene, zones, z, c, n, _, id, seed, light, lit) {
    const col = (lit ?? nearLight(zones[z], c)).clone().multiplyScalar(light);
    const mat = new THREE.MeshBasicMaterial({ map: flyerTexture(id, seed), color: col, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(FLYER.w, FLYER.h), mat);
    f.position.copy(c).addScaledVector(n, FLYER.off);
    f.lookAt(f.position.clone().add(n));
    f.rotateZ(THREE.MathUtils.degToRad((((seed * 53) % 100) / 50 - 1) * FLYER.roll));
    f.matrixAutoUpdate = false; f.updateMatrix();
    f.name = `${z}_flyer`; f.userData.flyer = id;
    scene.add(f); zones[z].push(f);
    return f;
  }
}
/** 합쳐진 전단지 mesh 를 한 장씩: 가운데·앞쪽 방향(면 감김 기준)·구운 빛(꼭짓점 색 평균) */
function pieces(o) {
  o.updateWorldMatrix(true, false);
  const pos = o.geometry.attributes.position, col = o.geometry.attributes.color, idx = o.geometry.index;
  const n = pos.count, par = [...Array(n).keys()];
  const f = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const tri = idx ? k => [idx.getX(k), idx.getX(k + 1), idx.getX(k + 2)] : k => [k, k + 1, k + 2];
  const count = idx ? idx.count : n;
  for (let k = 0; k < count; k += 3) { const [a, b, c] = tri(k); par[f(b)] = f(a); par[f(c)] = f(a); }
  const out = {};
  const P = i => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
  for (let k = 0; k < count; k += 3) {
    const [a, b, c] = tri(k), g = out[f(a)] ??= { sum: new THREE.Vector3(), cnt: 0, nrm: new THREE.Vector3(), light: new THREE.Color(0, 0, 0), lc: 0 };
    const A = P(a), B = P(b), C = P(c);
    g.nrm.add(new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A)));
    for (const v of [A, B, C]) { g.sum.add(v); g.cnt++; }
    if (col) for (const i of [a, b, c]) { g.light.r += col.getX(i); g.light.g += col.getY(i); g.light.b += col.getZ(i); g.lc++; }
  }
  return Object.values(out).map(g => ({ c: g.sum.divideScalar(g.cnt), n: g.nrm.normalize(), light: g.lc ? new THREE.Color(g.light.r / g.lc, g.light.g / g.lc, g.light.b / g.lc) : new THREE.Color(0.6, 0.6, 0.6) }));
}
/** 그 자리 가까운 벽의 구운 빛 (꼭짓점 색) — 새로 붙이는 전단지 밝기 */
function nearLight(meshes, p) {
  let best = null, bd = 1e9;
  const v = new THREE.Vector3();
  for (const o of meshes) {
    const col = o.geometry?.attributes?.color, pos = o.geometry?.attributes?.position;
    if (!col || !/Wall/.test(o.name)) continue;
    for (let i = 0; i < pos.count; i += 3) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const d = v.distanceToSquared(p); if (d < bd) { bd = d; best = new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)); } }
  }
  return best ?? new THREE.Color(0.6, 0.6, 0.6);
}
