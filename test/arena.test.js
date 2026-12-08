const test = require('node:test');
const assert = require('node:assert/strict');
const Match = require('../server/arena/match');
const { move, pillars } = require('../shared/arena');

function fighters() {
  const match = new Match('PLAY');
  const warrior = match.add('a', { name: 'A', role: 'warrior' });
  const wizard = match.add('b', { name: 'B', role: 'wizard', race: 'Fae' });
  assert.ok(match.start());
  match.clock = 5;
  match.phase = 'playing';
  Object.assign(warrior, { x: 300, y: 350, facing: Math.PI });
  Object.assign(wizard, { x: 365, y: 350 });
  return { match, warrior, wizard };
}

test('melee finds nearby targets and respects dodge and cooldown', () => {
  const { match, warrior, wizard } = fighters();
  match.cast(wizard, 'd', [warrior]);
  match.cast(warrior, 'a', [wizard]);
  assert.equal(wizard.hp, 100);
  match.clock += .3;
  match.cast(warrior, 'a', [wizard]);
  assert.equal(wizard.hp, 100);
  match.clock += .4;
  match.cast(warrior, 'a', [wizard]);
  assert.equal(wizard.hp, 75);
  assert.ok(warrior.facing < .01);
});

test('meteor is telegraphed before impact and credits a finishing KO', () => {
  const { match, warrior, wizard } = fighters();
  warrior.hp = 45;
  wizard.score = 4;
  match.cast(wizard, 's', [warrior]);
  const warning = match.snapshot().zones[0];
  assert.equal(warning[3], 'meteor');
  match.step(.4);
  assert.equal(warrior.hp, 45);
  match.step(.24);
  assert.equal(warrior.hp, 0);
  assert.equal(match.phase, 'results');
  assert.deepEqual(match.winners, [wizard.id]);
});

test('knocked-out fighters respawn and a replay resets scores', () => {
  const { match, warrior, wizard } = fighters();
  wizard.hp = 22;
  match.cast(warrior, 'a', [wizard]);
  assert.equal(warrior.score, 1);
  assert.ok(wizard.respawn > match.clock);
  match.step(2.7);
  assert.equal(wizard.hp, 100);
  assert.ok(wizard.shield > match.clock);
  match.finish();
  assert.ok(match.start());
  assert.equal(warrior.score, 0);
  assert.equal(wizard.deaths, 0);
});

test('the druid heals and snares rivals while the ranger fans out five arrows', () => {
  const { match, warrior } = fighters();
  const druid = match.add('c', { role: 'druid' });
  const ranger = match.add('d', { role: 'ranger' });
  Object.assign(druid, { hp: 75, x: 350, y: 350 });
  Object.assign(ranger, { hp: 106, x: 590, y: 555 });
  match.cast(druid, 's', [warrior]);
  assert.equal(druid.hp, 102);
  match.step(.4);
  assert.ok(warrior.slowed > match.clock);
  match.cast(ranger, 's', [warrior]);
  assert.equal(match.projectiles.length, 5);
  assert.equal(new Set(match.projectiles.map(shot => shot.angle)).size, 5);
});

test('characters are stopped at arena boundaries and braziers', () => {
  const [x, y, r] = pillars[0];
  const fighter = { x: x - r - 17, y };
  move(fighter, 12, 0);
  assert.equal(fighter.x, x - r - 14);
  move(fighter, -1000, -1000);
  assert.deepEqual(fighter, { x: 71, y: 112 });
});

test('the Emberball changes direction with a bat, and only a different hitter raises its heat', () => {
  const { match, warrior, wizard } = fighters();
  const ball = match.ember;
  ball.step(match, 1 / 60);
  Object.assign(warrior, { x: ball.x - 45, y: ball.y, input: { x: 0, y: -1 } });
  Object.assign(wizard, { x: ball.x + 50, y: ball.y });
  assert.ok(ball.bat(match, warrior, [wizard]));
  assert.ok(ball.vy < -390);
  assert.equal(ball.heat, 1);
  assert.equal(ball.bat(match, warrior, [wizard]), false);
  match.clock += .5;
  assert.ok(ball.bat(match, warrior, [wizard]));
  assert.equal(ball.heat, 1);
  assert.ok(ball.bat(match, wizard, [warrior]));
  assert.equal(ball.heat, 2);
  assert.ok(ball.vx < -490);
});

test('the Emberball banks off a wall and reflects off a brazier', () => {
  const { match, warrior } = fighters();
  const ball = match.ember;
  Object.assign(ball, { active: true, owner: warrior, heat: 1, expires: 20, x: 986, y: 340, vx: 400, vy: 0 });
  ball.step(match, 1 / 60);
  assert.equal(ball.vx, -400);
  assert.equal(ball.x, 989);
  const [x, y, r] = pillars[0];
  Object.assign(ball, { x: x - r - 16, y, vx: 400, vy: 0 });
  ball.step(match, 1 / 60);
  assert.equal(ball.vx, -400);
  assert.ok(ball.x < x - r - 13);
  assert.equal(match.snapshot().effects.filter(event => event.kind === 'emberBounce').length, 2);
});

test('a buffered tap can counter a fast ember; holding the attack cannot', () => {
  const { match, warrior, wizard } = fighters();
  const ball = match.ember;
  Object.assign(warrior, { input: { x: 0, y: 0, attack: true }, x: 530, y: 340 });
  Object.assign(ball, { active: true, owner: wizard, heat: 3, expires: 20, x: 645, y: 340, vx: -610, vy: 0 });
  for (let i = 0; i < 4; i++) match.step(1 / 60);
  assert.equal(ball.owner, wizard);
  assert.equal(ball.heat, 3);
  ball.x = 648;
  warrior.pressed.add('a');
  for (let i = 0; i < 7; i++) match.step(1 / 60);
  assert.equal(ball.owner, warrior);
  assert.equal(ball.heat, 4);
  assert.ok(ball.vx < 0);
});

test('an overheated ember bursts on a vulnerable target and respawns; dodging avoids the hit', () => {
  const { match, warrior, wizard } = fighters();
  const druid = match.add('c', { role: 'druid' });
  Object.assign(druid, { hp: 121, x: 421, y: 350 });
  const ball = match.ember;
  Object.assign(ball, { active: true, owner: warrior, heat: 4, expires: 20, x: 330, y: 350, vx: 690, vy: 0 });
  wizard.dashUntil = match.clock + .1;
  ball.step(match, 1 / 60);
  assert.equal(wizard.hp, 100);
  assert.equal(ball.active, true);
  wizard.dashUntil = match.clock;
  ball.step(match, 1 / 60);
  assert.equal(wizard.hp, 19);
  assert.equal(druid.hp, 78);
  assert.equal(ball.active, false);
  assert.equal(match.snapshot().ember.heat, 0);
  assert.ok(match.snapshot().ember.left > 0);
  match.clock += 1.6;
  ball.step(match, 1 / 60);
  assert.equal(ball.active, true);
  assert.equal(ball.owner, null);
});
