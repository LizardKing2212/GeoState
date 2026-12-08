const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const GeoMapGenerator = require('../server/geostate/GeoMapGenerator');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING MAP STYLES & JUICE GRAPHICS TESTS ---');

// 1. Verify all 4 Map Styles x 4 Size Presets
console.log('1. Testing all Map Styles across all Size Presets...');
const styles = ['constellation', 'twin_galaxies', 'ring_belt', 'quadrants'];
const presets = [
  { id: 'standard', count: 24 },
  { id: 'large', count: 34 },
  { id: 'epic', count: 42 },
  { id: 'colossal', count: 54 }
];

for (const style of styles) {
  for (const preset of presets) {
    const map = GeoMapGenerator.generateMap(preset.id, style);
    assert.strictEqual(map.mapStyle, style, `Map style should be ${style}`);
    assert.strictEqual(map.nodes.length, preset.count, `${style}/${preset.id} must have ${preset.count} nodes`);
    assert.strictEqual(map.startingSlots.length, 10, `${style}/${preset.id} must have 10 starting slots`);
    assert.ok(map.connections.length > 0, `${style}/${preset.id} must have corridor connections`);

    // Bounds & Voronoi check
    for (const n of map.nodes) {
      assert(n.x >= 100 && n.x <= 2300, `${style} node ${n.id} x out of bounds: ${n.x}`);
      assert(n.y >= 80 && n.y <= 1270, `${style} node ${n.id} y out of bounds: ${n.y}`);
      assert(n.polygon && n.polygon.length >= 3, `${style} node ${n.id} missing Voronoi polygon`);
    }

    // 2-player opposite starting slot distance check (slots 0 and 5)
    const s0 = map.startingSlots[0];
    const s5 = map.startingSlots[5];
    const duelDist = Math.hypot(s0.x - s5.x, s0.y - s5.y);
    assert(duelDist > 1400, `${style} 2-player spawns too close: ${duelDist.toFixed(1)}px`);
  }
}

// Twin Galaxies chokepoint guarantee: no direct connection between 'left' and 'right' bypassing 'bridge'
const twinMap = GeoMapGenerator.generateMap('large', 'twin_galaxies');
const nodeById = new Map(twinMap.nodes.map(n => [n.id, n]));
for (const c of twinMap.connections) {
  const a = nodeById.get(c.from);
  const b = nodeById.get(c.to);
  assert(!(a.zone === 'left' && b.zone === 'right') && !(a.zone === 'right' && b.zone === 'left'),
    'Twin Galaxies must route cross-void corridors through bridge nodes');
}
console.log('✓ All 4 Map Styles x 4 Size Presets and Twin Galaxies chokepoints verified.');

// 2. Verify GeoRoom random map style selection + snapshot upgrade/attack juice fields
console.log('2. Testing GeoRoom random map style and snapshot juice fields...');
const room = new GeoRoom('STYL', 'host_1');
assert(styles.includes(room.mapStyle), `Initial random style must be valid, got: ${room.mapStyle}`);

// Confirm randomization rolls valid styles and avoids repeating the immediately previous style
const beforeStyle = room.mapStyle;
const rolled = room.randomizeMapStyle();
assert(styles.includes(rolled), `Rolled style must be valid: ${rolled}`);
assert.notStrictEqual(rolled, beforeStyle, 'randomizeMapStyle must roll a different style than current');

assert.strictEqual(room.setMapStyle('ring_belt'), true);
assert.strictEqual(room.mapStyle, 'ring_belt');
assert.strictEqual(room.setMapStyle('nonexistent_style'), false);
assert.strictEqual(room.mapStyle, 'ring_belt');

// Preset change preserves current mapStyle
assert.strictEqual(room.setMapPreset('standard'), true);
assert.strictEqual(room.mapStyle, 'ring_belt');
assert.strictEqual(room.nodes.length, 24);

room.addPlayer('p1', 'Nova', 'cyan');
room.addAIBot();
room.startGame();
assert.strictEqual(room.setMapStyle('quadrants'), false, 'Cannot change mapStyle mid-game');

const p1 = room.players.get('p1');
p1.energy = 500;
assert.strictEqual(room.buyUpgrade('p1', 'production'), true);

const p1Nodes = room.nodes.filter(n => n.owner === 'p1');
const neutral = room.nodes.find(n => !n.owner);
room.launchAttack('p1', p1Nodes[0].id, neutral.id, 1.0);

const hostSnap = room.getHostSnapshot(room.frameEvents);
assert.strictEqual(hostSnap.mapStyle, 'ring_belt');
const hostOwned = hostSnap.nodes.find(n => n.id === p1Nodes[0].id);
assert.strictEqual(hostOwned.prodLevel, 2, 'Host snapshot node must reflect owner prodLevel');

