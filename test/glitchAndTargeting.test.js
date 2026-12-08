const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING GLITCH & ELIMINATION TARGETING TESTS ---');

const room = new GeoRoom('GLITCH-TEST', 'host-1');
room.addPlayer('p1', 'Player Alpha');
room.addPlayer('p2', 'Player Beta');
room.addPlayer('p3', 'Player Gamma');
room.startGame();

const p2 = room.getFaction('p2');

// Give p2 some energy before elimination
p2.energy = 80;

// Strip P2 of sectors to trigger immediate elimination
room.nodes.forEach(n => {
  if (n.owner === 'p2') {
    n.owner = null;
    n.garrison = 5;
  }
});
room.streamJobs = [];
room.gameTime = 4.5; // past 3.0s grace period

const events = room.update(0.1);
const elimEvent = events.find(e => e.type === 'player_eliminated' && e.factionId === 'p2');
assert.ok(elimEvent, 'player_eliminated event should be dispatched immediately when sectors are lost');
assert.strictEqual(p2.isEliminated, true, 'p2 should be marked isEliminated');

// Check that starting Spite grant was awarded (at least 50 Spite)
assert.ok(p2.spite >= 50, `Player should immediately have starting Spite to retaliate! Current: ${p2.spite}`);
console.log(`✓ Immediate elimination event and initial spite grant verified: ${p2.spite} Spite`);

// Test casting EMP immediately with starting Spite
const targetNode = room.nodes.find(n => n.owner === 'p1');
assert.ok(targetNode, 'Should find an enemy node');
const empCast = room.castPhantomEmp('p2', targetNode.id);
assert.strictEqual(empCast, true, 'EMP should cast immediately after elimination');
console.log('✓ EMP cast with starting spite succeeded immediately');

// Test Overclocking
const spiteBefore = p2.spite;
const oc = room.phantomOverclock('p2');
assert.strictEqual(oc, true, 'Overclock should succeed');
assert.strictEqual(p2.spite, spiteBefore + 3, 'Overclock should add 3 spite');
console.log('✓ Overclock added +3 Spite');

// Test casting Quantum Vortex
p2.spite = 70;
p2.phantomCooldowns.rift = 0;
const riftCast = room.castPhantomRift('p2', 600, 500);
assert.strictEqual(riftCast, true, 'Rift should cast successfully');
console.log('✓ Quantum Vortex cast succeeded');

// Test casting Orbital Strike
p2.spite = 120;
p2.phantomCooldowns.orbital = 0;
const orbCast = room.castPhantomOrbital('p2', targetNode.x, targetNode.y, targetNode.id);
assert.strictEqual(orbCast, true, 'Orbital strike should cast successfully');
console.log('✓ Orbital strike cast succeeded');

console.log('----------------------------------------------------');
console.log('ALL GLITCH & TARGETING TESTS PASSED! 💀⚡🛰️');
console.log('----------------------------------------------------');
