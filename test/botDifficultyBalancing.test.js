const assert = require('assert');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING BOT DIFFICULTY & RELENTLESS ATTACK MITIGATION TESTS ---');

// Test 1: Difficulty Aliases and Profiles
{
  console.log('1. Testing Difficulty Profiles and Aliases (Casual, Medium, Extreme)...');
  const room = new GeoRoom('DIFF01', 'host1');

  assert.strictEqual(room.setDifficulty('casual'), true);
  assert.strictEqual(room.difficulty, 'casual');

  assert.strictEqual(room.setDifficulty('medium'), true);
  assert.strictEqual(room.difficulty, 'normal');

  assert.strictEqual(room.setDifficulty('extreme'), true);
  assert.strictEqual(room.difficulty, 'expert');

  const casualCfg = GEO_CONSTANTS.AI_DIFFICULTIES.casual;
  const mediumCfg = GEO_CONSTANTS.AI_DIFFICULTIES.normal;
  const extremeCfg = GEO_CONSTANTS.AI_DIFFICULTIES.expert;

  assert.ok(casualCfg.thinkInterval >= 2.0, 'Casual think interval must be >= 2.0s for slower, relaxed pacing');
  assert.ok(casualCfg.botAttackCooldown >= 4.0, 'Casual bot attack cooldown must be >= 4.0s to prevent spam');
  assert.strictEqual(casualCfg.antiDogpile, true, 'Casual must enable anti-dogpile');
  assert.strictEqual(casualCfg.attackFraction, 0.50, 'Casual sends only 50% to prevent devastating wipes');
  assert.strictEqual(casualCfg.minRetainedGarrison, 10, 'Casual retains 10 troops at home');

  assert.ok(mediumCfg.thinkInterval >= 1.4, 'Medium think interval must be balanced (~1.5s)');
  assert.strictEqual(mediumCfg.antiDogpile, true, 'Medium must prevent dogpiling on players');

  assert.ok(extremeCfg.thinkInterval <= 0.4, 'Extreme think interval must be razor-fast (<= 0.4s)');
  assert.strictEqual(extremeCfg.attackFraction, 1.0, 'Extreme commits full 100% force');

  console.log('  ✓ Difficulty profiles and aliases verified');
}

// Test 2: Casual Bot Neutral Expansion Preference over Player Attack
{
  console.log('2. Testing Casual Bot Neutral Expansion Preference...');
  const room = new GeoRoom('DIFF02', 'host1');
  room.setDifficulty('casual');
  room.addPlayer('human1', 'Player Commander');
  room.addAIBot(); // bot1
  room.startGame();

  const bot = Array.from(room.aiBots.values())[0];
  const botNode = room.nodes.find(n => n.owner === bot.id);
  const humanNode = room.nodes.find(n => n.owner === 'human1');
  const neutralNode = room.nodes.find(n => !n.owner);

  assert.ok(botNode && humanNode && neutralNode, 'Must have bot, human, and neutral nodes');

  botNode.garrison = 30;
  humanNode.garrison = 6; // vulnerable human
  neutralNode.garrison = 6;

  // Move neutral close to bot
  neutralNode.x = botNode.x + 100;
  neutralNode.y = botNode.y;
  humanNode.x = botNode.x + 120;
  humanNode.y = botNode.y;

  const neutralScore = room.scoreAttackTarget(bot, botNode, neutralNode, [botNode]);
  const humanScore = room.scoreAttackTarget(bot, botNode, humanNode, [botNode]);

  assert.ok(
    neutralScore > humanScore,
    `Casual bot MUST prefer peaceful neutral expansion (${neutralScore.toFixed(1)}) over attacking player (${humanScore.toFixed(1)})`
  );
  console.log(`  ✓ Casual bot prioritized neutral expansion: score ${neutralScore.toFixed(1)} vs human ${humanScore.toFixed(1)}`);
}

// Test 3: Opening Grace Period Prevents Bot Attacks on Player
{
  console.log('3. Testing Opening Match Grace Period for Human Players...');
  const room = new GeoRoom('DIFF03', 'host1');
  room.setDifficulty('casual');
  room.addPlayer('human1', 'Player Commander');
  room.addAIBot();
  room.startGame();

  const bot = Array.from(room.aiBots.values())[0];
  const botNode = room.nodes.find(n => n.owner === bot.id);
  const humanNode = room.nodes.find(n => n.owner === 'human1');

  // Turn all neutral nodes into bot nodes except human node
  room.nodes.forEach(n => {
    if (n.id !== humanNode.id) {
      n.owner = bot.id;
      n.garrison = 30;
    }
  });
  humanNode.garrison = 2; // completely vulnerable
  room.gameTime = 3.0; // within 15s grace period

  // Trigger AI think tick
  room.aiThinkTimer = 5.0;
  room.updateAI(0.1);

  // Bot should NOT launch attacks at human during grace period
  const attacksOnHuman = room.streamJobs.filter(j => j.targetNodeId === humanNode.id);
  assert.strictEqual(attacksOnHuman.length, 0, 'Bot must not attack human during opening grace period');
  console.log('  ✓ Grace period protected player from premature attacks');
}