const pSnap = room.getPlayerSnapshot('p1');
assert.strictEqual(pSnap.mapStyle, 'ring_belt');
const pOwned = pSnap.nodes.find(n => n.id === p1Nodes[0].id);
assert.strictEqual(pOwned.prodLevel, 2, 'Player snapshot node must reflect owner prodLevel');

const launchEv = room.frameEvents.find(e => e.type === 'attack_launched');
assert(launchEv && typeof launchEv.sourceX === 'number' && typeof launchEv.targetX === 'number',
  'attack_launched event must carry source and target coordinates for corridor juice');

room.resetToLobby();
assert(styles.includes(room.mapStyle), 'resetToLobby must roll a valid mapStyle');
assert.notStrictEqual(room.mapStyle, 'ring_belt', 'resetToLobby should rotate to a fresh random mapStyle');
console.log('✓ GeoRoom random mapStyle lifecycle and snapshot juice fields verified.');

// 3. Verify frontend syntax, automatic random map style UI (no manual pickers), & Juice renderers
console.log('3. Testing frontend JS syntax, random map UI, and Juice renderers...');
const hostJs = fs.readFileSync(path.join(__dirname, '../public/geo/host/host.js'), 'utf8');
const hostHtml = fs.readFileSync(path.join(__dirname, '../public/geo/host/index.html'), 'utf8');
const controllerJs = fs.readFileSync(path.join(__dirname, '../public/geo/play/controller.js'), 'utf8');
const playHtml = fs.readFileSync(path.join(__dirname, '../public/geo/play/index.html'), 'utf8');
const indexHtml = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');

new vm.Script(hostJs);
new vm.Script(controllerJs);

assert(!hostHtml.includes('class="map-style-picker"'), 'Manual map style picker should be removed from Host lobby');
assert(!playHtml.includes('id="lobby-style-pill"'), 'Manual map style pill should be removed from Play lobby');
assert(!indexHtml.includes('id="solo-style"'), 'Manual map style selector should be removed from Startup screen');

assert(hostJs.includes('drawFloatingPopups') && hostJs.includes('drawCorridorFlashes') && hostJs.includes('prodLevel'),
  'host.js must render floating popups, corridor flashes, and upgrade pips');
assert(controllerJs.includes('drawFloatingPopups') && controllerJs.includes('drawCorridorFlashes') && controllerJs.includes('prodLevel'),
  'controller.js must render floating popups, corridor flashes, and upgrade pips');
assert(controllerJs.includes('polygonPath2DCache.clear()'),
  'controller.js must clear cached polygons on geo:game:started for randomized rematches');

assert(GEO_CONSTANTS.MAP_STYLES.length === 4, 'GEO_CONSTANTS.MAP_STYLES must expose 4 styles');
console.log('✓ Frontend JS syntax, Map Styles UI, and Juice renderers verified.');

// Verify Overhauled Sound Effects (audio.js + host/controller wiring)
console.log('4. Verifying Web Audio sound overhaul...');
const audioPath = path.join(__dirname, '..', 'public/geo/host/audio.js');
const audioSrc = fs.readFileSync(audioPath, 'utf8');
new vm.Script(audioSrc, { filename: 'audio.js' });
assert(
  audioSrc.includes('createDynamicsCompressor') && audioSrc.includes('createDelay') && audioSrc.includes('noiseBuffer'),
  'audio.js must configure DynamicsCompressor, Delay bus, and noiseBuffer'
);
const expectedAudioMethods = [
  'playClash', 'playCapture', 'playLaunch', 'playUpgrade',
  'playBlitz', 'playEmp', 'playVortex', 'playVortexSwallow',
  'playOrbitalTarget', 'playOrbitalBlast', 'playFireRainStart', 'playFireMissileHit',
  'playWallBuild', 'playWallHit', 'playWallBreach',
  'playShieldCast', 'playShieldDeflect', 'playEliminated',
  'playHillCaptured', 'playHillWarning', 'playVictory'
];
for (const method of expectedAudioMethods) {
  assert(audioSrc.includes(`${method}(`), `audio.js must define ${method}()`);
  assert(
    hostJs.includes(`${method}(`) || controllerJs.includes(`'${method}'`) || controllerJs.includes(`${method}(`),
    `${method} must be wired in host.js or controller.js`
  );
}
assert(hostJs.includes('playVortexSwallow()'), 'host.js must wire playVortexSwallow for vortex_swallowed');
console.log('✓ Overhauled audio.js syntax, DSP buses, and all 21 SFX wirings verified.');

console.log('----------------------------------------------------');
console.log('ALL MAP STYLES & JUICE TESTS PASSED! 🌌⚔️🪐💠✨');
console.log('----------------------------------------------------');
