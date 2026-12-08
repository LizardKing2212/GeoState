// test/teamsAndAiming.test.js
// Unit tests for Live Big-Screen Targeting Reticles & Team Conquest Game Mode
const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING TEAMS & LIVE AIMING RETICLE TESTS ---');

// 1. Test Game Mode Selection and Team Balancing
console.log('1. Testing Game Mode Switching and Team Setup...');
const room = new GeoRoom('TEAM_TEST', 'host_socket_1');

const p1 = room.addPlayer('player_1', 'Apex').player;
const p2 = room.addPlayer('player_2', 'Viper').player;
const b1 = room.addAIBot().bot;
const b2 = room.addAIBot().bot;

assert.strictEqual(room.gameMode, 'ffa', 'Default game mode must be FFA');
assert.strictEqual(room.isAllied(p1.id, p2.id), false, 'In FFA, players must NOT be allied');

// Switch to Team Conquest mode
const modeSet = room.setGameMode('teams');
assert.strictEqual(modeSet, true, 'setGameMode(teams) should succeed in lobby');
assert.strictEqual(room.gameMode, 'teams', 'gameMode must be teams');

// Verify team balancing (alternates blue and red)
assert.strictEqual(p1.team, 'team_blue');
assert.strictEqual(p2.team, 'team_red');
assert.strictEqual(b1.team, 'team_blue');
assert.strictEqual(b2.team, 'team_red');

// Verify players retain separate individual colors in teams mode
assert.notStrictEqual(p1.color.id, p2.color.id, 'P1 and P2 must maintain separate individual colors');
assert.notStrictEqual(p1.color.hex, p2.color.hex, 'P1 and P2 color hexes must be distinct');

// Test isAllied
assert.strictEqual(room.isAllied(p1.id, b1.id), true, 'P1 and Bot 1 on Blue Team must be allied');
assert.strictEqual(room.isAllied(p2.id, b2.id), true, 'P2 and Bot 2 on Red Team must be allied');
assert.strictEqual(room.isAllied(p1.id, p2.id), false, 'P1 (Blue) and P2 (Red) must NOT be allied');

// Switch player team
room.setPlayerTeam(p2.id, 'team_blue');
assert.strictEqual(p2.team, 'team_blue', 'P2 should switch to Blue Team');
assert.strictEqual(room.isAllied(p1.id, p2.id), true, 'P1 and P2 now both on Blue must be allied');

// Switch back to FFA
room.setGameMode('ffa');
assert.strictEqual(room.isAllied(p1.id, p2.id), false, 'In FFA, isAllied must return false even if team assigned');
room.setGameMode('teams');
room.setPlayerTeam(p2.id, 'team_red');

console.log('✓ Game Mode and Team assignment verified.');

// 2. Test Live Aiming Reticle Updates & Bluffing
console.log('2. Testing Live Aiming Reticle System (Phone -> Big Screen)...');
room.startGame();

// Player 1 aims at target (1200, 600)
room.updatePlayerAim(p1.id, {
  sourceId: room.nodes[0].id,
  targetPos: { x: 1200, y: 600 },
  targetId: room.nodes[1].id,
  sendAll: false,
  phantomAbility: null
});

assert.strictEqual(room.activeAims.size, 1, 'Should have 1 active aim');
const aim1 = room.activeAims.get(p1.id);
assert(aim1, 'Aim entry must exist');
assert.strictEqual(aim1.playerId, p1.id);
assert.strictEqual(aim1.playerName, p1.name);
assert.strictEqual(aim1.targetPos.x, 1200);
assert.strictEqual(aim1.targetId, room.nodes[1].id);

// Host snapshot must include active aims for big screen rendering
const hostSnap = room.getHostSnapshot();
assert(Array.isArray(hostSnap.activeAims), 'Host snapshot must have activeAims array');
assert.strictEqual(hostSnap.activeAims.length, 1);
assert.strictEqual(hostSnap.activeAims[0].playerName, p1.name);
assert.strictEqual(hostSnap.gameMode, 'teams');
const p1OwnedNode = hostSnap.nodes.find(n => n.owner === p1.id);
assert.ok(p1OwnedNode, 'P1 owned node exists');
assert.strictEqual(p1OwnedNode.ownerTeam, 'team_blue', 'Sector ownerTeam must be team_blue');

