const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('Testing Force Field and Kinetic Wall Features...');

// Test 1: Wall deployment and energy deduction
{
  const room = new GeoRoom('WALL01', 'host1');
  const r1 = room.addPlayer('p1', 'Player 1');
  const r2 = room.addPlayer('p2', 'Player 2');
  assert.strictEqual(r1.success, true);
  assert.strictEqual(r2.success, true);
  room.startGame();

  const p1 = room.getFaction('p1');
  p1.energy = 200;

  const p1Node = room.nodes.find(n => n.owner === 'p1');
  assert(p1Node, 'P1 must have a starting node');
  assert.strictEqual(p1Node.wallHp, 0, 'Initial wall HP must be 0');

  // Deploy wall
  const ok = room.deployWall('p1', p1Node.id);
  assert.strictEqual(ok, true, 'deployWall should succeed for owned node with 200 energy');
  assert.strictEqual(p1.energy, 50, 'Energy should decrease from 200 to 50 (cost is 150)');
  assert.strictEqual(p1Node.wallHp, 30, 'Wall HP should be 30');

  // Cannot deploy on enemy node
  const p2Node = room.nodes.find(n => n.owner === 'p2');
  p1.energy = 200;
  const failEnemy = room.deployWall('p1', p2Node.id);
  assert.strictEqual(failEnemy, false, 'Cannot deploy wall on enemy node');

  // Cannot deploy without enough energy
  p1.energy = 100;
  const failEnergy = room.deployWall('p1', p1Node.id);
  assert.strictEqual(failEnergy, false, 'Cannot deploy wall without 150 energy');

  console.log('  ✓ Test 1: Wall deployment & energy economics passed');
}

// Test 2: Hostile troops collision with Wall (damages wall 1-for-1 and removes troop)
{
  const room = new GeoRoom('WALL02', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.addPlayer('p2', 'Player 2');
  room.startGame();

  const p1 = room.getFaction('p1');
  const p1Node = room.nodes.find(n => n.owner === 'p1');
  p1Node.garrison = 20;
  p1.energy = 200;
  room.deployWall('p1', p1Node.id);
  const initialGarrison = p1Node.garrison;

  const wallHitInfo = room.findTargetWallCollision(p1Node, p1Node.x + 200, p1Node.y);
  assert(wallHitInfo, 'Must find facing wall line');

  // Dispatch 10 enemy troops from P2 toward P1 node arriving at the East wall
  for (let i = 0; i < 10; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'p2',
      color: { hex: '#ff2e63' },
      x: p1Node.x + wallHitInfo.dist,
      y: p1Node.y,
      vx: -1,
      vy: 0,
      speed: 100,
      targetNodeId: p1Node.id,
      alive: true
    });
  }

  assert.strictEqual(room.units.length, 10);

  // Run simulation frame
  room.update(0.033);

  // All 10 enemy troops should have collided with wall and been removed
  assert.strictEqual(room.units.length, 0, 'All 10 colliding enemy troops must be removed');
  const hitWall = p1Node.walls.find(w => w.hp < 30);
  assert(hitWall, 'One wall line must have absorbed the attack');
  assert.strictEqual(hitWall.hp, 20, 'Attacked wall line should decrease by 10 (from 30 to 20)');
  assert.strictEqual(p1Node.walls.filter(w => w.hp === 30).length, p1Node.walls.length - 1, 'Other wall lines remain at 30 HP');
  assert.strictEqual(p1Node.garrison, initialGarrison, 'Citadel garrison must remain untouched while wall stands');

  console.log('  ✓ Test 2: Hostile troops colliding with wall damages wall and removes troops');
}

