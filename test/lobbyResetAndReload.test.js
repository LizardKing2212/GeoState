// test/lobbyResetAndReload.test.js
// Tests for Return-to-Lobby mechanics, Game Over recovery, and Clean Reload to Join Screen
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING LOBBY RESET & RELOAD RECOVERY TESTS ---');

// 1. Verify GeoRoom resetToLobby() restores clean state
console.log('1. Testing GeoRoom.resetToLobby()...');
const room = new GeoRoom('ROMA', 'host_123');
const p1 = room.addPlayer('p_1', 'Commander Alpha');
const p2 = room.addPlayer('p_2', 'Commander Bravo');
room.startGame();

// Simulate active battle state
room.gameTime = 45.2;
room.units.push({ id: 'u_1', x: 200, y: 300, color: '#ff2e63' });
room.orbitalStrikes.push({ x: 500, y: 500 });
room.forceFields.push({ nodeId: 'node_1', timer: 8 });
p1.player.energy = 220;
p1.player.upgrades.production = 4;
p1.player.isEliminated = true;
p1.player.spite = 15;
p1.player.stats.territoriesCaptured = 7;

// Simulate game over
room.state = 'game_over';
room.winner = { id: 'p_2', name: 'Commander Bravo' };

assert.strictEqual(room.state, 'game_over');

// Now trigger return to lobby
room.resetToLobby();

assert.strictEqual(room.state, 'lobby', 'Room state must be reset to "lobby"');
assert.strictEqual(room.gameTime, 0, 'Game time must reset to 0');
assert.strictEqual(room.units.length, 0, 'Units must be cleared on return to lobby');
assert.strictEqual(room.orbitalStrikes.length, 0, 'Orbital strikes must be cleared');
assert.strictEqual(room.forceFields.length, 0, 'Force fields must be cleared');
assert.strictEqual(room.winner, null, 'Winner must be cleared');

// Verify player stats & tech reset
assert.strictEqual(p1.player.energy, 50, 'Player energy must reset to 50');
assert.strictEqual(p1.player.upgrades.production, 1, 'Player upgrades must reset to level 1');
assert.strictEqual(p1.player.isEliminated, false, 'Player eliminated flag must reset to false');
assert.strictEqual(p1.player.spite, 35, 'Player spite must reset to 35');
assert.strictEqual(p1.player.stats.territoriesCaptured, 0, 'Player stats must reset to 0');

// Verify snapshot reflects lobby state with roomCode
const snap = room.getPlayerSnapshot('p_1');
assert.strictEqual(snap.state, 'lobby', 'Player snapshot must have state: "lobby"');
assert.strictEqual(snap.roomCode, 'ROMA', 'Player snapshot must include roomCode');
assert.strictEqual(snap.isEliminated, false, 'Snapshot must reflect uneliminated status');

console.log('✓ GeoRoom.resetToLobby() verified cleanly.');

// 1b. Verify Immediate Rematch / Round 2 startGame() resets stats, upgrades, and neutral nodes
console.log('1b. Testing Immediate Rematch (Round 2 startGame()) resets all stats and upgrades...');
const rematchRoom = new GeoRoom('REMT', 'host_rematch');
const rp1 = rematchRoom.addPlayer('rp_1', 'Commander Beta');
const rbot = rematchRoom.addAIBot();
rematchRoom.startGame();

// Simulate round 1 progress: tech upgrades, bloated stats, energy hoard, walls, and hazards
rp1.player.upgrades.production = 5;
rp1.player.upgrades.speed = 4;
rp1.player.upgrades.fortify = 3;
rp1.player.energy = 420;
rp1.player.stats.territoriesCaptured = 14;
rp1.player.stats.troopsSpawned = 600;
rp1.player.stats.troopsLost = 350;
rp1.player.stats.troopsClashed = 280;
rp1.player.isEliminated = true;
rp1.player.spite = 100;
rp1.player.blitzTimer = 5;
rp1.player.blitzCooldown = 18;

const botObj = Array.from(rematchRoom.aiBots.values())[0];
botObj.upgrades.production = 4;
botObj.upgrades.speed = 3;
botObj.energy = 260;
botObj.stats.territoriesCaptured = 8;

