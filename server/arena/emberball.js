const { emberRules, world, pillars, clamp } = require('../../shared/arena');

const { radius, reach, maxHeat, colors } = emberRules;
const SPEED = [0, 400, 505, 610, 690];
const DAMAGE = [0, 34, 48, 62, 81];
const HIT_RADIUS = radius + 14;
const HOT_TIME = 4.8;
const RETURN_TIME = 1.55;

class Emberball {
  constructor() {
    this.reset(3.8);
  }

  reset(readyAt) {
    this.active = false;
    this.readyAt = readyAt;
    this.owner = null;
    this.x = world.w / 2;
    this.y = world.h / 2;
    this.vx = 0;
    this.vy = 0;
    this.heat = 0;
  }

  canBat(player, clock) {
    return this.active && clock >= player.nextBat && Math.hypot(player.x - this.x, player.y - this.y) <= reach;
  }

  bat(match, player, rivals) {
    if (!this.canBat(player, match.clock) || match.clock < player.dashUntil) return false;
    const target = rivals.reduce((nearest, rival) => {
      const distance = r => Math.hypot(r.x - this.x, r.y - this.y);
      return !nearest || distance(rival) < distance(nearest) ? rival : nearest;
    }, null);
    const deliberateAim = !player.bot && Math.hypot(player.input.x, player.input.y) > .32;
    let angle = player.facing;
    if (deliberateAim) angle = Math.atan2(player.input.y, player.input.x);
    else if (target) {
      const lead = Math.min(.27, Math.hypot(target.x - this.x, target.y - this.y) / 1700);
      angle = Math.atan2(target.y + target.vy * lead - this.y, target.x + target.vx * lead - this.x);
    }
    if (player !== this.owner) this.heat = Math.min(maxHeat, this.heat + 1);
    this.owner = player;
    this.vx = Math.cos(angle) * SPEED[this.heat];
    this.vy = Math.sin(angle) * SPEED[this.heat];
    this.expires = match.clock + HOT_TIME;
    player.a = Math.max(player.a, match.clock + .32);
    player.nextBat = match.clock + .2;
    player.facing = angle;
    match.fx('cast', player, player.color, 0, angle);
    match.fx('emberBat', this, colors[this.heat], this.heat, angle);
    return true;
  }

  step(match, dt) {
    if (!this.active) {
      if (match.clock < this.readyAt) return;
      this.active = true;
      match.fx('emberReady', this, colors[0]);
    }
    if (!this.owner) return;
    if (match.clock >= this.expires) {
      match.fx('emberFade', this, colors[this.heat]);
      this.reset(match.clock + RETURN_TIME);
      return;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const x = clamp(this.x, world.inset + radius, world.w - world.inset - radius);
    const y = clamp(this.y, world.top + radius, world.h - world.inset - radius);
    let bounce = this.x !== x || this.y !== y;
    if (this.x !== x) this.vx *= -1;
    if (this.y !== y) this.vy *= -1;
    this.x = x;
    this.y = y;
    for (const [px, py, r] of pillars) {
      const dx = this.x - px;
      const dy = this.y - py;
      const d = Math.hypot(dx, dy);
      if (d >= r + radius) continue;
      const speed = SPEED[this.heat];
      const nx = d ? dx / d : -this.vx / speed;
      const ny = d ? dy / d : -this.vy / speed;
      const normalSpeed = this.vx * nx + this.vy * ny;
      this.x = px + nx * (r + radius + .1);
      this.y = py + ny * (r + radius + .1);
      if (normalSpeed >= 0) continue;
      this.vx -= 2 * normalSpeed * nx;
      this.vy -= 2 * normalSpeed * ny;
      bounce = true;
    }
    if (bounce) match.fx('emberBounce', this, colors[this.heat], this.heat, Math.atan2(this.vy, this.vx));

    for (const p of match.players.values()) {
      if (p === this.owner || !p.connected || Math.hypot(p.x - this.x, p.y - this.y) > HIT_RADIUS) continue;
      if (!match.hit(this.owner, p, DAMAGE[this.heat], 0, 'ember')) continue;
      p.kx += this.vx * .31;
      p.ky += this.vy * .31;
      if (this.heat === maxHeat) {
        for (const rival of match.players.values()) {
          if (rival === p || rival === this.owner || !rival.connected || Math.hypot(rival.x - this.x, rival.y - this.y) > 95) continue;
          match.hit(this.owner, rival, 43, 0, 'ember');
        }
      }
      match.fx('emberBurst', this, colors[this.heat], this.heat);
      this.reset(match.clock + RETURN_TIME);
      break;
    }
  }

  snapshot(clock) {
    const left = time => Math.max(0, Math.round((time - clock) * 1000));
    return {
      active: this.active, x: Math.round(this.x), y: Math.round(this.y),
      vx: Math.round(this.vx), vy: Math.round(this.vy), heat: this.heat,
      owner: this.owner?.id, left: left(this.active && this.owner ? this.expires : this.readyAt)
    };
  }
}

module.exports = Emberball;
