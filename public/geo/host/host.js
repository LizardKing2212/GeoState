// GeoState - Big Screen Host Engine
// 60fps Geometric Canvas Renderer + Particle Systems + Socket Client

(function() {
  const socket = io();
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // DOM Elements
  const hudRoomCode = document.getElementById('hud-room-code');
  const lobbyRoomCode = document.getElementById('lobby-room-code');
  const qrImg = document.getElementById('qr-img');
  const joinUrlText = document.getElementById('join-url-text');
  const playerCount = document.getElementById('player-count');
  const rosterList = document.getElementById('roster-list');
  const btnAddBot = document.getElementById('btn-add-bot');
  const btnStartGame = document.getElementById('btn-start-game');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnReturnLobby = document.getElementById('btn-return-lobby');
  const btnAudioToggle = document.getElementById('btn-audio-toggle');
  const btnHostFullscreen = document.getElementById('btn-host-fullscreen');
  const btnLobbyFullscreen = document.getElementById('btn-lobby-fullscreen');
  const btnCopyJoinUrl = document.getElementById('btn-copy-join-url');
  const btnCopyRoomCode = document.getElementById('btn-copy-room-code');
  const lobbyOverlay = document.getElementById('lobby-overlay');
  const victoryOverlay = document.getElementById('victory-overlay');
  const gameClock = document.getElementById('game-clock');
  const dominanceContainer = document.getElementById('dominance-container');
  const dominanceBar = document.getElementById('dominance-bar');
  const kothHud = document.getElementById('koth-hud');
  const kothHolderName = document.getElementById('koth-holder-name');
  const kothHolderPill = document.getElementById('koth-holder-pill');
  const kothScoresList = document.getElementById('koth-scores-list');
  const eventFeed = document.getElementById('event-feed');
  const factionsPanel = document.getElementById('factions-panel');
  const presetBtns = document.querySelectorAll('.preset-btn');
  const diffBtns = document.querySelectorAll('.diff-btn');
  const modeBtns = document.querySelectorAll('.mode-btn');

  // Game State
  let roomCode = null;
  let gameState = 'lobby';
  let currentGameMode = 'ffa';
  let snapshot = null;
  let lastServerTime = 0;
  let lastHillWarningPlayed = 0;
  let particles = [];
  let shockwaves = [];
  let scorchMarks = [];
  let floatingPopups = [];
  let corridorFlashes = [];
  const lastDeflectPopupByNode = new Map();
  let screenShake = 0;
  let screenFlash = 0;
  let screenFlashColor = '#ffffff';
  let rotationAngle = 0;

  // Background starfield / tactical stardust particles
  const starfield = [];
  for (let i = 0; i < 90; i++) {
    starfield.push({
      x: Math.random() * 2400,
      y: Math.random() * 1350,
      size: Math.random() * 2.2 + 0.8,
      speed: Math.random() * 12 + 6,
      baseAlpha: Math.random() * 0.45 + 0.15,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() > 0.7 ? '#00f0ff' : (Math.random() > 0.4 ? '#a855f7' : '#ffffff')
    });
  }

  // Virtual Canvas World coordinates
  const WORLD_W = 2400;
  const WORLD_H = 1350;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  // Resize canvas to fill window while maintaining 16:9 aspect ratio
  function resizeCanvas() {
    const winW = window.innerWidth;
    const winH = window.innerHeight;

    canvas.width = winW;
    canvas.height = winH;

    const scaleX = winW / WORLD_W;
    const scaleY = winH / WORLD_H;
    scale = Math.min(scaleX, scaleY);

    offsetX = (winW - WORLD_W * scale) / 2;
    offsetY = (winH - WORLD_H * scale) / 2;
  }

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Audio Toggle
  btnAudioToggle.addEventListener('click', () => {
    window.geoAudio.muted = !window.geoAudio.muted;
    btnAudioToggle.textContent = window.geoAudio.muted ? '🔇' : '🔊';
  });

  function toggleHostFullscreen() {
    const docEl = document.documentElement;
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (isFs) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document).catch(() => {});
    } else {
      const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
      if (req) req.call(docEl).catch(() => {});
    }
  }

  function updateHostFullscreenLabels() {
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (btnHostFullscreen) btnHostFullscreen.textContent = isFs ? '✕' : '⛶';
    if (btnLobbyFullscreen) btnLobbyFullscreen.textContent = isFs ? '✕ Exit Fullscreen' : '⛶ Fullscreen';
  }

  if (btnHostFullscreen) btnHostFullscreen.addEventListener('click', toggleHostFullscreen);
  if (btnLobbyFullscreen) btnLobbyFullscreen.addEventListener('click', toggleHostFullscreen);
  document.addEventListener('fullscreenchange', updateHostFullscreenLabels);
  document.addEventListener('webkitfullscreenchange', updateHostFullscreenLabels);

  let latestJoinUrl = '';
  if (btnCopyJoinUrl) {
    btnCopyJoinUrl.addEventListener('click', async () => {
      if (!latestJoinUrl) return;
      try {
        await navigator.clipboard.writeText(latestJoinUrl);
        btnCopyJoinUrl.textContent = '✓ Copied Invite Link!';
        setTimeout(() => { btnCopyJoinUrl.textContent = '📋 Copy Invite Link'; }, 2000);
      } catch {
        btnCopyJoinUrl.textContent = 'Copy from URL above';
        setTimeout(() => { btnCopyJoinUrl.textContent = '📋 Copy Invite Link'; }, 2000);
      }
    });
  }

  if (btnCopyRoomCode) {
    btnCopyRoomCode.addEventListener('click', async () => {
      if (!roomCode) return;
      try {
        await navigator.clipboard.writeText(roomCode);
        btnCopyRoomCode.textContent = '✓ Copied Code!';
        setTimeout(() => { btnCopyRoomCode.textContent = '📋 Copy Code'; }, 2000);
      } catch {
        btnCopyRoomCode.textContent = roomCode;
      }
    });
  }

  // Socket Connection Handlers
  socket.on('connect', () => {
    console.log('[Host] Connected to server, creating room...');
    socket.emit('geo:host:create_room');
  });

  socket.on('geo:host:room_created', (data) => {
    roomCode = data.roomCode;
    latestJoinUrl = data.joinUrl || '';
    hudRoomCode.textContent = roomCode;
    lobbyRoomCode.textContent = roomCode;
    qrImg.src = data.qrDataUrl;
    joinUrlText.textContent = data.joinUrl;

    if (data.initialSnapshot) {
      snapshot = data.initialSnapshot;
    }

    function matchDiff(btnDiff, targetDiff) {
      if (btnDiff === targetDiff) return true;
      if (btnDiff === 'normal' && (targetDiff === 'medium' || targetDiff === 'normal')) return true;
      if (btnDiff === 'expert' && (targetDiff === 'extreme' || targetDiff === 'expert')) return true;
      return false;
    }

    if (data.difficulty) {
      diffBtns.forEach(btn => {
        btn.classList.toggle('active', matchDiff(btn.dataset.diff, data.difficulty));
      });
    }
    if (data.mapPreset) {
      presetBtns.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.preset === data.mapPreset);
      });
    }
  });

  socket.on('geo:host:roster_update', ({ players, gameMode }) => {
    if (gameMode) {
      currentGameMode = gameMode;
      modeBtns.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === gameMode);
      });
    }
    updateRosterUI(players, currentGameMode);
  });

  socket.on('geo:host:game_mode_changed', ({ gameMode }) => {
    currentGameMode = gameMode;
    modeBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === gameMode);
    });
  });

  socket.on('geo:host:difficulty_changed', ({ difficulty }) => {
    diffBtns.forEach(btn => {
      const active = (btn.dataset.diff === difficulty) ||
        (btn.dataset.diff === 'normal' && (difficulty === 'medium' || difficulty === 'normal')) ||
        (btn.dataset.diff === 'expert' && (difficulty === 'extreme' || difficulty === 'expert'));
      btn.classList.toggle('active', active);
    });
  });

  socket.on('geo:host:preset_changed', ({ preset, snapshot: newSnapshot }) => {
    snapshot = newSnapshot;
    presetBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.preset === preset);
    });
  });

  function formatMapStyleBadge(styleId) {
    const mapStyles = window.GEO_CONSTANTS?.MAP_STYLES || [];
    const found = mapStyles.find(s => s.id === styleId);
    return found ? found.badge : '🌌 CONSTELLATION';
  }

  socket.on('geo:game:started', (data = {}) => {
    gameState = 'playing';
    lobbyOverlay.classList.remove('active');
    victoryOverlay.classList.remove('active');
    particles = [];
    shockwaves = [];
    floatingPopups = [];
    corridorFlashes = [];
    lastDeflectPopupByNode.clear();
    screenShake = 15;
    window.geoAudio.playLaunch();
    const rolledStyle = data?.mapStyle || snapshot?.mapStyle;
    if (rolledStyle) {
      addEventFeedItem(`🗺️ MAP LAYOUT: ${formatMapStyleBadge(rolledStyle)}`, '#a855f7');
    }
    addEventFeedItem('🌐 10s STARTING SHIELDS ACTIVE ON ALL CITADELS!', '#00f0ff');
  });

  socket.on('geo:host:lobby_reset', ({ snapshot: newSnapshot, players, gameMode, difficulty, mapPreset }) => {
    gameState = 'lobby';
    if (newSnapshot) snapshot = newSnapshot;
    victoryOverlay.classList.remove('active');
    lobbyOverlay.classList.add('active');
    particles = [];
    shockwaves = [];
    floatingPopups = [];
    corridorFlashes = [];
    lastDeflectPopupByNode.clear();
    screenShake = 0;
    if (gameClock) gameClock.textContent = '00:00';
    if (gameMode) {
      currentGameMode = gameMode;
      modeBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.mode === gameMode));
    }
    if (difficulty) {
      diffBtns.forEach(btn => {
        const active = (btn.dataset.diff === difficulty) ||
          (btn.dataset.diff === 'normal' && (difficulty === 'medium' || difficulty === 'normal')) ||
          (btn.dataset.diff === 'expert' && (difficulty === 'extreme' || difficulty === 'expert'));
        btn.classList.toggle('active', active);
      });
    }
    if (mapPreset) {
      presetBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.preset === mapPreset));
    }
    updateRosterUI(players || [], currentGameMode);
  });

  socket.on('geo:game:host_tick', (newSnapshot) => {
    snapshot = newSnapshot;
    gameState = snapshot.state;

    // Process server events (clashes, captures, upgrades)
    if (snapshot.events && snapshot.events.length > 0) {
      snapshot.events.forEach(ev => handleGameEvent(ev));
    }

    // Check Victory
    if (gameState === 'game_over' && snapshot.winner) {
      showVictoryUI(snapshot.winner);
    }
  });

  function spawnFloatingPopup(x, y, text, color = '#ffffff', size = 20) {
    if (floatingPopups.length >= 42) floatingPopups.shift();
    floatingPopups.push({
      x,
      y,
      text,
      color,
      size,
      vy: -52,
      life: 1.25,
      maxLife: 1.25
    });
  }

  function findLargestOwnedNode(factionId) {
    if (!snapshot || !snapshot.nodes || !factionId) return null;
    let best = null;
    for (const n of snapshot.nodes) {
      if (n.owner === factionId && (!best || n.garrison > best.garrison)) {
        best = n;
      }
    }
    return best;
  }

  function spawnAttackCorridorJuice(ev) {
    if (ev.sourceX === undefined || ev.targetX === undefined) return;
    if (corridorFlashes.length >= 36) corridorFlashes.shift();
    corridorFlashes.push({
      x1: ev.sourceX,
      y1: ev.sourceY,
      x2: ev.targetX,
      y2: ev.targetY,
      color: ev.color || '#00f0ff',
      life: 1.05,
      maxLife: 1.05
    });
    shockwaves.push({
      x: ev.sourceX,
      y: ev.sourceY,
      radius: 18,
      maxRadius: 64,
      color: ev.color || '#00f0ff',
      alpha: 0.65,
      life: 0.45
    });
  }

  // Event Handlers
  function handleGameEvent(ev) {
    if (ev.type === 'clash') {
      // 1-for-1 opposing troop cancellation clash!
      spawnClashParticles(ev.x, ev.y, ev.color1, ev.color2);
      window.geoAudio.playClash();
    } else if (ev.type === 'node_captured') {
      // Sector Conquest!
      spawnCaptureShockwave(ev.x, ev.y, ev.color);
      spawnFloatingPopup(ev.x, ev.y - 36, 'CAPTURED!', ev.color || '#00f0ff', 22);
      screenShake = Math.max(screenShake, 12);
      window.geoAudio.playCapture();
      addEventFeedItem(`${ev.nodeName} captured by new commander!`, ev.color);
    } else if (ev.type === 'attack_launched') {
      spawnAttackCorridorJuice(ev);
      window.geoAudio.playLaunch();
    } else if (ev.type === 'upgrade_unlocked') {
      window.geoAudio.playUpgrade();
      const anchor = findLargestOwnedNode(ev.factionId);
      if (anchor) {
        spawnFloatingPopup(anchor.x, anchor.y - 44, `⚡ ${ev.upgradeName.toUpperCase()} T${ev.level}`, ev.color || '#fbbf24', 19);
      }
      addEventFeedItem(`${ev.factionName} upgraded ${ev.upgradeName} (T${ev.level})!`, ev.color);
    } else if (ev.type === 'blitz_activated') {
      window.geoAudio.playBlitz();
      const anchor = findLargestOwnedNode(ev.factionId);
      if (anchor) {
        spawnFloatingPopup(anchor.x, anchor.y - 48, '🔥 3X OVERDRIVE!', '#ff2e63', 24);
      }
      addEventFeedItem(`🔥 ${ev.factionName} ACTIVATED OVERDRIVE!`, ev.color);
    } else if (ev.type === 'phantom_emp_cast') {
      window.geoAudio.playEmp();
      spawnFloatingPopup(ev.x, ev.y - 38, '⚡ EMP LOCK!', '#00f0ff', 21);
      screenShake = Math.max(screenShake, 10);
      addEventFeedItem(`⚡ ${ev.casterName} EMP LOCKED ${ev.nodeName}!`, ev.color);
    } else if (ev.type === 'phantom_rift_cast') {
      window.geoAudio.playVortex();
      addEventFeedItem(`🌀 ${ev.casterName} OPENED A QUANTUM VORTEX!`, ev.color);
    } else if (ev.type === 'vortex_swallowed') {
      window.geoAudio.playVortexSwallow();
      spawnClashParticles(ev.x, ev.y, ev.color || '#ffffff', '#a855f7');
    } else if (ev.type === 'orbital_targeted') {
      window.geoAudio.playOrbitalTarget();
      screenShake = Math.max(screenShake, 8);
      addEventFeedItem(`⚠️ ORBITAL LOCK: ${ev.casterName} TARGETS ${ev.nodeName || 'SECTOR'}!`, ev.color);
    } else if (ev.type === 'orbital_detonation') {
      window.geoAudio.playOrbitalBlast();
      screenShake = Math.max(screenShake, 34);
      spawnOrbitalDetonationVisual(ev.x, ev.y, ev.color, ev.blastRadius);
      if (ev.shieldAbsorbed && ev.nodeName) {
        spawnFloatingPopup(ev.x, ev.y - 42, '🛡️ SHIELD BROKEN!', '#00f0ff', 22);
        addEventFeedItem(`🛡️ FORCE FIELD ABSORBED ORBITAL LASER AT ${ev.nodeName.toUpperCase()}! (SHIELD BROKEN)`, '#00f0ff');
      } else if (ev.demolishedToNeutral && ev.nodeName) {
        spawnFloatingPopup(ev.x, ev.y - 42, '💥 WIPED OUT!', ev.color || '#ff2e63', 24);
        addEventFeedItem(`💥 ORBITAL LASER WIPED OUT ${ev.nodeName.toUpperCase()} TO NEUTRAL!`, ev.color);
      } else if (ev.nodeName) {
        spawnFloatingPopup(ev.x, ev.y - 42, `-${ev.damageDealt || 0} ORBITAL!`, ev.color || '#ff2e63', 23);
        addEventFeedItem(`💥 ORBITAL LASER DEALT 75% DAMAGE TO ${ev.nodeName.toUpperCase()} (-${ev.damageDealt} TROOPS)!`, ev.color);
      } else {
        addEventFeedItem(`💥 ORBITAL STRIKE OBLITERATED ${ev.nodeName || 'ZONE'}!`, ev.color);
      }
    } else if (ev.type === 'player_eliminated') {
      window.geoAudio.playEliminated();
      addEventFeedItem(`💀 ${ev.factionName} ELIMINATED → UNLOCKED ROGUE PHANTOM!`, ev.color);
    } else if (ev.type === 'wall_deployed') {
      window.geoAudio.playWallBuild();
      spawnCaptureShockwave(ev.x, ev.y, '#38bdf8');
      spawnFloatingPopup(ev.x, ev.y - 38, '🛡️ WALL +30', '#38bdf8', 20);
      addEventFeedItem(`🛡️ ${ev.casterName} BUILT 30 HP WALL ON ${ev.nodeName}!`, ev.color);
    } else if (ev.type === 'wall_hit') {
      window.geoAudio.playWallHit();
      spawnClashParticles(ev.x, ev.y, '#38bdf8', ev.color || '#ffffff');
    } else if (ev.type === 'wall_breached') {
      window.geoAudio.playWallBreach();
      screenShake = Math.max(screenShake, 18);
      spawnCaptureShockwave(ev.x, ev.y, '#ff2e63');
      spawnFloatingPopup(ev.x, ev.y - 34, '💥 BREACHED!', '#ff2e63', 22);
      addEventFeedItem(`💥 WALL BREACHED AT ${ev.nodeName}!`, '#ff2e63');
    } else if (ev.type === 'phantom_force_field_cast') {
      window.geoAudio.playShieldCast();
      screenShake = Math.max(screenShake, 12);
      spawnCaptureShockwave(ev.x, ev.y, '#00f0ff');
      spawnFloatingPopup(ev.x, ev.y - 38, '🌐 SHIELD 10s', '#00f0ff', 21);
      addEventFeedItem(`🌐 ${ev.casterName} DEPLOYED 10s FORCE FIELD ON ${ev.nodeName}!`, ev.color);
    } else if (ev.type === 'force_field_deflect') {
      window.geoAudio.playShieldDeflect();
      spawnClashParticles(ev.x, ev.y, '#00f0ff', ev.unitColor || '#ffffff');
      const nowMs = Date.now();
      const key = ev.nodeId || 'deflect';
      if (nowMs - (lastDeflectPopupByNode.get(key) || 0) > 550) {
        lastDeflectPopupByNode.set(key, nowMs);
        spawnFloatingPopup(ev.x, ev.y - 20, 'BLOCKED!', '#00f0ff', 17);
      }
    } else if (ev.type === 'hill_captured') {
      window.geoAudio.playHillCaptured();
      spawnFloatingPopup(1200, 620, '👑 CORE SEIZED!', ev.ownerColor?.hex || '#fbbf24', 24);
      screenShake = Math.max(screenShake, 16);
      addEventFeedItem(`👑 ${ev.ownerName.toUpperCase()} SEIZED THE QUANTUM CORE!`, ev.ownerColor?.hex || '#fbbf24');
    } else if (ev.type === 'hill_lost') {
      addEventFeedItem(`⚠️ THE QUANTUM CORE IS CONTESTED / UNCLAIMED!`, '#94a3b8');
    } else if (ev.type === 'fire_rain_start') {
      window.geoAudio.playFireRainStart();
      screenShake = Math.max(screenShake, 16);
      addEventFeedItem(`🔥 ${ev.casterName.toUpperCase()} UNLEASHED A HELLFIRE MISSILE BARRAGE!`, '#ff5722');
    } else if (ev.type === 'fire_missile_detonation') {
      window.geoAudio.playFireMissileHit();
      spawnMissileDetonationVisual(ev.x, ev.y, '#ff5722');
      screenShake = Math.max(screenShake, 3.5);
    } else if (ev.type === 'node_neutralized') {
      window.geoAudio.playCapture();
      spawnCaptureShockwave(ev.x, ev.y, '#94a3b8');
      spawnMissileDetonationVisual(ev.x, ev.y, '#ff5722');
      spawnFloatingPopup(ev.x, ev.y - 38, '🔥 NEUTRALIZED!', '#ff5722', 22);
      screenShake = Math.max(screenShake, 14);
      addEventFeedItem(`🔥 ${ev.nodeName.toUpperCase()} WIPED TO ZERO → TURNED NEUTRAL!`, '#ff5722');
    } else if (ev.type === 'fire_rain_end') {
      addEventFeedItem(`☄️ ${ev.casterName.toUpperCase()}'S HELLFIRE BARRAGE SUBSIDED`, '#ff9800');
    }
  }

  function addEventFeedItem(text, colorHex) {
    const item = document.createElement('div');
    item.className = 'feed-item';
    item.style.borderLeftColor = colorHex;
    item.textContent = text;
    eventFeed.appendChild(item);

    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transform = 'translateY(-10px)';
      item.style.transition = 'all 0.4s';
      setTimeout(() => item.remove(), 400);
    }, 4500);
  }

  // Roster UI
  function updateRosterUI(players, mode = currentGameMode) {
    playerCount.textContent = players.length;
    rosterList.innerHTML = '';

    players.forEach(p => {
      const item = document.createElement('div');
      item.className = 'roster-item';

      let teamBadgeHtml = '';
      if (mode === 'teams') {
        const teamClass = (p.team === 'team_red' || p.team === 'team_omega') ? 'team_red' : 'team_blue';
        const teamObj = window.GEO_CONSTANTS?.TEAMS?.find(t => t.id === teamClass);
        const teamLabel = teamObj ? teamObj.badge : ((teamClass === 'team_red') ? '🔴 RED' : '🔷 BLUE');
        teamBadgeHtml = `<button class="team-badge-btn ${teamClass}" data-player-id="${p.id}" title="Click to switch team">${teamLabel}</button>`;
      }

      item.innerHTML = `
        <div class="roster-item-info">
          <div class="roster-item-color" style="background: ${p.color.hex}; box-shadow: 0 0 8px ${p.color.glow};"></div>
          <span class="roster-item-name">${p.name}</span>
          ${teamBadgeHtml}
          ${p.isAI ? '<span class="roster-item-tag">AI BOT</span>' : '<span class="roster-item-tag">PHONE</span>'}
        </div>
        ${p.isAI ? `<button class="btn-remove-bot" data-bot-id="${p.id}" title="Remove Bot">✕</button>` : ''}
      `;
      rosterList.appendChild(item);
    });

    // Team switch click handlers (cycles through available teams: Blue vs Red)
    rosterList.querySelectorAll('.team-badge-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const playerId = e.target.dataset.playerId;
        const currentTarget = players.find(p => p.id === playerId);
        const teams = window.GEO_CONSTANTS?.TEAMS || [
          { id: 'team_blue' }, { id: 'team_red' }
        ];
        const curIdx = Math.max(0, teams.findIndex(t => t.id === currentTarget?.team));
        const nextTeam = teams[(curIdx + 1) % teams.length].id;
        socket.emit('geo:host:set_player_team', { playerId, team: nextTeam });
      });
    });

    // Remove bot handlers
    rosterList.querySelectorAll('.btn-remove-bot').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const botId = e.target.dataset.botId;
        socket.emit('geo:host:remove_bot', { botId });
      });
    });
  }

  // Game Mode Picker
  modeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const gameMode = btn.dataset.mode;
      socket.emit('geo:host:set_game_mode', { gameMode });
    });
  });

  // Map Presets
  presetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.preset;
      socket.emit('geo:host:set_preset', { preset });
    });
  });

  // AI Difficulty
  diffBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const difficulty = btn.dataset.diff;
      socket.emit('geo:host:set_difficulty', { difficulty });
    });
  });

  // Buttons
  btnAddBot.addEventListener('click', () => {
    socket.emit('geo:host:add_bot');
  });

  btnStartGame.addEventListener('click', () => {
    socket.emit('geo:host:start_game');
  });

  btnPlayAgain.addEventListener('click', () => {
    socket.emit('geo:host:restart_game');
  });

  if (btnReturnLobby) {
    btnReturnLobby.addEventListener('click', () => {
      socket.emit('geo:host:return_to_lobby');
    });
  }

  // Keyboard shortcut: Space to start / rematch, L to return to lobby
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      if (gameState === 'lobby') {
        socket.emit('geo:host:start_game');
      } else if (gameState === 'game_over') {
        socket.emit('geo:host:restart_game');
      }
    } else if (e.code === 'KeyL' && gameState === 'game_over') {
      socket.emit('geo:host:return_to_lobby');
    }
  });

  // Victory UI
  function showVictoryUI(winner) {
    victoryOverlay.classList.add('active');
    const isHillWin = winner.reason === 'hill_supremacy';
    if (winner.isTeam) {
      document.getElementById('victory-title').textContent = isHillWin ? '👑 ALLIED HILL SUPREMACY' : 'ALLIED DOMINATION ACHIEVED';
      const memberNames = winner.members ? winner.members.map(m => m.name).join(' & ') : '';
      document.getElementById('winner-name').textContent = winner.name.toUpperCase();
      document.getElementById('victory-desc').textContent = isHillWin
        ? `Allied victory by ${memberNames}! The alliance held The Quantum Core to 100 points!`
        : `Allied victory by ${memberNames}! The constellation has been united.`;
    } else {
      document.getElementById('victory-title').textContent = isHillWin ? '👑 KING OF THE HILL SUPREMACY' : 'DOMINATION ACHIEVED';
      document.getElementById('winner-name').textContent = winner.name.toUpperCase();
      document.getElementById('victory-desc').textContent = isHillWin
        ? 'Held The Quantum Core to 100 points to claim total galactic supremacy!'
        : 'Has united the entire geometric constellation under one banner.';
    }
    document.getElementById('winner-name').style.color = winner.color.hex;
    document.getElementById('winner-name').style.textShadow = `0 0 30px ${winner.color.glow}`;

    document.getElementById('v-stat-sectors').textContent = winner.stats.territoriesCaptured;
    document.getElementById('v-stat-troops').textContent = winner.stats.troopsSpawned;
    document.getElementById('v-stat-clashes').textContent = winner.stats.troopsClashed;

    const mins = Math.floor(winner.gameTime / 60);
    const secs = winner.gameTime % 60;
    document.getElementById('v-stat-time').textContent = `${mins}m ${secs < 10 ? '0' + secs : secs}s`;

    window.geoAudio.playVictory();
  }

  // ===================================================
  // PARTICLE & SHOCKWAVE SYSTEM
  // ===================================================
  function spawnClashParticles(x, y, color1, color2) {
    // 1-for-1 cancellation spark bursts with high-velocity shrapnel
    for (let i = 0; i < 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 240;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * 5 + 3,
        color: Math.random() > 0.4 ? (Math.random() > 0.5 ? color1 : color2) : '#ffffff',
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        shape: Math.random() > 0.3 ? 'diamond' : 'square'
      });
    }

    // Mini flash shockwave ring
    shockwaves.push({
      x,
      y,
      radius: 4,
      maxRadius: 44,
      color: '#ffffff',
      alpha: 1.0,
      life: 0.3
    });
  }

  function spawnCaptureShockwave(x, y, color) {
    // Primary expanding shockwave ring
    shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: 180,
      color: color,
      alpha: 1.0,
      life: 0.85
    });

    // Secondary inner white-hot flash ring
    shockwaves.push({
      x,
      y,
      radius: 6,
      maxRadius: 110,
      color: '#ffffff',
      alpha: 1.0,
      life: 0.45
    });

    for (let i = 0; i < 30; i++) {
      const angle = (i / 30) * Math.PI * 2;
      const speed = 110 + Math.random() * 140;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * 4 + 3.5,
        color: Math.random() > 0.3 ? color : '#ffffff',
        life: 0.75,
        maxLife: 0.75,
        shape: 'diamond'
      });
    }
  }

  // ===================================================
  // 60FPS CANVAS RENDERING LOOP
  // ===================================================
  let lastFrameTime = performance.now();

  function renderLoop(now) {
    const dt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    rotationAngle += dt * 0.8;

    // Screen Shake decay
    if (screenShake > 0) {
      screenShake -= dt * 25;
      if (screenShake < 0) screenShake = 0;
    }

    // Screen Flash decay
    if (screenFlash > 0) {
      screenFlash -= dt * 3.5;
      if (screenFlash < 0) screenFlash = 0;
    }

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Apply Screen Shake
    if (screenShake > 0) {
      const shakeX = (Math.random() - 0.5) * screenShake;
      const shakeY = (Math.random() - 0.5) * screenShake;
      ctx.translate(shakeX, shakeY);
    }

    // Center and scale virtual 2400x1350 world
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 1. Draw Geometric Tech Grid & Cosmic Starfield
    drawGeometricGrid(dt);

    // 1B. Draw Lingering Ground Scorch Marks
    drawScorchMarks(dt);

    if (snapshot) {
      // Dead-reckoning advance between 30Hz server ticks
      if (snapshot.units && dt > 0 && dt < 0.1) {
        snapshot.units.forEach(u => {
          if (u.vx !== undefined && u.vy !== undefined) {
            u.x += u.vx * dt;
            u.y += u.vy * dt;
          }
        });
      }

      // 2. Draw Colored Territory Regions (State.io country cells with radial glows)
      drawTerritoryRegions(snapshot.nodes);

      // 2B. Draw Sector Area Walls (High-voltage kinetic barrier mesh)
      drawSectorWalls(snapshot.nodes);

      // 3. Draw Vector Connections / Corridors with Traveling Data Pulses
      drawConnections(snapshot.connections);
      drawCorridorFlashes(dt);

      // 4. Draw Traveling Troop Streams (Photon interceptors with engine exhaust)
      drawTroops(snapshot.units);

      // 5. Draw Land Points (Sectors/Citadels with dual counter-rotating reticles)
      drawNodes(snapshot.nodes);

      // 6. Draw Phantom Hazards (Vortices, EMP Lockdowns, Orbital Strikes, Force Fields)
      drawQuantumVortices(snapshot.vortices);
      drawEmpLockdowns(snapshot.empEffects);
      drawOrbitalStrikes(snapshot.orbitalStrikes);
      drawForceFields(snapshot.forceFields);
      drawFireMissiles(snapshot.fireMissiles);

      // 7. Draw Live Mobile Aiming Reticles & Bluffing Lasers
      drawActiveAims(snapshot.activeAims);

      // 8. Update Dominance Bar & Clock & Factions HUD
      updateHudElements();
    }

    // 9. Draw Shockwaves, Particles & Floating Combat Popups
    drawShockwaves(dt);
    drawParticles(dt);
    drawFloatingPopups(dt);

    // 10. Blinding Impact Flash
    if (screenFlash > 0) {
      ctx.save();
      ctx.fillStyle = screenFlashColor;
      ctx.globalAlpha = Math.min(0.45, screenFlash * 0.45);
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }

    ctx.restore();

    requestAnimationFrame(renderLoop);
  }

  // Draw Lingering Ground Scorch Marks from Orbital Strikes & Detonations
  function drawScorchMarks(dt) {
    if (scorchMarks.length === 0) return;
    for (let i = scorchMarks.length - 1; i >= 0; i--) {
      const sm = scorchMarks[i];
      sm.life -= dt;
      if (sm.life <= 0) {
        scorchMarks.splice(i, 1);
        continue;
      }
      const alpha = sm.life / sm.maxLife;
      ctx.save();
      ctx.translate(sm.x, sm.y);

      // Outer charred crater ring
      ctx.fillStyle = `rgba(8, 12, 22, ${alpha * 0.72})`;
      ctx.beginPath();
      ctx.arc(0, 0, sm.radius, 0, Math.PI * 2);
      ctx.fill();

      // Inner glowing molten heat
      const glowGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, sm.radius * 0.85);
      glowGrad.addColorStop(0, hexToRgba(sm.color || '#ff2e63', alpha * 0.55));
      glowGrad.addColorStop(0.5, hexToRgba(sm.color || '#ff2e63', alpha * 0.22));
      glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(0, 0, sm.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  // Draw background geometric grid with drifting stardust and scanning radar sweep
  function drawGeometricGrid(dt) {
    // 1. Drifting deep space stardust particles
    ctx.save();
    for (let i = 0; i < starfield.length; i++) {
      const s = starfield[i];
      s.x += s.speed * (dt || 0.016);
      if (s.x > WORLD_W) s.x = 0;
      const alpha = Math.max(0.08, s.baseAlpha + Math.sin(rotationAngle * 2 + s.phase) * 0.2);
      ctx.fillStyle = s.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Tactical grid lines
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.04)';
    ctx.lineWidth = 1;

    const gridSize = 120;
    for (let x = 0; x <= WORLD_W; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_H);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD_H; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
      ctx.stroke();
    }

    // 3. Coordinate crosshair intersection marks
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.20)';
    ctx.lineWidth = 1;
    for (let x = gridSize; x < WORLD_W; x += gridSize * 2) {
      for (let y = gridSize; y < WORLD_H; y += gridSize * 2) {
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x, y + 6);
        ctx.stroke();
      }
    }
  }

  // Helper: Hex color to RGBA string
  function hexToRgba(hex, alpha) {
    if (!hex) return `rgba(100, 116, 139, ${alpha})`;
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const r = parseInt(c.substring(0, 2), 16) || 0;
    const g = parseInt(c.substring(2, 4), 16) || 0;
    const b = parseInt(c.substring(4, 6), 16) || 0;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Draw Colored Territory Regions (State.io Voronoi country cells with energetic radial glow)
  function drawTerritoryRegions(nodes) {
    if (!nodes) return;

    nodes.forEach(node => {
      const poly = node.polygon;
      if (!poly || poly.length < 3) return;

      const isNeutral = !node.owner;
      const colorHex = node.color ? node.color.hex : '#64748b';
      const glowHex = node.color ? node.color.glow : '#94a3b8';

      // Check if owner is in Blitz Overdrive
      let isBlitzActive = false;
      if (snapshot && snapshot.players && node.owner) {
        const p = snapshot.players.find(pl => pl.id === node.owner);
        if (p && p.blitzActive) isBlitzActive = true;
      }

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) {
        ctx.lineTo(poly[i][0], poly[i][1]);
      }
      ctx.closePath();

      // Territory Fill: Radial gradient radiating from citadel center
      if (isNeutral) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.fill();
      } else {
        const radGrad = ctx.createRadialGradient(node.x, node.y, node.radius * 0.4, node.x, node.y, 420);
        if (isBlitzActive) {
          const pulse = 0.36 + Math.sin(rotationAngle * 8) * 0.12;
          radGrad.addColorStop(0, hexToRgba('#ff2e63', pulse + 0.15));
          radGrad.addColorStop(0.5, hexToRgba(colorHex, pulse));
          radGrad.addColorStop(1, hexToRgba(colorHex, 0.08));
        } else {
          radGrad.addColorStop(0, hexToRgba(colorHex, 0.35));
          radGrad.addColorStop(0.55, hexToRgba(colorHex, 0.18));
          radGrad.addColorStop(1, hexToRgba(colorHex, 0.06));
        }
        ctx.fillStyle = radGrad;
        ctx.fill();
      }

      // Territory Border: High-contrast neon glow + animated boundary pulse
      if (isNeutral) {
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        const isTeamMode = Boolean(snapshot && snapshot.gameMode === 'teams');
        const teamId = node.ownerTeam || (node.owner && snapshot.players ? snapshot.players.find(p => p.id === node.owner)?.team : null);
        const isRedTeam = teamId === 'team_red' || teamId === 'team_omega';
        const isBlueTeam = teamId === 'team_blue' || teamId === 'team_alpha';
        const teamHex = isRedTeam ? '#ff1744' : (isBlueTeam ? '#2979ff' : null);
        const teamGlow = isRedTeam ? '#ff5252' : (isBlueTeam ? '#5393ff' : null);
        const borderHex = (isTeamMode && teamHex) ? teamHex : colorHex;
        const borderGlow = (isTeamMode && teamGlow) ? teamGlow : glowHex;

        // Base outer glow line
        ctx.strokeStyle = hexToRgba(borderHex, 0.95);
        ctx.lineWidth = 3.8;
        ctx.shadowColor = borderGlow;
        ctx.shadowBlur = isBlitzActive ? 26 : 16;
        ctx.stroke();

        // Energetic dash shimmer along territory border
        ctx.strokeStyle = isBlitzActive ? '#ff2e63' : (isTeamMode && teamHex ? hexToRgba(teamHex, 0.8) : 'rgba(255, 255, 255, 0.45)');
        ctx.lineWidth = 2;
        ctx.shadowBlur = 0;
        ctx.setLineDash([14, 12]);
        ctx.lineDashOffset = -rotationAngle * 22;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    });
  }

  // Draw Sector Area Walls (High-voltage kinetic barrier mesh surrounding sectors)
  function drawSectorWalls(nodes) {
    if (!nodes) return;

    nodes.forEach(node => {
      if (!node.walls || node.walls.length === 0) return;

      node.walls.forEach(w => {
        const midX = (w.x1 + w.x2) / 2;
        const midY = (w.y1 + w.y2) / 2;

        if (w.hp > 0) {
          ctx.save();
          const hpRatio = w.hp / (w.maxHp || 30);
          let wallColor = '#00f0ff';
          let glowColor = '#38bdf8';
          if (hpRatio <= 0.3) { wallColor = '#ff2e63'; glowColor = '#ef4444'; }
          else if (hpRatio <= 0.6) { wallColor = '#fbbf24'; glowColor = '#f59e0b'; }

          // 1. Soft glowing outer shield field
          ctx.strokeStyle = hexToRgba(wallColor, 0.28);
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();

          // 2. High-energy animated kinetic laser beam
          ctx.strokeStyle = wallColor;
          ctx.lineWidth = 4.5;
          ctx.shadowColor = glowColor;
          ctx.shadowBlur = 16;
          ctx.setLineDash([16, 10]);
          ctx.lineDashOffset = -rotationAngle * 25;

          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();

          // 3. White hot core thread
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.shadowBlur = 4;
          ctx.stroke();
          ctx.setLineDash([]);

          // 4. Boundary Emitter Pylons at ends
          ctx.fillStyle = wallColor;
          ctx.shadowColor = glowColor;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(w.x1, w.y1, 4.5, 0, Math.PI * 2);
          ctx.arc(w.x2, w.y2, 4.5, 0, Math.PI * 2);
          ctx.fill();

          // 5. Line HP Badge
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
          ctx.strokeStyle = wallColor;
          ctx.lineWidth = 1.8;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(midX, midY, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = '900 11px Orbitron, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowBlur = 0;
          ctx.fillText(w.hp, midX, midY + 1);

          ctx.restore();
        } else {
          // Breached / Fallen wall line
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 46, 99, 0.45)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([8, 10]);
          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#ff2e63';
          ctx.font = '900 11px Orbitron, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('⚠️ BREACH', midX, midY);
          ctx.restore();
        }
      });
    });
  }

  // Draw vector corridor connections with traveling photon data pulses
  function drawConnections(connections) {
    if (!connections) return;

    connections.forEach(c => {
      // Base corridor energy line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(c.fromX, c.fromY);
      ctx.lineTo(c.toX, c.toY);
      ctx.stroke();

      // Traveling photon energy pulses (2 pulses along the corridor)
      const dx = c.toX - c.fromX;
      const dy = c.toY - c.fromY;
      const dist = c.distance || Math.hypot(dx, dy);
      if (dist > 0) {
        for (let p = 0; p < 2; p++) {
          const offset = (rotationAngle * 140 + p * (dist / 2)) % dist;
          const t = offset / dist;
          const px = c.fromX + dx * t;
          const py = c.fromY + dy * t;

          // Pulse tail
          const tailLen = 16;
          const tailX = px - (dx / dist) * tailLen;
          const tailY = py - (dy / dist) * tailLen;
          const pulseGrad = ctx.createLinearGradient(tailX, tailY, px, py);
          pulseGrad.addColorStop(0, 'rgba(0, 240, 255, 0)');
          pulseGrad.addColorStop(1, 'rgba(0, 240, 255, 0.45)');
          ctx.strokeStyle = pulseGrad;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(px, py);
          ctx.stroke();

          // Pulse spark head
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
  }

  // Draw active troop-dispatch corridor bursts & directional energy sparks
  function drawCorridorFlashes(dt) {
    if (corridorFlashes.length === 0) return;
    ctx.save();
    for (let i = corridorFlashes.length - 1; i >= 0; i--) {
      const cf = corridorFlashes[i];
      cf.life -= dt;
      if (cf.life <= 0) {
        corridorFlashes.splice(i, 1);
        continue;
      }
      const progress = 1 - cf.life / cf.maxLife;
      const alpha = (cf.life / cf.maxLife) * 0.65;
      ctx.strokeStyle = hexToRgba(cf.color, alpha);
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 12]);
      ctx.lineDashOffset = -progress * 140;
      ctx.beginPath();
      ctx.moveTo(cf.x1, cf.y1);
      ctx.lineTo(cf.x2, cf.y2);
      ctx.stroke();

      const px = cf.x1 + (cf.x2 - cf.x1) * progress;
      const py = cf.y1 + (cf.y2 - cf.y1) * progress;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Draw Land Points / Citadels (Dual counter-rotating reticles & pulsing beacon cores)
  function drawNodes(nodes) {
    if (!nodes) return;

    nodes.forEach(node => {
      const colorHex = node.color ? node.color.hex : '#64748b';
      const glowHex = node.color ? node.color.glow : '#94a3b8';
      const isNeutral = !node.owner;

      // Check if owner is in Blitz Overdrive
      let isBlitzActive = false;
      if (snapshot && snapshot.players && node.owner) {
        const p = snapshot.players.find(pl => pl.id === node.owner);
        if (p && p.blitzActive) isBlitzActive = true;
      }

      ctx.save();
      ctx.translate(node.x, node.y);

      const isTeamMode = Boolean(snapshot && snapshot.gameMode === 'teams');
      const teamId = node.ownerTeam || (node.owner && snapshot.players ? snapshot.players.find(p => p.id === node.owner)?.team : null);
      const isRedTeam = teamId === 'team_red' || teamId === 'team_omega';
      const isBlueTeam = teamId === 'team_blue' || teamId === 'team_alpha';
      const teamHex = isRedTeam ? '#ff1744' : (isBlueTeam ? '#2979ff' : null);
      const teamGlow = isRedTeam ? '#ff5252' : (isBlueTeam ? '#5393ff' : null);
      const outlineHex = (!isNeutral && isTeamMode && teamHex) ? teamHex : colorHex;
      const outlineGlow = (!isNeutral && isTeamMode && teamGlow) ? teamGlow : glowHex;

      // 1. Expanding Heartbeat Beacon Pulse (subtle expanding energy ripple)
      if (!isNeutral) {
        const pulseR = (rotationAngle * 35) % (node.radius * 1.6);
        const pulseAlpha = Math.max(0, 1.0 - (pulseR / (node.radius * 1.6))) * 0.35;
        ctx.strokeStyle = hexToRgba(colorHex, pulseAlpha);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, node.radius + pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 2. Dual Counter-Rotating Tactical Reticles
      // Outer Clockwise Reticle Ring with bracket notches
      ctx.save();
      ctx.rotate(rotationAngle * (isNeutral ? 0.35 : 0.85));
      ctx.strokeStyle = isBlitzActive ? '#ff2e63' : hexToRgba(outlineHex, 0.85);
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, node.radius + 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Inner Counter-Clockwise Reticle Ticks
      ctx.save();
      ctx.rotate(-rotationAngle * (isNeutral ? 0.45 : 1.1));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 18]);
      ctx.beginPath();
      ctx.arc(0, 0, node.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // King of the Hill Celestial Golden Halo & Concentric Rune Rings (KOTH mode only)
      if (node.isHill && snapshot && snapshot.gameMode === 'koth') {
        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3.2;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 24;
        ctx.setLineDash([10, 14]);
        ctx.lineDashOffset = rotationAngle * 35;
        ctx.beginPath();
        ctx.arc(0, 0, node.radius + 24, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 10]);
        ctx.lineDashOffset = -rotationAngle * 25;
        ctx.beginPath();
        ctx.arc(0, 0, node.radius + 32, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Base Geometric Citadel Polygon
      drawPolygon(node.shape || 'circle', node.radius);
      ctx.fillStyle = isNeutral ? 'rgba(30, 41, 59, 0.94)' : 'rgba(11, 17, 30, 0.96)';
      ctx.fill();

      // 4. Border with Intense Neon Faction Glow (or Team Blue/Red outline in team battle)
      ctx.strokeStyle = isBlitzActive ? '#ff2e63' : outlineHex;
      ctx.lineWidth = 4.2;
      ctx.shadowColor = isBlitzActive ? '#ff2e63' : outlineGlow;
      ctx.shadowBlur = isNeutral ? 8 : (isBlitzActive ? 28 : 20);
      ctx.stroke();
      ctx.shadowBlur = 0; // reset

      // 5. Inner Core Plate / Tech Ring (enhanced visually by Spawn Rate Tier 2-5)
      const ownerPlayer = (!isNeutral && snapshot?.players)
        ? snapshot.players.find(pl => pl.id === node.owner)
        : null;
      const prodLevel = node.prodLevel || (ownerPlayer?.upgrades?.production) || 1;

      ctx.strokeStyle = hexToRgba(colorHex, prodLevel >= 3 ? 0.6 : 0.35);
      ctx.lineWidth = prodLevel >= 3 ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, node.radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      if (!isNeutral && prodLevel >= 2) {
        ctx.save();
        ctx.strokeStyle = hexToRgba(outlineHex, 0.75);
        ctx.lineWidth = prodLevel >= 4 ? 3 : 2;
        ctx.setLineDash(prodLevel >= 4 ? [14, 8] : [10, 12]);
        ctx.lineDashOffset = -rotationAngle * (16 + prodLevel * 6);
        ctx.beginPath();
        ctx.arc(0, 0, node.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const pipCount = Math.min(4, prodLevel - 1);
        const pipRadius = node.radius + 13;
        for (let t = 0; t < pipCount; t++) {
          const ang = -Math.PI / 2 + (t - (pipCount - 1) / 2) * 0.28;
          const px = Math.cos(ang) * pipRadius;
          const py = Math.sin(ang) * pipRadius;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = prodLevel >= 5 ? '#ffffff' : outlineHex;
          ctx.shadowColor = outlineGlow;
          ctx.shadowBlur = 8;
          ctx.fillRect(-3.5, -3.5, 7, 7);
          ctx.restore();
        }
      }

      // Overdrive Flame Corona
      if (isBlitzActive) {
        ctx.save();
        ctx.strokeStyle = '#ff2e63';
        ctx.lineWidth = 2.5;
        ctx.shadowColor = '#ff2e63';
        ctx.shadowBlur = 20;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -rotationAngle * 30;
        ctx.beginPath();
        ctx.arc(0, 0, node.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 6. Center Garrison Number Display
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${node.radius > 40 ? '24px' : '20px'} Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 6;
      ctx.fillText(node.garrison, 0, 0);

      // 7. Kinetic Barricade Wall Ring
      if (node.wallHp && node.wallHp > 0) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4.5;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 16;
        ctx.setLineDash([14, 8]);
        ctx.lineDashOffset = -rotationAngle * 25;
        ctx.beginPath();
        ctx.arc(0, 0, node.radius + 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.font = '900 12px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowBlur = 0;
        ctx.fillText(`🛡️ ${node.wallHp} HP`, 0, -node.radius - 18);
        ctx.restore();
      }

      // 7B. King of the Hill Floating Crown Icon (KOTH mode only)
      if (node.isHill && snapshot && snapshot.gameMode === 'koth') {
        ctx.save();
        const crownY = -node.radius - (node.wallHp > 0 ? 38 : 22);
        ctx.font = '900 20px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 14;
        ctx.fillText('👑', 0, crownY);
        ctx.restore();
      }

      // 8. Sector Name Label with sleek HUD badge
      ctx.shadowBlur = 0;
      const labelText = node.name.toUpperCase();
      ctx.font = '700 12px Rajdhani, sans-serif';
      const nameW = ctx.measureText(labelText).width;
      const labelY = node.radius + 24;

      ctx.fillStyle = 'rgba(6, 10, 18, 0.85)';
      ctx.strokeStyle = isNeutral ? 'rgba(71, 85, 105, 0.4)' : hexToRgba(colorHex, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-nameW / 2 - 8, labelY - 11, nameW + 16, 20, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isNeutral ? '#94a3b8' : '#f1f5f9';
      ctx.fillText(labelText, 0, labelY + 3);

      ctx.restore();
    });
  }

  // Helper: Draw geometric polygon shapes
  function drawPolygon(shape, radius) {
    ctx.beginPath();
    let sides = 6;
    if (shape === 'octagon') sides = 8;
    if (shape === 'hexagon') sides = 6;
    if (shape === 'pentagon') sides = 5;
    if (shape === 'circle') {
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      return;
    }

    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // Draw Traveling Troops (Photon Interceptors with Engine Exhaust Wake)
  function drawTroops(units) {
    if (!units) return;

    units.forEach(u => {
      ctx.save();
      ctx.translate(u.x, u.y);

      // Rotate towards direction of travel
      const angle = Math.atan2(u.vy, u.vx);
      ctx.rotate(angle);

      // 1. Engine Exhaust Wake / Comet Trail extending behind unit
      const trailGrad = ctx.createLinearGradient(-18, 0, 0, 0);
      trailGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      trailGrad.addColorStop(0.5, hexToRgba(u.color, 0.25));
      trailGrad.addColorStop(1, hexToRgba(u.color, 0.8));

      ctx.fillStyle = trailGrad;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.fill();

      // 2. Sleek Interceptor Arrow Hull
      ctx.fillStyle = u.color;
      ctx.shadowColor = u.color;
      ctx.shadowBlur = 12;

      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();

      // 3. White-Hot Engine Core Spark
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    });
  }

  // Draw Quantum Vortices (Swirling Gravitational Black Holes with Accretion Spiral Arms)
  function drawQuantumVortices(vortices) {
    if (!vortices || vortices.length === 0) return;

    vortices.forEach(v => {
      ctx.save();
      ctx.translate(v.x, v.y);
      const vColor = v.color || '#a855f7';

      // 1. Rotating Accretion Spiral Arms (3 inward-spiraling plasma arms)
      ctx.save();
      ctx.rotate(-rotationAngle * 2.4);
      for (let arm = 0; arm < 3; arm++) {
        const armAngle = (arm * Math.PI * 2) / 3;
        ctx.save();
        ctx.rotate(armAngle);
        ctx.strokeStyle = vColor;
        ctx.lineWidth = 3;
        ctx.shadowColor = vColor;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        for (let r = 8; r <= v.radius; r += 5) {
          const theta = (r / v.radius) * Math.PI * 1.5;
          const ax = Math.cos(theta) * r;
          const ay = Math.sin(theta) * r;
          if (r === 8) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 2. Outer Accretion Boundary Ring
      ctx.save();
      ctx.rotate(rotationAngle * 1.5);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 10]);
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(0, 0, v.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 3. Inner Event Horizon (Pure Black Void)
      ctx.fillStyle = '#030206';
      ctx.beginPath();
      ctx.arc(0, 0, v.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();

      // 4. Core Singularity Spark (Pulsing high-density spark)
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, 4 + Math.sin(rotationAngle * 7) * 2, 0, Math.PI * 2);
      ctx.fill();

      // 5. HUD Readout Tag
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#c084fc';
      ctx.font = '700 12px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('QUANTUM VORTEX', 0, v.radius + 18);

      ctx.restore();
    });
  }

  // Draw EMP Lockdowns on Sectors (Dynamic Procedural Lightning Arcs)
  function drawEmpLockdowns(empEffects) {
    if (!empEffects || empEffects.length === 0) return;

    empEffects.forEach(e => {
      ctx.save();
      ctx.translate(e.x, e.y);

      // 1. Outer Electric Crackle Ring
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 18;
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = -rotationAngle * 35;

      const ringR = 58 + Math.sin(rotationAngle * 9) * 4;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Procedural Jagged Electric Lightning Bolts across sector
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 12;

      for (let bolt = 0; bolt < 4; bolt++) {
        const bAngle = bolt * (Math.PI / 2) + Math.sin(rotationAngle * 4 + bolt) * 0.3;
        const x1 = Math.cos(bAngle) * ringR;
        const y1 = Math.sin(bAngle) * ringR;
        const x2 = -x1;
        const y2 = -y1;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        // Midpoint jagged displacement
        const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * 16;
        const midY = (y1 + y2) / 2 + (Math.random() - 0.5) * 16;
        ctx.lineTo(midX, midY);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // 3. Static Warning Badge
      ctx.fillStyle = '#ff2e63';
      ctx.font = '900 13px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#000000';
      ctx.shadowBlur = 6;
      ctx.fillText('⚡ EMP LOCKED', 0, -ringR - 10);

      ctx.restore();
    });
  }

  // Draw Orbital Kinetic Strikes (Targeting Reticle & Spectacular Kinetic Laser Shaft)
  function drawOrbitalStrikes(strikes) {
    if (!strikes || strikes.length === 0) return;

    strikes.forEach(s => {
      ctx.save();
      const color = s.color || '#ff2e63';

      if (!s.executed) {
        // Warning Target Crosshairs before detonation
        const progress = Math.min(1.0, s.timer / s.delay);
        const radius = Math.max(20, s.blastRadius * (1.0 - progress * 0.7));

        // Pulsing outer warning circle
        ctx.strokeStyle = '#ff2e63';
        ctx.lineWidth = 3.5;
        ctx.shadowColor = '#ff2e63';
        ctx.shadowBlur = 18;

        ctx.beginPath();
        ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Crosshairs
        ctx.beginPath();
        ctx.moveTo(s.x - 55, s.y);
        ctx.lineTo(s.x + 55, s.y);
        ctx.moveTo(s.x, s.y - 55);
        ctx.lineTo(s.x, s.y + 55);
        ctx.stroke();

        // Thin pre-cursor ion targeting beam from high orbit
        const beamPulse = 0.35 + Math.sin(rotationAngle * 12) * 0.25;
        ctx.strokeStyle = hexToRgba('#ff2e63', beamPulse);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 13px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000000';
        ctx.shadowBlur = 6;
        ctx.fillText(`⚠️ ORBITAL LOCK: ${(s.delay - s.timer).toFixed(1)}s`, s.x, s.y - radius - 12);
      } else {
        // DETONATION: Giant multi-layer kinetic laser beam dropping from top of screen!
        const timeSince = s.timer - s.delay;
        const alpha = Math.max(0, 1.0 - timeSince / 0.85);

        ctx.save();
        ctx.globalAlpha = alpha;

        // Layer 1: Wide atmospheric plasma ionization column
        ctx.strokeStyle = hexToRgba(color, 0.35);
        ctx.lineWidth = 82;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        // Layer 2: Main intense laser shaft
        ctx.strokeStyle = color;
        ctx.lineWidth = 38;
        ctx.shadowColor = color;
        ctx.shadowBlur = 45;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        // Layer 3: White-hot inner core beam
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 14;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        // Impact ground zero flare
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = color;
        ctx.shadowBlur = 30;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 45 * alpha, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      ctx.restore();
    });
  }

  // Draw 10s Impenetrable Force Fields (Hexagonal Energy Dome & Shimmering Perimeter)
  function drawForceFields(fields) {
    if (!fields || fields.length === 0) return;

    fields.forEach(f => {
      ctx.save();
      ctx.translate(f.x, f.y);
      const radius = 68;

      // 1. Outer Shimmering Force Field Ring
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 4.5;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 26;
      ctx.setLineDash([14, 8]);
      ctx.lineDashOffset = rotationAngle * 35;

      ctx.beginPath();
      ctx.arc(0, 0, radius + Math.sin(rotationAngle * 8) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Shimmering Hexagonal Grid Dome
      ctx.fillStyle = 'rgba(0, 240, 255, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Hexagon Accent
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
      ctx.lineWidth = 2;
      drawPolygon('hexagon', radius * 0.78);
      ctx.stroke();

      // 3. Force field timer readout
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 14px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 6;
      ctx.fillText(`🌐 SHIELD: ${Math.max(0, f.timer).toFixed(1)}s`, 0, -radius - 12);

      ctx.restore();
    });
  }

  // Draw Hellfire Missile Barrage ("Fire Rain")
  function drawFireMissiles(missiles) {
    if (!missiles || missiles.length === 0) return;

    missiles.forEach(m => {
      ctx.save();

      // 1. Draw glowing ground impact target reticle
      const groundProgress = Math.max(0, Math.min(1, m.progress || 0));
      const groundRadius = Math.max(8, 36 * (1 - groundProgress * 0.5));
      ctx.strokeStyle = 'rgba(255, 87, 34, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 6]);
      ctx.lineDashOffset = -rotationAngle * 25;
      ctx.beginPath();
      ctx.arc(m.targetX, m.targetY, groundRadius, 0, Math.PI * 2);
      ctx.stroke();

      // 2. Missile Exhaust Flame Wake / Smoke Trail
      const dx = m.targetX - m.x;
      const dy = m.targetY - m.y;
      const angle = Math.atan2(dy, dx);
      const trailLen = 34;
      const tx = m.x - Math.cos(angle) * trailLen;
      const ty = m.y - Math.sin(angle) * trailLen;

      const grad = ctx.createLinearGradient(tx, ty, m.x, m.y);
      grad.addColorStop(0, 'rgba(255, 69, 0, 0)');
      grad.addColorStop(0.5, 'rgba(255, 107, 0, 0.45)');
      grad.addColorStop(1, '#ffeb3b');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();

      // 3. Blazing Warhead Projectile Core
      ctx.fillStyle = '#ff5722';
      ctx.shadowColor = '#ff3d00';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 4, 0, Math.PI * 2);
      ctx.fill();

      // White-hot tip spark
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    });
  }

  function spawnMissileDetonationVisual(x, y, color) {
    shockwaves.push({
      x,
      y,
      radius: 6,
      maxRadius: 40,
      color: color || '#ff5722',
      alpha: 0.9,
      life: 0.45
    });

    scorchMarks.push({
      x,
      y,
      radius: 26,
      color: color || '#ff5722',
      life: 4.5,
      maxLife: 4.5
    });

    spawnClashParticles(x, y, '#ff9800', '#ffffff');
  }

  // Draw Live Mobile Aiming Reticles & Lasers on Big Screen
  function drawActiveAims(activeAims) {
    if (!activeAims || !activeAims.length) return;

    activeAims.forEach(aim => {
      const colorHex = aim.playerColor ? aim.playerColor.hex : '#00f0ff';
      const glowHex = aim.playerColor ? aim.playerColor.glow : '#38bdf8';
      const tx = aim.targetPos.x;
      const ty = aim.targetPos.y;

      // 1. LASER CONVERGENCE
      if (aim.sendAll && snapshot && snapshot.nodes) {
        // Multi-laser from ALL controlled sectors
        const myNodes = snapshot.nodes.filter(n => n.owner === aim.playerId && n.garrison > 0);
        ctx.save();
        ctx.strokeStyle = colorHex;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([14, 10]);
        ctx.lineDashOffset = -rotationAngle * 45;
        ctx.shadowColor = glowHex;
        ctx.shadowBlur = 12;

        myNodes.forEach(n => {
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        });
        ctx.restore();
      } else if (aim.sourceId && snapshot && snapshot.nodes) {
        // Single sector laser line
        const sourceNode = snapshot.nodes.find(n => n.id === aim.sourceId);
        if (sourceNode) {
          ctx.save();
          ctx.strokeStyle = colorHex;
          ctx.lineWidth = 4;
          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = -rotationAngle * 35;
          ctx.shadowColor = glowHex;
          ctx.shadowBlur = 14;

          ctx.beginPath();
          ctx.moveTo(sourceNode.x, sourceNode.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2. TARGET NODE THREAT LOCK
      if (aim.targetId && snapshot && snapshot.nodes) {
        const targetNode = snapshot.nodes.find(n => n.id === aim.targetId);
        if (targetNode) {
          const pulse = 5 + Math.sin(rotationAngle * 8) * 4;
          ctx.save();
          ctx.strokeStyle = colorHex;
          ctx.lineWidth = 3.5;
          ctx.setLineDash([8, 6]);
          ctx.lineDashOffset = rotationAngle * 25;
          ctx.shadowColor = glowHex;
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(targetNode.x, targetNode.y, targetNode.radius + 15 + pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. RETICLE CROSSHAIRS & BRACKET AT (tx, ty)
      const reticleAngle = rotationAngle * 2.2;
      const bracketSize = aim.phantomAbility === 'orbital' ? 56 : (aim.sendAll ? 44 : 32);

      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(reticleAngle);

      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = glowHex;
      ctx.shadowBlur = 14;

      // Outer targeting ring with gap notches
      ctx.beginPath();
      ctx.arc(0, 0, bracketSize, 0, Math.PI * 2);
      ctx.stroke();

      // Crosshair notches
      ctx.beginPath();
      ctx.moveTo(-bracketSize - 14, 0); ctx.lineTo(-bracketSize + 6, 0);
      ctx.moveTo(bracketSize - 6, 0); ctx.lineTo(bracketSize + 14, 0);
      ctx.moveTo(0, -bracketSize - 14); ctx.lineTo(0, -bracketSize + 6);
      ctx.moveTo(0, bracketSize - 6); ctx.lineTo(0, bracketSize + 14);
      ctx.stroke();

      // Rotating inner ticks
      ctx.rotate(-reticleAngle * 2.4);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, bracketSize * 0.6, 0, Math.PI * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, bracketSize * 0.6, Math.PI, Math.PI * 1.5);
      ctx.stroke();

      ctx.restore();

      // 4. FLOATING COMMANDER HOLOGRAM TAG
      ctx.save();
      ctx.font = '900 13px Orbitron, sans-serif';
      let tagText = `🎯 ${aim.playerName.toUpperCase()}`;
      if (aim.sendAll) {
        tagText = `⚔️ ${aim.playerName.toUpperCase()}: ALL UNITS`;
      } else if (aim.phantomAbility === 'orbital') {
        tagText = `🛰️ ${aim.playerName.toUpperCase()}: ORBITAL LOCK`;
      } else if (aim.phantomAbility === 'emp') {
        tagText = `⚡ ${aim.playerName.toUpperCase()}: EMP TARGETING`;
      } else if (aim.phantomAbility === 'rift') {
        tagText = `🌀 ${aim.playerName.toUpperCase()}: VORTEX RIFT`;
      }

      if (aim.playerTeam && snapshot && snapshot.gameMode === 'teams') {
        const teamLabel = (aim.playerTeam === 'team_red' || aim.playerTeam === 'team_omega') ? '🔴 RED' : '🔷 BLUE';
        tagText = `[${teamLabel}] ${tagText}`;
      }

      const textWidth = ctx.measureText(tagText).width;
      const tagX = tx;
      const tagY = ty - bracketSize - 14;

      ctx.fillStyle = 'rgba(5, 8, 17, 0.90)';
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 1.5;
      ctx.shadowColor = glowHex;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.roundRect(tagX - textWidth / 2 - 10, tagY - 14, textWidth + 20, 24, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.shadowBlur = 0;
      ctx.fillText(tagText, tagX, tagY + 3);
      ctx.restore();
    });
  }

  function spawnOrbitalDetonationVisual(x, y, color, blastRadius) {
    const finalRadius = blastRadius || 140;

    // Primary expanding shockwave
    shockwaves.push({
      x,
      y,
      radius: 15,
      maxRadius: finalRadius,
      color: color || '#ff2e63',
      alpha: 1.0,
      life: 0.9
    });

    // Blinding white-hot inner shockwave
    shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: finalRadius * 0.6,
      color: '#ffffff',
      alpha: 1.0,
      life: 0.5
    });

    // Lingering scorched crater on the ground
    scorchMarks.push({
      x,
      y,
      radius: finalRadius * 0.8,
      color: color || '#ff2e63',
      life: 7.0,
      maxLife: 7.0
    });

    // Screen flash bloom
    screenFlash = 1.0;
    screenFlashColor = color || '#ffffff';

    for (let i = 0; i < 42; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 320;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 5 + Math.random() * 7,
        color: Math.random() > 0.4 ? '#ffffff' : color,
        life: 0.6 + Math.random() * 0.5,
        maxLife: 1.0,
        shape: 'diamond'
      });
    }
  }

  // Draw Shockwaves
  function drawShockwaves(dt) {
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * 12 * dt;
      sw.alpha -= dt * 1.5;

      if (sw.alpha <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw Particles
  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }

      const alpha = p.life / p.maxLife;
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;

      if (p.shape === 'diamond') {
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }

      ctx.restore();
    }
  }

  // Draw Floating Combat / Capture / Upgrade Popups
  function drawFloatingPopups(dt) {
    if (floatingPopups.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = floatingPopups.length - 1; i >= 0; i--) {
      const fp = floatingPopups[i];
      fp.y += fp.vy * dt;
      fp.vy *= Math.max(0.85, 1 - dt * 1.8);
      fp.life -= dt;
      if (fp.life <= 0) {
        floatingPopups.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, (fp.life / fp.maxLife) * 1.4);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `900 ${fp.size}px Orbitron, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 7, 13, 0.92)';
      ctx.strokeText(fp.text, fp.x, fp.y);
      ctx.fillStyle = fp.color;
      ctx.fillText(fp.text, fp.x, fp.y);
    }
    ctx.restore();
  }

  // Update HUD Dominance Bar & Active Factions List
  function updateHudElements() {
    if (!snapshot) return;

    // Clock
    const totalSecs = Math.floor(snapshot.gameTime || 0);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    gameClock.textContent = `${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`;

    // King of the Hill HUD vs Dominance Bar
    if (snapshot.gameMode === 'koth' && snapshot.hillData) {
      if (dominanceContainer) dominanceContainer.style.display = 'none';
      if (kothHud) {
        kothHud.style.display = 'flex';
        const hd = snapshot.hillData;

        // Update holder badge
        if (hd.currentOwner) {
          const f = snapshot.players ? snapshot.players.find(p => p.id === hd.currentOwner) : null;
          const holderName = f ? f.name.toUpperCase() : 'HELD';
          const holderColor = f ? f.color.hex : '#f59e0b';
          const holderGlow = f ? f.color.glow : '#fbbf24';
          kothHolderName.textContent = holderName;
          kothHolderPill.style.borderColor = holderColor;
          kothHolderPill.style.boxShadow = `0 0 14px ${holderGlow}`;
        } else {
          kothHolderName.textContent = 'UNCLAIMED';
          kothHolderPill.style.borderColor = '#64748b';
          kothHolderPill.style.boxShadow = 'none';
        }

        // Render mini progress bars
        if (kothScoresList && hd.scores) {
          kothScoresList.innerHTML = '';
          let leaderScore = 0;
          hd.scores.forEach(s => {
            if (s.score > leaderScore) leaderScore = s.score;
            const scoreItem = document.createElement('div');
            scoreItem.className = 'koth-score-item' + (s.isHolder ? ' holder' : '');
            scoreItem.innerHTML = `
              <div class="koth-score-header">
                <span class="koth-score-name" style="color: ${s.color};">${s.name}</span>
                <span class="koth-score-val">${s.score}/${hd.targetPoints}</span>
              </div>
              <div class="koth-progress-track">
                <div class="koth-progress-fill" style="width: ${Math.min(100, (s.score / hd.targetPoints) * 100)}%; background: ${s.color}; box-shadow: 0 0 6px ${s.color};"></div>
              </div>
            `;
            kothScoresList.appendChild(scoreItem);
          });

          // Critical 80+ points audio countdown alert (throttled every 14s)
          const now = Date.now();
          if (leaderScore >= 80 && now - lastHillWarningPlayed > 14000) {
            lastHillWarningPlayed = now;
            window.geoAudio.playHillWarning();
          }
        }
      }
    } else {
      if (kothHud) kothHud.style.display = 'none';
      if (dominanceContainer) dominanceContainer.style.display = 'flex';
      // Dominance Bar
      if (snapshot.dominance) {
        dominanceBar.innerHTML = '';
        snapshot.dominance.forEach(item => {
          if (item.percent > 0) {
            const seg = document.createElement('div');
            seg.className = 'dominance-segment';
            seg.style.width = `${item.percent}%`;
            seg.style.backgroundColor = item.color;
            seg.title = `${item.name}: ${item.percent}%`;
            dominanceBar.appendChild(seg);
          }
        });
      }
    }

    // Factions Panel
    if (snapshot.players && gameState === 'playing') {
      factionsPanel.innerHTML = '';
      snapshot.players.forEach(p => {
        const card = document.createElement('div');
        card.className = 'faction-card';
        card.innerHTML = `
          <div class="faction-badge" style="background: ${p.color.hex}; box-shadow: 0 0 8px ${p.color.glow};"></div>
          <span class="faction-name">${p.name}</span>
          <div class="faction-stats">
            ⚡ <strong>${p.energy}</strong>
            ${p.blitzActive ? ' | <span style="color:#ff2e63; font-weight:bold;">🔥 OVERDRIVE</span>' : ''}
          </div>
        `;
        factionsPanel.appendChild(card);
      });
    } else {
      factionsPanel.innerHTML = '';
    }
  }

  // Kick off render loop
  requestAnimationFrame(renderLoop);
})();
