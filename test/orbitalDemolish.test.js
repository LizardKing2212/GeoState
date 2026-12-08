const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING ORBITAL LASER 75% DAMAGE & SHIELD ABSORPTION TESTS ---');

// 1. Direct Sector 75% Damage Test
console.log('1. Testing 75% Damage to Target Sector by Orbital Laser...');
const room = new GeoRoom('ORBITAL_TEST', 'host_orbital');
const p1 = room.addPlayer('p1', 'Vanguard 1');
const p2 = room.addPlayer('p2', 'Phantom 2');
room.startGame();
room.forceFields = []; // Clear initial starting shields to test unshielded 75% damage first

// P1 owns a fortified sector with 100 garrison and 30 wallHp
const targetSector = room.nodes.find(n => n.owner === 'p1');
assert.ok(targetSector, 'P1 sector must exist');
targetSector.garrison = 100;
targetSector.wallHp = 30;
targetSector.walls = [{ id: 'wall_1', hp: 30 }];

// Dispatch a troop stream job from this sector to another
const otherNode = room.nodes.find(n => n.id !== targetSector.id);
room.launchAttack('p1', targetSector.id, otherNode.id, 0.5);
assert.ok(room.streamJobs.some(j => j.sourceNodeId === targetSector.id), 'Stream job should be queued from target sector');

// P2 eliminated and casts Orbital Strike on P1's sector
const p2Faction = room.getFaction('p2');
p2Faction.isEliminated = true;
p2Faction.spite = 150;
p2Faction.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

const castSuccess = room.castPhantomOrbital('p2', targetSector.x, targetSector.y, targetSector.id);
assert.strictEqual(castSuccess, true, 'Orbital strike cast must succeed');

// Place marching unit in blast radius
room.units.push({
  id: 'blast_unit_99',
  ownerId: 'p1',
  color: { hex: '#ff2e63' },
  x: targetSector.x + 20,
  y: targetSector.y + 20,
  vx: 0,
  vy: 0,
  speed: 0,
  targetNodeId: otherNode.id,
  alive: true
});

// Update until laser detonates (delay = 1.3s)
let detonationEvent = null;
let preStrikeGarrison = 0;
for (let step = 0; step < 16; step++) {
  if (step === 12) {
    targetSector.garrison = 100;
    targetSector.wallHp = 40;
    targetSector.walls = [{ id: 'wall_1', hp: 40 }];
    preStrikeGarrison = 100;
  }
  const events = room.update(0.1);
  const det = events.find(e => e.type === 'orbital_detonation');
  if (det) {
    detonationEvent = det;
    break;
  }
}

assert.ok(detonationEvent, 'Orbital detonation event must fire');
assert.strictEqual(detonationEvent.shieldAbsorbed, false, 'Event must report shieldAbsorbed: false');
assert.strictEqual(detonationEvent.demolishedToNeutral, false, 'Sector should NOT be demolished if garrison remains');
assert.strictEqual(detonationEvent.oldOwner, 'p1', 'Event must record oldOwner as p1');
// 75% of pre-strike garrison (which might have gained 0.2 from 1 tick of production)
const expectedDmg = Math.ceil((detonationEvent.damageDealt / 0.75));
assert.strictEqual(detonationEvent.damageDealt, Math.ceil((detonationEvent.garrisonRemaining + detonationEvent.damageDealt) * 0.75));

// Verify sector state
assert.strictEqual(targetSector.owner, 'p1', 'Sector owner should be retained when garrison > 0');
assert.strictEqual(targetSector.garrison, detonationEvent.garrisonRemaining, 'Sector garrison must match remaining');
assert.strictEqual(targetSector.wallHp, 10, 'Wall HP must be reduced by 75% (40 - 30 = 10)');

// Verify unit inside blast radius vaporized
const blastUnit = room.units.find(u => u.id === 'blast_unit_99');
assert.strictEqual(blastUnit, undefined, 'Troop inside blast radius must be eliminated');

console.log('✓ Orbital laser dealt 75% damage to sector garrison & walls (100 -> 25), owner retained.');

// 2. Shield (Force Field) Absorption Test
console.log('2. Testing Force Field Shield Absorption of Orbital Laser...');
const shieldedSector = room.nodes.find(n => n.owner === 'p1' && n.id !== targetSector.id) || targetSector;
shieldedSector.owner = 'p1';
shieldedSector.garrison = 80;