// Simulate bloated neutral node with 300 garrison and fortified walls
const sampleNeutral = rematchRoom.nodes.find(n => !n.owner);
sampleNeutral.garrison = 300;
sampleNeutral.wallHp = 30;
sampleNeutral.walls = [{ id: 'w_test', hp: 30 }];

// Simulate hazards and active units
rematchRoom.units.push({ id: 'u_test', alive: true });
rematchRoom.orbitalStrikes.push({ id: 'orb_test' });
rematchRoom.vortices.push({ id: 'vort_test' });
rematchRoom.forceFields.push({ id: 'ff_test' });
rematchRoom.updatePlayerAim('rp_1', { sourceId: sampleNeutral.id, targetPos: { x: 100, y: 100 } });
assert.strictEqual(rematchRoom.activeAims.size, 1);

// Finish round 1
rematchRoom.state = 'game_over';
rematchRoom.winner = { id: botObj.id, name: botObj.name };

// Now host clicks "PLAY AGAIN / REMATCH" -> calls rematchRoom.startGame() directly!
rematchRoom.startGame();

assert.strictEqual(rematchRoom.state, 'playing', 'Rematch room state must be "playing"');
assert.strictEqual(rematchRoom.gameTime, 0, 'Game time must be reset to 0');
assert.strictEqual(rematchRoom.winner, null, 'Winner must be cleared');
assert.strictEqual(rematchRoom.units.length, 0, 'All units must be cleared on round restart');
assert.strictEqual(rematchRoom.orbitalStrikes.length, 0, 'Orbital strikes must be cleared');
assert.strictEqual(rematchRoom.vortices.length, 0, 'Vortices must be cleared');
assert.strictEqual(rematchRoom.forceFields.some(f => f.id === 'ff_test'), false, 'Old match force fields must be cleared');
assert.strictEqual(rematchRoom.forceFields.length, 2, 'Every starting sector has a 10s shield on match start');
assert.strictEqual(rematchRoom.activeAims.size, 0, 'Active aims must be cleared');

// Verify player upgrades, energy, and stats are 100% reset
assert.strictEqual(rp1.player.upgrades.production, 1, 'Player production upgrade must reset to 1');
assert.strictEqual(rp1.player.upgrades.speed, 1, 'Player speed upgrade must reset to 1');
assert.strictEqual(rp1.player.upgrades.fortify, 1, 'Player fortify upgrade must reset to 1');
assert.strictEqual(rp1.player.energy, 50, 'Player energy must reset to 50');
assert.strictEqual(rp1.player.isEliminated, false, 'Player eliminated status must reset to false');
assert.strictEqual(rp1.player.spite, 35, 'Player spite must reset to 35');
assert.strictEqual(rp1.player.blitzTimer, 0, 'Blitz timer must reset to 0');
assert.strictEqual(rp1.player.blitzCooldown, 0, 'Blitz cooldown must reset to 0');
assert.strictEqual(rp1.player.stats.territoriesCaptured, 0, 'Player territories captured must reset to 0');
assert.strictEqual(rp1.player.stats.troopsSpawned, 0, 'Player troops spawned must reset to 0');
assert.strictEqual(rp1.player.stats.troopsLost, 0, 'Player troops lost must reset to 0');
assert.strictEqual(rp1.player.stats.troopsClashed, 0, 'Player troops clashed must reset to 0');

// Verify AI Bot upgrades and stats are 100% reset
assert.strictEqual(botObj.upgrades.production, 1, 'Bot production upgrade must reset to 1');
assert.strictEqual(botObj.upgrades.speed, 1, 'Bot speed upgrade must reset to 1');
assert.strictEqual(botObj.energy, 50, 'Bot energy must reset to 50');
assert.strictEqual(botObj.stats.territoriesCaptured, 0, 'Bot stats must reset to 0');

// Verify neutral node garrison reset (must NOT have 300 garrison)
assert.notStrictEqual(sampleNeutral.garrison, 300, 'Neutral node must NOT retain old round garrison');
assert.strictEqual(sampleNeutral.garrison, sampleNeutral.initialGarrison || 15, 'Neutral node garrison must reset to initial');
assert.strictEqual(sampleNeutral.wallHp, 0, 'Neutral node wall HP must reset to 0');
assert.strictEqual(sampleNeutral.walls.length, 0, 'Neutral node walls array must be empty');

