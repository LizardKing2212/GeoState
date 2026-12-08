(() => {
  const { world, pillars, classes, emberRules, clamp, move } = Arena;
  const PI = Math.PI;
  const TAU = PI * 2;
  const image = new Image();
  image.src = '/arena/shrine.webp';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const poly = (c, color, ...points) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
  };
  function oval(c, x, y, rx, ry, color, tilt = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, tilt, 0, TAU);
    c.fillStyle = color;
    c.fill();
  }
  function line(c, color, width, ...points) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.stroke();
  }
  function ring(c, x, y, r, color, w = 2, start = 0, end = TAU) {
    c.beginPath();
    c.arc(x, y, r, start, end);
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  }
  function star(c, x, y, size, color, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    poly(c, color, 0, -size, size * .22, -size * .2, size * .68, 0, size * .22, size * .2,
      0, size, -size * .22, size * .2, -size * .68, 0, -size * .22, -size * .2);
    c.restore();
  }
  function limb(c, color, width, ...points) {
    line(c, '#17151b', width + 3.5, ...points);
    line(c, color, width, ...points);
  }

  function weapon(c, role, color, time, strike) {
    if (role === 'warrior') {
      poly(c, '#151824', -5, 5, -9, -7, -5, -9, -5, -40, 0, -53, 8, -45, 7, -9, 11, -6, 9, -2, 3, -3, 3, 8, -3, 9);
      poly(c, '#e6edf2', -3, -10, -3, -41, 0, -49, 6, -43, 5, -10);
      poly(c, '#879caf', 0, -11, 0, -46, 5, -43, 4, -11);
      line(c, '#fde1a2', 3.5, -6, -6, 8, -6);
      line(c, '#734f44', 4, 0, -4, 0, 7);
      return;
    }
    if (role === 'ranger') {
      c.rotate(.37);
      c.beginPath();
      c.moveTo(-8, -25);
      c.quadraticCurveTo(24, -2, -8, 21);
      c.lineWidth = 7;
      c.strokeStyle = '#152027';
      c.stroke();
      c.lineWidth = 4;
      c.strokeStyle = '#d9a875';
      c.stroke();
      line(c, '#d9e7df', 1.2, -8, -24, -8 - strike * 9, -1, -8, 21);
      line(c, '#fff1b8', 1.7, -11 - strike * 7, 0, 21, 0);
      return;
    }
    const druid = role === 'druid';
    limb(c, druid ? '#ba885d' : '#90718a', 4.8, 0, 13, -4, -6, 1, -34);
    c.save();
    c.translate(1, -38);
    if (druid) {
      poly(c, '#264e46', -3, 3, -10, -4, -5, -13, 1, -7, 8, -15, 11, -6, 6, 2);
      poly(c, '#a9e580', 0, 0, 0, -8, 7, -12, 8, -5);
      poly(c, '#74cf76', -2, 0, -7, -5, -5, -10, 0, -4);
    } else {
      ring(c, 0, -2, 9, '#e4b688', 3.5, -.2, PI * 1.67);
      star(c, 1, -3, 7 + strike * 4 + Math.sin(time * 6), color, time * .8);
      star(c, 1, -3, 4, '#fff4df');
    }
    c.restore();
  }

  function fighter(c, x, y, profile, pose) {
    const { t, phase, speed, face, strike, power, hit, scale = 1 } = pose;
    const { role, race, color, skin } = profile;
    const warrior = role === 'warrior';
    const wizard = role === 'wizard';
    const druid = role === 'druid';
    const ranger = role === 'ranger';
    const stride = Math.sin(phase) * clamp(speed / 175, 0, 1);
    const lift = Math.abs(stride) * 4 + Math.sin(t * 3) * 1.35;
    const flutter = Math.sin(t * 5 + phase * .23) * (2.2 + Math.abs(stride) * 4);
    const dark = '#181721';
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    oval(c, 0, 0, 24, 9, '#080d10a0');
    c.scale(Math.cos(face) < -.04 ? -1 : 1, 1);
    c.translate(strike * 7, -lift);
    c.rotate(stride * .055 + strike * .11);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    c.beginPath();
    c.moveTo(4, -45);
    c.quadraticCurveTo(-13, -36, -26 + flutter, -7);
    c.quadraticCurveTo(-14 + flutter, -6, -8, -11);
    c.lineTo(7, -28);
    c.closePath();
    c.fillStyle = dark;
    c.fill();
    poly(c, color + 'aa', 3, -41, -8, -38, -23 + flutter, -10, -13 + flutter, -12, -6, -16);
    line(c, '#efd4a05c', 1.6, -23 + flutter, -10, -13 + flutter, -12, -7, -19);

    const foot1 = -7 - stride * 12;
    const foot2 = 8 + stride * 12;
    limb(c, '#343044', warrior ? 9 : 7, -6, -24, -6 - stride * 5, -12, foot1, -2 - Math.max(0, stride * 5));
    limb(c, warrior ? '#6e727d' : '#515065', warrior ? 9 : 8, 5, -23, 6 + stride * 5, -12, foot2, -2 + Math.min(0, stride * 5));
    line(c, '#222332', 5, foot1 - 1, -1 - Math.max(0, stride * 5), foot1 + 5, -1 - Math.max(0, stride * 5));
    line(c, '#222332', 5, foot2, -1 + Math.min(0, stride * 5), foot2 + 5, -1 + Math.min(0, stride * 5));
    if (wizard || druid) {
      poly(c, dark, -10, -40, 11, -39, 16 + stride * 2, -9, 4, -5, -17 - flutter * .5, -10);
      poly(c, color + 'ae', -7, -37, 8, -37, 13 + stride * 2, -12, 4, -9, -13 - flutter * .5, -12);
      poly(c, '#343044', 0, -33, 8, -35, 11, -14, 4, -11);
      line(c, '#edca9faa', 1.5, -12 - flutter * .5, -12, 4, -9, 12 + stride * 2, -12);
    }
    limb(c, color + 'ba', 7, -8, -37, -14 - stride * 2, -29, -14 - stride * 3, -25);
    poly(c, dark, -9, -45, 9, -43, 15, -36, 9, -24, -8, -24, -13, -35);
    poly(c, warrior ? '#777885' : color, -8, -41, 9, -40, 11, -35, 6, -27, -7, -27, -10, -36);
    poly(c, warrior ? '#a8a5a9' : color + 'b8', -8, -41, 9, -39, 6, -35, -3, -33, -10, -36);
    line(c, '#382e36', 4, -7, -27, 7, -27);
    oval(c, 4, -27, 2, 2, '#f4d394');
    if (warrior) {
      poly(c, dark, -13, -40, -8, -47, 2, -47, 6, -37, 0, -32, -10, -34);
      poly(c, color, -10, -40, -7, -44, 0, -44, 3, -38, 0, -35, -8, -36);
      line(c, '#fce1b2', 1.5, -8, -40, -6, -43, 0, -42);
    }
    if (druid || ranger) {
      for (let i = 0; i < 3; i++) poly(c, i % 2 ? '#bfda8d' : '#446554', -12 + i * 7, -42, -7 + i * 7, -46, -3 + i * 7, -41, -7 + i * 7, -34);
    }

    const headX = 3 + strike * 2;
    const headY = -53;
    oval(c, headX, headY, 12, 12, dark);
    if (race !== 'Human') {
      poly(c, '#493638', headX - 7, -56, headX - 21, race === 'Fae' ? -69 : -62, headX - 15, -51, headX - 8, -49);
      poly(c, skin, headX - 8, -55, headX - 18, race === 'Fae' ? -65 : -60, headX - 13, -52);
    }
    oval(c, headX + 1, headY, 9.7, 10, skin);
    poly(c, skin, headX + 7, -56, headX + 13, -51, headX + 7, -49);
    oval(c, headX + 6, -54, 1.45, 1.72, '#28222e');
    oval(c, headX + 6.5, -54.55, .55, .55, '#fcf9eb');
    line(c, '#6f444a', 1.1, headX + 6, -48, headX + 8, -48.6);
    const hair = race === 'Human' ? '#633f31' : race === 'Elf' ? '#ded393' : '#b48bbd';
    if (wizard) {
      poly(c, dark, -21, -60, -10, -65, -5, -75, 2, -83, 14, -66, 21, -63, 11, -58, -7, -58);
      poly(c, color, -18, -61, -9, -63, -3, -75, 2, -79, 12, -65, 18, -63, 9, -61, -6, -60);
      line(c, '#ffdda6', 2, -8, -64, 11, -65);
      poly(c, '#eadfd1', -4, -52, -1, -45, 6, -43, -2, -38, -8, -46);
    } else if (warrior) {
      poly(c, dark, -10, -49, -9, -64, 0, -69, 10, -66, 16, -58, 8, -56, 1, -56, -2, -46, -8, -45);
      poly(c, '#818a9b', -8, -50, -6, -63, 0, -66, 8, -64, 13, -59, 2, -59, -2, -52);
      line(c, color, 3, -3, -65, 1, -68, 7, -67);
    } else {
      poly(c, hair, headX - 11, -54, headX - 9, -63, headX, -66, headX + 9, -62, headX + 10, -57, headX + 1, -60, headX - 3, -53, headX - 5, -46, headX - 11, -44);
      if (druid) {
        limb(c, '#d1ac75', 2, -5, -63, -11, -72, -12, -80);
        line(c, '#d1ac75', 1.9, -11, -72, -18, -77, -19, -82);
        limb(c, '#d1ac75', 2, 8, -64, 10, -73, 14, -79);
        line(c, '#d1ac75', 1.9, 10, -73, 18, -75, 20, -81);
        oval(c, 2, -65, 5, 2.5, '#8cdf9f', -.26);
      } else {
        poly(c, '#273c49', -10, -51, -11, -59, -9, -63, 0, -69, 10, -64, 14, -57, 5, -60, -3, -56, -6, -49);
        line(c, color, 1.7, -8, -60, 0, -65, 9, -63);
      }
    }
    if (race === 'Fae') star(c, -7, -50, 4.5, '#ffc5ef', .32);
    const handX = 17 + strike * 12 + stride * 2;
    const handY = -31 - power * 10 - strike * 6;
    limb(c, warrior ? '#92919d' : color, warrior ? 8 : 7, 8, -37, 12, -30, handX, handY);
    oval(c, handX, handY, 4, 3.8, skin);
    c.save();
    c.translate(handX + 2, handY);
    c.rotate(warrior ? -.22 + strike * 1.7 : .24 + strike * .39);
    weapon(c, role, color, t, strike);
    c.restore();
    if (hit) {
      c.globalAlpha *= .62;
      star(c, 6, -35, 10, '#fff0cf', .3);
    }
    c.restore();
  }

  function prepareMap() {
    const c = document.createElement('canvas');
    c.width = world.w;
    c.height = world.h;
    const g = c.getContext('2d', { alpha: false });
    g.fillStyle = '#1e4144';
    g.fillRect(0, 0, c.width, c.height);
    if (image.naturalWidth) g.drawImage(image, 0, 0, c.width, c.height);
    g.strokeStyle = '#d8c69649';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(world.inset, world.top, world.w - world.inset * 2, world.h - world.inset - world.top, 11);
    g.stroke();
    return c;
  }

  function pillar(c, x, y, t) {
    oval(c, x + 5, y + 5, 37, 23, '#071214a9');
    oval(c, x, y + 6, 31, 19, '#243538');
    oval(c, x, y + 2, 30, 17, '#50615b');
    poly(c, '#162b33', x - 21, y - 18, x + 18, y - 18, x + 17, y + 1, x + 10, y + 7, x - 19, y + 1);
    poly(c, '#3d5555', x - 16, y - 14, x - 7, y - 17, x - 6, y + 3, x - 16, y);
    oval(c, x, y - 19, 23, 12, '#7d8981');
    oval(c, x, y - 18, 18, 8, '#283637');
    const heat = Math.sin(t * 7 + x) * 2;
    oval(c, x, y - 26, 15 + heat, 11 + heat, '#f2ab4835');
    poly(c, '#ec793e', x - 7, y - 19, x - 8, y - 27, x - 4, y - 24, x + heat, y - 41, x + 7, y - 28, x + 5, y - 19);
    poly(c, '#ffdb83', x - 4, y - 19, x - 2, y - 28, x + heat, y - 34, x + 4, y - 23, x + 2, y - 19);
  }

  class View {
    constructor(canvas, getInput) {
      this.canvas = canvas;
      this.c = canvas.getContext('2d', { alpha: false });
      this.getInput = getInput;
      this.reset();
      this.map = prepareMap();
      image.addEventListener('load', () => { this.map = prepareMap(); });
      new ResizeObserver(() => this.resize()).observe(canvas);
    }
    reset() {
      this.state = null;
      this.bodies = new Map();
      this.particles = [];
      this.fx = [];
      this.floaters = [];
      this.follow = null;
      this.shake = 0;
      this.ballPose = null;
      this.ballTrail = [];
      this.last = performance.now();
    }
    resize() {
      const width = this.canvas.clientWidth;
      const height = this.canvas.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(devicePixelRatio || 1, width < 720 ? 1.5 : 1.65);
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    update(state, id, profiles) {
      if (this.state && state.t < this.state.t && state.phase !== 'countdown') return;
      if (!this.state || state.t < this.state.t && state.phase === 'countdown') this.reset();
      this.state = state;
      this.received = performance.now();
      this.id = id;
      for (const p of state.fighters) {
        let b = this.bodies.get(p.id);
        if (!b || !b.target.hp && p.hp) {
          b = { x: p.x, y: p.y, face: p.f, phase: 0, target: p };
          this.bodies.set(p.id, b);
        }
        b.target = p;
        b.profile = profiles.get(p.id);
      }
      const present = new Set(state.fighters.map(p => p.id));
      for (const key of this.bodies.keys()) if (!present.has(key)) this.bodies.delete(key);
      for (const e of state.effects) this.effect(e);
    }
    effect(e) {
      if (e.kind === 'cast') {
        const b = this.bodies.get(e.fighter);
        if (b) {
          b.castAt = this.received;
          b.castFace = e.angle;
          b.power = e.amount;
        }
        return;
      }
      if (['hit', 'heal'].includes(e.kind) && e.amount) this.floaters.push({ ...e, ttl: .65 });
      if (e.kind !== 'hit' && e.kind !== 'heal') this.fx.push({ ...e, age: 0 });
      const ember = e.kind.startsWith('ember');
      if (e.kind === 'emberBounce' || e.kind === 'emberBat') {
        this.ballTrail.push({ x: e.x, y: e.y });
        this.ballPose = { x: e.x, y: e.y };
      }
      if (!reduced) {
        if (e.kind === 'emberBurst') this.shake = e.amount === emberRules.maxHeat ? 10 : 5;
        else if (['meteor', 'quake', 'ko'].includes(e.kind)) this.shake = 6;
      }
      const count = reduced ? 3 : e.kind === 'emberBurst' ? 38 :
        ['meteor', 'quake', 'bloom', 'ko'].includes(e.kind) ? 27 : e.kind === 'emberBat' ? 16 : 9;
      for (let i = 0; i < count && this.particles.length < 230; i++) {
        const angle = Math.random() * TAU;
        const speed = 32 + Math.random() * (ember ? 90 + (e.amount || 0) * 21 : e.amount || 78) * 2.1;
        const ttl = .23 + Math.random() * .42;
        this.particles.push({ x: e.x, y: e.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, ttl, life: ttl,
          size: 1.5 + Math.random() * (count > 10 ? 4.2 : 2.6), color: i % 3 ? e.color : '#fff3bd', angle, leaf: e.kind === 'bloom' });
      }
    }
    draw(now) {
      const { c, canvas, state } = this;
      if (!state || !canvas.clientWidth) return;
      const dt = Math.min(.034, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      const t = now / 1000;
      const lag = Math.min(.11, (now - this.received) / 1000);
      let local;
      for (const [id, b] of this.bodies) {
        const p = b.target;
        if (!p.hp) continue;
        const vx = p.vx;
        const vy = p.vy;
        if (id === this.id) {
          local = b;
          const input = this.getInput();
          const speed = (b.profile ? classes[b.profile.role].speed : 181) * (p.slow ? .47 : 1);
          if (state.phase === 'playing') {
            move(b, dt * (p.dash ? vx : speed * input.x), dt * (p.dash ? vy : speed * input.y));
          }
          const error = Math.hypot(p.x - b.x, p.y - b.y);
          const reconcile = error > 92 ? 1 : 1 - Math.exp(-dt * (error > 30 ? 17 : 4.5));
          b.x += (p.x + vx * (lag + .027) - b.x) * reconcile;
          b.y += (p.y + vy * (lag + .027) - b.y) * reconcile;
          if (Math.hypot(input.x, input.y) > .1) b.face = Math.atan2(input.y, input.x);
          else b.face = p.f;
          b.speed = Math.max(Math.hypot(vx, vy), speed * Math.hypot(input.x, input.y));
        } else {
          const blend = 1 - Math.exp(-dt * 23);
          b.x += (p.x + vx * lag - b.x) * blend;
          b.y += (p.y + vy * lag - b.y) * blend;
          b.face = p.f;
          b.speed = Math.hypot(vx, vy);
        }
        if (state.phase !== 'playing') b.speed = 0;
        b.phase += dt * b.speed * .079;
      }
      const w = canvas.width;
      const h = canvas.height;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#0c1516';
      c.fillRect(0, 0, w, h);
      const portrait = !!this.id && w / h < .94;
      const scale = portrait ? w / Math.min(world.w, Math.max(615, world.h * w / (h * .68))) :
        Math.min(w / world.w, h / world.h);
      let offsetX = (w - world.w * scale) / 2;
      const offsetY = (h - world.h * scale) * (portrait ? .38 : .5);
      if (portrait && local) {
        this.follow ??= local.x;
        this.follow += (local.x - this.follow) * (1 - Math.exp(-dt * 8));
        const center = clamp(this.follow, w / scale / 2, world.w - w / scale / 2);
        offsetX = w / 2 - center * scale;
      }
      const kick = this.shake;
      this.shake = Math.max(0, kick - dt * 41);
      c.setTransform(scale, 0, 0, scale, offsetX + Math.sin(now * .06) * kick, offsetY + Math.cos(now * .043) * kick);
      c.drawImage(this.map, 0, 0);
      if (!reduced) {
        for (let i = 0; i < 22; i++) {
          const x = 58 + (i * 123.17) % 960 + Math.sin(t * .7 + i) * 18;
          const y = 40 + (i * 183.63) % 585 + Math.cos(t * .51 + i * 2) * 21;
          c.globalAlpha = (.53 + Math.sin(t * 2 + i) * .45) * .7;
          oval(c, x, y, 2, 2, '#ffdd92');
        }
        c.globalAlpha = 1;
      }
      if (!state.ember.active) this.paintShrine(state.ember, t, state.phase);
      for (const zone of state.zones) this.telegraph(zone, lag, t);
      const display = [...pillars.map(p => ({ x: p[0], y: p[1] })), ...[...this.bodies.values()].filter(b => b.target.hp && b.profile)];
      display.sort((a, b) => a.y - b.y);
      for (const b of display) {
        if (!b.profile) {
          pillar(c, b.x, b.y, t);
          continue;
        }
        this.paintFighter(b, now);
      }

      for (const shot of state.shots) this.shot(shot, lag, t);
      if (state.ember.active) this.paintBall(state.ember, dt, lag, t, !!local?.target.bat);
      this.fx = this.fx.filter(e => {
        this.paintEffect(e, dt);
        return e.age < .84;
      });
      this.particles = this.particles.filter(p => {
        p.ttl -= dt;
        if (p.ttl <= 0) return false;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += dt * 34;
        c.globalAlpha = p.ttl / p.life;
        if (p.leaf) oval(c, p.x, p.y, p.size, p.size * .44, p.color, p.angle + t * 4);
        else oval(c, p.x, p.y, p.size, p.size, p.color);
        return true;
      });
      c.globalAlpha = 1;
      c.font = 'bold 18px system-ui';
      c.textAlign = 'center';
      this.floaters = this.floaters.filter(e => {
        e.ttl -= dt;
        if (e.ttl <= 0) return false;
        c.globalAlpha = Math.min(1, e.ttl * 4);
        const y = e.y - 47 - (1 - e.ttl / .65) * 43;
        const text = (e.kind === 'heal' ? '+' : '−') + e.amount;
        c.lineWidth = 4;
        c.strokeStyle = '#141723';
        c.strokeText(text, e.x, y);
        c.fillStyle = e.kind === 'heal' ? '#b5f5b0' : '#ffefc8';
        c.fillText(text, e.x, y);
        return true;
      });
      c.globalAlpha = 1;
      if (portrait) this.radar(offsetY - 13);
    }
    paintFighter(b, now) {
      const { c } = this;
      const p = b.target;
      const { profile } = b;
      const self = p.id === this.id;
      const age = (now - (b.castAt ?? -1000)) / 1000;
      const swing = age < .36 ? Math.sin(age / .36 * PI) : 0;
      if (self || p.ward || p.slow) {
        c.save();
        c.translate(b.x, b.y);
        c.scale(1, .51);
        ring(c, 0, 0, 25, p.ward ? '#fff0a9db' : p.slow ? '#84df9ad2' : '#fff7d5bd', 2);
        c.restore();
      }
      if (p.dash && !reduced) {
        c.globalAlpha = .24;
        for (let i = 2; i > 0; i--) fighter(c, b.x - p.vx * i * .034, b.y - p.vy * i * .034, profile, {
          t: now / 1000, phase: b.phase, speed: b.speed, face: b.face, strike: .3, power: 0
        });
        c.globalAlpha = 1;
      }
      fighter(c, b.x, b.y, profile, { t: now / 1000, phase: b.phase, speed: b.speed, face: swing > .1 ? b.castFace : b.face,
        strike: swing, power: swing * (b.power || 0), hit: p.hit });
      const y = b.y - 87;
      const width = 43;
      c.textAlign = 'center';
      c.font = self ? 'bold 16px system-ui' : 'bold 14px system-ui';
      c.lineWidth = 4;
      c.strokeStyle = '#101920';
      c.strokeText(profile.name, b.x, y - 4);
      c.fillStyle = self ? '#fff5cb' : '#f9f1dc';
      c.fillText(profile.name, b.x, y - 4);
      c.fillStyle = '#171d26';
      c.fillRect(b.x - width / 2, y, width, 5);
      c.fillStyle = p.hp > classes[profile.role].hp * .34 ? profile.color : '#ff857b';
      c.fillRect(b.x - width / 2 + 1, y + 1, (width - 2) * p.hp / classes[profile.role].hp, 3);
    }
    telegraph(zone, lag, t) {
      const [, x, y, type, r, left, duration] = zone;
      const c = this.c;
      const progress = clamp(1 - (left - lag * 1000) / duration, 0, 1);
      const color = type === 'meteor' ? '#ffb078' : '#a8e493';
      oval(c, x, y, r, r, color + '3a');
      ring(c, x, y, r, color, 2);
      ring(c, x, y, r - 6, color, 4, -PI / 2, -PI / 2 + TAU * progress);
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * TAU + t * 1.7;
        star(c, x + Math.cos(angle) * (r - 14), y + Math.sin(angle) * (r - 14), 8, color, angle);
      }
    }
    shot(shot, lag, time) {
      const [, x, y, kind, angle, color, speed] = shot;
      const c = this.c;
      c.save();
      c.translate(x + Math.cos(angle) * speed * lag, y + Math.sin(angle) * speed * lag - 16);
      c.rotate(angle);
      if (kind === 'spark') {
        poly(c, color + '66', -37, 0, -10, -7, 7, -7, 11, 0, 6, 7, -10, 7);
        oval(c, 0, 0, 8, 6 + Math.sin(time * 17) * 1.5, color);
        oval(c, 2, 0, 4, 3, '#fff7ca');
      } else {
        line(c, color + '60', 4, -30, 0, -9, 0);
        line(c, '#fff1cc', 2, -16, 0, 8, 0);
        poly(c, color, 13, 0, 2, -5, 3, 0, 2, 5);
        if (kind === 'thorn') oval(c, -4, -3, 6, 2, '#a8ef8e', -.35);
      }
      c.restore();
    }
    paintShrine(ember, t, phase) {
      this.ballPose = null;
      this.ballTrail.length = 0;
      if (phase !== 'playing') return;
      const { c } = this;
      const { x, y, left } = ember;
      const progress = clamp(1 - left / 1600, 0, 1);
      const color = emberRules.colors[0];
      oval(c, x, y, 50, 32, color + '20');
      ring(c, x, y, 43, color + '6d', 2);
      ring(c, x, y, 39, color, 3.5, -PI / 2, -PI / 2 + TAU * progress);
      star(c, x, y, 11 + 12 * progress + Math.sin(t * 4) * 2, color + 'ba', t * .41);
    }
    paintBall(ember, dt, lag, t, canBat) {
      const { c } = this;
      const { radius, reach, colors, maxHeat } = emberRules;
      const trail = this.ballTrail;
      const moving = ember.heat > 0;
      const advance = Math.min(.056, lag);
      const targetX = clamp(ember.x + ember.vx * advance, world.inset + radius, world.w - world.inset - radius);
      const targetY = clamp(ember.y + ember.vy * advance, world.top + radius, world.h - world.inset - radius);
      const pose = this.ballPose ??= { x: targetX, y: targetY };
      const mix = moving ? 1 - Math.exp(-dt * 55) : 1;
      pose.x += (targetX - pose.x) * mix;
      pose.y += (targetY - pose.y) * mix;
      const { x, y } = pose;
      const color = colors[ember.heat];
      const r = radius + ember.heat * 1.6;
      const lift = 12 + (moving || reduced ? 0 : Math.sin(t * 4) * 4);
      if (moving && !reduced) {
        const last = trail.at(-1);
        if (!last || Math.hypot(last.x - x, last.y - y) >= 8) trail.push({ x, y });
        if (trail.length > 12) trail.splice(0, trail.length - 12);
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          const fade = (i / trail.length) ** 1.8;
          c.lineCap = 'round';
          c.globalAlpha = fade * .24;
          line(c, color, (r + 8) * fade, a.x, a.y - lift, b.x, b.y - lift);
          c.globalAlpha = fade * .7;
          line(c, color, (r - 4) * fade, a.x, a.y - lift, b.x, b.y - lift);
        }
        c.globalAlpha = 1;
      }
      oval(c, x, y + 2, r + 4, (r + 4) * .48, '#0b151a90');
      if (canBat || !moving) {
        const pulse = reduced ? 0 : Math.sin(t * 6) * .5 + .5;
        const halo = canBat ? reach : 31;
        ring(c, x, y, halo, (canBat ? '#ffdaa0' : color) + (pulse > .5 ? '8a' : '5b'), 2);
        if (canBat) {
          for (let i = 0; i < 4; i++) {
            const a = i * PI / 2 + PI / 4;
            star(c, x + Math.cos(a) * halo, y + Math.sin(a) * halo, 6, '#ffe2a6', a);
          }
        }
      }
      const yBall = y - lift;
      oval(c, x, yBall, r + 11, r + 11, color + '34');
      oval(c, x, yBall, r + 5, r + 5, color + '7b');
      oval(c, x, yBall, r, r, color);
      ring(c, x, yBall, r - 2, '#fff0d3', 2, t * 6, t * 6 + PI * 1.18);
      star(c, x + 1, yBall - 2, r * .72, '#fff6d7', (reduced ? 0 : t) * (5 + ember.heat * 1.8));
      if (ember.heat === maxHeat) {
        ring(c, x, yBall, r + 12, '#ffe5ecba', 3, t * 5, t * 5 + PI * .56);
        ring(c, x, yBall, r + 12, '#ffe5ecba', 3, t * 5 + PI, t * 5 + PI * 1.56);
      }
    }
    paintEffect(e, dt) {
      const c = this.c;
      e.age += dt;
      const max = e.kind === 'slash' ? .23 : .61;
      const p = e.age / max;
      if (p >= 1) return;
      c.save();
      c.translate(e.x, e.y);
      c.globalAlpha = (1 - p) * .95;
      if (e.kind === 'emberBurst' || e.kind === 'emberBat' || e.kind === 'emberBounce' || e.kind === 'emberReady') {
        const burst = e.kind === 'emberBurst';
        const maxRadius = burst ? e.amount === emberRules.maxHeat ? 101 : 61 : e.kind === 'emberReady' ? 56 : 37;
        const age = clamp(p * (burst ? 1.35 : 1.95), 0, 1);
        const r = maxRadius * (.24 + age * .76);
        c.globalAlpha = Math.max(0, 1 - age);
        ring(c, 0, 0, r, e.color, 1 + (1 - age) * (burst ? 13 : 6));
        ring(c, 0, 0, r * .76, '#fff2c8', 2.3);
        if (burst) {
          oval(c, 0, 0, r * .82, r * .82, e.color + '43');
          const points = e.amount === emberRules.maxHeat ? 9 : 5;
          for (let i = 0; i < points; i++) {
            const angle = i * TAU / points + age * .22;
            star(c, Math.cos(angle) * r * 1.17, Math.sin(angle) * r * 1.17, 12 * (1 - age), '#fff5cc', angle + PI / 2);
          }
        }
      } else if (e.kind === 'slash' || e.kind === 'volley') {
        c.rotate(e.angle);
        const radius = e.amount * (.42 + p * .48);
        const spread = e.kind === 'slash' ? 1.03 : .35;
        ring(c, 0, -7, radius, e.color, 13 * (1 - p) + 2, -spread, spread);
        ring(c, 0, -7, radius + 4, '#fff5d4', 3.5, -spread * .84, spread * .88);
      } else if (e.kind === 'meteor') {
        const trail = Math.max(55, 270 * (1 - p));
        poly(c, '#ff965e80', -21, -6, 8, 9, 39, -11, 116, -trail, 73, -trail);
        poly(c, '#fff0a2', -4, -2, 20, -7, 99, -trail, 84, -trail);
        ring(c, 0, 0, e.amount * (.36 + p * .68), '#ffb16f', 12 * (1 - p));
        ring(c, 0, 0, e.amount * (.2 + p * .56), '#ffe6a1', 4);
      } else if (e.kind === 'bloom') {
        ring(c, 0, 0, e.amount * (.32 + p * .68), e.color, 4);
        for (let i = 0; i < 11; i++) {
          const a = i * TAU / 11 + p * .24;
          const r = e.amount * (.38 + p * .45);
          oval(c, Math.cos(a) * r, Math.sin(a) * r, 14, 4, i % 3 ? '#89db94' : '#edf6a7', a + .46);
        }
      } else if (e.kind === 'quake' || e.kind === 'ko') {
        const r = (e.amount || 72) * (.26 + p * .74);
        ring(c, 0, 0, r, e.color, 8 * (1 - p) + 1);
        ring(c, 0, 0, r * .83, '#fff0c3', 2.5);
        for (let i = 0; i < 8; i++) {
          const a = i * TAU / 8;
          line(c, e.color, 3, Math.cos(a) * r * .38, Math.sin(a) * r * .38,
            Math.cos(a + .05) * r * .73, Math.sin(a + .05) * r * .73, Math.cos(a) * r, Math.sin(a) * r);
        }
      } else if (e.kind === 'dash') {
        ring(c, 0, 0, 12 + p * 27, e.color, 3);
      }
      c.restore();
    }
    radar(y) {
      const { c, canvas } = this;
      const scale = (canvas.width / canvas.clientWidth);
      c.setTransform(scale, 0, 0, scale, 0, 0);
      const x = 13;
      const row = Math.max(119, y / scale - 42);
      c.fillStyle = '#132827df';
      c.strokeStyle = '#8f9b7c';
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(x, row, 74, 46, 5);
      c.fill();
      c.stroke();
      for (const b of this.bodies.values()) {
        if (!b.target.hp || !b.profile) continue;
        const r = b.target.id === this.id ? 3.4 : 2.5;
        oval(c, x + 4 + ((b.x / world.w) * 66), row + 4 + ((b.y / world.h) * 38), r, r,
          b.target.id === this.id ? '#fff5d9' : b.profile.color);
      }
      const { ember } = this.state;
      if (ember.active) star(c, x + 4 + (ember.x / world.w) * 66, row + 4 + (ember.y / world.h) * 38, 5.2,
        emberRules.colors[ember.heat], PI / 2);
    }
  }

  Arena.View = View;
  Arena.preview = (canvas, profile, time) => {
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    const t = time / 1000;
    c.save();
    c.translate(225, 245);
    c.scale(1, .33);
    ring(c, 0, 0, 103, '#e3b47677', 2.5);
    ring(c, 0, 0, 87, '#e3b4763a', 1.2);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + t * .16;
      star(c, Math.cos(a) * 95, Math.sin(a) * 95, 9.5, '#f6cf9073', a);
    }
    c.restore();
    const strike = reduced ? 0 : Math.max(0, Math.sin(t * 1.9)) ** 11 * .92;
    fighter(c, 223, 241, profile, { t: reduced ? 0 : t, phase: 0, speed: 0, face: .35, strike, power: strike, scale: 2.7 });
  };
})();