// Mobile player snapshot for teammate should include allied aims
const p1Snap = room.getPlayerSnapshot(p1.id);
assert(p1Snap.alliedAims, 'Player snapshot must have alliedAims array');
assert.strictEqual(p1Snap.alliedAims.length, 0, 'P1 has no other Alpha teammate aiming yet');

// Bot 1 (Team Alpha teammate) aims with Send All
room.updatePlayerAim(b1.id, {
  sourceId: null,
  targetPos: { x: 800, y: 400 },
  targetId: room.nodes[2].id,
  sendAll: true,
  phantomAbility: null
});

const p1SnapAfterAllyAim = room.getPlayerSnapshot(p1.id);
assert.strictEqual(p1SnapAfterAllyAim.alliedAims.length, 1, 'P1 should see teammate Bot 1 aiming on mobile radar');
assert.strictEqual(p1SnapAfterAllyAim.alliedAims[0].sendAll, true);

// Aim cancellation
room.cancelPlayerAim(p1.id);
assert.strictEqual(room.activeAims.size, 1);
assert.strictEqual(room.activeAims.has(p1.id), false);

console.log('✓ Live Aiming Reticle and Big Screen broadcasting verified.');

// 3. Test Team Co-op Clashes (Allies do NOT clash, enemies DO clash)
console.log('3. Testing Team Troop Clashes & Passthrough...');
room.units = [];

// Spawn two units on collision path: Unit 1 (P1 Alpha) and Unit 2 (Bot 1 Alpha)
room.units.push({
  id: 101,
  ownerId: p1.id,
  color: p1.color,
  x: 500,
  y: 500,
  vx: 1,
  vy: 0,
  speed: 150,
  targetNodeId: room.nodes[1].id,
  sourceNodeId: room.nodes[0].id,
  alive: true
});

room.units.push({
  id: 102,
  ownerId: b1.id, // Teammate!
  color: b1.color,
  x: 510,
  y: 500,
  vx: -1,
  vy: 0,
  speed: 150,
  targetNodeId: room.nodes[0].id,
  sourceNodeId: room.nodes[1].id,
  alive: true
});

// Update clashes
room.update(0.016);
assert.strictEqual(room.units[0].alive, true, 'Allied units within clash distance must NOT destroy each other!');
assert.strictEqual(room.units[1].alive, true, 'Allied units within clash distance must NOT destroy each other!');

// Now change Unit 2 to enemy (P2 Omega)
room.units[1].ownerId = p2.id;
room.units[1].color = p2.color;
room.update(0.016);
assert.strictEqual(room.units.length, 0, 'Both enemy units should clash 1-for-1 and be removed');
assert(room.frameEvents.some(e => e.type === 'clash'), 'Clash event must be emitted');

console.log('✓ Team troop collision and 1-for-1 opposing clash verified.');

// 4. Test Friendly Reinforcement to Teammate Sector
console.log('4. Testing Friendly Reinforcement to Teammate Sector...');
room.units = [];
const allyNode = room.nodes[1];
allyNode.owner = b1.id; // Owned by Team Alpha teammate
allyNode.garrison = 20;

// P1 (Team Alpha) unit arrives at ally node
room.units.push({
  id: 201,
  ownerId: p1.id,
  color: p1.color,
  x: allyNode.x,
  y: allyNode.y,
  vx: 0,
  vy: 0,
  speed: 0,
  targetNodeId: allyNode.id,
  sourceNodeId: room.nodes[0].id,
  alive: true
});

room.update(0.016);
assert.strictEqual(allyNode.owner, b1.id, 'Teammate node must remain owned by teammate');
assert.strictEqual(allyNode.garrison, 21, 'Sending troops to teammate must REINFORCE garrison (+1)');

console.log('✓ Friendly teammate reinforcement verified.');

// 4b. Test Controlling / Moving Teammate's Sector Troops As If Your Own
console.log('4b. Testing Moving Teammate Sector Troops As Own...');
const enemyTargetNode = room.nodes.find(n => n.owner === p2.id);
assert.ok(enemyTargetNode, 'Enemy node must exist');
const initialAllyGarrison = allyNode.garrison;

// P1 dispatches attack from B1's sector (allyNode)
const teammateMoveSuccess = room.launchAttack(p1.id, allyNode.id, enemyTargetNode.id, 0.5);
assert.strictEqual(teammateMoveSuccess, true, 'Teammate must be allowed to move troops from ally sector');
assert.ok(allyNode.garrison < initialAllyGarrison, 'Ally node garrison should decrease when teammate commands it');
assert.ok(room.streamJobs.some(j => j.sourceNodeId === allyNode.id), 'Stream job should be dispatched from ally node');
console.log('✓ Teammate successfully moved sector troops from ally node as if their own.');

