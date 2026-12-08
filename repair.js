// 이웃의 수리 의뢰: 물건 받기 → 수리 작업대에 놓기 → 나사 3개 조이기 → 돌려주기. 신뢰도가 60 이상이면 급습 때 도와준다
import * as THREE from 'three';
import { Customer } from './customer.js';
import { makePanel, sound, playClip, won, CARD, josa } from './ui.js';
import { TUTORIAL } from './dialogue.js';

/** 이웃의 집 (방 가운데, 웹 좌표) — 물건을 맡기면 여기로 돌아가 기다린다 */
const HOMES = { junk: [-11.21, -8.64], food: [7.02, -7.92], clinic: [-13.68, 8.55], resident: [-7.38, 10.26], dealer: [0.27, 12.06], gamble: [8.37, 8.96] };
export const REPAIR = { turns: 1, first: 35, gapMin: 50, gapMax: 80, wait: 60, time: 100, trust: 20, pay: 30000, late: 10, missed: 5, open: 60, help: 5 };
const ITEMS = { '선풍기': 'fan_goldstar', '전화기': 'phone_soviet', '알람시계': 'alarm_clock', '카메라': 'camera', '카세트 녹음기': 'tape_recorder' };
const START = { junk: 40, food: 20, dealer: 0, clinic: 20, gamble: 0 };
export const NAMES = { junk: '고물상 주인', food: '음식점 주인', dealer: '마약상', clinic: '불법 의료인', gamble: '도박장 주인' };
const V = (x, z, y = 21.58) => new THREE.Vector3(x, y, z);
const SPOT = V(-3.15, -8.55), BENCH = V(0.9, -5.83);

