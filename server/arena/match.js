const { classes, cleanProfile, colors, skins, races, world, pillars, clamp, dash, move } = require('../../shared/arena');
const Emberball = require('./emberball');

const ROUND = 90;
const TARGET_SCORE = 5;
const SPAWNS = [[150, 145], [910, 535], [910, 145], [150, 535], [530, 125], [530, 555], [125, 340], [935, 340], [390, 170], [670, 510]];
const AXES = { x: 0, y: 0 };
const pointDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

class Match {
  constructor(code) {
    this.code = code;
    this.players = new Map();
    this.phase = 'lobby';
    this.clock = 0;
    this.ends = 0;
    this.projectiles = [];
    this.ember = new Emberball();
    this.zones = [];
    this.effects = [];
    this.nextId = 0;
    this.kills = [];
    this.winners = [];
  }

  add(id, profile, bot = false) {
    const p = {
      ...cleanProfile(profile), id, bot, connected: true, input: AXES, pressed: new Set(),
      x: world.w / 2, y: world.h / 2, vx: 0, vy: 0, facing: 0,
      hp: 0, score: 0, deaths: 0, a: 0, s: 0, d: 0, respawn: 0,
      shield: 0, slowed: 0, dashUntil: 0, hurtAt: 0, kx: 0, ky: 0
    };
    this.players.set(id, p);
    return p;
  }

  addBot() {
    const roles = Object.keys(classes);
    const available = roles.sort((a, b) => this.countRole(a) - this.countRole(b));
    const role = available[0];
    const n = this.nextId++;
    const names = { warrior: 'Rook', wizard: 'Cinder', druid: 'Bramble', ranger: 'Wren' };
    const count = this.countRole(role);
    this.add('bot-' + n, { name: names[role] + (count ? ' ' + (count + 1) : ''), role, color: colors[n % colors.length], skin: skins[n % skins.length], race: races[n % races.length] }, true);
  }

  countRole(role) {
    return [...this.players.values()].filter(p => p.role === role).length;
  }

  roster() {
    return [...this.players.values()].map(({ id, name, role, race, color, skin, bot, connected }) => ({ id, name, role, race, color, skin, bot, connected }));
  }

  spawn(p, initialIndex) {
    const rivals = [...this.players.values()].filter(other => other !== p && other.connected && other.hp > 0);
    const safety = ([x, y]) => Math.min(...rivals.map(rival => Math.hypot(rival.x - x, rival.y - y)));
    const spawn = SPAWNS[initialIndex] || SPAWNS.reduce((best, next) => safety(next) > safety(best) ? next : best);
    [p.x, p.y] = spawn;
    p.facing = angleTo(p, { x: world.w / 2, y: world.h / 2 });
    p.hp = classes[p.role].hp;
    p.vx = p.vy = p.kx = p.ky = 0;
    p.respawn = p.dashUntil = p.slowed = 0;
    p.shield = this.clock + 1.1;
    p.a = p.s = p.d = this.clock;
    p.hurtAt = -10;
    p.botAt = this.clock + .35;
    p.input = AXES;
    p.pressed.clear();
    p.nextBat = p.bufferBat = 0;
  }

  start() {
    const fighters = [...this.players.values()].filter(p => p.connected);
    if (fighters.length < 2) return false;
    this.phase = 'countdown';
    this.clock = 0;
    this.ends = ROUND + 3;
    this.ember = new Emberball();
    this.projectiles.length = this.zones.length = this.effects.length = this.kills.length = this.winners.length = 0;
    for (const player of this.players.values()) {
      player.score = player.deaths = player.hp = 0;
    }
    fighters.forEach((p, index) => {
      this.spawn(p, index);
      p.shield += 3;
    });
    return true;
  }

  finish() {
    this.phase = 'results';
    const best = Math.max(0, ...[...this.players.values()].map(p => p.score));
    this.winners = [...this.players.values()].filter(p => p.score === best).map(p => p.id);
  }

  hit(source, target, damage, shove = 0, cause) {
    if (this.clock < target.shield || this.clock < target.dashUntil || !target.hp) return false;
    target.hp = Math.max(0, target.hp - damage);
    target.hurtAt = this.clock;
    if (shove) {
      const angle = angleTo(source, target);
      target.kx = Math.cos(angle) * shove;
      target.ky = Math.sin(angle) * shove;
    }
    this.fx('hit', target, source.color, damage);
    if (target.hp === 0) {
      target.respawn = this.clock + 2.6;
      target.deaths++;
      target.vx = target.vy = 0;
      target.pressed.clear();
      source.score++;
      this.kills.push({ name: source.name, victim: target.name, color: source.color, cause });
      if (this.kills.length > 4) this.kills.shift();
      this.fx('ko', target, target.color);
    }
    return true;
  }

  fx(kind, position, color, amount, angle) {
    this.effects.push({ kind, x: Math.round(position.x), y: Math.round(position.y), color, amount, angle, fighter: position.id });
  }