// Test 3: Wall breach after 30 enemy troops collide
{
  const room = new GeoRoom('WALL03', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.addPlayer('p2', 'Player 2');
  room.startGame();
  room.forceFields = []; // Clear initial starting shields for wall-breach physics test

  const p1 = room.getFaction('p1');
  p1.energy = 200;
  const p1Node = room.nodes.find(n => n.owner === 'p1');
  p1Node.garrison = 10;
  room.deployWall('p1', p1Node.id);

  // Weakened wall line facing East with only 5 HP left
  const wallHitInfo = room.findTargetWallCollision(p1Node, p1Node.x + 200, p1Node.y);
  assert(wallHitInfo, 'Must find facing wall line');
  wallHitInfo.wall.hp = 5;

  // Dispatch 5 troops arriving at this specific wall line to breach it
  for (let i = 0; i < 5; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'p2',
      color: { hex: '#ff2e63' },
      x: p1Node.x + wallHitInfo.dist,
      y: p1Node.y,
      vx: -1,
      vy: 0,
      speed: 100,
      targetNodeId: p1Node.id,
      alive: true
    });
  }

  const events = room.update(0.033);
  assert.strictEqual(wallHitInfo.wall.hp, 0, 'Attacked wall line should be breached (0 HP)');
  assert(events.some(e => e.type === 'wall_breached'), 'wall_breached event must be emitted');
  assert.strictEqual(p1Node.garrison, 10, 'Garrison untouched on exact breach');

  // Now subsequent 3 enemy troops reach the center garrison directly through the breached wall
  for (let i = 0; i < 3; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'p2',
      color: { hex: '#ff2e63' },
      x: p1Node.x + p1Node.radius + 5,
      y: p1Node.y,
      vx: -1,
      vy: 0,
      speed: 100,
      targetNodeId: p1Node.id,
      alive: true
    });
  }

  room.update(0.033);
  assert.strictEqual(p1Node.garrison, 7, 'After wall breach, troops damage citadel garrison (10 - 3 = 7)');

  console.log('  ✓ Test 3: Wall breach event & subsequent garrison damage verified');
}

// Test 4: Friendly reinforcements pass through wall safely
{
  const room = new GeoRoom('WALL04', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.startGame();

  const p1Node = room.nodes.find(n => n.owner === 'p1');
  p1Node.garrison = 10;
  p1Node.wallHp = 30;

  // Friendly reinforcement arriving from P1
  room.units.push({
    id: room.unitIdCounter++,
    ownerId: 'p1',
    color: { hex: '#00f0ff' },
    x: p1Node.x + p1Node.radius + 5,
    y: p1Node.y,
    vx: -1,
    vy: 0,
    speed: 100,
    targetNodeId: p1Node.id,
    alive: true
  });

  room.update(0.033);
  assert.strictEqual(p1Node.wallHp, 30, 'Friendly troops must not damage wall');
  assert.strictEqual(p1Node.garrison, 11, 'Friendly reinforcements must enter garrison');

  console.log('  ✓ Test 4: Friendly reinforcement passes cleanly through wall');
}

// Test 5: Eliminated Player Force Field (10s impenetrable barrier)
{
  const room = new GeoRoom('SHIELD01', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.addPlayer('p2', 'Player 2');
  room.startGame();
  room.forceFields = []; // Clear initial starting shields to test rogue phantom shield deployment

  const p1 = room.getFaction('p1');
  const p2 = room.getFaction('p2');

  // Eliminate P2 so P2 becomes a Rogue Phantom
  p2.isEliminated = true;
  p2.spite = 100;
  p2.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

  const targetNode = room.nodes.find(n => n.owner === 'p1');
  targetNode.garrison = 15;
  targetNode.wallHp = 20;

  // Verify that if P1 only has 1 sector, Force Field is blocked across the whole game!
  const blockedLastSector = room.castPhantomShield('p2', targetNode.x, targetNode.y, targetNode.id);
  assert.strictEqual(blockedLastSector, false, "Cannot place Force Field on a player's only/last sector");
  assert.strictEqual(p2.spite, 100, "Spite must not be deducted on blocked last sector shield");

  // Give P1 a second sector so targetNode is not their last sector
  const p1SecondNode = room.nodes.find(n => n.id !== targetNode.id && !n.owner);
  if (p1SecondNode) p1SecondNode.owner = 'p1';

  // Cast Force Field on P1's sector
  const ok = room.castPhantomShield('p2', targetNode.x, targetNode.y, targetNode.id);
  assert.strictEqual(ok, true, 'castPhantomShield should succeed');
  assert.strictEqual(p2.spite, 50, 'Spite should decrease by 50');
  assert.strictEqual(room.forceFields.length, 1, 'Force field should be registered');
  assert.strictEqual(room.forceFields[0].timer, 10.0, 'Force field duration should be 10.0 seconds');

  // 5 enemy troops attack targetNode
  for (let i = 0; i < 5; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'enemy_faction',
      color: { hex: '#f59e0b' },
      x: targetNode.x + targetNode.radius + 20,
      y: targetNode.y,
      vx: -1,
      vy: 0,
      speed: 100,
      targetNodeId: targetNode.id,
      alive: true
    });
  }

  const events = room.update(0.033);

  // All 5 hostile units should have been deflected by the force field
  assert.strictEqual(room.units.length, 0, 'All units should be destroyed/deflected by force field');
  assert.strictEqual(targetNode.wallHp, 20, 'Wall should take 0 damage while force field is active');
  assert.strictEqual(targetNode.garrison, 15, 'Garrison should take 0 damage while force field is active');
  assert(events.some(e => e.type === 'force_field_deflect'), 'force_field_deflect event must be emitted');

  // Advance time past 10 seconds
  for (let t = 0; t < 11; t++) {
    room.update(1.0);
  }

  assert.strictEqual(room.forceFields.length, 0, 'Force field should expire after 10 seconds');

  console.log('  ✓ Test 5: 10-second Force Field impenetrable defense and expiration verified');
}

