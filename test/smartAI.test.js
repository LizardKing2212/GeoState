const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');

console.log('--- STARTING SMART RTS AI & POST-ELIMINATION EXPANSION TESTS ---');

const room = new GeoRoom('AI-TEST', 'host-1');
room.addPlayer('human_1', 'Player 1');
room.addAIBot(); // Bot 1
room.addAIBot(); // Bot 2
room.startGame();

const human = room.getFaction('human_1');
const bot1 = Array.from(room.aiBots.values())[0];
const bot2 = Array.from(room.aiBots.values())[1];

assert.ok(bot1 && bot2, 'Should have 2 AI bots');

// 1. TEST POST-ELIMINATION CONTINUATION
console.log('1. Testing Game Stays Active and Bots Expand After Player Elimination...');
// Eliminate the human player
room.nodes.forEach(n => {
  if (n.owner === 'human_1') {
    n.owner = null;
    n.garrison = 8;
  }
});
room.streamJobs = [];
room.gameTime = 5.0;

// Update 1 tick to eliminate human
room.update(0.1);
assert.strictEqual(human.isEliminated, true, 'Human player should be eliminated');
assert.strictEqual(room.state, 'playing', 'Game MUST remain playing after human death so bots can expand and phantoms can sabotage!');

// 2. TEST BOT DECISION MAKING & ACTIVE ATTACK LAUNCHES
console.log('2. Testing Bot Territorial Expansion...');
const initialBot1Nodes = room.nodes.filter(n => n.owner === bot1.id).length;
const initialBot2Nodes = room.nodes.filter(n => n.owner === bot2.id).length;

// Give bot plenty of garrison to expand
room.nodes.filter(n => n.owner === bot1.id).forEach(n => n.garrison = 35);
room.nodes.filter(n => n.owner === bot2.id).forEach(n => n.garrison = 35);
bot1.energy = 250;
bot2.energy = 250;

// Run 25 simulation ticks (~2.5 seconds of game time)
let streamLaunches = 0;
for (let step = 0; step < 25; step++) {
  const countBefore = room.streamJobs.length + room.units.length;
  room.update(0.1);
  const countAfter = room.streamJobs.length + room.units.length;
  if (countAfter > countBefore) {
    streamLaunches++;
  }
}

assert.ok(streamLaunches > 0, `Bots must actively launch attack streams! Recorded ${streamLaunches} launches.`);
console.log(`✓ Bots actively dispatched attacks across sectors (${streamLaunches} attack dispatches recorded).`);

// 3. TEST BOT TECH UPGRADES & TACTICAL OVERDRIVE
console.log('3. Testing Bot Upgrades and Tactical Overdrive...');
assert.ok(
  bot1.upgrades.production > 1 || bot1.upgrades.speed > 1 || bot1.upgrades.fortify > 1 || bot1.blitzTimer > 0,
  `Bot 1 should have invested energy into upgrades or blitz (prod: ${bot1.upgrades.production}, speed: ${bot1.upgrades.speed}, fort: ${bot1.upgrades.fortify})`
);
console.log(`✓ Bot 1 upgraded tech: Prod T${bot1.upgrades.production}, Speed T${bot1.upgrades.speed}, Fort T${bot1.upgrades.fortify}.`);

// 4. TEST MULTI-SECTOR EXPANSION
console.log('4. Testing Distant Node Expansion (No 750px Hard Cutoff)...');
const ownNode = room.nodes.find(n => n.owner === bot1.id);
assert.ok(ownNode, 'Bot 1 should own a node');
const distantNode = room.nodes.find(n => Math.hypot(ownNode.x - n.x, ownNode.y - n.y) > 900);
assert.ok(distantNode, 'Should have nodes > 900px away');
const attackScore = room.scoreAttackTarget(bot1, ownNode, distantNode, room.nodes.filter(n => n.owner === bot1.id));
assert.ok(attackScore > 0, `Distant node must have positive attack score (got ${attackScore.toFixed(1)})`);
console.log(`✓ Distant target (>900px) has positive strategic score: ${attackScore.toFixed(1)}`);

console.log('----------------------------------------------------');
console.log('ALL SMART RTS AI & POST-ELIMINATION EXPANSION TESTS PASSED! 🧠⚡🤖');
console.log('----------------------------------------------------');
