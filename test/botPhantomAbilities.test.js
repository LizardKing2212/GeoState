const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/GeoConstants');

console.log('--- STARTING BOT PHANTOM ABILITIES & DIFFICULTY TESTS ---');

// 1. Test Eliminated Bot Spite Accumulation & EMP Casting
{
  const room = new GeoRoom('BTP1', 'host_1');
  room.addPlayer('human_1', 'Commander');
  const { bot: bot1 } = room.addAIBot();
  const { bot: bot2 } = room.addAIBot();
  room.startGame();

  // Eliminate bot1 while human_1 and bot2 continue battling
  const bot1Node = room.nodes.find(n => n.owner === bot1.id);
  bot1Node.owner = 'human_1';
  const humanNode = room.nodes.find(n => n.owner === 'human_1');
  humanNode.garrison = 30;

  room.gameTime = 11.0; // Pass grace period and 10s opening shields
  room.forceFields = []; // Opening shields expired
  room.update(0.1); // Process elimination

  assert.strictEqual(bot1.isEliminated, true, 'Bot must be marked as eliminated');
  assert.ok(bot1.spite >= 50, `Bot should receive initial spite, got ${bot1.spite}`);
  assert.strictEqual(room.state, 'playing', 'Room must stay playing while other factions remain');

  // Bot should now cast a phantom ability (e.g. EMP on human node)
  room.update(1.6); // Let think cycle run

  const empCast = room.empEffects.some(e => e.factionId === bot1.id);
  assert.ok(empCast, 'Eliminated bot should cast EMP Lockdown with initial spite');
  console.log('✓ Eliminated bot spite accumulation and EMP casting verified');
}

// 2. Test Casual Bot Restrictions (No Orbital Strike & Protects Struggling Player)
{
  const room = new GeoRoom('BTP2', 'host_2');
  room.setDifficulty('casual');
  room.addPlayer('human_1', 'Struggling Human');
  const { bot: bot1 } = room.addAIBot();
  const { bot: bot2 } = room.addAIBot();
  room.startGame();

  // Give human 1 sector (struggling player), bot2 has sectors
  const bot1Node = room.nodes.find(n => n.owner === bot1.id);
  bot1Node.owner = bot2.id; // bot1 eliminated, human and bot2 active

  room.gameTime = 16.0;
  room.update(0.1);

  assert.strictEqual(bot1.isEliminated, true);

  // Give bot 200 spite (plenty for Orbital Strike)
  bot1.spite = 200;
  bot1.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
  bot1.phantomActionCooldown = 0;

  // Update AI
  room.update(3.0);

  // Assert NO orbital strikes were cast
  assert.strictEqual(room.orbitalStrikes.length, 0, 'Casual bot must NOT cast Orbital Strike');

  // Assert human sector was NOT targeted by EMP or orbital
  const humanNode = room.nodes.find(n => n.owner === 'human_1');
  const hitHuman = room.empEffects.some(e => e.targetNodeId === humanNode.id);
  assert.strictEqual(hitHuman, false, 'Casual bot must NOT target struggling human player');
  console.log('✓ Casual bot restrictions (No Orbital Strike & Protects Struggling Player) verified');
}

// 3. Test Expert Bot Aggressive Orbital Strike
{
  const room = new GeoRoom('BTP3', 'host_3');
  room.setDifficulty('expert');
  room.addPlayer('human_1', 'Dominant Human');
  const { bot: bot1 } = room.addAIBot();
  const { bot: bot2 } = room.addAIBot();
  room.startGame();

  // Give human 5 sectors including high garrison citadel
  const humanNode = room.nodes.find(n => n.owner === 'human_1');
  humanNode.garrison = 35;
  const bot1Node = room.nodes.find(n => n.owner === bot1.id);
  bot1Node.owner = 'human_1'; // Eliminate bot1, human and bot2 remain active

  room.gameTime = 11.0;
  room.forceFields = [];
  room.update(0.1);

  assert.strictEqual(bot1.isEliminated, true);

  // Grant 150 spite for orbital strike
  bot1.spite = 150;
  bot1.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
  bot1.phantomActionCooldown = 0;

  room.update(0.5); // Expert thinks fast (0.35s)

  assert.ok(room.orbitalStrikes.length > 0, 'Expert bot should call down Orbital Strike on dominant human citadel');
  assert.strictEqual(room.orbitalStrikes[0].factionId, bot1.id);
  console.log('✓ Expert bot aggressive Orbital Strike verified');
}

