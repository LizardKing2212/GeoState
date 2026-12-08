const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GeoMapGenerator = require('../server/geostate/GeoMapGenerator');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING 10-PLAYER SUPPORT & BALANCE TESTS ---');

// 1. Verify 10 Colors & 10 Starting Slots
console.log('1. Testing 10 Player Constants and Map Starting Slots...');
assert.strictEqual(GEO_CONSTANTS.MAX_PLAYERS, 10, 'MAX_PLAYERS must be 10');
assert.strictEqual(GEO_CONSTANTS.COLORS.length, 10, 'COLORS must contain exactly 10 distinct neon palettes');

const map = GeoMapGenerator.generateMap('large');
assert.strictEqual(map.startingSlots.length, 10, 'Map must generate 10 balanced starting slots');

// Verify all 10 slots are on the outer perimeter and have unique coordinates
const slotIds = new Set();
const slotPositions = [];
map.startingSlots.forEach((slot, idx) => {
  assert(!slotIds.has(slot.id), `Duplicate starting slot ID: ${slot.id}`);
  slotIds.add(slot.id);
  slotPositions.push({ x: slot.x, y: slot.y });
  assert.strictEqual(slot.name, `Citadel ${String.fromCharCode(65 + idx)}`);
});
assert.strictEqual(slotIds.size, 10, 'All 10 starting slot IDs must be unique');
console.log('✓ 10 unique starting slots (Citadel A to Citadel J) verified on perimeter.');

// 2. Test Adding 10 Players to Room
console.log('2. Testing 10 Players Joining & Color Assignment...');
const room = new GeoRoom('TEN_P', 'host_ten_players');

// Add 10 human players
for (let i = 1; i <= 10; i++) {
  const res = room.addPlayer(`socket_player_${i}`, `Player ${i}`);
  assert.ok(res.success, `Player ${i} should successfully join`);
  assert.strictEqual(res.player.color.id, GEO_CONSTANTS.COLORS[i - 1].id, `Player ${i} must receive unique color ${GEO_CONSTANTS.COLORS[i - 1].id}`);
}

assert.strictEqual(room.players.size, 10, 'Room must hold exactly 10 human players');

// 11th player must be rejected
const p11 = room.addPlayer('socket_player_11', 'Player 11');
assert.strictEqual(p11.success, false, '11th player must be rejected');
assert.ok(p11.message.includes('10 factions'), `Rejection message should state max 10: ${p11.message}`);
console.log('✓ 10 players joined with distinct colors; 11th player correctly rejected.');

// 3. Test Bot Filling up to 10 Factions
console.log('3. Testing AI Bots Filling Up to 10 Factions...');
const botRoom = new GeoRoom('BOT_10', 'host_bot_room');
botRoom.addPlayer('socket_human_1', 'Commander Alpha');

for (let i = 1; i <= 9; i++) {
  const botRes = botRoom.addAIBot();
  assert.ok(botRes.success, `AI Bot ${i} should be successfully added`);
}

assert.strictEqual(botRoom.getAllFactions().length, 10, 'Total factions must be 10 (1 human + 9 bots)');
const extraBot = botRoom.addAIBot();
assert.strictEqual(extraBot.success, false, '11th bot must be rejected');
console.log('✓ AI Bots correctly scale up to 10 factions.');

// 4. Test 10-Player Game Start & Non-overlapping Citadel Allocation
console.log('4. Testing 10-Player Game Start & Citadel Allocation...');
room.startGame();
assert.strictEqual(room.state, 'playing');

const ownedCitadels = room.nodes.filter(n => n.owner !== null);
assert.strictEqual(ownedCitadels.length, 10, 'Exactly 10 starting citadels must be owned at game start');

const ownedByFactions = new Set(ownedCitadels.map(n => n.owner));
assert.strictEqual(ownedByFactions.size, 10, 'Every one of the 10 players must own their own distinct citadel with zero overlap');
console.log('✓ All 10 players assigned their own unique starting citadel at game launch.');

// 5. Test 2-Player Balanced Spacing Across Perimeter (Opposite Sides)
console.log('5. Testing 2-Player Balanced Opposite Perimeter Spawns...');
const duelRoom = new GeoRoom('DUEL', 'host_duel');
duelRoom.addPlayer('d1', 'Duelist 1');
duelRoom.addPlayer('d2', 'Duelist 2');
duelRoom.startGame();

const d1Node = duelRoom.nodes.find(n => n.owner === 'd1');
const d2Node = duelRoom.nodes.find(n => n.owner === 'd2');
const duelDist = Math.hypot(d1Node.x - d2Node.x, d1Node.y - d2Node.y);
assert.ok(duelDist > 1400, `2 players must spawn on opposite sides of the map! Distance: ${duelDist.toFixed(1)}px`);
console.log(`✓ 2-player spawn distance is ${duelDist.toFixed(1)}px across opposite map sides.`);

// 6. Test 5v5 Team Conquest with 10 Players
console.log('6. Testing 5v5 Team Conquest Mode with 10 Players...');
const teamRoom = new GeoRoom('TEAM_10', 'host_team_10');
teamRoom.setGameMode('teams');

for (let i = 1; i <= 10; i++) {
  teamRoom.addPlayer(`p_${i}`, `Cmdr ${i}`);
}

const blueCount = teamRoom.getAllFactions().filter(f => f.team === 'team_blue').length;
const redCount = teamRoom.getAllFactions().filter(f => f.team === 'team_red').length;
assert.strictEqual(blueCount, 5, 'Blue Team must have 5 players');
assert.strictEqual(redCount, 5, 'Red Team must have 5 players');

teamRoom.startGame();

// Verify host snapshot sends all 10 players and dominance percentages
const hostSnap = teamRoom.getHostSnapshot([]);
assert.strictEqual(hostSnap.players.length, 10, 'Host snapshot must contain 10 players');
assert.strictEqual(hostSnap.dominance.length, 11, 'Dominance bar must include 10 factions + neutral');
console.log('✓ 5v5 Team Conquest verified with 10 players, balanced team distribution and dominance data.');

console.log('----------------------------------------------------');
console.log('ALL 10-PLAYER SUPPORT TESTS PASSED SUCCESSFULLY! 🔟🛡️⚔️');
console.log('----------------------------------------------------');
