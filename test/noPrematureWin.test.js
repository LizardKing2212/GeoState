const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');

console.log('--- TESTING NO PREMATURE VICTORY BUG FIX ---');

const room = new GeoRoom('PREMATURE-WIN-TEST', 'host-1');
room.addPlayer('human_player', 'Human Commander');
room.addAIBot(); // Bot 1
room.startGame();

const human = room.getFaction('human_player');
const bot = Array.from(room.aiBots.values())[0];

assert.strictEqual(room.state, 'playing', 'Room should be playing');

// 1. Bot sends 35 troops to capture a sector
console.log('1. Simulating bot attack with 35 traveling troops...');
const botNode = room.nodes.find(n => n.owner === bot.id);
assert.ok(botNode, 'Bot should have a starting node');

// Add 35 units belonging to the bot traveling across the map
for (let i = 0; i < 35; i++) {
  room.units.push({
    id: `bot_troop_${i}`,
    ownerId: bot.id,
    color: bot.color,
    x: botNode.x + i * 5,
    y: botNode.y + i * 5,
    vx: 1,
    vy: 0,
    speed: 100,
    targetNodeId: room.nodes[5].id,
    alive: true
  });
}

// Tick game time past 10 seconds
room.gameTime = 12.0;

// Call checkVictory
room.checkVictory();

assert.strictEqual(
  room.state,
  'playing',
  'CRITICAL: Game MUST NOT end just because bot has traveling troops or grabbed 1 sector!'
);
assert.strictEqual(room.winner, null, 'Winner should be null');
console.log('✓ Bot with 35 traveling troops and 1 sector DID NOT prematurely trigger victory!');

// 2. Bot captures a second sector
console.log('2. Simulating bot capturing a second sector...');
const neutralNode = room.nodes.find(n => !n.owner);
neutralNode.owner = bot.id;

room.checkVictory();
assert.strictEqual(room.state, 'playing', 'Game must still be playing with 2 sectors owned');
assert.strictEqual(room.winner, null, 'Winner must still be null');
console.log('✓ Bot owning 2 sectors out of 30 DID NOT prematurely trigger victory!');

// 3. Opponent is eliminated (only 1 faction remains with active forces)
console.log('3. Simulating opponent elimination (only 1 faction left with active forces)...');
room.nodes.filter(n => n.owner === human.id).forEach(n => {
  n.owner = null;
});
human.isEliminated = true;
room.units = [];
room.streamJobs = [];

room.checkVictory();
assert.strictEqual(
  room.state,
  'game_over',
  'Game MUST end when all other players and AI are eliminated! Neutral zones do not count as a faction.'
);
assert.ok(room.winner && room.winner.id === bot.id, 'Sole surviving faction must be declared the winner');
console.log('✓ Sole surviving faction declared winner immediately without needing to capture neutral zones!');

// 4. Test Player winning against Bot
console.log('4. Simulating Player eliminating AI Bot in a match...');
const match2 = new GeoRoom('HUMAN-WIN-TEST', 'host-2');
const p1 = match2.addPlayer('player_1', 'Champion');
const b1 = match2.addAIBot();
match2.startGame();
match2.gameTime = 10.0;

// Player captures bot's citadel; bot has 0 nodes and 0 units
match2.nodes.forEach(n => {
  if (n.owner === b1.bot.id) {
    n.owner = p1.player.id;
  }
});
match2.units = [];
match2.streamJobs = [];

// More than half the galaxy is still neutral!
const neutralCount = match2.nodes.filter(n => !n.owner).length;
assert.ok(neutralCount > 10, 'There should be many neutral zones left');

match2.checkVictory();
assert.strictEqual(match2.state, 'game_over', 'Player must win immediately upon eliminating the last bot!');
assert.ok(match2.winner && match2.winner.id === p1.player.id, 'Player must be declared winner');
console.log(`✓ Player won immediately despite ${neutralCount} neutral zones remaining on the map!`);

console.log('----------------------------------------------------');
console.log('VICTORY UPON FACTION ELIMINATION VERIFIED! 🏆🛡️🚀');
console.log('----------------------------------------------------');
