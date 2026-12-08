// GeoState - Geometric Tabletop RTS Constants
const GEO_CONSTANTS = {
  WORLD_WIDTH: 2400,
  WORLD_HEIGHT: 1350,
  TICK_RATE: 30,
  MAX_PLAYERS: 10,

  // Stream & Clash Physics
  CLASH_RADIUS: 22, // Distance at which opposing troops cancel out 1-for-1
  UNIT_SPEED_BASE: 170, // Base pixels per second
  UNIT_STREAM_RATE: 14, // Units dispatched per second from node
  UNIT_RADIUS: 7, // Visual radius of geometric unit

  // Player Colors (Maximal perceptual contrast geometric palette for up to 10 players)
  COLORS: [
    { id: 'crimson', name: 'Crimson Red', hex: '#ff1744', glow: '#ff5252', light: '#ff8a80' },
    { id: 'cyan', name: 'Electric Cyan', hex: '#00f0ff', glow: '#38bdf8', light: '#a5f3fc' },
    { id: 'lime', name: 'Acid Lime', hex: '#00e676', glow: '#69f0ae', light: '#b9f6ca' },
    { id: 'amber', name: 'Neon Yellow', hex: '#ffe600', glow: '#fff04d', light: '#fffde7' },
    { id: 'violet', name: 'Royal Violet', hex: '#9d4edd', glow: '#c77dff', light: '#e0aaff' },
    { id: 'emerald', name: 'Deep Teal', hex: '#00897b', glow: '#26a69a', light: '#80cbc4' },
    { id: 'blaze', name: 'Blaze Orange', hex: '#ff6d00', glow: '#ff9e40', light: '#ffd180' },
    { id: 'magenta', name: 'Hot Magenta', hex: '#ff007f', glow: '#ff409f', light: '#ff80bf' },
    { id: 'cobalt', name: 'Royal Cobalt', hex: '#2979ff', glow: '#5393ff', light: '#82b1ff' },
    { id: 'frost', name: 'Starlight White', hex: '#ffffff', glow: '#e2e8f0', light: '#ffffff' }
  ],

  // Game Modes (Free-For-All, Allied Team Conquest, King of the Hill)
  GAME_MODES: {
    ffa: {
      id: 'ffa',
      name: 'Free-For-All',
      badge: '⚔️ FREE-FOR-ALL',
      desc: 'Every commander for themselves! Total domination of the geometric constellation.'
    },
    teams: {
      id: 'teams',
      name: 'Team Conquest',
      badge: '🤝 TEAM CONQUEST',
      desc: 'Allied 2v2 / Team warfare! Share victory, reinforce friendly sectors, and coordinate strikes.'
    },
    koth: {
      id: 'koth',
      name: 'King of the Hill',
      badge: '👑 KING OF THE HILL',
      desc: 'Hold the central Quantum Core to accumulate 100 Hill Points and claim galactic supremacy!'
    }
  },

  // King of the Hill Parameters
  KOTH_TARGET_POINTS: 100, // Points required to win the crown
  KOTH_POINTS_PER_SEC: 1.0, // Points generated per second of holding the hill

  // Teams in Team Conquest Mode (Blue Team vs Red Team)
  TEAMS: [
    { id: 'team_blue', name: 'Blue Team', hex: '#2979ff', glow: '#5393ff', badge: '🔷 BLUE' },
    { id: 'team_red', name: 'Red Team', hex: '#ff1744', glow: '#ff5252', badge: '🔴 RED' }
  ],

  // Map Size Presets
  MAP_PRESETS: [
    { id: 'standard', name: 'Standard', nodeCount: 24, label: '24 Sectors', badge: '🛸 STANDARD (24)' },
    { id: 'large', name: 'Large', nodeCount: 34, label: '34 Sectors', badge: '🌌 LARGE (34)' },
    { id: 'epic', name: 'Epic', nodeCount: 42, label: '42 Sectors', badge: '🪐 EPIC (42)' },
    { id: 'colossal', name: 'Colossal', nodeCount: 54, label: '54 Sectors', badge: '☄️ COLOSSAL (54)' }
  ],

  // Map Layout Styles
  MAP_STYLES: [
    { id: 'constellation', name: 'Constellation', badge: '🌌 CONSTELLATION', desc: 'Balanced open galaxy with central Omega Nexus' },
    { id: 'twin_galaxies', name: 'Twin Galaxies', badge: '⚔️ TWIN GALAXIES', desc: 'Two rival clusters bridged by 3 central chokepoints' },
    { id: 'ring_belt', name: 'Orbital Ring', badge: '🪐 ORBITAL RING', desc: 'Fortified outer ring around a rich inner Vault' },
    { id: 'quadrants', name: 'Four Quadrants', badge: '💠 FOUR QUADRANTS', desc: 'Four distinct territories meeting at Crossroads' }
  ],

  NEUTRAL_COLOR: {
    id: 'neutral',
    name: 'Neutral Sector',
    hex: '#475569',
    glow: '#64748b',
    light: '#94a3b8'
  },

  // Upgrade Trees
  UPGRADES: {
    production: {
      id: 'production',
      name: 'Troop Production',
      icon: '⚡',
      desc: 'Generates troops faster across all controlled sectors',
      levels: [
        { level: 1, cost: 0, mult: 1.0, label: 'Standard (1.0x)' },
        { level: 2, cost: 80, mult: 1.35, label: 'Rapid Forge (+35%)' },
        { level: 3, cost: 220, mult: 1.80, label: 'Hyper Clock (+80%)' },
        { level: 4, cost: 450, mult: 2.35, label: 'Quantum Replicator (+135%)' },
        { level: 5, cost: 800, mult: 3.10, label: 'Singularity Core (+210%)' }
      ]
    },
    speed: {
      id: 'speed',
      name: 'March Velocity',
      icon: '🚀',
      desc: 'Increases troop travel speed across the battlefield',
      levels: [
        { level: 1, cost: 0, mult: 1.0, label: 'Standard (170 px/s)' },
        { level: 2, cost: 70, mult: 1.30, label: 'Ion Thrusters (220 px/s)' },
        { level: 3, cost: 190, mult: 1.65, label: 'Warp Drift (280 px/s)' },
        { level: 4, cost: 400, mult: 2.10, label: 'Slipstream (355 px/s)' }
      ]
    },
    fortify: {
      id: 'fortify',
      name: 'Fortification',
      icon: '🛡️',
      desc: 'Higher sector garrison caps & passive sector defense shields',
      levels: [
        { level: 1, cost: 0, cap: 65, defenseBonus: 0, label: 'Standard Cap (65)' },
        { level: 2, cost: 90, cap: 95, defenseBonus: 2, label: 'Reinforced Walls (95)' },
        { level: 3, cost: 240, cap: 135, defenseBonus: 5, label: 'Energy Shields (135)' },
        { level: 4, cost: 500, cap: 180, defenseBonus: 8, label: 'Titan Bastion (180)' }
      ]
    }
  },

  // Active Blitz Ability
  BLITZ_ABILITY: {
    cost: 150,
    duration: 6.0, // seconds
    cooldown: 25.0, // seconds
    productionMultiplier: 2.5,
    name: 'Tactical Overdrive',
    icon: '🔥',
    desc: 'Triples troop generation across your entire empire for 6 seconds!'
  },

  // Active Wall Fortify Ability (Drag and Droppable 30 HP Kinetic Barricade)
  WALL_ABILITY: {
    id: 'wall',
    name: 'Fortify Wall',
    icon: '🛡️',
    cost: 150,
    hp: 30,
    cooldown: 5.0, // 5.0s tactical construction cooldown prevents rapid mindless spam
    desc: 'Builds a 30 HP Kinetic Wall on an owned sector for 150⚡ with a 5s tactical cooldown.'
  },

  // Node Archetypes
  NODE_TYPES: {
    capital: {
      type: 'capital',
      name: 'Command Citadel',
      baseGarrison: 30,
      radius: 46,
      baseGenRate: 1.2, // troops/sec
      energyPerSec: 3.5,
      shape: 'octagon'
    },
    fortress: {
      type: 'fortress',
      name: 'Bastion Fortress',
      baseGarrison: 20,
      radius: 42,
      baseGenRate: 0.9,
      energyPerSec: 2.5,
      shape: 'hexagon'
    },
    nexus: {
      type: 'nexus',
      name: 'Crossroad Hub',
      baseGarrison: 15,
      radius: 38,
      baseGenRate: 0.8,
      energyPerSec: 2.0,
      shape: 'pentagon'
    },
    outpost: {
      type: 'outpost',
      name: 'Frontier Outpost',
      baseGarrison: 10,
      radius: 34,
      baseGenRate: 0.6,
      energyPerSec: 1.5,
      shape: 'circle'
    }
  },

  // Opening Match Citadel Protection
  STARTING_SHIELD_DURATION: 10.0,

  // Eliminated Player: Rogue Phantom & Orbital Saboteur Abilities
  PHANTOM_ABILITIES: {
    emp: {
      id: 'emp',
      name: 'EMP Lockdown',
      icon: '⚡',
      spiteCost: 40,
      duration: 6.5,
      cooldown: 3.5, // Significantly reduced from 12.0s
      desc: 'Hacks a sector: freezes troop replication & departures for 6.5s!'
    },
    rift: {
      id: 'rift',
      name: 'Quantum Vortex',
      icon: '🌀',
      spiteCost: 65,
      duration: 6.0,
      radius: 80,
      cooldown: 4.5, // Significantly reduced from 15.0s
      desc: 'Opens a gravitational rift that swallows marching troops into the void!'
    },
    shield: {
      id: 'shield',
      name: 'Force Field',
      icon: '🌐',
      spiteCost: 50,
      duration: 10.0,
      cooldown: 5.0, // Significantly reduced from 18.0s
      desc: 'Deploys an impenetrable 10-second force field on any sector, deflecting all incoming enemy attacks!'
    },
    orbital: {
      id: 'orbital',
      name: 'Kinetic Strike',
      icon: '🛰️',
      spiteCost: 110,
      cooldown: 7.0, // Significantly reduced from 22.0s
      damage: 999,
      damagePercent: 0.75,
      blastRadius: 130,
      desc: 'Calls down a devastating orbital laser dealing 75% damage to target sector (or destroying any active shield) and vaporizing troops!'
    },
    fireRain: {
      id: 'fireRain',
      name: 'Hellfire Barrage',
      icon: '🔥',
      requiredOrbitalCasts: 5,
      duration: 5.0,
      damagePerMissile: 6,
      wallDamagePerMissile: 8,
      missileRate: 15,
      blastRadius: 52,
      desc: 'Supercharged missile storm unlocked after 5 orbital strikes! Rain explosive fire for 5 seconds—any sector whose garrison hits zero turns completely neutral!'
    }
  },

  // AI Difficulty Profiles
  AI_DIFFICULTIES: {
    casual: {
      id: 'casual',
      name: 'Casual',
      badge: '🟢 CASUAL',
      desc: 'Relaxed, slower-paced bots that prioritize neutral expansion and rarely attack players.',
      thinkInterval: 2.6,
      botAttackCooldown: 4.5,
      attackThreshold: 16,
      minAdvantage: 8,
      attackFraction: 0.50,
      minRetainedGarrison: 10,
      humanGracePeriod: 15.0,
      humanAttackCooldown: 6.0,
      humanTargetDamping: 0.30,
      antiDogpile: true,
      protectStrugglingPlayer: true,
      botTroopSpeedMult: 0.85,
      botStreamRate: 10,
      botProductionMult: 0.80,
      coordinatedAssault: false,
      maxCoordinatedSectors: 1,
      maxProdUpgrade: 2,
      maxSpeedUpgrade: 2,
      maxFortifyUpgrade: 1,
      blitzAllowed: false,
      blitzMinEnergy: 999,
      reinforcementAllowed: false,
      phantomAllowed: true,
      phantomThinkInterval: 5.0,
      phantomCastCooldown: 7.5,
      phantomMinSpite: 60,
      phantomOrbitalAllowed: false,
      phantomTargetLeaderOnly: true
    },
    normal: {
      id: 'normal',
      alias: 'medium',
      name: 'Medium',
      badge: '🟡 MEDIUM',
      desc: 'Balanced tactical AI: only a little harder than casual, with fair pacing and anti-dogpiling.',
      thinkInterval: 1.5,
      botAttackCooldown: 2.5,
      attackThreshold: 12,
      minAdvantage: 3,
      attackFraction: 0.65,
      minRetainedGarrison: 6,
      humanGracePeriod: 6.0,
      humanAttackCooldown: 3.0,
      humanTargetDamping: 0.80,
      antiDogpile: true,
      protectStrugglingPlayer: false,
      botTroopSpeedMult: 1.0,
      botStreamRate: 14,
      botProductionMult: 1.0,
      coordinatedAssault: true,
      maxCoordinatedSectors: 2,
      maxProdUpgrade: 3,
      maxSpeedUpgrade: 3,
      maxFortifyUpgrade: 2,
      blitzAllowed: true,
      blitzMinEnergy: 200,
      reinforcementAllowed: true,
      phantomAllowed: true,
      phantomThinkInterval: 2.5,
      phantomCastCooldown: 4.5,
      phantomMinSpite: 45,
      phantomOrbitalAllowed: true,
      phantomTargetLeaderOnly: false
    },
    expert: {
      id: 'expert',
      alias: 'extreme',
      name: 'Extreme',
      badge: '🔴 EXTREME',
      desc: 'Hardest grandmaster AI: relentless, razor-fast reflex pincer strikes and full commitment.',
      thinkInterval: 0.35,
      botAttackCooldown: 0.6,
      attackThreshold: 6,
      minAdvantage: -2,
      attackFraction: 1.0,
      minRetainedGarrison: 0,
      humanGracePeriod: 2.0,
      humanAttackCooldown: 0,
      humanTargetDamping: 1.25,
      antiDogpile: false,
      protectStrugglingPlayer: false,
      botTroopSpeedMult: 1.15,
      botStreamRate: 18,
      botProductionMult: 1.25,
      coordinatedAssault: true,
      maxCoordinatedSectors: 3,
      maxProdUpgrade: 5,
      maxSpeedUpgrade: 4,
      maxFortifyUpgrade: 4,
      blitzAllowed: true,
      blitzMinEnergy: 140,
      reinforcementAllowed: true,
      phantomAllowed: true,
      phantomThinkInterval: 1.0,
      phantomCastCooldown: 2.2,
      phantomMinSpite: 40,
      phantomOrbitalAllowed: true,
      phantomTargetLeaderOnly: false
    }
  }
};

GEO_CONSTANTS.AI_DIFFICULTIES.medium = GEO_CONSTANTS.AI_DIFFICULTIES.normal;
GEO_CONSTANTS.AI_DIFFICULTIES.extreme = GEO_CONSTANTS.AI_DIFFICULTIES.expert;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = GEO_CONSTANTS;
} else if (typeof window !== 'undefined') {
  window.GEO_CONSTANTS = GEO_CONSTANTS;
}
