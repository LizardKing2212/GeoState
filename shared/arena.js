(function (exports) {
  const classes = {
    warrior: {
      name: 'Warrior', title: 'Iron Vanguard', icon: '⚔', color: '#f3aa69', hp: 152, speed: 181,
      attack: ['Cleave', '⚔', .59, 'A wide sword swing that can hit several rivals.'],
      skill: ['Groundbreak', '✷', 5.4, 'A shockwave that damages and shoves nearby rivals.']
    },
    wizard: {
      name: 'Wizard', title: 'Ember Sage', icon: '✦', color: '#c5a0ff', hp: 100, speed: 178,
      attack: ['Spark', '✦', .52, 'Fire a quick arcane bolt toward a nearby rival.'],
      skill: ['Meteor', '☄', 6.3, 'Mark the ground for a delayed meteor strike.']
    },
    druid: {
      name: 'Druid', title: 'Briar Keeper', icon: '❋', color: '#84dfa7', hp: 121, speed: 185,
      attack: ['Thorn', '✸', .58, 'Fire a thorn that passes through rivals.'],
      skill: ['Wildbloom', '❋', 6.6, 'Grow a briar ring that snares rivals and heals you.']
    },
    ranger: {
      name: 'Ranger', title: 'Moon Tracker', icon: '➶', color: '#77d8ef', hp: 106, speed: 199,
      attack: ['Arrow', '➶', .44, 'Loose a fast, long-range arrow.'],
      skill: ['Volley', '⟐', 5.8, 'Fan out five arrows to cover an escape route.']
    }
  };
  const colors = ['#f2a96e', '#c395f8', '#8ee4aa', '#79d9ec', '#f48ca7', '#f1d176'];
  const skins = ['#f5c8a1', '#ca9267', '#8b5339', '#59352f'];
  const races = ['Human', 'Elf', 'Fae'];
  const pillars = [[290, 240, 32], [770, 440, 32], [770, 240, 32], [290, 440, 32]];
  const world = { w: 1060, h: 680, inset: 58, top: 99 };
  const emberRules = { radius: 13, reach: 77, maxHeat: 4, colors: ['#9ee9d4', '#f8be70', '#ff925e', '#ff6679', '#ff95e4'] };
  const dash = ['Dodge', '»', 2.6, 'Burst in your movement direction and briefly avoid damage.'];
  const cleanProfile = (value = {}) => {
    const name = typeof value.name === 'string' ? Array.from(value.name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim()).slice(0, 18).join('') : '';
    return {
      name: name || 'Fighter',
      role: typeof value.role === 'string' && Object.hasOwn(classes, value.role) ? value.role : 'warrior',
      race: races.includes(value.race) ? value.race : races[0],
      color: colors.includes(value.color) ? value.color : colors[0],
      skin: skins.includes(value.skin) ? value.skin : skins[0]
    };
  };
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  function move(body, dx, dy) {
    const inset = world.inset + 13;
    let x = clamp(body.x + dx, inset, world.w - inset);
    let y = clamp(body.y + dy, world.top + 13, world.h - inset);
    for (const [px, py, radius] of pillars) {
      const ox = x - px;
      const oy = y - py;
      const distance = Math.hypot(ox, oy);
      const limit = radius + 14;
      if (distance && distance < limit) {
        x = px + ox * limit / distance;
        y = py + oy * limit / distance;
      }
    }
    body.x = x;
    body.y = y;
  }
  Object.assign(exports, { classes, colors, skins, races, pillars, world, dash, emberRules, cleanProfile, clamp, move });
})(typeof module === 'object' ? module.exports : (window.Arena = {}));
