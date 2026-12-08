const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const vm = require('vm');
const GeoRoom = require('../server/geostate/GeoRoom');

async function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function connectSocketIO(port, headers = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`, { headers });
    const events = [];
    const waiters = [];

    function dispatch(name, payload) {
      const idx = waiters.findIndex(w => w.name === name);
      if (idx !== -1) {
        const w = waiters.splice(idx, 1)[0];
        clearTimeout(w.timer);
        w.resolve(payload);
      } else {
        events.push({ name, payload });
      }
    }

    ws.addEventListener('message', (msg) => {
      const raw = String(msg.data);
      if (raw.startsWith('0')) {
        ws.send('40');
      } else if (raw === '2') {
        ws.send('3');
      } else if (raw.startsWith('40')) {
        resolve({
          ws,
          emit(eventName, data) {
            const arr = data === undefined ? [eventName] : [eventName, data];
            ws.send('42' + JSON.stringify(arr));
          },
          waitFor(eventName, timeoutMs = 4000) {
            const existingIdx = events.findIndex(e => e.name === eventName);
            if (existingIdx !== -1) {
              return Promise.resolve(events.splice(existingIdx, 1)[0].payload);
            }
            return new Promise((res, rej) => {
              const timer = setTimeout(() => {
                const i = waiters.findIndex(w => w.resolve === res);
                if (i !== -1) waiters.splice(i, 1);
                rej(new Error(`Timed out waiting for socket event "${eventName}"`));
              }, timeoutMs);
              waiters.push({ name: eventName, resolve: res, timer });
            });
          },
          close() {
            ws.close();
          }
        });
      } else if (raw.startsWith('42')) {
        try {
          const parsed = JSON.parse(raw.slice(2));
          dispatch(parsed[0], parsed[1]);
        } catch (err) {
          // ignore malformed test packet
        }
      }
    });

    ws.addEventListener('error', (err) => reject(err));
  });
}

(async () => {
  console.log('--- STARTING GEOSTATE STARTUP, RENDER & COLOR LOCK TESTS ---');

  // 1. GeoRoom.addPlayer yields bot color when joining human picks it
  console.log('1. Testing GeoRoom.addPlayer bot-color yielding...');
  const room = new GeoRoom('BOTY', 'host_sock');
  const bot = room.addAIBot();
  assert(bot.success);
  const botStartColor = bot.bot.color.id; // 'crimson'
  const humanJoin = room.addPlayer('p_1', 'Human', botStartColor);
  assert(humanJoin.success);
  assert.strictEqual(humanJoin.player.color.id, botStartColor, 'Human should receive picked color held by bot');
  assert.notStrictEqual(room.aiBots.get(bot.bot.id).color.id, botStartColor, 'Bot must yield color to joining human');
  console.log('✓ GeoRoom.addPlayer bot-color yielding verified.');

  // 2. Verify client JS syntax for all modified files
  console.log('2. Checking frontend JS syntax...');
  const controllerSrc = fs.readFileSync(path.join(__dirname, '../public/geo/play/controller.js'), 'utf8');
  const hostSrc = fs.readFileSync(path.join(__dirname, '../public/geo/host/host.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  new vm.Script(controllerSrc);
  new vm.Script(hostSrc);
  const scriptMatch = indexHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert(scriptMatch, 'public/index.html must contain startup script');
  new vm.Script(scriptMatch[1]);
  assert(indexHtml.includes('Solo vs. AI Bots'), 'Startup screen must explain Solo mode');
  assert(indexHtml.includes('Host + Play Together'), 'Startup screen must explain Host + Play mode');
  assert(indexHtml.includes('Host as Big Screen'), 'Startup screen must explain Host Big Screen mode');
  console.log('✓ Frontend JS syntax and startup screen modes verified.');

  // 3. End-to-end live server test (HTTP + Render proxy URLs + Watch Color Locking + Solo + Host+Play)
  console.log('3. Testing live HTTP & Socket.IO server flows...');
  const testPort = 43199;
  const child = spawn(process.execPath, [path.join(__dirname, '../server/server.js')], {
    env: { ...process.env, PORT: String(testPort) },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    // Wait for /health
    let ready = false;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${testPort}/health`);
        if (res.ok) {
          const json = await res.json();
          assert.strictEqual(json.ok, true);
          ready = true;
          break;
        }
      } catch (_) {}
      await wait(100);
    }
    assert(ready, 'Server must respond 200 on /health');

    for (const route of ['/', '/geo', '/geo/host', '/geo/play']) {
      const res = await fetch(`http://127.0.0.1:${testPort}${route}`);
      assert.strictEqual(res.status, 200, `Route ${route} should return 200`);
    }
    console.log('✓ HTTP routes (/, /geo, /geo/host, /geo/play, /health) verified.');

    // Host behind Render-style HTTPS reverse proxy creates a room -> joinUrl must use https://proxy-host
    const hostClient = await connectSocketIO(testPort, {
      'x-forwarded-proto': 'https',
      'x-forwarded-host': 'geostate-test.onrender.com'
    });
    hostClient.emit('geo:host:create_room');
    const created = await hostClient.waitFor('geo:host:room_created');
    assert(created.joinUrl.startsWith('https://geostate-test.onrender.com/geo/play?room='),
      `Expected public HTTPS joinUrl, got: ${created.joinUrl}`);
    const code = created.roomCode;

    // Player 1 joins and picks 'crimson'
    const p1 = await connectSocketIO(testPort);
    p1.emit('geo:player:join', { roomCode: code, playerName: 'Alice', preferredColorId: 'crimson' });
    const p1Joined = await p1.waitFor('geo:player:joined_success');
    assert.strictEqual(p1Joined.player.color.id, 'crimson');

    // Player 2 sits on join screen watching room -> MUST see 'crimson' as taken BEFORE joining
    const p2Watcher = await connectSocketIO(testPort);
    p2Watcher.emit('geo:player:watch_room', { roomCode: code });
    const preview1 = await p2Watcher.waitFor('geo:player:room_preview');
    assert.strictEqual(preview1.found, true);
    assert(preview1.players.some(p => !p.isAI && p.color.id === 'crimson' && p.name === 'Alice'),
      'Watcher must see crimson claimed by Alice before joining');

    // When Player 1 switches to 'lime' in lobby, Player 2 on join screen gets live room_preview update
    p1.emit('geo:player:set_color', { colorId: 'lime' });
    await p1.waitFor('geo:player:color_changed');
    const preview2 = await p2Watcher.waitFor('geo:player:room_preview');
    assert(preview2.players.some(p => !p.isAI && p.color.id === 'lime' && p.name === 'Alice'),
      'Watcher must receive live update when Alice switches color to lime');
    assert(!preview2.players.some(p => !p.isAI && p.color.id === 'crimson'),
      'Crimson should become free again after Alice switched');
    console.log('✓ Live join-screen taken-color tracking verified.');

    // Solo mode creation + instant start
    const soloClient = await connectSocketIO(testPort);
    soloClient.emit('geo:player:create_hosted_room', {
      playerName: 'SoloAce',
      preferredColorId: 'cyan',
      mode: 'solo',
      botCount: 2,
      difficulty: 'casual',
      gameMode: 'ffa',
      mapPreset: 'standard'
    });
    const soloJoined = await soloClient.waitFor('geo:player:joined_success');
    assert.strictEqual(soloJoined.isHost, true);
    assert.strictEqual(soloJoined.isSolo, true);
    assert.strictEqual(soloJoined.players.length, 3, '1 human + 2 bots');
    await soloClient.waitFor('geo:game:started');
    console.log('✓ Solo mode room creation and auto-start verified.');

    // Host+Play mode creation
    const hostPlayClient = await connectSocketIO(testPort);
    hostPlayClient.emit('geo:player:create_hosted_room', {
      playerName: 'HostPlayer',
      preferredColorId: 'violet',
      mode: 'hostplay'
    });
    const hpJoined = await hostPlayClient.waitFor('geo:player:joined_success');
    assert.strictEqual(hpJoined.isHost, true);
    assert.strictEqual(hpJoined.isSolo, false);
    assert(hpJoined.qrDataUrl && hpJoined.qrDataUrl.startsWith('data:image/png'), 'Host+Play must provide QR code');
    assert(hpJoined.joinUrl.includes(`/geo/play?room=${hpJoined.roomCode}`), 'Host+Play must provide joinUrl');
    console.log('✓ Host + Play mode room creation verified.');

    hostClient.close();
    p1.close();
    p2Watcher.close();
    soloClient.close();
    hostPlayClient.close();
  } finally {
    child.kill('SIGTERM');
  }

  console.log('----------------------------------------------------');
  console.log('ALL STARTUP, RENDER & COLOR LOCK TESTS PASSED! 🚀🎨⚡');
  console.log('----------------------------------------------------');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