// 5. Test Allied Team Victory Resolution
console.log('5. Testing Team Victory Resolution...');
// Set Blue Team to own 90% of nodes
const totalNodes = room.nodes.length;
const blueTargetNodes = Math.ceil(totalNodes * 0.9);

room.nodes.forEach((n, idx) => {
  if (idx < blueTargetNodes) {
    n.owner = (idx % 2 === 0) ? p1.id : b1.id; // Split between P1 and Bot 1
    n.garrison = 30;
  } else {
    n.owner = p2.id;
    n.garrison = 5;
  }
});

room.gameTime = 12.0;
room.units = [];
room.streamJobs = [];
room.checkVictory();

assert.strictEqual(room.state, 'game_over', 'Team owning 90% of galaxy must trigger game_over');
assert(room.winner, 'Winner must exist');
assert.strictEqual(room.winner.isTeam, true, 'Winner must be marked as isTeam');
assert.strictEqual(room.winner.teamId, 'team_blue', 'Winning team must be team_blue');
assert(room.winner.members.some(m => m.id === p1.id), 'P1 must be in winning team members');
assert(room.winner.members.some(m => m.id === b1.id), 'Bot 1 must be in winning team members');

console.log('✓ Allied Team Victory resolution verified.');

// 6. Test Eliminated Player Phantom Effects Friendly Fire Protections in Team Mode
console.log('6. Testing Eliminated Player Phantom Effects Friendly Fire Protections in Teams Mode...');
const phantomRoom = new GeoRoom('PHANTOM_TEAM_TEST', 'host_phantom_socket');
const blueP1 = phantomRoom.addPlayer('blue_p1', 'AlphaLeader').player;
const blueP2 = phantomRoom.addPlayer('blue_p2', 'AlphaWingman').player;
const redP1 = phantomRoom.addPlayer('red_p1', 'OmegaLeader').player;
const redP2 = phantomRoom.addPlayer('red_p2', 'OmegaWingman').player;

phantomRoom.setGameMode('teams');
phantomRoom.setPlayerTeam(blueP1.id, 'team_blue');
phantomRoom.setPlayerTeam(blueP2.id, 'team_blue');
phantomRoom.setPlayerTeam(redP1.id, 'team_red');
phantomRoom.setPlayerTeam(redP2.id, 'team_red');
assert.strictEqual(blueP1.team, 'team_blue');
assert.strictEqual(blueP2.team, 'team_blue');
assert.strictEqual(redP1.team, 'team_red');
assert.strictEqual(redP2.team, 'team_red');

phantomRoom.startGame();
// Pass 10s starting shield period so shields don't interfere
phantomRoom.gameTime = 15.0;
phantomRoom.nodes.forEach(n => { n.invulnerabilityTimer = 0; });

// Eliminate blueP1: 0 nodes owned, marked as eliminated
phantomRoom.nodes.forEach(n => {
  n.owner = null;
  n.garrison = 20;
});
const blueNode = phantomRoom.nodes[0];
blueNode.owner = blueP2.id; // Owned by teammate blueP2
blueNode.garrison = 40;

const redNode = phantomRoom.nodes[1];
redNode.owner = redP1.id; // Owned by enemy redP1
redNode.garrison = 40;

// Setup blueP1 eliminated with ample spite
blueP1.isEliminated = true;
blueP1.spite = 500;
blueP1.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

// 6a. Test EMP Lockdown cannot target allied sector
console.log('  6a. Testing EMP Lockdown friendly fire protections...');
const empAllyResult = phantomRoom.castPhantomEmp(blueP1.id, blueNode.id);
assert.strictEqual(empAllyResult, false, 'castPhantomEmp must reject targeting an allied sector');
assert.strictEqual(blueP1.spite, 500, 'Spite must not be deducted on blocked allied cast');
assert.strictEqual(phantomRoom.empEffects.length, 0, 'No EMP effect created on ally sector');

// Target enemy sector should succeed
const empEnemyResult = phantomRoom.castPhantomEmp(blueP1.id, redNode.id);
assert.strictEqual(empEnemyResult, true, 'castPhantomEmp must allow targeting enemy sector');
assert(phantomRoom.empEffects.some(e => e.targetNodeId === redNode.id), 'EMP effect placed on enemy sector');

