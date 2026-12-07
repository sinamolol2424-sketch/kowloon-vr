// 급습 때 이웃의 도움 (12/8, 교수님 피드백 "신뢰도가 왜 중요한지 보이게"):
// 신뢰도 60 이상인 이웃이 자기 가게 앞 복도로 나와 서 있다가, 경찰이 다가오면 앞을 막아서서 몇 초 붙잡고,
// 내가 지나가면 자기 루트(탈출 지점)로 부른다. 그 루트로 빠져나가면 결과에 "○○ 덕분에".
import * as THREE from 'three';
import { Customer } from './customer.js';
import { F7 } from './nav.js';
import { CARD, sound, josa } from './ui.js';
import { NAMES } from './repair.js';
import { RAID_HELP } from './dialogue.js';

export const HELP = { hold: 4.5, reach: 2.6, callAt: 5, callGap: 7 };
const V = (x, z, y = 21.58) => new THREE.Vector3(x, y, z);
/** 가게 앞 복도 (웹 좌표, 7층). 북쪽 가게는 z -4 복도, 남쪽 가게는 z +4 복도 */
const POSTS = { junk: V(-10.6, -4.0), food: V(6.6, -4.0), clinic: V(-13.2, 4.0), dealer: V(0.3, 4.0), gamble: V(8.0, 4.0) };

export class RaidHelp {
  /** env: { scene, nav, police, repair, routes, models:{id:scene}, say, feet, eye } */
  constructor(env) { Object.assign(this, env); this.list = []; this.on = false; }

  start() {
    this.stop();
    this.on = true;
    const friends = this.repair.friends().filter(id => POSTS[id] && this.models[id]);
    if (!friends.length) { this.say(RAID_HELP.none, 'bad'); return; }
    for (const id of friends) {
      const cell = this.nav.nearest(F7, POSTS[id], 3);
      const at = cell ? POSTS[id].clone() : POSTS[id];
      const p = new Customer(this.models[id], this.scene, [at.clone(), at.clone()], at.clone().add(V(1, 0, 0)));
      if (id === 'dealer' || id === 'clinic') p.look.scale.setScalar(1.12);
      Object.assign(p, { id, name: NAMES[id], state: 'waiting', post: at.clone(), blocked: false, callIn: 0, talkLeft: 0 });
      const exit = this.routes.exits.find(e => e.npc === id);
      p.exitName = exit?.name;
      this.list.push(p);
    }
    this.say(`${josa(friends.map(id => NAMES[id]).join('·'), '이', '가')} 복도로 나왔다 · 경찰을 막아 준다`, 'good');
  }
  stop() { for (const p of this.list) p.remove(); this.list = []; this.on = false; }

  speak(p, text, sec = 3) {
    p.talkLeft = sec;
    p.panel.visible = true;
    p.panel.userData.paint(['help', text], (c, W, H) => CARD.talk(c, W, H, { label: p.name, text, key: '', sub: '' }));
  }

  /** 이 탈출 지점이 도와준 이웃의 것이면 "○○ 덕분에" */
  credit(exitName) {
    const p = this.list.find(x => x.exitName === exitName);
    return p ? ` · ${p.name} 덕분에` : '';
  }

  tick(dt) {
    const raid = this.police.raid;
    if (raid && !this.on) this.start();
    if (!raid && this.on) this.stop();
    if (!this.on) return;
    const eye = this.eye(), me = this.feet();
    for (const p of this.list) {
      if (p.talkLeft > 0 && (p.talkLeft -= dt) <= 0) p.panel.visible = false;
      // 경찰을 막아선다 (한 사람이 한 번)
      if (!p.blocked) {
        const cop = this.police.cops.find(c => Math.abs(c.pos.y - p.post.y) < 1.2 && c.pos.distanceTo(p.group.position) < HELP.reach && !(c.pause > 0));
        if (cop) {
          p.blocked = true;
          p.cop = cop;
          p.holdLeft = HELP.hold;
          cop.pause = HELP.hold;
          cop.path = null;
          // 경찰과 나 사이로 한 걸음 들어선다
          const dir = new THREE.Vector3(me.x - cop.pos.x, 0, me.z - cop.pos.z);
          if (dir.lengthSq() > 0.01) {
            const to = cop.pos.clone().addScaledVector(dir.normalize(), 0.75).setY(p.post.y);
            const [x, z] = this.nav.cell(to);
            if (this.nav.open(F7, x, z)) p.group.position.copy(to);
          }
          this.speak(p, RAID_HELP.block[p.id], HELP.hold);
          sound('bump');
          this.say(`${josa(p.name, '이', '가')} 경찰을 막아섰다 · ${HELP.hold}초`, 'good');
        }
      }
      if (p.holdLeft > 0) {                          // 붙잡는 동안 서로 마주 보고 밀고 당긴다
        p.holdLeft -= dt;
        const c = p.cop;
        p.face = c.pos.clone();
        c.look(p.group.position, dt);
        p.stagger = 0.12 + Math.sin(performance.now() / 110) * 0.07;
        c.body.stagger = 0.1 + Math.cos(performance.now() / 110) * 0.06;
      } else {
        // 내가 가까이 오면 자기 루트로 부른다
        const near = Math.abs(me.y - p.post.y) < 1.5 && Math.hypot(me.x - p.group.position.x, me.z - p.group.position.z) < HELP.callAt;
        p.callIn -= dt;
        if (near && p.callIn <= 0 && p.talkLeft <= 0) { p.callIn = HELP.callGap; this.speak(p, RAID_HELP.call[p.id], 3); }
        p.face = near ? me.clone() : p.post.clone().add(V(0, 0, p.post.z < 0 ? -1 : 1));
      }
      p.tick(dt, eye);
    }
  }
}