  aim(p, rivals, range) {
    const bias = Math.hypot(p.input.x, p.input.y) > .25;
    let best = Infinity;
    let angle = p.facing;
    for (const rival of rivals) {
      const distance = pointDistance(p, rival);
      if (distance > range) continue;
      const direction = angleTo(p, rival);
      const cost = distance + (bias ? 22 * angleGap(direction, p.facing) : 0);
      if (cost < best) {
        best = cost;
        angle = direction;
      }
    }
    return angle;
  }

  fire(p, type, angle, speed, range, damage) {
    this.projectiles.push({
      id: ++this.nextId, owner: p, type, angle, damage, speed, range, hit: new Set(),
      x: p.x + 18 * Math.cos(angle), y: p.y + 18 * Math.sin(angle)
    });
  }

  cast(p, action, rivals) {
    const role = classes[p.role];
    if (action === 'd') {
      if (this.clock < p.d) return;
      p.d = this.clock + dash[2];
      p.dashUntil = this.clock + .19;
      p.dashAngle = Math.hypot(p.input.x, p.input.y) > .1 ? Math.atan2(p.input.y, p.input.x) : p.facing;
      p.facing = p.dashAngle;
      this.fx('dash', p, p.color, 62, p.facing);
      return;
    }
    if (this.clock < p[action] || this.clock < p.dashUntil) return;
    const basic = action === 'a';
    p[action] = this.clock + (basic ? role.attack[2] : role.skill[2]);
    const angle = this.aim(p, rivals, p.role === 'warrior' ? 108 : p.role === 'ranger' ? 460 : 360);
    p.facing = angle;
    this.fx('cast', p, p.color, basic ? 0 : 1, angle);
    if (p.role === 'warrior') {
      this.fx(basic ? 'slash' : 'quake', p, p.color, basic ? 81 : 119, angle);
      for (const rival of rivals) {
        if (pointDistance(p, rival) <= (basic ? 86 : 125) &&
          (!basic || angleGap(angleTo(p, rival), angle) <= 1.14)) {
          this.hit(p, rival, basic ? 25 : 38, basic ? 105 : 275);
        }
      }
      return;
    }
    if (basic) {
      if (p.role === 'wizard') this.fire(p, 'spark', angle, 570, 360, 22);
      if (p.role === 'druid') this.fire(p, 'thorn', angle, 545, 318, 19);
      if (p.role === 'ranger') this.fire(p, 'arrow', angle, 725, 426, 17);
      return;
    }
    if (p.role === 'ranger') {
      for (let i = -2; i <= 2; i++) this.fire(p, 'arrow', angle + i * .145, 665, 435, 14);
      this.fx('volley', p, p.color, 110, angle);
      return;
    }
    const meteor = p.role === 'wizard';
    const focus = rivals.filter(r => pointDistance(p, r) < 335).sort((a, b) => pointDistance(p, a) - pointDistance(p, b))[0];
    const target = meteor && focus ? { x: focus.x + focus.vx * .24, y: focus.y + focus.vy * .24 } : {
      x: p.x + Math.cos(angle) * (meteor ? 175 : 36), y: p.y + Math.sin(angle) * (meteor ? 175 : 36)
    };
    const radius = meteor ? 97 : 107;
    const duration = meteor ? .62 : .34;
    const zone = {
      id: ++this.nextId, owner: p, kind: meteor ? 'meteor' : 'bloom', radius,
      x: clamp(target.x, 62, world.w - 62), y: clamp(target.y, 62, world.h - 62),
      at: this.clock + duration, duration
    };
    this.zones.push(zone);
    if (!meteor) {
      const amount = Math.min(27, role.hp - p.hp);
      p.hp += amount;
      if (amount > 0) this.fx('heal', p, '#a3f5b8', amount);
    }
  }

  driveBot(p, rivals) {
    const target = rivals.reduce((best, rival) => !best || pointDistance(p, rival) < pointDistance(p, best) ? rival : best, null);
    if (!target) {
      p.input = AXES;
      return;
    }
    const near = pointDistance(p, target);
    const ball = this.ember;
    const orbDistance = pointDistance(p, ball);
    const melee = p.role === 'warrior';
    const angle = angleTo(p, target);
    const comfy = melee ? 54 : p.role === 'druid' ? 145 : 205;
    const drift = Math.cos(this.clock * 1.4 + p.id.length * p.y * .005) > 0 ? 1 : -1;
    let steer = near > comfy + 35 ? angle + drift * .37 : near < comfy - 32 ? angle + Math.PI - drift * .38 : angle + drift * 1.15;
    if (ball.active && !ball.owner && orbDistance < Math.min(235, near * 1.55)) steer = angleTo(p, ball);
    for (const [x, y, radius] of pillars) {
      const away = Math.hypot(p.x - x, p.y - y);
      if (away < radius + 48 && angleGap(steer, Math.atan2(y - p.y, x - p.x)) < 1.05) steer += drift * 1.15;
    }
    p.input = { x: Math.cos(steer) * .87, y: Math.sin(steer) * .87 };
    if (this.clock < p.botAt) return;
    p.botAt = this.clock + .15 + Math.random() * .16;
    if ((ball.active && ball.owner !== p && orbDistance < 129) || near < (melee ? 79 : 340)) p.pressed.add('a');
    if (near < (melee ? 115 : p.role === 'druid' ? 125 : 330) && Math.random() < .64) p.pressed.add('s');
    if ((near > 220 && melee || near < 75 && !melee) && Math.random() < .3) p.pressed.add('d');
  }

