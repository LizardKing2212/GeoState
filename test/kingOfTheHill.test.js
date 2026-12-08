const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/GeoConstants');

console.log('Testing King of the Hill Game Mode...');

// 1. Test Mode Selection
const room = new GeoRoom('KOTH', 'host_socket_1');
assert.strictEqual(room.gameMode, 'ffa', 'Default mode should be FFA');

const modeSet = room.setGameMode('koth');
assert.strictEqual(modeSet, true, 'setGameMode("koth") should return true');
assert.strictEqual(room.gameMode, 'koth', 'Room gameMode must be koth');

// 2. Test Hill Node Identification
const hillNode = room.getHillNode();
assert.ok(hillNode, 'Hill node must exist');
assert.strictEqual(hillNode.isHill, true, 'Hill node must have isHill: true');
assert.strictEqual(hillNode.id, 'node_core_0', 'Center core node should be the hill');
console.log('✓ Mode selection and Hill node identification verified');

// 3. Test Player Setup & Game Start
room.addPlayer('player_1', 'Commander Alpha');
room.addPlayer('player_2', 'Commander Beta');
room.startGame();

assert.strictEqual(room.state, 'playing', 'Room must be playing');
assert.strictEqual(hillNode.owner, null, 'Hill node should start neutral');
assert.strictEqual(hillNode.garrison, 40, 'Hill node initial garrison should be 40');
console.log('✓ Game start with neutral Hill node verified');

// 4. Test No Point Accumulation while Neutral
room.update(5.0); // 5 seconds pass
assert.strictEqual(room.hillScores['player_1'] || 0, 0, 'Player 1 should have 0 hill points');
assert.strictEqual(room.hillScores['player_2'] || 0, 0, 'Player 2 should have 0 hill points');
console.log('✓ Neutral hill does not accumulate points verified');

// 5. Test Point Accumulation when Owned
hillNode.owner = 'player_1';
room.update(10.0); // 10 seconds pass while owned by player_1

const p1Score = room.hillScores['player_1'];
assert.ok(p1Score >= 9.9 && p1Score <= 10.1, `Player 1 should have ~10 points, got ${p1Score}`);
assert.strictEqual(room.hillScores['player_2'] || 0, 0, 'Player 2 should have 0 points');
console.log('✓ Hill points accumulate correctly at 1.0 pt/s verified');

// 6. Test Ownership Transfer & Independent Scoring
hillNode.owner = 'player_2';
room.update(5.0); // 5 seconds pass while owned by player_2

const p1ScoreAfter = room.hillScores['player_1'];
const p2Score = room.hillScores['player_2'];
assert.ok(p1ScoreAfter >= 9.9 && p1ScoreAfter <= 10.1, `Player 1 should stay at ~10 points, got ${p1ScoreAfter}`);
assert.ok(p2Score >= 4.9 && p2Score <= 5.1, `Player 2 should have ~5 points, got ${p2Score}`);
console.log('✓ Ownership transfer and independent scoring verified');

// 7. Test Instant Hill Supremacy Victory at 100 Points
hillNode.owner = 'player_1';
// Advance Player 1 to 99 points
room.hillScores['player_1'] = 99.0;
room.update(1.5); // 1.5 seconds passes, reaching 100.5 points

assert.strictEqual(room.state, 'game_over', 'Room state should transition to game_over');
assert.ok(room.winner, 'Winner must be set');
assert.strictEqual(room.winner.id, 'player_1', 'Player 1 should be the winner');
assert.strictEqual(room.winner.reason, 'hill_supremacy', 'Winner reason must be hill_supremacy');
assert.strictEqual(room.winner.title, 'KING OF THE HILL', 'Winner title must be KING OF THE HILL');
console.log('✓ King of the Hill 100-point victory resolution verified');

// 8. Test Snapshot Data Structures
const hostSnap = room.getHostSnapshot();
assert.strictEqual(hostSnap.gameMode, 'koth', 'Host snapshot gameMode must be koth');
assert.ok(hostSnap.hillData, 'Host snapshot must contain hillData');
assert.strictEqual(hostSnap.hillData.hillNodeId, 'node_core_0', 'hillNodeId must be node_core_0');
assert.strictEqual(hostSnap.hillData.targetPoints, 100, 'targetPoints must be 100');
assert.ok(Array.isArray(hostSnap.hillData.scores), 'hillData.scores must be an array');

