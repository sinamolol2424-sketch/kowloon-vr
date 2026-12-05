// 글자판(VR 안에서 보이는 글자)과 소리
import * as THREE from 'three';

/** 돈 표시 (12/6 팀: 단위 ₩, 시세는 HK$×100 — 1980년대 HK$1 ≈ ₩100) */
export const won = n => `₩ ${Math.round(n).toLocaleString('en-US')}`;

const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

/** 여러 줄 글자를 그리는 판. set([{text,size,color}...]) */
export function makePanel(width, height, px = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = Math.round(px * height / width);
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, fog: false, side: THREE.DoubleSide }));
  let last = '';
  mesh.userData.set = (lines, border = '#e9a94a', fill = 'rgba(20,14,8,.88)') => {
    const key = JSON.stringify([lines, border, fill]);
    if (key === last) return;
    last = key;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const total = lines.reduce((s, l) => s + l.size * 1.35, 0);
    let y = (canvas.height - total) / 2;
    for (const l of lines) {
      ctx.font = `${l.bold ? 'bold ' : ''}${l.size}px ${FONT}`;
      ctx.fillStyle = l.color || '#ffe6bf';
      ctx.fillText(l.text, canvas.width / 2, y + l.size * 0.67, canvas.width - 30);
      y += l.size * 1.35;
    }
    texture.needsUpdate = true;
  };
  return mesh;
}

/** 전화 왔을 때 판 (주은 디자인 assets/ui/call.svg, 3237×1405). 조작 글자만 코드로 쓴다: VR [GRIP] / 노트북 [E] */
const CALL_W = 3237, CALL_H = 1405;
let callFont = null;
export function makeCallPanel(width) {
  const height = width * CALL_H / CALL_W;
  const canvas = document.createElement('canvas');
  canvas.width = 1800;
  canvas.height = Math.round(1800 * CALL_H / CALL_W);
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, fog: false, side: THREE.DoubleSide }));
  const art = new Image();
  let key = '[GRIP]';
  const draw = () => {
    if (!art.complete || !art.naturalWidth) return;
    const k = canvas.width / CALL_W;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(art, 0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${160 * k}px ${FONT}`;           // 160pt 미디움
    ctx.fillText(key, CALL_W / 2 * k, 1008 * k);
    texture.needsUpdate = true;
  };
  art.onload = draw;
  art.src = 'assets/ui/call.svg';
  callFont ??= new FontFace('Pretendard', 'url(https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/public/static/woff2/Pretendard-Medium.woff2)', { weight: '500' })
    .load().then(f => { document.fonts.add(f); return f; }).catch(() => null);
  callFont.then(draw);
  mesh.userData.setKey = k => { if (k !== key) { key = k; draw(); } };
  return mesh;
}

/** 급습 창 (팀 Figma 「상태창 › 급습 창」 2386×504): 빨간 사선 띠 + 경고 삼각형 둘 + [급습] / DANGER / 안내 한 줄.
 *  영문 Black Ops One(OFL)·한글 Pretendard SemiBold 는 CDN 에서 읽는다(못 읽으면 비슷한 굵은 글꼴). show() 하면 RAID.show 초 동안 보였다가 사라진다 */
export const RAID = { w: 2386, h: 504, show: 4.5, title: '[급습]', big: 'DANGER', line: '경찰을 피해 도주 루트로 탈출하세요',
  red: '#ff0000', soft: '#fe7a61', stripe: 'rgba(152,0,0,.6)', gap: 'rgba(22,10,10,.9)', kr: 78 };   // kr: 한글 글자 크기(Figma 62 → VR 에서 읽히게 1.25배)
let raidFonts = null;
export function makeRaidPanel(width) {
  const height = width * RAID.h / RAID.w;
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = Math.round(2048 * RAID.h / RAID.w);
  const c = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, fog: false, depthTest: false }));
  mesh.renderOrder = 996;
  mesh.visible = false;
  const k = canvas.width / RAID.w;
  const tri = (cx, cy, s) => {                       // 둥근 모서리 경고 삼각형 + 빛 번짐 + 느낌표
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
  const draw = () => {
    const W = canvas.width, H = canvas.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = RAID.gap; c.fillRect(0, 0, W, H);
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();          // 45도 사선 띠
    c.fillStyle = RAID.stripe;
    const band = 130 * k;
    for (let x = -H; x < W + H; x += band * 2) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + band, H); c.lineTo(x + band + H, 0); c.lineTo(x + H, 0); c.closePath(); c.fill(); }
    c.restore();
    tri(300 * k, H / 2, 250 * k);
    tri(W - 300 * k, H / 2, 250 * k);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = RAID.soft;
    c.font = `600 ${RAID.kr * k}px "Pretendard", ${FONT}`;
    c.fillText(RAID.title, W / 2, 92 * k);
    c.save();
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 12 * k;
    c.fillStyle = RAID.red;
    c.font = `${144 * 1.25 * k}px "Black Ops One", Impact, "Arial Black", sans-serif`;
    c.fillText(RAID.big, W / 2, 245 * k, W - 900 * k);
    c.restore();
    c.fillStyle = RAID.soft;
    c.font = `600 ${RAID.kr * k}px "Pretendard", ${FONT}`;
    c.fillText(RAID.line, W / 2, 412 * k, W - 760 * k);
    texture.needsUpdate = true;
  };
  raidFonts ??= Promise.all([
    new FontFace('Black Ops One', 'url(https://cdn.jsdelivr.net/fontsource/fonts/black-ops-one@latest/latin-400-normal.woff2)'),
    new FontFace('Pretendard', 'url(https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/public/static/woff2/Pretendard-SemiBold.woff2)', { weight: '600' }),
  ].map(f => f.load().then(x => { document.fonts.add(x); return x; }).catch(() => null)));
  draw();
  raidFonts.then(draw);
  let left = 0;
  mesh.userData.fit = 1;                            // PC 는 화면 폭에 맞춰 main.js 가 바꾼다
  mesh.userData.show = () => { left = RAID.show; mesh.visible = true; };
  mesh.userData.hide = () => { left = 0; mesh.visible = false; };
  mesh.userData.tick = dt => {                       // 처음엔 살짝 크게 튀어나왔다가, 끝날 때 흐려진다
    if (left <= 0) return;
    left -= dt;
    const t = RAID.show - left;
    mesh.scale.setScalar(mesh.userData.fit * (1 + 0.12 * Math.max(0, 1 - t / 0.25)));
    mesh.material.opacity = Math.min(1, left / 0.6) * (0.85 + 0.15 * Math.abs(Math.sin(t * 6)));
    if (left <= 0) mesh.visible = false;
  };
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
