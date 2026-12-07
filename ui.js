// 글자판(VR 안에서 보이는 글자)과 소리
import * as THREE from 'three';

/** 돈 표시 (12/6 팀: 단위 ₩, 시세는 HK$×100 — 1980년대 HK$1 ≈ ₩100) */
export const won = n => `₩ ${Math.round(n).toLocaleString('en-US')}`;

const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

/** 팀 Figma 「상태창」 색 (12/7): 검은 판 + 흰 글자, 강조는 청록, 위험은 빨강, 비밀 의뢰 표시는 주황 */
export const FIG = { bg: 'rgba(30,30,30,.93)', line: '#4a4a4a', text: '#f2f2f2', dim: '#a3a3a3', cyan: '#28f1f1', red: '#ff3b30', redBg: 'rgba(140,24,20,.9)',
  amber: '#f0a020', green: '#5fe39a', track: '#4d4d4d' };
// 예전 색 이름(호박색 판) → Figma 색
const RECOLOR = { '#9dff8a': FIG.cyan, '#28f1f1': FIG.cyan, '#ff7b5c': FIG.red, '#ffb0a0': FIG.red, '#ffd79a': FIG.text, '#ffe6bf': FIG.text, '#ffb84d': FIG.amber,
  '#b8a98a': FIG.dim, '#8f8169': FIG.dim, '#7fb8ff': FIG.line, '#e9a94a': FIG.line, '#1b1208': '#ffffff' };