  step(dt) {
    this.clock += dt;
    if (this.phase === 'countdown' && this.clock >= 3) this.phase = 'playing';
    if (this.phase !== 'playing') return;
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      if (!p.hp) {
        if (this.clock < p.respawn) continue;
        this.spawn(p);
        this.fx('heal', p, p.color);
      }
      const rivals = [...this.players.values()].filter(rival => rival !== p && rival.connected && rival.hp);
      if (p.bot) this.driveBot(p, rivals);
      const { x, y } = p.input;
      if (Math.hypot(x, y) > .08) p.facing = Math.atan2(y, x);
      const tapping = p.pressed.has('a');
      if (tapping && this.ember.active) p.bufferBat = this.clock + .135;
      const batted = p.bufferBat >= this.clock && this.ember.bat(this, p, rivals);
      if (batted) p.bufferBat = 0;
      if (p.pressed.has('d') && !batted) this.cast(p, 'd', rivals);
      if (p.pressed.has('s')) this.cast(p, 's', rivals);
      if (!batted && (tapping || p.input.attack)) this.cast(p, 'a', rivals);
      p.pressed.clear();
      const oldX = p.x;
      const oldY = p.y;
      const speed = classes[p.role].speed * (this.clock < p.slowed ? .47 : 1);
      const dodging = this.clock < p.dashUntil;
      move(p, ((dodging ? Math.cos(p.dashAngle) * 570 : x * speed) + p.kx) * dt,
        ((dodging ? Math.sin(p.dashAngle) * 570 : y * speed) + p.ky) * dt);
      p.kx *= .8;
      p.ky *= .8;
      p.vx = (p.x - oldX) / dt;
      p.vy = (p.y - oldY) / dt;
    }
    this.projectiles = this.projectiles.filter(shot => {
      const travel = shot.speed * dt;
      shot.x += Math.cos(shot.angle) * travel;
      shot.y += Math.sin(shot.angle) * travel;
      shot.range -= travel;
      if (shot.range <= 0 || shot.x < 49 || shot.x > world.w - 49 || shot.y < 49 || shot.y > world.h - 49 ||
        pillars.some(([x, y, radius]) => Math.hypot(shot.x - x, shot.y - y) < radius)) return false;
      for (const p of this.players.values()) {
        if (p === shot.owner || !p.connected || !p.hp || shot.hit.has(p.id) || pointDistance(shot, p) > 23) continue;
        if (this.hit(shot.owner, p, shot.damage)) {
          shot.hit.add(p.id);
          if (shot.type !== 'thorn') return false;
        }
      }
      return true;
    });
    this.zones = this.zones.filter(zone => {
      if (this.clock < zone.at) return true;
      const meteor = zone.kind === 'meteor';
      this.fx(meteor ? 'meteor' : 'bloom', zone, zone.owner.color, zone.radius);
      for (const target of this.players.values()) {
        if (target === zone.owner || !target.connected || !target.hp || pointDistance(zone, target) > zone.radius) continue;
        if (this.hit(zone.owner, target, meteor ? 52 : 29, meteor ? 185 : 30) && !meteor) target.slowed = this.clock + 1.5;
      }
      return false;
    });
    this.ember.step(this, dt);
    if (this.clock >= this.ends || [...this.players.values()].some(p => p.score >= TARGET_SCORE)) this.finish();
  }

  snapshot() {
    const integer = n => Math.round(n);
    const left = n => Math.max(0, integer((n - this.clock) * 1000));
    return {
      phase: this.phase, t: integer(this.clock * 1000), left: left(this.ends), winners: this.winners, kills: this.kills,
      fighters: [...this.players.values()].filter(p => p.connected || this.phase === 'results').map(p => ({
        id: p.id, x: integer(p.x), y: integer(p.y), vx: integer(p.vx), vy: integer(p.vy), f: Math.round(p.facing * 100) / 100,
        hp: p.hp, score: p.score, deaths: p.deaths, respawn: left(p.respawn), ward: left(p.shield), slow: left(p.slowed),
        bat: this.ember.canBat(p, this.clock) && !(this.clock < p.dashUntil) && p.hp > 0,
        a: left(p.a), s: left(p.s), d: left(p.d), dash: left(p.dashUntil), hit: this.clock - p.hurtAt < .115
      })),
      ember: this.ember.snapshot(this.clock),
      shots: this.projectiles.map(s => [s.id, integer(s.x), integer(s.y), s.type, s.angle, s.owner.color, s.speed]),
      zones: this.zones.map(z => [z.id, integer(z.x), integer(z.y), z.kind, z.radius, left(z.at), z.duration * 1000]),
      effects: this.effects.splice(0)
    };
  }
}
module.exports = Match;