// Test 4: Anti-Dogpiling Protection for Human Players
{
  console.log('4. Testing Anti-Dogpiling Protection for Human Players...');
  const room = new GeoRoom('DIFF04', 'host1');
  room.setDifficulty('casual');
  room.addPlayer('human1', 'Player Commander');
  room.addAIBot(); // Bot 1
  room.addAIBot(); // Bot 2
  room.startGame();

  const bots = Array.from(room.aiBots.values());
  const bot1 = bots[0];
  const bot2 = bots[1];
  const humanNode = room.nodes.find(n => n.owner === 'human1');
  humanNode.garrison = 5;

  // Simulate Bot 1 already having an attack stream heading to the human node
  room.streamJobs.push({
    id: 999,
    sourceNodeId: room.nodes[0].id,
    targetNodeId: humanNode.id,
    ownerId: bot1.id,
    color: bot1.color,
    speed: 150,
    remainingCount: 10,
    timer: 0,
    interval: 0.1
  });

  // Give Bot 2 huge garrison and advance past grace period
  room.gameTime = 30.0;
  const bot2Node = room.nodes.find(n => n.owner === bot2.id);
  bot2Node.garrison = 40;
  bot2.attackCooldown = 0;

  // Let Bot 2 evaluate AI
  room.aiThinkTimer = 5.0;
  room.updateAI(0.1);

  // Bot 2 must NOT dogpile on the human node because Bot 1 is already attacking it!
  const bot2AttacksOnHuman = room.streamJobs.filter(j => j.targetNodeId === humanNode.id && j.ownerId === bot2.id);
  assert.strictEqual(bot2AttacksOnHuman.length, 0, 'Bot 2 must not dogpile on human node while Bot 1 is attacking');
  console.log('  ✓ Anti-dogpile prevented second bot from ganging up on player');
}

// Test 5: Casual Bot Attack Volume and Home Defense Retention
{
  console.log('5. Testing Casual Bot Garrison Retention (No 100% Dump)...');
  const room = new GeoRoom('DIFF05', 'host1');
  room.setDifficulty('casual');
  room.addPlayer('human1', 'Player Commander');
  room.addAIBot();
  room.startGame();

  const bot = Array.from(room.aiBots.values())[0];
  const botNode = room.nodes.find(n => n.owner === bot.id);
  const targetNode = room.nodes.find(n => !n.owner); // neutral target

  botNode.garrison = 24;
  targetNode.garrison = 4;
  room.gameTime = 30.0;
  bot.attackCooldown = 0;

  // Trigger AI
  room.aiThinkTimer = 5.0;
  room.updateAI(0.1);

  // Check the launched stream job
  const job = room.streamJobs.find(j => j.sourceNodeId === botNode.id);
  assert.ok(job, 'Attack job should be launched');
  assert.ok(job.remainingCount <= 12, `Casual bot should send at most 50% (got ${job.remainingCount} from 24)`);
  assert.ok(botNode.garrison >= 10, `Casual bot must retain >= 10 defenders at home (retained ${botNode.garrison})`);
  assert.ok(bot.attackCooldown >= 4.0, `Casual bot must receive >= 4.0s attack cooldown (got ${bot.attackCooldown}s)`);

  console.log(`  ✓ Casual bot sent ${job.remainingCount} troops (<= 50%), retained ${botNode.garrison} defenders, and received ${bot.attackCooldown}s cooldown`);
}

// Test 6: Bot Troop Speed and Stream Rate by Difficulty
{
  console.log('6. Testing Bot Troop Speed and Stream Rate Scaling...');
  const roomCasual = new GeoRoom('SPEED_CASUAL', 'host1');
  roomCasual.setDifficulty('casual');
  roomCasual.addPlayer('human1', 'Player');
  roomCasual.addAIBot();
  roomCasual.startGame();

  const casualBot = Array.from(roomCasual.aiBots.values())[0];
  const cNode1 = roomCasual.nodes.find(n => n.owner === casualBot.id);
  const cNode2 = roomCasual.nodes.find(n => n.id !== cNode1.id);
  cNode1.garrison = 20;

  roomCasual.launchAttack(casualBot.id, cNode1.id, cNode2.id, 0.5);
  const cJob = roomCasual.streamJobs[0];
  assert.ok(cJob.speed < GEO_CONSTANTS.UNIT_SPEED_BASE, `Casual bot troops should move slower than base (${cJob.speed} < ${GEO_CONSTANTS.UNIT_SPEED_BASE})`);
  assert.strictEqual(cJob.interval, 1.0 / 10, 'Casual bot stream rate should be 10 units/sec');

  const roomExtreme = new GeoRoom('SPEED_EXTREME', 'host2');
  roomExtreme.setDifficulty('extreme');
  roomExtreme.addPlayer('human1', 'Player');
  roomExtreme.addAIBot();
  roomExtreme.startGame();

  const extremeBot = Array.from(roomExtreme.aiBots.values())[0];
  const eNode1 = roomExtreme.nodes.find(n => n.owner === extremeBot.id);
  const eNode2 = roomExtreme.nodes.find(n => n.id !== eNode1.id);
  eNode1.garrison = 20;

  roomExtreme.launchAttack(extremeBot.id, eNode1.id, eNode2.id, 1.0);
  const eJob = roomExtreme.streamJobs[0];
  assert.ok(eJob.speed > GEO_CONSTANTS.UNIT_SPEED_BASE, `Extreme bot troops should move faster than base (${eJob.speed} > ${GEO_CONSTANTS.UNIT_SPEED_BASE})`);
  assert.strictEqual(eJob.interval, 1.0 / 18, 'Extreme bot stream rate should be 18 units/sec');

  console.log(`  ✓ Casual speed: ${cJob.speed}px/s (10/s rate) vs Extreme speed: ${eJob.speed}px/s (18/s rate)`);
}

console.log('----------------------------------------------------');
console.log('ALL BOT DIFFICULTY & RELENTLESS ATTACK TESTS PASSED! 🎮🛡️🤖');
console.log('----------------------------------------------------');
