// 체포 뒤 신문 「九龍晚報 KOWLOON EVENING POST」 (팀 디자인, 2000×1532 px).
// 바탕 assets/paper/base.webp = 팀 틀에서 판마다 바뀌는 칸을 지운 것, 큰 한자 제목 head_*.webp = 팀 예시본에서 오려 낸 것.
// 한국어 글은 여기서 Pretendard 로 그린다 (assets/paper/Pretendard-*.woff2 = 신문에 쓰는 글자만 남긴 것, Tools/web_paper_fonts.py).
// 문구는 팀이 쓴 예시본 그대로. 고칠 때는 아래 PAPER 만 바꾸면 된다 (새 글자를 쓰면 web_paper_fonts.py 를 다시 돌릴 것).

export const PAPER = {
  // 큰 제목 (한자 이미지 + 한국어 두 줄). 고르는 순서: 총을 쐈다 → 검문 → 만들기만 했다 → 많이 팔았다 → 그 밖
  heads: {
    shot:     ['경찰에 총 쏘며 저항한', '수리공, 현장에서 제압'],
    suspect:  ['구룡성채 수리공 체포...', '경찰 "혐의 확인 중"'],
    unsold:   ['총은 만들었지만', '팔지 못하고 덜미'],
    dealer:   ['수리점 뒤에 숨은 성채의', '무기상 체포'],
    workshop: ['수리점으로 위장한', '불법 총기 작업실 적발'],
  },
  dealerSold: 5, dealerMoney: 800000,
  // 첫 문장 (어떻게 붙잡혔나)
  leads: {
    shot: '골목 순찰 중 총기 가방 발각... 용의자 현장 체포\n다수의 총기 부품 압수',
    frisk: '복도에서 경찰의 검문을 받던 수리점 주인의 소지품에서 불법 총기 관련 물품이 발견돼 현장에서 체포됐다.',
    holding: '경찰은 수리점 내부를 수색하던 중 총기 및 부품을 소지한 용의자를 발견해 현장에서 체포했다.',
    lying: '현장 수색 과정에서 바닥에 방치된 총기와 부품 가방이 발견되면서 수리점 주인이 용의자로 특정됐다.',
    raid: '경찰의 급습 직후 현장을 빠져나가려던 수리점 주인이 인근 통로에서 붙잡혔다.',
  },
  shotLabel: '사건 관련 수리점 지하 공간에서 발견된 증거물',
  body: '경찰에 따르면 주인은 낮에는 라디오와 선풍기를 고치고, 밤에는 지하 작업실에서 조직의 총기를 조립해 팔아 온 것으로 드러났다.',
  // 이웃의 말: 신뢰도가 가장 높은 이웃(good, goodAt 이상일 때)과 가장 낮은 이웃(bad)
  goodAt: 50,
  quotes: {
    junk:   { who: '고물상 주인', good: ['손재주는 좋았어. 이런 일까지 하고 있을 줄은 몰랐지.'], bad: ['고철 사 가더니 그런 데 쓸 줄은 몰랐지. 알았으면 안 팔았어.'] },
    food:   { who: '음식점 아주머니', good: ['말수는 적어도 수리를 부탁한 건 꼭 해주던 사람이었어.'], bad: ['늘 뒷문으로 누가 왔다 갔다 했어요. 괜히 엮이기 싫어서 모른 척했죠.'] },
    clinic: { who: '진료소 의료인', good: ['우리 가게 물건도 자주 고쳐줬어요. 나쁜 사람이라고만 생각하긴 어렵네요.'] },
    gamble: { who: '도박장 주인', bad: ['언젠가 사고 칠 줄 알았어. 밤마다 수상한 사람들이 드나들었거든.', '밤마다 이상한 물건 들고 드나들더니 결국 일이 터졌군.'] },
  },
  anon: { who: '익명을 요구한 한 주민', bad: ['그 녀석 때문에 골목에 경찰이 깔려서 장사 다 망쳤어.'] },
  // 오른쪽 단: 붙잡힌 곳
  where: '수리점 주인은 {place}에서 붙잡혀 그 자리에서 연행됐다.',
  places: { '수리점': '수리점 매장', '비밀 작업실': '수리점 지하 작업실', '주민 집': '이웃 주민 집', '마약상': '마약상 은신처', '도박장': '마작 도박장', '진료소': '불법 진료소', '골목길': '골목길' },
  won: '₩',   // 신문의 금액 단위 (팀 요청 12/6)
  again: '[R] 키 또는 방아쇠 — 수리점으로 돌아가 다시 하기',
};

