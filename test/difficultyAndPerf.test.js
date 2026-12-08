const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING AI DIFFICULTY & MOBILE PERFORMANCE TESTS ---');

// 1. Test Difficulty Configuration and Toggling
console.log('1. Testing Difficulty Setting & Snapshots...');
const room = new GeoRoom('DIFF', 'host-1');
assert.strictEqual(room.difficulty, 'normal', 'Default difficulty must be normal');

// Snapshot includes difficulty
const hostSnap = room.getHostSnapshot();
assert.strictEqual(hostSnap.difficulty, 'normal', 'Host snapshot must contain difficulty');

// Setting valid difficulties
assert.strictEqual(room.setDifficulty('casual'), true);
assert.strictEqual(room.difficulty, 'casual');

assert.strictEqual(room.setDifficulty('expert'), true);
assert.strictEqual(room.difficulty, 'expert');

// Setting invalid difficulty rejected
assert.strictEqual(room.setDifficulty('insane_mode'), false);
assert.strictEqual(room.difficulty, 'expert');

// 2. Test Casual AI Restrictions
console.log('2. Testing Casual AI Behavior & Upgrade Caps...');
room.setDifficulty('casual');
const p1 = room.addPlayer('player_1', 'Commander');
room.addAIBot();
room.startGame();

const casualBot = Array.from(room.aiBots.values())[0];
assert.ok(casualBot, 'Casual bot exists');

// Give bot plenty of energy
casualBot.energy = 5000;
const botNodes = room.nodes.filter(n => n.owner === casualBot.id);
botNodes.forEach(n => n.garrison = 20);

// Run bot upgrade handling multiple times
for (let i = 0; i < 20; i++) {
  room.handleBotUpgrades(casualBot, botNodes);
}

// In casual mode:
// maxProdUpgrade: 2, maxSpeedUpgrade: 2, maxFortifyUpgrade: 1, blitzAllowed: false
assert.ok(casualBot.upgrades.production <= 2, `Casual prod upgrade must not exceed 2 (got ${casualBot.upgrades.production})`);
assert.ok(casualBot.upgrades.speed <= 2, `Casual speed upgrade must not exceed 2 (got ${casualBot.upgrades.speed})`);
assert.ok(casualBot.upgrades.fortify <= 1, `Casual fortify upgrade must not exceed 1 (got ${casualBot.upgrades.fortify})`);
assert.strictEqual(casualBot.blitzTimer, 0, 'Casual bot must not activate blitz');
console.log(`✓ Casual bot upgrades capped: Prod T${casualBot.upgrades.production}, Speed T${casualBot.upgrades.speed}, Fort T${casualBot.upgrades.fortify}, Blitz: Disabled.`);

// 3. Test Expert AI Capabilities
console.log('3. Testing Expert AI Capabilities & High-Tier Tech...');
const expertRoom = new GeoRoom('EXPERT', 'host-2');
expertRoom.setDifficulty('expert');
expertRoom.addPlayer('p_expert', 'Commander');
expertRoom.addAIBot();
expertRoom.startGame();

const expertBot = Array.from(expertRoom.aiBots.values())[0];
expertBot.energy = 5000;
const expertNodes = expertRoom.nodes.filter(n => n.owner === expertBot.id);
expertNodes.forEach(n => n.garrison = 30);

for (let i = 0; i < 30; i++) {
  expertRoom.handleBotUpgrades(expertBot, expertNodes);
}

assert.ok(expertBot.upgrades.production >= 3, `Expert prod upgrade should reach T3+ (got ${expertBot.upgrades.production})`);
assert.ok(expertBot.blitzTimer > 0 || expertBot.blitzCooldown > 0, 'Expert bot must trigger blitz when energy is high');
console.log(`✓ Expert bot unleashed tech: Prod T${expertBot.upgrades.production}, Blitz Active/Used: ${expertBot.blitzTimer > 0 || expertBot.blitzCooldown > 0}.`);

// 4. Test Mobile Bandwidth Optimization & Static Geometry Caching
console.log('4. Testing Mobile Bandwidth Optimization & Geometry Caching...');
const perfRoom = new GeoRoom('PERF', 'host-3');
perfRoom.addPlayer('player_mobile', 'Mobile Pilot');
perfRoom.startGame();

// At game start (gameTime = 0 < 2.5), static geometry is sent
perfRoom.gameTime = 0.5;
const initialSnap = perfRoom.getPlayerSnapshot('player_mobile');
assert.ok(initialSnap.nodes[0].polygon && initialSnap.nodes[0].polygon.length >= 3, 'Initial snapshot must include polygon');
assert.ok(initialSnap.connections && initialSnap.connections.length > 0, 'Initial snapshot must include connections');
const initialJson = JSON.stringify(initialSnap);
const initialBytes = Buffer.byteLength(initialJson, 'utf8');

// Later during match (gameTime = 5.0 >= 2.5), static geometry is omitted
perfRoom.gameTime = 5.0;
const runningSnap = perfRoom.getPlayerSnapshot('player_mobile');
assert.strictEqual(runningSnap.nodes[0].polygon, undefined, 'Running snapshot must omit static polygon');
assert.strictEqual(runningSnap.connections, undefined, 'Running snapshot must omit static connections');
const runningJson = JSON.stringify(runningSnap);
const runningBytes = Buffer.byteLength(runningJson, 'utf8');

const bandwidthSavingsPercent = Math.round((1 - runningBytes / initialBytes) * 100);
console.log(`Initial snapshot size: ${(initialBytes / 1024).toFixed(1)} KB`);
console.log(`Running snapshot size: ${(runningBytes / 1024).toFixed(1)} KB`);
console.log(`✓ Bandwidth payload reduced by ${bandwidthSavingsPercent}%!`);

assert.ok(runningBytes < initialBytes * 0.55, `Running snapshot must be at least 45% smaller than initial snapshot (got ${bandwidthSavingsPercent}% reduction)`);

console.log('----------------------------------------------------');
console.log('ALL AI DIFFICULTY & MOBILE PERFORMANCE TESTS PASSED! ⚡🚀🟢');
console.log('----------------------------------------------------');
