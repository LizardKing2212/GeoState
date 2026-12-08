const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING PHANTOM ABILITIES & ELIMINATION TESTS ---');

const room = new GeoRoom('PHANTOM-TEST', 'host-1');
room.addPlayer('p1', 'Player Alpha');
room.addPlayer('p2', 'Player Beta');
room.addPlayer('p3', 'Player Gamma');
room.startGame();
room.forceFields = []; // Clear initial match opening shields for isolated phantom abilities test

const p1 = room.getFaction('p1');
const p2 = room.getFaction('p2');
const p3 = room.getFaction('p3');

assert.strictEqual(p1.isEliminated, false, 'P1 should start alive');
assert.strictEqual(p2.isEliminated, false, 'P2 should start alive');
assert.strictEqual(p3.isEliminated, false, 'P3 should start alive');

// 1. ELIMINATION DETECTION & PASSIVE SPITE
console.log('1. Testing Elimination Detection...');
// Strip P2 of all nodes
room.nodes.forEach(n => {
  if (n.owner === 'p2') {
    n.owner = null;
    n.garrison = 10;
  }
});
room.units = [];
room.streamJobs = [];
room.gameTime = 10.0; // Past initial 6s grace period

room.update(1.0); // 1 second tick

assert.strictEqual(p2.isEliminated, true, 'P2 should now be marked as eliminated');
assert.ok(p2.spite > 0, `P2 should have generated passive spite: ${p2.spite}`);
console.log(`✓ P2 eliminated and generated passive spite: ${p2.spite.toFixed(1)}`);

// 2. OVERCLOCK (SPITE TAP MASHING)
console.log('2. Testing Spite Overclock...');
const spiteBefore = p2.spite;
const ocSuccess = room.phantomOverclock('p2');
assert.strictEqual(ocSuccess, true, 'Overclock should succeed');
assert.strictEqual(p2.spite, spiteBefore + 3.0, 'Spite should increase by 3.0 per overclock');
console.log(`✓ Spite overclock verified: now at ${p2.spite.toFixed(1)}`);

// 3. EMP LOCKDOWN
console.log('3. Testing EMP Lockdown...');
p2.spite = 100; // Give enough spite
const targetNode = room.nodes.find(n => n.owner === 'p1');
assert.ok(targetNode, 'P1 should own a node');
const initialGarrison = targetNode.garrison;

const empSuccess = room.castPhantomEmp('p2', targetNode.id);
assert.strictEqual(empSuccess, true, 'EMP cast should succeed');
assert.strictEqual(room.empEffects.length, 1, 'Should have 1 active EMP effect');
assert.strictEqual(p2.spite, 100 - GEO_CONSTANTS.PHANTOM_ABILITIES.emp.spiteCost, 'Spite should be deducted');

// Attempt to launch attack from EMP locked node (should be blocked)
const attackBlocked = room.launchAttack('p1', targetNode.id, room.nodes.find(n => n.id !== targetNode.id).id);
assert.strictEqual(attackBlocked, false, 'Attack from EMP locked node should be blocked');

// Tick update - garrison should not produce troops while EMP locked
room.update(1.0);
assert.strictEqual(targetNode.garrison, initialGarrison, 'Node garrison should not grow while EMP locked');
console.log('✓ EMP Lockdown prevents departures and freezes production.');

// 4. QUANTUM VORTEX (TROOP SWALLOWING)
console.log('4. Testing Quantum Vortex troop swallow...');
p2.spite = 100;
p2.phantomCooldowns.rift = 0;

const riftX = 500;
const riftY = 400;
const riftSuccess = room.castPhantomRift('p2', riftX, riftY);
assert.strictEqual(riftSuccess, true, 'Rift cast should succeed');
assert.strictEqual(room.vortices.length, 1, 'Should have 1 active vortex');

// Spawn troops heading through vortex
const validTargetNodeId = room.nodes[0].id;
room.units.push({
  id: 'unit_vortex_test_1',
  ownerId: 'p1',
  color: { hex: '#00f0ff' },
  x: riftX,
  y: riftY,
  vx: 1,
  vy: 0,
  speed: 100,
  targetNodeId: validTargetNodeId,
  alive: true
});
room.units.push({
  id: 'unit_safe_test_2',
  ownerId: 'p1',
  color: { hex: '#00f0ff' },
  x: riftX + 300,
  y: riftY + 300,
  vx: 1,
  vy: 0,
  speed: 100,
  targetNodeId: validTargetNodeId,
  alive: true
});

