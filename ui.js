// 글자판(VR 안에서 보이는 글자)과 소리
import * as THREE from 'three';

/** 돈 표시 (12/6 팀: 단위 ₩, 시세는 HK$×100 — 1980년대 HK$1 ≈ ₩100) */
export const won = n => `₩ ${Math.round(n).toLocaleString('en-US')}`;

const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const TITLE = `"Black Han Sans", ${FONT}`;                       // 한글 제목 (포스터 글씨)
const EN = '"Black Ops One", Impact, "Arial Black", sans-serif'; // 영어·숫자 꾸밈 글씨
const SEAL = '"Noto Serif TC", "Songti TC", serif';             // 도장 한자 (秘密委託 등)

/** UI 규칙 (팀 Figma 「UI 디자인 수정용」, 12/7): 네모 검은 판 + 청록 꺾쇠, 비밀·위험은 도장 빨강, 강조는 청록 하나.
 *  제목 한글 Black Han Sans · 영어/숫자 Black Ops One · 읽는 글 Pretendard SemiBold */
export const FIG = { bg: 'rgba(12,11,10,.92)', line: 'rgba(233,226,211,.18)', text: '#f1ebdf', dim: '#a59f94', cyan: '#28f1f1', red: '#ff0d00', redBg: 'rgba(110,8,0,.92)',
  amber: '#28f1f1', green: '#28f1f1', track: 'rgba(233,226,211,.15)', paper: '#f3e6cf' };
// 예전 색 이름(호박색 판) → 지금 색
const RECOLOR = { '#9dff8a': FIG.cyan, '#28f1f1': FIG.cyan, '#ff7b5c': FIG.red, '#ffb0a0': FIG.red, '#ffd79a': FIG.text, '#ffe6bf': FIG.text, '#ffb84d': FIG.cyan,
  '#b8a98a': FIG.dim, '#8f8169': FIG.dim, '#7fb8ff': FIG.line, '#e9a94a': FIG.line, '#1b1208': '#ffffff', '#ff3b30': FIG.red };
