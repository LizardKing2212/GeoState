const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('Testing Hellfire Barrage ("Fire Rain") Feature...');

// 1. Setup Room with 2 Players
const room = new GeoRoom('HELLFIRE1', 'host_socket');
room.addPlayer('human_1', 'Commander Alpha');
room.addPlayer('human_2', 'Commander Beta');
room.startGame();

const p1 = room.getFaction('human_1');
const p2 = room.getFaction('human_2');

// Eliminate human_1 so they unlock phantom rogue abilities
room.nodes.forEach(n => {
  if (n.owner === 'human_1') n.owner = 'human_2';
});
p1.isEliminated = true;
p1.spite = 1000; // Plenty of spite to test 8 orbital casts
p1.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

assert.strictEqual(p1.orbitalCastCount, 0, 'Orbital cast count should start at 0');

// 2. Test 5 Orbital Laser Casts
for (let i = 1; i <= 5; i++) {
  p1.phantomCooldowns.orbital = 0; // Reset cooldown for test
  const success = room.castPhantomOrbital('human_1', 1200, 675, null);
  assert.strictEqual(success, true, `Orbital strike ${i} must succeed`);
  assert.strictEqual(p1.orbitalCastCount, i, `Orbital cast count should be ${i}`);
}
console.log('✓ 5 Orbital Laser casts successfully tracked on eliminated player');

// 3. Test Snapshot reports fireRainUnlocked
const playerSnap = room.getPlayerSnapshot('human_1');
assert.strictEqual(playerSnap.orbitalCastCount, 5, 'Player snapshot must report orbitalCastCount=5');
assert.strictEqual(playerSnap.fireRainUnlocked, true, 'Player snapshot must report fireRainUnlocked=true');
assert.strictEqual(playerSnap.fireRainActive, false, 'Player snapshot must report fireRainActive=false before activation');
console.log('✓ Player snapshot correctly reports Hellfire Barrage unlocked');

// 4. Test Activating Hellfire Barrage ("Fire Rain")
const startSuccess = room.startPhantomFireRain('human_1');
assert.strictEqual(startSuccess, true, 'startPhantomFireRain must return true');
assert.strictEqual(p1.fireRainActive, true, 'fireRainActive must be true');
assert.strictEqual(p1.fireRainTimer, 5.0, 'fireRainTimer must be initialized to 5.0 seconds');
assert.strictEqual(p1.orbitalCastCount, 0, 'orbitalCastCount must reset to 0 after activating Hellfire Barrage');

// Frame events must include fire_rain_start
const startEvent = room.frameEvents.find(e => e.type === 'fire_rain_start');
assert.ok(startEvent, 'fire_rain_start event must be broadcast');
assert.strictEqual(startEvent.factionId, 'human_1');
assert.strictEqual(startEvent.duration, 5.0);
console.log('✓ Hellfire Barrage activation and state transition verified');

// 5. Test Real-Time Painting of Drag Coordinates
room.paintPhantomFireRain('human_1', 850, 420);
assert.strictEqual(p1.fireRainTargetPos.x, 850, 'Painted X coordinate should be 850');
assert.strictEqual(p1.fireRainTargetPos.y, 420, 'Painted Y coordinate should be 420');

// Clamp check
room.paintPhantomFireRain('human_1', -500, 9999);
assert.strictEqual(p1.fireRainTargetPos.x, 60, 'X coordinate must be clamped to min 60');
assert.strictEqual(p1.fireRainTargetPos.y, 1290, 'Y coordinate must be clamped to max 1290');
console.log('✓ Real-time drag coordinate painting and bounds clamping verified');

// 6. Test Missile Generation and Multi-Target Soft Damage
// Place a target enemy node with garrison and wall at (850, 420)
const testNode = room.nodes[0];
testNode.x = 850;
testNode.y = 420;
testNode.owner = 'human_2';
testNode.garrison = 20;
testNode.wallHp = 10;
testNode.walls = [{ fromX: 800, fromY: 400, toX: 900, toY: 440 }];

// Place an enemy troop in corridor near (850, 420)
room.units.push({
  id: 9991,
  ownerId: 'human_2',
  color: '#ff2e63',
  x: 852,
  y: 422,
  vx: 0,
  vy: 0,
  alive: true
});

room.paintPhantomFireRain('human_1', 850, 420);

