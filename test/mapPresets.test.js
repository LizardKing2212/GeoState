// test/mapPresets.test.js
// Unit tests for Map Size Presets (Standard, Large, Epic, Colossal)

const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GeoMapGenerator = require('../server/geostate/GeoMapGenerator');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING MAP PRESETS & LARGER MAP SIZE TESTS ---');

// 1. Test Map Generator Presets
console.log('1. Testing GeoMapGenerator presets...');
const standardMap = GeoMapGenerator.generateMap('standard');
assert.strictEqual(standardMap.nodes.length, 24, 'Standard map must have 24 nodes');
assert.ok(standardMap.connections.length > 30, 'Standard map must have valid connections');
assert.strictEqual(standardMap.startingSlots.length, 10, 'Standard map must have 10 starting slots');

const largeMap = GeoMapGenerator.generateMap('large');
assert.strictEqual(largeMap.nodes.length, 34, 'Large map must have 34 nodes');
assert.ok(largeMap.connections.length > 45, 'Large map must have valid connections');
assert.strictEqual(largeMap.startingSlots.length, 10, 'Large map must have 10 starting slots');

const epicMap = GeoMapGenerator.generateMap('epic');
assert.strictEqual(epicMap.nodes.length, 42, 'Epic map must have 42 nodes');
assert.ok(epicMap.connections.length > 55, 'Epic map must have valid connections');
assert.strictEqual(epicMap.startingSlots.length, 10, 'Epic map must have 10 starting slots');

const colossalMap = GeoMapGenerator.generateMap('colossal');
assert.strictEqual(colossalMap.nodes.length, 54, 'Colossal map must have 54 nodes');
assert.ok(colossalMap.connections.length > 70, 'Colossal map must have valid connections');
assert.strictEqual(colossalMap.startingSlots.length, 10, 'Colossal map must have 10 starting slots');

// Verify all nodes in Colossal have Voronoi polygons
const validPolys = colossalMap.nodes.filter(n => n.polygon && n.polygon.length >= 3);
assert.strictEqual(validPolys.length, 54, 'All 54 nodes in Colossal map must have valid Voronoi territory polygons');
console.log('✓ All 4 map presets (24, 34, 42, 54 nodes) generate with full geometry and territory polygons.');

// 2. Test GeoRoom preset management
console.log('2. Testing GeoRoom setMapPreset...');
const room = new GeoRoom('MAPS', 'host_socket');
assert.strictEqual(room.mapPreset, 'large', 'Default preset should be large');
assert.strictEqual(room.nodes.length, 34, 'Default node count should be 34');

const setEpic = room.setMapPreset('epic');
assert.strictEqual(setEpic, true, 'Setting epic preset should return true');
assert.strictEqual(room.mapPreset, 'epic');
assert.strictEqual(room.nodes.length, 42);

const setColossal = room.setMapPreset('colossal');
assert.strictEqual(setColossal, true, 'Setting colossal preset should return true');
assert.strictEqual(room.mapPreset, 'colossal');
assert.strictEqual(room.nodes.length, 54);

const setStandard = room.setMapPreset('standard');
assert.strictEqual(setStandard, true, 'Setting standard preset should return true');
assert.strictEqual(room.mapPreset, 'standard');
assert.strictEqual(room.nodes.length, 24);

const setInvalid = room.setMapPreset('tiny_galaxy');
assert.strictEqual(setInvalid, false, 'Invalid preset must return false');
assert.strictEqual(room.mapPreset, 'standard', 'Preset must remain standard');
console.log('✓ GeoRoom map preset switching and validation verified.');

// 3. Test Gameplay on Colossal Map
console.log('3. Testing Game Start on Colossal Map...');
room.setMapPreset('colossal');
room.addPlayer('p1', 'Alpha Commander');
room.addPlayer('p2', 'Omega Commander');
room.startGame();

assert.strictEqual(room.state, 'playing', 'Game must transition to playing state');
assert.strictEqual(room.nodes.length, 54, 'Colossal room must have 54 nodes during battle');

// Cannot change preset mid-battle
const changeMidGame = room.setMapPreset('standard');
assert.strictEqual(changeMidGame, false, 'Cannot change map preset while game is playing');
assert.strictEqual(room.nodes.length, 54, 'Nodes must remain 54');

// Snapshots reflect colossal map
const hostSnap = room.getHostSnapshot();
assert.strictEqual(hostSnap.nodes.length, 54, 'Host snapshot must contain 54 nodes');
const p1Snap = room.getPlayerSnapshot('p1');
assert.strictEqual(p1Snap.nodes.length, 54, 'Player snapshot must contain 54 nodes');
console.log('✓ Colossal map battle gameplay and snapshot streaming verified.');

console.log('----------------------------------------------------');
console.log('ALL MAP PRESETS UNIT TESTS PASSED SUCCESSFULLY! 🗺️🪐🚀');
console.log('----------------------------------------------------');