// 글 자리 (2000×1532 판 기준 px). a = 기울기(라디안, 신문이 비스듬히 놓여 있음)
const L = {
  koHead:{ x: 582.5, y: 557.5, a: 0.066, size: 67, lh: 69.5, weight: 700 },
  label: { x: 229.5, y: 692.5, a: 0.0715, size: 21, weight: 700 },
  lead:  { x: 548, y: 713.5, a: 0.0665, size: 31.5, lh: 33.5, width: 610, weight: 400 },
  leadShot: { x: 231.5, y: 733, a: 0.07, size: 32.5, lh: 36, width: 660, weight: 400 },
  body:  { x: 201.5, y: 1069.5, a: 0.067, size: 26.5, lh: 35, width: 662, weight: 400, maxLines: 7 },
  where: { x: 932.5, y: 1118, a: 0.0655, size: 24.25, lh: 36, width: 455, weight: 400, color: '#45403a' },
  stats: { a: 0.06, size: 26, weight: 400, made: [1018, 1245], sold: [1015, 1283], money: [1230, 1266], time: [1228, 1302] },
};
const FONT = 'KowloonPaper, Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const INK = '#141210';
export const PAPER_SIZE = { w: 2000, h: 1532, bar: 130 };

let kit = null;
/** 바탕·제목 이미지와 글꼴을 미리 읽어 둔다 (체포 전에 끝나 있게 게임 시작 때 부른다) */
export function loadPaper() {
  if (kit) return kit;
  const img = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  const font = (file, weight) => {
    const f = new FontFace('KowloonPaper', `url(assets/paper/${file})`, { weight: String(weight) });
    return f.load().then(x => { document.fonts.add(x); }).catch(() => null);
  };
  kit = Promise.all([
    img('assets/paper/base.webp'),
    Promise.all(Object.keys(PAPER.heads).map(k => img(`assets/paper/head_${k}.webp`).then(i => [k, i]))).then(Object.fromEntries),
    font('Pretendard-Regular.woff2', 400), font('Pretendard-Bold.woff2', 700),
  ]).then(([base, heads]) => ({ base, heads }));
  return kit;
}

/** 체포 사유 문장 → 첫 문장 종류 */
function reasonOf(text = '') {
  if (text.includes('검문')) return 'frisk';
  if (text.includes('떨어져')) return 'lying';
  if (text.includes('든 채')) return 'holding';
  return 'raid';
}
const pick = a => a[Math.floor(Math.random() * a.length)];
const hasBatchim = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 !== 0; };
const topic = w => w + (hasBatchim(w) ? '은' : '는');
const pad2 = n => String(n).padStart(2, '0');

/** 판마다 바뀌는 글을 고른다. d = { reason, shots, made, sold, money, time, trust: {id: 신뢰도}, place } */
export function paperStory(d) {
  const reason = reasonOf(d.reason);
  const head = d.shots ? 'shot' : reason === 'frisk' ? 'suspect' : d.made >= 1 && d.sold === 0 ? 'unsold'
    : d.sold >= PAPER.dealerSold || d.money >= PAPER.dealerMoney ? 'dealer' : 'workshop';
  // 이웃의 말
  const t = d.trust ?? {}, Q = PAPER.quotes, ids = Object.keys(Q);
  const tr = id => t[id] ?? 0;
  const goods = ids.filter(id => Q[id].good && tr(id) >= PAPER.goodAt).sort((a, b) => tr(b) - tr(a));
  const good = goods[0];
  const bads = ids.filter(id => Q[id].bad && id !== good).sort((a, b) => tr(a) - tr(b));
  const badId = bads.find(id => tr(id) < 60);
  const say = [];
  if (good) say.push([Q[good].who, pick(Q[good].good)]);
  const bad = badId ? Q[badId] : PAPER.anon;
  say.push([bad.who, pick(bad.bad)]);
  const quotes = say.length === 2
    ? `${topic(say[0][0])} “${say[0][1]}”라고 하였고 ${topic(say[1][0])} “${say[1][1]}”라고 하였다.`
    : `${topic(say[0][0])} “${say[0][1]}”라고 하였다.`;
  const raw = (d.place ?? '').replace(/^\dF · /, '');
  const place = PAPER.places[raw] ?? (raw || '골목');
  const sec = Math.max(0, Math.round(d.time ?? 0));
  return {
    head, ko: PAPER.heads[head],
    lead: head === 'shot' ? PAPER.leads.shot : PAPER.leads[reason],
    label: head === 'shot' ? PAPER.shotLabel : '',
    body: PAPER.body + '\n' + quotes,
    where: PAPER.where.replace('{place}', place),
    made: `${pad2(d.made ?? 0)}정`, sold: `${pad2(d.sold ?? 0)}정`,
    money: `${PAPER.won} ${(d.money ?? 0).toLocaleString('en-US')}`,
    time: `${Math.floor(sec / 60)}분 ${pad2(sec % 60)}초`,
  };
}