export class Repair {
  /** env: { onFixed(이름), scene, loader, solid, game, police, street, shutter, say, feet, eye, grabbables, buzz } */
  constructor(env) {
    Object.assign(this, env);
    this.cache = {};
    this.trust = { ...START };
    const ray = new THREE.Raycaster(new THREE.Vector3(BENCH.x, 23.6, BENCH.z), new THREE.Vector3(0, -1, 0), 0, 2.2);
    const hit = ray.intersectObject(this.solid, true).find(h => h.point.y < 22.9);
    this.benchAt = new THREE.Vector3(BENCH.x, hit && hit.point.y > 22 ? hit.point.y : 22.58, BENCH.z);
    this.panel = makePanel(0.62, 0.22, 900);
    this.panel.position.set(BENCH.x, this.benchAt.y + 0.95, BENCH.z + 0.15);
    this.panel.rotation.y = Math.PI;
    this.scene.add(this.panel);
    this.mat = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.24, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x28f1f1, transparent: true, opacity: 0.6 }));
    this.mat.position.copy(this.benchAt).y += 0.015;
    this.scene.add(this.mat);
    this.screws = [];
    this.next = Infinity;
    this.reset();
  }
  reset(keep = true) {
    this.visitor?.remove(); this.homeward?.remove(); this.homeward = null;
    this.visitor = null;
    this.item?.removeFromParent();
    const i = this.grabbables.indexOf(this.item);
    if (i >= 0) this.grabbables.splice(i, 1);
    this.item = null;
    this.clearScrews();
    if (!keep) this.trust = { ...START };
    if (this.next !== Infinity) this.next = REPAIR.first;
    if (this.tut) { const t = this.tut; this.tut = null; if (!t.fired) t.onDone?.(true); }
    this.lines = null;
    this.idle();
  }
  begin() { if (this.next === Infinity) this.next = REPAIR.first; }
  /** 첫 손님 튜토리얼: 고물상 주인이 녹음기를 들고 와서 말로 가르쳐 준다. 끝나면(또는 150초 지나면) onDone */
  tutorial(onDone) { this.tut = { onDone, t: 0, fired: false }; this.next = 1.5; }
  finishTutorial() { const t = this.tut; if (t && !t.fired) { t.fired = true; t.onDone?.(); } }
  /** 말 여러 줄을 차례로 (street 말풍선). 다 끝나면 then */
  speak(v, list, then) { this.lines = { v, list: [...list], then, gap: 0.3 }; }
  tickLines(dt) {
    const l = this.lines;
    if (!l) return;
    if (l.v.state === 'gone') { this.lines = null; l.then?.(); return; }
    if (this.street.speaker?.who === l.v) return;
    l.gap -= dt;
    if (l.gap > 0) return;
    if (!l.list.length) { this.lines = null; l.then?.(); return; }
    const text = l.list.shift();
    this.street.talk(l.v, text, Math.max(2.6, text.length * 0.11));
    l.gap = 0.25;
  }
  idle() { this.panel.userData.set([{ text: '수리 작업대', size: 46, bold: true }, { text: '이웃이 맡긴 물건을 여기에', size: 32 }]); }
  /** 급습 때 시간을 벌어 주는 이웃 */
  friends() { return Object.keys(this.trust).filter(id => this.trust[id] >= REPAIR.open); }

  async model(file) {
    this.cache[file] ??= this.loader.loadAsync(`assets/item_${file}.glb`).then(g => {
      g.scene.traverse(o => { if (o.isMesh) o.material.metalness = Math.min(o.material.metalness, 0.3); });
      return g.scene;
    });
    return (await this.cache[file]).clone();
  }
  async visit() {
    const tut = this.tut && !this.tut.came && this.street.models.junk;
    const ids = Object.keys(START).filter(id => this.street.models[id] && !this.street.people.some(p => p.id === id));
    const low = ids.filter(id => this.trust[id] < REPAIR.open), pool = low.length ? low : ids;
    if (!pool.length && !tut) return;
    let id = pool[Math.floor(Math.random() * pool.length)], names = Object.keys(ITEMS), name = names[Math.floor(Math.random() * names.length)];
    if (tut) {                                       // 튜토리얼: 고물상 주인 · 녹음기 (산책 중이면 데려온다)
      id = 'junk'; name = TUTORIAL.item; this.tut.came = true;
      for (const p of this.street.people.filter(p => p.id === id)) p.remove();
      this.street.people = this.street.people.filter(p => p.id !== id);
    }
    this.loading = true;
    let look;
    try { look = await this.model(ITEMS[name]); } catch (e) { console.error(e); this.loading = false; return; }
    this.loading = false;
    if (this.police.raid || this.visitor) return;
    const v = new Customer(this.street.models[id], this.scene, [V(7.5, -4), V(-2.76, -4.13), V(-2.76, -6.5), SPOT.clone()], V(0.2, -8.5));
    if (id === 'dealer' || id === 'clinic') v.look.scale.setScalar(1.12);
    Object.assign(v, { id, name: NAMES[id], itemName: name, left: tut ? Infinity : REPAIR.wait, given: false, tutorial: !!tut });
    const item = new THREE.Group(), box = new THREE.Box3().setFromObject(look), mid = box.getCenter(new THREE.Vector3());
    look.position.sub(mid);
    item.add(look);
    item.userData = { kind: 'repair', name, owner: id, broken: true, half: (box.max.y - box.min.y) / 2, size: box.getSize(new THREE.Vector3()) };
    item.position.set(0, 1.23, 0.34 + item.userData.size.z / 2);      // 두 손으로 들고 온다
    v.group.add(item);
    v.carry = item;
    v.carrying = true;
    this.visitor = v;
    this.say(`${josa(NAMES[id], '이', '가')} 고장 난 ${josa(name, '을', '를')} 들고 온다`);
  }

  /** 의뢰인에게서 물건을 받는다 */
  take() {
    const v = this.visitor;
    if (!v || v.state !== 'waiting' || v.given) return null;
    v.given = true;
    v.carrying = false;
    v.left = v.tutorial ? Infinity : REPAIR.time;
    this.item = v.carry;
    v.carry = null;
    this.scene.attach(this.item);
    this.grabbables.push(this.item);
    if (v.tutorial) { this.say(`${josa(this.item.userData.name, '을', '를')} 받았다 · 수리 작업대로`, 'good'); this.speak(v, TUTORIAL.take); this.goHome(v); return this.item; }   // 말하면서 바로 집으로 (12/8: 대사가 밀리면 가게에 서 있었음)
    this.say(`${josa(this.item.userData.name, '을', '를')} 받았다 · ${REPAIR.time}초 안에 고쳐서 ${v.name}의 집으로 갖다 주세요`);
    this.goHome(v);
    return this.item;
  }
  /** 맡기고 나면 옆에서 기다리지 않고 자기 집으로 돌아간다 */
  goHome(v) {
    const h = HOMES[v.id];
    const path = h && this.street.nav.path(v.group.position.clone(), V(h[0], h[1]));
    if (!path || path.length < 2) return;
    v.path = path; v.index = 1; v.state = 'coming'; v.atHome = false; v.goingHome = true;
    v.home = [...path].reverse();
    v.face = path[path.length - 1].clone().add(V(0, 1, 0)).setY(path[0].y);
    v.panel.visible = false;
  }
  nearBench(p) { return Math.hypot(p.x - this.benchAt.x, p.z - this.benchAt.z) < 1.25 && Math.abs(p.y - this.benchAt.y) < 1.2; }
  nearOwner(p) { const v = this.visitor; return !!v && v.state === 'waiting' && Math.hypot(p.x - v.group.position.x, p.z - v.group.position.z) < 1.6 && Math.abs(p.y - v.group.position.y - 1.1) < 1.4; }
  /** 들고 있던 물건을 여기서 놓았을 때. 작업대나 주인에게 갔으면 true */
  put(g, p) {
    if (g.userData.kind !== 'repair') return false;
    if (g.userData.broken && this.nearBench(p)) { this.place(g); return true; }
    if (!g.userData.broken && this.nearOwner(p)) { this.giveBack(g); return true; }
    return false;
  }
  place(g) {
    this.scene.attach(g);
    delete g.userData.fall;
    g.rotation.set(0, Math.PI, 0);                  // 앞면이 가게 쪽을 보게
    g.position.copy(this.benchAt).y += g.userData.half + 0.005;
    this.clearScrews();
    // 조인 횟수는 물건에 저장한다 → 다시 들었다 놓아도 이어서 조인다
    const prog = g.userData.screwProg ??= [0, 0, 0];
    const s = g.userData.size, spots = [[-0.32, 0.25, -0.62], [0.32, 0.1, -0.62], [0, 0.55, -0.62]];
    spots.forEach(([x, y, z], i) => {
      if (prog[i] >= REPAIR.turns) return;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 12), new THREE.MeshBasicMaterial({ color: prog[i] ? 0xffffff : 0x28f1f1, toneMapped: false }));
      b.add(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.7 })));
      b.position.set(g.position.x + x * Math.max(0.16, s.x), g.position.y + y * Math.max(0.1, s.y), g.position.z + z * Math.max(0.14, s.z));
      b.userData.turns = prog[i];
      b.userData.idx = i;
      this.scene.add(b);
      this.screws.push(b);
    });
    sound('snap');
    if (!this.screws.length) { this.finish(); return; }
    const left = this.screws.length;
    this.say(left < 3 ? `이어서 조이기 · 나사 ${left}개 남음` : '나사 3개를 조이세요 · 손을 대거나 가리키고 누르기');
  }
  clearScrews() { for (const s of this.screws) s.removeFromParent(); this.screws = []; }
  /** 나사를 조인다 */
  turn(s) {
    if (!this.screws.includes(s)) return;
    s.userData.turns++;
    if (this.item) (this.item.userData.screwProg ??= [0, 0, 0])[s.userData.idx] = s.userData.turns;
    playClip('screw', 0.9);                        // 나사 조이는 소리 하나 (주은 녹음 '수동 나사 조이기')
    this.buzz(0.5, 60);
    if (s.userData.turns < REPAIR.turns) { s.material.color.setHex(0xffffff); return; }
    s.removeFromParent();
    this.screws.splice(this.screws.indexOf(s), 1);
    if (this.screws.length) { this.say(`나사 ${this.screws.length}개 남음`); return; }
    this.finish();
  }
  finish() {
    this.item.userData.broken = false;
    sound('good');
    if (this.visitor) this.onFixed?.(this.visitor.name);            // 수리 완료 창이 대신 알려 줌 (같은 말 두 번 안 띄움)
    else this.say(`${this.item.userData.name} 수리 완료 · 주인에게 돌려주세요`, 'good');            // 수리 완료 창 (main.js)
  }
  screwNear(p, reach = 0.22) {
    let best = null, d = reach;
    for (const s of this.screws) { const k = s.position.distanceTo(p); if (k < d) { d = k; best = s; } }
    return best;
  }
  giveBack(g) {
    const v = this.visitor;
    g.removeFromParent();
    this.grabbables.splice(this.grabbables.indexOf(g), 1);
    this.item = null;
    this.game.money += REPAIR.pay;
    this.game.earn?.(`${v.itemName ?? '물건'} 수리`, REPAIR.pay);
    this.addTrust(v.id, REPAIR.trust);
    sound('good');
    this.say(`${v.name} 신뢰도 ${this.trust[v.id]} · ${won(REPAIR.pay)}${this.trust[v.id] >= REPAIR.open ? ' · 급습 때 도와준다' : ''}`, 'good');
    if (v.tutorial) { v.thanked = true; this.speak(v, TUTORIAL.done, () => { this.finishTutorial(); this.tut = null; if (this.visitor === v) this.leave(); }); return; }
    this.leave();
  }
  addTrust(id, n) { this.trust[id] = THREE.MathUtils.clamp(this.trust[id] + n, 0, 100); }
  leave() {
    const v = this.visitor;
    if (v?.atHome) { v.remove(); this.visitor = null; }       // 집에서 받았으면 그대로 집 안으로
    else if (v?.goingHome) { v.vanishHome = true; this.visitor = null; this.homeward = v; }   // 집까지 걸어가서 들어간다
    else v?.leave();
    this.idle();
    this.next = THREE.MathUtils.randFloat(REPAIR.gapMin, REPAIR.gapMax);
  }
  lose(text, n) {
    const v = this.visitor;
    this.addTrust(v.id, -n);
    sound('bad');
    this.say(`${text} · ${v.name} 신뢰도 -${n}`, 'bad');
    if (this.item) {
      this.item.removeFromParent();
      const i = this.grabbables.indexOf(this.item);
      if (i >= 0) this.grabbables.splice(i, 1);
      this.item = null;
      this.clearScrews();
    }
    this.leave();
  }

  tick(dt) {
    if (this.police.raid) { if (this.visitor || this.item) this.reset(); return; }
    if (this.tut && !this.tut.fired && (this.tut.t += dt) > 150) this.finishTutorial();   // 튜토리얼을 안 해도 전화는 온다
    this.tickLines(dt);
    if (this.homeward) { const w = this.homeward; if (w.tick(dt, this.eye()) === 'arrived' || w.state === 'gone') { w.remove(); this.homeward = null; } }
    const v = this.visitor, g = this.game;
    this.mat.visible = !!this.item && this.item.userData.broken && !this.screws.length;
    for (const s of this.screws) { s.scale.setScalar(1 + Math.sin(performance.now() / 160) * 0.18); s.rotation.z += dt * 2; }
    if (!v) {
      if (this.loading) return;
      const busy = this.shutter.isDown || g.isBusy() || g.customers.length > 1 || this.street.triad;
      if (!busy) this.next -= dt;
      if (this.next <= 0) { this.next = 20; this.visit(); }
      return;
    }
    if (v.state === 'coming' && !v.given && this.shutter.isDown && v.group.position.z > -5.6) { this.say('셔터가 닫혀 의뢰인이 돌아갔다'); this.leave(); }
    const e = v.tick(dt, this.eye());
    if (e === 'gone') { this.visitor = null; return; }
    if (e === 'arrived') { v.panel.visible = true; if (v.goingHome) { v.atHome = true; v.goingHome = false; this.say(`${josa(v.name, '이', '가')} 집에서 기다린다 · 고치면 갖다 주세요`); } }
    if (v.state !== 'waiting') return;
    if (v.tutorial && !v.greeted && !v.given) { v.greeted = true; this.speak(v, TUTORIAL.arrive); }
    if (v.thanked) return;
    v.left -= dt;
    const name = v.itemName, fixed = this.item && !this.item.userData.broken;
    const sec = Math.max(0, Math.ceil(v.left)), mmss = v.tutorial ? '--:--' : `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    const sub = !v.given ? '의뢰인의 물건을 받아주세요.' : fixed ? '다 고쳤어요? 돌려주세요.' : '수리 작업대에서 고쳐 주세요.';
    const talking = this.street.speaker?.who === v || this.lines?.v === v;   // 말하는 동안은 말풍선이 판을 쓴다
    if (!talking) {
      v.panel.userData.paint(['req', name, sub, v.tutorial ? -1 : sec], (c, W, H) => CARD.task(c, W, H, { tag: 'REQUEST / 수리 의뢰', time: mmss, title: `${name} 수리`, sub,   // 팀 Figma 「의뢰 요청」
        k: v.tutorial ? 1 : v.left / (v.given ? REPAIR.time : REPAIR.wait), urgent: v.left < 20 }));
      v.panel.visible = true;
    }
    this.panel.userData.set(this.screws.length ? [{ text: '나사를 조이세요', size: 46, bold: true }, { text: `${String(3 - this.screws.length).padStart(2, '0')} / 03`, size: 40 }] : fixed ? [{ text: '수리 완료!', size: 46, bold: true, color: '#9dff8a' }, { text: `${v.name}의 집에 갖다 주세요`, size: 32 }]
      : this.item ? [{ text: '여기에 내려놓기', size: 46, bold: true }, { text: name, size: 34 }] : [{ text: '수리 작업대', size: 46, bold: true }, { text: '의뢰인에게 물건을 받으세요', size: 32 }]);
    if (v.left <= 0) { if (v.given) this.lose('수리 시간을 넘겼다', REPAIR.late); else this.lose('의뢰인을 그냥 보냈다', REPAIR.missed); }
  }
}