const recolor = c => RECOLOR[c?.toLowerCase?.()] ?? c;
let panelFont = null;
/** Pretendard SemiBold·Bold (CDN). 다 읽으면 판을 다시 그린다 */
export function figFonts() {
  panelFont ??= Promise.all(['SemiBold', 'Bold'].map((w, i) => new FontFace('Pretendard', `url(https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/public/static/woff2/Pretendard-${w}.woff2)`, { weight: i ? '700' : '600' })
    .load().then(f => { document.fonts.add(f); return f; }).catch(() => null)));
  return panelFont;
}
export const kr = (px, bold = false) => `${bold ? 700 : 600} ${px}px ${FONT}`;
/** 둥근 판 (glow: 테두리 빛 색) */
export function figBox(c, x, y, w, h, { fill = FIG.bg, line = FIG.line, glow = null, r = 10, lw = 2 } = {}) {
  c.save();
  c.beginPath(); c.roundRect(x, y, w, h, r);
  c.fillStyle = fill; c.fill();
  if (glow) { c.shadowColor = glow; c.shadowBlur = 22; c.strokeStyle = glow; c.lineWidth = lw * 2; c.stroke(); c.shadowBlur = 8; c.stroke(); }
  else if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(); }
  c.restore();
}
/** 한 줄 글자. '작은따옴표' 안은 청록으로 칠한다. 칸이 모자라면 글자를 줄인다 */
export function figText(c, text, x, y, size, { color = FIG.text, bold = false, align = 'center', max = 1e9, hi = FIG.cyan } = {}) {
  const parts = String(text).split(/('[^']+')/).filter(Boolean);
  c.font = kr(size, bold);
  let w = parts.reduce((t, p) => t + c.measureText(p).width, 0);
  if (w > max) { size *= max / w; c.font = kr(size, bold); w = max; }
  let px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  c.textAlign = 'left'; c.textBaseline = 'middle';
  for (const p of parts) { c.fillStyle = p.startsWith("'") && p.length > 2 ? hi : color; c.fillText(p, px, y); px += c.measureText(p).width; }
  return size;
}
/** 막대 (남은 시간 등) */
export function figBar(c, x, y, w, h, k, color = FIG.cyan) {
  c.fillStyle = FIG.track; c.fillRect(x, y, w, h);
  c.fillStyle = color; c.fillRect(x, y, w * THREE.MathUtils.clamp(k, 0, 1), h);
}

/** 여러 줄 글자를 그리는 판. set([{text,size,color}...], 테두리색, 바탕색) — 팀 Figma 상태창 모양으로 그린다.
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
    const m = glow ? pad / 2 : 2;                    // 빛 테두리만 번질 자리를 남긴다 · 모서리는 모든 카드가 같게
    figBox(c, m, m, W - m * 2, H - m * 2, { fill: fill ? recolor(fill) === FIG.line ? FIG.redBg : fill : FIG.bg, glow, line: glow ? null : FIG.line, r: W * 0.012, lw: Math.max(2, W / 300) });
    const total = lines.reduce((t, l) => t + l.size * 1.35, 0);
    let y = (H - total) / 2;
    for (const l of lines) {
      figText(c, l.text, W / 2, y + l.size * 0.67, l.size, { color: recolor(l.color) || (glow && !l.color ? b : FIG.text), bold: l.bold, max: W - pad * 2.4 });
      y += l.size * 1.35;
    }
  });
  figFonts().then(() => again?.());
  return mesh;
}

/** 팀 Figma 카드들 (makePanel 의 paint 로 그림) */
export const CARD = {
  /** 상태창 2~4: 전화 — 비밀 의뢰 / 종류, 의뢰인 남은 초, 총 이름, 전화 받기 [키], 남은 시간 막대 */
  call(c, W, H, { kind, code, left, total, key }) {
    const p = W * 0.045;
    figBox(c, 2, 2, W - 4, H - 4, { r: W * 0.012 });
    figText(c, `비밀 의뢰 / ${kind}`, p, H * 0.13, H * 0.075, { color: FIG.amber, align: 'left' });
    const right = figText(c, `${Math.max(0, Math.ceil(left))}초`, W - p, H * 0.13, H * 0.075, { align: 'right', bold: true });
    c.font = kr(right); const tw = c.measureText(`${Math.max(0, Math.ceil(left))}초`).width;
    figText(c, '의뢰인', W - p - tw - H * 0.03, H * 0.13, H * 0.065, { align: 'right', color: '#d6d6d6' });
    c.font = kr(H * 0.065); const lw = c.measureText('의뢰인').width;
    phoneIcon(c, W - p - tw - lw - H * 0.1, H * 0.13, H * 0.075, '#d6d6d6');
    c.fillStyle = '#5a5a5a'; c.fillRect(p, H * 0.24, W - p * 2, 2);
    c.font = kr(H * 0.17, true); const cw = c.measureText(code).width;
    gunIcon(c, W / 2 - cw / 2 - H * 0.2, H * 0.45, H * 0.2, '#8d8d8d');
    figText(c, code, W / 2 + H * 0.06, H * 0.45, H * 0.17, { color: FIG.green, bold: true });
    figBox(c, p * 1.6, H * 0.63, W - p * 3.2, H * 0.17, { fill: 'rgba(0,0,0,0)', line: '#cfcfcf', r: 2, lw: 2 });
    figText(c, `전화 받기 ${key}`, W / 2, H * 0.715, H * 0.075);
    figBar(c, p * 1.6, H * 0.88, W - p * 3.2, H * 0.03, total ? left / total : 0, '#ffffff');
  },
  /** 총기 보관함 창: 제목·총 갯수, 줄마다 이름·종류·그림, 다음에 꺼낼 총은 테두리 */
  vault(c, W, H, { title, items, sel, note }) {
    const p = W * 0.05;
    figBox(c, 2, 2, W - 4, H - 4, { r: W * 0.012 });
    figText(c, title, p, H * 0.075, H * 0.05, { align: 'left' });
    figText(c, `총기 갯수 ${items.reduce((t, i) => t + i.count, 0)}개`, W - p, H * 0.075, H * 0.045, { align: 'right' });
    c.fillStyle = '#5a5a5a'; c.fillRect(p, H * 0.13, W - p * 2, 2);
    if (!items.length) figText(c, '비어 있음', W / 2, H * 0.5, H * 0.05, { color: FIG.dim });
    const rowH = H * 0.72 / 4;
    items.slice(0, 4).forEach((it, i) => {
      const y = H * 0.17 + i * (rowH + H * 0.012), x = p * 1.6, w = W - p * 3.2;
      figBox(c, x, y, w, rowH, { fill: '#262626', line: it.code === sel ? '#bdbdbd' : null, r: 2 });
      figText(c, it.code, x + w * 0.04, y + rowH * 0.36, rowH * 0.22, { align: 'left' });
      figText(c, `${it.title}${it.count > 1 ? ` × ${it.count}` : ''}`, x + w * 0.04, y + rowH * 0.66, rowH * 0.17, { align: 'left', color: '#cfcfcf' });
      if (it.img) { const ih = rowH * 0.82, iw = Math.min(w * 0.6, ih * it.img.width / it.img.height); c.drawImage(it.img, x + w * 0.96 - iw, y + (rowH - ih) / 2, iw, ih); }
    });
    if (note) figText(c, note, W / 2, H * 0.965, H * 0.032, { color: FIG.dim });
  },
  /** 총 조립: 총 이름 · 종류, 다음 할 일, 남은 시간 [키], 청록 막대 */
  assembly(c, W, H, { title, next, left, total, key }) {
    const p = W * 0.05, low = left < 15;
    figBox(c, 2, 2, W - 4, H - 4, { r: W * 0.012, glow: low ? FIG.red : null });
    figText(c, title, p, H * 0.24, H * 0.13, { align: 'left', bold: true });
    figText(c, next, p, H * 0.6, H * 0.085, { align: 'left', max: W * 0.66 });
    figText(c, `남은 시간 ${Math.max(0, Math.ceil(left))}초`, W - p, H * 0.47, H * 0.065, { align: 'right', color: low ? FIG.red : FIG.dim });
    figText(c, key, W - p, H * 0.62, H * 0.08, { align: 'right' });
    figBar(c, p, H * 0.8, W - p * 2, H * 0.06, total ? left / total : 0, low ? FIG.red : FIG.cyan);
  },
  /** 총 조립 완료: 청록 왼쪽 띠, ✓ COMPLETED, ○○ 완성!, 안내 */
  done(c, W, H, { title, sub }) {
    figBox(c, 2, 2, W - 4, H - 4, { r: W * 0.012 });
    c.fillStyle = FIG.cyan; c.fillRect(2, 2, W * 0.022, H - 4);
    const x = W * 0.1;
    c.strokeStyle = '#e8e8e8'; c.lineWidth = H * 0.018;
    c.beginPath(); c.arc(x + H * 0.06, H * 0.2, H * 0.06, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(x + H * 0.03, H * 0.2); c.lineTo(x + H * 0.055, H * 0.23); c.lineTo(x + H * 0.095, H * 0.17); c.stroke();
    figText(c, 'COMPLETED', x + H * 0.16, H * 0.2, H * 0.075, { align: 'left' });
    figText(c, title, x, H * 0.48, H * 0.15, { align: 'left', bold: true, max: W * 0.85 });
    figText(c, sub, x, H * 0.76, H * 0.08, { align: 'left', color: '#cfcfcf', max: W * 0.85 });
  },
  /** 미션 진행 / 의뢰 요청: TAG / 설명, 남은 시간, 큰 제목, 작은 안내, 막대(segs 칸이면 칸 막대) */
  task(c, W, H, { tag, time, title, sub, k, segs = 0, done = 0, color = FIG.amber, urgent = false }) {
    const p = W * 0.05;
    figBox(c, 2, 2, W - 4, H - 4, { r: W * 0.012, glow: urgent ? FIG.red : null });
    figText(c, tag, p, H * 0.12, H * 0.085, { align: 'left', color: '#d6d6d6', max: W * 0.6 });
    figText(c, time, W - p, H * 0.12, H * 0.09, { align: 'right', color: urgent ? FIG.red : '#d6d6d6' });
    c.fillStyle = '#6a6a6a'; c.fillRect(p, H * 0.21, W - p * 2, 2);
    figText(c, title, p, H * 0.44, H * 0.17, { align: 'left', bold: true, max: W - p * 2 });
    figText(c, sub, p, H * 0.69, H * 0.095, { align: 'left', color: '#d6d6d6', max: segs ? W * 0.7 : W - p * 2 });
    if (segs) {
      figText(c, `${String(done).padStart(2, '0')} / ${String(segs).padStart(2, '0')}`, W - p, H * 0.69, H * 0.09, { align: 'right' });
      const gap = W * 0.015, sw = (W - p * 2 - gap * (segs - 1)) / segs;
      for (let i = 0; i < segs; i++) { c.fillStyle = i < done ? color : FIG.track; c.fillRect(p + i * (sw + gap), H * 0.85, sw, H * 0.04); }
    } else figBar(c, p, H * 0.85, W - p * 2, H * 0.04, k, urgent ? FIG.red : color);
  },
  /** 시작 안내판: 제목 · 조작 · 할 일 01 02 03 · 주의 (상태창 카드와 같은 모양, 왼쪽 정렬) */
  guide(c, W, H, { title, keys, steps, warn }) {
    const p = W * 0.06;
    figBox(c, 2, 2, W - 4, H - 4, { r: W * 0.012 });
    figText(c, title, p, H * 0.09, H * 0.065, { align: 'left', bold: true });
    c.fillStyle = '#5a5a5a'; c.fillRect(p, H * 0.155, W - p * 2, 2);
    keys.forEach((k, i) => figText(c, k, p, H * (0.22 + i * 0.065), H * 0.05, { align: 'left', color: '#cfcfcf', max: W - p * 2 }));
    const y0 = H * (0.28 + keys.length * 0.065);
    figText(c, '화살표를 따라가세요', p, y0, H * 0.05, { align: 'left', color: FIG.cyan, bold: true });
    steps.forEach((t, i) => {
      const y = y0 + H * 0.075 + i * H * 0.09;
      figBox(c, p, y, W - p * 2, H * 0.075, { fill: '#262626', line: FIG.line, r: 3 });
      figText(c, `${String(i + 1).padStart(2, '0')}  ${t}`, p + W * 0.03, y + H * 0.0375, H * 0.046, { align: 'left' });
    });
    c.fillStyle = FIG.red; c.fillRect(p, H * 0.9, W * 0.012, H * 0.06);
    figText(c, warn, p + W * 0.03, H * 0.93, H * 0.047, { align: 'left', color: FIG.red });
  },
  /** 대화 및 선택지: 빨간 왼쪽 띠, 작은 빨간 제목, [키], 대사 */
  talk(c, W, H, { label, text, key, sub }) {
    figBox(c, 2, 2, W - 4, H - 4, { r: 3 });
    c.fillStyle = FIG.red; c.fillRect(2, 2, W * 0.02, H - 4);
    figText(c, label, W * 0.06, H * 0.25, H * 0.17, { align: 'left', color: FIG.red });
    if (key || sub) figText(c, `${sub ? sub + '  ' : ''}${key ?? ''}`, W * 0.96, H * 0.25, H * 0.17, { align: 'right', color: FIG.red });
    figText(c, text, W * 0.06, H * 0.63, H * 0.25, { align: 'left', max: W * 0.9 });
  },
  /** 부딪히면 뜨는 창: 01 사과하기 (고른 것은 빨간 판) */
  choice(c, W, H, { n, text, on }) {
    figBox(c, 2, 2, W - 4, H - 4, { r: 3, fill: on ? FIG.redBg : FIG.bg, line: on ? null : FIG.line });
    if (on) { c.fillStyle = FIG.red; c.fillRect(2, 2, W * 0.025, H - 4); }
    figText(c, `${String(n).padStart(2, '0')}  ${text}`, W * 0.08, H / 2, H * 0.36, { align: 'left', max: W * 0.86 });
  },
};
function phoneIcon(c, x, y, s, color) {
  c.save(); c.translate(x, y); c.scale(s / 24, s / 24); c.strokeStyle = color; c.lineWidth = 2.2; c.lineJoin = 'round';
  c.stroke(new Path2D('M-9 -8c0 9 8 17 17 17l3-4-5-3-2 2c-3-1-7-5-8-8l2-2-3-5z')); c.restore();
}
function gunIcon(c, x, y, s, color) {                  // 옆에서 본 권총 실루엣
  c.save(); c.translate(x, y); c.scale(s / 40, s / 40); c.fillStyle = color;
  c.fill(new Path2D('M-32 -16H24V-3H10L15 20H2L-2 -3H-8C-8 4-12 6-18 6V2C-15 2-14 0-14 -3H-32Z')); c.restore();
}

/** 전화 왔을 때 판 (팀 Figma 「상태창 2~4」, 12/7 — 예전 주은 call.svg 대신). setCall({type, code, left}), 조작 글자 VR [GRIP] / 노트북 [E] */
export function makeCallPanel(width) {
  const mesh = makePanel(width, width / 2.22, 1024);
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
  let left = 0, t = 0;
  mesh.userData.fit = 1;                            // PC 는 화면 폭에 맞춰 main.js 가 바꾼다
  mesh.userData.show = (sec = RAID.show) => { left = sec; t = 0; mesh.visible = true; };   // Infinity = 닫을 때까지
  mesh.userData.hide = () => { left = 0; mesh.visible = false; };
  mesh.userData.redraw = draw;
  mesh.userData.tick = dt => {                       // 처음엔 살짝 크게 튀어나왔다가, 끝날 때 흐려진다
    if (left <= 0) return;
    left -= dt; t += dt;
    mesh.scale.setScalar(mesh.userData.fit * (1 + 0.12 * Math.max(0, 1 - t / 0.25)));
    mesh.material.opacity = Math.min(1, left / 0.6) * (mesh.userData.pulse ? 0.85 + 0.15 * Math.abs(Math.sin(t * 6)) : 1);
    if (left <= 0) mesh.visible = false;
  };
  return mesh;
}

/** 급습 창: 빨간 사선 띠 + 경고 삼각형 둘 + [급습] / DANGER / 안내 */
export function makeRaidPanel(width) {
  const tri = (c, k, cx, cy, s) => {                 // 둥근 모서리 경고 삼각형 + 빛 번짐 + 느낌표
    c.save();
    c.shadowColor = 'rgba(255,40,30,.9)'; c.shadowBlur = 40 * k;
    c.fillStyle = '#ef3b2d'; c.strokeStyle = '#ef3b2d'; c.lineJoin = 'round'; c.lineWidth = s * 0.16;
    c.beginPath(); c.moveTo(cx, cy - s * 0.5); c.lineTo(cx + s * 0.56, cy + s * 0.45); c.lineTo(cx - s * 0.56, cy + s * 0.45); c.closePath();
    c.fill(); c.stroke();
    c.shadowBlur = 0; c.fillStyle = '#7a0b06';
    c.beginPath(); c.roundRect(cx - s * 0.055, cy - s * 0.2, s * 0.11, s * 0.36, s * 0.05); c.fill();
    c.beginPath(); c.arc(cx, cy + s * 0.29, s * 0.065, 0, Math.PI * 2); c.fill();
    c.restore();
  };
  const mesh = makeBanner(width, (c, W, H, k, words) => {
    c.fillStyle = RAID.gap; c.fillRect(0, 0, W, H);
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();          // 45도 사선 띠
    c.fillStyle = RAID.stripe;
    const band = 130 * k;
    for (let x = -H; x < W + H; x += band * 2) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + band, H); c.lineTo(x + band + H, 0); c.lineTo(x + H, 0); c.closePath(); c.fill(); }
    c.restore();
    tri(c, k, 300 * k, H / 2, 250 * k);
    tri(c, k, W - 300 * k, H / 2, 250 * k);
    words(RAID.title, RAID.big, RAID.line, RAID.soft, RAID.red);
  });
  mesh.userData.pulse = true;
  return mesh;
}

