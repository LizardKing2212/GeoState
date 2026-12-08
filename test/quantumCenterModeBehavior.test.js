const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const fs = require('fs');
const path = require('path');

console.log('Testing Quantum Center Behavior Across Game Modes...');

// 1. Test Default FFA Mode: Central sector is a normal sector
const roomFFA = new GeoRoom('FFA1', 'host_socket');
assert.strictEqual(roomFFA.gameMode, 'ffa', 'Default mode must be FFA');

const centerNodeFFA = roomFFA.nodes.find(n => n.isCenterNode || n.id === 'node_core_0');
assert.ok(centerNodeFFA, 'Center sector exists');
assert.strictEqual(centerNodeFFA.isHill, false, 'In FFA mode, center sector must NOT have isHill=true');
assert.notStrictEqual(centerNodeFFA.name, 'The Quantum Core', 'In FFA mode, center sector name must not be The Quantum Core');
assert.strictEqual(centerNodeFFA.name, 'Omega Nexus', 'In FFA mode, center sector name should be standard Omega Nexus');

const hostSnapFFA = roomFFA.getHostSnapshot();
const snapCenterFFA = hostSnapFFA.nodes.find(n => n.id === centerNodeFFA.id);
assert.strictEqual(snapCenterFFA.isHill, false, 'Host snapshot must report isHill=false in FFA');
assert.strictEqual(snapCenterFFA.name, 'Omega Nexus', 'Host snapshot must report Omega Nexus in FFA');
assert.strictEqual(hostSnapFFA.hillData, null, 'Host snapshot hillData must be null in FFA');

roomFFA.addPlayer('player_1', 'Commander Alpha');
const playerSnapFFA = roomFFA.getPlayerSnapshot('player_1');
const pSnapCenterFFA = playerSnapFFA.nodes.find(n => n.id === centerNodeFFA.id);
assert.strictEqual(pSnapCenterFFA.isHill, false, 'Player snapshot must report isHill=false in FFA');
assert.strictEqual(pSnapCenterFFA.name, 'Omega Nexus', 'Player snapshot must report Omega Nexus in FFA');
assert.strictEqual(playerSnapFFA.hillData, null, 'Player snapshot hillData must be null in FFA');
console.log('✓ In FFA mode, central sector is verified as a normal sector');

// 2. Test Team Conquest Mode: Central sector is a normal sector
const roomTeams = new GeoRoom('TEAM1', 'host_socket');
roomTeams.setGameMode('teams');
assert.strictEqual(roomTeams.gameMode, 'teams', 'Mode must be teams');

const centerNodeTeams = roomTeams.nodes.find(n => n.isCenterNode || n.id === 'node_core_0');
assert.strictEqual(centerNodeTeams.isHill, false, 'In Teams mode, center sector must NOT have isHill=true');
assert.strictEqual(centerNodeTeams.name, 'Omega Nexus', 'In Teams mode, center sector name must be Omega Nexus');

const hostSnapTeams = roomTeams.getHostSnapshot();
const snapCenterTeams = hostSnapTeams.nodes.find(n => n.id === centerNodeTeams.id);
assert.strictEqual(snapCenterTeams.isHill, false, 'Host snapshot must report isHill=false in Teams');
assert.strictEqual(snapCenterTeams.name, 'Omega Nexus', 'Host snapshot must report Omega Nexus in Teams');
assert.strictEqual(hostSnapTeams.hillData, null, 'Host snapshot hillData must be null in Teams');
console.log('✓ In Team Conquest mode, central sector is verified as a normal sector');

// 3. Test Dynamic Mode Switching: FFA -> KOTH -> FFA
const dynamicRoom = new GeoRoom('DYN1', 'host_socket');
assert.strictEqual(dynamicRoom.nodes.find(n => n.isCenterNode).isHill, false);
assert.strictEqual(dynamicRoom.nodes.find(n => n.isCenterNode).name, 'Omega Nexus');

dynamicRoom.setGameMode('koth');
const centerKoth = dynamicRoom.nodes.find(n => n.isCenterNode);
assert.strictEqual(centerKoth.isHill, true, 'Switching to KOTH must activate isHill=true');
assert.strictEqual(centerKoth.name, 'The Quantum Core', 'Switching to KOTH must name the sector The Quantum Core');
const kothSnap = dynamicRoom.getHostSnapshot();
assert.strictEqual(kothSnap.nodes.find(n => n.id === centerKoth.id).isHill, true);
assert.strictEqual(kothSnap.nodes.find(n => n.id === centerKoth.id).name, 'The Quantum Core');
assert.ok(kothSnap.hillData, 'Host snapshot must have hillData in KOTH');

dynamicRoom.setGameMode('ffa');
const centerReverted = dynamicRoom.nodes.find(n => n.isCenterNode);
assert.strictEqual(centerReverted.isHill, false, 'Switching back to FFA must deactivate isHill');
assert.strictEqual(centerReverted.name, 'Omega Nexus', 'Switching back to FFA must revert name to Omega Nexus');
const ffaRevertedSnap = dynamicRoom.getHostSnapshot();
assert.strictEqual(ffaRevertedSnap.nodes.find(n => n.id === centerReverted.id).isHill, false);
assert.strictEqual(ffaRevertedSnap.nodes.find(n => n.id === centerReverted.id).name, 'Omega Nexus');
assert.strictEqual(ffaRevertedSnap.hillData, null);
console.log('✓ Dynamic mode switching (FFA -> KOTH -> FFA) verified');

// 4. Test Frontend Render Guard Verification
const hostJs = fs.readFileSync(path.resolve(__dirname, '../public/geo/host/host.js'), 'utf8');
const controllerJs = fs.readFileSync(path.resolve(__dirname, '../public/geo/play/controller.js'), 'utf8');

assert.ok(hostJs.includes("node.isHill && snapshot && snapshot.gameMode === 'koth'"), 'Host must guard Hill visuals with gameMode === koth');
assert.ok(controllerJs.includes("node.isHill && playerSnapshot && playerSnapshot.gameMode === 'koth'"), 'Controller must guard Hill visuals with gameMode === koth');
console.log('✓ Frontend visual render guards verified on Host and Mobile');

console.log('----------------------------------------------------');
console.log('ALL QUANTUM CENTER MODE BEHAVIOR TESTS PASSED! 🛡️🎮✨');
console.log('----------------------------------------------------');