// 6b. Test Orbital Strike cannot target allied sector
console.log('  6b. Testing Orbital Strike cannot target allied sector...');
blueP1.spite = 500;
blueP1.phantomCooldowns.orbital = 0;
const orbAllyDirect = phantomRoom.castPhantomOrbital(blueP1.id, blueNode.x, blueNode.y, blueNode.id);
assert.strictEqual(orbAllyDirect, false, 'castPhantomOrbital must reject targeting allied sector directly');
assert.strictEqual(blueP1.spite, 500, 'Spite must not be deducted when aiming at allied sector');

const orbAllyCoords = phantomRoom.castPhantomOrbital(blueP1.id, blueNode.x + 5, blueNode.y + 5, null);
assert.strictEqual(orbAllyCoords, false, 'castPhantomOrbital must reject targeting coordinates near allied sector');

// Test Orbital Strike blast does not harm allied units
console.log('  6b-2. Testing Orbital Strike blast does not harm allied units...');
// Pick genuine open space away from all sectors regardless of randomized map layout
let orbX = 800, orbY = 800;
outerOrbSearch:
for (let cy = 200; cy <= 1150; cy += 75) {
  for (let cx = 250; cx <= 2150; cx += 75) {
    if (phantomRoom.nodes.every(n => Math.hypot(n.x - cx, n.y - cy) > (n.radius + 80))) {
      orbX = cx;
      orbY = cy;
      break outerOrbSearch;
    }
  }
}
const orbEnemyResult = phantomRoom.castPhantomOrbital(blueP1.id, orbX, orbY, null);
assert.strictEqual(orbEnemyResult, true, 'Orbital strike in open space allowed');
const activeOrb = phantomRoom.orbitalStrikes.find(s => s.x === orbX && s.y === orbY);
assert.ok(activeOrb, 'Orbital strike created');

// Faraway target node so units do not prematurely arrive at a node
const farTargetNode = phantomRoom.nodes[phantomRoom.nodes.length - 1];

// Place an allied unit and enemy unit within blast radius (radius 130), separated so they do not clash with each other
phantomRoom.units = [
  { id: 901, ownerId: blueP2.id, color: blueP2.color, x: orbX + 40, y: orbY, vx: 0, vy: 0, speed: 0, targetNodeId: farTargetNode.id, alive: true }, // Ally
  { id: 902, ownerId: redP1.id, color: redP1.color, x: orbX - 40, y: orbY, vx: 0, vy: 0, speed: 0, targetNodeId: farTargetNode.id, alive: true }   // Enemy
];

// Fast-forward orbital strike timer to detonation (strike delay is 1.3s)
activeOrb.timer = 1.25;
phantomRoom.update(0.1);
const allyUnitAfterOrb = phantomRoom.units.find(u => u.id === 901);
const enemyUnitAfterOrb = phantomRoom.units.find(u => u.id === 902);
assert.ok(allyUnitAfterOrb && allyUnitAfterOrb.alive, 'Allied unit in blast radius must NOT be destroyed by teammate orbital strike');
assert.ok(!enemyUnitAfterOrb || !enemyUnitAfterOrb.alive, 'Enemy unit in blast radius must be destroyed by orbital strike');

// 6c. Test Quantum Vortex does not swallow allied units
console.log('  6c. Testing Quantum Vortex does not swallow allied units...');
blueP1.spite = 500;
blueP1.phantomCooldowns.rift = 0;
const riftX = 600, riftY = 600;
const riftCast = phantomRoom.castPhantomRift(blueP1.id, riftX, riftY);
assert.strictEqual(riftCast, true, 'castPhantomRift should succeed');

phantomRoom.units = [
  { id: 903, ownerId: blueP2.id, color: blueP2.color, x: riftX + 30, y: riftY, vx: 0, vy: 0, speed: 0, targetNodeId: farTargetNode.id, alive: true }, // Ally
  { id: 904, ownerId: redP1.id, color: redP1.color, x: riftX - 30, y: riftY, vx: 0, vy: 0, speed: 0, targetNodeId: farTargetNode.id, alive: true }   // Enemy
];
phantomRoom.update(0.1);
const allyUnitAfterVortex = phantomRoom.units.find(u => u.id === 903);
const enemyUnitAfterVortex = phantomRoom.units.find(u => u.id === 904);
assert.ok(allyUnitAfterVortex && allyUnitAfterVortex.alive, 'Allied unit inside vortex radius must NOT be sucked in or destroyed');
assert.ok(!enemyUnitAfterVortex || !enemyUnitAfterVortex.alive, 'Enemy unit inside vortex radius must be destroyed');

