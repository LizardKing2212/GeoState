const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING 10-SECOND CITADEL STARTING SHIELD TESTS ---');

// 1. Verification of Starting Shields on Game Start
console.log('1. Testing Starting Shield Generation on Game Start...');
const room = new GeoRoom('SHIELD_TEST', 'host_shield');
const p1 = room.addPlayer('p1', 'Player Alpha');
const p2 = room.addPlayer('p2', 'Player Beta');
const { bot: bot1 } = room.addAIBot();
room.startGame();

const startingFactions = room.getAllFactions();
assert.strictEqual(startingFactions.length, 3, 'Should have 3 factions in match');
assert.strictEqual(room.forceFields.length, 3, 'Every starting sector must have a starting shield (3 total)');

startingFactions.forEach(faction => {
  const factionNode = room.nodes.find(n => n.owner === faction.id);
  assert.ok(factionNode, `Starting citadel for ${faction.name} must exist`);
  
  const shield = room.forceFields.find(f => f.targetNodeId === factionNode.id);
  assert.ok(shield, `Force field must be active on ${factionNode.name}`);
  assert.strictEqual(shield.timer, 10.0, 'Initial shield timer must be 10.0s');
  assert.strictEqual(shield.duration, 10.0, 'Initial shield duration must be 10.0s');
  assert.strictEqual(shield.isStartingShield, true, 'Shield must be flagged as isStartingShield');
  assert.strictEqual(shield.factionId, faction.id, 'Shield factionId matches owner');
});
console.log('✓ All 3 starting citadels registered 10-second starting shields on game launch.');

// 2. Testing Enemy Deflection During First 10 Seconds
console.log('2. Testing Hostile Troop Deflection by Starting Shield...');
const p1Node = room.nodes.find(n => n.owner === 'p1');
const initialP1Garrison = p1Node.garrison;

// Spawn hostile P2 troops directly attacking P1's starting citadel
for (let i = 0; i < 5; i++) {
  room.units.push({
    id: room.unitIdCounter++,
    ownerId: 'p2',
    color: { hex: '#ff1744' },
    x: p1Node.x + p1Node.radius + 10,
    y: p1Node.y,
    vx: -1,
    vy: 0,
    speed: 100,
    targetNodeId: p1Node.id,
    alive: true
  });
}

const events = room.update(0.1);
assert.strictEqual(room.units.length, 0, 'All hostile troops must be deflected and eliminated by starting shield');
assert.strictEqual(p1Node.garrison, initialP1Garrison, 'Citadel garrison must take 0 damage while starting shield is active');
assert.ok(events.some(e => e.type === 'force_field_deflect'), 'force_field_deflect event must fire');
console.log('✓ Hostile attack during first 10 seconds completely deflected with 0 garrison damage.');

// 3. Testing Friendly Troop Passthrough
console.log('3. Testing Friendly Reinforcements Pass Through Starting Shield...');
room.units.push({
  id: room.unitIdCounter++,
  ownerId: 'p1',
  color: { hex: '#00f0ff' },
  x: p1Node.x + p1Node.radius + 10,
  y: p1Node.y,
  vx: -1,
  vy: 0,
  speed: 100,
  targetNodeId: p1Node.id,
  alive: true
});

room.update(0.1);
// Friendly unit arrives safely at citadel without deflection
assert.strictEqual(p1Node.garrison, initialP1Garrison + 1, 'Friendly reinforcements must enter garrison safely');
console.log('✓ Friendly reinforcements cleanly enter garrison through starting shield.');

// 4. Testing Starting Shield Expiration After 10 Seconds
console.log('4. Testing Natural Shield Expiration After 10 Seconds...');
// Tick remaining time past 10 seconds (0.2s already elapsed in steps 2 and 3)
let expiredEvents = [];
for (let step = 0; step < 105; step++) {
  const ev = room.update(0.1);
  expiredEvents.push(...ev.filter(e => e.type === 'force_field_expired'));
}

assert.strictEqual(room.forceFields.length, 0, 'All starting shields must expire and be cleared after 10 seconds');
assert.strictEqual(expiredEvents.length, 3, 'Must emit force_field_expired for all 3 starting citadels');
console.log('✓ All 3 starting shields expired cleanly after 10 seconds.');

// 5. Hostile Attacks After 10 Seconds Damage Garrison
console.log('5. Testing Hostile Attacks Deal Damage After Shield Expires...');
const garrisonBeforeAttack = p1Node.garrison;
room.units.push({
  id: room.unitIdCounter++,
  ownerId: 'p2',
  color: { hex: '#ff1744' },
  x: p1Node.x + p1Node.radius + 5,
  y: p1Node.y,
  vx: -1,
  vy: 0,
  speed: 100,
  targetNodeId: p1Node.id,
  alive: true
});

room.update(0.1);
assert.strictEqual(p1Node.garrison, garrisonBeforeAttack - 1, 'After 10 seconds, hostile troops damage garrison normally');
console.log('✓ Post-shield hostile troops damage garrison as expected.');

// 6. Starting Shield Absorbs Orbital Laser
console.log('6. Testing Starting Shield Absorbs Early Orbital Laser...');
const match2 = new GeoRoom('SHIELD_TEST_2', 'host_2');
match2.addPlayer('a1', 'Player Alpha');
match2.addPlayer('b2', 'Player Beta');
match2.startGame();

const a1Node = match2.nodes.find(n => n.owner === 'a1');
const b2Faction = match2.getFaction('b2');
b2Faction.isEliminated = true;
b2Faction.spite = 150;
b2Faction.phantomCooldowns.orbital = 0;

// Fire orbital laser at A1's starting citadel during the first 10 seconds
match2.castPhantomOrbital('b2', a1Node.x, a1Node.y, a1Node.id);

let orbDetEvent = null;
for (let step = 0; step < 15; step++) {
  const ev = match2.update(0.1);
  const det = ev.find(e => e.type === 'orbital_detonation');
  if (det) {
    orbDetEvent = det;
    break;
  }
}

assert.ok(orbDetEvent, 'Orbital detonation must fire');
assert.strictEqual(orbDetEvent.shieldAbsorbed, true, 'Detonation must be absorbed by the 10s starting shield');
assert.strictEqual(orbDetEvent.damageDealt, 0, 'Zero damage dealt to starting citadel');
assert.strictEqual(match2.forceFields.some(f => f.targetNodeId === a1Node.id), false, 'Starting shield broken/removed by orbital laser');
console.log('✓ Early orbital laser absorbed and starting shield removed, preserving citadel garrison.');

console.log('----------------------------------------------------');
console.log('ALL 10-SECOND CITADEL STARTING SHIELD TESTS PASSED! 🌐🛡️⚡');
console.log('----------------------------------------------------');