// Advance 0.5s to generate falling missiles and detonate them
room.frameEvents = [];
room.update(0.5);

assert.ok(room.fireMissiles.length > 0 || room.frameEvents.some(e => e.type === 'fire_missile_detonation'), 'Fire missiles must spawn during active barrage');

// Advance another 0.5s for missiles to crash and detonate
room.update(0.5);

const detonationEvents = room.frameEvents.filter(e => e.type === 'fire_missile_detonation');
assert.ok(detonationEvents.length > 0, 'Detonation events must be generated upon missile impacts');

// Verify enemy unit caught in blast was destroyed
const enemyUnit = room.units.find(u => u.id === 9991);
assert.strictEqual(enemyUnit, undefined, 'Enemy unit in blast radius should have been eliminated');

// Verify soft damage to walls / garrison (not wiped out to 0 instantly like orbital laser)
assert.ok(testNode.wallHp < 10, 'Wall HP should have been chipped by fire missiles');
console.log(`✓ Missile impacts dealt soft damage: Wall HP reduced from 10 to ${testNode.wallHp}`);

// 6B. Test Sector Turning Neutral When Garrison Hits Zero
testNode.wallHp = 0;
testNode.walls = [];
testNode.garrison = 4; // Lower than 1 missile impact (6 damage)
testNode.owner = 'human_2';

// Spawn a missile directly on the node to detonate
room.fireMissiles.push({
  id: 'test_neutralizing_missile',
  casterId: 'human_1',
  casterName: 'Commander Alpha',
  color: '#ff2e63',
  startX: testNode.x,
  startY: testNode.y,
  x: testNode.x,
  y: testNode.y,
  targetX: testNode.x,
  targetY: testNode.y,
  progress: 1, // Ready to detonate on next tick
  duration: 0.42,
  blastRadius: 52
});

room.frameEvents = [];
room.update(0.05);

assert.strictEqual(testNode.garrison, 0, 'Garrison should hit 0');
assert.strictEqual(testNode.owner, null, 'Sector must turn neutral when garrison hits zero');
assert.ok(
  room.frameEvents.some(e => e.type === 'node_neutralized' && e.nodeId === testNode.id),
  'node_neutralized event must be emitted when sector turns neutral'
);
console.log('✓ Sector with zero garrison accurately converted to neutral');

// 7. Test 5-Second Expiration & Reversion to Standard Orbital Laser
// Advance remaining 4.1 seconds so total exceeds 5.0s
room.update(4.2);

assert.strictEqual(p1.fireRainActive, false, 'fireRainActive must be false after 5 seconds');
assert.strictEqual(p1.fireRainTimer, 0, 'fireRainTimer must be 0 after 5 seconds');
assert.strictEqual(p1.orbitalCastCount, 0, 'orbitalCastCount must remain 0 until another 5 orbital lasers are cast');

const snapReverted = room.getPlayerSnapshot('human_1');
assert.strictEqual(snapReverted.fireRainActive, false, 'Snapshot must report fireRainActive=false after 5s');
assert.strictEqual(snapReverted.fireRainUnlocked, false, 'Snapshot must report fireRainUnlocked=false after 5s');
console.log('✓ Hellfire Barrage accurately expires after 5 seconds and screen reverts to standard Orbital Laser');

// 8. Test AI Bot Hellfire Barrage Capability
const botRoom = new GeoRoom('BOTFIRE', 'host_bot');
botRoom.setDifficulty('expert');
botRoom.addPlayer('human_player', 'Human Host');
const { bot } = botRoom.addAIBot();
botRoom.startGame();

bot.isEliminated = true;
bot.spite = 1000;
bot.orbitalCastCount = 5; // Bot earned 5 casts
bot.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
bot.phantomActionCooldown = 0;

botRoom.update(0.5);

assert.strictEqual(bot.fireRainActive, true, 'Expert eliminated bot with 5 orbital casts should trigger Hellfire Barrage');
assert.ok(bot.fireRainTimer > 0, 'Bot fireRainTimer must be active');
assert.ok(bot.fireRainTargetPos !== null, 'Bot must paint target coordinates on enemy sectors');
console.log('✓ AI Bot Hellfire Barrage activation and target painting verified');

console.log('----------------------------------------------------');
console.log('ALL HELLFIRE BARRAGE UNIT TESTS PASSED! 🔥🚀💥');
console.log('----------------------------------------------------');