// Verify player snapshot reflects reset stats and tier 1 upgrades
const rSnap = rematchRoom.getPlayerSnapshot('rp_1');
assert.strictEqual(rSnap.energy, 50, 'Snapshot must show 50 starting energy');
assert.strictEqual(rSnap.upgrades.production, 1, 'Snapshot must show production level 1');
assert.strictEqual(rSnap.upgrades.speed, 1, 'Snapshot must show speed level 1');
assert.strictEqual(rSnap.isEliminated, false, 'Snapshot must show active commander (not eliminated)');

console.log('✓ Immediate Rematch (Round 2 startGame()) verified cleanly.');

// 2. Verify server.js room switching cleanup
console.log('2. Testing Server multi-room presence cleanup...');
const serverCode = fs.readFileSync(path.join(__dirname, '../server/server.js'), 'utf8');

assert(serverCode.includes('geo:host:return_to_lobby'), 'server.js must implement geo:host:return_to_lobby handler');
assert(serverCode.includes('geo:player:lobby_reset'), 'server.js must emit geo:player:lobby_reset to players');
assert(serverCode.includes('oldRoomCode && oldRoomCode !== cleanCode'),
  'server.js must clean up previous room when joining a new room');
assert(serverCode.includes('socket.leave(`geo_player_${oldRoomCode}`)'),
  'server.js must leave old room socket channel to prevent stale game_over events');
assert(serverCode.includes("io.to(playerId).emit('geo:game:started')"),
  'server.js must emit geo:game:started directly to each player socket to guarantee delivery');

console.log('✓ Server multi-room cleanup and lobby reset verified.');

// 3. Verify mobile client (controller.js) reload, QR code prefill, and screen recovery
console.log('3. Testing Mobile Controller reload handling & lobby recovery...');
const clientJs = fs.readFileSync(path.join(__dirname, '../public/geo/play/controller.js'), 'utf8');

assert(clientJs.includes("setScreen(joinScreen)"), 'controller.js must explicitly activate join screen on reload');
assert(clientJs.includes('geo:player:lobby_reset'), 'controller.js must handle geo:player:lobby_reset');
assert(clientJs.includes('playerSnapshot = null'), 'controller.js must clear stale playerSnapshot');
assert(clientJs.includes('roomCodeInput.value = paramRoom.trim().toUpperCase()'),
  'controller.js must pre-fill room code when QR code is scanned');
assert(clientJs.includes('snap.roomCode && currentRoomCode && snap.roomCode !== currentRoomCode'),
  'controller.js must ignore snapshots from mismatched/previous rooms');
assert(clientJs.includes("currentActiveScreen === lobbyScreen && snap.state !== 'playing'"),
  'controller.js must protect lobby screen from being overridden by stale game_over ticks');
assert(clientJs.includes("let myPlayerName = '';"),
  'controller.js must declare myPlayerName variable to prevent ReferenceError on game start');
assert(clientJs.includes("playerSnapshot.state === 'playing' && currentActiveScreen === lobbyScreen"),
  'controller.js must automatically transition from lobbyScreen to battleScreen when state is playing');

console.log('✓ Mobile controller reload and lobby recovery verified.');

// 4. Verify CSS screen visibility and Host Victory overlay
console.log('4. Testing Screen Visibility & Host Victory Return Button...');
const clientHtml = fs.readFileSync(path.join(__dirname, '../public/geo/play/index.html'), 'utf8');
const clientCss = fs.readFileSync(path.join(__dirname, '../public/geo/play/style.css'), 'utf8');
const hostHtml = fs.readFileSync(path.join(__dirname, '../public/geo/host/index.html'), 'utf8');

assert(clientHtml.includes('id="join-screen" class="mobile-screen active"'),
  'Initial mobile screen must be join-screen active to greet QR code scanners');
assert(clientCss.includes('display: none !important;'),
  'mobile-screen must enforce display: none !important so gameover never overlays join screen');
assert(clientCss.includes('display: flex !important;'),
  'mobile-screen.active must enforce display: flex !important');
assert(hostHtml.includes('btn-return-lobby'), 'Host victory overlay must have Return to Lobby button');

console.log('✓ Screen Visibility and Host Victory Action button verified.');

console.log('----------------------------------------------------');
console.log('ALL LOBBY RESET & RELOAD RECOVERY TESTS PASSED! 🔄🚪🎮');
console.log('----------------------------------------------------');
