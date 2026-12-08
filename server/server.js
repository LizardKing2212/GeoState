const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const os = require('os');
const QRCode = require('qrcode');

const GEO_CONSTANTS = require('../shared/geoConstants');
const installArena = require('./arena/sockets');
const GeoRoom = require('./geostate/GeoRoom');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = Number(process.env.PORT || 3000);

// Health check for Render and uptime monitors
app.get('/health', (req, res) => {
  res.status(200).json({
    ok: true,
    uptime: Math.round(process.uptime()),
    geoRooms: geoRooms.size
  });
});

// Serve public assets and shared files
app.use(express.static(path.join(__dirname, '../public')));
app.use('/shared', express.static(path.join(__dirname, '../shared')));

// Redirect the retired tabletop routes to Emberwild.
app.get(['/host', '/host/'], (req, res) => res.redirect('/arena/?mode=screen'));
app.get(['/play', '/play/'], (req, res) => res.redirect('/arena/?mode=join'));

// Explicit routes for GeoState game (startup screen at / and /geo)
app.get(['/geo', '/geo/'], (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});
app.get('/geo/host', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/geo/host/index.html'));
});
app.get('/geo/play', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/geo/play/index.html'));
});

// Helper: Find local network IP address
function getLocalIpAddress() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

const localIp = getLocalIpAddress();