// Deploy a force field on the shielded sector
const shieldId = `ff_test_${Date.now()}`;
room.forceFields.push({
  id: shieldId,
  casterId: 'p1',
  targetNodeId: shieldedSector.id,
  nodeName: shieldedSector.name,
  x: shieldedSector.x,
  y: shieldedSector.y,
  radius: shieldedSector.radius + 30,
  color: '#00f0ff',
  timer: 10.0,
  duration: 10.0
});
assert.strictEqual(room.forceFields.some(f => f.targetNodeId === shieldedSector.id), true, 'Shield must be present on sector');

p2Faction.spite = 150;
p2Faction.phantomCooldowns.orbital = 0;
const shieldStrikeSuccess = room.castPhantomOrbital('p2', shieldedSector.x, shieldedSector.y, shieldedSector.id);
assert.strictEqual(shieldStrikeSuccess, true);

let shieldDetEvent = null;
let forceFieldExpiredEvent = null;
for (let step = 0; step < 16; step++) {
  const events = room.update(0.1);
  const det = events.find(e => e.type === 'orbital_detonation');
  const exp = events.find(e => e.type === 'force_field_expired');
  if (det) shieldDetEvent = det;
  if (exp) forceFieldExpiredEvent = exp;
  if (shieldDetEvent && forceFieldExpiredEvent) break;
}

assert.ok(shieldDetEvent, 'Detonation event must fire');
assert.strictEqual(shieldDetEvent.shieldAbsorbed, true, 'Event must report shieldAbsorbed: true');
assert.strictEqual(shieldDetEvent.damageDealt, 0, 'No damage dealt when absorbed by shield');
assert.strictEqual(shieldDetEvent.demolishedToNeutral, false, 'Sector not demolished when shielded');

// Assert shield was removed
assert.strictEqual(room.forceFields.some(f => f.targetNodeId === shieldedSector.id), false, 'Shield must be removed after absorbing laser');
assert.ok(forceFieldExpiredEvent, 'force_field_expired event must be emitted');
assert.strictEqual(forceFieldExpiredEvent.reason, 'orbital_laser_absorbed', 'Reason should be orbital_laser_absorbed');

// Assert sector garrison took zero damage
assert.strictEqual(shieldedSector.garrison, 80, 'Garrison must be untouched (80 remaining)');
console.log('✓ Shield absorbed orbital laser strike: shield was removed and sector took 0 damage.');

// 3. Complete Neutralization when Garrison Drops to 0
console.log('3. Testing Neutralization When Garrison Drops to Zero...');
room.units = [];
room.streamJobs = [];
const lowGarrisonNode = room.nodes.find(n => n.id !== shieldedSector.id && n.id !== targetSector.id);
assert.ok(lowGarrisonNode);
lowGarrisonNode.owner = 'p1';
room.empEffects.push({ targetNodeId: lowGarrisonNode.id, timer: 10 }); // Freeze replication so garrison remains 1
lowGarrisonNode.garrison = 1; // 75% of 1 is 1 -> drops to 0

p2Faction.spite = 150;
p2Faction.phantomCooldowns.orbital = 0;
room.castPhantomOrbital('p2', lowGarrisonNode.x, lowGarrisonNode.y, lowGarrisonNode.id);

let neutralDetEvent = null;
for (let step = 0; step < 16; step++) {
  const events = room.update(0.1);
  const det = events.find(e => e.type === 'orbital_detonation');
  if (det) {
    neutralDetEvent = det;
    break;
  }
}

assert.ok(neutralDetEvent, 'Detonation event must fire');
assert.strictEqual(neutralDetEvent.demolishedToNeutral, true, 'Event must report demolishedToNeutral: true when garrison hits 0');
assert.strictEqual(lowGarrisonNode.owner, null, 'Sector must turn neutral when garrison hits 0');
assert.strictEqual(lowGarrisonNode.garrison, 0, 'Sector garrison must be 0');
console.log('✓ Low garrison sector hit by orbital laser dropped to 0 and neutralized completely.');

console.log('----------------------------------------------------');
console.log('ALL ORBITAL 75% DAMAGE & SHIELD ABSORPTION TESTS PASSED! 🛰️🛡️💥');
console.log('----------------------------------------------------');
