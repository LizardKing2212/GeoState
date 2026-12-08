// GeoState - Mobile Commander Engine
// Touch & Drag Radar + ALL-Sector Multi-Laser Drag + 60fps Troops & Clashes

(function() {
  const socket = io();

  // Screen Elements
  const joinScreen = document.getElementById('join-screen');
  const lobbyScreen = document.getElementById('lobby-screen');
  const battleScreen = document.getElementById('battle-screen');
  const gameoverScreen = document.getElementById('gameover-screen');

  // Join Inputs
  const joinForm = document.getElementById('join-form');
  const roomCodeInput = document.getElementById('room-code-input');
  const playerNameInput = document.getElementById('player-name-input');
  const joinError = document.getElementById('join-error');
  const joinRoomStatus = document.getElementById('join-room-status');
  const joinColorStatus = document.getElementById('join-color-status');

  // Lobby Preview Elements
  const lobbySpinner = document.getElementById('lobby-spinner');
  const lobbyPlayerColor = document.getElementById('lobby-player-color');
  const lobbyPlayerName = document.getElementById('lobby-player-name');
  const lobbyRoomDisplay = document.getElementById('lobby-room-display');
  const lobbyColorPalette = document.getElementById('lobby-color-palette');
  const lobbyColorStatus = document.getElementById('lobby-color-status');
  const joinColorPalette = document.getElementById('join-color-palette');
  const lobbyHostInvite = document.getElementById('lobby-host-invite');
  const lobbyHostCode = document.getElementById('lobby-host-code');
  const btnLobbyCopyCode = document.getElementById('btn-lobby-copy-code');
  const lobbyQrCodeText = document.getElementById('lobby-qr-code-text');
  const btnLobbyCopyLink = document.getElementById('btn-lobby-copy-link');
  const btnLobbyToggleQr = document.getElementById('btn-lobby-toggle-qr');
  const lobbyQrWrap = document.getElementById('lobby-qr-wrap');
  const lobbyQrImg = document.getElementById('lobby-qr-img');
  const lobbyJoinUrl = document.getElementById('lobby-join-url');
  const lobbyRosterCount = document.getElementById('lobby-roster-count');
  const lobbyRosterList = document.getElementById('lobby-roster-list');
  const btnLobbyAddBot = document.getElementById('btn-lobby-add-bot');
  const btnLobbyStartGame = document.getElementById('btn-lobby-start-game');
  const lobbyHostNotice = document.getElementById('lobby-host-notice');
  const btnLobbyLeave = document.getElementById('btn-lobby-leave');

  // Game Over Elements
  const gameoverIcon = document.getElementById('gameover-icon');
  const gameoverTitle = document.getElementById('gameover-title');
  const gameoverWinnerName = document.getElementById('gameover-winner-name');
  const gameoverMsg = document.getElementById('gameover-msg');
  const gameoverStatsGrid = document.getElementById('gameover-stats-grid');
  const goStatSectors = document.getElementById('go-stat-sectors');
  const goStatTroops = document.getElementById('go-stat-troops');
  const goStatClashes = document.getElementById('go-stat-clashes');
  const goStatTime = document.getElementById('go-stat-time');
  const btnGoPlayAgain = document.getElementById('btn-go-play-again');
  const btnGoReturnLobby = document.getElementById('btn-go-return-lobby');
  const btnGoMainMenu = document.getElementById('btn-go-main-menu');

  let selectedJoinColorId = null;
  let lastRosterPlayers = [];
  let joinRoomPreview = null;
  let isRoomHost = false;
  let isSoloSession = false;
  let hostJoinUrl = '';
  let hostQrDataUrl = '';

  // Battle HUD Elements
  const commanderColorDot = document.getElementById('commander-color-dot');
  const commanderName = document.getElementById('commander-name');
  const empireStats = document.getElementById('empire-stats');
  const energyVal = document.getElementById('energy-val');
  const btnSoundToggle = document.getElementById('btn-sound-toggle');
  const btnZoomToggle = document.getElementById('btn-zoom-toggle');
  const btnRotateToggle = document.getElementById('btn-rotate-toggle');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnRecenter = document.getElementById('radar-recenter-btn');
  const selectionTip = document.getElementById('selection-tip');

  let userExitedFullscreen = false;

  // Upgrade Buttons
  const btnUpgProd = document.getElementById('btn-upg-prod');
  const btnUpgSpeed = document.getElementById('btn-upg-speed');
  const btnUpgFort = document.getElementById('btn-upg-fort');
  const btnBlitz = document.getElementById('btn-blitz');

  const prodLvl = document.getElementById('prod-lvl');
  const prodCost = document.getElementById('prod-cost');
  const speedLvl = document.getElementById('speed-lvl');
  const speedCost = document.getElementById('speed-cost');
  const fortLvl = document.getElementById('fort-lvl');
  const fortCost = document.getElementById('fort-cost');
  const blitzStatus = document.getElementById('blitz-status');
  const blitzCost = document.getElementById('blitz-cost');

  // Fortify Wall (30 HP Drag & Drop / Tap Barricade)
  const btnDeployWall = document.getElementById('btn-deploy-wall');
  const wallStatus = document.getElementById('wall-status');
  const wallCost = document.getElementById('wall-cost');

  // King of the Hill Mobile DOM Elements
  const mobileKothBar = document.getElementById('mobile-koth-bar');
  const mobileKothStatus = document.getElementById('mobile-koth-status');
  const mobileKothScore = document.getElementById('mobile-koth-score');

  // Eliminated Player: Rogue Phantom Saboteur Elements
  const commanderTray = document.getElementById('commander-tray');
  const phantomTray = document.getElementById('phantom-tray');
  const btnPhantomOverclock = document.getElementById('btn-phantom-overclock');
  const btnPhantomEmp = document.getElementById('btn-phantom-emp');
  const btnPhantomRift = document.getElementById('btn-phantom-rift');
  const btnPhantomOrbital = document.getElementById('btn-phantom-orbital');
  const btnPhantomShield = document.getElementById('btn-phantom-shield');
  const empCd = document.getElementById('emp-cd');
  const riftCd = document.getElementById('rift-cd');
  const orbitalCd = document.getElementById('orbital-cd');
  const orbitalIcon = document.getElementById('orbital-icon');
  const orbitalName = document.getElementById('orbital-name');
  const orbitalCost = document.getElementById('orbital-cost');
  const fireRainOverlay = document.getElementById('fire-rain-overlay');
  const fireRainTimer = document.getElementById('fire-rain-timer');
  const shieldCd = document.getElementById('shield-cd');

  // Glitch Screen Overlay Elements
  const glitchOverlay = document.getElementById('glitch-overlay');
  const btnDismissGlitch = document.getElementById('btn-dismiss-glitch');
  const btnGlitchCloseX = document.getElementById('btn-glitch-close-x');
  let hasShownGlitchScreen = false;

  // Radar Canvas (Opaque 2D context for maximum mobile GPU fillrate)
  const radarCanvas = document.getElementById('radar-canvas');
  const ctx = radarCanvas.getContext('2d', { alpha: false });

  // High-Performance Mobile Caches: Path2D geometry, bounded polygons, pre-computed RGBA
  let activeDPR = 1;
  const polygonPath2DCache = new Map();
  const polygonBoundsCache = new Map();
  let connectionsPath2D = null;
  const colorRgbaCache = new Map();

  // Reusable static troop arrow Path2D
  const troopPath2D = new Path2D();
  troopPath2D.moveTo(11, 0);
  troopPath2D.lineTo(-9, -8);
  troopPath2D.lineTo(-4, 0);
  troopPath2D.lineTo(-9, 8);
  troopPath2D.closePath();

  function getCachedRgba(hex, alpha) {
    const key = `${hex}_${alpha}`;
    let val = colorRgbaCache.get(key);
    if (!val) {
      val = hexToRgba(hex, alpha);
      colorRgbaCache.set(key, val);
    }
    return val;
  }

  // State
  let myPlayerId = null;
  let myPlayerColor = null;
  let myPlayerName = '';
  let myTeam = 'team_blue';
  let currentGameMode = 'ffa';
  let currentRoomCode = null;
  let playerSnapshot = null;
  const clientUnits = new Map(); // id -> { id, color, x, y, targetX, targetY, vx, vy, dirX, dirY }
  let selectedNodeId = null;
  let userZoom = 1.0;
  let isZoomed = false;
  let isRotated = false;
  let selectedPhantomAbility = null; // 'emp' | 'rift' | 'orbital' | 'shield'
  let isWallPrimed = false;
  let isWallDragging = false;
  let lastAimEmitTime = 0;

  // DOM Elements for Mode and Team
  const lobbyModeVal = document.getElementById('lobby-mode-val');
  const lobbyTeamBox = document.getElementById('lobby-team-box');
  const lobbyTeamVal = document.getElementById('lobby-team-val');
  const commanderTeamBadge = document.getElementById('commander-team-badge');

  function updateLobbyGameMode(mode) {
    currentGameMode = mode || 'ffa';
    if (lobbyModeVal) {
      if (currentGameMode === 'teams') {
        lobbyModeVal.textContent = '🤝 TEAM CONQUEST';
      } else if (currentGameMode === 'koth') {
        lobbyModeVal.textContent = '👑 KING OF THE HILL';
      } else {
        lobbyModeVal.textContent = '⚔️ FREE-FOR-ALL';
      }
    }
    const teamObj = window.GEO_CONSTANTS?.TEAMS?.find(t => t.id === myTeam);
    const teamBadge = teamObj ? teamObj.badge : ((myTeam === 'team_red' || myTeam === 'team_omega') ? '🔴 RED' : '🔷 BLUE');
    const teamHex = teamObj ? teamObj.hex : ((myTeam === 'team_red' || myTeam === 'team_omega') ? '#ff1744' : '#2979ff');

    if (lobbyTeamBox) {
      lobbyTeamBox.style.display = currentGameMode === 'teams' ? 'flex' : 'none';
      if (lobbyTeamVal) {
        lobbyTeamVal.textContent = `${teamBadge} (TAP TO SWITCH)`;
        lobbyTeamVal.style.color = teamHex;
      }
    }
    if (commanderTeamBadge) {
      if (currentGameMode === 'teams') {
        commanderTeamBadge.style.display = 'inline-block';
        commanderTeamBadge.textContent = teamBadge;
        commanderTeamBadge.style.background = getCachedRgba(teamHex, 0.2);
        commanderTeamBadge.style.color = teamHex;
        commanderTeamBadge.style.border = `1px solid ${teamHex}`;
      } else {
        commanderTeamBadge.style.display = 'none';
      }
    }
  }

  if (lobbyTeamBox) {
    lobbyTeamBox.addEventListener('click', () => {
      const teams = window.GEO_CONSTANTS?.TEAMS || [
        { id: 'team_blue' }, { id: 'team_red' }
      ];
      const curIdx = Math.max(0, teams.findIndex(t => t.id === myTeam));
      const nextTeam = teams[(curIdx + 1) % teams.length].id;
      myTeam = nextTeam;
      socket.emit('geo:player:set_team', { team: nextTeam });
      updateLobbyGameMode(currentGameMode);
      vibrate(25);
    });
  }

  function updatePlayerColorVisuals() {
    if (!myPlayerColor) return;
    if (lobbyPlayerColor) {
      lobbyPlayerColor.style.background = myPlayerColor.hex;
      lobbyPlayerColor.style.boxShadow = `0 0 10px ${myPlayerColor.glow}`;
    }
    if (commanderColorDot) {
      commanderColorDot.style.background = myPlayerColor.hex;
      commanderColorDot.style.boxShadow = `0 0 10px ${myPlayerColor.glow}`;
    }
  }

  function renderJoinColorPalette() {
    if (!joinColorPalette) return;
    joinColorPalette.innerHTML = '';
    const colors = window.GEO_CONSTANTS?.COLORS || [];
    const activeCode = (roomCodeInput?.value || '').trim().toUpperCase();
    const previewPlayers = (joinRoomPreview && joinRoomPreview.found && joinRoomPreview.roomCode === activeCode)
      ? (joinRoomPreview.players || [])
      : [];

    colors.forEach(c => {
      const swatch = document.createElement('div');
      swatch.className = 'join-color-swatch';
      swatch.style.backgroundColor = c.hex;
      swatch.style.color = c.hex;
      swatch.style.boxShadow = `0 0 6px ${c.glow}`;
      swatch.dataset.colorId = c.id;

      const takenByHuman = previewPlayers.find(p => !p.isAI && p.color && p.color.id === c.id);
      const takenByBot = previewPlayers.find(p => p.isAI && p.color && p.color.id === c.id);

      if (takenByHuman) {
        swatch.classList.add('taken');
        swatch.title = `Taken by ${takenByHuman.name}`;
      } else {
        if (takenByBot) {
          swatch.classList.add('bot-held');
          swatch.title = `${c.name} (Used by Bot — tap to claim)`;
        } else {
          swatch.title = c.name;
        }
        if (selectedJoinColorId === c.id) {
          swatch.classList.add('selected');
        }
        swatch.addEventListener('click', () => {
          selectedJoinColorId = c.id;
          renderJoinColorPalette();
          if (joinColorStatus) {
            joinColorStatus.textContent = `Selected: ${c.name}`;
            joinColorStatus.style.color = c.hex;
          }
          vibrate(20);
        });
      }

      joinColorPalette.appendChild(swatch);
    });
  }

  function renderLobbyRoster(players = lastRosterPlayers) {
    if (lobbyRosterCount) lobbyRosterCount.textContent = String((players || []).length);
    if (!lobbyRosterList) return;
    lobbyRosterList.innerHTML = '';

    (players || []).forEach(p => {
      const row = document.createElement('div');
      row.className = 'lobby-roster-row';

      const left = document.createElement('div');
      left.className = 'lobby-roster-left';

      const dot = document.createElement('div');
      dot.className = 'lobby-roster-dot';
      if (p.color) {
        dot.style.background = p.color.hex;
        dot.style.boxShadow = `0 0 6px ${p.color.glow}`;
      }

      const nameEl = document.createElement('span');
      nameEl.className = 'lobby-roster-name';
      nameEl.textContent = p.name + (p.id === myPlayerId ? ' (You)' : '');

      const badge = document.createElement('span');
      badge.className = 'lobby-roster-badge';
      badge.textContent = p.isAI ? 'BOT' : 'PLAYER';

      left.appendChild(dot);
      left.appendChild(nameEl);
      left.appendChild(badge);
      row.appendChild(left);

      const actions = document.createElement('div');
      actions.className = 'lobby-roster-actions';

      if (currentGameMode === 'teams') {
        const teamBtn = document.createElement('button');
        teamBtn.type = 'button';
        teamBtn.className = 'lobby-team-chip';
        const isRed = p.team === 'team_red' || p.team === 'team_omega';
        teamBtn.textContent = isRed ? '🔴 RED' : '🔷 BLUE';
        teamBtn.style.borderColor = isRed ? '#ff1744' : '#2979ff';
        teamBtn.style.color = isRed ? '#ff8a80' : '#82b1ff';
        if (isRoomHost) {
          teamBtn.title = 'Tap to switch team';
          teamBtn.addEventListener('click', () => {
            socket.emit('geo:host:set_player_team', {
              playerId: p.id,
              team: isRed ? 'team_blue' : 'team_red'
            });
          });
        } else {
          teamBtn.disabled = true;
        }
        actions.appendChild(teamBtn);
      }

      if (isRoomHost && p.isAI) {
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'lobby-remove-bot-btn';
        rmBtn.textContent = '✕';
        rmBtn.title = 'Remove Bot';
        rmBtn.addEventListener('click', () => {
          socket.emit('geo:host:remove_bot', { botId: p.id });
        });
        actions.appendChild(rmBtn);
      }

      row.appendChild(actions);
      lobbyRosterList.appendChild(row);
    });
  }

  function updateHostLobbyControls() {
    if (lobbySpinner) lobbySpinner.style.display = isRoomHost ? 'none' : 'block';
    if (lobbyHostInvite) lobbyHostInvite.style.display = (isRoomHost && !isSoloSession && hostJoinUrl) ? 'block' : 'none';
    if (btnLobbyAddBot) btnLobbyAddBot.style.display = isRoomHost ? 'inline-flex' : 'none';
    if (btnLobbyStartGame) btnLobbyStartGame.style.display = isRoomHost ? 'block' : 'none';
    if (lobbyHostNotice) {
      lobbyHostNotice.textContent = isRoomHost
        ? 'Share the code or add AI bots, then press Start Conquest!'
        : 'Watching for host to start conquest...';
    }
    if (lobbyQrImg && hostQrDataUrl) lobbyQrImg.src = hostQrDataUrl;
    if (lobbyJoinUrl) lobbyJoinUrl.textContent = hostJoinUrl;
    if (lobbyHostCode && currentRoomCode) lobbyHostCode.textContent = currentRoomCode;
    if (lobbyQrCodeText && currentRoomCode) lobbyQrCodeText.textContent = currentRoomCode;
  }

  function renderLobbyColorPalette(players = lastRosterPlayers) {
    if (!lobbyColorPalette) return;
    lobbyColorPalette.innerHTML = '';
    const colors = window.GEO_CONSTANTS?.COLORS || [];

    colors.forEach(c => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch-btn';
      btn.style.backgroundColor = c.hex;
      btn.style.color = c.hex;
      btn.style.boxShadow = `0 0 8px ${c.glow}`;
      btn.dataset.colorId = c.id;

      const isMine = Boolean(myPlayerColor && myPlayerColor.id === c.id);
      const takenByPlayer = players.find(p => p.id !== myPlayerId && !p.isAI && p.color && p.color.id === c.id);
      const takenByBot = players.find(p => p.isAI && p.color && p.color.id === c.id);

      if (isMine) {
        btn.classList.add('selected');
        btn.title = `Your active color: ${c.name}`;
      } else if (takenByPlayer) {
        btn.classList.add('taken');
        btn.title = `CLAIMED by ${takenByPlayer.name}`;
      } else if (takenByBot) {
        btn.title = `Used by bot ${takenByBot.name} (Tap to claim priority!)`;
      } else {
        btn.title = `Available: ${c.name}`;
      }

      btn.addEventListener('click', () => {
        if (isMine) return;
        if (takenByPlayer) {
          if (lobbyColorStatus) {
            lobbyColorStatus.textContent = `❌ ${c.name.toUpperCase()} IS TAKEN BY ${takenByPlayer.name.toUpperCase()}!`;
            lobbyColorStatus.style.color = '#ef4444';
            setTimeout(() => {
              if (lobbyColorStatus) {
                lobbyColorStatus.textContent = 'TAP A COLOR TO CLAIM IT';
                lobbyColorStatus.style.color = '';
              }
            }, 2500);
          }
          vibrate([30, 30]);
          return;
        }

        socket.emit('geo:player:set_color', { colorId: c.id });
        vibrate(25);
      });

      lobbyColorPalette.appendChild(btn);
    });
  }

  socket.on('geo:player:color_changed', ({ color }) => {
    myPlayerColor = color;
    updatePlayerColorVisuals();
    renderLobbyColorPalette();
    if (lobbyColorStatus) {
      lobbyColorStatus.textContent = `✓ COLOR SET TO ${color.name.toUpperCase()}!`;
      lobbyColorStatus.style.color = color.hex;
      setTimeout(() => {
        if (lobbyColorStatus) {
          lobbyColorStatus.textContent = 'TAP A COLOR TO CLAIM IT';
          lobbyColorStatus.style.color = '';
        }
      }, 2500);
    }
    vibrate([30, 20, 40]);
  });

  socket.on('geo:player:color_error', ({ message }) => {
    if (lobbyColorStatus) {
      lobbyColorStatus.textContent = `❌ ${message.toUpperCase()}`;
      lobbyColorStatus.style.color = '#ef4444';
      setTimeout(() => {
        if (lobbyColorStatus) {
          lobbyColorStatus.textContent = 'TAP A COLOR TO CLAIM IT';
          lobbyColorStatus.style.color = '';
        }
      }, 2500);
    }
    vibrate([50, 40, 50]);
  });

  function emitAimUpdate() {
    if (!socket || !touchWorldPos) return;
    const now = Date.now();
    if (now - lastAimEmitTime < 45) return;
    lastAimEmitTime = now;

    socket.emit('geo:player:aim_update', {
      sourceId: dragSourceNode ? dragSourceNode.id : null,
      targetPos: { x: Math.round(touchWorldPos.x), y: Math.round(touchWorldPos.y) },
      targetId: hoverTargetNode ? hoverTargetNode.id : null,
      sendAll: false,
      phantomAbility: selectedPhantomAbility
    });
  }

  function emitAimCancel() {
    if (!socket) return;
    socket.emit('geo:player:aim_cancel');
  }

  // Touch / Drag / Zoom / Pan State
  let isDragging = false;
  let dragSourceNode = null;
  let hoverTargetNode = null;
  let touchWorldPos = null;
  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;
  let cameraX = 0;
  let cameraY = 0;
  let isPinching = false;
  let pinchStartDist = 0;
  let pinchStartZoom = 1.0;
  let pinchStartMidX = 0;
  let pinchStartMidY = 0;
  let pinchStartCamX = 0;
  let pinchStartCamY = 0;

  // Particle & Shockwave systems on mobile
  let particles = [];
  let shockwaves = [];
  let floatingPopups = [];
  let corridorFlashes = [];
  const lastDeflectPopupByNode = new Map();

  // Static geometry cache for mobile performance (polygons & connections cached permanently)
  const cachedNodePolygons = new Map();
  let cachedConnections = [];

  function updateLobbyDifficulty(diff) {
    const diffBadge = document.getElementById('lobby-diff-val');
    if (!diffBadge) return;
    const diffs = {
      casual: '🟢 CASUAL',
      normal: '🟡 MEDIUM',
      medium: '🟡 MEDIUM',
      expert: '🔴 EXTREME',
      extreme: '🔴 EXTREME'
    };
    currentDifficulty = (diff === 'medium') ? 'normal' : (diff === 'extreme' ? 'expert' : (diff || 'normal'));
    const label = diffs[diff] || '🟡 MEDIUM';
    diffBadge.textContent = isRoomHost ? `${label} (TAP)` : label;
  }

  let currentDifficulty = 'normal';
  const lobbyModePill = document.getElementById('lobby-mode-pill');
  if (lobbyModePill) {
    lobbyModePill.addEventListener('click', () => {
      if (!isRoomHost) return;
      const modes = ['ffa', 'teams', 'koth'];
      const curIdx = Math.max(0, modes.indexOf(currentGameMode));
      const nextMode = modes[(curIdx + 1) % modes.length];
      socket.emit('geo:host:set_game_mode', { gameMode: nextMode });
      vibrate(25);
    });
  }

  const lobbyDiffPill = document.getElementById('lobby-diff-pill');
  if (lobbyDiffPill) {
    lobbyDiffPill.addEventListener('click', () => {
      const diffs = ['casual', 'normal', 'expert'];
      const curIdx = Math.max(0, diffs.indexOf(currentDifficulty));
      const nextDiff = diffs[(curIdx + 1) % diffs.length];
      socket.emit('geo:player:set_difficulty', { difficulty: nextDiff });
      vibrate(25);
    });
  }

  let currentMapPreset = 'large';
  function updateLobbyMapPreset(preset, nodeCount) {
    currentMapPreset = preset || 'large';
    const mapBadge = document.getElementById('lobby-map-val');
    if (!mapBadge) return;
    const presets = {
      standard: '🛸 STANDARD (24)',
      large: '🌌 LARGE (34)',
      epic: '🪐 EPIC (42)',
      colossal: '☄️ COLOSSAL (54)'
    };
    const label = presets[currentMapPreset] || `🌌 ${currentMapPreset.toUpperCase()} (${nodeCount || 34})`;
    mapBadge.textContent = `${label} (TAP TO CYCLE)`;
  }

  const lobbyMapPill = document.getElementById('lobby-map-pill');
  if (lobbyMapPill) {
    lobbyMapPill.addEventListener('click', () => {
      const presets = ['standard', 'large', 'epic', 'colossal'];
      const curIdx = Math.max(0, presets.indexOf(currentMapPreset));
      const nextPreset = presets[(curIdx + 1) % presets.length];
      socket.emit('geo:player:set_preset', { preset: nextPreset });
      updateLobbyMapPreset(nextPreset);
      vibrate(25);
    });
  }

  // Virtual Coordinate Mapping (2400x1350 world)
  const WORLD_W = 2400;
  const WORLD_H = 1350;
  let renderScale = 1;
  let radarOffsetX = 0;
  let radarOffsetY = 0;

  let currentActiveScreen = joinScreen;
  function setScreen(screen) {
    currentActiveScreen = screen;
    [joinScreen, lobbyScreen, battleScreen, gameoverScreen].forEach(s => s.classList.remove('active'));
    screen.classList.add('active');
    if (screen === battleScreen) {
      handleMultiPassResize();
    }
  }

  // Pre-fill randomized fun commander callsign (or URL param ?name=)
  const defaultCallsigns = ['Apex', 'Viper', 'Nova', 'Cyber', 'Striker', 'Ghost', 'Vortex', 'Echo'];
  const urlParams = new URLSearchParams(window.location.search);
  const paramMode = (urlParams.get('mode') || '').trim().toLowerCase();
  const paramName = (urlParams.get('name') || '').trim();
  const paramColor = (urlParams.get('color') || '').trim();
  const paramBots = urlParams.get('bots');
  const paramDiff = urlParams.get('diff');
  const paramGameMode = urlParams.get('gameMode');
  const paramPreset = urlParams.get('preset');

  playerNameInput.value = paramName || sessionStorage.getItem('geo_callsign') || defaultCallsigns[Math.floor(Math.random() * defaultCallsigns.length)];
  if (paramColor) {
    selectedJoinColorId = paramColor;
  }

  // On page load or reload:
  // 1. Explicitly activate join screen so players are always greeted with code entry
  setScreen(joinScreen);

  // 2. Auto-fill room code from URL params (?room=XXXX) when scanning QR code
  const paramRoom = urlParams.get('room');
  if (paramRoom) {
    roomCodeInput.value = paramRoom.trim().toUpperCase();
  }

  function requestRoomPreview(code) {
    const clean = (code || '').trim().toUpperCase();
    if (clean.length === 4) {
      socket.emit('geo:player:watch_room', { roomCode: clean });
    } else {
      joinRoomPreview = null;
      if (joinRoomStatus) {
        joinRoomStatus.textContent = 'Enter a room code to preview open colors';
        joinRoomStatus.style.color = '';
      }
      renderJoinColorPalette();
    }
  }

  if (roomCodeInput) {
    roomCodeInput.addEventListener('input', () => {
      const clean = roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      if (roomCodeInput.value !== clean) roomCodeInput.value = clean;
      requestRoomPreview(clean);
    });
  }

  let autoHostedLaunched = false;
  socket.on('connect', () => {
    if ((paramMode === 'solo' || paramMode === 'hostplay') && !autoHostedLaunched) {
      autoHostedLaunched = true;
      socket.emit('geo:player:create_hosted_room', {
        playerName: playerNameInput.value.trim(),
        preferredColorId: selectedJoinColorId,
        mode: paramMode,
        botCount: paramBots !== null ? Number(paramBots) : undefined,
        difficulty: paramDiff || undefined,
        gameMode: paramGameMode || undefined,
        mapPreset: paramPreset || undefined
      });
      return;
    }

    if (currentActiveScreen === joinScreen && roomCodeInput.value.trim().length === 4) {
      requestRoomPreview(roomCodeInput.value);
    }
  });

  function vibrate(pattern) {
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (e) {}
    }
  }

  function hexToRgba(hex, alpha) {
    if (!hex) return `rgba(100, 116, 139, ${alpha})`;
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const r = parseInt(c.substring(0, 2), 16) || 0;
    const g = parseInt(c.substring(2, 4), 16) || 0;
    const b = parseInt(c.substring(4, 6), 16) || 0;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Point in polygon test with fast bounding box rejection
  function pointInPolygon(pt, poly, nodeId) {
    if (!poly || poly.length < 3) return false;

    // Fast bounding box pre-check
    let b = nodeId ? polygonBoundsCache.get(nodeId) : null;
    if (!b && nodeId) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < poly.length; i++) {
        const x = poly[i][0], y = poly[i][1];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      b = { minX, maxX, minY, maxY };
      polygonBoundsCache.set(nodeId, b);
    }

    if (b && (pt.x < b.minX || pt.x > b.maxX || pt.y < b.minY || pt.y > b.maxY)) {
      return false;
    }

    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = ((yi > pt.y) !== (yj > pt.y))
          && (pt.x < (xj - xi) * (pt.y - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // ===================================================
  // RESPONSIVE VIEWPORT & CAMERA TRANSFORMS
  // ===================================================
  function resizeRadar() {
    const rect = radarCanvas.getBoundingClientRect();
    // Cap pixel ratio at 1.75 on phones to prevent 4-megapixel GPU fill bottlenecks
    activeDPR = Math.min(window.devicePixelRatio || 1, 1.75);
    radarCanvas.width = Math.round(rect.width * activeDPR);
    radarCanvas.height = Math.round(rect.height * activeDPR);
    applyCameraTransform();
  }

  function clampCamera(canvasW, canvasH, mapW, mapH) {
    const dpr = activeDPR;
    const margin = 80 * dpr;

    // Horizontal panning bounds
    if (mapW > canvasW) {
      const maxDelta = ((mapW - canvasW) / 2 + margin) / dpr;
      cameraX = Math.max(-maxDelta, Math.min(maxDelta, cameraX));
    } else {
      const slack = ((canvasW - mapW) / 2 + margin) / dpr;
      cameraX = Math.max(-slack, Math.min(slack, cameraX));
    }

    // Vertical panning bounds
    if (mapH > canvasH) {
      const maxDelta = ((mapH - canvasH) / 2 + margin) / dpr;
      cameraY = Math.max(-maxDelta, Math.min(maxDelta, cameraY));
    } else {
      const slack = ((canvasH - mapH) / 2 + margin) / dpr;
      cameraY = Math.max(-slack, Math.min(slack, cameraY));
    }
  }

  function centerCameraOn(worldX, worldY) {
    const dpr = activeDPR;
    if (isRotated) {
      cameraX = (WORLD_H / 2 - worldY) * renderScale / dpr;
      cameraY = (worldX - WORLD_W / 2) * renderScale / dpr;
    } else {
      cameraX = (WORLD_W / 2 - worldX) * renderScale / dpr;
      cameraY = (WORLD_H / 2 - worldY) * renderScale / dpr;
    }
    applyCameraTransform();
  }

  function applyCameraTransform() {
    const dpr = activeDPR;
    const canvasW = radarCanvas.width;
    const canvasH = radarCanvas.height;
    const isLandscape = canvasW >= canvasH;

    // In native landscape orientation, never keep 90° rotated mode
    if (isLandscape && isRotated) {
      isRotated = false;
      if (btnRotateToggle) {
        btnRotateToggle.classList.remove('active');
        btnRotateToggle.textContent = '📺 HORIZ';
      }
    }

    if (isRotated) {
      // 90° Rotated Mode: 2400x1350 maps along vertical screen height (H:2400, W:1350)
      const scaleX = canvasW / WORLD_H;
      const scaleY = canvasH / WORLD_W;
      const fitScale = Math.min(scaleX, scaleY) * 0.98;
      renderScale = fitScale * userZoom;

      clampCamera(canvasW, canvasH, WORLD_H * renderScale, WORLD_W * renderScale);

      radarOffsetX = canvasW / 2 + cameraX * dpr;
      radarOffsetY = canvasH / 2 + cameraY * dpr;
    } else {
      // Standard Orientation: Entire 2400x1350 map fits completely on screen with zero clipping
      const scaleX = canvasW / WORLD_W;
      const scaleY = canvasH / WORLD_H;
      const fitScale = Math.min(scaleX, scaleY) * 0.98;
      renderScale = fitScale * userZoom;

      clampCamera(canvasW, canvasH, WORLD_W * renderScale, WORLD_H * renderScale);

      radarOffsetX = (canvasW - WORLD_W * renderScale) / 2 + cameraX * dpr;
      radarOffsetY = (canvasH - WORLD_H * renderScale) / 2 + cameraY * dpr;
    }

    isZoomed = userZoom > 1.05;
    updateRecenterButtonVisibility();
  }

  function updateRecenterButtonVisibility() {
    if (!btnRecenter) return;
    const isOffset = Math.abs(cameraX) > 15 || Math.abs(cameraY) > 15;
    const isZoomedIn = userZoom > 1.05;
    if (isOffset || isZoomedIn) {
      if (btnRecenter.style.display !== 'flex') btnRecenter.style.display = 'flex';
    } else {
      if (btnRecenter.style.display !== 'none') btnRecenter.style.display = 'none';
    }
  }

  function handleMultiPassResize() {
    resizeRadar();
    setTimeout(resizeRadar, 80);
    setTimeout(resizeRadar, 250);
    setTimeout(resizeRadar, 500);

    const isLandscape = radarCanvas.width >= radarCanvas.height || isRotated;
    if (isLandscape) {
      try {
        window.scrollTo(0, 1);
      } catch (_) {}
    }
  }

  window.addEventListener('resize', handleMultiPassResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', handleMultiPassResize);
  }
  if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
    window.screen.orientation.addEventListener('change', handleMultiPassResize);
  }
  window.addEventListener('orientationchange', handleMultiPassResize);

  function isFullscreenActive() {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  }

  function requestFullscreenSafe() {
    const docEl = document.documentElement;
    try {
      if (docEl.requestFullscreen) {
        docEl.requestFullscreen().catch(() => {});
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      } else if (docEl.mozRequestFullScreen) {
        docEl.mozRequestFullScreen();
      } else if (docEl.msRequestFullscreen) {
        docEl.msRequestFullscreen();
      }
    } catch (_) {}

    // Scroll by 1px on iOS Safari to trigger URL search bar collapsing
    try {
      window.scrollTo(0, 1);
    } catch (_) {}
  }

  function exitFullscreenSafe() {
    try {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      } else if (document.mozCancelFullScreen) {
        document.mozCancelFullScreen();
      } else if (document.msExitFullscreen) {
        document.msExitFullscreen();
      }
    } catch (_) {}
  }

  function updateFullscreenBtn() {
    if (!btnFullscreen) return;
    const full = isFullscreenActive();
    btnFullscreen.textContent = full ? '⛶ EXIT' : '⛶ FULL';
    btnFullscreen.classList.toggle('active', full);
  }

  function tryAutoFullscreenInHorizontal() {
    if (userExitedFullscreen || isFullscreenActive()) return;
    const isLandscape = radarCanvas.width >= radarCanvas.height || isRotated;
    if (isLandscape) {
      requestFullscreenSafe();
    }
  }

  if (btnFullscreen) {
    btnFullscreen.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isFullscreenActive()) {
        userExitedFullscreen = true;
        exitFullscreenSafe();
      } else {
        userExitedFullscreen = false;
        requestFullscreenSafe();
      }
      vibrate(25);
      setTimeout(updateFullscreenBtn, 100);
    });
  }

  document.addEventListener('fullscreenchange', updateFullscreenBtn);
  document.addEventListener('webkitfullscreenchange', updateFullscreenBtn);

  function updateZoomButtonLabel() {
    if (!btnZoomToggle) return;
    const isLandscape = radarCanvas.width >= radarCanvas.height;
    if (userZoom <= 1.05) {
      btnZoomToggle.textContent = '🔍 FIT';
      btnZoomToggle.classList.remove('active');
    } else if (userZoom < 2.0) {
      btnZoomToggle.textContent = isLandscape ? '🔍 FILL' : '🔍 ZOOM';
      btnZoomToggle.classList.add('active');
    } else {
      btnZoomToggle.textContent = '🔍 CLOSE';
      btnZoomToggle.classList.add('active');
    }
  }

  // Rotate 90° Toggle Button
  if (btnRotateToggle) {
    btnRotateToggle.addEventListener('click', () => {
      isRotated = !isRotated;
      btnRotateToggle.classList.toggle('active', isRotated);
      btnRotateToggle.textContent = isRotated ? '📱 VERT' : '📺 HORIZ';
      cameraX = 0;
      cameraY = 0;
      applyCameraTransform();
      vibrate(25);

      // When entering horizontal mode, expand full screen over the search bar!
      if (isRotated && !userExitedFullscreen) {
        requestFullscreenSafe();
      }
    });
  }

  // Zoom Toggle Button (Cycles FIT -> ZOOM/FILL -> CLOSE -> FIT)
  if (btnZoomToggle) {
    btnZoomToggle.addEventListener('click', () => {
      const isLandscape = radarCanvas.width >= radarCanvas.height;
      if (userZoom <= 1.05) {
        // Step 1: In landscape, fill width; in portrait, zoom 1.6x
        userZoom = isLandscape ? Math.min(2.0, (radarCanvas.width / WORLD_W) / ((radarCanvas.height / WORLD_H) * 0.98) || 1.55) : 1.6;
        if (playerSnapshot && playerSnapshot.nodes) {
          const myNode = playerSnapshot.nodes.find(n => n.isMine) || playerSnapshot.nodes[0];
          if (myNode) centerCameraOn(myNode.x, myNode.y);
        }
      } else if (userZoom < 2.1) {
        // Step 2: Close tactical inspection view (2.4x)
        userZoom = 2.4;
        if (playerSnapshot && playerSnapshot.nodes) {
          const myNode = playerSnapshot.nodes.find(n => n.isMine) || playerSnapshot.nodes[0];
          if (myNode) centerCameraOn(myNode.x, myNode.y);
        }
      } else {
        // Step 3: Reset back to FIT
        userZoom = 1.0;
        cameraX = 0;
        cameraY = 0;
        applyCameraTransform();
      }
      updateZoomButtonLabel();
      vibrate(25);
    });
  }

  // Recenter / Base Jump Floating HUD Button
  if (btnRecenter) {
    btnRecenter.addEventListener('click', (e) => {
      e.stopPropagation();
      if (playerSnapshot && playerSnapshot.nodes) {
        const myNode = playerSnapshot.nodes.find(n => n.isMine) || playerSnapshot.nodes[0];
        if (myNode) {
          const dpr = activeDPR;
          const targetCamX = (WORLD_W / 2 - myNode.x) * renderScale / dpr;
          const targetCamY = (WORLD_H / 2 - myNode.y) * renderScale / dpr;
          const distFromBase = Math.hypot(cameraX - targetCamX, cameraY - targetCamY);

          // If already centered on myNode and zoomed in, reset to full FIT overview!
          if (distFromBase < 25 && userZoom > 1.05) {
            userZoom = 1.0;
            cameraX = 0;
            cameraY = 0;
            applyCameraTransform();
            updateZoomButtonLabel();
            vibrate(25);
            return;
          }

          centerCameraOn(myNode.x, myNode.y);
          updateZoomButtonLabel();
          vibrate(25);
          return;
        }
      }
      userZoom = 1.0;
      cameraX = 0;
      cameraY = 0;
      applyCameraTransform();
      updateZoomButtonLabel();
      vibrate(25);
    });
  }

  // Join Form Submit
  joinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    joinError.textContent = '';
    const roomCode = roomCodeInput.value.trim().toUpperCase();
    const playerName = playerNameInput.value.trim();

    if (!roomCode) {
      joinError.textContent = 'Enter room code';
      return;
    }

    socket.emit('geo:player:join', { roomCode, playerName, preferredColorId: selectedJoinColorId });
  });

  function syncSoundButton() {
    if (!btnSoundToggle || !window.geoAudio) return;
    btnSoundToggle.textContent = window.geoAudio.muted ? '🔇' : '🔊';
  }

  function playSfx(methodName) {
    try {
      if (window.geoAudio && !window.geoAudio.muted && typeof window.geoAudio[methodName] === 'function') {
        window.geoAudio[methodName]();
      }
    } catch (_) {}
  }

  if (btnSoundToggle) {
    btnSoundToggle.addEventListener('click', () => {
      if (!window.geoAudio) return;
      window.geoAudio.muted = !window.geoAudio.muted;
      syncSoundButton();
      vibrate(20);
    });
  }

  if (btnLobbyCopyCode) {
    btnLobbyCopyCode.addEventListener('click', async () => {
      if (!currentRoomCode) return;
      try {
        await navigator.clipboard.writeText(currentRoomCode);
        btnLobbyCopyCode.textContent = '✓';
        setTimeout(() => { btnLobbyCopyCode.textContent = 'Copy'; }, 1800);
      } catch {
        btnLobbyCopyCode.textContent = currentRoomCode;
      }
    });
  }

  if (btnLobbyCopyLink) {
    btnLobbyCopyLink.addEventListener('click', async () => {
      if (!hostJoinUrl) return;
      try {
        await navigator.clipboard.writeText(hostJoinUrl);
        btnLobbyCopyLink.textContent = '✓ Copied Link!';
        setTimeout(() => { btnLobbyCopyLink.textContent = '📋 Copy Invite Link'; }, 2000);
      } catch {
        if (lobbyQrWrap) lobbyQrWrap.style.display = 'flex';
        btnLobbyCopyLink.textContent = 'Link shown below';
        setTimeout(() => { btnLobbyCopyLink.textContent = '📋 Copy Invite Link'; }, 2000);
      }
    });
  }

  if (btnLobbyToggleQr) {
    btnLobbyToggleQr.addEventListener('click', () => {
      if (!lobbyQrWrap) return;
      const open = lobbyQrWrap.style.display === 'flex';
      lobbyQrWrap.style.display = open ? 'none' : 'flex';
    });
  }

  if (btnLobbyAddBot) {
    btnLobbyAddBot.addEventListener('click', () => {
      socket.emit('geo:host:add_bot');
      vibrate(25);
    });
  }

  if (btnLobbyStartGame) {
    btnLobbyStartGame.addEventListener('click', () => {
      socket.emit('geo:host:start_game');
      vibrate([30, 30]);
    });
  }

  if (btnLobbyLeave) {
    btnLobbyLeave.addEventListener('click', () => {
      socket.emit('geo:player:leave_room');
      window.location.href = '/';
    });
  }

  if (btnGoPlayAgain) {
    btnGoPlayAgain.addEventListener('click', () => {
      socket.emit('geo:host:restart_game');
      vibrate(30);
    });
  }

  if (btnGoReturnLobby) {
    btnGoReturnLobby.addEventListener('click', () => {
      socket.emit('geo:host:return_to_lobby');
      vibrate(25);
    });
  }

  if (btnGoMainMenu) {
    btnGoMainMenu.addEventListener('click', () => {
      socket.emit('geo:player:leave_room');
      window.location.href = '/';
    });
  }

  // Socket Events
  socket.on('geo:player:room_preview', (preview) => {
    joinRoomPreview = preview;
    const typedCode = (roomCodeInput?.value || '').trim().toUpperCase();

    if (joinRoomStatus) {
      if (!preview || !preview.found) {
        if (typedCode.length === 4) {
          joinRoomStatus.textContent = `Room ${typedCode} not found yet`;
          joinRoomStatus.style.color = '#f59e0b';
        } else {
          joinRoomStatus.textContent = 'Enter a room code to preview open colors';
          joinRoomStatus.style.color = '';
        }
      } else if (preview.state !== 'lobby') {
        joinRoomStatus.textContent = `⚠️ Room ${preview.roomCode} is currently in battle`;
        joinRoomStatus.style.color = '#ef4444';
      } else {
        joinRoomStatus.textContent = `✓ Room ${preview.roomCode} · ${preview.totalFactions}/${preview.maxPlayers} in Lobby`;
        joinRoomStatus.style.color = '#38bdf8';
      }
    }

    // If our currently selected join color was claimed by an earlier human player, switch to an open color
    if (preview && preview.found && preview.roomCode === typedCode) {
      const players = preview.players || [];
      const takenHumanColors = new Set(players.filter(p => !p.isAI && p.color).map(p => p.color.id));
      const allUsedColors = new Set(players.filter(p => p.color).map(p => p.color.id));
      const colors = window.GEO_CONSTANTS?.COLORS || [];

      if (selectedJoinColorId && takenHumanColors.has(selectedJoinColorId)) {
        const owner = players.find(p => !p.isAI && p.color && p.color.id === selectedJoinColorId);
        const replacement = colors.find(c => !allUsedColors.has(c.id)) || colors.find(c => !takenHumanColors.has(c.id));
        selectedJoinColorId = replacement ? replacement.id : null;
        if (joinColorStatus) {
          joinColorStatus.textContent = owner
            ? `${owner.color.name} is taken by ${owner.name}${replacement ? ` — switched to ${replacement.name}` : ''}`
            : 'That color was claimed — pick an available color';
          joinColorStatus.style.color = '#f59e0b';
        }
      } else if (!selectedJoinColorId) {
        const firstFree = colors.find(c => !allUsedColors.has(c.id)) || colors.find(c => !takenHumanColors.has(c.id));
        if (firstFree) {
          selectedJoinColorId = firstFree.id;
          if (joinColorStatus) {
            joinColorStatus.textContent = `Auto-selected: ${firstFree.name}`;
            joinColorStatus.style.color = firstFree.hex;
          }
        }
      }
    }

    renderJoinColorPalette();
  });

  socket.on('geo:player:joined_success', (data) => {
    myPlayerId = data.player.id;
    myPlayerColor = data.player.color;
    myPlayerName = data.player.name || '';
    currentRoomCode = data.roomCode;
    isRoomHost = Boolean(data.isHost);
    isSoloSession = Boolean(data.isSolo);
    hostJoinUrl = data.joinUrl || '';
    hostQrDataUrl = data.qrDataUrl || '';
    lastRosterPlayers = data.players || [data.player];

    if (window.geoAudio) {
      window.geoAudio.muted = !(isRoomHost || isSoloSession);
      syncSoundButton();
    }

    playerSnapshot = null; // Clean out any stale previous match snapshot
    clientUnits.clear();
    hasShownGlitchScreen = false;
    if (glitchOverlay) glitchOverlay.classList.remove('active');
    selectedNodeId = null;
    selectedPhantomAbility = null;
    isWallPrimed = false;
    isWallDragging = false;
    cachedConnections = [];
    cachedNodePolygons.clear();
    polygonPath2DCache.clear();
    polygonBoundsCache.clear();

    lobbyPlayerName.textContent = data.player.name;
    updatePlayerColorVisuals();
    renderLobbyColorPalette(lastRosterPlayers);
    renderLobbyRoster(lastRosterPlayers);
    updateHostLobbyControls();
    lobbyRoomDisplay.textContent = currentRoomCode;

    commanderName.textContent = data.player.name;

    if (data.player.team) {
      myTeam = data.player.team;
    }
    if (data.gameMode) {
      updateLobbyGameMode(data.gameMode);
    }

    if (data.difficulty) {
      updateLobbyDifficulty(data.difficulty);
    }
    if (data.mapPreset) {
      updateLobbyMapPreset(data.mapPreset);
    }

    setScreen(lobbyScreen);
    vibrate(30);
  });

  socket.on('geo:player:lobby_reset', (data) => {
    playerSnapshot = null;
    clientUnits.clear();
    floatingPopups = [];
    corridorFlashes = [];
    lastDeflectPopupByNode.clear();
    hasShownGlitchScreen = false;
    if (glitchOverlay) glitchOverlay.classList.remove('active');
    selectedNodeId = null;
    selectedPhantomAbility = null;
    isWallPrimed = false;
    isWallDragging = false;
    cachedConnections = [];
    cachedNodePolygons.clear();
    polygonPath2DCache.clear();
    polygonBoundsCache.clear();
    resetUIDirtyCheckCache();
    if (data && data.roomCode) currentRoomCode = data.roomCode;
    if (data && data.gameMode) updateLobbyGameMode(data.gameMode);
    if (data && data.difficulty) updateLobbyDifficulty(data.difficulty);
    if (data && data.mapPreset) updateLobbyMapPreset(data.mapPreset);
    if (data && data.players) {
      lastRosterPlayers = data.players;
      renderLobbyColorPalette(lastRosterPlayers);
      renderLobbyRoster(lastRosterPlayers);
    }
    isSoloSession = false; // If returning to lobby after solo, allow inviting/adjusting
    updateHostLobbyControls();
    setScreen(lobbyScreen);
    vibrate(30);
  });

  socket.on('geo:player:game_mode_changed', ({ gameMode }) => {
    updateLobbyGameMode(gameMode);
    renderLobbyRoster(lastRosterPlayers);
  });

  socket.on('geo:player:preset_changed', ({ preset, nodeCount }) => {
    updateLobbyMapPreset(preset, nodeCount);
  });

  socket.on('geo:player:roster_update', ({ players, gameMode }) => {
    if (gameMode) updateLobbyGameMode(gameMode);
    lastRosterPlayers = players || [];
    if (players && myPlayerId) {
      const me = players.find(p => p.id === myPlayerId);
      if (me && me.team) {
        myTeam = me.team;
        updateLobbyGameMode(currentGameMode);
      }
      if (me && me.color) {
        myPlayerColor = me.color;
        updatePlayerColorVisuals();
      }
    }
    renderLobbyColorPalette(lastRosterPlayers);
    renderLobbyRoster(lastRosterPlayers);
  });

  socket.on('geo:player:difficulty_changed', ({ difficulty }) => {
    updateLobbyDifficulty(difficulty);
  });

  socket.on('geo:player:error', ({ message }) => {
    joinError.textContent = message;
    vibrate([50, 50]);
  });

  // ===================================================
  // PROCEDURAL WEB AUDIO GLITCH SOUND FOR MOBILE
  // ===================================================
  let audioCtx = null;
  function playGlitchSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 0.12);
      osc.frequency.setValueAtTime(80, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.35);

      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.42);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + 0.45);
    } catch (e) {
      // Audio autoplay policy fallback
    }
  }

  function triggerEliminationGlitch() {
    if (!glitchOverlay) return;
    glitchOverlay.classList.add('active');
    playGlitchSound();
    vibrate([90, 50, 110, 50, 220]);
    selectionTip.textContent = '💀 CITADEL FALLEN! ROGUE PHANTOM PROTOCOL ACTIVATED!';
  }

  function dismissEliminationGlitch() {
    if (!glitchOverlay) return;
    glitchOverlay.classList.remove('active');
    vibrate([40, 20, 60]);
    selectionTip.textContent = '😈 ROGUE PHANTOM: Select an ability below, then tap target on map!';

    // Pulse the phantom tray to draw immediate focus to buttons
    if (phantomTray) {
      phantomTray.classList.add('glow-pulse');
      setTimeout(() => phantomTray.classList.remove('glow-pulse'), 4500);
    }
  }

  if (btnDismissGlitch) {
    btnDismissGlitch.addEventListener('click', dismissEliminationGlitch);
    btnDismissGlitch.addEventListener('touchstart', (e) => {
      e.preventDefault();
      dismissEliminationGlitch();
    }, { passive: false });
  }

  if (btnGlitchCloseX) {
    btnGlitchCloseX.addEventListener('click', dismissEliminationGlitch);
    btnGlitchCloseX.addEventListener('touchstart', (e) => {
      e.preventDefault();
      dismissEliminationGlitch();
    }, { passive: false });
  }

  if (glitchOverlay) {
    glitchOverlay.addEventListener('click', (e) => {
      if (e.target === glitchOverlay) dismissEliminationGlitch();
    });
  }

  socket.on('geo:game:started', (data = {}) => {
    try {
      hasShownGlitchScreen = false;
      playerSnapshot = null; // Clear old snapshot
      clientUnits.clear();
      floatingPopups = [];
      corridorFlashes = [];
      lastDeflectPopupByNode.clear();
      cachedConnections = [];
      connectionsPath2D = null;
      cachedNodePolygons.clear();
      polygonPath2DCache.clear();
      polygonBoundsCache.clear();
      if (glitchOverlay) glitchOverlay.classList.remove('active');
      selectedPhantomAbility = null;
      isWallPrimed = false;
      isWallDragging = false;
      selectedNodeId = null;
      resetUIDirtyCheckCache();
    } catch (e) {
      console.warn('[GeoPlay] Game start init warning:', e);
    }
    setScreen(battleScreen);
    handleMultiPassResize();
    vibrate([40, 60, 40]);
    const styleObj = (window.GEO_CONSTANTS?.MAP_STYLES || []).find(s => s.id === data?.mapStyle);
    if (selectionTip) {
      selectionTip.textContent = styleObj
        ? `🗺️ ${styleObj.badge} · 10s STARTING SHIELDS ACTIVE!`
        : '🌐 10s STARTING SHIELDS ACTIVE ON ALL CITADELS!';
    }
  });

  socket.on('geo:game:player_tick', (snap) => {
    // Drop snapshots from a previous or different room
    if (snap.roomCode && currentRoomCode && snap.roomCode !== currentRoomCode) {
      return;
    }
    if (snap.name) {
      myPlayerName = snap.name;
    }
    // If the client is currently in the lobby, ignore any stale ticks from a previous game
    if (currentActiveScreen === lobbyScreen && snap.state !== 'playing') {
      return;
    }

    // 1. Restore static geometry from mobile client cache (saves 90%+ bandwidth & eliminates GC pauses)
    if (snap.connections && snap.connections.length > 0) {
      cachedConnections = snap.connections;
      connectionsPath2D = new Path2D();
      snap.connections.forEach(c => {
        connectionsPath2D.moveTo(c.fromX, c.fromY);
        connectionsPath2D.lineTo(c.toX, c.toY);
      });
    } else if (cachedConnections.length > 0) {
      snap.connections = cachedConnections;
    }

    if (snap.nodes) {
      snap.nodes.forEach(n => {
        if (n.polygon && n.polygon.length > 0) {
          cachedNodePolygons.set(n.id, n.polygon);
          if (!polygonPath2DCache.has(n.id) && n.polygon.length >= 3) {
            const p2d = new Path2D();
            p2d.moveTo(n.polygon[0][0], n.polygon[0][1]);
            for (let i = 1; i < n.polygon.length; i++) {
              p2d.lineTo(n.polygon[i][0], n.polygon[i][1]);
            }
            p2d.closePath();
            polygonPath2DCache.set(n.id, p2d);
          }
        } else if (cachedNodePolygons.has(n.id)) {
          n.polygon = cachedNodePolygons.get(n.id);
        }
      });
    }

    playerSnapshot = snap;

    // 2. Synchronize Persistent Unit Tracker for 60/120fps motion interpolation
    if (snap.units) {
      const incomingIds = new Set();
      for (let i = 0; i < snap.units.length; i++) {
        const su = snap.units[i];
        incomingIds.add(su.id);
        const existing = clientUnits.get(su.id);
        if (!existing) {
          clientUnits.set(su.id, {
            id: su.id,
            color: su.color,
            x: su.x,
            y: su.y,
            targetX: su.x,
            targetY: su.y,
            vx: su.vx || 0,
            vy: su.vy || 0,
            dirX: su.dirX !== undefined ? su.dirX : (su.vx ? su.vx / Math.hypot(su.vx, su.vy || 0.001) : 1),
            dirY: su.dirY !== undefined ? su.dirY : (su.vy ? su.vy / Math.hypot(su.vx || 0.001, su.vy) : 0)
          });
        } else {
          existing.targetX = su.x;
          existing.targetY = su.y;
          existing.vx = su.vx || 0;
          existing.vy = su.vy || 0;
          if (su.dirX !== undefined) existing.dirX = su.dirX;
          if (su.dirY !== undefined) existing.dirY = su.dirY;
          existing.color = su.color;
          // Guard against extreme desync: snap if drifted > 60px
          const distSq = (existing.x - su.x) ** 2 + (existing.y - su.y) ** 2;
          if (distSq > 3600) {
            existing.x = su.x;
            existing.y = su.y;
          }
        }
      }
      for (const id of clientUnits.keys()) {
        if (!incomingIds.has(id)) {
          clientUnits.delete(id);
        }
      }
    } else {
      clientUnits.clear();
    }

    updateUIFromSnapshot();

  function spawnFloatingPopup(x, y, text, color = '#ffffff', size = 20) {
    if (floatingPopups.length >= 40) floatingPopups.shift();
    floatingPopups.push({
      x,
      y,
      text,
      color,
      size,
      vy: -50,
      life: 1.2,
      maxLife: 1.2
    });
  }

  function findLargestOwnedRadarNode(ownerId) {
    if (!playerSnapshot || !playerSnapshot.nodes || !ownerId) return null;
    let best = null;
    for (const n of playerSnapshot.nodes) {
      if (n.owner === ownerId && (!best || n.garrison > best.garrison)) {
        best = n;
      }
    }
    return best;
  }

  function spawnAttackCorridorJuice(ev) {
    if (ev.sourceX === undefined || ev.targetX === undefined) return;
    if (corridorFlashes.length >= 34) corridorFlashes.shift();
    corridorFlashes.push({
      x1: ev.sourceX,
      y1: ev.sourceY,
      x2: ev.targetX,
      y2: ev.targetY,
      color: ev.color || '#00f0ff',
      life: 1.0,
      maxLife: 1.0
    });
    shockwaves.push({
      x: ev.sourceX,
      y: ev.sourceY,
      radius: 18,
      maxRadius: 60,
      color: ev.color || '#00f0ff',
      alpha: 0.65,
      life: 0.45
    });
  }

    // Process server events (clashes & captures & phantom strikes)
    if (snap.events && snap.events.length > 0) {
      snap.events.forEach(ev => {
        if (ev.type === 'clash') {
          spawnClashParticles(ev.x, ev.y, ev.color1, ev.color2);
          playSfx('playClash');
        } else if (ev.type === 'node_captured') {
          spawnCaptureShockwave(ev.x, ev.y, ev.color);
          spawnScorchMark(ev.x, ev.y, 42, ev.color);
          spawnFloatingPopup(ev.x, ev.y - 38, 'CAPTURED!', ev.color || '#00f0ff', 22);
          screenShake = Math.max(screenShake, 8);
          playSfx('playCapture');
          if (ev.newOwner === myPlayerId) {
            vibrate([70, 40, 70]);
            selectionTip.textContent = `👑 CAPTURED ${ev.nodeName.toUpperCase()}!`;
          } else if (ev.oldOwner === myPlayerId) {
            vibrate([110]);
            selectionTip.textContent = `⚠️ LOST ${ev.nodeName.toUpperCase()}!`;
          }
        } else if (ev.type === 'attack_launched') {
          spawnAttackCorridorJuice(ev);
          if (ev.ownerId === myPlayerId) playSfx('playLaunch');
        } else if (ev.type === 'upgrade_unlocked') {
          const anchor = findLargestOwnedRadarNode(ev.factionId);
          if (anchor) {
            spawnFloatingPopup(anchor.x, anchor.y - 44, `⚡ ${ev.upgradeName.toUpperCase()} T${ev.level}`, ev.color || '#fbbf24', 19);
          }
          if (ev.factionId === myPlayerId) playSfx('playUpgrade');
        } else if (ev.type === 'blitz_activated') {
          const anchor = findLargestOwnedRadarNode(ev.factionId);
          if (anchor) {
            spawnFloatingPopup(anchor.x, anchor.y - 48, '🔥 3X OVERDRIVE!', '#ff2e63', 24);
          }
          playSfx('playBlitz');
        } else if (ev.type === 'orbital_detonation') {
          playSfx('playOrbitalBlast');
          spawnCaptureShockwave(ev.x, ev.y, ev.color || '#ff2e63');
          spawnCaptureShockwave(ev.x, ev.y, '#ffffff');
          spawnScorchMark(ev.x, ev.y, ev.blastRadius || 130, ev.color);
          screenShake = Math.max(screenShake, 24);
          screenFlash = 0.5;
          screenFlashColor = ev.color || '#ff2e63';
          vibrate([140, 80, 140]);
          if (ev.shieldAbsorbed && ev.nodeName) {
            spawnFloatingPopup(ev.x, ev.y - 42, '🛡️ SHIELD BROKEN!', '#00f0ff', 22);
            if (ev.oldOwner === myPlayerId) {
              selectionTip.textContent = `🛡️ YOUR FORCE FIELD ABSORBED ORBITAL LASER AT ${ev.nodeName.toUpperCase()}!`;
            } else {
              selectionTip.textContent = `🛡️ FORCE FIELD SHIELD BROKEN BY ORBITAL LASER AT ${ev.nodeName.toUpperCase()}!`;
            }
          } else if (ev.demolishedToNeutral && ev.nodeName) {
            spawnFloatingPopup(ev.x, ev.y - 42, '💥 WIPED OUT!', ev.color || '#ff2e63', 24);
            if (ev.oldOwner === myPlayerId) {
              selectionTip.textContent = `💥 YOUR SECTOR ${ev.nodeName.toUpperCase()} WAS WIPED OUT TO NEUTRAL!`;
            } else {
              selectionTip.textContent = `💥 ORBITAL LASER WIPED OUT ${ev.nodeName.toUpperCase()} TO NEUTRAL!`;
            }
          } else if (ev.nodeName) {
            spawnFloatingPopup(ev.x, ev.y - 42, `-${ev.damageDealt || 0}`, ev.color || '#ff2e63', 23);
            if (ev.oldOwner === myPlayerId) {
              selectionTip.textContent = `💥 YOUR SECTOR ${ev.nodeName.toUpperCase()} TOOK 75% DAMAGE (-${ev.damageDealt || 0} TROOPS)!`;
            } else {
              selectionTip.textContent = `💥 ORBITAL LASER HIT ${ev.nodeName.toUpperCase()} FOR 75% DAMAGE!`;
            }
          }
        } else if (ev.type === 'vortex_swallowed') {
          playSfx('playVortexSwallow');
          spawnClashParticles(ev.x, ev.y, ev.color || '#ffffff', '#a855f7');
        } else if (ev.type === 'phantom_rift_cast') {
          playSfx('playVortex');
        } else if (ev.type === 'orbital_targeted') {
          playSfx('playOrbitalTarget');
        } else if (ev.type === 'phantom_emp_cast') {
          playSfx('playEmp');
          spawnCaptureShockwave(ev.x, ev.y, '#00f0ff');
          spawnFloatingPopup(ev.x, ev.y - 38, '⚡ EMP LOCK!', '#00f0ff', 21);
          screenShake = Math.max(screenShake, 7);
        } else if (ev.type === 'phantom_force_field_cast') {
          playSfx('playShieldCast');
          spawnCaptureShockwave(ev.x, ev.y, '#00f0ff');
          spawnFloatingPopup(ev.x, ev.y - 38, '🌐 SHIELD 10s', '#00f0ff', 21);
          screenShake = Math.max(screenShake, 8);
          selectionTip.textContent = `🌐 10s FORCE FIELD DEPLOYED ON ${ev.nodeName.toUpperCase()}!`;
          vibrate([70, 30, 70]);
        } else if (ev.type === 'force_field_deflect') {
          playSfx('playShieldDeflect');
          spawnClashParticles(ev.x, ev.y, '#00f0ff', ev.unitColor || '#ffffff');
          const nowMs = Date.now();
          const key = ev.nodeId || 'deflect';
          if (nowMs - (lastDeflectPopupByNode.get(key) || 0) > 550) {
            lastDeflectPopupByNode.set(key, nowMs);
            spawnFloatingPopup(ev.x, ev.y - 20, 'BLOCKED!', '#00f0ff', 17);
          }
        } else if (ev.type === 'fire_rain_start') {
          playSfx('playFireRainStart');
          screenShake = Math.max(screenShake, 14);
          vibrate([60, 40, 60]);
          if (ev.factionId === myPlayerId) {
            selectionTip.textContent = '🔥 LOOK AT THE BIG SCREEN & DRAG YOUR FINGER TO RAIN FIRE!';
          } else {
            selectionTip.textContent = `🔥 INCOMING HELLFIRE MISSILE BARRAGE FROM ${ev.casterName.toUpperCase()}!`;
          }
        } else if (ev.type === 'fire_missile_detonation') {
          playSfx('playFireMissileHit');
          spawnCaptureShockwave(ev.x, ev.y, '#ff5722');
          spawnScorchMark(ev.x, ev.y, 28, '#ff5722');
          screenShake = Math.max(screenShake, 3);
        } else if (ev.type === 'node_neutralized') {
          playSfx('playCapture');
          spawnCaptureShockwave(ev.x, ev.y, '#94a3b8');
          spawnScorchMark(ev.x, ev.y, 45, '#ff5722');
          spawnFloatingPopup(ev.x, ev.y - 38, '🔥 NEUTRALIZED!', '#ff5722', 22);
          screenShake = Math.max(screenShake, 10);
          vibrate([90, 40, 90]);
          if (ev.oldOwner === myPlayerId) {
            selectionTip.textContent = `⚠️ YOUR SECTOR ${ev.nodeName.toUpperCase()} WAS REDUCED TO ZERO & TURNED NEUTRAL!`;
          } else if (ev.casterId === myPlayerId) {
            selectionTip.textContent = `🔥 HELLFIRE REDUCED ${ev.nodeName.toUpperCase()} TO NEUTRAL!`;
          }
        } else if (ev.type === 'fire_rain_end') {
          if (ev.factionId === myPlayerId) {
            selectionTip.textContent = '🛰️ HELLFIRE BARRAGE DEPLETED. ORBITAL LASER RECHARGING.';
          }
        } else if (ev.type === 'wall_deployed') {
          playSfx('playWallBuild');
          spawnCaptureShockwave(ev.x, ev.y, '#38bdf8');
          spawnFloatingPopup(ev.x, ev.y - 38, '🛡️ WALL +30', '#38bdf8', 20);
          selectionTip.textContent = `🛡️ 30 HP KINETIC WALL BUILT ON ${ev.nodeName.toUpperCase()}!`;
          vibrate([60, 30, 60]);
        } else if (ev.type === 'wall_hit') {
          playSfx('playWallHit');
          spawnClashParticles(ev.x, ev.y, '#38bdf8', ev.color || '#ffffff');
        } else if (ev.type === 'wall_breached') {
          playSfx('playWallBreach');
          spawnCaptureShockwave(ev.x, ev.y, '#ff2e63');
          spawnScorchMark(ev.x, ev.y, 45, '#ff2e63');
          spawnFloatingPopup(ev.x, ev.y - 34, '💥 BREACHED!', '#ff2e63', 22);
          screenShake = Math.max(screenShake, 14);
          screenFlash = 0.35;
          screenFlashColor = '#ff2e63';
          selectionTip.textContent = `💥 WALL BREACHED AT ${ev.nodeName.toUpperCase()}!`;
          vibrate([110, 50, 110]);
        } else if (ev.type === 'player_eliminated') {
          playSfx('playEliminated');
          if (ev.factionId === myPlayerId && !hasShownGlitchScreen) {
            hasShownGlitchScreen = true;
            triggerEliminationGlitch();
          }
        } else if (ev.type === 'hill_captured') {
          playSfx('playHillCaptured');
          spawnCaptureShockwave(ev.x || 1200, ev.y || 675, '#fbbf24');
          spawnScorchMark(ev.x || 1200, ev.y || 675, 55, '#fbbf24');
          spawnFloatingPopup(1200, 620, '👑 CORE SEIZED!', '#fbbf24', 24);
          screenShake = Math.max(screenShake, 12);
          if (ev.ownerId === myPlayerId) {
            vibrate([50, 70, 50]);
            selectionTip.textContent = `👑 YOU CAPTURED THE QUANTUM CORE! DEFEND IT!`;
          } else {
            vibrate(40);
            selectionTip.textContent = `👑 ${ev.ownerName ? ev.ownerName.toUpperCase() : 'ENEMY'} SEIZED THE QUANTUM CORE!`;
          }
        } else if (ev.type === 'hill_lost') {
          selectionTip.textContent = `⚠️ THE QUANTUM CORE IS CONTESTED / UNCLAIMED!`;
        }
      });
    }
  });

  socket.on('geo:host:disconnected', () => {
    clientUnits.clear();
    playerSnapshot = null;
    currentRoomCode = null;
    isRoomHost = false;
    isSoloSession = false;
    roomCodeInput.value = '';
    joinRoomPreview = null;
    if (joinRoomStatus) {
      joinRoomStatus.textContent = 'Enter a room code to preview open colors';
      joinRoomStatus.style.color = '';
    }
    renderJoinColorPalette();
    joinError.textContent = 'Host closed room or disconnected. Enter room code to join.';
    setScreen(joinScreen);
  });

  // Upgrade Clicks
  btnUpgProd.addEventListener('click', () => {
    socket.emit('geo:player:upgrade', { upgradeType: 'production' });
    vibrate(25);
  });

  btnUpgSpeed.addEventListener('click', () => {
    socket.emit('geo:player:upgrade', { upgradeType: 'speed' });
    vibrate(25);
  });

  if (btnUpgFort) {
    btnUpgFort.addEventListener('click', () => {
      socket.emit('geo:player:upgrade', { upgradeType: 'fortify' });
      vibrate(25);
    });
  }

  // Fortify Wall: Drag-and-drop onto sector OR tap to prime and tap sector (Cost: 150⚡, adds 30 HP Wall)
  if (btnDeployWall) {
    let wallDragStartX = 0;
    let wallDragStartY = 0;
    let wallMovedFar = false;

    const beginWallAction = (cx, cy) => {
      const energy = playerSnapshot ? (playerSnapshot.energy || 0) : 0;
      const cost = playerSnapshot?.wallCost || window.GEO_CONSTANTS?.WALL_ABILITY?.cost || 150;
      const cd = playerSnapshot?.wallCooldown || 0;
      if (cd > 0) {
        vibrate([30, 30]);
        selectionTip.textContent = `Wall construction on cooldown (${cd}s)!`;
        return;
      }
      if (energy < cost) {
        vibrate([30, 30]);
        selectionTip.textContent = `Need ${cost}⚡ to construct 30 HP Kinetic Wall!`;
        return;
      }
      isWallDragging = true;
      wallDragStartX = cx;
      wallDragStartY = cy;
      wallMovedFar = false;
      btnDeployWall.classList.add('active-drag');
      selectionTip.textContent = `🛡️ Drag onto an owned sector to build 30 HP Kinetic Wall (${cost}⚡)!`;
      vibrate(25);
    };

    const updateWallAction = (cx, cy) => {
      if (!isWallDragging) return;
      if (Math.hypot(cx - wallDragStartX, cy - wallDragStartY) > 10) {
        wallMovedFar = true;
      }
      touchWorldPos = screenToWorld(cx, cy);
      hoverTargetNode = findNodeAt(touchWorldPos.x, touchWorldPos.y);

      const cost = playerSnapshot?.wallCost || window.GEO_CONSTANTS?.WALL_ABILITY?.cost || 150;
      if (hoverTargetNode && (hoverTargetNode.isMine || hoverTargetNode.isAlly)) {
        if (playerSnapshot?.gameMode === 'koth' && (hoverTargetNode.isHill || hoverTargetNode.id === 'node_core_0')) {
          selectionTip.textContent = `❌ Cannot place walls on The Quantum Core in King of the Hill!`;
        } else {
          selectionTip.textContent = `Release over ${hoverTargetNode.name} to construct 30 HP Wall (${cost}⚡)!`;
        }
      } else {
        selectionTip.textContent = `Drag over an owned sector to build 30 HP Wall (${cost}⚡)!`;
      }
    };

    const completeWallAction = (cx, cy) => {
      if (!isWallDragging) return;
      isWallDragging = false;
      btnDeployWall.classList.remove('active-drag');

      const worldPos = screenToWorld(cx, cy);
      const target = findNodeAt(worldPos.x, worldPos.y);
      const cost = playerSnapshot?.wallCost || window.GEO_CONSTANTS?.WALL_ABILITY?.cost || 150;

      if (wallMovedFar && target && (target.isMine || target.isAlly)) {
        if (playerSnapshot?.gameMode === 'koth' && (target.isHill || target.id === 'node_core_0')) {
          vibrate([40, 40, 40]);
          selectionTip.textContent = `❌ CANNOT PLACE WALLS ON THE QUANTUM CORE!`;
          touchWorldPos = null;
          hoverTargetNode = null;
          return;
        }
        // Successful drag & drop deployment!
        socket.emit('geo:player:deploy_wall', { nodeId: target.id });
        vibrate([60, 30, 60]);
        selectionTip.textContent = `🛡️ 30 HP KINETIC WALL CONSTRUCTED ON ${target.name.toUpperCase()}!`;
      } else if (!wallMovedFar) {
        const cd = playerSnapshot?.wallCooldown || 0;
        if (cd > 0) {
          vibrate([30, 30]);
          selectionTip.textContent = `Wall construction on cooldown (${cd}s)!`;
          return;
        }
        // Stationary tap -> Toggle Primed Wall mode
        isWallPrimed = !isWallPrimed;
        btnDeployWall.classList.toggle('selected-ability', isWallPrimed);
        selectionTip.textContent = isWallPrimed
          ? `🛡️ WALL PRIMED! Tap any of your sectors to deploy 30 HP Wall (${cost}⚡)!`
          : 'Wall deployment canceled.';
        vibrate(25);
      }

      touchWorldPos = null;
      hoverTargetNode = null;
    };

    // Touch events for drag-and-drop
    btnDeployWall.addEventListener('touchstart', (e) => {
      if (!e.touches.length) return;
      beginWallAction(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (!isWallDragging || !e.touches.length) return;
      updateWallAction(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
      if (!isWallDragging) return;
      const t = (e.changedTouches && e.changedTouches[0]) || { clientX: wallDragStartX, clientY: wallDragStartY };
      completeWallAction(t.clientX, t.clientY);
    }, { passive: true });

    // Mouse events for drag-and-drop testing
    btnDeployWall.addEventListener('mousedown', (e) => {
      beginWallAction(e.clientX, e.clientY);
    });

    window.addEventListener('mousemove', (e) => {
      if (!isWallDragging) return;
      updateWallAction(e.clientX, e.clientY);
    });

    window.addEventListener('mouseup', (e) => {
      if (!isWallDragging) return;
      completeWallAction(e.clientX, e.clientY);
    });
  }

  btnBlitz.addEventListener('click', () => {
    socket.emit('geo:player:blitz');
    vibrate([50, 30, 50]);
  });

  // Eliminated Player: Rogue Phantom Saboteur Controls
  if (btnPhantomOverclock) {
    const handleOverclock = (e) => {
      if (e) e.preventDefault();
      socket.emit('geo:player:phantom_overclock');
      activeCooldownTipAbility = null;
      vibrate(20);
      selectionTip.textContent = '⚡ OVERCLOCK! +3 SPITE ENERGY!';
    };
    btnPhantomOverclock.addEventListener('click', handleOverclock);
    btnPhantomOverclock.addEventListener('touchstart', handleOverclock, { passive: false });
  }

  let activeCooldownTipAbility = null;

  function bindAbilityButton(btn, abilityType, cost, name, promptText) {
    if (!btn) return;
    let lastHandledTime = 0;
    const handler = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      const now = Date.now();
      if (now - lastHandledTime < 250) return;
      lastHandledTime = now;

      // Special Hellfire Barrage Trigger (Unlocked after 5 orbital strikes)
      if (abilityType === 'orbital') {
        const reqCasts = window.GEO_CONSTANTS?.PHANTOM_ABILITIES?.fireRain?.requiredOrbitalCasts || 5;
        const isFireRain = Boolean(playerSnapshot && (playerSnapshot.fireRainUnlocked || ((playerSnapshot.orbitalCastCount || 0) >= reqCasts)));
        if (isFireRain) {
          socket.emit('geo:player:phantom_fire_rain_start');
          vibrate([60, 40, 60]);
          selectedPhantomAbility = null;
          activeCooldownTipAbility = null;
          updatePhantomAbilityCardStyles();
          selectionTip.textContent = '🔥 LOOK AT THE BIG SCREEN & DRAG YOUR FINGER TO RAIN FIRE!';
          return;
        }
      }

      const spite = playerSnapshot ? (playerSnapshot.spite || 0) : 0;
      const cd = playerSnapshot?.phantomCooldowns?.[abilityType] || 0;
      if (cd > 0) {
        vibrate([30, 30]);
        activeCooldownTipAbility = abilityType;
        selectionTip.textContent = `${name} on cooldown (${Math.ceil(cd)}s)!`;
        return;
      }
      if (spite < cost) {
        vibrate([30, 30]);
        activeCooldownTipAbility = null;
        selectionTip.textContent = `Need ${cost}⚡ Spite for ${name}!`;
        return;
      }
      activeCooldownTipAbility = null;
      if (selectedPhantomAbility === abilityType) {
        selectedPhantomAbility = null;
        selectionTip.textContent = `Canceled ${name} targeting.`;
        vibrate(20);
      } else {
        selectedPhantomAbility = abilityType;
        selectionTip.textContent = promptText;
        vibrate([40, 30]);
      }
      updatePhantomAbilityCardStyles();
    };

    btn.addEventListener('click', handler);
    btn.addEventListener('touchstart', handler, { passive: false });
  }

  bindAbilityButton(btnPhantomEmp, 'emp', 40, 'EMP Lock', '⚡ EMP PRIMED! Tap any sector on the map to lockdown!');
  bindAbilityButton(btnPhantomRift, 'rift', 65, 'Quantum Vortex', '🌀 VORTEX PRIMED! Tap any corridor to open a black hole!');
  bindAbilityButton(btnPhantomOrbital, 'orbital', 110, 'Orbital Strike', '🛰️ ORBITAL STRIKE PRIMED! Tap target to deal 75% damage (or shatter active shield)!');
  bindAbilityButton(btnPhantomShield, 'shield', 50, 'Force Field', '🌐 FORCE FIELD PRIMED! Tap ANY sector on the map to place 10s barrier!');

  function updatePhantomAbilityCardStyles() {
    [btnPhantomEmp, btnPhantomRift, btnPhantomOrbital, btnPhantomShield].forEach(b => {
      if (b) b.classList.remove('selected-ability');
    });
    if (selectedPhantomAbility === 'emp' && btnPhantomEmp) btnPhantomEmp.classList.add('selected-ability');
    if (selectedPhantomAbility === 'rift' && btnPhantomRift) btnPhantomRift.classList.add('selected-ability');
    if (selectedPhantomAbility === 'orbital' && btnPhantomOrbital) btnPhantomOrbital.classList.add('selected-ability');
    if (selectedPhantomAbility === 'shield' && btnPhantomShield) btnPhantomShield.classList.add('selected-ability');
  }

  // Update UI Elements with DOM Dirty-Checking (Prevents style recalculations on every tick)
  let lastEnergy = -1;
  let lastStatsText = '';
  let lastProdState = '';
  let lastSpeedState = '';
  let lastFortState = '';
  let lastBlitzState = '';
  let lastSpite = -1;
  let lastEmpState = '';
  let lastRiftState = '';
  let lastOrbitalState = '';
  let lastShieldState = '';
  let lastWallState = '';

  function resetUIDirtyCheckCache() {
    try {
      lastEnergy = -1;
      lastStatsText = '';
      lastProdState = '';
      lastSpeedState = '';
      lastFortState = '';
      lastBlitzState = '';
      lastSpite = -1;
      lastEmpState = '';
      lastRiftState = '';
      lastOrbitalState = '';
      lastShieldState = '';
      lastWallState = '';
      if (myPlayerName && commanderName) {
        commanderName.textContent = myPlayerName;
        commanderName.style.color = '';
      }
      if (myPlayerColor && commanderColorDot) {
        commanderColorDot.style.background = myPlayerColor.hex;
        commanderColorDot.style.boxShadow = `0 0 10px ${myPlayerColor.glow}`;
      }
      if (commanderTray && !commanderTray.classList.contains('active')) commanderTray.classList.add('active');
      if (phantomTray && phantomTray.classList.contains('active')) phantomTray.classList.remove('active');
    } catch (err) {
      console.warn('[GeoPlay] Dirty check reset error:', err);
    }
  }

  function populateGameoverUI(snap) {
    const w = snap.winner;
    if (w) {
      const iWon = w.isTeam
        ? (w.members || []).some(m => m.id === myPlayerId)
        : (w.id === myPlayerId);
      if (gameoverIcon) gameoverIcon.textContent = iWon ? '🏆' : '🌌';
      if (gameoverTitle) gameoverTitle.textContent = iWon ? 'VICTORY ACHIEVED' : (w.title || 'CONQUEST COMPLETE');
      if (gameoverWinnerName) {
        gameoverWinnerName.textContent = `${w.name.toUpperCase()} WINS!`;
        gameoverWinnerName.style.color = w.color?.hex || '#00f0ff';
      }
      if (gameoverMsg) {
        if (w.reason === 'hill_supremacy') {
          gameoverMsg.textContent = 'Claimed The Quantum Core to 100 Hill Points!';
        } else if (isRoomHost) {
          gameoverMsg.textContent = iWon
            ? 'You conquered the geometric constellation!'
            : 'Match complete. Ready for a rematch or new settings?';
        } else {
          gameoverMsg.textContent = 'Waiting for host to start a rematch or return to lobby...';
        }
      }
      if (gameoverStatsGrid && w.stats) {
        gameoverStatsGrid.style.display = 'grid';
        if (goStatSectors) goStatSectors.textContent = String(w.stats.territoriesCaptured ?? 0);
        if (goStatTroops) goStatTroops.textContent = String(w.stats.troopsSpawned ?? 0);
        if (goStatClashes) goStatClashes.textContent = String(w.stats.troopsClashed ?? 0);
        if (goStatTime) {
          const secsTotal = w.gameTime || 0;
          const mins = Math.floor(secsTotal / 60);
          const secs = secsTotal % 60;
          goStatTime.textContent = `${mins}:${secs < 10 ? '0' + secs : secs}`;
        }
      }
      playSfx('playVictory');
    } else if (gameoverStatsGrid) {
      gameoverStatsGrid.style.display = 'none';
    }

    if (btnGoPlayAgain) btnGoPlayAgain.style.display = isRoomHost ? 'block' : 'none';
    if (btnGoReturnLobby) {
      btnGoReturnLobby.style.display = isRoomHost ? 'block' : 'none';
      btnGoReturnLobby.textContent = isSoloSession ? 'CUSTOMIZE / INVITE FRIENDS' : 'RETURN TO LOBBY';
    }
  }

  function updateUIFromSnapshot() {
    if (!playerSnapshot) return;

    if (playerSnapshot.state === 'game_over') {
      if (currentActiveScreen === battleScreen) {
        populateGameoverUI(playerSnapshot);
        setScreen(gameoverScreen);
      }
      return;
    }

    if (playerSnapshot.state === 'lobby') {
      setScreen(lobbyScreen);
      return;
    }

    // Auto-transition to battle screen if game is playing and client is on lobby screen
    if (playerSnapshot.state === 'playing' && currentActiveScreen === lobbyScreen) {
      setScreen(battleScreen);
      handleMultiPassResize();
    }

    // King of the Hill Objective Bar (Mobile)
    if (mobileKothBar) {
      if (playerSnapshot.gameMode === 'koth' && playerSnapshot.hillData) {
        mobileKothBar.style.display = 'flex';
        const hd = playerSnapshot.hillData;
        const isHolder = hd.currentOwner === myPlayerId;
        if (isHolder) {
          mobileKothStatus.textContent = '👑 YOU HOLD THE CORE! (+1/s)';
          mobileKothStatus.style.color = '#38bdf8';
        } else if (hd.currentOwner) {
          const leaderName = hd.leaderName || 'ENEMY';
          mobileKothStatus.textContent = `👑 HELD BY ${leaderName.toUpperCase()}`;
          mobileKothStatus.style.color = '#fbbf24';
        } else {
          mobileKothStatus.textContent = '👑 CORE UNCLAIMED - INVADE!';
          mobileKothStatus.style.color = '#94a3b8';
        }
        if (mobileKothScore) {
          mobileKothScore.textContent = `${hd.myScore} / ${hd.targetPoints}`;
        }
      } else {
        mobileKothBar.style.display = 'none';
      }
    }

    // ELIMINATED PLAYER PHANTOM OVERRIDE
    if (playerSnapshot.isEliminated) {
      if (!hasShownGlitchScreen) {
        hasShownGlitchScreen = true;
        triggerEliminationGlitch();
      }

      if (commanderTray && commanderTray.classList.contains('active')) commanderTray.classList.remove('active');
      if (phantomTray && !phantomTray.classList.contains('active')) phantomTray.classList.add('active');

      commanderName.textContent = 'ROGUE PHANTOM';
      commanderName.style.color = '#c084fc';
      empireStats.textContent = 'SABOTEUR PROTOCOL';

      const spite = playerSnapshot.spite || 0;
      if (spite !== lastSpite) {
        energyVal.textContent = Math.floor(spite);
        lastSpite = spite;
      }

      const cds = playerSnapshot.phantomCooldowns || {};

      // EMP
      const empKey = `${Math.ceil(cds.emp || 0)}_${spite >= 40}`;
      if (empKey !== lastEmpState) {
        lastEmpState = empKey;
        if (empCd) empCd.textContent = (cds.emp > 0) ? `${Math.ceil(cds.emp)}s` : 'Ready';
        if (btnPhantomEmp) {
          btnPhantomEmp.classList.toggle('cooldown', cds.emp > 0);
          btnPhantomEmp.classList.toggle('affordable', spite >= 40 && (!cds.emp || cds.emp <= 0));
        }
      }

      // Rift
      const riftKey = `${Math.ceil(cds.rift || 0)}_${spite >= 65}`;
      if (riftKey !== lastRiftState) {
        lastRiftState = riftKey;
        if (riftCd) riftCd.textContent = (cds.rift > 0) ? `${Math.ceil(cds.rift)}s` : 'Ready';
        if (btnPhantomRift) {
          btnPhantomRift.classList.toggle('cooldown', cds.rift > 0);
          btnPhantomRift.classList.toggle('affordable', spite >= 65 && (!cds.rift || cds.rift <= 0));
        }
      }

      // Orbital & Hellfire Barrage Super Weapon
      const reqCasts = window.GEO_CONSTANTS?.PHANTOM_ABILITIES?.fireRain?.requiredOrbitalCasts || 5;
      const isFireRainUnlocked = Boolean(playerSnapshot.fireRainUnlocked || ((playerSnapshot.orbitalCastCount || 0) >= reqCasts));
      const isFireRainActive = Boolean(playerSnapshot.fireRainActive);
      const fireRainTimerSec = isFireRainActive ? (playerSnapshot.fireRainTimer || 0).toFixed(1) : '';
      const orbitalKey = `${Math.ceil(cds.orbital || 0)}_${spite >= 110}_${isFireRainUnlocked}_${isFireRainActive}_${fireRainTimerSec}`;
      if (orbitalKey !== lastOrbitalState) {
        lastOrbitalState = orbitalKey;
        if (isFireRainUnlocked || isFireRainActive) {
          if (orbitalIcon) orbitalIcon.textContent = '🔥';
          if (orbitalName) orbitalName.textContent = 'HELLFIRE';
          if (orbitalCost) orbitalCost.textContent = 'SUPER!';
          if (orbitalCd) orbitalCd.textContent = isFireRainActive ? `${fireRainTimerSec}s` : 'READY!';
          if (btnPhantomOrbital) {
            btnPhantomOrbital.classList.add('fire-rain-ready');
            btnPhantomOrbital.classList.remove('cooldown');
            btnPhantomOrbital.classList.add('affordable');
          }
        } else {
          if (orbitalIcon) orbitalIcon.textContent = '🛰️';
          if (orbitalName) orbitalName.textContent = 'Orbital';
          if (orbitalCost) orbitalCost.textContent = '110⚡';
          if (orbitalCd) orbitalCd.textContent = (cds.orbital > 0) ? `${Math.ceil(cds.orbital)}s` : 'Ready';
          if (btnPhantomOrbital) {
            btnPhantomOrbital.classList.remove('fire-rain-ready');
            btnPhantomOrbital.classList.toggle('cooldown', cds.orbital > 0);
            btnPhantomOrbital.classList.toggle('affordable', spite >= 110 && (!cds.orbital || cds.orbital <= 0));
          }
        }
      }

      // Update Fire Rain Interactive Overlay Banner
      if (fireRainOverlay) {
        if (isFireRainActive) {
          if (fireRainOverlay.style.display !== 'block') fireRainOverlay.style.display = 'block';
          if (fireRainTimer) fireRainTimer.textContent = `${(playerSnapshot.fireRainTimer || 0).toFixed(1)}s`;
        } else {
          if (fireRainOverlay.style.display !== 'none') fireRainOverlay.style.display = 'none';
        }
      }

      // Shield (10-second Force Field)
      const shieldKey = `${Math.ceil(cds.shield || 0)}_${spite >= 50}`;
      if (shieldKey !== lastShieldState) {
        lastShieldState = shieldKey;
        if (shieldCd) shieldCd.textContent = (cds.shield > 0) ? `${Math.ceil(cds.shield)}s` : 'Ready';
        if (btnPhantomShield) {
          btnPhantomShield.classList.toggle('cooldown', cds.shield > 0);
          btnPhantomShield.classList.toggle('affordable', spite >= 50 && (!cds.shield || cds.shield <= 0));
        }
      }

      // Live Cooldown Banner Tip Updater for Eliminated Player (prevents tip banner from staying frozen)
      if (activeCooldownTipAbility) {
        const cdRem = cds[activeCooldownTipAbility] || 0;
        if (cdRem > 0) {
          const abilityNames = { emp: 'EMP Lock', rift: 'Quantum Vortex', orbital: 'Orbital Strike', shield: 'Force Field' };
          selectionTip.textContent = `${abilityNames[activeCooldownTipAbility] || 'Ability'} on cooldown (${Math.ceil(cdRem)}s)!`;
        } else {
          activeCooldownTipAbility = null;
          selectionTip.textContent = '😈 ROGUE PHANTOM: Select an ability below, then tap target on map!';
        }
      }

      updatePhantomAbilityCardStyles();
      return;
    }

    // NORMAL ACTIVE COMMANDER
    if (commanderTray && !commanderTray.classList.contains('active')) commanderTray.classList.add('active');
    if (phantomTray && phantomTray.classList.contains('active')) phantomTray.classList.remove('active');

    if (myPlayerName && commanderName.textContent !== myPlayerName) {
      commanderName.textContent = myPlayerName;
      commanderName.style.color = '';
    }

    const energy = playerSnapshot.energy || 0;
    if (energy !== lastEnergy) {
      energyVal.textContent = energy;
      lastEnergy = energy;
    }

    const currentStats = `${playerSnapshot.ownedCount} Sectors (${playerSnapshot.totalTroops} Troops)`;
    if (currentStats !== lastStatsText) {
      empireStats.textContent = currentStats;
      lastStatsText = currentStats;
    }

    const upg = playerSnapshot.upgrades || { production: 1, speed: 1, fortify: 1 };

    // 1. Production
    const prodTree = window.GEO_CONSTANTS.UPGRADES.production;
    const prodCurLvl = upg.production;
    const prodNextCost = prodCurLvl < prodTree.levels.length ? prodTree.levels[prodCurLvl].cost : 9999;
    const prodState = `${prodCurLvl}_${energy >= prodNextCost}`;
    if (prodState !== lastProdState) {
      lastProdState = prodState;
      if (prodCurLvl >= prodTree.levels.length) {
        prodLvl.textContent = 'MAX';
        prodCost.textContent = '---';
        btnUpgProd.classList.add('maxed');
        btnUpgProd.classList.remove('affordable');
      } else {
        prodLvl.textContent = `T${prodCurLvl + 1}`;
        prodCost.textContent = `${prodNextCost}⚡`;
        btnUpgProd.classList.remove('maxed');
        btnUpgProd.classList.toggle('affordable', energy >= prodNextCost);
      }
    }

    // 2. Speed
    const speedTree = window.GEO_CONSTANTS.UPGRADES.speed;
    const speedCurLvl = upg.speed;
    const speedNextCost = speedCurLvl < speedTree.levels.length ? speedTree.levels[speedCurLvl].cost : 9999;
    const speedState = `${speedCurLvl}_${energy >= speedNextCost}`;
    if (speedState !== lastSpeedState) {
      lastSpeedState = speedState;
      if (speedCurLvl >= speedTree.levels.length) {
        speedLvl.textContent = 'MAX';
        speedCost.textContent = '---';
        btnUpgSpeed.classList.add('maxed');
        btnUpgSpeed.classList.remove('affordable');
      } else {
        speedLvl.textContent = `T${speedCurLvl + 1}`;
        speedCost.textContent = `${speedNextCost}⚡`;
        btnUpgSpeed.classList.remove('maxed');
        btnUpgSpeed.classList.toggle('affordable', energy >= speedNextCost);
      }
    }

    // 3. Kinetic Wall Module (30 HP Barricade with Cooldown & Fixed Cost: 150⚡)
    const wallCostVal = playerSnapshot.wallCost || window.GEO_CONSTANTS?.WALL_ABILITY?.cost || 150;
    const wallCooldown = playerSnapshot.wallCooldown || 0;
    const wallState = `${energy >= wallCostVal}_${isWallPrimed}_${Math.ceil(wallCooldown)}_${wallCostVal}`;
    if (wallState !== lastWallState) {
      lastWallState = wallState;
      if (wallCost) {
        wallCost.textContent = `${wallCostVal}⚡`;
      }
      if (wallStatus) {
        if (wallCooldown > 0) {
          wallStatus.textContent = `${Math.ceil(wallCooldown)}s`;
        } else {
          wallStatus.textContent = 'Ready';
        }
      }
      if (btnDeployWall) {
        btnDeployWall.classList.toggle('cooldown', wallCooldown > 0);
        btnDeployWall.classList.toggle('affordable', energy >= wallCostVal && wallCooldown <= 0);
      }
    }

    // Optional legacy fortify button fallback
    if (btnUpgFort) {
      const fortTree = window.GEO_CONSTANTS.UPGRADES.fortify;
      const fortCurLvl = upg.fortify;
      const fortNextCost = fortCurLvl < fortTree.levels.length ? fortTree.levels[fortCurLvl].cost : 9999;
      const fortState = `${fortCurLvl}_${energy >= fortNextCost}`;
      if (fortState !== lastFortState) {
        lastFortState = fortState;
        if (fortCurLvl >= fortTree.levels.length) {
          if (fortLvl) fortLvl.textContent = 'MAX';
          if (fortCost) fortCost.textContent = '---';
          btnUpgFort.classList.add('maxed');
          btnUpgFort.classList.remove('affordable');
        } else {
          if (fortLvl) fortLvl.textContent = `T${fortCurLvl + 1}`;
          if (fortCost) fortCost.textContent = `${fortNextCost}⚡`;
          btnUpgFort.classList.remove('maxed');
          btnUpgFort.classList.toggle('affordable', energy >= fortNextCost);
        }
      }
    }

    // 4. Blitz Ability
    const blitzCostVal = window.GEO_CONSTANTS.BLITZ_ABILITY.cost;
    const blitzCooldown = playerSnapshot.blitzCooldown || 0;
    const blitzState = `${playerSnapshot.blitzActive}_${blitzCooldown}_${energy >= blitzCostVal}`;
    if (blitzState !== lastBlitzState) {
      lastBlitzState = blitzState;
      if (playerSnapshot.blitzActive) {
        blitzStatus.textContent = 'ACTIVE!';
        blitzCost.textContent = '🔥';
        btnBlitz.classList.add('active-blitz');
        btnBlitz.classList.remove('affordable');
      } else if (blitzCooldown > 0) {
        blitzStatus.textContent = `${blitzCooldown}s`;
        blitzCost.textContent = 'WAIT';
        btnBlitz.classList.add('cooldown');
        btnBlitz.classList.remove('affordable');
      } else {
        blitzStatus.textContent = '3x Boost';
        blitzCost.textContent = `${blitzCostVal}⚡`;
        btnBlitz.classList.remove('cooldown', 'active-blitz');
        btnBlitz.classList.toggle('affordable', energy >= blitzCostVal);
      }
    }
  }

  // ===================================================
  // COORDINATE TRANSFORMS (Handles Standard & Rotated 90°)
  // ===================================================
  function screenToWorld(clientX, clientY) {
    const rect = radarCanvas.getBoundingClientRect();
    const px = (clientX - rect.left) * activeDPR;
    const py = (clientY - rect.top) * activeDPR;

    if (isRotated) {
      // Inverse rotation of +90° around center
      const dx = px - radarOffsetX;
      const dy = py - radarOffsetY;
      const rx = dy;
      const ry = -dx;
      return {
        x: rx / renderScale + WORLD_W / 2,
        y: ry / renderScale + WORLD_H / 2
      };
    } else {
      return {
        x: (px - radarOffsetX) / renderScale,
        y: (py - radarOffsetY) / renderScale
      };
    }
  }

  // Direct check if touch/click is specifically on the node structure (circle / citadel)
  function findNodeDirect(worldX, worldY) {
    if (!playerSnapshot || !playerSnapshot.nodes) return null;
    let closestNode = null;
    let minDist = Infinity;
    for (const node of playerSnapshot.nodes) {
      const d = Math.hypot(node.x - worldX, node.y - worldY);
      // Node visual circle radius is ~node.radius * 1.35. Allow comfortable finger touch target.
      const hitRadius = Math.max(node.radius * 1.45, 52 / Math.max(renderScale, 0.45));
      if (d <= hitRadius && d < minDist) {
        minDist = d;
        closestNode = node;
      }
    }
    return closestNode;
  }

  // Find node at touch coordinates (checks direct hit, then Voronoi polygon, then proximity fallback)
  function findNodeAt(worldX, worldY) {
    if (!playerSnapshot || !playerSnapshot.nodes) return null;

    // 1. Direct hit on node circle
    const direct = findNodeDirect(worldX, worldY);
    if (direct) return direct;

    // 2. Check Voronoi territory polygon containment (fast bounding box reject)
    for (const node of playerSnapshot.nodes) {
      if (node.polygon && pointInPolygon({ x: worldX, y: worldY }, node.polygon, node.id)) {
        return node;
      }
    }

    // 3. Proximity fallback to closest node
    let closestNode = null;
    let minDist = Infinity;
    for (const node of playerSnapshot.nodes) {
      const d = Math.hypot(node.x - worldX, node.y - worldY);
      if (d < minDist && d < 220) {
        minDist = d;
        closestNode = node;
      }
    }

    return closestNode;
  }

  // ===================================================
  // DRAG-AND-DROP, MULTI-TOUCH ZOOM & PAN INTERACTION
  // ===================================================
  let touchStartClientX = 0;
  let touchStartClientY = 0;
  let isTouchMoved = false;

  radarCanvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    tryAutoFullscreenInHorizontal();
    if (!e.touches.length) return;

    // Handle 2-finger pinch zoom and pan
    if (e.touches.length >= 2) {
      isPinching = true;
      isDragging = false;
      dragSourceNode = null;
      hoverTargetNode = null;
      touchWorldPos = null;
      isPanning = false;

      const t0 = e.touches[0];
      const t1 = e.touches[1];
      pinchStartDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      pinchStartZoom = userZoom;
      pinchStartMidX = (t0.clientX + t1.clientX) / 2;
      pinchStartMidY = (t0.clientY + t1.clientY) / 2;
      pinchStartCamX = cameraX;
      pinchStartCamY = cameraY;
      return;
    }

    if (e.touches.length === 1) {
      isPinching = false;
      const touch = e.touches[0];
      touchStartClientX = touch.clientX;
      touchStartClientY = touch.clientY;
      isTouchMoved = false;
      isPanning = false;

      const worldPos = screenToWorld(touch.clientX, touch.clientY);

      // 0. If Hellfire Barrage ("Fire Rain") is actively raining, drag paints fire stream!
      if (playerSnapshot && playerSnapshot.fireRainActive) {
        touchWorldPos = worldPos;
        socket.emit('geo:player:phantom_fire_rain_paint', { x: worldPos.x, y: worldPos.y });
        vibrate(25);
        return;
      }

      // 1. If Phantom ability is selected, prepare for immediate tap target!
      if (selectedPhantomAbility) {
        isDragging = false;
        touchWorldPos = worldPos;
        hoverTargetNode = findNodeAt(worldPos.x, worldPos.y);
        return;
      }

      // 2. Normal interactions
      const touchedDirectNode = findNodeDirect(worldPos.x, worldPos.y);
      const canControl = touchedDirectNode && (touchedDirectNode.isMine || (touchedDirectNode.isAlly && currentGameMode === 'teams'));
      if (canControl) {
        isDragging = true;
        dragSourceNode = touchedDirectNode;
        touchWorldPos = worldPos;
        hoverTargetNode = null;
        vibrate(25);
        selectionTip.textContent = `Dragging from ${touchedDirectNode.name}... Drop on target!`;
      } else {
        // Touch landed outside node structure -> record pan anchor!
        isDragging = false;
        dragSourceNode = null;
        panStartX = touch.clientX - cameraX;
        panStartY = touch.clientY - cameraY;
      }
    }
  }, { passive: false });

  radarCanvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!e.touches.length) return;

    // 2-finger pinch zoom + pan
    if (e.touches.length >= 2 && isPinching) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const currentDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (pinchStartDist > 10) {
        const scaleFactor = currentDist / pinchStartDist;
        userZoom = Math.max(0.85, Math.min(3.5, pinchStartZoom * scaleFactor));
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        cameraX = pinchStartCamX + (midX - pinchStartMidX);
        cameraY = pinchStartCamY + (midY - pinchStartMidY);
        applyCameraTransform();
        updateZoomButtonLabel();
      }
      return;
    }

    if (e.touches.length === 1 && !isPinching) {
      const touch = e.touches[0];
      const distMoved = Math.hypot(touch.clientX - touchStartClientX, touch.clientY - touchStartClientY);
      if (distMoved > 6) {
        isTouchMoved = true;
      }

      // If Hellfire Barrage is active, dragging finger paints the missile storm target!
      if (playerSnapshot && playerSnapshot.fireRainActive) {
        touchWorldPos = screenToWorld(touch.clientX, touch.clientY);
        socket.emit('geo:player:phantom_fire_rain_paint', { x: touchWorldPos.x, y: touchWorldPos.y });
        return;
      }

      // If phantom ability is active, moving finger updates targeting reticle!
      if (selectedPhantomAbility) {
        touchWorldPos = screenToWorld(touch.clientX, touch.clientY);
        hoverTargetNode = findNodeAt(touchWorldPos.x, touchWorldPos.y);
        emitAimUpdate();
        return;
      }

      if (isDragging) {
        touchWorldPos = screenToWorld(touch.clientX, touch.clientY);
        const newHoverNode = findNodeAt(touchWorldPos.x, touchWorldPos.y);
        emitAimUpdate();

        if (newHoverNode !== hoverTargetNode) {
          hoverTargetNode = newHoverNode;
          if (dragSourceNode) {
            if (hoverTargetNode && hoverTargetNode.id !== dragSourceNode.id) {
              if (hoverTargetNode.isAlly) {
                selectionTip.textContent = `Release to REINFORCE ally ${hoverTargetNode.name}!`;
              } else {
                selectionTip.textContent = `Release to attack ${hoverTargetNode.name}!`;
              }
            }
          }
        }
      } else if (isTouchMoved) {
        isPanning = true;
        cameraX = touch.clientX - panStartX;
        cameraY = touch.clientY - panStartY;
        applyCameraTransform();
      }
    }
  }, { passive: false });

  let lastTapTime = 0;
  let lastTapClientX = 0;
  let lastTapClientY = 0;

  function handleDoubleTap(worldX, worldY) {
    const isLandscape = radarCanvas.width >= radarCanvas.height;
    const tappedNode = findNodeAt(worldX, worldY);

    if (userZoom <= 1.05) {
      // Step into focused tactical zoom
      const fillZoom = isLandscape
        ? Math.min(2.0, (radarCanvas.width / WORLD_W) / ((radarCanvas.height / WORLD_H) * 0.98) || 1.6)
        : 1.7;
      userZoom = fillZoom;
      if (tappedNode) {
        centerCameraOn(tappedNode.x, tappedNode.y);
      } else {
        centerCameraOn(worldX, worldY);
      }
    } else {
      // Reset back to complete battlefield overview FIT
      userZoom = 1.0;
      cameraX = 0;
      cameraY = 0;
      applyCameraTransform();
    }
    updateZoomButtonLabel();
    updateRecenterButtonVisibility();
    vibrate(35);
  }

  radarCanvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    emitAimCancel();
    if (playerSnapshot && playerSnapshot.fireRainActive) {
      return;
    }
    if (isPinching) {
      if (!e.touches || e.touches.length < 2) {
        isPinching = false;
      }
      return;
    }

    const touch = (e.changedTouches && e.changedTouches[0]) || { clientX: touchStartClientX, clientY: touchStartClientY };
    const worldPos = screenToWorld(touch.clientX, touch.clientY);

    // 1. PHANTOM ABILITY TRIGGER (Fires on tap/release!)
    if (selectedPhantomAbility) {
      handleNodeTap(worldPos.x, worldPos.y);
      isDragging = false;
      isPanning = false;
      touchWorldPos = null;
      hoverTargetNode = null;
      return;
    }

    // 2. SINGLE SECTOR DRAG ATTACK
    if (dragSourceNode && touchWorldPos && isTouchMoved) {
      const targetNode = findNodeAt(touchWorldPos.x, touchWorldPos.y);
      if (targetNode && targetNode.id !== dragSourceNode.id) {
        socket.emit('geo:player:attack', {
          sourceId: dragSourceNode.id,
          targetId: targetNode.id,
          fraction: 1.0
        });
        vibrate([40, 25, 40]);
        selectionTip.textContent = `🚀 Dispatched troops to ${targetNode.name}!`;
        dragSourceNode = null;
        hoverTargetNode = null;
        touchWorldPos = null;
        selectedNodeId = null;
        isDragging = false;
        isPanning = false;
        return;
      }
    }

    // 4. TAP & DOUBLE-TAP ACTIONS (when user tapped stationary without panning or dragging)
    if (!isTouchMoved && !isPanning) {
      const now = Date.now();
      const tapDist = Math.hypot(touch.clientX - lastTapClientX, touch.clientY - lastTapClientY);
      const isDoubleTap = (now - lastTapTime < 320 && tapDist < 35);
      lastTapTime = now;
      lastTapClientX = touch.clientX;
      lastTapClientY = touch.clientY;

      if (isDoubleTap && !selectedPhantomAbility && !isWallPrimed) {
        handleDoubleTap(worldPos.x, worldPos.y);
        isDragging = false;
        dragSourceNode = null;
        hoverTargetNode = null;
        touchWorldPos = null;
        isPanning = false;
        return;
      }

      handleNodeTap(worldPos.x, worldPos.y);
    }

    isDragging = false;
    dragSourceNode = null;
    hoverTargetNode = null;
    touchWorldPos = null;
    isPanning = false;
  }, { passive: false });

  // Mouse fallbacks for desktop testing
  let mouseStartClientX = 0;
  let mouseStartClientY = 0;
  let isMouseMoved = false;
  let mouseDown = false;
  let isMouseRightClick = false;

  radarCanvas.addEventListener('mousedown', (e) => {
    const worldPos = screenToWorld(e.clientX, e.clientY);
    mouseDown = true;
    mouseStartClientX = e.clientX;
    mouseStartClientY = e.clientY;
    isMouseMoved = false;
    isPanning = false;
    isMouseRightClick = (e.button === 2);

    if (isMouseRightClick) {
      panStartX = e.clientX - cameraX;
      panStartY = e.clientY - cameraY;
      return;
    }

    if (playerSnapshot && playerSnapshot.fireRainActive) {
      touchWorldPos = worldPos;
      socket.emit('geo:player:phantom_fire_rain_paint', { x: worldPos.x, y: worldPos.y });
      return;
    }

    if (selectedPhantomAbility) {
      isDragging = false;
      touchWorldPos = worldPos;
      hoverTargetNode = findNodeAt(worldPos.x, worldPos.y);
      return;
    }

    const directNode = findNodeDirect(worldPos.x, worldPos.y);
    const canControl = directNode && (directNode.isMine || (directNode.isAlly && currentGameMode === 'teams'));
    if (canControl) {
      isDragging = true;
      dragSourceNode = directNode;
      touchWorldPos = worldPos;
      hoverTargetNode = null;
    } else {
      panStartX = e.clientX - cameraX;
      panStartY = e.clientY - cameraY;
    }
  });

  radarCanvas.addEventListener('mousemove', (e) => {
    if (!mouseDown) return;
    const distMoved = Math.hypot(e.clientX - mouseStartClientX, e.clientY - mouseStartClientY);
    if (distMoved > 5) isMouseMoved = true;

    if (isMouseRightClick) {
      isPanning = true;
      cameraX = e.clientX - panStartX;
      cameraY = e.clientY - panStartY;
      applyCameraTransform();
      return;
    }

    if (playerSnapshot && playerSnapshot.fireRainActive) {
      touchWorldPos = screenToWorld(e.clientX, e.clientY);
      socket.emit('geo:player:phantom_fire_rain_paint', { x: touchWorldPos.x, y: touchWorldPos.y });
      return;
    }

    if (selectedPhantomAbility) {
      touchWorldPos = screenToWorld(e.clientX, e.clientY);
      hoverTargetNode = findNodeAt(touchWorldPos.x, touchWorldPos.y);
      emitAimUpdate();
      return;
    }

    if (isDragging) {
      touchWorldPos = screenToWorld(e.clientX, e.clientY);
      hoverTargetNode = findNodeAt(touchWorldPos.x, touchWorldPos.y);
      emitAimUpdate();
    } else if (isMouseMoved) {
      isPanning = true;
      cameraX = e.clientX - panStartX;
      cameraY = e.clientY - panStartY;
      applyCameraTransform();
    }
  });

  radarCanvas.addEventListener('mouseup', (e) => {
    if (!mouseDown) return;
    mouseDown = false;
    emitAimCancel();
    if (playerSnapshot && playerSnapshot.fireRainActive) {
      return;
    }
    if (isMouseRightClick) {
      isMouseRightClick = false;
      return;
    }
    const worldPos = screenToWorld(e.clientX, e.clientY);

    if (selectedPhantomAbility) {
      handleNodeTap(worldPos.x, worldPos.y);
      isDragging = false;
      isPanning = false;
      touchWorldPos = null;
      hoverTargetNode = null;
      return;
    }

    if (dragSourceNode && touchWorldPos && isMouseMoved) {
      const targetNode = findNodeAt(touchWorldPos.x, touchWorldPos.y);
      if (targetNode && targetNode.id !== dragSourceNode.id) {
        socket.emit('geo:player:attack', {
          sourceId: dragSourceNode.id,
          targetId: targetNode.id,
          fraction: 1.0
        });
        vibrate([40, 25, 40]);
        selectionTip.textContent = `🚀 Dispatched troops to ${targetNode.name}!`;
        dragSourceNode = null;
        hoverTargetNode = null;
        touchWorldPos = null;
        selectedNodeId = null;
        isDragging = false;
        isPanning = false;
        return;
      }
    }

    if (!isMouseMoved && !isPanning) {
      handleNodeTap(worldPos.x, worldPos.y);
    }

    isDragging = false;
    dragSourceNode = null;
    hoverTargetNode = null;
    touchWorldPos = null;
    isPanning = false;
  });

  radarCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

  radarCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomDelta = e.deltaY < 0 ? 1.15 : 0.87;
    userZoom = Math.max(0.85, Math.min(3.5, userZoom * zoomDelta));
    applyCameraTransform();
    updateZoomButtonLabel();
  }, { passive: false });

  radarCanvas.addEventListener('dblclick', (e) => {
    const worldPos = screenToWorld(e.clientX, e.clientY);
    handleDoubleTap(worldPos.x, worldPos.y);
  });

  // Handle Tap Interaction
  function handleNodeTap(worldX, worldY) {
    const tappedNode = findNodeAt(worldX, worldY);

    // PHANTOM SABOTEUR TAP ACTIONS
    if (playerSnapshot && playerSnapshot.isEliminated) {
      if (selectedPhantomAbility === 'emp') {
        if (tappedNode) {
          if (playerSnapshot?.gameMode === 'koth' && (tappedNode.isHill || tappedNode.id === 'node_core_0')) {
            selectionTip.textContent = '❌ Cannot place EMP Lockdown on The Quantum Core!';
            vibrate([40, 40, 40]);
            return;
          }
          if (playerSnapshot?.gameMode === 'teams' && (tappedNode.isMine || tappedNode.isAlly)) {
            selectionTip.textContent = '❌ Cannot EMP an allied sector in Team Conquest!';
            vibrate([40, 40, 40]);
            return;
          }
          socket.emit('geo:player:phantom_emp', { targetNodeId: tappedNode.id });
          activeCooldownTipAbility = null;
          vibrate([60, 40, 60]);
          selectionTip.textContent = `⚡ EMP LOCKDOWN SENT TO ${tappedNode.name}!`;
          selectedPhantomAbility = null;
          updatePhantomAbilityCardStyles();
        } else {
          selectionTip.textContent = 'Tap an enemy or neutral sector to EMP lock!';
          vibrate([30, 30]);
        }
        return;
      } else if (selectedPhantomAbility === 'rift') {
        if (playerSnapshot?.gameMode === 'koth') {
          const hillNode = playerSnapshot?.nodes?.find(n => n.isHill || n.id === 'node_core_0');
          if (hillNode && Math.hypot(worldX - hillNode.x, worldY - hillNode.y) <= (hillNode.radius + 30)) {
            selectionTip.textContent = '❌ Cannot place Quantum Vortex on The Quantum Core!';
            vibrate([40, 40, 40]);
            return;
          }
        }
        socket.emit('geo:player:phantom_rift', { x: Math.round(worldX), y: Math.round(worldY) });
        activeCooldownTipAbility = null;
        vibrate([60, 40, 60]);
        selectionTip.textContent = '🌀 QUANTUM VORTEX OPENED!';
        selectedPhantomAbility = null;
        updatePhantomAbilityCardStyles();
        return;
      } else if (selectedPhantomAbility === 'orbital') {
        if (tappedNode && playerSnapshot?.gameMode === 'teams' && (tappedNode.isMine || tappedNode.isAlly)) {
          selectionTip.textContent = '❌ Cannot target an allied sector with Orbital Strike!';
          vibrate([40, 40, 40]);
          return;
        }
        socket.emit('geo:player:phantom_orbital', {
          x: Math.round(worldX),
          y: Math.round(worldY),
          targetNodeId: tappedNode ? tappedNode.id : null
        });
        activeCooldownTipAbility = null;
        vibrate([90, 50, 90]);
        selectionTip.textContent = `🛰️ ORBITAL STRIKE CALLED IN!`;
        selectedPhantomAbility = null;
        updatePhantomAbilityCardStyles();
        return;
      } else if (selectedPhantomAbility === 'shield') {
        if (tappedNode) {
          if (playerSnapshot?.gameMode === 'koth' && (tappedNode.isHill || tappedNode.id === 'node_core_0')) {
            selectionTip.textContent = '❌ Cannot place Force Fields on The Quantum Core!';
            vibrate([40, 40, 40]);
            return;
          }
          if (tappedNode.owner && playerSnapshot?.nodes) {
            const ownerSectors = playerSnapshot.nodes.filter(n => n.owner === tappedNode.owner).length;
            const isTeamLast = (playerSnapshot?.gameMode === 'teams' && tappedNode.ownerTeam)
              ? playerSnapshot.nodes.filter(n => n.ownerTeam === tappedNode.ownerTeam).length <= 1
              : false;
            if (ownerSectors <= 1 || isTeamLast) {
              selectionTip.textContent = "❌ Cannot place Force Field on a player's last remaining sector!";
              vibrate([40, 40, 40]);
              return;
            }
          }
          socket.emit('geo:player:phantom_shield', {
            x: Math.round(worldX),
            y: Math.round(worldY),
            targetNodeId: tappedNode.id
          });
          activeCooldownTipAbility = null;
          vibrate([70, 40, 70]);
          selectionTip.textContent = `🌐 10-SECOND FORCE FIELD DEPLOYED ON ${tappedNode.name.toUpperCase()}!`;
          selectedPhantomAbility = null;
          updatePhantomAbilityCardStyles();
        } else {
          selectionTip.textContent = 'Tap any sector on the map to deploy 10s Force Field!';
          vibrate([30, 30]);
        }
        return;
      } else {
        // Tapped map without selecting ability first
        vibrate(20);
        selectionTip.textContent = '⚡ Select an ability below (EMP, Vortex, Orbital, Shield) then tap target!';
        return;
      }
    }

    // ACTIVE COMMANDER PRIMED WALL DEPLOYMENT
    if (isWallPrimed) {
      if (tappedNode && (tappedNode.isMine || tappedNode.isAlly)) {
        if (playerSnapshot?.gameMode === 'koth' && (tappedNode.isHill || tappedNode.id === 'node_core_0')) {
          selectionTip.textContent = '❌ Cannot place Kinetic Walls on The Quantum Core in King of the Hill!';
          vibrate([40, 40, 40]);
          return;
        }
        const energy = playerSnapshot ? (playerSnapshot.energy || 0) : 0;
        const cost = playerSnapshot?.wallCost || window.GEO_CONSTANTS?.WALL_ABILITY?.cost || 150;
        const cd = playerSnapshot?.wallCooldown || 0;
        if (cd > 0) {
          selectionTip.textContent = `Wall construction on cooldown (${cd}s)!`;
          vibrate([30, 30]);
          return;
        }
        if (energy >= cost) {
          socket.emit('geo:player:deploy_wall', { nodeId: tappedNode.id });
          vibrate([60, 30, 60]);
          selectionTip.textContent = `🛡️ 30 HP KINETIC WALL CONSTRUCTED ON ${tappedNode.name.toUpperCase()}!`;
          isWallPrimed = false;
          if (btnDeployWall) btnDeployWall.classList.remove('selected-ability');
          return;
        } else {
          selectionTip.textContent = `Need ${cost}⚡ to construct wall!`;
          vibrate([30, 30]);
          return;
        }
      } else {
        selectionTip.textContent = 'Tap an owned or allied sector to deploy the wall!';
        vibrate([30, 30]);
        return;
      }
    }

    if (!tappedNode) {
      selectedNodeId = null;
      selectionTip.textContent = 'Drag from your territory → release on target!';
      return;
    }

    if (!selectedNodeId) {
      const canControl = tappedNode.isMine || (tappedNode.isAlly && currentGameMode === 'teams');
      if (canControl) {
        selectedNodeId = tappedNode.id;
        vibrate(25);
        selectionTip.textContent = `Selected ${tappedNode.name}! Tap destination to attack!`;
      } else {
        selectionTip.textContent = currentGameMode === 'teams' ? 'Must select one of your TEAM sectors first!' : 'Must select one of YOUR territories first!';
        vibrate([30, 30]);
      }
    } else {
      if (tappedNode.id === selectedNodeId) {
        selectedNodeId = null;
        selectionTip.textContent = 'Deselected territory.';
        vibrate(20);
      } else {
        socket.emit('geo:player:attack', {
          sourceId: selectedNodeId,
          targetId: tappedNode.id,
          fraction: 1.0
        });
        vibrate([40, 25, 40]);
        selectionTip.textContent = `🚀 Dispatched troops to ${tappedNode.name}!`;
        selectedNodeId = null;
      }
    }
  }

  // ===================================================
  // PARTICLES & SHOCKWAVES
  // ===================================================
  function spawnClashParticles(x, y, color1, color2) {
    if (particles.length > 45) return; // Cap particle load on mobile devices
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 100;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * 3 + 2,
        color: Math.random() > 0.5 ? color1 : color2,
        life: 0.3 + Math.random() * 0.2,
        maxLife: 0.5
      });
    }
  }

  function spawnCaptureShockwave(x, y, color) {
    shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: 120,
      color: color,
      alpha: 1.0
    });
  }

  // ===================================================
  // TACTICAL STARFIELD, CYBER GRID & SCORCH MARKS (60FPS)
  // ===================================================
  // 1. Drifting deep space stardust particles (zero runtime GC allocation)
  const starfield = [];
  for (let i = 0; i < 50; i++) {
    starfield.push({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      size: 1 + Math.random() * 1.5,
      speed: 6 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2
    });
  }

  // 2. Single-pass pre-compiled Path2D tactical cyber grid
  let tacticalGridPath2D = null;
  function getTacticalGridPath() {
    if (!tacticalGridPath2D) {
      tacticalGridPath2D = new Path2D();
      const gridSize = 150;
      for (let x = 0; x <= WORLD_W; x += gridSize) {
        tacticalGridPath2D.moveTo(x, 0);
        tacticalGridPath2D.lineTo(x, WORLD_H);
      }
      for (let y = 0; y <= WORLD_H; y += gridSize) {
        tacticalGridPath2D.moveTo(0, y);
        tacticalGridPath2D.lineTo(WORLD_W, y);
      }
      for (let x = gridSize; x < WORLD_W; x += gridSize * 2) {
        for (let y = gridSize; y < WORLD_H; y += gridSize * 2) {
          tacticalGridPath2D.moveTo(x - 5, y);
          tacticalGridPath2D.lineTo(x + 5, y);
          tacticalGridPath2D.moveTo(x, y - 5);
          tacticalGridPath2D.lineTo(x, y + 5);
        }
      }
    }
    return tacticalGridPath2D;
  }

  function drawGeometricGrid(dt) {
    // 2A. Single GPU draw call for the tactical cyber-grid lines & crosshairs
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.04)';
    ctx.lineWidth = 1;
    ctx.stroke(getTacticalGridPath());

    // 2B. Single-pass batched drifting stardust particles
    ctx.fillStyle = 'rgba(165, 243, 252, 0.35)';
    ctx.beginPath();
    for (let i = 0; i < starfield.length; i++) {
      const s = starfield[i];
      s.x += s.speed * dt;
      if (s.x > WORLD_W) s.x = 0;
      ctx.rect(s.x, s.y, s.size, s.size);
    }
    ctx.fill();
  }

  // 3. Lingering Ground Scorch Marks (Crater impacts & fallen sector residue)
  const scorchMarks = [];
  function spawnScorchMark(x, y, radius, color) {
    scorchMarks.push({
      x,
      y,
      radius: Math.max(radius || 48, 36),
      color: color || '#ff2e63',
      life: 5.5,
      maxLife: 5.5
    });
    if (scorchMarks.length > 20) scorchMarks.shift();
  }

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
      ctx.fillStyle = `rgba(8, 12, 22, ${alpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2);
      ctx.fill();

      // Inner glowing molten core
      ctx.fillStyle = getCachedRgba(sm.color || '#ff2e63', alpha * 0.35);
      ctx.beginPath();
      ctx.arc(sm.x, sm.y, sm.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 4. Fast Citadel Polygon Generator (Octagon, Hexagon, Pentagon, Circle)
  function drawNodePolygon(shape, cx, cy, radius) {
    if (shape === 'circle') {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      return;
    }
    let sides = 6;
    if (shape === 'octagon') sides = 8;
    else if (shape === 'hexagon') sides = 6;
    else if (shape === 'pentagon') sides = 5;

    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // 5. Impact Camera Trauma & Screen Flash
  let screenShake = 0;
  let screenFlash = 0;
  let screenFlashColor = '#ffffff';

  // ===================================================
  // 60FPS RADAR RENDERING
  // ===================================================
  let pulseAngle = 0;
  let lastFrameTime = performance.now();

  function renderRadar(now) {
    const dt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    pulseAngle += dt * 3.5;

    // Decay Screen Shake
    if (screenShake > 0) {
      screenShake -= dt * 25;
      if (screenShake < 0) screenShake = 0;
    }

    // Decay Screen Flash
    if (screenFlash > 0) {
      screenFlash -= dt * 3.5;
      if (screenFlash < 0) screenFlash = 0;
    }

    // Fast opaque background fill (bypasses browser alpha compositor)
    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, 0, radarCanvas.width, radarCanvas.height);

    ctx.save();

    // Apply Screen Shake
    if (screenShake > 0) {
      const shakeX = (Math.random() - 0.5) * screenShake;
      const shakeY = (Math.random() - 0.5) * screenShake;
      ctx.translate(shakeX, shakeY);
    }

    // Apply Viewport Coordinates
    if (isRotated) {
      ctx.translate(radarOffsetX, radarOffsetY);
      ctx.rotate(Math.PI / 2);
      ctx.scale(renderScale, renderScale);
      ctx.translate(-WORLD_W / 2, -WORLD_H / 2);
    } else {
      ctx.translate(radarOffsetX, radarOffsetY);
      ctx.scale(renderScale, renderScale);
    }

    // 0A. Draw Tactical Starfield & Cyber Grid
    drawGeometricGrid(dt);

    // 0B. Draw Lingering Ground Scorch Marks
    drawScorchMarks(dt);

    if (playerSnapshot) {
      // Client-side dead-reckoning + exponential target convergence for liquid 60/120fps motion
      if (dt > 0 && dt < 0.1) {
        const lerpFactor = Math.min(1.0, dt * 14);
        for (const cu of clientUnits.values()) {
          cu.x += cu.vx * dt;
          cu.y += cu.vy * dt;
          cu.x += (cu.targetX - cu.x) * lerpFactor;
          cu.y += (cu.targetY - cu.y) * lerpFactor;
        }
      }

      // 1. Draw Territory Regions (Pre-compiled Path2D polygons)
      drawTerritoryRegions(playerSnapshot.nodes);

      // 1B. Draw Sector Area Walls (Separating sector between all other sectors, line by line)
      drawSectorWalls(playerSnapshot.nodes);

      // 2. Draw Corridor Connections (Single GPU draw call)
      drawConnections(playerSnapshot.connections);
      drawCorridorFlashes(dt);

      // 3. Draw Moving Troops on Client (Single-pass color batched chevrons, 0 save/restore churn)
      drawTroops(clientUnits);

      // 4. Draw Central Sector Nodes & Bold Garrison Readouts (Zero matrix stack churn, batched text)
      drawNodes(playerSnapshot.nodes);

      // 5. Draw Phantom Hazards (Vortices, EMPs, Orbital Strikes, Force Fields, Hellfire Missiles)
      drawQuantumVortices(playerSnapshot.vortices);
      drawEmpLockdowns(playerSnapshot.empEffects);
      drawOrbitalStrikes(playerSnapshot.orbitalStrikes);
      drawForceFields(playerSnapshot.forceFields);
      drawFireMissiles(playerSnapshot.fireMissiles);

      // 6. Draw Dynamic Drag Lines (Handles both ALL multi-beam and Single drag)
      drawDragInteraction();

      // 6B. Draw Active Phantom Aiming Reticle (EMP, Vortex, Orbital)
      drawPhantomTargetingReticle();

      // 6C. Draw Active Hellfire Fire Rain Drag Reticle
      drawFireRainReticle();

      // 7. Draw Shockwaves, Particles & Floating Combat Popups
      drawShockwaves(dt);
      drawParticles(dt);
      drawFloatingPopups(dt);
    }

    // 8. Impact Flash Overlay
    if (screenFlash > 0) {
      ctx.fillStyle = screenFlashColor;
      ctx.globalAlpha = Math.min(0.35, screenFlash * 0.35);
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.globalAlpha = 1.0;
    }

    ctx.restore();
    requestAnimationFrame(renderRadar);
  }

  // Draw Territory Regions using Pre-compiled Path2D & Cached Color Strings
  function drawTerritoryRegions(nodes) {
    if (!nodes) return;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const p2d = polygonPath2DCache.get(node.id);
      if (!p2d) continue;

      const isMine = node.isMine;
      const isNeutral = !node.owner;
      const colorHex = isMine ? (myPlayerColor?.hex || '#00f0ff') : (node.color?.hex || '#64748b');
      const isHovered = hoverTargetNode && hoverTargetNode.id === node.id;
      const isDragSource = dragSourceNode && dragSourceNode.id === node.id;

      // Territory Fill using pre-cached RGBA strings
      if (isDragSource) {
        ctx.fillStyle = getCachedRgba(colorHex, 0.42);
      } else if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      } else if (isMine) {
        ctx.fillStyle = getCachedRgba(colorHex, 0.28);
      } else if (isNeutral) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
      } else {
        ctx.fillStyle = getCachedRgba(colorHex, 0.22);
      }
      ctx.fill(p2d);

      // Territory Border
      const isTeamMode = currentGameMode === 'teams';
      const teamId = node.ownerTeam;
      const isRedTeam = teamId === 'team_red' || teamId === 'team_omega';
      const isBlueTeam = teamId === 'team_blue' || teamId === 'team_alpha';
      const teamHex = isRedTeam ? '#ff1744' : (isBlueTeam ? '#2979ff' : null);
      const borderHex = (!isNeutral && isTeamMode && teamHex) ? teamHex : colorHex;

      if (isHovered) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
      } else if (isDragSource) {
        ctx.strokeStyle = borderHex;
        ctx.lineWidth = 4;
      } else if (isMine) {
        ctx.strokeStyle = getCachedRgba(borderHex, 0.95);
        ctx.lineWidth = 3.5;
      } else if (isNeutral) {
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
        ctx.lineWidth = 2;
      } else {
        ctx.strokeStyle = getCachedRgba(borderHex, 0.85);
        ctx.lineWidth = 3;
      }
      ctx.stroke(p2d);

      // Energetic dash shimmer along territory border (matching Big Screen)
      if (!isNeutral) {
        ctx.strokeStyle = isMine ? 'rgba(255, 255, 255, 0.45)' : getCachedRgba(borderHex, 0.45);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([12, 10]);
        ctx.lineDashOffset = -pulseAngle * 18;
        ctx.stroke(p2d);
        ctx.setLineDash([]);
      }
    }
  }

  // Draw Sector Area Walls (Separating this sector between all other sectors)
  // Each line is a separate entity; if one wall falls, the rest still defend!
  function drawSectorWalls(nodes) {
    if (!nodes) return;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!node.walls || node.walls.length === 0) continue;

      for (let j = 0; j < node.walls.length; j++) {
        const w = node.walls[j];
        const midX = (w.x1 + w.x2) / 2;
        const midY = (w.y1 + w.y2) / 2;

        if (w.hp > 0) {
          // Standing defensive wall line separating sectors
          ctx.save();
          const hpRatio = w.hp / (w.maxHp || 30);
          let wallColor = '#00f0ff';
          if (hpRatio <= 0.3) wallColor = '#ff2e63';
          else if (hpRatio <= 0.6) wallColor = '#fbbf24';

          ctx.strokeStyle = wallColor;
          ctx.lineWidth = 4.5;
          ctx.setLineDash([14, 8]);
          ctx.lineDashOffset = -pulseAngle * 12;

          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Wall Line HP pill badge at midpoint of boundary
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
          ctx.strokeStyle = wallColor;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(midX, midY, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = `900 ${Math.max(10, 9 / renderScale)}px Orbitron, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(w.hp, midX, midY + 1);

          ctx.restore();
        } else {
          // Breached / Fallen wall line: show open breach warning marker
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 46, 99, 0.35)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 8]);
          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#ff2e63';
          ctx.font = `900 ${Math.max(9, 8 / renderScale)}px Orbitron, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('BREACH', midX, midY);
          ctx.restore();
        }
      }
    }
  }

  // Draw Corridor Lines (Single GPU batch draw call via connectionsPath2D + traveling data pulses)
  function drawConnections(connections) {
    if (connectionsPath2D) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.stroke(connectionsPath2D);
    }
    // High-performance batched traveling photon pulses
    if (connections && connections.length > 0) {
      ctx.fillStyle = 'rgba(0, 240, 255, 0.4)';
      ctx.beginPath();
      for (let i = 0; i < connections.length; i++) {
        const c = connections[i];
        const dist = c.distance || Math.hypot(c.toX - c.fromX, c.toY - c.fromY);
        if (dist > 0) {
          const offset = (pulseAngle * 120 + i * 43) % dist;
          const t = offset / dist;
          const px = c.fromX + (c.toX - c.fromX) * t;
          const py = c.fromY + (c.toY - c.fromY) * t;
          ctx.rect(px - 1.5, py - 1.5, 3, 3);
        }
      }
      ctx.fill();
    }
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
      ctx.lineWidth = 3.5;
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
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Draw Moving Troops on Mobile Client using ultra-fast single-pass color batching
  // Eliminates 1,000+ save/restore and matrix transformation calls per frame
  function drawTroops(units) {
    if (!units) return;
    const unitList = units instanceof Map ? Array.from(units.values()) : units;
    if (unitList.length === 0) return;

    // Group units by color for single-pass batch rendering
    const colorBatches = new Map();
    for (let i = 0; i < unitList.length; i++) {
      const u = unitList[i];
      let batch = colorBatches.get(u.color);
      if (!batch) {
        batch = [];
        colorBatches.set(u.color, batch);
      }
      batch.push(u);
    }

    // 0. Draw photon engine exhaust wake comet plumes batched by faction color
    for (const [color, batch] of colorBatches.entries()) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      for (let i = 0; i < batch.length; i++) {
        const u = batch[i];
        let cos = u.dirX;
        let sin = u.dirY;
        if (cos === undefined || sin === undefined || (cos === 0 && sin === 0)) {
          if (u.vx !== undefined && u.vy !== undefined && (u.vx !== 0 || u.vy !== 0)) {
            const mag = Math.hypot(u.vx, u.vy);
            cos = u.vx / mag;
            sin = u.vy / mag;
          } else {
            cos = 1;
            sin = 0;
          }
        }
        const x = u.x;
        const y = u.y;

        // Comet exhaust plume extending behind unit
        ctx.moveTo(x - 16 * cos, y - 16 * sin);
        ctx.lineTo(x - 4 * cos + 4 * sin, y - 4 * sin - 4 * cos);
        ctx.lineTo(x - 2 * cos, y - 2 * sin);
        ctx.lineTo(x - 4 * cos - 4 * sin, y - 4 * sin + 4 * cos);
        ctx.closePath();
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 1. Draw sleek photon interceptor arrow hulls batched by faction color
    for (const [color, batch] of colorBatches.entries()) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < batch.length; i++) {
        const u = batch[i];
        let cos = u.dirX;
        let sin = u.dirY;
        if (cos === undefined || sin === undefined || (cos === 0 && sin === 0)) {
          if (u.vx !== undefined && u.vy !== undefined && (u.vx !== 0 || u.vy !== 0)) {
            const mag = Math.hypot(u.vx, u.vy);
            cos = u.vx / mag;
            sin = u.vy / mag;
          } else {
            cos = 1;
            sin = 0;
          }
        }
        const x = u.x;
        const y = u.y;

        // Photon interceptor hull transformed by (cos, sin) without matrix stack churn
        ctx.moveTo(x + 9 * cos, y + 9 * sin);
        ctx.lineTo(x - 7 * cos + 7 * sin, y - 7 * sin - 7 * cos);
        ctx.lineTo(x - 3 * cos, y - 3 * sin);
        ctx.lineTo(x - 7 * cos - 7 * sin, y - 7 * sin + 7 * cos);
        ctx.closePath();
      }
      ctx.fill();
    }

    // 2. Draw white-hot engine spark cores in a single batch
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < unitList.length; i++) {
      const u = unitList[i];
      ctx.rect(u.x - 1.2, u.y - 1.2, 2.4, 2.4);
    }
    ctx.fill();
  }

  // Draw Sector Nodes with Zero Context Save/Restore Overhead & Batched Font Passes
  function drawNodes(nodes) {
    if (!nodes || nodes.length === 0) return;

    // 1. Draw citadel geometry, reticles, beacons & rings directly at (node.x, node.y)
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const isMine = node.isMine;
      const isSelected = node.id === selectedNodeId;
      const isNeutral = !node.owner;
      const colorHex = isMine ? (myPlayerColor?.hex || '#00f0ff') : (node.color?.hex || '#64748b');
      const visualRadius = Math.max(node.radius * 1.25, 22 / renderScale);
      const isBlitzActive = Boolean(isMine && playerSnapshot && playerSnapshot.blitzActive);

      // Expanding Heartbeat Beacon Pulse (for claimed sectors)
      if (!isNeutral) {
        const pulseR = (pulseAngle * 18) % (visualRadius * 1.5);
        const pulseAlpha = Math.max(0, 1.0 - (pulseR / (visualRadius * 1.5))) * 0.35;
        ctx.strokeStyle = hexToRgba(colorHex, pulseAlpha);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Dual Counter-Rotating Tactical Reticles on EVERY citadel
      // Outer Clockwise Reticle Ring
      ctx.strokeStyle = isBlitzActive ? '#ff2e63' : hexToRgba(colorHex, isNeutral ? 0.45 : 0.75);
      ctx.lineWidth = 1.8;
      ctx.setLineDash([10, 12]);
      ctx.lineDashOffset = -pulseAngle * (isNeutral ? 6 : 14);
      ctx.beginPath();
      ctx.arc(node.x, node.y, visualRadius + 12, 0, Math.PI * 2);
      ctx.stroke();

      // Inner Counter-Clockwise Reticle Ticks
      ctx.strokeStyle = isNeutral ? 'rgba(148, 163, 184, 0.3)' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 14]);
      ctx.lineDashOffset = pulseAngle * (isNeutral ? 8 : 18);
      ctx.beginPath();
      ctx.arc(node.x, node.y, visualRadius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // King of the Hill Celestial Golden Halo & Rune Rings (KOTH mode only)
      if (node.isHill && playerSnapshot && playerSnapshot.gameMode === 'koth') {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 12]);
        ctx.lineDashOffset = pulseAngle * 20;
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 8]);
        ctx.lineDashOffset = -pulseAngle * 14;
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Tap Selection Ring
      if (isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 16 + Math.sin(pulseAngle) * 3, 0, Math.PI * 2);
        ctx.stroke();

        // Outer selection tech notches
        ctx.strokeStyle = colorHex;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 14]);
        ctx.lineDashOffset = -pulseAngle * 12;
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Base Geometric Citadel Polygon (Octagon, Hexagon, Pentagon, Circle)
      drawNodePolygon(node.shape || 'circle', node.x, node.y, visualRadius);
      ctx.fillStyle = isNeutral ? 'rgba(30, 41, 59, 0.94)' : 'rgba(11, 17, 30, 0.96)';
      ctx.fill();

      // Neon Faction Border (or Team Blue/Red outline in team battle)
      const isTeamMode = currentGameMode === 'teams';
      const teamId = node.ownerTeam;
      const isRedTeam = teamId === 'team_red' || teamId === 'team_omega';
      const isBlueTeam = teamId === 'team_blue' || teamId === 'team_alpha';
      const teamHex = isRedTeam ? '#ff1744' : (isBlueTeam ? '#2979ff' : null);
      const outlineHex = (!isNeutral && isTeamMode && teamHex) ? teamHex : colorHex;

      ctx.strokeStyle = isBlitzActive ? '#ff2e63' : (isNeutral ? '#475569' : outlineHex);
      ctx.lineWidth = 4.0;
      ctx.stroke();

      // Inner Dark Core / Tech Ring (enhanced visually by Spawn Rate Tier 2-5)
      const prodLevel = node.prodLevel || 1;
      ctx.strokeStyle = hexToRgba(colorHex, prodLevel >= 3 ? 0.6 : 0.35);
      ctx.lineWidth = prodLevel >= 3 ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.arc(node.x, node.y, visualRadius * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      if (!isNeutral && prodLevel >= 2) {
        ctx.strokeStyle = hexToRgba(outlineHex, 0.78);
        ctx.lineWidth = prodLevel >= 4 ? 2.8 : 2.0;
        ctx.setLineDash(prodLevel >= 4 ? [12, 8] : [8, 12]);
        ctx.lineDashOffset = -pulseAngle * (10 + prodLevel * 4);
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const pipCount = Math.min(4, prodLevel - 1);
        const pipRadius = visualRadius + 11;
        for (let t = 0; t < pipCount; t++) {
          const ang = -Math.PI / 2 + (t - (pipCount - 1) / 2) * 0.30;
          const px = node.x + Math.cos(ang) * pipRadius;
          const py = node.y + Math.sin(ang) * pipRadius;
          ctx.fillStyle = prodLevel >= 5 ? '#ffffff' : outlineHex;
          ctx.beginPath();
          ctx.moveTo(px, py - 4);
          ctx.lineTo(px + 4, py);
          ctx.lineTo(px, py + 4);
          ctx.lineTo(px - 4, py);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Overdrive Flame Corona on Blitz
      if (isBlitzActive) {
        ctx.strokeStyle = '#ff2e63';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -pulseAngle * 25;
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Teammate Allied Indicator
      if (node.isAlly) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 30 HP Kinetic Barricade Wall Ring
      if (node.wallHp && node.wallHp > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 6]);
        ctx.lineDashOffset = -pulseAngle * 12;
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Drag / Primed Wall Blueprint Preview on hovered sector
      if ((isWallDragging || isWallPrimed) && hoverTargetNode && hoverTargetNode.id === node.id && (node.isMine || node.isAlly)) {
        const isBlockedHill = Boolean(playerSnapshot?.gameMode === 'koth' && (node.isHill || node.id === 'node_core_0'));
        ctx.strokeStyle = isBlockedHill ? '#ef4444' : '#00f0ff';
        ctx.lineWidth = 4.5;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = pulseAngle * 15;
        ctx.beginPath();
        ctx.arc(node.x, node.y, visualRadius + 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 2. High-Contrast Garrison Text (Set font ONCE for entire map)
    const garrisonFontSize = Math.round(Math.max(22, 18 / renderScale));
    ctx.font = `900 ${garrisonFontSize}px Orbitron, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';

    for (let i = 0; i < nodes.length; i++) {
      ctx.fillText(nodes[i].garrison, nodes[i].x, nodes[i].y + 1);
    }

    // 2B. Wall HP Badges
    const wallBadgeFontSize = Math.round(Math.max(12, 10 / renderScale));
    ctx.font = `900 ${wallBadgeFontSize}px Orbitron, sans-serif`;
    ctx.fillStyle = '#38bdf8';

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.wallHp && node.wallHp > 0) {
        const visualRadius = Math.max(node.radius * 1.25, 22 / renderScale);
        ctx.fillText(`🛡️ ${node.wallHp} HP`, node.x, node.y - visualRadius - 10);
      }
    }

    // 2C. King of the Hill Crown Icon (KOTH mode only)
    const crownFontSize = Math.round(Math.max(18, 14 / renderScale));
    ctx.font = `900 ${crownFontSize}px "Plus Jakarta Sans", sans-serif`;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.isHill && playerSnapshot && playerSnapshot.gameMode === 'koth') {
        const visualRadius = Math.max(node.radius * 1.25, 22 / renderScale);
        const crownOffset = (node.wallHp && node.wallHp > 0) ? 26 : 14;
        ctx.fillText('👑', node.x, node.y - visualRadius - crownOffset);
      }
    }

    // 3. Sector Names with sleek semi-transparent HUD badge pills (Set font ONCE for entire map)
    const nameFontSize = Math.round(Math.max(11, 9 / renderScale));
    ctx.font = `700 ${nameFontSize}px Rajdhani, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const isMine = node.isMine;
      const isNeutral = !node.owner;
      const colorHex = isMine ? (myPlayerColor?.hex || '#00f0ff') : (node.color?.hex || '#64748b');
      const visualRadius = Math.max(node.radius * 1.25, 22 / renderScale);
      const labelText = node.name.toUpperCase();
      const nameW = ctx.measureText(labelText).width;
      const labelY = node.y + visualRadius + 18;

      ctx.fillStyle = 'rgba(6, 10, 18, 0.85)';
      ctx.strokeStyle = isNeutral ? 'rgba(71, 85, 105, 0.45)' : hexToRgba(colorHex, 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(node.x - nameW / 2 - 6, labelY - 8, nameW + 12, 16, 4);
      } else {
        ctx.rect(node.x - nameW / 2 - 6, labelY - 8, nameW + 12, 16);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isMine ? '#ffffff' : (isNeutral ? '#94a3b8' : '#f1f5f9');
      ctx.fillText(labelText, node.x, labelY + 1);
    }
  }

  // ===================================================
  // DRAW DRAG TARGETING LINES (Handles ALL Multi-Beams!)
  // ===================================================
  function drawDragInteraction() {
    const colorHex = myPlayerColor ? myPlayerColor.hex : '#00f0ff';

    // SINGLE SECTOR DRAG LINE
    if (dragSourceNode && touchWorldPos) {
      ctx.save();
      const sourceX = dragSourceNode.x;
      const sourceY = dragSourceNode.y;
      const destX = hoverTargetNode ? hoverTargetNode.x : touchWorldPos.x;
      const destY = hoverTargetNode ? hoverTargetNode.y : touchWorldPos.y;

      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -pulseAngle * 18;

      ctx.beginPath();
      ctx.moveTo(sourceX, sourceY);
      ctx.lineTo(destX, destY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(destX, destY, 28, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(destX - 35, destY);
      ctx.lineTo(destX + 35, destY);
      ctx.moveTo(destX, destY - 35);
      ctx.lineTo(destX, destY + 35);
      ctx.stroke();

      ctx.restore();
    }

    // 3. ALLIED COMMANDER AIMING LASERS & RETICLES ON MOBILE RADAR
    if (playerSnapshot && playerSnapshot.gameMode === 'teams' && playerSnapshot.alliedAims) {
      playerSnapshot.alliedAims.forEach(aim => {
        const allyColor = aim.playerColor ? aim.playerColor.hex : '#00f0ff';
        const atx = aim.targetPos.x;
        const aty = aim.targetPos.y;

        ctx.save();
        ctx.strokeStyle = allyColor;
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -pulseAngle * 15;

        if (aim.sourceId && playerSnapshot.nodes) {
          const sNode = playerSnapshot.nodes.find(n => n.id === aim.sourceId);
          if (sNode) {
            ctx.beginPath();
            ctx.moveTo(sNode.x, sNode.y);
            ctx.lineTo(atx, aty);
            ctx.stroke();
          }
        }

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(atx, aty, 22, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.max(12, 10 / renderScale)}px Orbitron, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`🤝 ALLY: ${aim.playerName.toUpperCase()}`, atx, aty - 26);
        ctx.restore();
      });
    }
  }

  // Draw Shockwaves (Single state save/restore)
  function drawShockwaves(dt) {
    if (shockwaves.length === 0) return;
    ctx.save();
    ctx.lineWidth = 3;
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * 10 * dt;
      sw.alpha -= dt * 1.8;

      if (sw.alpha <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }

      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw Particles (Single state save/restore)
  function drawParticles(dt) {
    if (particles.length === 0) return;
    ctx.save();
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }

      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }

  // Draw Floating Combat / Capture / Upgrade Popups
  function drawFloatingPopups(dt) {
    if (floatingPopups.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const scaleBoost = Math.max(1, 0.85 / Math.max(renderScale, 0.35));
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
      ctx.font = `900 ${Math.round(fp.size * scaleBoost)}px Orbitron, sans-serif`;
      ctx.lineWidth = Math.max(3, 3.5 * scaleBoost);
      ctx.strokeStyle = 'rgba(4, 7, 13, 0.92)';
      ctx.strokeText(fp.text, fp.x, fp.y);
      ctx.fillStyle = fp.color;
      ctx.fillText(fp.text, fp.x, fp.y);
    }
    ctx.restore();
  }

  // ===================================================
  // PHANTOM HAZARDS DRAWING (VORTICES, EMPS, ORBITAL STRIKES)
  // ===================================================

  // Draw Quantum Vortices (Swirling Black Holes with Accretion Spiral Arms)
  function drawQuantumVortices(vortices) {
    if (!vortices || vortices.length === 0) return;

    vortices.forEach(v => {
      ctx.save();
      ctx.translate(v.x, v.y);
      const vColor = v.color || '#a855f7';

      // 1. Rotating accretion spiral arms
      ctx.save();
      ctx.rotate(-pulseAngle * 2.2);
      for (let arm = 0; arm < 3; arm++) {
        const armAngle = (arm * Math.PI * 2) / 3;
        ctx.save();
        ctx.rotate(armAngle);
        ctx.strokeStyle = vColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let r = 8; r <= v.radius; r += 6) {
          const theta = (r / v.radius) * Math.PI * 1.4;
          const ax = Math.cos(theta) * r;
          const ay = Math.sin(theta) * r;
          if (r === 8) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 2. Outer accretion ring
      ctx.save();
      ctx.rotate(pulseAngle * 1.5);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, v.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 3. Inner Event Horizon (Pure Black Void)
      ctx.fillStyle = '#05030a';
      ctx.beginPath();
      ctx.arc(0, 0, v.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();

      // 4. Core singularity spark
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 4 + Math.sin(pulseAngle * 6) * 2, 0, Math.PI * 2);
      ctx.fill();

      // 5. Label
      ctx.fillStyle = '#c084fc';
      ctx.font = `700 ${Math.max(12, 10 / renderScale)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('QUANTUM VORTEX', 0, v.radius + 18);

      ctx.restore();
    });
  }

  // Draw EMP Lockdowns on Sectors
  function drawEmpLockdowns(empEffects) {
    if (!empEffects || empEffects.length === 0) return;

    empEffects.forEach(e => {
      ctx.save();
      ctx.translate(e.x, e.y);

      // Electric crackle arcs
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = -pulseAngle * 30;

      const ringR = 56 + Math.sin(pulseAngle * 8) * 4;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Static cross lines
      ctx.beginPath();
      ctx.moveTo(-45, -45);
      ctx.lineTo(45, 45);
      ctx.moveTo(45, -45);
      ctx.lineTo(-45, 45);
      ctx.stroke();

      // Warning text
      ctx.fillStyle = '#ff2e63';
      ctx.font = `900 ${Math.max(13, 11 / renderScale)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('⚡ EMP LOCKED', 0, -62);

      ctx.restore();
    });
  }

  // Draw Orbital Kinetic Strikes
  function drawOrbitalStrikes(strikes) {
    if (!strikes || strikes.length === 0) return;

    strikes.forEach(s => {
      ctx.save();
      const color = s.color || '#ff2e63';

      if (!s.executed) {
        // Warning Target Crosshairs before detonation
        const progress = Math.min(1.0, s.timer / s.delay);
        const radius = Math.max(18, s.blastRadius * (1.0 - progress * 0.7));

        ctx.strokeStyle = '#ff2e63';
        ctx.lineWidth = 3;

        ctx.beginPath();
        ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(s.x - 50, s.y);
        ctx.lineTo(s.x + 50, s.y);
        ctx.moveTo(s.x, s.y - 50);
        ctx.lineTo(s.x, s.y + 50);
        ctx.stroke();

        // Pre-cursor targeting laser from sky
        ctx.strokeStyle = 'rgba(255, 46, 99, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.max(13, 11 / renderScale)}px Orbitron, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`⚠️ ORBITAL STRIKE: ${(s.delay - s.timer).toFixed(1)}s`, s.x, s.y - radius - 10);
      } else {
        // DETONATION: Massive kinetic laser beam dropping from top of canvas
        const timeSince = s.timer - s.delay;
        const alpha = Math.max(0, 1.0 - timeSince / 0.85);

        ctx.save();
        ctx.globalAlpha = alpha;

        // Outer atmospheric plasma column
        ctx.strokeStyle = getCachedRgba(color, 0.35);
        ctx.lineWidth = 72;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        // Main laser shaft
        ctx.strokeStyle = color;
        ctx.lineWidth = 36;
        ctx.beginPath();
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        // White hot inner core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 12;
        ctx.stroke();

        // Ground zero impact burst
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.x, s.y, 40 * alpha, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      ctx.restore();
    });
  }

  // Draw 10s Impenetrable Force Fields placed on sectors
  function drawForceFields(fields) {
    if (!fields || fields.length === 0) return;

    fields.forEach(f => {
      ctx.save();
      ctx.translate(f.x, f.y);
      const radius = 64;

      // Outer Shimmering Barrier Ring
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = pulseAngle * 25;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Hexagonal Shield Grid Accent
      ctx.fillStyle = 'rgba(0, 240, 255, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Inner Hexagon
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(angle) * (radius * 0.75);
        const py = Math.sin(angle) * (radius * 0.75);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      // Readout
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(13, 11 / renderScale)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`🌐 SHIELD: ${Math.max(0, f.timer).toFixed(1)}s`, 0, -radius - 10);

      ctx.restore();
    });
  }

  // ===================================================
  // DRAW ACTIVE PHANTOM TARGETING RETICLE
  // ===================================================
  function drawPhantomTargetingReticle() {
    if (!selectedPhantomAbility) return;

    let targetX = touchWorldPos ? touchWorldPos.x : (hoverTargetNode ? hoverTargetNode.x : null);
    let targetY = touchWorldPos ? touchWorldPos.y : (hoverTargetNode ? hoverTargetNode.y : null);

    if (targetX === null || targetY === null) return;

    ctx.save();

    if (selectedPhantomAbility === 'emp') {
      const node = hoverTargetNode || findNodeAt(targetX, targetY);
      const isBlockedHill = Boolean(playerSnapshot?.gameMode === 'koth' && node && (node.isHill || node.id === 'node_core_0'));
      const isBlockedAlly = Boolean(playerSnapshot?.gameMode === 'teams' && node && (node.isMine || node.isAlly));
      const isBlocked = isBlockedHill || isBlockedAlly;
      const color = isBlocked ? '#ef4444' : '#00f0ff';
      const cx = node ? node.x : targetX;
      const cy = node ? node.y : targetY;
      const radius = node ? Math.max(node.radius * 1.35, 30 / renderScale) : 40;

      // Pulsing cyan targeting square & brackets
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.arc(cx, cy, radius + Math.sin(pulseAngle * 3) * 4, 0, Math.PI * 2);
      ctx.stroke();

      // Corner brackets
      const bSize = radius + 12;
      ctx.beginPath();
      // Top Left
      ctx.moveTo(cx - bSize, cy - bSize + 14);
      ctx.lineTo(cx - bSize, cy - bSize);
      ctx.lineTo(cx - bSize + 14, cy - bSize);
      // Top Right
      ctx.moveTo(cx + bSize - 14, cy - bSize);
      ctx.lineTo(cx + bSize, cy - bSize);
      ctx.lineTo(cx + bSize, cy - bSize + 14);
      // Bottom Left
      ctx.moveTo(cx - bSize, cy + bSize - 14);
      ctx.lineTo(cx - bSize, cy + bSize);
      ctx.lineTo(cx - bSize + 14, cy + bSize);
      // Bottom Right
      ctx.moveTo(cx + bSize - 14, cy + bSize);
      ctx.lineTo(cx + bSize, cy + bSize);
      ctx.lineTo(cx + bSize, cy + bSize - 14);
      ctx.stroke();

      let label = node ? `⚡ LOCKDOWN: ${node.name.toUpperCase()}` : '⚡ SELECT SECTOR TO LOCK';
      if (isBlockedHill) label = '❌ CANNOT PLACE ON THE QUANTUM CORE';
      else if (isBlockedAlly) label = '❌ CANNOT EMP ALLIED SECTOR';

      ctx.fillStyle = isBlocked ? '#ef4444' : '#ffffff';
      ctx.font = `900 ${Math.max(14, 12 / renderScale)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, cy - bSize - 10);

    } else if (selectedPhantomAbility === 'rift') {
      const isBlockedHill = Boolean(playerSnapshot?.gameMode === 'koth' && playerSnapshot?.nodes?.some(n => (n.isHill || n.id === 'node_core_0') && Math.hypot(targetX - n.x, targetY - n.y) <= (n.radius + 30)));
      const color = isBlockedHill ? '#ef4444' : '#c084fc';
      const radius = 100; // Vortex radius

      // Rotating purple vortex wireframe preview
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -pulseAngle * 25;

      ctx.beginPath();
      ctx.arc(targetX, targetY, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = isBlockedHill ? '#ef4444' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(targetX, targetY, 20 + Math.sin(pulseAngle * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isBlockedHill ? '#ef4444' : '#ffffff';
      ctx.font = `900 ${Math.max(14, 12 / renderScale)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(isBlockedHill ? '❌ CANNOT PLACE ON THE QUANTUM CORE' : '🌀 DEPLOY QUANTUM VORTEX', targetX, targetY - radius - 12);

    } else if (selectedPhantomAbility === 'orbital') {
      const node = hoverTargetNode || findNodeAt(targetX, targetY);
      const isBlockedAlly = Boolean(playerSnapshot?.gameMode === 'teams' && node && (node.isMine || node.isAlly));
      const color = isBlockedAlly ? '#ef4444' : '#ff2e63';
      const blastRadius = 130;

      // Giant crimson orbital targeting crosshairs
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5;

      ctx.beginPath();
      ctx.arc(targetX, targetY, blastRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(targetX, targetY, 24 + Math.sin(pulseAngle * 5) * 4, 0, Math.PI * 2);
      ctx.stroke();

      // Cross lines
      ctx.beginPath();
      ctx.moveTo(targetX - blastRadius - 20, targetY);
      ctx.lineTo(targetX + blastRadius + 20, targetY);
      ctx.moveTo(targetX, targetY - blastRadius - 20);
      ctx.lineTo(targetX, targetY + blastRadius + 20);
      ctx.stroke();

      // Sky laser guide line
      ctx.strokeStyle = isBlockedAlly ? 'rgba(239, 68, 68, 0.4)' : 'rgba(255, 46, 99, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(targetX, 0);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();

      ctx.fillStyle = isBlockedAlly ? '#ef4444' : '#ffffff';
      ctx.font = `900 ${Math.max(14, 12 / renderScale)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(isBlockedAlly ? '❌ CANNOT TARGET ALLIED SECTOR' : '🛰️ ORBITAL STRIKE TARGET LOCK', targetX, targetY - blastRadius - 14);

    } else if (selectedPhantomAbility === 'shield') {
      const node = hoverTargetNode || findNodeAt(targetX, targetY);
      const isBlockedHill = Boolean(playerSnapshot?.gameMode === 'koth' && node && (node.isHill || node.id === 'node_core_0'));
      const isBlockedLastSector = Boolean(
        node &&
        node.owner &&
        playerSnapshot?.nodes && (
          playerSnapshot.nodes.filter(n => n.owner === node.owner).length <= 1 ||
          (playerSnapshot?.gameMode === 'teams' && node.ownerTeam && playerSnapshot.nodes.filter(n => n.ownerTeam === node.ownerTeam).length <= 1)
        )
      );
      const isBlocked = isBlockedHill || isBlockedLastSector;
      const color = isBlocked ? '#ef4444' : '#00f0ff';
      const cx = node ? node.x : targetX;
      const cy = node ? node.y : targetY;
      const radius = 64;

      // Pulsing cyan force field dome preview
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = pulseAngle * 20;

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = isBlocked ? 'rgba(239, 68, 68, 0.25)' : 'rgba(0, 240, 255, 0.2)';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      let label = node ? `🌐 DEPLOY 10s SHIELD: ${node.name.toUpperCase()}` : '🌐 DEPLOY 10s FORCE FIELD';
      if (isBlockedHill) {
        label = '❌ CANNOT PLACE ON THE QUANTUM CORE';
      } else if (isBlockedLastSector) {
        label = "❌ CANNOT SHIELD A PLAYER'S LAST SECTOR";
      }

      ctx.fillStyle = isBlocked ? '#ef4444' : '#ffffff';
      ctx.font = `900 ${Math.max(14, 12 / renderScale)}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, cy - radius - 14);
    }

    ctx.restore();
  }

  // Draw Hellfire Missile Barrage ("Fire Rain") on Mobile Canvas
  function drawFireMissiles(missiles) {
    if (!missiles || missiles.length === 0) return;

    for (let i = 0; i < missiles.length; i++) {
      const m = missiles[i];
      // Ground target reticle
      const groundProgress = Math.max(0, Math.min(1, m.progress || 0));
      const groundRadius = Math.max(6, 30 * (1 - groundProgress * 0.5));
      ctx.strokeStyle = 'rgba(255, 87, 34, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.lineDashOffset = -pulseAngle * 25;
      ctx.beginPath();
      ctx.arc(m.targetX, m.targetY, groundRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Missile flame trail
      const dx = m.targetX - m.x;
      const dy = m.targetY - m.y;
      const angle = Math.atan2(dy, dx);
      const trailLen = 28;
      const tx = m.x - Math.cos(angle) * trailLen;
      const ty = m.y - Math.sin(angle) * trailLen;

      ctx.strokeStyle = '#ff9800';
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();

      // Missile core & spark
      ctx.fillStyle = '#ff5722';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.setLineDash([]);
  }

  // Draw active Fire Rain touch reticle while dragging finger on mobile radar
  function drawFireRainReticle() {
    if (!playerSnapshot || !playerSnapshot.fireRainActive || !touchWorldPos) return;

    ctx.save();
    const x = touchWorldPos.x;
    const y = touchWorldPos.y;

    // Glowing flame reticle
    ctx.strokeStyle = '#ff5722';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -pulseAngle * 30;
    ctx.beginPath();
    ctx.arc(x, y, 42, 0, Math.PI * 2);
    ctx.stroke();

    // Inner counter-rotating ring
    ctx.strokeStyle = '#ffeb3b';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 8]);
    ctx.lineDashOffset = pulseAngle * 25;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshairs
    ctx.strokeStyle = '#ff6b00';
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x - 52, y);
    ctx.lineTo(x + 52, y);
    ctx.moveTo(x, y - 52);
    ctx.lineTo(x, y + 52);
    ctx.stroke();

    // Label
    ctx.fillStyle = '#ffeb3b';
    ctx.font = `900 ${Math.max(14, 12 / renderScale)}px Orbitron, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('🔥 HELLFIRE RAIN TARGET 🔥', x, y - 56);

    ctx.restore();
  }

  // Render initial join color options
  renderJoinColorPalette();

  // Start radar render loop
  requestAnimationFrame(renderRadar);
})();