// Test 6: Host and Player snapshot includes wallHp, wallMaxHp, forceFields
{
  const room = new GeoRoom('SNAP01', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.startGame();

  const node = room.nodes[0];
  node.wallHp = 25;
  node.wallMaxHp = 30;

  const hostSnap = room.getHostSnapshot();
  const playerSnap = room.getPlayerSnapshot('p1');

  assert(hostSnap.forceFields !== undefined, 'Host snapshot must contain forceFields');
  assert(playerSnap.forceFields !== undefined, 'Player snapshot must contain forceFields');

  const snapNodeHost = hostSnap.nodes.find(n => n.id === node.id);
  const snapNodePlayer = playerSnap.nodes.find(n => n.id === node.id);

  assert.strictEqual(snapNodeHost.wallHp, 25, 'Host snap node must have wallHp');
  assert.strictEqual(snapNodeHost.wallMaxHp, 30, 'Host snap node must have wallMaxHp');
  assert.strictEqual(snapNodePlayer.wallHp, 25, 'Player snap node must have wallHp');
  assert.strictEqual(snapNodePlayer.wallMaxHp, 30, 'Player snap node must have wallMaxHp');

  console.log('  ✓ Test 6: Snapshot data structures verified');
}

// Test 7: Significantly reduced cooldowns for eliminated players
{
  const room = new GeoRoom('CD01', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.addPlayer('p2', 'Player 2');
  room.addPlayer('p3', 'Player 3');
  room.startGame();

  const p2 = room.getFaction('p2');
  p2.isEliminated = true;
  p2.spite = 500;
  p2.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

  // Check constants are significantly reduced
  assert.strictEqual(GEO_CONSTANTS.PHANTOM_ABILITIES.emp.cooldown, 3.5, 'EMP cooldown should be 3.5s');
  assert.strictEqual(GEO_CONSTANTS.PHANTOM_ABILITIES.rift.cooldown, 4.5, 'Rift cooldown should be 4.5s');
  assert.strictEqual(GEO_CONSTANTS.PHANTOM_ABILITIES.shield.cooldown, 5.0, 'Shield cooldown should be 5.0s');
  assert.strictEqual(GEO_CONSTANTS.PHANTOM_ABILITIES.orbital.cooldown, 7.0, 'Orbital cooldown should be 7.0s');

  const node = room.nodes[0];
  const secondNode = room.nodes.find(n => n.id !== node.id && !n.owner);
  if (secondNode && node.owner) secondNode.owner = node.owner;

  room.castPhantomEmp('p2', node.id);
  assert.strictEqual(p2.phantomCooldowns.emp, 3.5);

  room.castPhantomRift('p2', 500, 500);
  assert.strictEqual(p2.phantomCooldowns.rift, 4.5);

  room.castPhantomShield('p2', node.x, node.y, node.id);
  assert.strictEqual(p2.phantomCooldowns.shield, 5.0);

  room.castPhantomOrbital('p2', node.x, node.y, node.id);
  assert.strictEqual(p2.phantomCooldowns.orbital, 7.0);

  // Keep simulation active (P1 and P3 active, P2 eliminated)
  room.nodes.forEach(n => { n.owner = null; });
  room.nodes[0].owner = 'p1';
  room.nodes[1].owner = 'p3';
  room.nodes[2].owner = 'p1';
  room.units = [];
  room.streamJobs = [];
  room.gameTime = 10.0;

  room.update(3.6);
  assert.strictEqual(p2.phantomCooldowns.emp, 0, 'EMP should be off cooldown after 3.6s');
  assert.ok(p2.phantomCooldowns.rift <= 1.0, 'Rift cooldown should be almost done');
  assert.ok(p2.phantomCooldowns.orbital <= 3.5, 'Orbital cooldown should be halved');

  // Update another 3.5s (total 7.1s)
  room.update(3.5);
  assert.strictEqual(p2.phantomCooldowns.rift, 0, 'Rift should be off cooldown');
  assert.strictEqual(p2.phantomCooldowns.shield, 0, 'Shield should be off cooldown');
  assert.strictEqual(p2.phantomCooldowns.orbital, 0, 'Orbital should be off cooldown');

  console.log('  ✓ Test 7: Significantly reduced cooldowns verified');
}

// Test 8: Multi-directional Wall Isolation: When one wall line falls, other perimeter walls still defend!
{
  const room = new GeoRoom('WALL08', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.addPlayer('p2', 'Player 2');
  room.startGame();
  room.forceFields = []; // Clear initial starting shields for directional wall physics test

  const p1 = room.getFaction('p1');
  p1.energy = 200;
  const p1Node = room.nodes.find(n => n.owner === 'p1');
  p1Node.garrison = 25;
  room.deployWall('p1', p1Node.id);

  assert(p1Node.walls.length >= 3, 'Wall perimeter must have multiple boundary segments surrounding sector');
  assert.strictEqual(p1Node.walls.every(w => w.hp === 30), true, 'All initial wall segments start at 30 HP');

  // Find East wall facing (p1Node.x + 200, p1Node.y)
  const eastHit = room.findTargetWallCollision(p1Node, p1Node.x + 200, p1Node.y);
  assert(eastHit, 'Must find East wall segment');
  const eastWall = eastHit.wall;

  // Find West wall facing (p1Node.x - 200, p1Node.y)
  const westHit = room.findTargetWallCollision(p1Node, p1Node.x - 200, p1Node.y);
  assert(westHit, 'Must find West wall segment');
  const westWall = westHit.wall;
  assert.notStrictEqual(eastWall.id, westWall.id, 'East and West wall lines must be distinct entities');

  // Simulate East wall falling (0 HP breached)
  eastWall.hp = 0;

  // Attack 1: Dispatch 10 enemy troops attacking from the WEST
  for (let i = 0; i < 10; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'p2',
      color: { hex: '#ff2e63' },
      x: p1Node.x - westHit.dist,
      y: p1Node.y,
      vx: 1,
      vy: 0,
      speed: 100,
      targetNodeId: p1Node.id,
      alive: true
    });
  }

  room.update(0.033);

  // West wall should absorb all 10 troops: garrison untouched, West wall reduced from 30 to 20
  assert.strictEqual(room.units.length, 0, 'West wall must destroy all 10 colliding troops');
  assert.strictEqual(westWall.hp, 20, 'West wall HP must decrease from 30 to 20');
  assert.strictEqual(p1Node.garrison, 25, 'Citadel garrison untouched because West wall is defending');

  // Attack 2: Dispatch 2 enemy troops attacking through the fallen EAST breach
  for (let i = 0; i < 2; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'p2',
      color: { hex: '#ff2e63' },
      x: p1Node.x + p1Node.radius + 5,
      y: p1Node.y,
      vx: -1,
      vy: 0,
      speed: 100,
      targetNodeId: p1Node.id,
      alive: true
    });
  }

  room.update(0.033);

  // East troops penetrated the fallen wall and damaged the garrison (25 - 2 = 23)
  assert.strictEqual(p1Node.garrison, 23, 'Citadel garrison takes damage through fallen East breach');
  assert.strictEqual(westWall.hp, 20, 'West wall line remains standing at 20 HP defending its sector edge');

  console.log('  ✓ Test 8: Directional wall isolation verified: fallen wall does not compromise other wall lines');
}