// Resolve public HTTPS/reverse-proxy base URL when hosted (e.g. Render), falling back to LAN IP locally
function getPublicBaseUrl(socket) {
  const explicit = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;

  const headers = socket?.handshake?.headers || {};
  const forwardedHost = (headers['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || headers.host || '';
  const forwardedProto = (headers['x-forwarded-proto'] || '').split(',')[0].trim();

  if (host) {
    const hostname = host.split(':')[0].toLowerCase();
    const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
    if (!isLocalHost || forwardedProto === 'https') {
      const proto = forwardedProto || (headers.origin?.startsWith('https://') ? 'https' : 'http');
      return `${proto}://${host}`;
    }
  }

  const renderUrl = (process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (renderUrl) return renderUrl;

  return `http://${localIp}:${PORT}`;
}

// In-memory room stores
const geoRooms = new Map(); // roomCode -> GeoState GeoRoom
const socketToGeoRoom = new Map(); // socketId -> roomCode (GeoState)
const socketToWatchRoom = new Map(); // socketId -> roomCode (Join screen color preview watcher)

function buildRoomPreview(room, code = '') {
  if (!room) {
    return { found: false, roomCode: code, players: [] };
  }
  const factions = room.getAllFactions();
  return {
    found: true,
    roomCode: room.roomCode,
    state: room.state,
    gameMode: room.gameMode,
    difficulty: room.difficulty,
    mapPreset: room.mapPreset,
    mapStyle: room.mapStyle,
    maxPlayers: GEO_CONSTANTS.MAX_PLAYERS,
    totalFactions: factions.length,
    players: factions.map(f => ({
      id: f.id,
      name: f.name,
      isAI: Boolean(f.isAI),
      team: f.team || null,
      color: f.color
    }))
  };
}

function broadcastGeoRoomState(roomCode) {
  const room = geoRooms.get(roomCode);
  if (!room) return;
  room.lastActivityAt = Date.now();
  const players = room.getAllFactions();
  io.to(`geo_host_${roomCode}`).emit('geo:host:roster_update', {
    players,
    gameMode: room.gameMode
  });
  io.to(`geo_player_${roomCode}`).emit('geo:player:roster_update', {
    players,
    gameMode: room.gameMode
  });
  io.to(`geo_watch_${roomCode}`).emit('geo:player:room_preview', buildRoomPreview(room, roomCode));
}

function detachSocketFromGeoWatch(socket) {
  const prevWatch = socketToWatchRoom.get(socket.id);
  if (prevWatch) {
    socket.leave(`geo_watch_${prevWatch}`);
    socketToWatchRoom.delete(socket.id);
  }
}

function detachSocketFromGeoRoom(socket) {
  const geoCode = socketToGeoRoom.get(socket.id);
  if (!geoCode) return;
  const gRoom = geoRooms.get(geoCode);
  if (gRoom) {
    if (gRoom.hostSocketId === socket.id) {
      io.to(`geo_player_${geoCode}`).emit('geo:host:disconnected');
      io.to(`geo_watch_${geoCode}`).emit('geo:player:room_preview', { found: false, roomCode: geoCode, players: [] });
      geoRooms.delete(geoCode);
      console.log(`[GeoState Host] Disconnected, closed room ${geoCode}`);
    } else {
      gRoom.removePlayer(socket.id);
      socket.leave(`geo_player_${geoCode}`);
      broadcastGeoRoomState(geoCode);
    }
  }
  socketToGeoRoom.delete(socket.id);
}

// Helper: Generate 4-letter room code
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return (geoRooms.has(code) || arenaRooms.has(code)) ? generateRoomCode() : code;
}

const arenaRooms = installArena(io, { localIp, port: PORT, generateRoomCode, getPublicBaseUrl });

io.on('connection', (socket) => {
  // ==========================================================
  // 1. GEOSTATE: GEOMETRIC TABLETOP RTS SOCKET HANDLERS
  // ==========================================================

  // Geo Host creates room (Big Screen Spectator)
  socket.on('geo:host:create_room', async () => {
    detachSocketFromGeoWatch(socket);
    detachSocketFromGeoRoom(socket);

    const roomCode = generateRoomCode();
    const room = new GeoRoom(roomCode, socket.id);
    geoRooms.set(roomCode, room);
    socketToGeoRoom.set(socket.id, roomCode);
    socket.join(`geo_host_${roomCode}`);

    const joinUrl = `${getPublicBaseUrl(socket)}/geo/play?room=${roomCode}`;
    const qrDataUrl = await QRCode.toDataURL(joinUrl, {
      margin: 2,
      width: 256,
      color: { dark: '#030712', light: '#ffffff' }
    });

    socket.emit('geo:host:room_created', {
      roomCode,
      joinUrl,
      qrDataUrl,
      localIp,
      difficulty: room.difficulty,
      mapPreset: room.mapPreset,
      mapStyle: room.mapStyle,
      constants: GEO_CONSTANTS,
      initialSnapshot: room.getHostSnapshot()
    });

    console.log(`[GeoState Host] Created room ${roomCode} on ${joinUrl}`);
  });

  // Geo Player creates a Solo vs Bots OR Host+Play room directly on one device
  socket.on('geo:player:create_hosted_room', async ({
    playerName,
    preferredColorId,
    mode = 'hostplay',
    botCount,
    difficulty,
    gameMode,
    mapPreset
  } = {}) => {
    detachSocketFromGeoWatch(socket);
    detachSocketFromGeoRoom(socket);

    const isSolo = mode === 'solo';
    const roomCode = generateRoomCode();
    const room = new GeoRoom(roomCode, socket.id);
    room.isPlayerHosted = true;
    room.isSolo = isSolo;

    if (gameMode) room.setGameMode(gameMode);
    if (difficulty) room.setDifficulty(difficulty);
    if (mapPreset) room.setMapPreset(mapPreset);

    const joinResult = room.addPlayer(socket.id, (playerName || '').trim() || 'Commander 1', preferredColorId);
    if (!joinResult.success) {
      return socket.emit('geo:player:error', { message: joinResult.message });
    }

    const defaultBots = isSolo ? 3 : 0;
    const requestedBots = Number.isFinite(Number(botCount)) ? Number(botCount) : defaultBots;
    const maxBots = (GEO_CONSTANTS.MAX_PLAYERS || 10) - 1;
    const targetBots = Math.max(isSolo ? 1 : 0, Math.min(maxBots, Math.floor(requestedBots)));
    for (let i = 0; i < targetBots; i++) {
      room.addAIBot();
    }

    geoRooms.set(roomCode, room);
    socketToGeoRoom.set(socket.id, roomCode);
    socket.join(`geo_player_${roomCode}`);

    const joinUrl = `${getPublicBaseUrl(socket)}/geo/play?room=${roomCode}`;
    const qrDataUrl = isSolo ? null : await QRCode.toDataURL(joinUrl, {
      margin: 2,
      width: 220,
      color: { dark: '#030712', light: '#ffffff' }
    });

    socket.emit('geo:player:joined_success', {
      roomCode,
      player: joinResult.player,
      players: room.getAllFactions(),
      difficulty: room.difficulty,
      gameMode: room.gameMode,
      mapPreset: room.mapPreset,
      mapStyle: room.mapStyle,
      constants: GEO_CONSTANTS,
      isHost: true,
      isSolo,
      joinUrl,
      qrDataUrl
    });

    if (isSolo) {
      room.startGame();
      io.to(socket.id).emit('geo:game:started', { mapStyle: room.mapStyle });
      console.log(`[GeoState Solo] Started solo room ${roomCode} (${targetBots} bots, style: ${room.mapStyle})`);
    } else {
      console.log(`[GeoState Host+Play] Created room ${roomCode} on ${joinUrl}`);
    }
  });

  // Join-screen live watcher so players see already-claimed colors BEFORE joining
  socket.on('geo:player:watch_room', ({ roomCode } = {}) => {
    const cleanCode = (roomCode || '').trim().toUpperCase();
    detachSocketFromGeoWatch(socket);

    if (cleanCode.length !== 4) {
      return socket.emit('geo:player:room_preview', { found: false, roomCode: cleanCode, players: [] });
    }

    const room = geoRooms.get(cleanCode);
    if (!room) {
      return socket.emit('geo:player:room_preview', { found: false, roomCode: cleanCode, players: [] });
    }

    socketToWatchRoom.set(socket.id, cleanCode);
    socket.join(`geo_watch_${cleanCode}`);
    socket.emit('geo:player:room_preview', buildRoomPreview(room, cleanCode));
  });

  function emitPresetUpdated(roomCode, room) {
    room.lastActivityAt = Date.now();
    io.to(`geo_host_${roomCode}`).emit('geo:host:preset_changed', {
      preset: room.mapPreset,
      snapshot: room.getHostSnapshot()
    });
    io.to(`geo_player_${roomCode}`).emit('geo:player:preset_changed', {
      preset: room.mapPreset,
      nodeCount: room.nodes.length
    });
  }

  // Geo Host changes map preset
  socket.on('geo:host:set_preset', ({ preset }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id && room.setMapPreset(preset)) {
      emitPresetUpdated(roomCode, room);
    }
  });

  // Geo Player changes map preset in lobby
  socket.on('geo:player:set_preset', ({ preset }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'lobby' && room.setMapPreset(preset)) {
      emitPresetUpdated(roomCode, room);
    }
  });

  // Geo Host adjusts AI Difficulty ('casual' | 'normal' | 'expert')
  socket.on('geo:host:set_difficulty', ({ difficulty }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id) {
      if (room.setDifficulty(difficulty)) {
        io.to(`geo_host_${roomCode}`).emit('geo:host:difficulty_changed', { difficulty: room.difficulty });
        io.to(`geo_player_${roomCode}`).emit('geo:player:difficulty_changed', { difficulty: room.difficulty });
      }
    }
  });

  // Geo Host adjusts Game Mode ('ffa' | 'teams' | 'koth')
  socket.on('geo:host:set_game_mode', ({ gameMode }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id) {
      if (room.setGameMode(gameMode)) {
        io.to(`geo_host_${roomCode}`).emit('geo:host:game_mode_changed', { gameMode: room.gameMode });
        io.to(`geo_player_${roomCode}`).emit('geo:player:game_mode_changed', { gameMode: room.gameMode });
        broadcastGeoRoomState(roomCode);
      }
    }
  });

  // Geo Host adjusts Player Team in lobby
  socket.on('geo:host:set_player_team', ({ playerId, team }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id) {
      if (room.setPlayerTeam(playerId, team)) {
        broadcastGeoRoomState(roomCode);
      }
    }
  });

  // Geo Player adjusts AI Difficulty in lobby
  socket.on('geo:player:set_difficulty', ({ difficulty }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'lobby') {
      if (room.setDifficulty(difficulty)) {
        io.to(`geo_host_${roomCode}`).emit('geo:host:difficulty_changed', { difficulty: room.difficulty });
        io.to(`geo_player_${roomCode}`).emit('geo:player:difficulty_changed', { difficulty: room.difficulty });
      }
    }
  });

  // Geo Player switches their own team in lobby
  socket.on('geo:player:set_team', ({ team }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'lobby') {
      if (room.setPlayerTeam(socket.id, team)) {
        broadcastGeoRoomState(roomCode);
      }
    }
  });

  // Geo Player chooses their faction color in lobby
  socket.on('geo:player:set_color', ({ colorId }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'lobby') {
      const res = room.setPlayerColor(socket.id, colorId);
      if (res.success) {
        socket.emit('geo:player:color_changed', { color: res.color });
        broadcastGeoRoomState(roomCode);
      } else {
        socket.emit('geo:player:color_error', { message: res.message });
      }
    }
  });

  // Geo Host adds AI Bot
  socket.on('geo:host:add_bot', () => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id) {
      const res = room.addAIBot();
      if (res.success) {
        broadcastGeoRoomState(roomCode);
      }
    }
  });

  // Geo Host removes AI Bot
  socket.on('geo:host:remove_bot', ({ botId }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id) {
      room.removeAIBot(botId);
      broadcastGeoRoomState(roomCode);
    }
  });

  // Geo Host starts game
  socket.on('geo:host:start_game', () => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id) {
      room.startGame();
      room.lastActivityAt = Date.now();
      io.to(`geo_host_${roomCode}`).emit('geo:game:started', { mapStyle: room.mapStyle });
      io.to(`geo_player_${roomCode}`).emit('geo:game:started', { mapStyle: room.mapStyle });
      room.players.forEach((_, playerId) => {
        io.to(playerId).emit('geo:game:started');
      });
      io.to(`geo_watch_${roomCode}`).emit('geo:player:room_preview', buildRoomPreview(room, roomCode));
      console.log(`[GeoState] Started game in room ${roomCode} (style: ${room.mapStyle})`);
    }
  });

  // Geo Host restarts game (immediate rematch with a fresh random map layout)
  socket.on('geo:host:restart_game', () => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id) {
      room.randomizeMapStyle();
      room.startGame();
      room.lastActivityAt = Date.now();
      io.to(`geo_host_${roomCode}`).emit('geo:game:started', { mapStyle: room.mapStyle });
      io.to(`geo_player_${roomCode}`).emit('geo:game:started', { mapStyle: room.mapStyle });
      room.players.forEach((_, playerId) => {
        io.to(playerId).emit('geo:game:started');
      });
      io.to(`geo_watch_${roomCode}`).emit('geo:player:room_preview', buildRoomPreview(room, roomCode));
      console.log(`[GeoState] Restarted rematch in room ${roomCode} (style: ${room.mapStyle})`);
    }
  });

  // Geo Host resets game back to lobby (allows roster changes, settings, new players)
  socket.on('geo:host:return_to_lobby', () => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.hostSocketId === socket.id) {
      room.resetToLobby();
      room.lastActivityAt = Date.now();
      io.to(`geo_host_${roomCode}`).emit('geo:host:lobby_reset', {
        snapshot: room.getHostSnapshot(),
        players: room.getAllFactions(),
        gameMode: room.gameMode,
        difficulty: room.difficulty,
        mapPreset: room.mapPreset,
        mapStyle: room.mapStyle
      });
      io.to(`geo_player_${roomCode}`).emit('geo:player:lobby_reset', {
        roomCode,
        gameMode: room.gameMode,
        difficulty: room.difficulty,
        mapPreset: room.mapPreset,
        mapStyle: room.mapStyle,
        players: room.getAllFactions()
      });
      io.to(`geo_watch_${roomCode}`).emit('geo:player:room_preview', buildRoomPreview(room, roomCode));
      console.log(`[GeoState Host] Room ${roomCode} reset to lobby`);
    }
  });

  // Geo Player joins
  socket.on('geo:player:join', ({ roomCode, playerName, preferredColorId }) => {
    const cleanCode = (roomCode || '').trim().toUpperCase();
    detachSocketFromGeoWatch(socket);

    // If socket was already associated with a different room, clean up old presence
    const oldRoomCode = socketToGeoRoom.get(socket.id);
    if (oldRoomCode && oldRoomCode !== cleanCode) {
      const oldRoom = geoRooms.get(oldRoomCode);
      if (oldRoom) {
        if (oldRoom.hostSocketId === socket.id) {
          io.to(`geo_player_${oldRoomCode}`).emit('geo:host:disconnected');
          io.to(`geo_watch_${oldRoomCode}`).emit('geo:player:room_preview', { found: false, roomCode: oldRoomCode, players: [] });
          geoRooms.delete(oldRoomCode);
        } else {
          oldRoom.removePlayer(socket.id);
          broadcastGeoRoomState(oldRoomCode);
        }
      }
      socket.leave(`geo_player_${oldRoomCode}`);
      socketToGeoRoom.delete(socket.id);
    }

    const room = geoRooms.get(cleanCode);

    if (!room) {
      return socket.emit('geo:player:error', { message: `Geo room "${cleanCode}" not found.` });
    }

    if (room.state !== 'lobby') {
      return socket.emit('geo:player:error', { message: 'Game in progress.' });
    }

    const joinResult = room.addPlayer(socket.id, playerName, preferredColorId);
    if (!joinResult.success) {
      return socket.emit('geo:player:error', { message: joinResult.message });
    }

    socketToGeoRoom.set(socket.id, cleanCode);
    socket.join(`geo_player_${cleanCode}`);

    socket.emit('geo:player:joined_success', {
      roomCode: cleanCode,
      player: joinResult.player,
      players: room.getAllFactions(),
      difficulty: room.difficulty,
      gameMode: room.gameMode,
      mapPreset: room.mapPreset,
      mapStyle: room.mapStyle,
      constants: GEO_CONSTANTS,
      isHost: room.hostSocketId === socket.id,
      isSolo: Boolean(room.isSolo)
    });

    // Notify Geo Host, Lobby Players, and Join-screen Watchers of updated roster
    broadcastGeoRoomState(cleanCode);

    console.log(`[GeoState Player] ${joinResult.player.name} joined ${cleanCode}`);
  });

  // Geo Player leaves current room cleanly
  socket.on('geo:player:leave_room', () => {
    detachSocketFromGeoRoom(socket);
  });

  // Geo Player commands
  socket.on('geo:player:attack', ({ sourceId, targetId, fraction }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.launchAttack(socket.id, sourceId, targetId, fraction || 1.0);
    }
  });

  socket.on('geo:player:send_all', ({ targetId }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.launchSendAll(socket.id, targetId);
    }
  });

  socket.on('geo:player:upgrade', ({ upgradeType }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.buyUpgrade(socket.id, upgradeType);
    }
  });

  socket.on('geo:player:blitz', () => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.triggerBlitz(socket.id);
    }
  });

  // Eliminated Player: Rogue Phantom Saboteur Commands
  socket.on('geo:player:phantom_emp', ({ targetNodeId }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.castPhantomEmp(socket.id, targetNodeId);
    }
  });

  socket.on('geo:player:phantom_rift', ({ x, y }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.castPhantomRift(socket.id, x, y);
    }
  });

  socket.on('geo:player:phantom_orbital', ({ x, y, targetNodeId }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.castPhantomOrbital(socket.id, x, y, targetNodeId);
    }
  });

  socket.on('geo:player:phantom_fire_rain_start', () => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.startPhantomFireRain(socket.id);
    }
  });

  socket.on('geo:player:phantom_fire_rain_paint', ({ x, y }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.paintPhantomFireRain(socket.id, x, y);
    }
  });

  socket.on('geo:player:phantom_shield', ({ x, y, targetNodeId }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.castPhantomShield(socket.id, x, y, targetNodeId);
    }
  });

  socket.on('geo:player:deploy_wall', ({ nodeId }) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.deployWall(socket.id, nodeId);
    }
  });

  socket.on('geo:player:phantom_overclock', () => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.phantomOverclock(socket.id);
    }
  });

  // Live Big-Screen Targeting Reticle / Laser Aiming
  socket.on('geo:player:aim_update', (aimData) => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room && room.state === 'playing') {
      room.updatePlayerAim(socket.id, aimData);
    }
  });

  socket.on('geo:player:aim_cancel', () => {
    const roomCode = socketToGeoRoom.get(socket.id);
    const room = geoRooms.get(roomCode);
    if (room) {
      room.cancelPlayerAim(socket.id);
    }
  });

  // Release GeoState rooms and watchers when their sockets disconnect.
  socket.on('disconnect', () => {
    detachSocketFromGeoWatch(socket);
    detachSocketFromGeoRoom(socket);
  });
});

