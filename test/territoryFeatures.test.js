const assert = require('assert');
const GeoMapGenerator = require('../server/geostate/GeoMapGenerator');
const GeoRoom = require('../server/geostate/GeoRoom');

console.log('--- STARTING TERRITORY & CLIENT TROOP TESTS ---');

// 1. Territory Polygons (Voronoi Countries)
const map = GeoMapGenerator.generateMap('standard');
assert(map.nodes.length === 24, 'Expected 24 nodes');

map.nodes.forEach(n => {
  assert(Array.isArray(n.polygon), `Node ${n.id} must have a polygon array`);
  assert(n.polygon.length >= 3, `Node ${n.id} polygon must have >= 3 vertices, got ${n.polygon.length}`);
  n.polygon.forEach(vertex => {
    assert(typeof vertex[0] === 'number' && typeof vertex[1] === 'number', 'Vertex must be numeric [x, y]');
  });
});
console.log('✓ All 24 sectors have valid Voronoi territory polygons.');

// 2. Snapshot verification for Client & Moving Troops
const room = new GeoRoom('SNAP', 'host_1');
const p1 = room.addPlayer('player_1', 'Commander Red');
const p2 = room.addPlayer('player_2', 'Commander Blue');
room.startGame();

// Launch attack from P1 node to P2 node
const p1Node = room.nodes.find(n => n.owner === 'player_1');
const p2Node = room.nodes.find(n => n.owner === 'player_2');
room.launchAttack('player_1', p1Node.id, p2Node.id, 1.0);

// Run 10 ticks to spawn units into the field
for (let i = 0; i < 10; i++) {
  room.update(1 / 30);
}

// Inspect Player Snapshot
const clientSnap = room.getPlayerSnapshot('player_1');
assert(clientSnap, 'Client snapshot must exist');
assert(Array.isArray(clientSnap.units), 'Client snapshot must include moving units array');
assert(clientSnap.units.length > 0, `Client must see moving troops! Got: ${clientSnap.units.length}`);
assert(Array.isArray(clientSnap.nodes), 'Client snapshot must include nodes');
assert(clientSnap.nodes[0].polygon.length >= 3, 'Client nodes must include territory polygon');
assert(Array.isArray(clientSnap.connections), 'Client snapshot must include corridor connections');

console.log(`✓ Client snapshot contains ${clientSnap.units.length} active moving troops and full territory polygons.`);
console.log('--- ALL TERRITORY & CLIENT TROOP TESTS PASSED ---');
