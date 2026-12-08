const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING ELIMINATED PLAYER COOLDOWN & SPITE TESTS ---');

const room = new GeoRoom('CD-FIX-TEST', 'host_socket');
room.addPlayer('human_eliminated', 'Rogue Commander');
room.addPlayer('bot_1', 'AI Conqueror');
room.addPlayer('bot_2', 'AI Sentinel');
room.startGame();

const player = room.getFaction('human_eliminated');

// 1. Manually eliminate player
room.nodes.forEach(n => {
  if (n.owner === 'human_eliminated') n.owner = 'bot_1';
});
player.isEliminated = true;
player.spite = 100;
player.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

// 2. Cast EMP and verify cooldown is set
const empCast = room.castPhantomEmp('human_eliminated', room.nodes[0].id);
assert.strictEqual(empCast, true, 'EMP cast should succeed');
const initialEmpCd = player.phantomCooldowns.emp;
assert.ok(initialEmpCd > 0, `EMP cooldown should be positive (was ${initialEmpCd})`);
console.log(`✓ EMP cast set cooldown to ${initialEmpCd}s`);

// 3. Test Cooldown Decrement while streamJobs are queued (Simulating streamQueued > 0)
room.streamJobs.push({
  id: 99999,
  ownerId: 'human_eliminated',
  remainingCount: 25,
  interval: 0.1,
  timer: 0
});

room.update(1.0);
assert.ok(
  player.phantomCooldowns.emp < initialEmpCd,
  `Cooldown must decrement even if streamQueued > 0! Expected < ${initialEmpCd}, got ${player.phantomCooldowns.emp}`
);
console.log(`✓ Cooldown decremented with streamQueued > 0: ${player.phantomCooldowns.emp.toFixed(2)}s`);

// 4. Test Cooldown Decrement when an eliminated player owns a sector (e.g., leftover troops captured a node)
const rogueNode = room.nodes[0];
rogueNode.owner = 'human_eliminated';
const cdBeforeNodeOwned = player.phantomCooldowns.emp;
const spiteBeforeNodeOwned = player.spite;

room.update(1.0);
assert.ok(
  player.phantomCooldowns.emp < cdBeforeNodeOwned,
  `Cooldown must decrement even if owned > 0! Expected < ${cdBeforeNodeOwned}, got ${player.phantomCooldowns.emp}`
);
assert.ok(
  player.spite > spiteBeforeNodeOwned,
  `Passive Spite must continue generating for eliminated player even if owned > 0! Expected > ${spiteBeforeNodeOwned}, got ${player.spite}`
);
console.log(`✓ Cooldown decremented and Spite generated even if owned > 0`);

// 5. Test Cooldown counting completely down to 0
room.update(5.0);
assert.strictEqual(player.phantomCooldowns.emp, 0, 'Cooldown must reach 0 cleanly');
console.log(`✓ Cooldown reached 0.0s successfully`);

// 6. Test All Phantom Abilities Cooldown Decrement (Rift, Orbital, Shield)
player.spite = 500;
player.phantomCooldowns.rift = 4.5;
player.phantomCooldowns.orbital = 7.0;
player.phantomCooldowns.shield = 5.0;

room.update(2.0);
assert.strictEqual(Math.round(player.phantomCooldowns.rift * 10) / 10, 2.5);
assert.strictEqual(Math.round(player.phantomCooldowns.orbital * 10) / 10, 5.0);
assert.strictEqual(Math.round(player.phantomCooldowns.shield * 10) / 10, 3.0);
console.log('✓ Rift, Orbital, and Shield cooldowns all decrement smoothly in update loop');

// 7. Verify Snapshot delivers live updated cooldowns
const snapshot = room.getPlayerSnapshot('human_eliminated');
assert.strictEqual(snapshot.phantomCooldowns.orbital, 5.0, 'Player snapshot must report live cooldown');
console.log('✓ Snapshot reports live un-frozen cooldowns');

console.log('----------------------------------------------------');
console.log('ALL ELIMINATED PLAYER COOLDOWN TESTS PASSED! 🛡️⚡🛰️');
console.log('----------------------------------------------------');