// 6d. Test Hellfire Missiles do not damage allied sectors or units
console.log('  6d. Testing Hellfire Missiles friendly fire protection...');
const initialBlueGarrison = blueNode.garrison;
phantomRoom.units = [
  { id: 905, ownerId: blueP2.id, color: blueP2.color, x: blueNode.x + 25, y: blueNode.y, vx: 0, vy: 0, speed: 0, targetNodeId: farTargetNode.id, alive: true }, // Ally at impact
  { id: 906, ownerId: redP1.id, color: redP1.color, x: blueNode.x - 25, y: blueNode.y, vx: 0, vy: 0, speed: 0, targetNodeId: farTargetNode.id, alive: true }   // Enemy at impact
];

// Inject a missile detonating directly at blueNode
phantomRoom.fireMissiles.push({
  id: 'missile_test_1',
  casterId: blueP1.id,
  casterName: blueP1.name,
  startX: blueNode.x,
  startY: 0,
  targetX: blueNode.x,
  targetY: blueNode.y,
  progress: 0.99,
  duration: 1.0,
  blastRadius: 50
});

phantomRoom.update(0.05); // Detonates missile
assert.strictEqual(blueNode.garrison, initialBlueGarrison, 'Allied sector garrison must NOT take damage from teammate missile');
const allyUnitAfterMissile = phantomRoom.units.find(u => u.id === 905);
const enemyUnitAfterMissile = phantomRoom.units.find(u => u.id === 906);
assert.ok(allyUnitAfterMissile && allyUnitAfterMissile.alive, 'Allied unit must NOT be destroyed by teammate missile blast');
assert.ok(!enemyUnitAfterMissile || !enemyUnitAfterMissile.alive, 'Enemy unit must be destroyed by missile blast');

// 6e. Test Force Field allows allied units to pass through without deflection
console.log('  6e. Testing Force Field allows allied units to pass through (and last sector shield restrictions)...');
blueP1.spite = 500;
blueP1.phantomCooldowns.shield = 0;

// Blue Team only owns 1 sector (blueNode), so shield must be rejected!
const shieldLastSectorResult = phantomRoom.castPhantomShield(blueP1.id, blueNode.x, blueNode.y, blueNode.id);
assert.strictEqual(shieldLastSectorResult, false, "Cannot place Force Field on a team's last remaining sector");
assert.strictEqual(blueP1.spite, 500, "Spite must not be deducted on blocked last sector shield");

// Give Blue Team a second sector so they have > 1 sector
const blueNode2 = phantomRoom.nodes[2];
blueNode2.owner = blueP2.id;
blueNode2.garrison = 25;

// Now that Blue Team has 2 sectors, shielding blueNode should succeed!
const shieldCast = phantomRoom.castPhantomShield(blueP1.id, blueNode.x, blueNode.y, blueNode.id);
assert.strictEqual(shieldCast, true, 'Eliminated player CAN shield allied sector when team has multiple sectors');

// Allied unit moves across the shield border
const allyCrossingUnit = {
  id: 907,
  ownerId: blueP2.id,
  color: blueP2.color,
  x: blueNode.x + 60, // near radius of 64
  y: blueNode.y,
  vx: -1,
  vy: 0,
  speed: 150,
  targetNodeId: blueNode.id,
  alive: true
};
// Enemy unit also moves across
const enemyCrossingUnit = {
  id: 908,
  ownerId: redP1.id,
  color: redP1.color,
  x: blueNode.x + 60,
  y: blueNode.y,
  vx: -1,
  vy: 0,
  speed: 150,
  targetNodeId: blueNode.id,
  alive: true
};

phantomRoom.units = [allyCrossingUnit, enemyCrossingUnit];
phantomRoom.checkUnitForceFields();
assert.strictEqual(allyCrossingUnit.alive, true, 'Allied unit must survive force field');
assert.strictEqual(enemyCrossingUnit.alive, false, 'Enemy unit MUST be destroyed/deflected by force field');

console.log('✓ All 5 Phantom Saboteur friendly fire protections verified in Team Conquest mode.');

console.log('----------------------------------------------------');
console.log('ALL TEAMS & LIVE AIMING TESTS PASSED! 🤝🎯🚀');
console.log('----------------------------------------------------');