// Test 9: Universal Collision: Enemy troops targeting a DIFFERENT sector collide with any hostile wall they hit!
{
  const room = new GeoRoom('WALL09', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.addPlayer('p2', 'Player 2');
  room.startGame();

  // Set up 3 nodes in a line: Node A (P2 origin) -> Node B (P1 with walls) -> Node C (Target sector)
  const nodeA = room.nodes[0];
  const nodeB = room.nodes[1];
  const nodeC = room.nodes[2];

  nodeA.owner = 'p2';
  nodeA.x = 200;
  nodeA.y = 500;

  nodeB.owner = 'p1';
  nodeB.x = 600;
  nodeB.y = 500;
  nodeB.polygon = null; // Recompute polygon at (600, 500)
  nodeB.garrison = 20;

  nodeC.owner = null; // Neutral or other sector
  nodeC.x = 1000;
  nodeC.y = 500;
  nodeC.polygon = null;
  nodeC.garrison = 15;

  const p1 = room.getFaction('p1');
  p1.energy = 200;
  room.deployWall('p1', nodeB.id);

  // Identify West wall of Node B facing Node A
  const westHit = room.findTargetWallCollision(nodeB, nodeA.x, nodeA.y);
  assert(westHit, 'Must find West wall of Node B');
  const westWall = westHit.wall;
  assert.strictEqual(westWall.hp, 30, 'West wall starts at 30 HP');

  // P2 dispatches 8 troops targeting Node C (NOT Node B!)
  for (let i = 0; i < 8; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'p2',
      color: { hex: '#ff2e63' },
      x: nodeB.x - westHit.dist, // arriving at Node B's west wall
      y: nodeB.y,
      vx: 1, // moving eastward toward Node C
      vy: 0,
      speed: 100,
      targetNodeId: nodeC.id, // TARGET IS NODE C, NOT NODE B!
      alive: true
    });
  }

  assert.strictEqual(room.units.length, 8);
  const events = room.update(0.033);

  // Even though troops were targeting Node C, they collided with Node B's wall because Node B is enemy!
  assert.strictEqual(room.units.length, 0, 'All 8 troops targeting Node C must be destroyed by Node B wall');
  assert.strictEqual(westWall.hp, 22, 'Node B West wall must take 8 damage (30 - 8 = 22)');
  assert.strictEqual(nodeC.garrison, 15, 'Node C garrison untouched because troops were intercepted by Node B');
  assert(events.some(e => e.type === 'wall_hit' && e.nodeId === nodeB.id), 'wall_hit event must be emitted for Node B');

  console.log('  ✓ Test 9: Universal collision verified: enemy troops targeting Node C collided with Node B walls');
}