/** 탈출 창: 짙은 청록 판 + 달리는 사람(비상구 그림) 둘 + [도주 성공] / success / 경찰을 따돌렸습니다 */
export function makeEscapePanel(width) {
  const runner = (c, k, cx, cy, s) => {              // 비상구 그림처럼 오른쪽으로 달리는 사람 (Figma 의 도형을 본떠 그림)
    c.save();
    c.translate(cx, cy); c.scale(s / 100, s / 100);
    c.strokeStyle = c.fillStyle = ESCAPE.color; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.arc(14, -40, 11, 0, Math.PI * 2); c.fill();                 // 머리
    c.lineWidth = 15;
    const seg = (...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
    seg(4, -22, -8, 12);                              // 몸통 (앞으로 기욺)
    seg(4, -20, 22, -10, 36, -18);                    // 앞팔
    seg(2, -20, -16, -10, -28, -22);                  // 뒷팔
    seg(-8, 12, 10, 26, 6, 46);                       // 앞다리
    seg(-8, 12, -20, 30, -40, 34);                    // 뒷다리
    c.restore();
  };
  return makeBanner(width, (c, W, H, k, words) => {
    c.fillStyle = ESCAPE.bg; c.fillRect(0, 0, W, H);
    runner(c, k, 300 * k, H / 2 + 6 * k, 260 * k);
    runner(c, k, W - 300 * k, H / 2 + 6 * k, 260 * k);
    words(ESCAPE.title, ESCAPE.big, ESCAPE.line, ESCAPE.color, ESCAPE.color);
  });
}

export function makeRepairedPanel(width) {
  let who = '';
  const mesh = makeBanner(width, (c, W, H, k) => {
    const r = 5 * k;
    c.fillStyle = REPAIRED.bg;
    c.beginPath(); c.roundRect(0, 0, W, H, r); c.fill();
    const g = c.createLinearGradient(0, 0, 0, H);                  // 안쪽 그림자(Figma inner shadow)
    g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(0.18, 'rgba(0,0,0,0)'); g.addColorStop(0.82, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
    c.fillStyle = g; c.beginPath(); c.roundRect(0, 0, W, H, r); c.fill();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = REPAIRED.color;
    c.shadowColor = 'rgba(40,241,241,.35)'; c.shadowBlur = 10 * k;
    c.font = `600 ${50 * k}px "Pretendard", ${FONT}`;
    c.fillText(REPAIRED.title, W / 2, H * 0.33);
    c.font = `600 ${78 * k}px "Pretendard", ${FONT}`;
    c.fillText(REPAIRED.line(who), W / 2, H * 0.66, W - 120 * k);
  }, REPAIRED.w, REPAIRED.h);
  const show = mesh.userData.show;
  mesh.userData.show = (name, sec = REPAIRED.show) => { who = name; mesh.userData.redraw(); show(sec); };
  return mesh;
}

/** 게임 오버 창 (팀 Figma 「탈출 창 · 조직 신뢰도 잃었을 때만」): GAME OVER / 까닭 / 번 돈·판매 / [키] 다시 시작 */
export function makeGameOverPanel(width) {
  let d = { text: '', money: '', sold: 0, key: '[R]' };
  const mesh = makeBanner(width, (c, W, H, k) => {
    c.fillStyle = 'rgba(30,30,30,.95)'; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.save(); c.shadowColor = 'rgba(255,59,48,.45)'; c.shadowBlur = 18 * k;
    c.fillStyle = FIG.red; c.font = `${150 * k}px "Black Ops One", Impact, "Arial Black", sans-serif`;
    c.fillText('GAME OVER', W / 2, 120 * k); c.restore();
    figText(c, d.text, W / 2, 255 * k, 64 * k, { max: W - 600 * k });
    figText(c, '번 돈', 520 * k, 325 * k, 40 * k, { color: FIG.dim });
    figText(c, d.money, 520 * k, 390 * k, 58 * k);
    figText(c, '판매', W - 520 * k, 325 * k, 40 * k, { color: FIG.dim });
    figText(c, `${d.sold}건`, W - 520 * k, 390 * k, 58 * k);
    figBox(c, W / 2 - 250 * k, 345 * k, 190 * k, 70 * k, { fill: 'rgba(0,0,0,0)', line: '#cfcfcf', r: 4, lw: 3 * k });
    figText(c, d.key, W / 2 - 155 * k, 380 * k, 40 * k, { max: 170 * k });
    figText(c, '다시 시작', W / 2 + 60 * k, 380 * k, 50 * k);
  });
  const show = mesh.userData.show;
  mesh.userData.show = (data) => { const key = JSON.stringify(data); if (key !== JSON.stringify(d) || !mesh.visible) { d = data; mesh.userData.redraw(); } if (!mesh.visible) show(Infinity); };
  figFonts().then(() => mesh.userData.redraw());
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
