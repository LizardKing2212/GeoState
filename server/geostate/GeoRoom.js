const GEO_CONSTANTS = require('../../shared/geoConstants');
const GeoMapGenerator = require('./GeoMapGenerator');

class GeoRoom {
  constructor(code, hostSocketId) {
    this.code = code;
    this.roomCode = code;
    this.hostSocketId = hostSocketId;
    this.isPlayerHosted = false;
    this.isSolo = false;
    this.createdAt = Date.now();
    this.lastActivityAt = Date.now();
    this.state = 'lobby'; // 'lobby' | 'playing' | 'game_over'
    this.gameTime = 0;
    this.mapPreset = 'large'; // 'standard' (24) | 'large' (34) | 'epic' (42) | 'colossal' (54)
    this.mapStyle = GeoRoom.pickRandomMapStyle();

    this.players = new Map(); // socketId -> Player
    this.aiBots = new Map(); // botId -> Bot

    // Map generation
    this.mapData = GeoMapGenerator.generateMap(this.mapPreset, this.mapStyle);
    this.nodes = this.mapData.nodes;
    this.connections = this.mapData.connections;
    this.syncHillNodeMode();

    // Active units in transit
    this.units = []; // Array of { id, ownerId, color, x, y, vx, vy, targetNodeId, sourceNodeId, speed, alive }
    this.unitIdCounter = 1;

    // Pending troop stream jobs: { id, sourceNodeId, targetNodeId, ownerId, color, remainingCount, timer, interval }
    this.streamJobs = [];
    this.streamJobIdCounter = 1;

    // Transient visual & sound events broadcast to host and players
    this.frameEvents = [];

    // Active Phantom Saboteur hazards & effects
    this.empEffects = []; // { id, targetNodeId, targetNodeName, x, y, factionId, factionName, color, timer, duration }
    this.vortices = []; // { id, x, y, radius, factionId, factionName, color, timer, duration }
    this.orbitalStrikes = [];
    this.forceFields = []; // { id, targetNodeId, nodeName, x, y, factionId, factionName, color, timer, duration }
    this.fireMissiles = []; // Active Hellfire Barrage falling missiles
    this.fireMissileIdCounter = 1;
    this.phantomEventIdCounter = 1;

    // Victory state
    this.winner = null;

    // AI Bot thinking timers & Difficulty ('casual' | 'normal' | 'expert')
    this.aiThinkTimer = 0;
    this.difficulty = 'normal';

    // Game Mode ('ffa' | 'teams' | 'koth')
    this.gameMode = 'ffa';

    // King of the Hill State
    this.hillScores = {}; // factionId or teamId -> points (float)
    this.lastHillOwner = null;

    // Live Aiming Reticles from players: socketId -> AimData
    this.activeAims = new Map();
  }

  normalizeTeamId(team) {
    if (!team) return 'team_blue';
    const lower = String(team).toLowerCase();
    if (lower === 'team_red' || lower === 'red' || lower === 'team_omega' || lower === 'omega') {
      return 'team_red';
    }
    return 'team_blue';
  }

  syncTeamColors() {
    if (this.gameMode !== 'teams') return;
    const allFactions = this.getAllFactions();
    allFactions.forEach(f => {
      f.team = this.normalizeTeamId(f.team);
    });
  }

  setGameMode(mode) {
    if (this.state !== 'lobby') return false;
    if (mode !== 'ffa' && mode !== 'teams' && mode !== 'koth') return false;
    this.gameMode = mode;
    this.syncHillNodeMode();

    if (this.gameMode === 'teams') {
      // Auto-balance existing players and bots across Blue Team and Red Team
      const all = this.getAllFactions();
      all.forEach((f, idx) => {
        if (!f.team) {
          f.team = (idx % 2 === 0) ? 'team_blue' : 'team_red';
        } else {
          f.team = this.normalizeTeamId(f.team);
        }
      });
      this.syncTeamColors();
    }
    return true;
  }

  setPlayerTeam(factionId, team) {
    if (this.state !== 'lobby') return false;
    const normalized = this.normalizeTeamId(team);
    const f = this.getFaction(factionId);
    if (!f) return false;
    f.team = normalized;
    if (this.gameMode === 'teams') {
      this.syncTeamColors();
    }
    return true;
  }

  setPlayerColor(playerId, colorId) {
    if (this.state !== 'lobby') {
      return { success: false, message: 'Color cannot be changed during match' };
    }
    const colorObj = GEO_CONSTANTS.COLORS.find(c => c.id === colorId);
    if (!colorObj) {
      return { success: false, message: 'Invalid color selected' };
    }
    const player = this.players.get(playerId);
    if (!player) {
      return { success: false, message: 'Player not found in room' };
    }
    if (player.color && player.color.id === colorId) {
      return { success: true, color: player.color, player };
    }

    // Check if another human player already owns this color
    const existingPlayer = Array.from(this.players.values()).find(
      p => p.id !== playerId && p.color && p.color.id === colorId
    );
    if (existingPlayer) {
      return { success: false, message: `Color is already taken by ${existingPlayer.name}!` };
    }

    // Human players get priority over AI bots for any color
    this.reassignBotColorIfTaken(colorId, playerId);

    player.color = colorObj;
    this.lastActivityAt = Date.now();
    return { success: true, color: colorObj, player };
  }

  /**
   * If an AI bot holds `colorId`, move that bot to an unused color so a human player can claim it.
   */
  reassignBotColorIfTaken(colorId, excludePlayerId = null) {
    const botWithColor = Array.from(this.aiBots.values()).find(
      b => b.color && b.color.id === colorId
    );
    if (!botWithColor) return;

    const usedByOthers = new Set();
    this.players.forEach(p => {
      if (p.id !== excludePlayerId && p.color) usedByOthers.add(p.color.id);
    });
    usedByOthers.add(colorId);
    this.aiBots.forEach(b => {
      if (b.id !== botWithColor.id && b.color) usedByOthers.add(b.color.id);
    });

    const newBotColor = GEO_CONSTANTS.COLORS.find(c => !usedByOthers.has(c.id));
    if (newBotColor) {
      botWithColor.color = newBotColor;
    }
  }

  isAllied(factionAId, factionBId) {
    if (!factionAId || !factionBId) return false;
    if (factionAId === factionBId) return true;
    if (this.gameMode !== 'teams') return false;
    const a = this.getFaction(factionAId);
    const b = this.getFaction(factionBId);
    if (!a || !b || !a.team || !b.team) return false;
    return this.normalizeTeamId(a.team) === this.normalizeTeamId(b.team);
  }

  updatePlayerAim(playerId, aimData) {
    if (this.state !== 'playing') return;
    const faction = this.getFaction(playerId);
    if (!faction) return;

    this.activeAims.set(playerId, {
      playerId,
      playerName: faction.name,
      playerColor: faction.color,
      playerTeam: faction.team || null,
      sourceId: aimData.sourceId || null,
      targetPos: aimData.targetPos || { x: 0, y: 0 },
      targetId: aimData.targetId || null,
      sendAll: Boolean(aimData.sendAll),
      phantomAbility: aimData.phantomAbility || null,
      timestamp: Date.now()
    });
  }

  cancelPlayerAim(playerId) {
    this.activeAims.delete(playerId);
  }

  setDifficulty(difficulty) {
    let resolved = difficulty;
    if (resolved === 'medium') resolved = 'normal';
    if (resolved === 'extreme') resolved = 'expert';
    if (GEO_CONSTANTS.AI_DIFFICULTIES && GEO_CONSTANTS.AI_DIFFICULTIES[resolved]) {
      this.difficulty = resolved;
      return true;
    }
    return false;
  }

  regenerateMap() {
    this.mapData = GeoMapGenerator.generateMap(this.mapPreset, this.mapStyle);
    this.nodes = this.mapData.nodes.map(n => ({
      ...n,
      owner: null,
      garrison: n.initialGarrison || 15,
      spawnAcc: 0,
      wallHp: 0,
      wallMaxHp: 30,
      walls: []
    }));
    this.connections = this.mapData.connections;
    this.syncHillNodeMode();
  }

  setMapPreset(preset) {
    if (this.state !== 'lobby') return false;
    const validPresets = ['standard', 'large', 'epic', 'colossal'];
    if (!validPresets.includes(preset)) return false;
    this.mapPreset = preset;
    this.regenerateMap();
    return true;
  }

  static pickRandomMapStyle(excludeStyle = null) {
    const styles = (GEO_CONSTANTS.MAP_STYLES || []).map(s => s.id);
    const pool = styles.length > 0 ? styles : ['constellation', 'twin_galaxies', 'ring_belt', 'quadrants'];
    const filtered = (excludeStyle && pool.length > 1) ? pool.filter(s => s !== excludeStyle) : pool;
    return filtered[Math.floor(Math.random() * filtered.length)];
  }

  randomizeMapStyle() {
    this.mapStyle = GeoRoom.pickRandomMapStyle(this.mapStyle);
    this.regenerateMap();
    return this.mapStyle;
  }

  setMapStyle(style) {
    if (this.state !== 'lobby') return false;
    const validStyles = ['constellation', 'twin_galaxies', 'ring_belt', 'quadrants'];
    if (!validStyles.includes(style)) return false;
    this.mapStyle = style;
    this.regenerateMap();
    return true;
  }

  addPlayer(socketId, playerName, preferredColorId = null) {
    const totalFactions = this.players.size + this.aiBots.size;
    const maxFactions = GEO_CONSTANTS.MAX_PLAYERS || GEO_CONSTANTS.COLORS.length;
    if (totalFactions >= maxFactions) {
      return { success: false, message: `Room is full (max ${maxFactions} factions)` };
    }

    const usedByHumans = new Set();
    this.players.forEach(p => { if (p.color) usedByHumans.add(p.color.id); });

    const usedColorIds = new Set(usedByHumans);
    this.aiBots.forEach(b => { if (b.color) usedColorIds.add(b.color.id); });

    let colorConfig = null;
    if (preferredColorId) {
      const candidate = GEO_CONSTANTS.COLORS.find(c => c.id === preferredColorId);
      if (candidate && !usedByHumans.has(candidate.id)) {
        // Yield bot color if needed so joining players get their picked color
        this.reassignBotColorIfTaken(candidate.id);
        colorConfig = candidate;
      }
    }
    if (!colorConfig) {
      colorConfig = GEO_CONSTANTS.COLORS.find(c => !usedColorIds.has(c.id)) ||
                    GEO_CONSTANTS.COLORS.find(c => !usedByHumans.has(c.id)) ||
                    GEO_CONSTANTS.COLORS[totalFactions % GEO_CONSTANTS.COLORS.length];
    }
    this.lastActivityAt = Date.now();

    const team = (totalFactions % 2 === 0) ? 'team_blue' : 'team_red';
    const player = {
      id: socketId,
      isAI: false,
      name: (playerName || `Commander ${totalFactions + 1}`).substring(0, 16),
      preferredColorId: preferredColorId || (colorConfig ? colorConfig.id : null),
      color: colorConfig,
      team,
      energy: 50,
      upgrades: {
        production: 1, // level 1-5
        speed: 1, // level 1-4
        fortify: 1 // level 1-4
      },
      blitzTimer: 0,
      blitzCooldown: 0,
      wallCooldown: 0,
      isEliminated: false,
      spite: 35,
      phantomCooldowns: { emp: 0, rift: 0, orbital: 0, shield: 0 },
      orbitalCastCount: 0,
      fireRainActive: false,
      fireRainTimer: 0,
      fireRainTargetPos: null,
      fireRainMissileAccumulator: 0,
      lastOverclockTime: 0,
      stats: {
        territoriesCaptured: 0,
        troopsSpawned: 0,
        troopsLost: 0,
        troopsClashed: 0
      }
    };

    this.players.set(socketId, player);
    return { success: true, player };
  }