// Test 10: Team Conquest: Allies pass through non-target walls freely, enemies collide
{
  const room = new GeoRoom('WALL10', 'host1');
  room.setGameMode('teams');
  room.addPlayer('p1', 'Player 1'); // Team Alpha
  room.addPlayer('p2', 'Player 2'); // Team Omega
  room.addPlayer('p3', 'Player 3'); // Team Alpha (P1's teammate)
  room.startGame();

  const nodeB = room.nodes[1];
  nodeB.owner = 'p1'; // Team Alpha
  nodeB.x = 600;
  nodeB.y = 500;
  nodeB.polygon = null;
  nodeB.garrison = 20;

  const nodeC = room.nodes[2];
  nodeC.x = 1000;
  nodeC.y = 500;
  nodeC.polygon = null;

  const p1 = room.getFaction('p1');
  p1.energy = 200;
  room.deployWall('p1', nodeB.id);

  const westHit = room.findTargetWallCollision(nodeB, 200, 500);
  assert(westHit, 'Must find West wall');
  const westWall = westHit.wall;
  assert.strictEqual(westWall.hp, 30);

  // 1. Ally P3 (Team Alpha) sends 5 troops to Node C across Node B
  for (let i = 0; i < 5; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'p3', // Teammate!
      color: { hex: '#00f0ff' },
      x: nodeB.x - westHit.dist,
      y: nodeB.y,
      vx: 1,
      vy: 0,
      speed: 100,
      targetNodeId: nodeC.id,
      alive: true
    });
  }

  room.update(0.033);

  // Ally troops must NOT collide with ally walls
  assert.strictEqual(westWall.hp, 30, 'Ally troops must not damage Node B wall');
  assert.strictEqual(room.units.length, 5, 'Ally troops must pass through Node B wall unharmed');

  // Clear ally units
  room.units = [];

  // 2. Enemy P2 (Team Omega) sends 5 troops to Node C across Node B
  for (let i = 0; i < 5; i++) {
    room.units.push({
      id: room.unitIdCounter++,
      ownerId: 'p2', // Enemy!
      color: { hex: '#ff2e63' },
      x: nodeB.x - westHit.dist,
      y: nodeB.y,
      vx: 1,
      vy: 0,
      speed: 100,
      targetNodeId: nodeC.id,
      alive: true
    });
  }

  room.update(0.033);

  // Enemy troops must collide and damage wall
  assert.strictEqual(room.units.length, 0, 'Enemy troops targeting Node C must be destroyed by Node B wall');
  assert.strictEqual(westWall.hp, 25, 'Node B West wall must take 5 damage from enemy troops (30 - 5 = 25)');

  console.log('  ✓ Test 10: Team Conquest verified: allies pass through non-target walls freely, enemies collide');
}