// Cleanup stale idle GeoState rooms every 5 minutes (2h idle limit)
setInterval(() => {
  const now = Date.now();
  const MAX_IDLE_MS = 2 * 60 * 60 * 1000;
  geoRooms.forEach((gRoom, gCode) => {
    if (now - (gRoom.lastActivityAt || gRoom.createdAt || now) > MAX_IDLE_MS) {
      io.to(`geo_player_${gCode}`).emit('geo:host:disconnected');
      io.to(`geo_watch_${gCode}`).emit('geo:player:room_preview', { found: false, roomCode: gCode, players: [] });
      geoRooms.delete(gCode);
      console.log(`[GeoState Cleanup] Expired idle room ${gCode}`);
    }
  });
}, 5 * 60 * 1000).unref();

// GeoState's existing 30 Hz game loop.
const DT = 1 / 30;
setInterval(() => {
  geoRooms.forEach((gRoom, gCode) => {
    if (gRoom.state === 'playing') {
      const events = gRoom.update(DT);
      const hostSnapshot = gRoom.getHostSnapshot(events);
      io.to(`geo_host_${gCode}`).emit('geo:game:host_tick', hostSnapshot);

      // Dispatch to mobile players at 30Hz simulation rate
      gRoom.players.forEach((player, playerId) => {
        const playerSnapshot = gRoom.getPlayerSnapshot(playerId);
        if (playerSnapshot) {
          io.to(playerId).emit('geo:game:player_tick', playerSnapshot);
        }
      });
    }
  });
}, 1000 * DT);

// Start HTTP server
server.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🎮 DIGITAL TABLETOP MULTIPLAYER SERVER ACTIVE!`);
  console.log(`🌐 Tabletop Hub:          http://localhost:${PORT}/`);
  console.log(`-------------------------------------------------------`);
  console.log(`🌟 GEOSTATE (Geometric Wars - State.io Recreation):`);
  console.log(`   📺 TV / Host Screen:   http://localhost:${PORT}/geo/host`);
  console.log(`   📱 Mobile Controller: http://${localIp}:${PORT}/geo/play`);
  console.log(`-------------------------------------------------------`);
  console.log(`✦ EMBERWILD:             http://localhost:${PORT}/arena/`);
  if (process.platform === 'darwin' && process.env.DIGITAL_TABLETOP_OPEN === '1') {
    require('node:child_process').execFile('/usr/bin/open', [`http://localhost:${PORT}/`], error => {
      if (error) console.error('Open the hub using the address above.');
    });
  }
  console.log(`=======================================================`);
});