const playerSnap = room.getPlayerSnapshot('player_1');
assert.strictEqual(playerSnap.gameMode, 'koth', 'Player snapshot gameMode must be koth');
assert.ok(playerSnap.hillData, 'Player snapshot must contain hillData');
assert.ok(playerSnap.nodes.some(n => n.isHill), 'Player snapshot nodes must include node with isHill: true');
console.log('✓ Host and Player snapshot hillData verified');

// 9. Test AI Strategic Priority for The Hill
const botRoom = new GeoRoom('BOTA', 'host_bot');
botRoom.setGameMode('koth');
botRoom.addPlayer('human_1', 'Commander');
const { bot } = botRoom.addAIBot();
botRoom.startGame();

const botSource = botRoom.nodes.find(n => n.owner === bot.id);
const hill = botRoom.getHillNode();
const regularNeutral = botRoom.nodes.find(n => !n.owner && !n.isHill);

const hillScore = botRoom.scoreAttackTarget(bot, botSource, hill, [botSource]);
const regScore = botRoom.scoreAttackTarget(bot, botSource, regularNeutral, [botSource]);

assert.ok(hillScore > regScore, `AI should score The Hill (${hillScore}) higher than a regular neutral sector (${regScore})`);
console.log('✓ AI King of the Hill prioritization verified');

// 10. Test that nothing can be placed on the center hill in King of the Hill mode
const placeRoom = new GeoRoom('KOTH_PLACE', 'host_place');
placeRoom.setGameMode('koth');
placeRoom.addPlayer('koth_p1', 'Alpha Defender');
placeRoom.addPlayer('koth_p2', 'Omega Saboteur');
placeRoom.startGame();

const kothHill = placeRoom.getHillNode();
const p1Faction = placeRoom.getFaction('koth_p1');
const p2Faction = placeRoom.getFaction('koth_p2');

// Give p1 ownership of the hill and energy for walls
kothHill.owner = 'koth_p1';
p1Faction.energy = 500;
const p1OwnedSector = placeRoom.nodes.find(n => n.owner === 'koth_p1' && !n.isHill);

// A. WALL PLACEMENT RESTRICTION ON THE HILL
const wallOnHillResult = placeRoom.deployWall('koth_p1', kothHill.id);
assert.strictEqual(wallOnHillResult, false, 'deployWall on center hill in KOTH must return false');
assert.strictEqual(kothHill.walls.length, 0, 'Center hill must not have any walls');
assert.strictEqual(kothHill.wallHp, 0, 'Center hill wallHp must remain 0');
assert.strictEqual(p1Faction.energy, 500, 'Energy must not be deducted when placing wall on hill fails');

// Wall placement on normal owned sector must succeed
if (p1OwnedSector) {
  const wallOnNormalResult = placeRoom.deployWall('koth_p1', p1OwnedSector.id);
  assert.strictEqual(wallOnNormalResult, true, 'deployWall on regular owned sector must succeed');
  assert.ok(p1OwnedSector.wallHp > 0, 'Regular sector must have wallHp > 0');
}
console.log('✓ Wall placement blocked on center hill in KOTH verified');

// Setup p2 as eliminated phantom saboteur
p2Faction.isEliminated = true;
p2Faction.spite = 300;
p2Faction.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
const otherSector = placeRoom.nodes.find(n => !n.isHill);

// B. FORCE FIELD SHIELD RESTRICTION ON THE HILL
const shieldOnHillResult = placeRoom.castPhantomShield('koth_p2', kothHill.x, kothHill.y, kothHill.id);
assert.strictEqual(shieldOnHillResult, false, 'castPhantomShield on center hill in KOTH must return false');
assert.strictEqual(placeRoom.forceFields.some(f => f.targetNodeId === kothHill.id), false, 'No force field must be placed on center hill');
assert.strictEqual(p2Faction.spite, 300, 'Spite must not be deducted on blocked shield');