// Test 11: Wall Spam Balancing: 5s Cooldown and Fixed Energy Cost of 150⚡
{
  const room = new GeoRoom('WALL11', 'host1');
  room.addPlayer('p1', 'Player 1');
  room.addPlayer('p2', 'Player 2');
  room.startGame();

  // Give P1 two owned nodes
  const node1 = room.nodes[0];
  const node2 = room.nodes[1];
  node1.owner = 'p1';
  node2.owner = 'p1';

  const p1 = room.getFaction('p1');
  p1.energy = 400;

  // 1. Deploy 1st wall on node1 (fixed cost: 150)
  assert.strictEqual(room.getWallCost('p1', node1.id), 150, 'Fixed cost for wall should be 150');
  const ok1 = room.deployWall('p1', node1.id);
  assert.strictEqual(ok1, true, '1st wall deployment should succeed');
  assert.strictEqual(p1.energy, 250, '400 - 150 = 250 energy remaining');
  assert.strictEqual(p1.wallCooldown, 5.0, 'wallCooldown should be set to 5.0s');

  // 2. Immediate spam attempt on node2 should fail due to 5s cooldown
  const okSpam = room.deployWall('p1', node2.id);
  assert.strictEqual(okSpam, false, 'Rapid spamming another wall should fail while on cooldown');
  assert.strictEqual(p1.energy, 250, 'Energy should not be deducted when blocked by cooldown');

  // 3. Tick simulation by 5.1s to clear cooldown
  room.update(5.1);
  assert.strictEqual(p1.wallCooldown, 0, 'wallCooldown should be 0 after 5.1s');

  // 4. Fixed cost: 2nd sector also costs fixed 150
  assert.strictEqual(room.getWallCost('p1', node2.id), 150, '2nd sector also costs fixed 150 energy');

  // Test failing with 100 energy (100 < 150)
  p1.energy = 100;
  const failCost = room.deployWall('p1', node2.id);
  assert.strictEqual(failCost, false, 'Cannot deploy 2nd wall with only 100 energy (needs 150)');

  // Give 150 energy and deploy 2nd wall
  p1.energy = 150;
  const ok2 = room.deployWall('p1', node2.id);
  assert.strictEqual(ok2, true, '2nd wall deployment should succeed with 150 energy');
  assert.strictEqual(p1.energy, 0, 'Energy should be 0 after paying 150');
  assert.strictEqual(p1.wallCooldown, 5.0, 'Cooldown re-triggered after 2nd wall');

  console.log('  ✓ Test 11: Wall spam mitigation (5s cooldown & fixed 150 energy cost) verified');
}

console.log('All Force Field & Kinetic Wall tests passed successfully! 🚀');
