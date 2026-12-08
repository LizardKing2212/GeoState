const net = require('node:net');
const { randomBytes } = require('node:crypto');
const QRCode = require('qrcode');
const Match = require('./match');
const { cleanProfile } = require('../../shared/arena');

const TICK = 1 / 60;
const MAX_FIGHTERS = 10;
const RECONNECT_WINDOW = 120_000;
const roomCode = code => typeof code === 'string' ? code.trim().toUpperCase().slice(0, 4) : '';
const token = () => randomBytes(18).toString('base64url');
const topic = room => 'arena:' + room.code;

function installArena(io, { localIp, port, generateRoomCode, getPublicBaseUrl }) {
  const rooms = new Map();
  const identity = room => ({ code: room.code, url: room.url, qr: room.qr });
  const state = room => ({ roster: room.roster(), phase: room.phase });
  const activeSnapshot = room => room.phase === 'lobby' || !room.latest ? null : { ...room.latest, effects: [] };
  const announce = room => io.to(topic(room)).emit('arena:room', state(room));

  function connect(socket, room, player) {
    socket.data.arena = { room, player };
    socket.join(topic(room));
    if (player) {
      player.connected = true;
      player.disconnectedAt = 0;
      player.socket = socket.id;
    }
  }

  function close(room) {
    io.to(topic(room)).emit('arena:closed');
    for (const id of io.sockets.adapter.rooms.get(topic(room)) || []) {
      const socket = io.sockets.sockets.get(id);
      if (socket) delete socket.data.arena;
    }
    io.socketsLeave(topic(room));
    rooms.delete(room.code);
  }

  function farewell(socket) {
    const membership = socket.data.arena;
    if (!membership) return;
    delete socket.data.arena;
    const { room, player } = membership;
    socket.leave(topic(room));
    if (!rooms.has(room.code)) return;
    if (room.hostSocket === socket.id) {
      room.hostSocket = '';
      room.hostMissingAt = Date.now();
    }
    if (player?.socket === socket.id) {
      player.connected = false;
      player.disconnectedAt = Date.now();
      player.input = { x: 0, y: 0 };
      player.pressed.clear();
      announce(room);
    }
  }

  io.on('connection', socket => {
    let creating = false;
    function attach(event, handle) {
      socket.on('arena:' + event, (data, reply) => {
        if (typeof reply !== 'function') return;
        handle(data && typeof data === 'object' ? data : {}, reply);
      });
    }

    attach('create', async ({ screen, profile }, reply) => {
      if (creating || socket.data.arena) return reply({ error: 'Already in a room.' });
      if (rooms.size >= 80) return reply({ error: 'No more rooms are available right now.' });
      creating = true;
      let code = generateRoomCode();
      while (rooms.has(code)) code = generateRoomCode();
      const room = new Match(code);
      rooms.set(code, room);
      const local = socket.request.socket.localAddress?.replace(/^::ffff:/, '');
      const ip = net.isIPv4(local) && !local.startsWith('127.') ? local : localIp;
      const baseUrl = typeof getPublicBaseUrl === 'function' ? getPublicBaseUrl(socket) : ('http://' + ip + ':' + port);
      room.url = baseUrl + '/arena/?room=' + code;
      room.hostKey = token();
      room.keys = new Map();
      try {
        room.qr = await QRCode.toDataURL(room.url, { width: 304, margin: 4, errorCorrectionLevel: 'M' });
      } catch {
        rooms.delete(code);
        creating = false;
        return reply({ error: 'Could not make the invite. Please try again.' });
      }
      creating = false;
      if (!socket.connected) {
        rooms.delete(code);
        return;
      }
      const player = screen ? null : room.add(token(), cleanProfile(profile || {}));
      room.hostPlayer = player;
      room.hostSocket = socket.id;
      connect(socket, room, player);
      reply({ ...identity(room), ...state(room), key: room.hostKey, id: player?.id, host: true });
    });

    attach('join', ({ code, profile, key, watch }, reply) => {
      const room = rooms.get(roomCode(code));
      if (!room?.qr) return reply({ error: 'Room not found. Check the four-character code.' });

      if (socket.data.arena?.room === room && !key) return reply({ error: 'Already in this room.' });
      const host = typeof key === 'string' && key === room.hostKey;
      let player = host ? room.hostPlayer : room.keys.get(key);
      if (!host && !player && !watch) {
        if (room.phase !== 'lobby') return reply({ error: 'Round in progress. Ask the host to return to the lobby.' });
        if (room.players.size >= MAX_FIGHTERS) return reply({ error: 'That room is full.' });
        key = token();
        player = room.add(token(), cleanProfile(profile || {}));
        room.keys.set(key, player);
      }
      if (socket.data.arena?.room !== room) farewell(socket);
      if (host) {
        const previous = io.sockets.sockets.get(room.hostSocket);
        if (previous && previous !== socket) previous.disconnect(true);
        room.hostSocket = socket.id;
        room.hostMissingAt = 0;
      } else if (player?.socket && player.socket !== socket.id) {
        const previous = io.sockets.sockets.get(player.socket);
        if (previous) previous.disconnect(true);
      }
      connect(socket, room, player);
      reply({ ...identity(room), ...state(room), key: player || host ? key : null, id: player?.id, host, snapshot: activeSnapshot(room) });
      announce(room);
    });

    attach('profile', ({ profile }, reply) => {
      const { room, player } = socket.data.arena || {};
      if (!player || room.phase !== 'lobby') return reply({ error: 'Changes are available in the lobby.' });
      Object.assign(player, cleanProfile(profile || {}));
      reply({ ok: true });
      announce(room);
    });

    attach('command', ({ action }, reply) => {
      const room = socket.data.arena?.room;
      if (!room || room.hostSocket !== socket.id) return reply({ error: 'Only the room host can do that.' });
      if (action === 'bot' && room.phase === 'lobby' && room.players.size < MAX_FIGHTERS) room.addBot();
      if (action === 'remove' && room.phase === 'lobby') {
        const last = [...room.players.values()].findLast(p => p.bot);
        if (last) room.players.delete(last.id);
      }
      if (action === 'start' && ['lobby', 'results'].includes(room.phase)) {
        if (!room.start()) return reply({ error: 'Add a bot or wait for another player.' });
        room.sentPhase = room.phase;
        room.latest = room.snapshot();
        io.to(topic(room)).emit('arena:tick', room.latest);
      }
      if (action === 'lobby' && room.phase === 'results') room.phase = 'lobby';
      reply({ ok: true });
      announce(room);
    });

    socket.on('arena:input', packet => {
      const { room, player } = socket.data.arena || {};
      if (!player || !packet || !['countdown', 'playing'].includes(room.phase)) return;
      const { x, y, attack } = packet;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (Math.abs(x) > 1 || Math.abs(y) > 1) return;
      const length = Math.max(1, Math.hypot(x, y));
      player.input = { x: x / length, y: y / length, attack: attack === true };
      player.inputAt = Date.now();
    });

    socket.on('arena:cast', action => {
      const { room, player } = socket.data.arena || {};
      if (player?.hp && room.phase === 'playing' && ['a', 's', 'd'].includes(action)) player.pressed.add(action);
    });

    socket.on('arena:leave', () => {
      const { room, player } = socket.data.arena || {};
      if (!room) return;
      const host = room.hostSocket === socket.id;
      farewell(socket);
      if (host) close(room);
      else if (player && room.phase === 'lobby') {
        room.players.delete(player.id);
        for (const [key, entry] of room.keys) if (entry === player) room.keys.delete(key);
        announce(room);
      }
    });

    socket.on('disconnect', () => farewell(socket));
  });

  let previous = performance.now();
  let accumulator = 0;
  let frame = 0;
  setInterval(() => {
    const now = performance.now();
    accumulator += Math.min((now - previous) / 1000, .12);
    previous = now;
    while (accumulator >= TICK) {
      accumulator -= TICK;
      frame++;
      for (const room of rooms.values()) {
        if (frame % 60 === 0) {
          const now = Date.now();
          if (room.hostMissingAt && now - room.hostMissingAt > RECONNECT_WINDOW) {
            close(room);
            continue;
          }
          if (room.phase === 'lobby') {
            for (const [key, player] of room.keys) {
              if (player.disconnectedAt && now - player.disconnectedAt > RECONNECT_WINDOW) {
                room.players.delete(player.id);
                room.keys.delete(key);
                announce(room);
              }
            }
          }
        }
        if (!['playing', 'countdown'].includes(room.phase)) continue;
        for (const p of room.players.values()) {
          if (!p.bot && Date.now() - p.inputAt > 460) p.input = { x: 0, y: 0 };
        }
        room.step(TICK);
        if (frame % 3 !== 0 && room.sentPhase === room.phase) continue;
        const snapshot = room.latest = room.snapshot();
        const channel = io.to(topic(room));
        if (snapshot.effects.length || room.sentPhase !== room.phase) channel.emit('arena:tick', snapshot);
        else channel.volatile.emit('arena:tick', snapshot);
        room.sentPhase = room.phase;
      }
    }
  }, 1000 / 60).unref();

  return rooms;
}

module.exports = installArena;