// 4. Test Team Conquest: Eliminated Bot Shields Allied Sector
{
  const room = new GeoRoom('BTP4', 'host_4');
  room.setGameMode('teams');
  room.setDifficulty('normal');
  room.addPlayer('human_alpha', 'Alpha Commander');
  const { bot: botAlpha } = room.addAIBot();
  const { bot: botOmega } = room.addAIBot();

  // Force team assignments
  room.setPlayerTeam('human_alpha', 'team_alpha');
  room.setPlayerTeam(botAlpha.id, 'team_alpha');
  room.setPlayerTeam(botOmega.id, 'team_omega');

  room.startGame();

  // Eliminate botAlpha
  const botNode = room.nodes.find(n => n.owner === botAlpha.id);
  botNode.owner = botOmega.id;

  room.gameTime = 11.0;
  room.forceFields = [];
  room.update(0.1);

  assert.strictEqual(botAlpha.isEliminated, true);

  // Threaten human ally node (low garrison)
  const allyNode = room.nodes.find(n => n.owner === 'human_alpha');
  allyNode.garrison = 6;

  // Give Team Alpha a second sector so allyNode is not their last sector
  const secondAllyNode = room.nodes.find(n => n.owner !== 'human_alpha' && n.id !== botNode.id);
  secondAllyNode.owner = 'human_alpha';
  secondAllyNode.garrison = 30;

  botAlpha.spite = 70;
  botAlpha.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
  botAlpha.phantomActionCooldown = 0;

  room.update(1.6);

  const shieldActive = room.forceFields.some(f => f.targetNodeId === allyNode.id && f.factionId === botAlpha.id);
  assert.ok(shieldActive, 'Eliminated ally bot should cast Force Field to protect threatened teammate sector');
  console.log('✓ Team Conquest eliminated bot allied Force Field deployment verified');
}

// 5. Test King of the Hill: Eliminated Bot Nukes Enemy-Held Core
{
  const room = new GeoRoom('BTP5', 'host_5');
  room.setGameMode('koth');
  room.setDifficulty('expert');
  room.addPlayer('human_1', 'King Human');
  const { bot: bot1 } = room.addAIBot();
  const { bot: bot2 } = room.addAIBot();
  room.startGame();

  // Human captures The Quantum Core
  const coreNode = room.getHillNode();
  coreNode.owner = 'human_1';
  coreNode.garrison = 30;

  // Eliminate bot1, human and bot2 remain active
  const bot1Node = room.nodes.find(n => n.owner === bot1.id);
  bot1Node.owner = 'human_1';

  room.gameTime = 11.0;
  room.forceFields = [];
  room.update(0.1);

  assert.strictEqual(bot1.isEliminated, true);

  bot1.spite = 150;
  bot1.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
  bot1.phantomActionCooldown = 0;

  room.update(0.5);

  const orbitalOnCore = room.orbitalStrikes.some(s => s.targetNodeId === coreNode.id && s.factionId === bot1.id);
  assert.ok(orbitalOnCore, 'In KOTH, eliminated bot should target enemy-held Quantum Core with Orbital Strike');
  console.log('✓ King of the Hill eliminated bot Core strike verified');
}

console.log('----------------------------------------------------');
console.log('ALL BOT PHANTOM & DIFFICULTY TESTS PASSED! 👻🤖🛰️');
console.log('----------------------------------------------------');