assert.strictEqual(room.units.length, 2, 'Should have 2 units before tick');
const tickEvents = room.update(0.1);
const unitInVortex = room.units.find(u => u.id === 'unit_vortex_test_1');
const unitSafe = room.units.find(u => u.id === 'unit_safe_test_2');

assert.strictEqual(unitInVortex, undefined, 'Unit inside vortex should be swallowed/removed');
assert.ok(unitSafe && unitSafe.alive, 'Unit outside vortex should remain alive');

const swallowedEvent = tickEvents.find(e => e.type === 'vortex_swallowed');
assert.ok(swallowedEvent, 'vortex_swallowed event should be emitted');
console.log('✓ Quantum Vortex swallowed unit into the void and emitted event.');

// 5. ORBITAL KINETIC STRIKE
console.log('5. Testing Orbital Kinetic Strike...');
room.forceFields = []; // Clear opening starting shields to test unshielded orbital damage
p2.spite = 150;
p2.phantomCooldowns.orbital = 0;

const strikeTargetNode = room.nodes.find(n => n.owner === 'p1');
strikeTargetNode.garrison = 50;
const orbSuccess = room.castPhantomOrbital('p2', strikeTargetNode.x, strikeTargetNode.y, strikeTargetNode.id);
assert.strictEqual(orbSuccess, true, 'Orbital strike cast should succeed');
assert.strictEqual(room.orbitalStrikes.length, 1, 'Should have 1 active orbital strike');

// Spawn an enemy unit right near the strike coordinates (within 130px blast radius)
const distantTargetNode = room.nodes.find(n => n.id !== strikeTargetNode.id);
room.units.push({
  id: 'unit_under_orbital',
  ownerId: 'p1',
  color: { hex: '#00f0ff' },
  x: strikeTargetNode.x + 30,
  y: strikeTargetNode.y + 30,
  vx: 0,
  vy: 0,
  speed: 0,
  targetNodeId: distantTargetNode.id,
  alive: true
});

// Update until detonation (delay is 1.3s)
let detonationOccurred = false;
for (let step = 0; step < 15; step++) {
  const events = room.update(0.1);
  if (events.find(e => e.type === 'orbital_detonation')) {
    detonationOccurred = true;
    break;
  }
}

assert.strictEqual(detonationOccurred, true, 'Orbital strike should detonate after delay');
assert.strictEqual(strikeTargetNode.owner, 'p1', 'Orbital strike with remaining garrison retains owner');
assert.strictEqual(strikeTargetNode.garrison, 12, 'Orbital strike deals 75% damage (50 - 38 = 12)');
const vaporizedUnit = room.units.find(u => u.id === 'unit_under_orbital');
assert.strictEqual(vaporizedUnit, undefined, 'Unit under orbital blast should be vaporized');
console.log(`✓ Orbital Strike detonated! Sector took 75% damage (garrison 50 -> 12), owner retained, troop vaporized.`);

// 6. CLIENT & HOST SNAPSHOT INSPECTION
console.log('6. Inspecting Snapshots for Phantom Data...');
const hostSnap = room.getHostSnapshot();
const clientSnap = room.getPlayerSnapshot('p2');

assert.strictEqual(clientSnap.isEliminated, true, 'Client snapshot should report isEliminated: true');
assert.ok(typeof clientSnap.spite === 'number', 'Client snapshot should contain spite energy');
assert.ok(clientSnap.phantomCooldowns, 'Client snapshot should contain phantom cooldowns');
assert.ok(Array.isArray(hostSnap.vortices), 'Host snapshot should include vortices');
assert.ok(Array.isArray(hostSnap.empEffects), 'Host snapshot should include empEffects');
assert.ok(Array.isArray(hostSnap.orbitalStrikes), 'Host snapshot should include orbitalStrikes');

console.log('----------------------------------------------------');
console.log('ALL PHANTOM SABOTEUR & ELIMINATION TESTS PASSED! 🛰️⚡🌀');
console.log('----------------------------------------------------');