/** 줄 나누기 (글자 단위, 띄어쓰기에서 우선 끊음) */
function lines(c, text, width) {
  const out = [];
  for (const para of text.split('\n')) {
    let row = '';
    for (const word of para.split(/(?<= )/)) {
      if (c.measureText(row + word).width <= width) { row += word; continue; }
      if (row) { out.push(row.trimEnd()); row = ''; }
      for (const ch of word) {
        if (c.measureText(row + ch).width > width && row) { out.push(row); row = ch.trimStart(); } else row += ch;
      }
    }
    if (row) out.push(row.trimEnd());
  }
  return out;
}
/** 기울어진 글 한 덩이. align: left | center | block(가장 긴 줄 기준 가운데에 왼쪽 맞춤) */
function block(c, text, s, align = 'left') {
  c.save();
  c.translate(s.x, s.y); c.rotate(s.a);
  c.font = `${s.weight} ${s.size}px ${FONT}`;
  c.fillStyle = s.color ?? INK;
  const rows = Array.isArray(text) ? text : s.width ? lines(c, text, s.width) : [text];
  const shown = s.maxLines ? rows.slice(0, s.maxLines) : rows;
  let x0 = 0;
  if (align === 'block') x0 = -Math.max(...shown.map(r => c.measureText(r).width)) / 2;
  c.textAlign = align === 'center' ? 'center' : 'left';
  shown.forEach((r, i) => c.fillText(r, x0, i * (s.lh ?? 0)));
  c.restore();
  return shown.length;
}

/** 신문을 캔버스에 그린다 (k = await loadPaper()). 캔버스 크기 = PAPER_SIZE.w × (h + bar) */
export function drawNewspaper(c, d, k) {
  const { w: W, h: H, bar } = PAPER_SIZE;
  const s = paperStory(d);
  c.clearRect(0, 0, W, H + bar);
  if (k?.base) c.drawImage(k.base, 0, 0, W, H);
  else { c.fillStyle = '#e9e1d2'; c.fillRect(60, 120, W - 120, H - 200); }
  const hi = k?.heads?.[s.head];
  if (hi) c.drawImage(hi, 300, 195);
  block(c, s.ko, L.koHead, 'center');
  if (s.label) { block(c, s.label, L.label); block(c, s.lead, L.leadShot); }
  else block(c, s.lead, L.lead, 'block');
  block(c, s.body, L.body);
  block(c, s.where, L.where);
  const st = L.stats;
  for (const key of ['made', 'sold', 'money', 'time']) block(c, s[key], { x: st[key][0], y: st[key][1], a: st.a, size: st.size, weight: st.weight });
  // 아래 안내 띠 (신문 밖)
  c.fillStyle = 'rgba(12,11,10,.92)'; c.fillRect(W * 0.12, H + 12, W * 0.76, bar - 24);     // UI 규칙: 검은 판 + 청록 왼쪽 띠
  c.fillStyle = '#28f1f1'; c.fillRect(W * 0.12, H + 12, 14, bar - 24);
  c.fillStyle = '#f1ebdf'; c.textAlign = 'center'; c.font = `700 52px ${FONT}`;
  c.fillText(d.again ?? PAPER.again, W / 2, H + bar / 2 + 18, W * 0.72);
  return s;
}