const recolor = c => RECOLOR[c?.toLowerCase?.()] ?? c;
/** 총 암호 → 한자 (전화 카드에 크게) */
export const CODE_HAN = { 견혈: '見血', 산주: '山主', 홍곤: '紅棍', 독아: '毒牙' };
let panelFont = null;
/** 글꼴 (CDN). 다 읽으면 판을 다시 그린다 */
export function figFonts() {
  panelFont ??= Promise.all([
    ...['SemiBold', 'Bold'].map((w, i) => new FontFace('Pretendard', `url(https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/public/static/woff2/Pretendard-${w}.woff2)`, { weight: i ? '700' : '600' })),
    new FontFace('Black Han Sans', 'url(https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/blackhansans/BlackHanSans-Regular.ttf)'),
    new FontFace('Black Ops One', 'url(https://cdn.jsdelivr.net/fontsource/fonts/black-ops-one@latest/latin-400-normal.woff2)'),
  ].map(f => f.load().then(x => { document.fonts.add(x); return x; }).catch(() => null))
    .concat(document.fonts.load(`900 40px ${SEAL}`, '秘密委託九龍修理電器急襲脫出終局').catch(() => null)));   // 한자는 index.html 의 구글 글꼴(필요한 글자만)
  return panelFont;
}
/** 글꼴 이름: bold = 제목(Black Han Sans), en = 영어 꾸밈 */
export const kr = (px, bold = false) => bold ? `400 ${px}px ${TITLE}` : `600 ${px}px ${FONT}`;
const fontOf = (px, bold, face) => face === 'en' ? `400 ${px}px ${EN}` : face === 'seal' ? `900 ${px}px ${SEAL}` : kr(px, bold);
/** 네모 판 + 모서리 꺾쇠 (glow: 꺾쇠 색 — 청록/빨강. 없으면 흐린 꺾쇠). r 은 예전 둥근 판 호환용(무시) */
export function figBox(c, x, y, w, h, { fill = FIG.bg, line = FIG.line, glow = null, lw = 2, corner = true } = {}) {
  c.save();
  c.fillStyle = fill; c.fillRect(x, y, w, h);
  if (line) { c.strokeStyle = line; c.lineWidth = Math.max(1, lw / 2); c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  if (corner) {
    const L = Math.min(w, h) * 0.09, t = Math.max(2, lw * 1.5);
    c.strokeStyle = glow ?? 'rgba(233,226,211,.45)'; c.lineWidth = t;
    if (glow) { c.shadowColor = glow; c.shadowBlur = t * 3; }
    const o = t / 2;
    for (const [px, py, dx, dy] of [[x + o, y + o, 1, 1], [x + w - o, y + o, -1, 1], [x + o, y + h - o, 1, -1], [x + w - o, y + h - o, -1, -1]]) {
      c.beginPath(); c.moveTo(px, py + dy * L); c.lineTo(px, py); c.lineTo(px + dx * L, py); c.stroke();
    }
  }
  c.restore();
}
/** 한 줄 글자. '작은따옴표' 안은 청록으로 칠한다. 칸이 모자라면 글자를 줄인다. face: 'en'(영어 꾸밈) · 'seal'(한자) */
export function figText(c, text, x, y, size, { color = FIG.text, bold = false, align = 'center', max = 1e9, hi = FIG.cyan, face = null, spacing = 0 } = {}) {
  const parts = String(text).split(/('[^']+')/).filter(Boolean).map(p => p.length > 2 && p.startsWith("'") && p.endsWith("'") ? { hi: p.slice(1, -1) } : p);
  const str = p => p.hi ?? p;
  c.font = fontOf(size, bold, face);
  c.letterSpacing = `${spacing * size}px`;
  let w = parts.reduce((t, p) => t + c.measureText(str(p)).width, 0);
  if (w > max) { size *= max / w; c.font = fontOf(size, bold, face); c.letterSpacing = `${spacing * size}px`; w = max; }
  let px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  c.textAlign = 'left'; c.textBaseline = 'middle';
  for (const p of parts) { c.fillStyle = p.hi ? hi : color; c.fillText(str(p), px, y); px += c.measureText(str(p)).width; }
  c.letterSpacing = '0px';
  return size;
}
/** 긴 글을 폭 max 안에서 줄로 나눈다 (띄어쓰기 기준, '…' 강조는 안 쪼갬). 최대 n 줄, 넘치면 마지막 줄에 몰아 넣음(figText 가 줄여 맞춤) */
export function figWrap(c, text, size, max, n = 2, { bold = false, face = null } = {}) {
  c.font = fontOf(size, bold, face);
  const words = String(text).match(/'[^']*'\S*|\S+/g) ?? [];
  const w = s => c.measureText(s.replace(/'/g, '')).width;
  const lines = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? cur + ' ' + word : word;
    if (cur && w(next) > max && lines.length < n - 1) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  if (lines.length === 2) {                         // 두 줄이면 길이를 고르게 (한 단어만 남는 줄이 없게)
    let best = null;
    for (let i = 1; i < words.length; i++) {
      if (words[i] === '·') continue;                  // 줄이 '·' 로 시작하지 않게
      const dot = words[i - 1] === '·';                 // ' · ' 에서 끊으면 점은 지우고 우선 고름
      const a = words.slice(0, dot ? i - 1 : i).join(' '), b = words.slice(i).join(' '), m = Math.max(w(a), w(b));
      if (!a) continue;
      const score = m * (dot ? 0.8 : 1);
      if (m <= max && (!best || score < best.score)) best = { m, a, b, score };
    }
    if (best) return [best.a, best.b];
  }
  return lines;
}
/** 긴 글은 글자를 줄이지 않고 두 줄로 (12/9 팀: "길어지면 2줄이 아니라 글자가 작아짐"). 두 줄로도 넘칠 때만 figText 가 줄인다.
 *  y = 글 덩이의 가운데. 두 줄이면 글자를 shrink 배로 살짝만 줄이고 위아래로 나눔. 그린 줄 수를 돌려줌 */
export function figFit(c, text, x, y, size, opts = {}, { lines = 2, lh = 1.2, shrink = 0.9 } = {}) {
  const max = opts.max ?? 1e9;
  c.font = fontOf(size, opts.bold, opts.face);
  if (lines < 2 || opts.face || c.measureText(String(text).replace(/'/g, '')).width <= max) { figText(c, text, x, y, size, opts); return 1; }
  const s2 = size * shrink, rows = figWrap(c, text, s2, max, lines, opts);
  const y0 = y - (rows.length - 1) * s2 * lh / 2;
  rows.forEach((r, i) => figText(c, r, x, y0 + i * s2 * lh, s2, opts));
  return rows.length;
}
/** 막대 (남은 시간 등) */
export function figBar(c, x, y, w, h, k, color = FIG.cyan) {
  c.fillStyle = FIG.track; c.fillRect(x, y, w, h);
  c.fillStyle = color; c.fillRect(x, y, w * THREE.MathUtils.clamp(k, 0, 1), h);
}
/** 칸 막대 (전화가 울리는 동안 등) */
function figSegs(c, x, y, w, h, k, n = 11, color = FIG.cyan) {
  const gap = w * 0.012, sw = (w - gap * (n - 1)) / n, on = Math.round(THREE.MathUtils.clamp(k, 0, 1) * n);
  for (let i = 0; i < n; i++) { c.fillStyle = i < on ? color : FIG.track; c.fillRect(x + i * (sw + gap), y, sw, h); }
}
/** 머리띠: 왼쪽 위 빨간 도장 띠(한자) */
function sealTab(c, x, y, h, text) {
  c.font = fontOf(h * 0.6, false, 'seal');
  const w = c.measureText(text).width + h * 0.8;
  c.fillStyle = FIG.red; c.fillRect(x, y, w, h);
  figText(c, text, x + w / 2, y + h * 0.54, h * 0.6, { face: 'seal', color: FIG.paper });
  return w;
}
/** 키 상자 [GRIP] + 설명 */
function keyCap(c, x, y, h, key, label) {
  const k = String(key).replace(/[[\]]/g, '');
  c.font = fontOf(h * 0.48, false, 'en');
  const w = Math.max(h, c.measureText(k).width + h * 0.7);
  c.strokeStyle = 'rgba(233,226,211,.6)'; c.lineWidth = Math.max(1.5, h * 0.05); c.strokeRect(x, y, w, h);
  figText(c, k, x + w / 2, y + h * 0.54, h * 0.48, { face: 'en' });
  if (label) figText(c, label, x + w + h * 0.4, y + h / 2, h * 0.62, { align: 'left' });
  return w;
}

/** 여러 줄 글자를 그리는 판. set([{text,size,color}...], 테두리색, 바탕색) — 네모 판 + 꺾쇠(좋은 일 청록·나쁜 일 빨강).
 *  paint(key, (ctx, W, H) => …) 로 모양을 직접 그릴 수도 있다 (key 가 같으면 다시 안 그림) */
export function makePanel(width, height, px = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = Math.round(px * height / width);
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, fog: false, side: THREE.DoubleSide }));
  let last = '', again = null;
  const W = canvas.width, H = canvas.height, pad = Math.round(Math.min(W, H) * 0.06);
  mesh.userData.paint = (key, fn) => {
    key = JSON.stringify(key);
    if (key === last) return;
    last = key; again = () => { ctx.clearRect(0, 0, W, H); fn(ctx, W, H); texture.needsUpdate = true; };
    again();
  };
  mesh.userData.set = (lines, border, fill) => mesh.userData.paint(['set', lines, border, fill], (c) => {
    const b = recolor(border);
    const glow = b === FIG.cyan || b === FIG.red ? b : null;
    const m = glow ? pad / 3 : 2;                    // 꺾쇠 빛이 번질 자리
    figBox(c, m, m, W - m * 2, H - m * 2, { fill: fill ? recolor(fill) === FIG.line ? FIG.redBg : fill : FIG.bg, glow, lw: Math.max(2, W / 300) });
    if (glow) { c.fillStyle = glow; c.fillRect(m, m, Math.max(4, W * 0.012), H - m * 2); }   // 왼쪽 띠: 청록=좋은 일, 빨강=나쁜 일
    // 긴 줄은 두 줄로 나눈다 (글자를 줄이지 않게). 판 높이를 넘으면 그때만 전체를 조금씩 줄임
    const maxW = W - pad * 2.4;
    const rows = [];
    for (const l of lines) {
      const t = String(l.text ?? '');
      c.font = fontOf(l.size, l.bold, l.face);
      const parts = !l.face && c.measureText(t.replace(/'/g, '')).width > maxW ? figWrap(c, t, l.size * 0.92, maxW, 2, { bold: l.bold }).map(x => ({ ...l, text: x, size: l.size * 0.92, tight: true })) : [l];
      parts.forEach((r, i) => rows.push({ ...r, gap: i < parts.length - 1 ? 1.15 : 1.35 }));
    }
    let total = rows.reduce((t, l) => t + l.size * l.gap, 0);
    const k = Math.min(1, (H - pad) / total);
    total *= k;
    let y = (H - total) / 2;
    for (const l of rows) {
      const sz = l.size * k;
      figText(c, l.text, W / 2, y + sz * 0.67, sz, { color: recolor(l.color) || FIG.text, bold: l.bold, face: l.face, max: maxW });
      y += sz * l.gap;
    }
  });
  figFonts().then(() => again?.());
  return mesh;
}

/** 판들 (makePanel 의 paint 로 그림) — 팀 Figma 「UI 디자인 수정용」 03~07 */
export const CARD = {
  /** 03 전화: 秘密委託 도장 띠 · INCOMING CALL · 남은 초 / 발신자 조직 · 종류 / 암호 (한자·한글) / 칸 막대 / [키] 수화기 들기 */
  call(c, W, H, { kind, code, left, total, key }) {
    const p = W * 0.05;
    figBox(c, 2, 2, W - 4, H - 4, { glow: FIG.cyan, lw: W / 250 });
    const tw = sealTab(c, 2, 2, H * 0.15, '秘密委託');
    figText(c, 'INCOMING CALL', tw + W * 0.03, H * 0.085, H * 0.055, { face: 'en', align: 'left', color: FIG.dim, spacing: 0.22 });
    figText(c, `00:${String(Math.max(0, Math.ceil(left))).padStart(2, '0')}`, W - p, H * 0.09, H * 0.085, { face: 'en', align: 'right', color: FIG.cyan });
    figText(c, '발신자', p, H * 0.33, H * 0.068, { align: 'left', color: FIG.dim });
    figText(c, `조직 · ${kind}`, p + W * 0.13, H * 0.335, H * 0.11, { align: 'left', bold: true, max: W * 0.75 });
    figText(c, '암호', p, H * 0.54, H * 0.068, { align: 'left', color: FIG.dim });
    const han = CODE_HAN[code] ?? code, cs = figText(c, han, p + W * 0.13, H * 0.555, H * 0.19, { face: 'seal', align: 'left', color: FIG.cyan });
    c.font = fontOf(cs, false, 'seal'); const cw = c.measureText(han).width;
    figText(c, code, p + W * 0.13 + cw + W * 0.03, H * 0.56, H * 0.09, { align: 'left', bold: true, color: FIG.cyan });
    figSegs(c, p, H * 0.7, W - p * 2, H * 0.03, total ? left / total : 0);
    keyCap(c, p, H * 0.8, H * 0.11, key, '수화기 들기');
  },
  /** 총기 보관함 창: 제목·총 갯수, 줄마다 이름·종류·그림, 다음에 꺼낼 총은 청록 테두리 */
  vault(c, W, H, { title, items, sel, note }) {
    const p = W * 0.06;
    figBox(c, 2, 2, W - 4, H - 4, { glow: FIG.cyan, lw: W / 250 });
    figText(c, 'GUN LOCKER', p, H * 0.06, H * 0.03, { face: 'en', align: 'left', color: FIG.dim, spacing: 0.2 });
    figText(c, title, p, H * 0.105, H * 0.05, { align: 'left', bold: true });
    figText(c, `${items.reduce((t, i) => t + i.count, 0)}`, W - p, H * 0.095, H * 0.065, { face: 'en', align: 'right', color: FIG.cyan });
    c.fillStyle = FIG.line; c.fillRect(p, H * 0.15, W - p * 2, 2);
    if (!items.length) figText(c, '비어 있음', W / 2, H * 0.5, H * 0.05, { color: FIG.dim });
    const rowH = H * 0.7 / 4;
    items.slice(0, 4).forEach((it, i) => {
      const y = H * 0.18 + i * (rowH + H * 0.012), x = p, w = W - p * 2, on = it.code === sel;
      c.fillStyle = on ? 'rgba(40,241,241,.08)' : 'rgba(233,226,211,.05)'; c.fillRect(x, y, w, rowH);
      if (on) { c.strokeStyle = FIG.cyan; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, rowH - 2); c.fillStyle = FIG.cyan; c.fillRect(x, y, w * 0.012, rowH); }
      figText(c, it.code, x + w * 0.05, y + rowH * 0.36, rowH * 0.24, { align: 'left', bold: true, color: on ? FIG.cyan : FIG.text });
      figText(c, `${it.title}${it.count > 1 ? ` × ${it.count}` : ''}`, x + w * 0.05, y + rowH * 0.68, rowH * 0.16, { align: 'left', color: FIG.dim });
      if (it.img) { const ih = rowH * 0.82, iw = Math.min(w * 0.6, ih * it.img.width / it.img.height); c.drawImage(it.img, x + w * 0.96 - iw, y + (rowH - ih) / 2, iw, ih); }
    });
    if (note) figText(c, note, W / 2, H * 0.955, H * 0.03, { color: FIG.dim });
  },
  /** 총 조립: ASSEMBLY · 남은 시간 / 총 이름 / 다음 할 일 / [키] / 막대 */
  assembly(c, W, H, { title, next, left, total, key }) {
    const p = W * 0.05, low = left < 15;
    figBox(c, 2, 2, W - 4, H - 4, { glow: low ? FIG.red : FIG.cyan, lw: W / 250 });
    figText(c, 'ASSEMBLY', p, H * 0.15, H * 0.075, { face: 'en', align: 'left', color: FIG.dim, spacing: 0.2 });
    const s = Math.max(0, Math.ceil(left));
    figText(c, `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, W - p, H * 0.2, H * 0.15, { face: 'en', align: 'right', color: low ? FIG.red : FIG.text });
    figText(c, title, p, H * 0.36, H * 0.13, { align: 'left', bold: true, max: W * 0.6 });
    figFit(c, next, p, H * 0.62, H * 0.085, { align: 'left', max: W * 0.62 });
    c.font = fontOf(H * 0.1 * 0.48, false, 'en');
    const kw = Math.max(H * 0.1, c.measureText(String(key).replace(/[[\]]/g, '')).width + H * 0.07);
    keyCap(c, W - p - kw, H * 0.52, H * 0.1, key);
    figBar(c, p, H * 0.8, W - p * 2, H * 0.04, total ? left / total : 0, low ? FIG.red : FIG.cyan);
  },
  /** 총 조립 완료: 청록 왼쪽 띠, COMPLETED, ○○ 완성!, 안내 */
  done(c, W, H, { title, sub }) {
    figBox(c, 2, 2, W - 4, H - 4, { glow: FIG.cyan, lw: W / 250 });
    c.fillStyle = FIG.cyan; c.fillRect(2, 2, W * 0.015, H - 4);
    const x = W * 0.07;
    figText(c, 'COMPLETED', x, H * 0.2, H * 0.09, { face: 'en', align: 'left', color: FIG.cyan, spacing: 0.2 });
    figText(c, title, x, H * 0.48, H * 0.17, { align: 'left', bold: true, max: W * 0.85 });
    figFit(c, sub, x, H * 0.78, H * 0.08, { align: 'left', color: FIG.dim, max: W * 0.85 });
  },
  /** 04 미션 / 의뢰: MISSION 영어 · 시간(큰 숫자) / 제목 / 안내 / 막대(segs 칸이면 칸 막대) */
  task(c, W, H, { tag, time, title, sub, k, segs = 0, done = 0, color = FIG.cyan, urgent = false }) {
    const p = W * 0.05, [en, ko] = String(tag).split(' / ');
    figBox(c, 2, 2, W - 4, H - 4, { glow: urgent ? FIG.red : FIG.cyan, lw: W / 250 });
    const es = figText(c, en, p, H * 0.19, H * 0.085, { face: 'en', align: 'left', color: FIG.dim, spacing: 0.22 });
    if (ko) { c.font = fontOf(es, false, 'en'); c.letterSpacing = `${es * 0.22}px`; const ew = c.measureText(en).width; c.letterSpacing = '0px'; figText(c, ko, p + ew + W * 0.02, H * 0.19, H * 0.075, { align: 'left', color: FIG.dim }); }
    figText(c, time, W - p, H * 0.25, H * 0.21, { face: 'en', align: 'right', color: urgent ? FIG.red : FIG.text });
    figText(c, title, p, H * 0.47, H * 0.18, { align: 'left', bold: true, max: W * 0.62 });
    figFit(c, sub, p, H * 0.72, H * 0.09, { align: 'left', color: FIG.dim, max: segs ? W * 0.7 : W - p * 2 });
    if (segs) {
      figText(c, `${String(done).padStart(2, '0')} / ${String(segs).padStart(2, '0')}`, W - p, H * 0.7, H * 0.08, { face: 'en', align: 'right' });
      const gap = W * 0.015, sw = (W - p * 2 - gap * (segs - 1)) / segs;
      for (let i = 0; i < segs; i++) { c.fillStyle = i < done ? color : FIG.track; c.fillRect(p + i * (sw + gap), H * 0.84, sw, H * 0.035); }
    } else figBar(c, p, H * 0.84, W - p * 2, H * 0.03, k, urgent ? FIG.red : color);
  },
  /** 시작 안내판: 도장 · 제목 · 조작 · 할 일 01 02 03 · 주의 */
  guide(c, W, H, { title, keys, steps, warn }) {
    const p = W * 0.07;
    figBox(c, 2, 2, W - 4, H - 4, { glow: FIG.cyan, lw: W / 250 });
    figText(c, 'HOW TO PLAY', p, H * 0.065, H * 0.032, { face: 'en', align: 'left', color: FIG.cyan, spacing: 0.25 });
    figText(c, title, p, H * 0.12, H * 0.065, { align: 'left', bold: true });
    c.fillStyle = FIG.red; c.fillRect(p, H * 0.165, W * 0.12, H * 0.008);
    keys.forEach((k, i) => figText(c, k, p, H * (0.22 + i * 0.065), H * 0.045, { align: 'left', color: FIG.dim, max: W - p * 2 }));
    const y0 = H * (0.28 + keys.length * 0.065);
    figText(c, '화살표를 따라가세요', p, y0, H * 0.05, { align: 'left', color: FIG.cyan, bold: true });
    steps.forEach((t, i) => {
      const y = y0 + H * 0.06 + i * H * 0.09;
      c.fillStyle = 'rgba(233,226,211,.05)'; c.fillRect(p, y, W - p * 2, H * 0.075);
      figText(c, String(i + 1).padStart(2, '0'), p + W * 0.03, y + H * 0.04, H * 0.038, { face: 'en', align: 'left', color: FIG.cyan });
      figText(c, t, p + W * 0.12, y + H * 0.0375, H * 0.044, { align: 'left', max: W - p * 2 - W * 0.14 });
    });
    figText(c, `▲ ${warn}`, p, H * 0.93, H * 0.044, { align: 'left', color: FIG.red, max: W - p * 2 });
  },
  /** 05 대화: ▲ 위험 상황(빨강) · [키] / "대사" (제목 글씨) */
  talk(c, W, H, { label, text, key, sub }) {
    const danger = label === '위험 상황';
    figBox(c, 2, 2, W - 4, H - 4, { glow: danger ? FIG.red : FIG.cyan, lw: W / 250 });
    figText(c, danger ? `▲ ${label}` : label, W * 0.05, H * 0.27, H * 0.16, { align: 'left', color: danger ? FIG.red : FIG.cyan });
    if (key || sub) figText(c, `${sub ? sub + '  ' : ''}${key ?? ''}`, W * 0.95, H * 0.27, H * 0.15, { align: 'right', color: FIG.dim });
    figFit(c, text, W * 0.05, H * 0.66, H * 0.25, { align: 'left', bold: true, max: W * 0.9 }, { shrink: 0.78, lh: 1.15 });
  },
  /** 05 선택지: 화살촉 막대 (고른 것은 청록으로 칠함) */
  choice(c, W, H, { n, text, on }) {
    const tip = H * 0.5;
    c.beginPath(); c.moveTo(2, 2); c.lineTo(W - tip - 2, 2); c.lineTo(W - 2, H / 2); c.lineTo(W - tip - 2, H - 2); c.lineTo(2, H - 2); c.closePath();
    c.fillStyle = on ? FIG.cyan : FIG.bg; c.fill();
    if (!on) { c.strokeStyle = 'rgba(233,226,211,.3)'; c.lineWidth = 2; c.stroke(); }
    figText(c, String(n).padStart(2, '0'), W * 0.05, H * 0.53, H * 0.24, { face: 'en', align: 'left', color: on ? '#0b0a09' : FIG.cyan });
    figFit(c, text, W * 0.16, H * 0.52, H * 0.34, { align: 'left', bold: true, color: on ? '#0b0a09' : FIG.text, max: W * 0.7 }, { shrink: 0.7, lh: 1.1 });
  },
};

/** 전화 왔을 때 판 (팀 Figma 「UI 디자인 수정용 › 03 전화」). setCall({type, code, left}), 조작 글자 VR [GRIP] / 노트북 [E] */
export function makeCallPanel(width) {
  const mesh = makePanel(width, width / 2.1, 1024);
  let key = '[GRIP]', call = null, total = 10;
  const draw = () => call && mesh.userData.paint(['call', call.type, call.code, Math.ceil(call.left * 4), key], (c, W, H) =>
    CARD.call(c, W, H, { kind: call.type === 'sale' ? '거래품 수령' : '총기 조립', code: call.code, left: call.left, total, key }));
  mesh.userData.setKey = k => { key = k; draw(); };
  mesh.userData.setCall = (c, ringTime) => { call = c; total = ringTime ?? total; draw(); };
  return mesh;
}

/** 팀 Figma 「상태창」의 띠 창 (2386×504): 급습 창·탈출 창. 영문 꾸밈 제목 Black Ops One(OFL) + 한글 Pretendard SemiBold(CDN, 못 읽으면 비슷한 글꼴).
 *  show(초) 하면 그동안 보였다가 사라진다(Infinity = 계속). kr: 한글 글자 크기(Figma 62 → VR 에서 읽히게 1.25배) */
export const RAID = { w: 2386, h: 504, show: 4.5, title: '[급습]', big: 'DANGER', line: '경찰을 피해 도주 루트로 탈출하세요',
  red: '#ff0000', soft: '#fe7a61', stripe: 'rgba(152,0,0,.6)', gap: 'rgba(22,10,10,.9)', kr: 78 };
export const ESCAPE = { title: '[도주 성공]', big: 'success', line: '경찰을 따돌렸습니다',
  color: '#28f1f1', bg: 'rgba(2,40,41,.92)' };
/** 수리 완료 창 (팀 Figma 「상태창 › 수리 완료」 1404×347): 반투명 검정 판 + 청록 [수리 완료] / ○○에게 전달 */
export const REPAIRED = { w: 1404, h: 347, show: 4, title: '[수리 완료]', line: name => `${name}에게 전달`,
  color: '#28f1f1', bg: 'rgba(19,19,19,.6)' };
let bannerFonts = null;
function makeBanner(width, paint, fw = RAID.w, fh = RAID.h) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = Math.round(2048 * fh / fw);
  const c = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * fh / fw), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, fog: false, depthTest: false }));
  mesh.renderOrder = 996;
  mesh.visible = false;
  const k = canvas.width / fw;
  const words = (title, big, line, krColor, bigColor) => {   // [제목] / 큰 영문 / 안내 한 줄
    const W = canvas.width;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = krColor;
    c.font = `600 ${RAID.kr * k}px "Pretendard", ${FONT}`;
    c.fillText(title, W / 2, 92 * k);
    c.save();
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 12 * k;
    c.fillStyle = bigColor;
    c.font = `${144 * 1.25 * k}px "Black Ops One", Impact, "Arial Black", sans-serif`;
    c.fillText(big, W / 2, 245 * k, W - 900 * k);
    c.restore();
    c.fillStyle = krColor;
    c.font = `600 ${RAID.kr * k}px "Pretendard", ${FONT}`;
    c.fillText(line, W / 2, 412 * k, W - 760 * k);
  };
  const draw = () => { c.clearRect(0, 0, canvas.width, canvas.height); paint(c, canvas.width, canvas.height, k, words); texture.needsUpdate = true; };
  bannerFonts ??= Promise.all([
    new FontFace('Black Ops One', 'url(https://cdn.jsdelivr.net/fontsource/fonts/black-ops-one@latest/latin-400-normal.woff2)'),
    new FontFace('Pretendard', 'url(https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/public/static/woff2/Pretendard-SemiBold.woff2)', { weight: '600' }),
  ].map(f => f.load().then(x => { document.fonts.add(x); return x; }).catch(() => null)));
  draw();
  bannerFonts.then(draw);
  figFonts().then(draw);
  let left = 0, t = 0;
  mesh.userData.fit = 1;                            // PC 는 화면 폭에 맞춰 main.js 가 바꾼다
  mesh.userData.show = (sec = RAID.show) => { left = sec; t = 0; mesh.visible = true; };   // Infinity = 닫을 때까지
  mesh.userData.hide = () => { left = 0; mesh.visible = false; };
  mesh.userData.redraw = draw;
  mesh.userData.painter = { fn: paint, w: fw, h: fh };   // Figma 로 옮길 때 같은 그림을 SVG 로 다시 그리는 데 씀
  mesh.userData.tick = dt => {                       // 처음엔 살짝 크게 튀어나왔다가, 끝날 때 흐려진다
    if (left <= 0) return;
    left -= dt; t += dt;
    mesh.scale.setScalar(mesh.userData.fit * (1 + 0.12 * Math.max(0, 1 - t / 0.25)));
    mesh.material.opacity = Math.min(1, left / 0.6) * (mesh.userData.pulse ? 0.85 + 0.15 * Math.abs(Math.sin(t * 6)) : 1);
    if (left <= 0) mesh.visible = false;
  };
  return mesh;
}

/** 띠 창 공통 (12/8 새 UI 규칙): 검은 네모 판 + 모서리 꺾쇠(빛) + 왼쪽 빨간 도장(한자 두 글자) + 영어 머리말 · 한글 제목 · 안내 한 줄 */
function stampBlock(c, x, y, s, a, b) {
  c.fillStyle = FIG.red; c.fillRect(x, y, s, s);
  c.strokeStyle = FIG.paper; c.lineWidth = s * 0.025; c.strokeRect(x + s * 0.07, y + s * 0.07, s * 0.86, s * 0.86);
  figText(c, a, x + s / 2, y + s * 0.32, s * 0.36, { face: 'seal', color: FIG.paper });
  figText(c, b, x + s / 2, y + s * 0.7, s * 0.36, { face: 'seal', color: FIG.paper });
}
function hazard(c, x, y, w, h, color) {             // 사선 경고 띠
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = color;
  for (let px = x - h; px < x + w + h; px += h * 2.2) { c.beginPath(); c.moveTo(px, y + h); c.lineTo(px + h * 1.1, y + h); c.lineTo(px + h * 2.1, y); c.lineTo(px + h, y); c.closePath(); c.fill(); }
  c.restore();
}
function bannerCard(c, W, H, k, { glow, seal, en, ko, line, enColor }) {
  const m = 14 * k;
  figBox(c, m, m, W - m * 2, H - m * 2, { fill: 'rgba(10,9,8,.94)', glow, lw: 5 * k });
  const s = H * 0.62, sx = H * 0.19;
  stampBlock(c, sx, (H - s) / 2, s, seal[0], seal[1]);
  const x = sx + s + H * 0.13, max = W - x - H * 0.75;
  figText(c, en, x, H * 0.25, H * 0.11, { face: 'en', align: 'left', color: enColor ?? glow, spacing: 0.3, max });
  figText(c, ko, x, H * 0.5, H * 0.27, { bold: true, align: 'left', max });
  figText(c, line, x, H * 0.77, H * 0.12, { align: 'left', color: FIG.dim, max });
}

/** 급습 창: 빨간 꺾쇠·위아래 사선 띠 + 急襲 도장 + POLICE RAID / 경찰 급습 / 안내 + 경고 삼각형 */
export function makeRaidPanel(width) {
  const mesh = makeBanner(width, (c, W, H, k) => {
    bannerCard(c, W, H, k, { glow: FIG.red, seal: '急襲', en: 'DANGER · POLICE RAID', ko: '경찰 급습', line: RAID.line.replace('도주 루트', "'도주 루트'") });
    hazard(c, 14 * k, 14 * k, W - 28 * k, H * 0.06, 'rgba(255,13,0,.55)');
    hazard(c, 14 * k, H - 14 * k - H * 0.06, W - 28 * k, H * 0.06, 'rgba(255,13,0,.55)');
    const cx = W - H * 0.42, cy = H / 2, r = H * 0.26;   // 경고 삼각형 (각진)
    c.save(); c.shadowColor = FIG.red; c.shadowBlur = 24 * k;
    c.strokeStyle = FIG.red; c.lineWidth = 10 * k; c.lineJoin = 'miter';
    c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx + r * 1.1, cy + r * 0.85); c.lineTo(cx - r * 1.1, cy + r * 0.85); c.closePath(); c.stroke();
    c.restore();
    figText(c, '!', cx, cy + r * 0.22, r * 1.05, { face: 'en', color: FIG.red });
  });
  mesh.userData.pulse = true;
  return mesh;
}

/** 탈출 창: 청록 꺾쇠 + 脫出 도장 + ESCAPED / 도주 성공 / 경찰을 따돌렸습니다 + 달리는 사람 */
export function makeEscapePanel(width) {
  const runner = (c, k, cx, cy, s) => {              // 비상구 그림처럼 오른쪽으로 달리는 사람
    c.save();
    c.translate(cx, cy); c.scale(s / 100, s / 100);
    c.strokeStyle = c.fillStyle = FIG.cyan; c.lineCap = 'butt'; c.lineJoin = 'miter';
    c.shadowColor = FIG.cyan; c.shadowBlur = 6;
    c.beginPath(); c.arc(14, -40, 11, 0, Math.PI * 2); c.fill();
    c.lineWidth = 14;
    const seg = (...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
    seg(4, -22, -8, 12); seg(4, -20, 22, -10, 36, -18); seg(2, -20, -16, -10, -28, -22); seg(-8, 12, 10, 26, 6, 46); seg(-8, 12, -20, 30, -40, 34);
    c.restore();
  };
  return makeBanner(width, (c, W, H, k) => {
    bannerCard(c, W, H, k, { glow: FIG.cyan, seal: '脫出', en: 'SUCCESS · ESCAPED', ko: ESCAPE.title.replace(/[[\]]/g, ''), line: ESCAPE.line });
    runner(c, k, W - H * 0.42, H / 2 + 4 * k, H * 0.5);
  });
}

/** 수리 완료 창: 청록 꺾쇠 + 修理 도장 + REPAIRED / 수리 완료 / ○○에게 전달 */
export function makeRepairedPanel(width) {
  let who = '';
  const mesh = makeBanner(width, (c, W, H, k) => {
    bannerCard(c, W, H, k, { glow: FIG.cyan, seal: '修理', en: 'REPAIRED', ko: REPAIRED.title.replace(/[[\]]/g, ''), line: who ? REPAIRED.line(`'${who}'`) : '' });
  }, REPAIRED.w, REPAIRED.h);
  const show = mesh.userData.show;
  mesh.userData.show = (name, sec = REPAIRED.show) => { who = name; mesh.userData.redraw(); show(sec); };
  return mesh;
}

/** 게임 오버 창 (조직 신뢰를 잃었을 때만): 빨간 꺾쇠 + 終局 도장 + GAME OVER / 까닭 / 번 돈·판매 / [키] 다시 시작 */
export function makeGameOverPanel(width) {
  let d = { text: '', money: '', sold: 0, key: '[R]' };
  const mesh = makeBanner(width, (c, W, H, k) => {
    const m = 14 * k;
    figBox(c, m, m, W - m * 2, H - m * 2, { fill: 'rgba(10,9,8,.95)', glow: FIG.red, lw: 5 * k });
    hazard(c, m, m, W - m * 2, H * 0.05, 'rgba(255,13,0,.5)');
    const s = H * 0.56, sx = H * 0.19;
    stampBlock(c, sx, (H - s) / 2, s, '終', '局');
    const x = sx + s + H * 0.13, max = W - x - H * 0.2;
    figText(c, 'GAME OVER', x, H * 0.27, H * 0.24, { face: 'en', align: 'left', color: FIG.red, max: max * 0.6 });
    figText(c, d.text, x, H * 0.5, H * 0.1, { align: 'left', max });
    figText(c, '번 돈', x, H * 0.7, H * 0.075, { align: 'left', color: FIG.dim });
    figText(c, d.money, x, H * 0.82, H * 0.11, { face: 'en', align: 'left' });
    figText(c, '판매', x + max * 0.32, H * 0.7, H * 0.075, { align: 'left', color: FIG.dim });
    figText(c, `${d.sold}건`, x + max * 0.32, H * 0.82, H * 0.11, { bold: true, align: 'left' });
    keyCap(c, W - H * 0.2 - max * 0.36, H * 0.74, H * 0.16, d.key, '다시 시작');
  });
  const show = mesh.userData.show;
  mesh.userData.show = (data) => { const key = JSON.stringify(data); if (key !== JSON.stringify(d) || !mesh.visible) { d = data; mesh.userData.redraw(); } if (!mesh.visible) show(Infinity); };
  return mesh;
}

let audio = null;
// ---------- 녹음한 소리 (주은, assets/sounds) ----------
const clips = {};
const loops = {};
function ctx() { audio ??= new AudioContext(); if (audio.state === 'suspended') audio.resume(); return audio; }
function clip(name) {
  return clips[name] ??= fetch(`assets/sounds/${name.includes('.') ? name : name + '.mp3'}`).then(r => r.arrayBuffer()).then(b => ctx().decodeAudioData(b)).catch(() => null);
}
/** 미리 불러 둔다 (첫 소리가 늦지 않게) */
export function preloadSounds() { for (const n of ['ring', 'siren', 'steps', 'screw', 'assemble_snap', 'assemble_done.m4a']) clip(n); }
/** 녹음한 소리가 있으면 그것을, 없으면(공개판 등) 만든 소리 kind 를 낸다 */
export async function clipOr(name, kind, vol = 1) { if (await clip(name)) playClip(name, vol); else sound(kind); }
/** 한 번 재생. dur 를 주면 그만큼만 (끝은 살짝 줄여서) */
export async function playClip(name, vol = 1, dur = 0, rate = 1) {
  try {
    const buf = await clip(name);
    if (!buf) return;
    const a = ctx(), src = a.createBufferSource(), g = a.createGain();
    src.buffer = buf; src.playbackRate.value = rate;
    g.gain.value = vol;
    src.connect(g).connect(a.destination);
    src.start();
    if (dur > 0) { g.gain.setValueAtTime(vol, a.currentTime + Math.max(0, dur - 0.12)); g.gain.linearRampToValueAtTime(0, a.currentTime + dur); src.stop(a.currentTime + dur + 0.02); }
  } catch { /* 소리를 못 내도 게임은 된다 */ }
}
/** 켜져 있는 동안 반복. 매 프레임 불러도 된다 (on 이 바뀔 때만 시작·정지) */
export function loopClip(name, on, vol = 1, rate = 1) {
  const l = loops[name] ??= { on: false, src: null, gain: null, starting: false };
  if (l.gain && l.src) { l.src.playbackRate.value = rate; }
  if (on === l.on) return;
  l.on = on;
  try {
    if (!on) {
      if (l.src) { const a = ctx(); l.gain.gain.setTargetAtTime(0, a.currentTime, 0.08); const s = l.src; setTimeout(() => { try { s.stop(); } catch {} }, 400); l.src = null; }
      return;
    }
    clip(name).then(buf => {
      if (!buf || !l.on || l.src) return;
      const a = ctx(), src = a.createBufferSource(), g = a.createGain();
      src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
      g.gain.value = 0; g.gain.setTargetAtTime(vol, a.currentTime, 0.05);
      src.connect(g).connect(a.destination);
      src.start();
      l.src = src; l.gain = g;
    });
  } catch { /* 소리를 못 내도 게임은 된다 */ }
}
/** 짧은 소리. kind: snap 딸깍 / good 완성 / bad 실패 / pick 집기 */
export function sound(kind) {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    if (kind === 'shot') {                          // 총소리: 짧은 잡음 + 낮은 울림
      const len = 0.35, buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      const src = audio.createBufferSource(), g = audio.createGain(), f = audio.createBiquadFilter();
      src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 2200; g.gain.value = 0.9;
      src.connect(f).connect(g).connect(audio.destination); src.start();
      const o = audio.createOscillator(), og = audio.createGain();
      o.frequency.setValueAtTime(110, audio.currentTime); o.frequency.exponentialRampToValueAtTime(40, audio.currentTime + 0.3);
      og.gain.setValueAtTime(0.5, audio.currentTime); og.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.3);
      o.connect(og).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.32);
      return;
    }
    if (kind === 'whistle' || kind === 'cuff' || kind === 'thud') {
      const t0 = audio.currentTime;
      if (kind === 'whistle') {                     // 경찰 호루라기: 높은 소리가 떨린다
        const o = audio.createOscillator(), g = audio.createGain(), lfo = audio.createOscillator(), lg = audio.createGain();
        o.frequency.value = 2900; lfo.frequency.value = 28; lg.gain.value = 180;
        lfo.connect(lg).connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.13, t0 + 0.03);
        g.gain.setValueAtTime(0.13, t0 + 0.55); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.7);
        o.connect(g).connect(audio.destination); o.start(); lfo.start(); o.stop(t0 + 0.72); lfo.stop(t0 + 0.72);
        return;
      }
      const clicks = kind === 'cuff' ? 7 : 1;      // 수갑: 톱니가 드르륵 / 몸이 밀리는 쿵
      for (let i = 0; i < clicks; i++) {
        const len = kind === 'cuff' ? 0.025 : 0.25, buf = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate), d = buf.getChannelData(0);
        for (let j = 0; j < d.length; j++) d[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / d.length, kind === 'cuff' ? 2 : 4);
        const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
        src.buffer = buf; f.type = kind === 'cuff' ? 'bandpass' : 'lowpass'; f.frequency.value = kind === 'cuff' ? 4200 : 300; g.gain.value = kind === 'cuff' ? 0.5 : 1.2;
        src.connect(f).connect(g).connect(audio.destination); src.start(t0 + i * 0.035);
      }
      if (kind === 'cuff') {                        // 마지막에 쇠 울림
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 3100; g.gain.setValueAtTime(0.05, t0 + 0.25); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.8);
        o.connect(g).connect(audio.destination); o.start(t0 + 0.25); o.stop(t0 + 0.82);
      }
      return;
    }
    const notes = { snap: [[900, 0, 0.05], [420, 0.03, 0.06]], pick: [[300, 0, 0.04]], good: [[520, 0, 0.12], [660, 0.12, 0.12], [880, 0.24, 0.25]], ring: [[1250, 0, 0.09], [980, 0.1, 0.09], [1250, 0.2, 0.09], [980, 0.3, 0.09], [1250, 0.4, 0.09], [980, 0.5, 0.12]], bump: [[140, 0, 0.09], [90, 0.04, 0.12]], siren: [[620, 0, 0.35], [830, 0.35, 0.35], [620, 0.7, 0.35], [830, 1.05, 0.4]], bad: [[220, 0, 0.2], [160, 0.18, 0.3]] }[kind];
    for (const [f, at, len] of notes) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = kind === 'snap' ? 'square' : 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.12, audio.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + at + len);
      o.connect(g).connect(audio.destination);
      o.start(audio.currentTime + at);
      o.stop(audio.currentTime + at + len);
    }
  } catch { /* 소리를 못 내도 게임은 된다 */ }
}

/** 받침에 맞는 조사: josa('고물상 주인', '이', '가') → '고물상 주인이', josa('선풍기', '을', '를') → '선풍기를' */
export function josa(w, a, b) {
  const c = String(w).charCodeAt(String(w).length - 1) - 0xac00;
  return w + (c >= 0 && c < 11172 && c % 28 !== 0 ? a : b);
}