// Normal shield on non-hill sector: blocked if owner only has 1 sector, succeeds when player has multiple sectors
kothHill.owner = null; // Ensure koth_p1 only has 1 sector
const shieldOnLastSectorResult = placeRoom.castPhantomShield('koth_p2', otherSector.x, otherSector.y, otherSector.id);
assert.strictEqual(shieldOnLastSectorResult, false, "castPhantomShield on player's only/last sector must return false");

// Give otherSector's owner a second sector
const secondKothSector = placeRoom.nodes.find(n => !n.isHill && n.id !== otherSector.id);
if (secondKothSector && otherSector.owner) secondKothSector.owner = otherSector.owner;

const shieldOnOtherResult = placeRoom.castPhantomShield('koth_p2', otherSector.x, otherSector.y, otherSector.id);
assert.strictEqual(shieldOnOtherResult, true, 'castPhantomShield on non-hill sector with multiple sectors must succeed');
console.log('✓ Force field shield blocked on center hill in KOTH verified');

// C. EMP LOCKDOWN RESTRICTION ON THE HILL
p2Faction.spite = 300;
p2Faction.phantomCooldowns.emp = 0;
const empOnHillResult = placeRoom.castPhantomEmp('koth_p2', kothHill.id);
assert.strictEqual(empOnHillResult, false, 'castPhantomEmp on center hill in KOTH must return false');
assert.strictEqual(placeRoom.empEffects.some(e => e.targetNodeId === kothHill.id), false, 'No EMP must be placed on center hill');
assert.strictEqual(p2Faction.spite, 300, 'Spite must not be deducted on blocked EMP');

// Normal EMP on non-hill sector must succeed
const empOnOtherResult = placeRoom.castPhantomEmp('koth_p2', otherSector.id);
assert.strictEqual(empOnOtherResult, true, 'castPhantomEmp on non-hill sector must succeed');
console.log('✓ EMP lockdown blocked on center hill in KOTH verified');

// D. QUANTUM VORTEX (RIFT) RESTRICTION ON THE HILL
p2Faction.spite = 300;
p2Faction.phantomCooldowns.rift = 0;
const riftOnHillResult = placeRoom.castPhantomRift('koth_p2', kothHill.x, kothHill.y);
assert.strictEqual(riftOnHillResult, false, 'castPhantomRift on center hill in KOTH must return false');
assert.strictEqual(placeRoom.vortices.some(v => Math.hypot(v.x - kothHill.x, v.y - kothHill.y) <= (kothHill.radius + 30)), false, 'No vortex must be placed on center hill');
assert.strictEqual(p2Faction.spite, 300, 'Spite must not be deducted on blocked rift');

// Normal rift away from hill must succeed
const riftAwayResult = placeRoom.castPhantomRift('koth_p2', 100, 100);
assert.strictEqual(riftAwayResult, true, 'castPhantomRift away from hill must succeed');
console.log('✓ Quantum Vortex blocked on center hill in KOTH verified');

// E. NORMAL GAMEPLAY INTACT: ORBITAL KINETIC STRIKE CAN TARGET THE HILL
p2Faction.spite = 300;
p2Faction.phantomCooldowns.orbital = 0;
const orbitalOnHillResult = placeRoom.castPhantomOrbital('koth_p2', kothHill.x, kothHill.y, kothHill.id);
assert.strictEqual(orbitalOnHillResult, true, 'Orbital kinetic strike on hill must succeed as normal gameplay');
console.log('✓ Orbital strikes on center hill intact in KOTH verified');

// 11. Test Reset to Lobby Clears Hill Scores
room.resetToLobby();
assert.strictEqual(room.state, 'lobby', 'Room should be in lobby');
assert.strictEqual(Object.keys(room.hillScores).length, 0, 'Hill scores must be reset to empty');
console.log('✓ Reset to lobby clears hill state verified');

console.log('----------------------------------------------------');
console.log('ALL KING OF THE HILL UNIT TESTS PASSED SUCCESSFULLY! 👑🚀');
console.log('----------------------------------------------------');
