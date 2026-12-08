const assert = require('assert');
const GEO_CONSTANTS = require('../shared/geoConstants');
const GeoMapGenerator = require('../server/geostate/GeoMapGenerator');
const GeoRoom = require('../server/geostate/GeoRoom');

console.log('--- STARTING GEOSTATE TESTS ---');

// 1. Map Generator Test
console.log('Testing GeoMapGenerator...');
const map = GeoMapGenerator.generateMap('large');
assert(map.nodes.length >= 30, `Expected >= 30 nodes, got ${map.nodes.length}`);
assert(map.connections.length > 0, 'Expected corridor connections');
assert(map.startingSlots.length === GEO_CONSTANTS.MAX_PLAYERS, `Expected ${GEO_CONSTANTS.MAX_PLAYERS} starting player slots, got ${map.startingSlots.length}`);

map.nodes.forEach(n => {
  assert(n.x >= 100 && n.x <= 2300, `Node ${n.id} x out of bounds: ${n.x}`);
  assert(n.y >= 80 && n.y <= 1270, `Node ${n.id} y out of bounds: ${n.y}`);
  assert(n.garrison > 0, `Node ${n.id} must have initial garrison`);
});
console.log('✓ GeoMapGenerator verified.');

// 2. Room & Player Lifecycle Test
console.log('Testing GeoRoom lobby & player setup...');
const room = new GeoRoom('TEST', 'host_socket_123');
assert.strictEqual(room.state, 'lobby');

const p1 = room.addPlayer('player_1', 'Red Commander');
assert(p1.success);
assert.strictEqual(p1.player.name, 'Red Commander');
assert.strictEqual(p1.player.color.id, 'crimson');

const bot1 = room.addAIBot();
assert(bot1.success);
assert(bot1.bot.isAI);
assert.strictEqual(bot1.bot.color.id, 'cyan');

assert.strictEqual(room.getAllFactions().length, 2);
console.log('✓ Room & Player Setup verified.');

// 3. Game Start & Citadels
console.log('Testing GeoRoom Game Start...');
room.startGame();
assert.strictEqual(room.state, 'playing');

const p1Nodes = room.nodes.filter(n => n.owner === 'player_1');
const botNodes = room.nodes.filter(n => n.owner === bot1.bot.id);
assert.strictEqual(p1Nodes.length, 1, 'P1 should start with 1 citadel');
assert.strictEqual(botNodes.length, 1, 'Bot should start with 1 citadel');
assert(p1Nodes[0].garrison >= 35, 'Starting citadel should have ample troops');
console.log('✓ Game start and initial citadels verified.');

// 4. Attack Launch (Sends Everyone)
console.log('Testing Attack Launch (Sends everyone)...');
const startNode = p1Nodes[0];
const targetNeutral = room.nodes.find(n => n.owner === null);
const initialGarrison = startNode.garrison;

const attackSuccess = room.launchAttack('player_1', startNode.id, targetNeutral.id, 1.0);
assert(attackSuccess, 'Attack launch should succeed');
assert.strictEqual(startNode.garrison, 0, 'Launching attack should send everyone from current land point');
assert.strictEqual(room.streamJobs.length, 1, 'Stream job should be queued');
assert.strictEqual(room.streamJobs[0].remainingCount, initialGarrison, 'Stream job should carry full initial garrison');
console.log('✓ Attack launch sends everyone verified.');

// 5. Troop Streaming & Physics
console.log('Testing Troop Streaming & Movement...');
// Run simulation for 0.5s to spawn units into the field
for (let step = 0; step < 15; step++) {
  room.update(1 / 30);
}
assert(room.units.length > 0, `Expected spawned units in transit, got ${room.units.length}`);
const unit = room.units[0];
assert.strictEqual(unit.ownerId, 'player_1');
assert(unit.alive);
console.log(`✓ Spawned ${room.units.length} active units moving along trajectory.`);

// 6. Opposing Stream Clash & 1-for-1 Cancellation Test
console.log('Testing 1-for-1 Opposing Stream Cancellation...');
const clashRoom = new GeoRoom('CLASH', 'host_socket_clash');
clashRoom.startGame();

// Manually position two opposing units right on top of each other
clashRoom.units = [
  {
    id: 101,
    ownerId: 'player_red',
    color: { hex: '#ff0000' },
    x: 500,
    y: 500,
    vx: 1,
    vy: 0,
    speed: 150,
    targetNodeId: 'node_b',
    sourceNodeId: 'node_a',
    alive: true
  },
  {
    id: 102,
    ownerId: 'player_blue',
    color: { hex: '#0000ff' },
    x: 510, // within CLASH_RADIUS (22px)
    y: 500,
    vx: -1,
    vy: 0,
    speed: 150,
    targetNodeId: 'node_a',
    sourceNodeId: 'node_b',
    alive: true
  }
];

const events = clashRoom.update(1 / 30);
const clashEvent = events.find(e => e.type === 'clash');
assert(clashEvent, 'Expected clash event when opposing units meet');
assert.strictEqual(clashRoom.units.length, 0, 'Both opposing units should be destroyed 1-for-1');
console.log('✓ 1-for-1 opposing troop cancellation clash verified.');

// 7. Node Arrival & Conquest Test
console.log('Testing Node Capture / Conquest...');
const testNode = {
  id: 'target_test',
  name: 'Sector Test',
  x: 1000,
  y: 1000,
  radius: 35,
  owner: null,
  garrison: 2 // Needs 3 hits to capture
};
clashRoom.nodes = [testNode];
clashRoom.units = [
  { id: 1, ownerId: 'player_red', color: { hex: '#ff0000' }, x: 1000, y: 1000, vx: 0, vy: 0, speed: 0, targetNodeId: 'target_test', alive: true },
  { id: 2, ownerId: 'player_red', color: { hex: '#ff0000' }, x: 1000, y: 1000, vx: 0, vy: 0, speed: 0, targetNodeId: 'target_test', alive: true },
  { id: 3, ownerId: 'player_red', color: { hex: '#ff0000' }, x: 1000, y: 1000, vx: 0, vy: 0, speed: 0, targetNodeId: 'target_test', alive: true }
];

const conquestEvents = clashRoom.update(1 / 30);
const captureEv = conquestEvents.find(e => e.type === 'node_captured');
assert(captureEv, 'Node capture event should be emitted');
assert.strictEqual(testNode.owner, 'player_red', 'Node owner should flip to player_red');
console.log('✓ Node conquest resolution verified.');

// 8. Upgrades & Economy Test
console.log('Testing Upgrade Progression...');
const upgPlayer = p1.player;
upgPlayer.energy = 500;

assert.strictEqual(upgPlayer.upgrades.production, 1);
const upgRes = room.buyUpgrade(upgPlayer.id, 'production');
assert(upgRes, 'Upgrade purchase should succeed');
assert.strictEqual(upgPlayer.upgrades.production, 2, 'Production level should be 2');
assert(upgPlayer.energy < 500, 'Energy should be deducted');

const blitzRes = room.triggerBlitz(upgPlayer.id);
assert(blitzRes, 'Blitz trigger should succeed');
assert(upgPlayer.blitzTimer > 0, 'Blitz timer should be active');
console.log('✓ Upgrades and Tactical Overdrive blitz verified.');

console.log('-------------------------------------------');
console.log('ALL GEOSTATE UNIT TESTS PASSED SUCCESSFULLY!');
console.log('-------------------------------------------');