  addAIBot() {
    const totalFactions = this.players.size + this.aiBots.size;
    const maxFactions = GEO_CONSTANTS.MAX_PLAYERS || GEO_CONSTANTS.COLORS.length;
    if (totalFactions >= maxFactions) {
      return { success: false, message: `Max factions reached (${maxFactions})` };
    }

    const botId = `bot_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const botNames = [
      'Cyber Alpha', 'Vanguard AI', 'Neon Matrix', 'Quantum Bot',
      'Titan Logic', 'Apex Core', 'Solaris Sentinel', 'Ghost Protocol',
      'Aegis System', 'Hyperion Nexus'
    ];
    const usedColorIds = new Set();
    this.players.forEach(p => { if (p.color) usedColorIds.add(p.color.id); });
    this.aiBots.forEach(b => { if (b.color) usedColorIds.add(b.color.id); });
    const colorConfig = GEO_CONSTANTS.COLORS.find(c => !usedColorIds.has(c.id)) ||
                        GEO_CONSTANTS.COLORS[totalFactions % GEO_CONSTANTS.COLORS.length];
    const team = (totalFactions % 2 === 0) ? 'team_blue' : 'team_red';

    const bot = {
      id: botId,
      isAI: true,
      name: botNames[this.aiBots.size % botNames.length],
      color: colorConfig,
      team,
      energy: 50,
      upgrades: {
        production: 1,
        speed: 1,
        fortify: 1
      },
      blitzTimer: 0,
      blitzCooldown: 0,
      wallCooldown: 0,
      isEliminated: false,
      spite: 35,
      phantomCooldowns: { emp: 0, rift: 0, orbital: 0, shield: 0 },
      orbitalCastCount: 0,
      fireRainActive: false,
      fireRainTimer: 0,
      fireRainTargetPos: null,
      fireRainMissileAccumulator: 0,
      lastOverclockTime: 0,
      stats: {
        territoriesCaptured: 0,
        troopsSpawned: 0,
        troopsLost: 0,
        troopsClashed: 0
      }
    };

    this.aiBots.set(botId, bot);
    return { success: true, bot };
  }

  removeAIBot(botId) {
    return this.aiBots.delete(botId);
  }

  removePlayer(socketId) {
    this.players.delete(socketId);
    // Neutralize any nodes held by disconnected player
    this.nodes.forEach(node => {
      if (node.owner === socketId) {
        node.owner = null;
      }
    });
  }

  getAllFactions() {
    const factions = [];
    this.players.forEach(p => factions.push(p));
    this.aiBots.forEach(b => factions.push(b));
    return factions;
  }

  getFaction(id) {
    return this.players.get(id) || this.aiBots.get(id) || null;
  }

  resetRoundState() {
    this.gameTime = 0;
    this.units = [];
    this.streamJobs = [];
    this.frameEvents = [];
    this.empEffects = [];
    this.vortices = [];
    this.orbitalStrikes = [];
    this.forceFields = [];
    this.fireMissiles = [];
    this.fireMissileIdCounter = 1;
    this.winner = null;
    this.hillScores = {};
    this.lastHillOwner = null;
    this.activeAims.clear();
    this.lastHumanAttackCooldown = 0;
    this.aiThinkTimer = 0;

    // Reset neutral node garrisons and defenses
    this.nodes.forEach(n => {
      n.owner = null;
      n.garrison = n.initialGarrison || 15;
      n.spawnAcc = 0;
      n.wallHp = 0;
      n.wallMaxHp = 30;
      n.walls = [];
    });

    // Reset all human players
    this.players.forEach(player => {
      player.energy = 50;
      player.upgrades = { production: 1, speed: 1, fortify: 1 };
      player.blitzTimer = 0;
      player.blitzCooldown = 0;
      player.wallCooldown = 0;
      player.isEliminated = false;
      player.spite = 35;
      player.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
      player.orbitalCastCount = 0;
      player.fireRainActive = false;
      player.fireRainTimer = 0;
      player.fireRainTargetPos = null;
      player.fireRainMissileAccumulator = 0;
      player.lastOverclockTime = 0;
      player.stats = {
        territoriesCaptured: 0,
        troopsSpawned: 0,
        troopsLost: 0,
        troopsClashed: 0
      };
    });

    // Reset all AI bots
    this.aiBots.forEach(bot => {
      bot.energy = 50;
      bot.upgrades = { production: 1, speed: 1, fortify: 1 };
      bot.blitzTimer = 0;
      bot.blitzCooldown = 0;
      bot.wallCooldown = 0;
      bot.isEliminated = false;
      bot.spite = 35;
      bot.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
      bot.orbitalCastCount = 0;
      bot.fireRainActive = false;
      bot.fireRainTimer = 0;
      bot.fireRainTargetPos = null;
      bot.fireRainMissileAccumulator = 0;
      bot.phantomActionCooldown = 0;
      bot.decisionTimer = 0;
      bot.expansionCount = 0;
      bot.matchStartTime = 0;
      bot.recentTargetHistory = [];
      bot.attackCooldown = 0;
      bot.stats = {
        territoriesCaptured: 0,
        troopsSpawned: 0,
        troopsLost: 0,
        troopsClashed: 0
      };
    });
  }

  resetToLobby() {
    this.state = 'lobby';

    // Roll a fresh random map style and regenerate clean map for the next match
    this.mapStyle = GeoRoom.pickRandomMapStyle(this.mapStyle);
    this.regenerateMap();

    this.resetRoundState();
  }

  startGame() {
    this.state = 'playing';
    this.syncHillNodeMode();
    this.resetRoundState();
    this.syncTeamColors();

    // Assign starting nodes to each faction
    const allFactions = this.getAllFactions();
    const startingSlots = this.mapData.startingSlots;
    const shieldDuration = GEO_CONSTANTS.STARTING_SHIELD_DURATION || 10.0;

    allFactions.forEach((faction, idx) => {
      const slotIndex = Math.floor((idx * startingSlots.length) / allFactions.length);
      const slotNode = startingSlots[slotIndex];
      if (slotNode) {
        const liveNode = this.nodes.find(n => n.id === slotNode.id);
        if (liveNode) {
          liveNode.owner = faction.id;
          liveNode.garrison = 45; // Generous starting garrison

          // For the first 10 seconds of the game, every starting sector has a 10-second shield
          this.forceFields.push({
            id: `ff_start_${liveNode.id}_${this.phantomEventIdCounter++}`,
            targetNodeId: liveNode.id,
            nodeName: liveNode.name,
            x: liveNode.x,
            y: liveNode.y,
            factionId: faction.id,
            factionName: faction.name,
            color: faction.color.hex || '#00f0ff',
            timer: shieldDuration,
            duration: shieldDuration,
            isStartingShield: true
          });
        }
      }
    });
  }

  /**
   * Launch attack or troop transfer from sourceNode to targetNode
   * @param {string} factionId - ID of issuing player or bot
   * @param {string} sourceNodeId - Source node ID
   * @param {string} targetNodeId - Target node ID
   * @param {number} fraction - Fraction of garrison to send (1.0 = ALL)
   */
  launchAttack(factionId, sourceNodeId, targetNodeId, fraction = 1.0) {
    if (this.state !== 'playing') return false;
    if (sourceNodeId === targetNodeId) return false;

    const sourceNode = this.nodes.find(n => n.id === sourceNodeId);
    const targetNode = this.nodes.find(n => n.id === targetNodeId);

    if (!sourceNode || !targetNode) return false;

    // In team game, players can move any sector troops belonging to their team as if it were their own!
    const canControl = (sourceNode.owner === factionId) || (this.gameMode === 'teams' && this.isAllied(factionId, sourceNode.owner));
    if (!canControl) return false;
    if (sourceNode.garrison <= 0) return false;

    // Check if source node is under active EMP lockdown!
    if (this.empEffects.some(e => e.targetNodeId === sourceNode.id && (!this.isAllied(e.factionId, sourceNode.owner)))) {
      this.frameEvents.push({
        type: 'attack_blocked_emp',
        nodeId: sourceNode.id,
        nodeName: sourceNode.name
      });
      return false;
    }

    const faction = this.getFaction(factionId);
    if (!faction) return false;

    // "When you launch an attack it sends everyone from your current land point to another"
    const sendCount = Math.max(1, Math.floor(sourceNode.garrison * Math.min(1.0, Math.max(0.1, fraction))));
    sourceNode.garrison -= sendCount;

    // Queue stream job to dispatch troops sequentially
    const speedMult = GEO_CONSTANTS.UPGRADES.speed.levels[faction.upgrades.speed - 1].mult;
    let unitSpeed = GEO_CONSTANTS.UNIT_SPEED_BASE * speedMult;
    let streamRate = GEO_CONSTANTS.UNIT_STREAM_RATE;

    if (faction.isAI) {
      const diffConfig = (GEO_CONSTANTS.AI_DIFFICULTIES && GEO_CONSTANTS.AI_DIFFICULTIES[this.difficulty])
        || GEO_CONSTANTS.AI_DIFFICULTIES.normal;
      if (diffConfig.botTroopSpeedMult) {
        unitSpeed *= diffConfig.botTroopSpeedMult;
      }
      if (diffConfig.botStreamRate) {
        streamRate = diffConfig.botStreamRate;
      }
    }

    this.streamJobs.push({
      id: this.streamJobIdCounter++,
      sourceNodeId: sourceNode.id,
      targetNodeId: targetNode.id,
      ownerId: faction.id,
      color: faction.color,
      speed: unitSpeed,
      sourceX: sourceNode.x,
      sourceY: sourceNode.y,
      targetX: targetNode.x,
      targetY: targetNode.y,
      remainingCount: sendCount,
      timer: 0,
      interval: 1.0 / streamRate
    });

    this.frameEvents.push({
      type: 'attack_launched',
      ownerId: faction.id,
      sourceId: sourceNode.id,
      targetId: targetNode.id,
      sourceX: sourceNode.x,
      sourceY: sourceNode.y,
      targetX: targetNode.x,
      targetY: targetNode.y,
      color: faction.color.hex,
      count: sendCount
    });

    return true;
  }

  /**
   * Launch "Send All" from all owned nodes towards a single target
   */
  launchSendAll(factionId, targetNodeId) {
    if (this.state !== 'playing') return false;
    let launched = false;
    this.nodes.forEach(n => {
      const canControl = (n.owner === factionId) || (this.gameMode === 'teams' && this.isAllied(factionId, n.owner));
      if (canControl && n.id !== targetNodeId && n.garrison > 1) {
        if (this.launchAttack(factionId, n.id, targetNodeId, 1.0)) {
          launched = true;
        }
      }
    });
    return launched;
  }

  /**
   * Buy an upgrade tree tier
   */
  buyUpgrade(factionId, upgradeType) {
    const faction = this.getFaction(factionId);
    if (!faction) return false;

    const tree = GEO_CONSTANTS.UPGRADES[upgradeType];
    if (!tree) return false;

    const currentLevel = faction.upgrades[upgradeType] || 1;
    if (currentLevel >= tree.levels.length) return false;

    const nextTier = tree.levels[currentLevel]; // 0-indexed: currentLevel is next
    if (faction.energy < nextTier.cost) return false;

    faction.energy -= nextTier.cost;
    faction.upgrades[upgradeType] = nextTier.level;

    this.frameEvents.push({
      type: 'upgrade_unlocked',
      factionId: faction.id,
      factionName: faction.name,
      color: faction.color.hex,
      upgradeName: tree.name,
      level: nextTier.level
    });

    return true;
  }

  /**
   * Trigger Blitz / Tactical Overdrive
   */
  triggerBlitz(factionId) {
    const faction = this.getFaction(factionId);
    if (!faction) return false;
    if (faction.blitzCooldown > 0) return false;
    if (faction.energy < GEO_CONSTANTS.BLITZ_ABILITY.cost) return false;

    faction.energy -= GEO_CONSTANTS.BLITZ_ABILITY.cost;
    faction.blitzTimer = GEO_CONSTANTS.BLITZ_ABILITY.duration;
    faction.blitzCooldown = GEO_CONSTANTS.BLITZ_ABILITY.cooldown;

    this.frameEvents.push({
      type: 'blitz_activated',
      factionId: faction.id,
      factionName: faction.name,
      color: faction.color.hex
    });

    return true;
  }

  /**
   * Eliminated Player: Cast EMP Lockdown on a sector
   */
  castPhantomEmp(factionId, targetNodeId) {
    const faction = this.getFaction(factionId);
    if (!faction) return false;
    const owned = this.nodes.filter(n => n.owner === faction.id).length;
    if (!faction.isEliminated && owned > 0) return false;

    if (!faction.isEliminated) faction.isEliminated = true;
    if (!faction.phantomCooldowns) faction.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

    const cfg = GEO_CONSTANTS.PHANTOM_ABILITIES.emp;
    if ((faction.spite || 0) < cfg.spiteCost) return false;
    if (faction.phantomCooldowns.emp > 0) return false;

    const targetNode = this.nodes.find(n => n.id === targetNodeId);
    if (!targetNode) return false;

    // In King of the Hill mode, nothing can be placed on the center hill
    if (this.gameMode === 'koth' && (targetNode.isHill || targetNode.id === 'node_core_0')) {
      return false;
    }

    // In team game, eliminated players cannot EMP lock their own team's sectors
    if (this.gameMode === 'teams' && targetNode.owner && this.isAllied(factionId, targetNode.owner)) {
      return false;
    }

    faction.spite -= cfg.spiteCost;
    faction.phantomCooldowns.emp = cfg.cooldown;

    const effect = {
      id: `emp_${this.phantomEventIdCounter++}`,
      targetNodeId: targetNode.id,
      targetNodeName: targetNode.name,
      x: targetNode.x,
      y: targetNode.y,
      factionId: faction.id,
      factionName: faction.name,
      color: faction.color.hex,
      timer: cfg.duration,
      duration: cfg.duration
    };
    this.empEffects.push(effect);

    this.frameEvents.push({
      type: 'phantom_emp_cast',
      id: effect.id,
      nodeId: targetNode.id,
      nodeName: targetNode.name,
      x: targetNode.x,
      y: targetNode.y,
      casterName: faction.name,
      color: faction.color.hex
    });
    return true;
  }

  /**
   * Eliminated Player: Cast Quantum Vortex (Black Hole)
   */
  castPhantomRift(factionId, x, y) {
    const faction = this.getFaction(factionId);
    if (!faction) return false;
    const owned = this.nodes.filter(n => n.owner === faction.id).length;
    if (!faction.isEliminated && owned > 0) return false;

    if (!faction.isEliminated) faction.isEliminated = true;
    if (!faction.phantomCooldowns) faction.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

    const cfg = GEO_CONSTANTS.PHANTOM_ABILITIES.rift;
    if ((faction.spite || 0) < cfg.spiteCost) return false;
    if (faction.phantomCooldowns.rift > 0) return false;

    // In King of the Hill mode, nothing can be placed on the center hill
    if (this.gameMode === 'koth') {
      const hill = this.getHillNode();
      if (hill && Math.hypot(x - hill.x, y - hill.y) <= (hill.radius + 30)) {
        return false;
      }
    }

    faction.spite -= cfg.spiteCost;
    faction.phantomCooldowns.rift = cfg.cooldown;

    const vortex = {
      id: `rift_${this.phantomEventIdCounter++}`,
      x,
      y,
      radius: cfg.radius,
      factionId: faction.id,
      factionName: faction.name,
      color: faction.color.hex,
      timer: cfg.duration,
      duration: cfg.duration
    };
    this.vortices.push(vortex);

    this.frameEvents.push({
      type: 'phantom_rift_cast',
      id: vortex.id,
      x,
      y,
      radius: cfg.radius,
      casterName: faction.name,
      color: faction.color.hex
    });
    return true;
  }

  /**
   * Eliminated Player: Call down an Orbital Kinetic Strike
   */
  castPhantomOrbital(factionId, x, y, targetNodeId) {
    const faction = this.getFaction(factionId);
    if (!faction) return false;
    const owned = this.nodes.filter(n => n.owner === faction.id).length;
    if (!faction.isEliminated && owned > 0) return false;

    if (!faction.isEliminated) faction.isEliminated = true;
    if (!faction.phantomCooldowns) faction.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

    const cfg = GEO_CONSTANTS.PHANTOM_ABILITIES.orbital;
    if ((faction.spite || 0) < cfg.spiteCost) return false;
    if (faction.phantomCooldowns.orbital > 0) return false;

    let strikeX = x;
    let strikeY = y;
    let nodeName = null;
    let resolvedTargetId = targetNodeId || null;

    if (resolvedTargetId) {
      const node = this.nodes.find(n => n.id === resolvedTargetId);
      if (node) {
        // In team game, eliminated players cannot orbital strike their own team's sectors
        if (this.gameMode === 'teams' && node.owner && this.isAllied(factionId, node.owner)) {
          return false;
        }
        strikeX = node.x;
        strikeY = node.y;
        nodeName = node.name;
      }
    } else {
      // If coordinates land close to a sector, lock onto that sector
      const nearbyNode = this.nodes.find(n => Math.hypot(n.x - x, n.y - y) <= (n.radius + 25));
      if (nearbyNode) {
        if (this.gameMode === 'teams' && nearbyNode.owner && this.isAllied(factionId, nearbyNode.owner)) {
          return false;
        }
        resolvedTargetId = nearbyNode.id;
        strikeX = nearbyNode.x;
        strikeY = nearbyNode.y;
        nodeName = nearbyNode.name;
      }
    }

    faction.spite -= cfg.spiteCost;
    faction.phantomCooldowns.orbital = cfg.cooldown;

    const strike = {
      id: `orb_${this.phantomEventIdCounter++}`,
      x: strikeX,
      y: strikeY,
      targetNodeId: resolvedTargetId,
      nodeName,
      factionId: faction.id,
      factionName: faction.name,
      color: faction.color.hex,
      timer: 0,
      delay: 1.3,
      damage: cfg.damage,
      blastRadius: cfg.blastRadius,
      executed: false
    };
    this.orbitalStrikes.push(strike);
    faction.orbitalCastCount = (faction.orbitalCastCount || 0) + 1;

    this.frameEvents.push({
      type: 'orbital_targeted',
      id: strike.id,
      x: strikeX,
      y: strikeY,
      targetNodeId: resolvedTargetId,
      nodeName,
      casterName: faction.name,
      color: faction.color.hex,
      orbitalCastCount: faction.orbitalCastCount
    });
    return true;
  }

  /**
   * Eliminated Player: Activate Hellfire Missile Barrage ("Fire Rain")
   * Unlocked after 8 successful orbital laser strikes.
   */
  startPhantomFireRain(factionId) {
    if (this.state !== 'playing') return false;
    const faction = this.getFaction(factionId);
    if (!faction) return false;
    const owned = this.nodes.filter(n => n.owner === faction.id).length;
    if (!faction.isEliminated && owned > 0) return false;
    if (!faction.isEliminated) faction.isEliminated = true;

    // Must have used orbital laser at least 5 times (configurable via GEO_CONSTANTS)
    const reqCasts = GEO_CONSTANTS.PHANTOM_ABILITIES.fireRain?.requiredOrbitalCasts || 5;
    if ((faction.orbitalCastCount || 0) < reqCasts) return false;
    if (faction.fireRainActive) return false;

    faction.fireRainActive = true;
    faction.fireRainTimer = 5.0;
    faction.fireRainTargetPos = { x: 1200, y: 675 };
    faction.fireRainMissileAccumulator = 0;
    faction.orbitalCastCount = 0; // Consume the 5 uses
    if (!faction.phantomCooldowns) faction.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
    faction.phantomCooldowns.orbital = 7.0;

    this.frameEvents.push({
      type: 'fire_rain_start',
      factionId: faction.id,
      casterName: faction.name,
      color: faction.color.hex,
      duration: 5.0
    });

    return true;
  }

  /**
   * Real-time finger-drag coordinate painting for Hellfire Missile Barrage
   */
  paintPhantomFireRain(factionId, x, y) {
    if (this.state !== 'playing') return;
    const faction = this.getFaction(factionId);
    if (!faction || !faction.fireRainActive || faction.fireRainTimer <= 0) return;
    const clampedX = Math.max(60, Math.min(2340, x !== undefined ? x : 1200));
    const clampedY = Math.max(60, Math.min(1290, y !== undefined ? y : 675));
    faction.fireRainTargetPos = { x: clampedX, y: clampedY };
  }

  /**
   * Eliminated Player: Overclock Generator (rapid tap booster)
   */
  phantomOverclock(factionId) {
    const faction = this.getFaction(factionId);
    if (!faction) return false;
    const owned = this.nodes.filter(n => n.owner === faction.id).length;
    if (!faction.isEliminated && owned > 0) return false;

    if (!faction.isEliminated) faction.isEliminated = true;

    const now = Date.now();
    if (now - (faction.lastOverclockTime || 0) < 100) return false;
    faction.lastOverclockTime = now;
    faction.spite = (faction.spite || 0) + 3;
    return true;
  }

  /**
   * Initialize separate wall line entities surrounding a sector's area
   */
  initNodeWalls(node, hpPerWall = 30) {
    if (!node.polygon || node.polygon.length < 3) {
      const sides = 6;
      const polyRadius = node.radius * 2.5;
      node.polygon = [];
      for (let s = 0; s < sides; s++) {
        const ang = (s / sides) * Math.PI * 2;
        node.polygon.push([
          Math.round(node.x + Math.cos(ang) * polyRadius),
          Math.round(node.y + Math.sin(ang) * polyRadius)
        ]);
      }
    }

    const poly = node.polygon;
    node.walls = [];
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      node.walls.push({
        id: `${node.id}_w${i}`,
        index: i,
        x1: p1[0],
        y1: p1[1],
        x2: p2[0],
        y2: p2[1],
        hp: hpPerWall,
        maxHp: hpPerWall
      });
    }
    node.wallHp = hpPerWall;
    node.wallMaxHp = hpPerWall;
  }

  distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  /**
   * Find which wall line surrounding the sector area faces the incoming unit
   */
  findTargetWallCollision(target, unitX, unitY) {
    if (!target.walls || target.walls.length === 0) return null;

    const dx = unitX - target.x;
    const dy = unitY - target.y;
    const dToTarget = Math.hypot(dx, dy);
    if (dToTarget < 1e-4) return null;

    const dirX = dx / dToTarget;
    const dirY = dy / dToTarget;

    let bestWall = null;
    let minIntersectDist = Infinity;

    // Ray from target center towards incoming unit: (target.x, target.y) + t * (dirX, dirY)
    for (let i = 0; i < target.walls.length; i++) {
      const w = target.walls[i];
      const Vx = w.x2 - w.x1;
      const Vy = w.y2 - w.y1;
      const Rx = w.x1 - target.x;
      const Ry = w.y1 - target.y;

      const det = dirY * Vx - dirX * Vy;
      if (Math.abs(det) > 1e-7) {
        const t = (Ry * Vx - Rx * Vy) / det;
        const s = (dirX * Ry - dirY * Rx) / det;

        if (t > 0 && s >= -0.06 && s <= 1.06) {
          if (t < minIntersectDist) {
            minIntersectDist = t;
            bestWall = { wall: w, dist: t, index: i };
          }
        }
      }
    }

    // Proximity fallback to closest wall segment
    if (!bestWall) {
      let minDist = Infinity;
      for (let i = 0; i < target.walls.length; i++) {
        const w = target.walls[i];
        const segDist = this.distToSegment(unitX, unitY, w.x1, w.y1, w.x2, w.y2);
        if (segDist < minDist) {
          minDist = segDist;
          bestWall = { wall: w, dist: dToTarget, index: i };
        }
      }
    }

    return bestWall;
  }

  lineSegmentsIntersect(p1x, p1y, p2x, p2y, q1x, q1y, q2x, q2y) {
    function ccw(ax, ay, bx, by, cx, cy) {
      return (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
    }
    return (ccw(p1x, p1y, q1x, q1y, q2x, q2y) !== ccw(p2x, p2y, q1x, q1y, q2x, q2y)) &&
           (ccw(p1x, p1y, p2x, p2y, q1x, q1y) !== ccw(p1x, p1y, p2x, p2y, q2x, q2y));
  }

  /**
   * Check Active Force Fields (10-second impenetrable barrier placed by eliminated phantom):
   * Deflects any incoming hostile troops before they can damage walls or garrison!
   */
  checkUnitForceFields() {
    if (this.forceFields.length === 0) return;

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (!u.alive) continue;

      for (let fIdx = 0; fIdx < this.forceFields.length; fIdx++) {
        const field = this.forceFields[fIdx];
        const target = this.nodes.find(n => n.id === field.targetNodeId);
        if (!target) continue;

        if (this.isAllied(u.ownerId, target.owner) || (this.gameMode === 'teams' && this.isAllied(u.ownerId, field.factionId))) continue;

        const dToField = Math.hypot(u.x - target.x, u.y - target.y);
        if (dToField <= target.radius + 25) {
          u.alive = false;
          const faction = this.getFaction(u.ownerId);
          if (faction && faction.stats) {
            faction.stats.troopsLost = (faction.stats.troopsLost || 0) + 1;
          }
          this.frameEvents.push({
            type: 'force_field_deflect',
            nodeId: target.id,
            x: u.x,
            y: u.y,
            color: field.color,
            unitColor: u.color.hex || u.color
          });
          break;
        }
      }
    }
  }

  /**
   * Universal Physical Wall Collisions:
   * Any hostile troop colliding with any wall line on the map takes damage and damages the wall,
   * regardless of what their target sector is!
   */
  checkUnitWallCollisions() {
    const fortifiedNodes = this.nodes.filter(n => n.wallHp > 0);
    if (fortifiedNodes.length === 0) return;

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (!u.alive) continue;

      const prevX = (u.prevX !== undefined) ? u.prevX : u.x;
      const prevY = (u.prevY !== undefined) ? u.prevY : u.y;

      for (let nIdx = 0; nIdx < fortifiedNodes.length; nIdx++) {
        const node = fortifiedNodes[nIdx];

        // Friendly or allied walls never block friendly/allied troops!
        if (this.isAllied(u.ownerId, node.owner)) continue;

        if (!node.walls || node.walls.length === 0) {
          this.initNodeWalls(node, node.wallHp || 30);
        }

        const dToNode = Math.hypot(u.x - node.x, u.y - node.y);
        // Fast spatial bounding check: territory polygons extend at most ~300px
        if (dToNode > 300) continue;

        let collidedWall = null;
        let minCollidedDist = Infinity;

        for (let wIdx = 0; wIdx < node.walls.length; wIdx++) {
          const w = node.walls[wIdx];
          if (w.hp <= 0) continue; // Fallen/breached segment allows passage!

          const segDist = this.distToSegment(u.x, u.y, w.x1, w.y1, w.x2, w.y2);
          const crossed = (prevX !== u.x || prevY !== u.y) &&
            this.lineSegmentsIntersect(prevX, prevY, u.x, u.y, w.x1, w.y1, w.x2, w.y2);

          // Direct target approach check (unit targeting this node)
          let directHit = false;
          if (u.targetNodeId === node.id) {
            const wallHitInfo = this.findTargetWallCollision(node, u.x, u.y);
            if (wallHitInfo && wallHitInfo.wall.id === w.id && dToNode <= wallHitInfo.dist + 14) {
              directHit = true;
            }
          }

          if (crossed || segDist <= 14 || directHit) {
            if (segDist < minCollidedDist) {
              minCollidedDist = segDist;
              collidedWall = w;
            }
          }
        }

        if (collidedWall) {
          // Colliding hostile troop damages this specific wall line by 1 and is destroyed!
          u.alive = false;
          collidedWall.hp -= 1;
          node.wallHp = Math.max(0, ...node.walls.map(seg => seg.hp));

          const faction = this.getFaction(u.ownerId);
          if (faction && faction.stats) {
            faction.stats.troopsLost = (faction.stats.troopsLost || 0) + 1;
          }

          this.frameEvents.push({
            type: 'wall_hit',
            nodeId: node.id,
            wallId: collidedWall.id,
            segmentIndex: collidedWall.index,
            x: u.x,
            y: u.y,
            wallHp: collidedWall.hp,
            color: u.color.hex || u.color
          });

          if (collidedWall.hp <= 0) {
            collidedWall.hp = 0;
            node.wallHp = Math.max(0, ...node.walls.map(seg => seg.hp));
            this.frameEvents.push({
              type: 'wall_breached',
              nodeId: node.id,
              nodeName: node.name,
              wallId: collidedWall.id,
              segmentIndex: collidedWall.index,
              x: (collidedWall.x1 + collidedWall.x2) / 2,
              y: (collidedWall.y1 + collidedWall.y2) / 2
            });
          }

          break; // This unit is destroyed, move to next unit
        }
      }
    }
  }

  /**
   * Calculate Wall Construction Cost:
   * Fixed 150 energy per walled sector.
   */
  getWallCost(factionId, targetNodeId = null) {
    return GEO_CONSTANTS.WALL_ABILITY ? GEO_CONSTANTS.WALL_ABILITY.cost : 150;
  }

  /**
   * Synchronizes the center hill node state and name with the active game mode.
   * For any gamemode other than King of the Hill, the center node is a standard normal sector.
   */
  syncHillNodeMode() {
    if (!this.nodes || this.nodes.length === 0) return;
    const isKoth = (this.gameMode === 'koth');
    let hill = this.nodes.find(n => n.isCenterNode || n.id === 'node_core_0');
    if (!hill) {
      const cx = (GEO_CONSTANTS.WORLD_WIDTH || 2400) / 2;
      const cy = (GEO_CONSTANTS.WORLD_HEIGHT || 1350) / 2;
      let minD = Infinity;
      for (const n of this.nodes) {
        const d = Math.hypot(n.x - cx, n.y - cy);
        if (d < minD) {
          minD = d;
          hill = n;
        }
      }
    }

    if (hill) {
      hill.isCenterNode = true;
      hill.isHill = isKoth;
      hill.name = isKoth ? 'The Quantum Core' : (hill.baseName || 'Omega Nexus');
    }

    // Ensure all other nodes are not marked as hill
    for (const n of this.nodes) {
      if (n !== hill) {
        n.isHill = false;
        if (n.name === 'The Quantum Core') {
          n.name = n.baseName || 'Omega Nexus';
        }
      }
    }
  }

  /**
   * Identifies the sacred King of the Hill node
   */
  getHillNode() {
    if (!this.nodes || this.nodes.length === 0) return null;
    let hill = this.nodes.find(n => n.isCenterNode || n.id === 'node_core_0');
    if (!hill) {
      const cx = (GEO_CONSTANTS.WORLD_WIDTH || 2400) / 2;
      const cy = (GEO_CONSTANTS.WORLD_HEIGHT || 1350) / 2;
      let minD = Infinity;
      for (const n of this.nodes) {
        const d = Math.hypot(n.x - cx, n.y - cy);
        if (d < minD) {
          minD = d;
          hill = n;
        }
      }
    }
    if (hill) {
      hill.isCenterNode = true;
      if (this.gameMode === 'koth') {
        hill.isHill = true;
        hill.name = 'The Quantum Core';
      } else {
        hill.isHill = false;
        hill.name = hill.baseName || 'Omega Nexus';
      }
    }
    return hill || null;
  }

  getHillLeaderboard() {
    const allFactions = this.getAllFactions();
    const hillNode = this.getHillNode();
    const currentHillOwner = hillNode ? hillNode.owner : null;

    if (this.gameMode === 'teams') {
      const teamNames = { team_blue: 'BLUE TEAM', team_red: 'RED TEAM', team_alpha: 'BLUE TEAM', team_omega: 'RED TEAM' };
      const teamColors = { team_blue: '#2979ff', team_red: '#ff1744', team_alpha: '#2979ff', team_omega: '#ff1744' };
      const teams = Array.from(new Set(allFactions.map(f => this.normalizeTeamId(f.team)).filter(Boolean)));
      return teams.map(teamId => {
        const score = Math.floor(this.hillScores[teamId] || 0);
        const hillOwnerFaction = currentHillOwner ? this.getFaction(currentHillOwner) : null;
        const isHolder = Boolean(hillOwnerFaction && this.normalizeTeamId(hillOwnerFaction.team) === teamId);
        return {
          id: teamId,
          name: teamNames[teamId] || teamId.toUpperCase(),
          color: teamColors[teamId] || '#2979ff',
          score,
          isHolder
        };
      }).sort((a, b) => b.score - a.score);
    }

    return allFactions.map(f => {
      const score = Math.floor(this.hillScores[f.id] || 0);
      return {
        id: f.id,
        name: f.name,
        color: f.color?.hex || '#ffffff',
        score,
        isHolder: f.id === currentHillOwner
      };
    }).sort((a, b) => b.score - a.score);
  }

  getLeadingHillScore() {
    const scores = Object.values(this.hillScores);
    return scores.length > 0 ? Math.max(...scores) : 0;
  }

  getLeadingHillFactionName() {
    const lb = this.getHillLeaderboard();
    return lb.length > 0 && lb[0].score > 0 ? lb[0].name : '';
  }

  /**
   * Active Fortify Wall: Surrounds the sector area with individual 30 HP Kinetic Barricade lines
   * Each line is a separate entity that defends against attacks from that direction!
   * Balanced with a 5.0s tactical cooldown and escalating cost per active walled sector.
   */
  deployWall(factionId, nodeId) {
    if (this.state !== 'playing') return false;
    const faction = this.getFaction(factionId);
    if (!faction) return false;

    // Tactical cooldown check prevents rapid mindless spam
    if (faction.wallCooldown && faction.wallCooldown > 0) return false;

    const node = this.nodes.find(n => n.id === nodeId);
    if (!node) return false;

    // In King of the Hill mode, nothing can be placed on the center hill
    if (this.gameMode === 'koth' && (node.isHill || node.id === 'node_core_0')) {
      return false;
    }

    // Can only fortify owned sectors or ally sectors in teams mode
    if (node.owner !== factionId && !this.isAllied(factionId, node.owner)) return false;

    const cost = this.getWallCost(factionId, node.id);
    if (faction.energy < cost) return false;

    faction.energy -= cost;
    const hpPerWall = GEO_CONSTANTS.WALL_ABILITY ? GEO_CONSTANTS.WALL_ABILITY.hp : 30;
    const cd = GEO_CONSTANTS.WALL_ABILITY ? (GEO_CONSTANTS.WALL_ABILITY.cooldown || 5.0) : 5.0;
    faction.wallCooldown = cd;

    this.initNodeWalls(node, hpPerWall);

    this.frameEvents.push({
      type: 'wall_deployed',
      nodeId: node.id,
      nodeName: node.name,
      x: node.x,
      y: node.y,
      color: faction.color.hex,
      walls: node.walls,
      wallHp: node.wallHp,
      cost,
      casterName: faction.name
    });

    return true;
  }

  /**
   * Eliminated Player: Force Field (Impenetrable 10-second barrier on any sector)
   */
  castPhantomShield(factionId, x, y, targetNodeId) {
    const faction = this.getFaction(factionId);
    if (!faction) return false;
    const owned = this.nodes.filter(n => n.owner === faction.id).length;
    if (!faction.isEliminated && owned > 0) return false;

    if (!faction.isEliminated) faction.isEliminated = true;
    if (!faction.phantomCooldowns) faction.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };

    const cfg = GEO_CONSTANTS.PHANTOM_ABILITIES.shield;
    if ((faction.spite || 0) < cfg.spiteCost) return false;
    if (faction.phantomCooldowns.shield > 0) return false;

    let targetNode = null;
    if (targetNodeId) {
      targetNode = this.nodes.find(n => n.id === targetNodeId);
    } else {
      targetNode = this.nodes.find(n => Math.hypot(n.x - x, n.y - y) <= (n.radius + 30));
    }

    if (!targetNode) return false;

    // In King of the Hill mode, nothing can be placed on the center hill
    if (this.gameMode === 'koth' && (targetNode.isHill || targetNode.id === 'node_core_0')) {
      return false;
    }

    // If a player only has one sector left, no shields can be placed on it (across the whole game!)
    if (targetNode.owner) {
      const ownerSectors = this.nodes.filter(n => n.owner === targetNode.owner).length;
      if (ownerSectors <= 1) {
        return false;
      }

      // In team matches, also ensure a team cannot shield their team's last remaining sector
      if (this.gameMode === 'teams') {
        const targetOwner = this.getFaction(targetNode.owner);
        const targetTeam = targetOwner ? this.normalizeTeamId(targetOwner.team) : null;
        if (targetTeam) {
          const teamOwnedNodes = this.nodes.filter(n => {
            if (!n.owner) return false;
            const f = this.getFaction(n.owner);
            return f && this.normalizeTeamId(f.team) === targetTeam;
          });
          if (teamOwnedNodes.length <= 1) {
            return false;
          }
        }
      }
    }

    faction.spite -= cfg.spiteCost;
    faction.phantomCooldowns.shield = cfg.cooldown;

    // Remove existing force field on this node if any
    this.forceFields = this.forceFields.filter(f => f.targetNodeId !== targetNode.id);

    const field = {
      id: `ff_${this.phantomEventIdCounter++}`,
      targetNodeId: targetNode.id,
      nodeName: targetNode.name,
      x: targetNode.x,
      y: targetNode.y,
      factionId: faction.id,
      factionName: faction.name,
      color: faction.color.hex,
      timer: cfg.duration,
      duration: cfg.duration
    };
    this.forceFields.push(field);

    this.frameEvents.push({
      type: 'phantom_force_field_cast',
      id: field.id,
      nodeId: targetNode.id,
      nodeName: targetNode.name,
      x: targetNode.x,
      y: targetNode.y,
      casterName: faction.name,
      color: faction.color.hex,
      duration: cfg.duration
    });

    return true;
  }

  /**
   * Main Simulation Loop (runs at 30Hz)
   */
  update(dt) {
    this.frameEvents = [];
    if (this.state !== 'playing') return this.frameEvents;

    this.gameTime += dt;

    // Clean up expired player live aim reticles (> 1800ms)
    const nowAim = Date.now();
    for (const [pid, aim] of this.activeAims.entries()) {
      if (nowAim - aim.timestamp > 1800) {
        this.activeAims.delete(pid);
      }
    }

    const allFactions = this.getAllFactions();

    // 1. Process Energy & Troop Generation
    allFactions.forEach(faction => {
      // Cooldown & blitz duration
      if (faction.blitzTimer > 0) {
        faction.blitzTimer = Math.max(0, faction.blitzTimer - dt);
      }
      if (faction.blitzCooldown > 0) {
        faction.blitzCooldown = Math.max(0, faction.blitzCooldown - dt);
      }
      if (faction.wallCooldown > 0) {
        faction.wallCooldown = Math.max(0, faction.wallCooldown - dt);
      }

      // Phantom Saboteur Ability Cooldowns (EMP, Rift, Orbital, Force Field)
      // Decrement unconditionally every frame so cooldowns NEVER freeze regardless of game conditions
      if (faction.phantomCooldowns) {
        if (faction.phantomCooldowns.emp > 0) {
          faction.phantomCooldowns.emp = Math.max(0, faction.phantomCooldowns.emp - dt);
        }
        if (faction.phantomCooldowns.rift > 0) {
          faction.phantomCooldowns.rift = Math.max(0, faction.phantomCooldowns.rift - dt);
        }
        if (faction.phantomCooldowns.orbital > 0) {
          faction.phantomCooldowns.orbital = Math.max(0, faction.phantomCooldowns.orbital - dt);
        }
        if (faction.phantomCooldowns.shield > 0) {
          faction.phantomCooldowns.shield = Math.max(0, faction.phantomCooldowns.shield - dt);
        }
      }

      // Production multiplier from upgrades
      const prodMult = GEO_CONSTANTS.UPGRADES.production.levels[faction.upgrades.production - 1].mult;
      const blitzBoost = faction.blitzTimer > 0 ? GEO_CONSTANTS.BLITZ_ABILITY.productionMultiplier : 1.0;
      let totalProdRate = prodMult * blitzBoost;

      // Apply difficulty production tuning for bots
      if (faction.isAI) {
        const diffConfig = (GEO_CONSTANTS.AI_DIFFICULTIES && GEO_CONSTANTS.AI_DIFFICULTIES[this.difficulty])
          || GEO_CONSTANTS.AI_DIFFICULTIES.normal;
        if (diffConfig.botProductionMult) {
          totalProdRate *= diffConfig.botProductionMult;
        }
      }

      // Fortification cap
      const fortifyCap = GEO_CONSTANTS.UPGRADES.fortify.levels[faction.upgrades.fortify - 1].cap;

      // Iterate owned nodes
      let ownedNodeCount = 0;
      let energyIncome = 0;

      this.nodes.forEach(node => {
        if (node.owner === faction.id) {
          ownedNodeCount++;
          energyIncome += (node.energyPerSec || 1.5);

          // Check if node is EMP jammed (allied EMP never jams own team)
          const isEmpJammed = this.empEffects.some(e => e.targetNodeId === node.id && (!this.isAllied(e.factionId, node.owner)));
          if (!isEmpJammed) {
            // Generate troops
            node.genTimer = (node.genTimer || 0) + (node.baseGenRate || 1.0) * totalProdRate * dt;
            if (node.genTimer >= 1.0) {
              const added = Math.floor(node.genTimer);
              node.genTimer -= added;
              if (node.garrison < fortifyCap) {
                node.garrison = Math.min(fortifyCap, node.garrison + added);
                faction.stats.troopsSpawned += added;
              }
            }
          }
        }
      });

      // Passive energy gain based on held nodes
      faction.energy += energyIncome * dt;
    });

    // 2. Process Troop Stream Jobs (dispatching queued units)
    for (let i = this.streamJobs.length - 1; i >= 0; i--) {
      const job = this.streamJobs[i];
      job.timer += dt;

      while (job.timer >= job.interval && job.remainingCount > 0) {
        job.timer -= job.interval;
        job.remainingCount--;

        // Calculate direction vector
        const dx = job.targetX - job.sourceX;
        const dy = job.targetY - job.sourceY;
        const dist = Math.hypot(dx, dy);
        const vx = dist > 0 ? dx / dist : 0;
        const vy = dist > 0 ? dy / dist : 0;

        // Slight micro-jitter perpendicular to travel line for clean organic troop march
        const perpX = -vy;
        const perpY = vx;
        const jitter = (Math.random() - 0.5) * 8;

        this.units.push({
          id: this.unitIdCounter++,
          ownerId: job.ownerId,
          color: job.color,
          x: job.sourceX + perpX * jitter,
          y: job.sourceY + perpY * jitter,
          vx,
          vy,
          speed: job.speed,
          targetNodeId: job.targetNodeId,
          sourceNodeId: job.sourceNodeId,
          alive: true
        });
      }

      if (job.remainingCount <= 0) {
        this.streamJobs.splice(i, 1);
      }
    }

    // 3. Move Units
    this.units.forEach(u => {
      if (!u.alive) return;
      u.prevX = u.x;
      u.prevY = u.y;
      const speed = (u.speed !== undefined) ? u.speed : GEO_CONSTANTS.BASE_TROOP_SPEED;
      u.x += u.vx * speed * dt;
      u.y += u.vy * speed * dt;
    });

    // 4. Opposing Troop Stream Cancellation (1-for-1 clash!)
    // "if two streams of troops of opposing teams meet, they cancel each other, 1 for 1."
    const clashRadiusSq = GEO_CONSTANTS.CLASH_RADIUS * GEO_CONSTANTS.CLASH_RADIUS;
    const len = this.units.length;

    for (let i = 0; i < len; i++) {
      const u1 = this.units[i];
      if (!u1.alive) continue;

      for (let j = i + 1; j < len; j++) {
        const u2 = this.units[j];
        if (!u2.alive) continue;

        // Opposing teams check (allies do NOT clash!)
        if (!this.isAllied(u1.ownerId, u2.ownerId)) {
          const dx = u1.x - u2.x;
          const dy = u1.y - u2.y;
          const distSq = dx * dx + dy * dy;

          if (distSq <= clashRadiusSq) {
            // Cancel both 1-for-1!
            u1.alive = false;
            u2.alive = false;

            const f1 = this.getFaction(u1.ownerId);
            const f2 = this.getFaction(u2.ownerId);
            if (f1) { f1.stats.troopsClashed++; f1.stats.troopsLost++; }
            if (f2) { f2.stats.troopsClashed++; f2.stats.troopsLost++; }

            this.frameEvents.push({
              type: 'clash',
              x: (u1.x + u2.x) / 2,
              y: (u1.y + u2.y) / 2,
              color1: u1.color.hex,
              color2: u2.color.hex
            });

            break; // u1 is dead, break inner loop
          }
        }
      }
    }

    // 4.5. Active Force Fields (10-second impenetrable barrier placed by eliminated player)
    this.checkUnitForceFields();

    // 4.6. Universal Kinetic Wall Collisions (ANY enemy wall on the map!)
    // "if any enemy troop hits a wall not of their team, the wall takes damage, and the troops take damage,
    // regardless of what the target sector is, if there is a collision it happens."
    this.checkUnitWallCollisions();

    // 5. Units Arriving at Target Nodes
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (!u.alive) continue;

      const target = this.nodes.find(n => n.id === u.targetNodeId);
      if (!target) {
        u.alive = false;
        continue;
      }

      const dToTarget = Math.hypot(u.x - target.x, u.y - target.y);

      // Check arrival distance to node center (citadel garrison)
      if (dToTarget <= target.radius + 6) {
        u.alive = false;

        const faction = this.getFaction(u.ownerId);

        if (this.isAllied(u.ownerId, target.owner)) {
          // Friendly reinforcement (self or teammate!)
          target.garrison += 1;
        } else {
          // Hostile assault on enemy or neutral node
          target.garrison -= 1;

          if (target.garrison < 0) {
            // CONQUEST!
            const oldOwner = target.owner;
            target.owner = u.ownerId;
            target.garrison = 1;
            target.walls = [];
            target.wallHp = 0; // Remnant wall destroyed on conquest

            if (faction) {
              faction.stats.territoriesCaptured++;
            }

            this.frameEvents.push({
              type: 'node_captured',
              nodeId: target.id,
              nodeName: target.name,
              newOwner: u.ownerId,
              oldOwner,
              color: u.color.hex,
              x: target.x,
              y: target.y
            });
          }
        }
      }
    }

    // 6. Clean up dead units
    this.units = this.units.filter(u => u.alive);

    // 7. Process Active Phantom Hazards & Sabotage Effects
    // 7A. Update EMP Lockdown
    for (let i = this.empEffects.length - 1; i >= 0; i--) {
      this.empEffects[i].timer -= dt;
      if (this.empEffects[i].timer <= 0) {
        this.empEffects.splice(i, 1);
      }
    }

    // 7B. Update Quantum Vortices (swallow units in radius into the void)
    for (let i = this.vortices.length - 1; i >= 0; i--) {
      const v = this.vortices[i];
      v.timer -= dt;

      for (let u of this.units) {
        if (!u.alive) continue;
        // In team game, vortex does NOT swallow allied troops!
        if (this.gameMode === 'teams' && this.isAllied(v.factionId, u.ownerId)) continue;
        const d = Math.hypot(u.x - v.x, u.y - v.y);
        if (d <= v.radius) {
          u.alive = false;
          this.frameEvents.push({
            type: 'vortex_swallowed',
            x: u.x,
            y: u.y,
            color: u.color.hex || u.color
          });
        }
      }

      if (v.timer <= 0) {
        this.vortices.splice(i, 1);
      }
    }

    // 7C. Update Orbital Kinetic Strikes
    for (let i = this.orbitalStrikes.length - 1; i >= 0; i--) {
      const s = this.orbitalStrikes[i];
      s.timer += dt;

      if (!s.executed && s.timer >= s.delay) {
        s.executed = true;

        // Target sector check
        let targetNode = null;
        if (s.targetNodeId) {
          targetNode = this.nodes.find(n => n.id === s.targetNodeId);
        } else {
          // If ground-targeted close to a sector center, target that sector
          targetNode = this.nodes.find(n => Math.hypot(n.x - s.x, n.y - s.y) <= (n.radius + 25));
        }

        let oldOwner = null;
        let nodeName = s.nodeName;
        let shieldAbsorbed = false;
        let damageDealt = 0;
        let garrisonRemaining = 0;
        let demolishedToNeutral = false;

        const isAlliedSector = Boolean(this.gameMode === 'teams' && targetNode && targetNode.owner && this.isAllied(s.factionId, targetNode.owner));
        if (targetNode && !isAlliedSector) {
          oldOwner = targetNode.owner;
          nodeName = targetNode.name;

          // Check if an active force field (shield) is protecting this sector
          const shieldIdx = this.forceFields.findIndex(f => f.targetNodeId === targetNode.id);
          if (shieldIdx !== -1) {
            // Shield absorbs the orbital strike and is destroyed/removed
            const removedShield = this.forceFields.splice(shieldIdx, 1)[0];
            shieldAbsorbed = true;
            garrisonRemaining = targetNode.garrison;
            this.frameEvents.push({
              type: 'force_field_expired',
              id: removedShield.id,
              nodeId: targetNode.id,
              nodeName: targetNode.name,
              reason: 'orbital_laser_absorbed'
            });
          } else {
            // Deal 75% damage to garrison and kinetic walls
            const initialG = targetNode.garrison || 0;
            damageDealt = Math.ceil(initialG * 0.75);
            targetNode.garrison = Math.max(0, initialG - damageDealt);
            garrisonRemaining = targetNode.garrison;

            if (targetNode.wallHp > 0) {
              const wallDamage = Math.ceil(targetNode.wallHp * 0.75);
              targetNode.wallHp = Math.max(0, targetNode.wallHp - wallDamage);
              if (targetNode.wallHp <= 0) {
                targetNode.walls = [];
              }
            }

            // If sector garrison drops to 0, it neutralizes completely
            if (targetNode.garrison <= 0) {
              demolishedToNeutral = true;
              targetNode.owner = null;
              targetNode.garrison = 0;
              targetNode.walls = [];
              targetNode.wallHp = 0;

              // Cancel any outgoing stream jobs dispatched from this neutralized sector
              this.streamJobs = this.streamJobs.filter(j => j.sourceNodeId !== targetNode.id);

              if (oldOwner) {
                const victimFaction = this.getFaction(oldOwner);
                if (victimFaction && victimFaction.stats) {
                  victimFaction.stats.territoriesLost = (victimFaction.stats.territoriesLost || 0) + 1;
                }
              }
            }
          }
        }

        // Blast marching units in area (unless shield fully absorbed the orbital strike)
        if (!shieldAbsorbed) {
          for (let u of this.units) {
            if (!u.alive) continue;
            // In team game, orbital blast does NOT destroy allied troops!
            if (this.gameMode === 'teams' && this.isAllied(s.factionId, u.ownerId)) continue;
            const d = Math.hypot(u.x - s.x, u.y - s.y);
            if (d <= s.blastRadius) {
              u.alive = false;
            }
          }
        }

        this.frameEvents.push({
          type: 'orbital_detonation',
          id: s.id,
          x: s.x,
          y: s.y,
          targetNodeId: targetNode ? targetNode.id : s.targetNodeId,
          nodeName,
          oldOwner,
          shieldAbsorbed,
          damageDealt,
          garrisonRemaining,
          demolishedToNeutral,
          casterName: s.factionName,
          color: s.color,
          blastRadius: s.blastRadius
        });
      }

      if (s.timer >= s.delay + 0.8) {
        this.orbitalStrikes.splice(i, 1);
      }
    }

    // Clean up units destroyed by hazards (vortices, orbital strikes)
    this.units = this.units.filter(u => u.alive);

    // 7D. Update Force Fields
    for (let i = this.forceFields.length - 1; i >= 0; i--) {
      const ff = this.forceFields[i];
      ff.timer -= dt;
      if (ff.timer <= 0) {
        this.frameEvents.push({
          type: 'force_field_expired',
          id: ff.id,
          nodeId: ff.targetNodeId,
          nodeName: ff.nodeName
        });
        this.forceFields.splice(i, 1);
      }
    }

    // 7D2. Update Hellfire Missile Barrage ("Fire Rain")
    allFactions.forEach(faction => {
      if (faction.fireRainActive && faction.fireRainTimer > 0) {
        faction.fireRainTimer -= dt;
        faction.fireRainMissileAccumulator = (faction.fireRainMissileAccumulator || 0) + dt * 14;

        const targetPos = faction.fireRainTargetPos || { x: 1200, y: 675 };

        while (faction.fireRainMissileAccumulator >= 1) {
          faction.fireRainMissileAccumulator -= 1;
          const jitterAngle = Math.random() * Math.PI * 2;
          const jitterRadius = Math.random() * 45;
          const tx = Math.max(60, Math.min(2340, targetPos.x + Math.cos(jitterAngle) * jitterRadius));
          const ty = Math.max(60, Math.min(1290, targetPos.y + Math.sin(jitterAngle) * jitterRadius));

          const fallAngle = Math.PI / 2 + (Math.random() - 0.5) * 0.35;
          const fallDist = 480 + Math.random() * 120;
          const sx = tx - Math.cos(fallAngle) * fallDist;
          const sy = ty - Math.sin(fallAngle) * fallDist;

          const cfgFire = GEO_CONSTANTS.PHANTOM_ABILITIES.fireRain;
          this.fireMissiles.push({
            id: `fm_${this.fireMissileIdCounter++}`,
            casterId: faction.id,
            casterName: faction.name,
            color: faction.color.hex,
            startX: sx,
            startY: sy,
            x: sx,
            y: sy,
            targetX: tx,
            targetY: ty,
            progress: 0,
            duration: 0.42,
            blastRadius: cfgFire?.blastRadius || 50
          });
        }

        if (faction.fireRainTimer <= 0) {
          faction.fireRainActive = false;
          faction.fireRainTimer = 0;
          this.frameEvents.push({
            type: 'fire_rain_end',
            factionId: faction.id,
            casterName: faction.name
          });
        }
      }
    });

    // Update active falling missiles
    for (let i = this.fireMissiles.length - 1; i >= 0; i--) {
      const m = this.fireMissiles[i];
      m.progress += dt / m.duration;
      if (m.progress < 1) {
        m.x = m.startX + (m.targetX - m.startX) * m.progress;
        m.y = m.startY + (m.targetY - m.startY) * m.progress;
      } else {
        // Impact & Detonation!
        m.x = m.targetX;
        m.y = m.targetY;

        // 1. Sector Garrison & Walls damage (chips away with upgraded damage per missile)
        const hitNode = this.nodes.find(n => Math.hypot(n.x - m.targetX, n.y - m.targetY) <= (n.radius + 18));
        let hitNodeName = null;
        if (hitNode) {
          hitNodeName = hitNode.name;
          const isAlliedSector = Boolean(this.gameMode === 'teams' && hitNode.owner && this.isAllied(m.casterId, hitNode.owner));
          if (!isAlliedSector) {
            const cfgFire = GEO_CONSTANTS.PHANTOM_ABILITIES.fireRain;
            const wallDmg = cfgFire?.wallDamagePerMissile || 8;
            const garrisonDmg = cfgFire?.damagePerMissile || 6;
            if (hitNode.wallHp && hitNode.wallHp > 0) {
              hitNode.wallHp = Math.max(0, hitNode.wallHp - wallDmg);
              if (hitNode.wallHp === 0) {
                hitNode.walls = [];
                this.frameEvents.push({
                  type: 'wall_breached',
                  nodeId: hitNode.id,
                  nodeName: hitNode.name,
                  x: hitNode.x,
                  y: hitNode.y
                });
              }
            } else {
              hitNode.garrison = Math.max(0, hitNode.garrison - garrisonDmg);
              // If a sector hits zero garrison, it turns neutral!
              if (hitNode.garrison === 0 && hitNode.owner !== null) {
                const oldOwner = hitNode.owner;
                hitNode.owner = null;
                hitNode.walls = [];
                hitNode.wallHp = 0;
                this.streamJobs = this.streamJobs.filter(j => j.sourceNodeId !== hitNode.id);

                if (oldOwner) {
                  const victimFaction = this.getFaction(oldOwner);
                  if (victimFaction && victimFaction.stats) {
                    victimFaction.stats.territoriesLost = (victimFaction.stats.territoriesLost || 0) + 1;
                  }
                }

                this.frameEvents.push({
                  type: 'node_neutralized',
                  nodeId: hitNode.id,
                  nodeName: hitNode.name,
                  oldOwner,
                  x: hitNode.x,
                  y: hitNode.y,
                  casterId: m.casterId,
                  casterName: m.casterName,
                  color: '#ff5722'
                });
              }
            }
          }
        }

        // 2. Units in transit caught in blast radius
        for (let u of this.units) {
          if (!u.alive) continue;
          if (u.ownerId === m.casterId) continue;
          if (this.gameMode === 'teams' && this.isAllied(m.casterId, u.ownerId)) continue;
          const d = Math.hypot(u.x - m.targetX, u.y - m.targetY);
          if (d <= m.blastRadius) {
            u.alive = false;
          }
        }

        this.frameEvents.push({
          type: 'fire_missile_detonation',
          id: m.id,
          x: m.targetX,
          y: m.targetY,
          casterId: m.casterId,
          casterName: m.casterName,
          color: m.color,
          nodeName: hitNodeName,
          blastRadius: m.blastRadius
        });

        this.fireMissiles.splice(i, 1);
      }
    }

    // Clean up units destroyed by hazards (vortices, orbital strikes, fire missiles)
    this.units = this.units.filter(u => u.alive);

    // 7E. Track Eliminated Factions & Spite Generation
    allFactions.forEach(faction => {
      const owned = this.nodes.filter(n => n.owner === faction.id).length;
      const streamQueued = this.streamJobs.filter(j => j.ownerId === faction.id && j.remainingCount > 0).length;

      // A faction is eliminated once they lose all their sectors and have no queued stream jobs
      if (!faction.isEliminated && this.gameTime > 3.0 && owned === 0 && streamQueued === 0) {
        faction.isEliminated = true;
        // Generous starting Spite so eliminated players can IMMEDIATELY retaliate!
        faction.spite = Math.max(50, Math.floor((faction.energy || 0) * 0.5 + 40));
        if (!faction.phantomCooldowns) {
          faction.phantomCooldowns = { emp: 0, rift: 0, orbital: 0, shield: 0 };
        }
        this.frameEvents.push({
          type: 'player_eliminated',
          factionId: faction.id,
          factionName: faction.name,
          color: faction.color.hex
        });
      }

      // Passive spite generation for eliminated players (+6.5 Spite/sec)
      // Runs continuously whenever a faction is marked eliminated
      if (faction.isEliminated) {
        faction.spite = (faction.spite || 0) + 6.5 * dt;
      }
    });

    // 8. Tactical AI Behavior
    this.updateAI(dt);

    // 8B. King of the Hill Point Accumulation & Victory Check
    if (this.state === 'playing' && this.gameMode === 'koth') {
      const hillNode = this.getHillNode();
      if (hillNode) {
        if (hillNode.owner) {
          const ownerFaction = this.getFaction(hillNode.owner);
          if (ownerFaction) {
            if (this.lastHillOwner !== hillNode.owner) {
              this.frameEvents.push({
                type: 'hill_captured',
                nodeId: hillNode.id,
                nodeName: hillNode.name,
                ownerId: hillNode.owner,
                ownerName: ownerFaction.name,
                ownerColor: ownerFaction.color
              });
              this.lastHillOwner = hillNode.owner;
            }

            const scoreKey = (this.gameMode === 'teams' && ownerFaction.team) ? ownerFaction.team : ownerFaction.id;
            const pts = (GEO_CONSTANTS.KOTH_POINTS_PER_SEC || 1.0) * dt;
            this.hillScores[scoreKey] = (this.hillScores[scoreKey] || 0) + pts;

            const targetPts = GEO_CONSTANTS.KOTH_TARGET_POINTS || 100;
            if (this.hillScores[scoreKey] >= targetPts) {
              if (this.gameMode === 'teams' && ownerFaction.team) {
                this.declareTeamWinner(ownerFaction.team, 'hill_supremacy');
              } else {
                this.declareWinner(ownerFaction.id, 'hill_supremacy');
              }
              return this.frameEvents;
            }
          }
        } else {
          if (this.lastHillOwner !== null) {
            this.frameEvents.push({
              type: 'hill_lost',
              nodeId: hillNode.id,
              nodeName: hillNode.name
            });
            this.lastHillOwner = null;
          }
        }
      }
    }

    // 9. Check Victory Condition
    this.checkVictory();

    return this.frameEvents;
  }

  /**
   * High-Performance Tactical RTS AI for Bots
   * Configurable by difficulty (Casual, Tactical/Normal, Expert).
   * Aggressively expands, coordinates multi-sector invasions, reinforces frontlines,
   * dynamically upgrades tech, and triggers Tactical Overdrive blitzes.
   */
  updateAI(dt) {
    const diffConfig = (GEO_CONSTANTS.AI_DIFFICULTIES && GEO_CONSTANTS.AI_DIFFICULTIES[this.difficulty])
      || GEO_CONSTANTS.AI_DIFFICULTIES.normal;

    // Decrement bot-specific attack cooldowns, phantom action cooldowns, and global human attack cooldown
    this.aiBots.forEach(bot => {
      if (bot.attackCooldown > 0) {
        bot.attackCooldown = Math.max(0, bot.attackCooldown - dt);
      }
      if (bot.phantomActionCooldown > 0) {
        bot.phantomActionCooldown = Math.max(0, bot.phantomActionCooldown - dt);
      }
    });
    if (this.lastHumanAttackCooldown > 0) {
      this.lastHumanAttackCooldown = Math.max(0, this.lastHumanAttackCooldown - dt);
    }

    this.aiThinkTimer = (this.aiThinkTimer || 0) + dt;
    if (this.aiThinkTimer < diffConfig.thinkInterval) return;
    this.aiThinkTimer = 0;

    const allNodes = this.nodes;
    const allFactions = this.getAllFactions();

    this.aiBots.forEach(bot => {
      if (bot.isEliminated) {
        this.handleEliminatedBotPhantom(bot, diffConfig, dt);
        return;
      }

      const botNodes = allNodes.filter(n => n.owner === bot.id);
      if (botNodes.length === 0) return;

      // 1. DYNAMIC UPGRADE ECONOMY (Invest in upgrades up to difficulty tier + Blitz!)
      this.handleBotUpgrades(bot, botNodes, diffConfig);

      // Bot attack cooldown check (prevents rapid-fire continuous assault)
      if ((bot.attackCooldown || 0) > 0) return;

      // 2. TARGET SELECTION & COORDINATED ATTACK DISPATCH
      const readySources = botNodes.filter(n => n.garrison >= diffConfig.attackThreshold);
      if (readySources.length === 0) return;

      // Evaluate best target across the entire galaxy
      let bestTarget = null;
      let bestScore = -Infinity;
      let bestSource = null;

      // Check all non-friendly nodes (neutrals & enemies)
      allNodes.forEach(target => {
        if (target.owner === bot.id) return;
        if (target.owner && this.isAllied(bot.id, target.owner)) return;

        const targetFaction = target.owner ? this.getFaction(target.owner) : null;
        const isHumanTarget = targetFaction && !targetFaction.isAI;

        // Anti-relentless player protections:
        if (isHumanTarget) {
          // 1. Opening match grace period
          if (this.gameTime < (diffConfig.humanGracePeriod || 0)) {
            return;
          }

          // 2. Cooldown between ANY bot attacking a human player
          if (diffConfig.humanAttackCooldown && (this.lastHumanAttackCooldown || 0) > 0) {
            return;
          }

          // 3. Anti-Dogpiling: do not attack a human sector that is already under siege
          if (diffConfig.antiDogpile) {
            const activeStreams = this.streamJobs.filter(j => j.targetNodeId === target.id && j.ownerId !== bot.id).length;
            const activeUnits = this.units.filter(u => u.targetNodeId === target.id && u.ownerId !== bot.id && u.alive).length;
            const isUnderSiege = (diffConfig.id === 'casual')
              ? (activeStreams > 0 || activeUnits > 0)
              : (activeStreams > 1 || activeUnits > 8);
            if (isUnderSiege) {
              return;
            }
          }

          // 4. Struggling player protection on Casual (don't crush player with <= 2 sectors if neutrals remain)
          if (diffConfig.protectStrugglingPlayer) {
            const humanSectors = allNodes.filter(n => n.owner === target.owner).length;
            const neutralSectors = allNodes.filter(n => !n.owner).length;
            if (humanSectors <= 2 && neutralSectors > 1) {
              return;
            }
          }
        }

        readySources.forEach(source => {
          if (source.id === target.id) return;
          const score = this.scoreAttackTarget(bot, source, target, botNodes, diffConfig);
          if (score > bestScore) {
            bestScore = score;
            bestTarget = target;
            bestSource = source;
          }
        });
      });

      // 3. EXECUTE ATTACK / INVASION
      if (bestTarget && bestScore > 0) {
        const targetDefense = bestTarget.garrison;
        const diff = bestSource ? (bestSource.garrison - targetDefense) : 0;

        // In casual difficulty, do not attack enemy sectors without required troop superiority
        if (bestTarget.owner && diff < (diffConfig.minAdvantage !== undefined ? diffConfig.minAdvantage : 2)) {
          return;
        }

        const targetFaction = bestTarget.owner ? this.getFaction(bestTarget.owner) : null;
        const isHumanTarget = targetFaction && !targetFaction.isAI;

        const frac = diffConfig.attackFraction || 1.0;
        const minRetained = diffConfig.minRetainedGarrison || 0;

        // If target has formidable defense, coordinate multi-sector pincer strike (if allowed)!
        if (diffConfig.coordinatedAssault && targetDefense >= 18 && botNodes.length >= 2) {
          const maxSectors = diffConfig.maxCoordinatedSectors || 2;
          const nearbySources = botNodes
            .filter(n => n.id !== bestTarget.id && (n.garrison - minRetained) >= Math.max(4, diffConfig.attackThreshold * 0.75))
            .sort((a, b) => {
              const da = Math.hypot(a.x - bestTarget.x, a.y - bestTarget.y);
              const db = Math.hypot(b.x - bestTarget.x, b.y - bestTarget.y);
              return da - db;
            })
            .slice(0, maxSectors);

          if (nearbySources.length >= 2) {
            let anyLaunched = false;
            nearbySources.forEach(src => {
              const maxSend = src.garrison - minRetained;
              if (maxSend > 0) {
                const sendFrac = Math.max(0.1, Math.min(frac, maxSend / src.garrison));
                if (this.launchAttack(bot.id, src.id, bestTarget.id, sendFrac)) {
                  anyLaunched = true;
                }
              }
            });
            if (anyLaunched) {
              bot.attackCooldown = diffConfig.botAttackCooldown || 2.0;
              if (isHumanTarget) {
                this.lastHumanAttackCooldown = diffConfig.humanAttackCooldown || 0;
              }
              return;
            }
          }
        }

        // Standard decisive strike from best single source
        if (bestSource) {
          const maxSend = bestSource.garrison - minRetained;
          if (maxSend > 0) {
            const sendFrac = Math.max(0.1, Math.min(frac, maxSend / bestSource.garrison));
            if (this.launchAttack(bot.id, bestSource.id, bestTarget.id, sendFrac)) {
              bot.attackCooldown = diffConfig.botAttackCooldown || 2.0;
              if (isHumanTarget) {
                this.lastHumanAttackCooldown = diffConfig.humanAttackCooldown || 0;
              }
              return;
            }
          }
        }
      }

      // 4. FRONTLINE REINFORCEMENT (Transfer troops from surplus backline to threatened frontline)
      if (diffConfig.reinforcementAllowed && botNodes.length >= 2) {
        this.handleBotReinforcement(bot, botNodes);
      }
    });
  }

  /**
   * Smart Economy Management for Bot respecting Difficulty Caps
   */
  handleBotUpgrades(bot, botNodes, diffConfig) {
    if (!diffConfig) {
      diffConfig = (GEO_CONSTANTS.AI_DIFFICULTIES && GEO_CONSTANTS.AI_DIFFICULTIES[this.difficulty])
        || GEO_CONSTANTS.AI_DIFFICULTIES.normal;
    }

    const energy = bot.energy;
    const upg = bot.upgrades;

    // Blitz Overdrive Check (Must be allowed on current difficulty)
    if (diffConfig.blitzAllowed && energy >= diffConfig.blitzMinEnergy && bot.blitzCooldown === 0) {
      const totalTroops = botNodes.reduce((sum, n) => sum + n.garrison, 0);
      if (totalTroops >= 30 || botNodes.length >= 3 || Math.random() < 0.25) {
        this.triggerBlitz(bot.id);
      }
    }

    // Production Tree (capped by diffConfig.maxProdUpgrade)
    const prodTree = GEO_CONSTANTS.UPGRADES.production;
    const maxProd = Math.min(diffConfig.maxProdUpgrade || 5, prodTree.levels.length);
    if (upg.production < maxProd) {
      const nextTier = prodTree.levels[upg.production];
      if (energy >= nextTier.cost && (Math.random() < 0.75 || energy >= nextTier.cost + 40)) {
        this.buyUpgrade(bot.id, 'production');
      }
    }

    // Speed Tree (capped by diffConfig.maxSpeedUpgrade)
    const speedTree = GEO_CONSTANTS.UPGRADES.speed;
    const maxSpeed = Math.min(diffConfig.maxSpeedUpgrade || 4, speedTree.levels.length);
    if (upg.speed < maxSpeed) {
      const nextTier = speedTree.levels[upg.speed];
      if (energy >= nextTier.cost && (upg.production >= 2 || energy >= nextTier.cost + 50)) {
        this.buyUpgrade(bot.id, 'speed');
      }
    }

    // Fortify Tree (capped by diffConfig.maxFortifyUpgrade)
    const fortTree = GEO_CONSTANTS.UPGRADES.fortify;
    const maxFort = Math.min(diffConfig.maxFortifyUpgrade || 4, fortTree.levels.length);
    if (upg.fortify < maxFort) {
      const nextTier = fortTree.levels[upg.fortify];
      if (energy >= nextTier.cost && (upg.production >= 2 || energy >= nextTier.cost + 60)) {
        this.buyUpgrade(bot.id, 'fortify');
      }
    }
  }

  /**
   * Strategic Score for Attacking Candidate Target respecting Difficulty Advantage
   */
  scoreAttackTarget(bot, source, target, botNodes, diffConfig) {
    if (!diffConfig) {
      diffConfig = (GEO_CONSTANTS.AI_DIFFICULTIES && GEO_CONSTANTS.AI_DIFFICULTIES[this.difficulty])
        || GEO_CONSTANTS.AI_DIFFICULTIES.normal;
    }

    const dist = Math.hypot(source.x - target.x, source.y - target.y);
    const distFactor = Math.max(0.15, 1 - dist / 2600);

    // Teammate node handling
    if (target.owner && (target.owner === bot.id || this.isAllied(bot.id, target.owner))) {
      // In King of the Hill, aggressively reinforce the hill if held by self or ally!
      if (this.gameMode === 'koth' && target.isHill) {
        if (target.garrison < 35 && source.garrison > 18) {
          return 160 + (35 - target.garrison) * 2.5 + distFactor * 40;
        }
      }
      if (target.owner === bot.id) return -1; // own node
      // Ally node: reinforce if teammate is low on garrison and bot has surplus
      if (diffConfig.reinforcementAllowed && target.garrison < 25 && source.garrison > 20) {
        return 50 + (25 - target.garrison) * 2 + distFactor * 30;
      }
      return -1; // do not attack ally
    }

    const isNeutral = !target.owner;
    const isEnemy = target.owner && !this.isAllied(bot.id, target.owner);
    const troops = source.garrison;
    const defense = target.garrison;
    const diff = troops - defense;

    let score = 0;

    if (isNeutral) {
      // Neutral expansion: essential for building galactic dominion
      if (diff > (diffConfig.minAdvantage !== undefined ? diffConfig.minAdvantage : 2)) {
        score = 130 + diff * 2.0 + distFactor * 70;
      } else if (diff >= -6) {
        score = 80 + diff * 2.5 + distFactor * 55;
      } else {
        score = 35 + distFactor * 40;
      }

      // Casual bots heavily prioritize neutral expansion over hostile sectors
      if (diffConfig.id === 'casual') {
        score += 70;
      }

      // Value core nodes higher
      if (target.radius >= 42) {
        score += 35;
      }
    } else if (isEnemy) {
      // Enemy conquest
      if (diff < (diffConfig.minAdvantage !== undefined ? diffConfig.minAdvantage : 2)) {
        // Under-strength attack on enemy territory penalized on easier difficulties
        score = Math.max(10, 30 + diff * 1.5 + distFactor * 25);
      } else if (defense <= 8) {
        // Vulnerable enemy sector
        score = 150 + (12 - defense) * 4.0 + distFactor * 60;
      } else if (diff > 4) {
        score = 110 + diff * 2.5 + distFactor * 50;
      } else if (diff >= -4) {
        score = 70 + diff * 1.8 + distFactor * 40;
      } else {
        score = 30 + distFactor * 30;
      }

      // Check if target is a human player and apply difficulty target damping
      const targetFaction = target.owner ? this.getFaction(target.owner) : null;
      const isHumanTarget = targetFaction && !targetFaction.isAI;
      if (isHumanTarget && diffConfig.humanTargetDamping !== undefined) {
        score *= diffConfig.humanTargetDamping;
      }

      if (target.radius >= 42) {
        score += 30;
      }
    }

    // High garrison incentive to expand
    if (troops >= 35) {
      score += 25;
    }

    // King of the Hill strategic target weighting
    if (this.gameMode === 'koth' && target.isHill) {
      if (isNeutral) {
        score += 85; // High priority to claim the central hill
      } else if (isEnemy) {
        const hillOwnerScore = this.hillScores[target.owner] || 0;
        // Urgent priority to dethrone whoever holds the Hill, scaling as they approach 100
        score += 100 + (hillOwnerScore / 100) * 110;
      }
    }

    return score;
  }

  /**
   * Transfer surplus troops from safe interior to frontline sectors
   */
  handleBotReinforcement(bot, botNodes) {
    const allNodes = this.nodes;
    const enemyNodes = allNodes.filter(n => n.owner && n.owner !== bot.id);
    if (enemyNodes.length === 0) return;

    const surplusNodes = botNodes.filter(n => n.garrison > 20);
    if (surplusNodes.length === 0) return;

    // Threatened node close to enemies
    const threatenedNodes = botNodes.filter(n => {
      if (n.garrison >= 16) return false;
      return enemyNodes.some(en => Math.hypot(n.x - en.x, n.y - en.y) < 650);
    });

    if (threatenedNodes.length === 0) return;

    const source = surplusNodes[Math.floor(Math.random() * surplusNodes.length)];
    const target = threatenedNodes.sort((a, b) => a.garrison - b.garrison)[0];

    if (source && target && source.id !== target.id) {
      this.launchAttack(bot.id, source.id, target.id, 1.0);
    }
  }

  /**
   * Eliminated AI Bot Rogue Phantom Saboteur:
   * Channels spite into EMP, Quantum Vortices, Force Fields, and Orbital Strikes
   * while strictly respecting difficulty pacing and target selection rules.
   */
  handleEliminatedBotPhantom(bot, diffConfig, dt) {
    if (!diffConfig || !diffConfig.phantomAllowed) return;
    if ((bot.phantomActionCooldown || 0) > 0) return;

    const spite = bot.spite || 0;
    const minSpite = diffConfig.phantomMinSpite !== undefined ? diffConfig.phantomMinSpite : 45;
    if (spite < minSpite) return;

    const allNodes = this.nodes;
    const allUnits = this.units.filter(u => u.alive);
    const isTeams = this.gameMode === 'teams';
    const isKoth = this.gameMode === 'koth';
    const cfg = GEO_CONSTANTS.PHANTOM_ABILITIES;
    const cds = bot.phantomCooldowns || { emp: 0, rift: 0, orbital: 0, shield: 0 };

    // Helper: Is a target human protected under casual difficulty?
    const isProtectedTarget = (targetFaction) => {
      if (!targetFaction || targetFaction.isAI) return false;
      if (diffConfig.id === 'casual') {
        // Protect struggling humans with <= 2 sectors
        const humanSectors = allNodes.filter(n => n.owner === targetFaction.id).length;
        if (humanSectors <= 2) return true;
        // Anti-dogpile cooldown
        if (diffConfig.antiDogpile && (this.lastHumanAttackCooldown || 0) > 0) return true;
      }
      return false;
    };

    // Candidate enemy nodes (owned by someone else and not allied)
    const enemyNodes = allNodes.filter(n => n.owner && n.owner !== bot.id && !this.isAllied(bot.id, n.owner));
    if (enemyNodes.length === 0) return;

    // Rank enemy nodes: prioritize leader or highest garrison
    const dominanceMap = new Map();
    allNodes.forEach(n => {
      if (n.owner) dominanceMap.set(n.owner, (dominanceMap.get(n.owner) || 0) + 1);
    });

    const scoredEnemyNodes = enemyNodes
      .filter(n => {
        const ownerFaction = this.getFaction(n.owner);
        return !isProtectedTarget(ownerFaction);
      })
      .map(n => {
        const ownerCount = dominanceMap.get(n.owner) || 1;
        let score = n.garrison + ownerCount * 8;
        if (n.type === 'capital') score += 20;
        if (isKoth && n.isHill) score += 60; // Highest priority for King of the Hill!
        return { node: n, score };
      })
      .sort((a, b) => b.score - a.score);

    // 0. HELLFIRE MISSILE BARRAGE (Unlocked after 5 orbital strikes)
    if (bot.fireRainActive && bot.fireRainTimer > 0) {
      if (scoredEnemyNodes.length > 0) {
        const targetNode = scoredEnemyNodes[Math.floor(Math.random() * Math.min(3, scoredEnemyNodes.length))].node;
        this.paintPhantomFireRain(bot.id, targetNode.x, targetNode.y);
      }
      return;
    }

    const reqCasts = GEO_CONSTANTS.PHANTOM_ABILITIES.fireRain?.requiredOrbitalCasts || 5;
    if ((bot.orbitalCastCount || 0) >= reqCasts && diffConfig.phantomOrbitalAllowed && !bot.fireRainActive) {
      if (this.startPhantomFireRain(bot.id)) {
        if (scoredEnemyNodes.length > 0) {
          this.paintPhantomFireRain(bot.id, scoredEnemyNodes[0].node.x, scoredEnemyNodes[0].node.y);
        }
        bot.phantomActionCooldown = 2.0;
        return;
      }
    }

    // 1. TACTICAL FORCE FIELD (spiteCost: 50)
    // In Teams Mode: Protect threatened ally sectors (cannot shield team's last sector)!
    if (isTeams && spite >= cfg.shield.spiteCost && cds.shield <= 0) {
      const allyNodes = allNodes.filter(n => n.owner && (n.owner === bot.id || this.isAllied(bot.id, n.owner)));
      if (allyNodes.length > 1) {
        const threatenedAlly = allyNodes.find(n => {
          if (isKoth && (n.isHill || n.id === 'node_core_0')) return false;
          const ownerSectors = allNodes.filter(other => other.owner === n.owner).length;
          if (ownerSectors <= 1) return false;
          const incomingHostiles = allUnits.filter(u => u.targetNodeId === n.id && !this.isAllied(bot.id, u.ownerId)).length;
          const alreadyShielded = this.forceFields.some(f => f.targetNodeId === n.id);
          return (incomingHostiles > 3 || n.garrison < 10) && !alreadyShielded;
        });

        if (threatenedAlly) {
          if (this.castPhantomShield(bot.id, threatenedAlly.x, threatenedAlly.y, threatenedAlly.id)) {
            bot.phantomActionCooldown = diffConfig.phantomCastCooldown || 4.5;
            return;
          }
        }
      }
    }

    // 2. ORBITAL KINETIC STRIKE (spiteCost: 110)
    // Devastating nuke: only allowed on Normal / Expert difficulties
    if (diffConfig.phantomOrbitalAllowed && spite >= cfg.orbital.spiteCost && cds.orbital <= 0) {
      // Priority 1: In KOTH mode, if enemy controls The Quantum Core, NUKE IT!
      if (isKoth) {
        const hillNode = this.getHillNode();
        if (hillNode && hillNode.owner && !this.isAllied(bot.id, hillNode.owner)) {
          const hillOwnerFaction = this.getFaction(hillNode.owner);
          if (!isProtectedTarget(hillOwnerFaction)) {
            if (this.castPhantomOrbital(bot.id, hillNode.x, hillNode.y, hillNode.id)) {
              bot.phantomActionCooldown = diffConfig.phantomCastCooldown || 4.5;
              return;
            }
          }
        }
      }

      // Priority 2: Highest scored enemy citadel with formidable garrison
      const primeTarget = scoredEnemyNodes.find(item => item.node.garrison >= (diffConfig.id === 'expert' ? 14 : 22));
      if (primeTarget) {
        if (this.castPhantomOrbital(bot.id, primeTarget.node.x, primeTarget.node.y, primeTarget.node.id)) {
          bot.phantomActionCooldown = diffConfig.phantomCastCooldown || 4.5;
          return;
        }
      }
    }

    // 3. QUANTUM VORTEX (spiteCost: 65)
    // Swallow large clusters of marching enemy units
    if (spite >= cfg.rift.spiteCost && cds.rift <= 0) {
      const hostileUnits = allUnits.filter(u => u.ownerId !== bot.id && !this.isAllied(bot.id, u.ownerId));
      const minUnitsRequired = (diffConfig.id === 'expert' ? 3 : 5);

      if (hostileUnits.length >= minUnitsRequired) {
        for (let i = 0; i < hostileUnits.length; i++) {
          const u = hostileUnits[i];
          const nearby = hostileUnits.filter(other => Math.hypot(other.x - u.x, other.y - u.y) < (cfg.rift.radius || 80));
          if (nearby.length >= minUnitsRequired) {
            const avgX = Math.round(nearby.reduce((sum, n) => sum + n.x, 0) / nearby.length);
            const avgY = Math.round(nearby.reduce((sum, n) => sum + n.y, 0) / nearby.length);

            // Don't place directly on top of an ally node or the hill in KOTH
            const nearAlly = allNodes.some(n => this.isAllied(bot.id, n.owner) && Math.hypot(n.x - avgX, n.y - avgY) < n.radius + 30);
            const hillNode = isKoth ? this.getHillNode() : null;
            const nearHill = hillNode && Math.hypot(avgX - hillNode.x, avgY - hillNode.y) <= (hillNode.radius + 30);
            if (!nearAlly && !nearHill) {
              if (this.castPhantomRift(bot.id, avgX, avgY)) {
                bot.phantomActionCooldown = diffConfig.phantomCastCooldown || 4.5;
                return;
              }
            }
          }
        }
      }
    }

    // 4. EMP LOCKDOWN (spiteCost: 40)
    // Freeze production and departures on high-threat enemy sector
    if (spite >= cfg.emp.spiteCost && cds.emp <= 0) {
      const empTarget = scoredEnemyNodes.find(item => {
        if (isKoth && (item.node.isHill || item.node.id === 'node_core_0')) return false;
        const isAlreadyEmp = this.empEffects.some(e => e.targetNodeId === item.node.id);
        const isShielded = this.forceFields.some(f => f.targetNodeId === item.node.id);
        return !isAlreadyEmp && !isShielded && item.node.garrison >= 10;
      });

      if (empTarget) {
        if (this.castPhantomEmp(bot.id, empTarget.node.id)) {
          bot.phantomActionCooldown = diffConfig.phantomCastCooldown || 4.5;
          return;
        }
      }
    }
  }

  /**
   * Check if any faction controls all nodes or has won the galactic war
   */
  checkVictory() {
    if (this.state !== 'playing') return;
    // Grace period: match cannot end in the first 1.5 seconds
    if (this.gameTime < 1.5) return;

    if (this.gameMode === 'teams') {
      this.checkTeamVictory();
      return;
    }

    const allFactions = this.getAllFactions();
    const totalNodes = this.nodes.length;
    if (totalNodes === 0) return;

    // Count actual NODES owned by each faction
    const nodeCounts = new Map();

    this.nodes.forEach(n => {
      if (n.owner) {
        nodeCounts.set(n.owner, (nodeCounts.get(n.owner) || 0) + 1);
      }
    });

    // Determine active competing factions (must have either owned nodes, streaming jobs, or traveling units)
    const activeFactions = allFactions.filter(f => {
      const owned = nodeCounts.get(f.id) || 0;
      const streamQueued = this.streamJobs.filter(j => j.ownerId === f.id && j.remainingCount > 0).length;
      const traveling = this.units.filter(u => u.ownerId === f.id && u.alive).length;
      return (owned > 0 || streamQueued > 0 || traveling > 0);
    });

    // Condition 1: When all opposing players and AI are eliminated (only 1 faction remains with forces)
    // Neutral zones do NOT count as a faction! The sole surviving faction wins immediately!
    if (allFactions.length > 1 && activeFactions.length === 1) {
      this.declareWinner(activeFactions[0].id);
      return;
    }

    // Condition 2: 100% Complete Conquest (A faction owns every single sector on the map)
    for (const [factionId, count] of nodeCounts.entries()) {
      if (count === totalNodes) {
        this.declareWinner(factionId);
        return;
      }
    }
  }

  checkTeamVictory() {
    const allFactions = this.getAllFactions();
    const totalNodes = this.nodes.length;
    if (totalNodes === 0) return;

    const teamNodeCounts = new Map();

    this.nodes.forEach(n => {
      if (n.owner) {
        const ownerFaction = this.getFaction(n.owner);
        if (ownerFaction && ownerFaction.team) {
          teamNodeCounts.set(ownerFaction.team, (teamNodeCounts.get(ownerFaction.team) || 0) + 1);
        }
      }
    });

    const candidateTeams = Array.from(new Set(allFactions.map(f => f.team).filter(Boolean)));
    const activeTeams = [];

    candidateTeams.forEach(teamId => {
      const teamFactions = allFactions.filter(f => f.team === teamId);
      if (teamFactions.length === 0) return;

      const teamNodes = teamNodeCounts.get(teamId) || 0;
      const teamUnits = this.units.filter(u => {
        if (!u.alive) return false;
        const uf = this.getFaction(u.ownerId);
        return uf && uf.team === teamId;
      }).length;
      const teamStreams = this.streamJobs.filter(j => {
        if (j.remainingCount <= 0) return false;
        const jf = this.getFaction(j.ownerId);
        return jf && jf.team === teamId;
      }).length;

      if (teamNodes > 0 || teamUnits > 0 || teamStreams > 0) {
        activeTeams.push({
          id: teamId,
          nodes: teamNodes,
          units: teamUnits,
          factions: teamFactions
        });
      }
    });

    // Condition 1: When all opposing teams are eliminated (only 1 team remains active)
    // Neutral zones do NOT count as a team! The sole surviving team wins!
    if (candidateTeams.length > 1 && activeTeams.length === 1) {
      this.declareTeamWinner(activeTeams[0].id);
      return;
    }

    // Condition 2: A team controls 85%+ of the map or all nodes
    for (const t of activeTeams) {
      if (t.nodes / totalNodes >= 0.85) {
        this.declareTeamWinner(t.id);
        return;
      }
    }
  }

  declareTeamWinner(winningTeamId, reason = 'domination') {
    const allFactions = this.getAllFactions();
    const winningFactions = allFactions.filter(f => f.team === winningTeamId);
    if (winningFactions.length === 0) return;

    const teamNames = {
      team_blue: 'BLUE TEAM',
      team_red: 'RED TEAM',
      team_alpha: 'BLUE TEAM',
      team_omega: 'RED TEAM'
    };
    const teamColors = {
      team_blue: { hex: '#2979ff', glow: '#5393ff' },
      team_red: { hex: '#ff1744', glow: '#ff5252' },
      team_alpha: { hex: '#2979ff', glow: '#5393ff' },
      team_omega: { hex: '#ff1744', glow: '#ff5252' }
    };

    const combinedStats = {
      territoriesCaptured: winningFactions.reduce((sum, f) => sum + (f.stats.territoriesCaptured || 0), 0),
      troopsSpawned: winningFactions.reduce((sum, f) => sum + (f.stats.troopsSpawned || 0), 0),
      troopsLost: winningFactions.reduce((sum, f) => sum + (f.stats.troopsLost || 0), 0),
      troopsClashed: winningFactions.reduce((sum, f) => sum + (f.stats.troopsClashed || 0), 0)
    };

    this.state = 'game_over';
    this.winner = {
      isTeam: true,
      teamId: winningTeamId,
      name: teamNames[winningTeamId] || 'VICTORIOUS ALLIANCE',
      color: teamColors[winningTeamId] || { hex: '#00f0ff', glow: '#38bdf8' },
      members: winningFactions.map(f => ({ id: f.id, name: f.name, color: f.color })),
      stats: combinedStats,
      gameTime: Math.round(this.gameTime),
      reason,
      title: (reason === 'hill_supremacy') ? 'ALLIED HILL SUPREMACY' : 'ALLIED DOMINATION ACHIEVED'
    };

    this.frameEvents.push({
      type: 'game_won',
      winner: this.winner
    });
  }

  declareWinner(winningFactionId, reason = 'domination') {
    const allFactions = this.getAllFactions();
    const winningFaction = allFactions.find(f => f.id === winningFactionId);
    if (!winningFaction) return;

    this.state = 'game_over';
    this.winner = {
      id: winningFaction.id,
      name: winningFaction.name,
      color: winningFaction.color,
      stats: winningFaction.stats,
      gameTime: Math.round(this.gameTime),
      reason,
      title: (reason === 'hill_supremacy') ? 'KING OF THE HILL' : 'DOMINATION ACHIEVED'
    };

    this.frameEvents.push({
      type: 'game_won',
      winner: this.winner
    });
  }

  /**
   * Big Screen Host Snapshot (Rich visual data for 60fps canvas)
   */
  getHostSnapshot(events = []) {
    const totalNodes = this.nodes.length;
    const dominance = {};

    this.nodes.forEach(n => {
      const ownerKey = n.owner || 'neutral';
      dominance[ownerKey] = (dominance[ownerKey] || 0) + 1;
    });

    const dominanceBreakdown = Object.keys(dominance).map(ownerKey => {
      const faction = this.getFaction(ownerKey);
      return {
        ownerId: ownerKey,
        name: faction ? faction.name : 'Neutral',
        color: faction ? faction.color.hex : GEO_CONSTANTS.NEUTRAL_COLOR.hex,
        count: dominance[ownerKey],
        percent: Math.round((dominance[ownerKey] / totalNodes) * 100)
      };
    });

    return {
      roomCode: this.code,
      state: this.state,
      gameMode: this.gameMode,
      mapPreset: this.mapPreset,
      mapStyle: this.mapStyle,
      activeAims: Array.from(this.activeAims.values()),
      gameTime: this.gameTime,
      difficulty: this.difficulty,
      nodes: this.nodes.map(n => {
        const f = n.owner ? this.getFaction(n.owner) : null;
        return {
          id: n.id,
          name: (this.gameMode === 'koth' && n.isHill) ? 'The Quantum Core' : (n.name === 'The Quantum Core' ? (n.baseName || 'Omega Nexus') : n.name),
          x: n.x,
          y: n.y,
          radius: n.radius,
          shape: n.shape,
          type: n.type,
          owner: n.owner,
          ownerTeam: f ? this.normalizeTeamId(f.team) : null,
          prodLevel: f ? (f.upgrades?.production || 1) : 1,
          speedLevel: f ? (f.upgrades?.speed || 1) : 1,
          isHill: Boolean(this.gameMode === 'koth' && n.isHill),
          garrison: n.garrison,
          maxGarrison: n.maxGarrison,
          wallHp: n.wallHp || 0,
          wallMaxHp: n.wallMaxHp || 30,
          walls: n.walls || [],
          polygon: n.polygon || [],
          color: f ? (f.color || GEO_CONSTANTS.NEUTRAL_COLOR) : GEO_CONSTANTS.NEUTRAL_COLOR
        };
      }),
      connections: this.connections,
      units: this.units.map(u => {
        const speed = (u.speed !== undefined) ? u.speed : GEO_CONSTANTS.UNIT_SPEED_BASE;
        return {
          id: u.id,
          ownerId: u.ownerId,
          color: u.color.hex || u.color,
          x: Math.round(u.x * 10) / 10,
          y: Math.round(u.y * 10) / 10,
          vx: Math.round((u.vx || 0) * speed * 10) / 10,
          vy: Math.round((u.vy || 0) * speed * 10) / 10,
          dirX: Math.round((u.vx || 0) * 100) / 100,
          dirY: Math.round((u.vy || 0) * 100) / 100
        };
      }),
      events,
      empEffects: this.empEffects,
      vortices: this.vortices,
      orbitalStrikes: this.orbitalStrikes,
      forceFields: this.forceFields,
      fireMissiles: this.fireMissiles.map(m => ({
        id: m.id,
        x: Math.round(m.x),
        y: Math.round(m.y),
        targetX: Math.round(m.targetX),
        targetY: Math.round(m.targetY),
        color: m.color,
        progress: Math.round(m.progress * 100) / 100
      })),
      dominance: dominanceBreakdown,
      hillData: (this.gameMode === 'koth') ? {
        hillNodeId: this.getHillNode()?.id || null,
        currentOwner: this.getHillNode()?.owner || null,
        targetPoints: GEO_CONSTANTS.KOTH_TARGET_POINTS || 100,
        scores: this.getHillLeaderboard()
      } : null,
      players: this.getAllFactions().map(f => ({
        id: f.id,
        isAI: f.isAI,
        name: f.name,
        color: f.color,
        team: f.team || null,
        energy: Math.floor(f.energy),
        spite: Math.floor(f.spite || 0),
        isEliminated: !!f.isEliminated,
        upgrades: f.upgrades,
        blitzActive: f.blitzTimer > 0,
        stats: f.stats
      })),
      winner: this.winner
    };
  }

  /**
   * Mobile Player Snapshot (Streamlined, responsive radar state)
   */
  getPlayerSnapshot(playerId) {
    const faction = this.getFaction(playerId);
    if (!faction) return null;

    const ownedCount = this.nodes.filter(n => n.owner === playerId).length;
    const totalTroops = this.nodes
      .filter(n => n.owner === playerId)
      .reduce((sum, n) => sum + n.garrison, 0);

    // Performance & Mobile Bandwidth Optimization:
    // Only send static Voronoi polygons & connection lines in first 2.5 seconds.
    // Client caches them and restores them for zero garbage collection overhead.
    const includeStaticGeometry = this.gameTime < 2.5;

    // Allied aiming reticles in Team Conquest mode
    let alliedAims = [];
    if (this.gameMode === 'teams' && faction.team) {
      alliedAims = Array.from(this.activeAims.values()).filter(
        a => a.playerId !== playerId && a.playerTeam === faction.team
      );
    }

    return {
      roomCode: this.roomCode,
      state: this.state,
      gameMode: this.gameMode,
      mapPreset: this.mapPreset,
      mapStyle: this.mapStyle,
      myTeam: faction.team || null,
      alliedAims,
      gameTime: Math.round(this.gameTime * 10) / 10,
      difficulty: this.difficulty,
      playerId,
      color: faction.color,
      name: faction.name,
      energy: Math.floor(faction.energy),
      spite: Math.floor(faction.spite || 0),
      isEliminated: !!faction.isEliminated,
      phantomCooldowns: faction.phantomCooldowns || { emp: 0, rift: 0, orbital: 0, shield: 0 },
      orbitalCastCount: faction.orbitalCastCount || 0,
      fireRainUnlocked: Boolean((faction.orbitalCastCount || 0) >= (GEO_CONSTANTS.PHANTOM_ABILITIES.fireRain?.requiredOrbitalCasts || 5)),
      fireRainActive: Boolean(faction.fireRainActive),
      fireRainTimer: Math.max(0, Math.round((faction.fireRainTimer || 0) * 10) / 10),
      empEffects: this.empEffects,
      vortices: this.vortices,
      orbitalStrikes: this.orbitalStrikes,
      forceFields: this.forceFields,
      fireMissiles: this.fireMissiles.map(m => ({
        id: m.id,
        x: Math.round(m.x),
        y: Math.round(m.y),
        targetX: Math.round(m.targetX),
        targetY: Math.round(m.targetY),
        color: m.color,
        progress: Math.round(m.progress * 100) / 100
      })),
      upgrades: faction.upgrades,
      blitzActive: faction.blitzTimer > 0,
      blitzCooldown: Math.ceil(faction.blitzCooldown),
      wallCooldown: Math.ceil(faction.wallCooldown || 0),
      wallCost: this.getWallCost(playerId),
      ownedCount,
      totalTroops,
      hillData: (this.gameMode === 'koth') ? {
        hillNodeId: this.getHillNode()?.id || null,
        currentOwner: this.getHillNode()?.owner || null,
        targetPoints: GEO_CONSTANTS.KOTH_TARGET_POINTS || 100,
        myScore: Math.floor(this.hillScores[faction.team || playerId] || 0),
        leaderScore: Math.floor(this.getLeadingHillScore()),
        leaderName: this.getLeadingHillFactionName(),
        scores: this.getHillLeaderboard()
      } : null,
      nodes: this.nodes.map(n => {
        const f = n.owner ? this.getFaction(n.owner) : null;
        return {
          id: n.id,
          name: (this.gameMode === 'koth' && n.isHill) ? 'The Quantum Core' : (n.name === 'The Quantum Core' ? (n.baseName || 'Omega Nexus') : n.name),
          x: n.x,
          y: n.y,
          radius: n.radius,
          shape: n.shape,
          owner: n.owner,
          ownerTeam: f ? this.normalizeTeamId(f.team) : null,
          prodLevel: f ? (f.upgrades?.production || 1) : 1,
          speedLevel: f ? (f.upgrades?.speed || 1) : 1,
          isHill: Boolean(this.gameMode === 'koth' && n.isHill),
          garrison: n.garrison,
          wallHp: n.wallHp || 0,
          wallMaxHp: n.wallMaxHp || 30,
          walls: n.walls || [],
          polygon: includeStaticGeometry ? (n.polygon || []) : undefined,
          color: { hex: f ? f.color.hex : GEO_CONSTANTS.NEUTRAL_COLOR.hex },
          isMine: n.owner === playerId,
          isAlly: Boolean(this.isAllied(playerId, n.owner) && n.owner !== playerId)
        };
      }),
      units: this.units.map(u => {
        const speed = (u.speed !== undefined) ? u.speed : GEO_CONSTANTS.UNIT_SPEED_BASE;
        return {
          id: u.id,
          color: u.color.hex || u.color,
          x: Math.round(u.x * 10) / 10,
          y: Math.round(u.y * 10) / 10,
          vx: Math.round((u.vx || 0) * speed * 10) / 10,
          vy: Math.round((u.vy || 0) * speed * 10) / 10,
          dirX: Math.round((u.vx || 0) * 100) / 100,
          dirY: Math.round((u.vy || 0) * 100) / 100
        };
      }),
      events: this.frameEvents,
      connections: includeStaticGeometry ? this.connections : undefined,
      winner: this.winner
    };
  }
}

module.exports = GeoRoom;
