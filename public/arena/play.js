(() => {
  const $ = id => document.getElementById(id);
  const { classes, colors, skins, races, dash, emberRules, cleanProfile } = Arena;
  const query = new URLSearchParams(location.search);
  const codeFromUrl = getCode(query.get('room') || '');
  const watchCode = getCode(query.get('watch') || '');
  const selectedMode = query.get('mode');
  const mode = watchCode ? 'watch' : selectedMode || (codeFromUrl ? 'join' : null);
  const socket = io();
  const ui = {};
  let draft = cleanProfile(read('emberwild-fighter', localStorage) || {});
  let room;
  let frame;
  let profiles = new Map();
  let editing = false;
  let busy = false;
  let noticeTimer;
  let canResume = true;
  let wasConnected = false;
  let announcement = '';
  let ranking = '';
  let feed = '';
  let roundAt = -1;
  const heatMarks = [...$('ember-heat').children];
  let audio;
  let sound = read('emberwild-sound', localStorage) === true;
  let lastTone = 0;
  let joystick;
  const pointers = new Set();
  const pressed = new Set();
  const keyFor = { KeyJ: 'a', KeyK: 's', Space: 'd' };
  const axes = { x: 0, y: 0 };
  const input = { x: 0, y: 0, attack: false };
  const view = new Arena.View($('battle'), () => input);

  function getCode(code) { return code.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 4); }
  function read(key, storage) {
    try { return JSON.parse(storage.getItem(key)); } catch { return null; }
  }
  function save(key, value, storage) {
    try { storage.setItem(key, JSON.stringify(value)); } catch { /* play also works without storage */ }
  }
  function forget(key, storage) {
    try { storage.removeItem(key); } catch { /* storage is optional */ }
  }

  function notify(message, delay = 4800) {
    window.clearTimeout(noticeTimer);
    $('notice').textContent = message;
    $('notice').hidden = !message;
    if (message && delay) noticeTimer = window.setTimeout(() => { $('notice').hidden = true; }, delay);
  }
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function show(screen) {
    for (const id of ['home', 'setup', 'lobby', 'match']) $(id).hidden = id !== screen;
    $('front').hidden = $('masthead').hidden = screen === 'match';
    if (screen !== 'match') $('match-options').hidden = true;
  }
  function request(event, data) {
    if (!socket.connected) return Promise.resolve({ error: 'Connecting to the game server. Try again in a moment.' });
    return new Promise(resolve => {
      socket.timeout(5500).emit('arena:' + event, data, (error, response) => {
        resolve(error || !response ? { error: 'The server did not respond. Try again.' } : response);
      });
    });
  }
  const seatKey = code => 'emberwild-seat-' + code;

  function choiceButton(group, field, value, label, content, color) {
    const node = element('button', content, color ? 'choice swatch' : 'choice');
    node.type = 'button';
    node.setAttribute('aria-label', label);
    if (color) node.style.setProperty('--swatch', color);
    node.addEventListener('click', () => {
      draft[field] = value;
      syncBuilder();
    });
    $(group).append(node);
    ui[field] ??= new Map();
    ui[field].set(value, node);
  }
  for (const [role, info] of Object.entries(classes)) choiceButton('classes', 'role', role, info.name, info.icon + ' ' + info.name);
  for (const race of races) choiceButton('races', 'race', race, race, race);
  colors.forEach((color, i) => choiceButton('colors', 'color', color, ['Copper', 'Lilac', 'Fern', 'Glacier', 'Rose', 'Honey'][i], '', color));
  skins.forEach((color, i) => choiceButton('skins', 'skin', color, ['Fair', 'Tan', 'Brown', 'Deep'][i], '', color));

  function syncBuilder() {
    for (const [field, buttons] of Object.entries(ui)) {
      for (const [key, node] of buttons) node.setAttribute('aria-pressed', key === draft[field]);
    }
    const role = classes[draft.role];
    $('role-title').textContent = role.title;
    $('role-stats').textContent = role.hp + ' health · ' + draft.race;
    $('move-list').replaceChildren(...[role.attack, role.skill, dash].map(move => {
      const line = element('div');
      line.append(element('strong', move[1] + ' ' + move[0] + ' '), document.createTextNode(move[3]));
      return line;
    }));
    Arena.preview($('preview'), draft, performance.now());
  }

  function setup(isEdit = false) {
    editing = isEdit;
    const isJoin = !editing && mode === 'join';
    const current = editing ? profiles.get(room.id) : null;
    if (current) draft = cleanProfile(current);
    $('fighter-name').value = draft.name === 'Fighter' ? '' : draft.name;
    $('room-code').value = codeFromUrl;
    $('room-code').required = isJoin;
    $('room-field').hidden = !isJoin;
    $('setup-title').textContent = editing ? 'Edit your fighter' : 'Choose your fighter';
    $('submit-fighter').textContent = editing ? 'Save fighter' : isJoin ? 'Join lobby' : 'Create room';
    $('cancel-edit').hidden = !editing;
    $('setup').querySelector('.back').hidden = editing;
    syncBuilder();
    show('setup');
  }

  $('room-code').addEventListener('input', event => { event.target.value = getCode(event.target.value); });
  $('profile-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const code = getCode($('room-code').value);
    if (mode === 'join' && !editing && code.length !== 4) return notify('Enter the four-character room code.');
    unlockSound();
    draft = cleanProfile({ ...draft, name: $('fighter-name').value });
    busy = $('submit-fighter').disabled = true;
    const address = editing ? 'profile' : mode === 'host' ? 'create' : 'join';
    const key = code && read(seatKey(code), sessionStorage);
    const response = await request(address, { code, key, profile: draft });
    busy = $('submit-fighter').disabled = false;
    if (response.error) return notify(response.error);
    save('emberwild-fighter', draft, localStorage);
    if (editing) {
      editing = false;
      renderLobby();
    } else enter(response);
  });

  function makeRow(p, results) {
    const item = element('li');
    const icon = element('span', classes[p.role].icon, 'roster-icon');
    icon.style.setProperty('--tone', p.color);
    const title = element('div', undefined, 'roster-name');
    title.append(element('strong', p.name + (p.id === room.id ? ' (you)' : '')));
    if (!results) title.append(element('small', p.race + ' ' + classes[p.role].name + (p.bot ? ' · Bot' : p.connected ? '' : ' · Offline')));
    item.append(icon, title);
    if (results) item.append(element('strong', p.score + ' KO' + (p.score === 1 ? '' : 's')));
    return item;
  }
  function enter(payload) {
    room = payload;
    canResume = true;
    profiles = new Map(payload.roster.map(p => [p.id, p]));
    if (payload.key) save(seatKey(payload.code), payload.key, sessionStorage);
    if (payload.key) {
      const address = new URL(location.href);
      address.searchParams.set('room', payload.code);
      history.replaceState(null, '', address);
    }
    $('qr').src = payload.qr;
    $('invite-code').textContent = payload.code;
    $('watch-link').href = '/arena/?watch=' + payload.code;
    $('watch-link').hidden = !payload.host || !payload.id;
    $('fullscreen-lobby').hidden = !!payload.id;
    notify('');
    if (payload.snapshot) ingest(payload.snapshot);
    else if (payload.phase === 'lobby') renderLobby();
    else show('match');
  }
  function renderLobby() {
    if (!room) return;
    show('lobby');
    const roster = [...profiles.values()];
    const count = roster.filter(p => p.connected).length;
    $('roster').replaceChildren(...roster.map(p => makeRow(p, false)));
    $('fighter-count').textContent = count + ' / 10';
    $('host-tip').textContent = room.host
      ? count < 2 ? 'Invite another fighter or add a bot to start.' : 'First to five knockouts wins. The round lasts up to 90 seconds.'
      : 'Waiting for the host to start the round.';
    $('start').hidden = $('add-bot').hidden = $('remove-bot').hidden = !room.host;
    $('start').disabled = count < 2;
    $('add-bot').disabled = roster.length >= 10;
    $('remove-bot').disabled = !roster.some(p => p.bot);
    $('edit').hidden = !room.id;
    unlockControls();
  }

  $('edit').addEventListener('click', () => setup(true));
  $('cancel-edit').addEventListener('click', () => { editing = false; renderLobby(); });
  async function command(action) {
    unlockSound();
    const response = await request('command', { action });
    if (response.error) notify(response.error);
  }
  for (const [id, action] of Object.entries({ start: 'start', 'add-bot': 'bot', 'remove-bot': 'remove', replay: 'start', 'return-lobby': 'lobby' })) {
    $(id).addEventListener('click', () => command(action));
  }
  function leave() {
    canResume = false;
    if (room) forget(seatKey(room.code), sessionStorage);
    socket.emit('arena:leave');
    location.replace('/arena/');
  }
  $('leave').addEventListener('click', leave);
  $('exit-match').addEventListener('click', leave);
  $('leave-results').addEventListener('click', leave);
  $('copy').addEventListener('click', async () => {
    if (!room) return;
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(room.url);
        return notify('Invite copied.');
      } catch { /* use selection on local HTTP */ }
    }
    const field = element('input');
    field.value = room.url;
    field.readOnly = true;
    Object.assign(field.style, { position: 'fixed', top: '0', opacity: '0' });
    document.body.append(field);
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* the URL is shown below */ }
    field.remove();
    $('copy').focus();
    notify(copied ? 'Invite copied.' : room.url, copied ? 2500 : 9500);
  });
  async function fullscreen() {
    if (document.fullscreenElement) return document.exitFullscreen();
    const node = document.documentElement;
    try {
      if (node.requestFullscreen) await node.requestFullscreen();
      else if (node.webkitRequestFullscreen) node.webkitRequestFullscreen();
      else notify('Fullscreen is unavailable in this browser.');
    } catch {
      notify('Fullscreen is unavailable in this browser.');
    }
  }
  $('fullscreen-lobby').addEventListener('click', fullscreen);
  $('fullscreen-match').addEventListener('click', fullscreen);
  $('match-menu').addEventListener('click', () => {
    $('match-options').hidden = !$('match-options').hidden;
    $('match-menu').setAttribute('aria-expanded', !$('match-options').hidden);
  });

  function resumeOrOpen() {
    if (!canResume || busy) return;
    const code = room?.code || watchCode || codeFromUrl;
    const key = room?.key || (!watchCode && code && read(seatKey(code), sessionStorage));
    if (key || watchCode) {
      busy = true;
      request('join', { code, key, watch: !!watchCode || !!room && !room.key }).then(result => {
        busy = false;
        if (!result.error) return enter(result);
        if (key && !socket.connected) return;
        if (code) forget(seatKey(code), sessionStorage);
        room = null;
        if (watchCode) show('home');
        else if (mode === 'join' || mode === 'host') setup();
        notify(result.error);
      });
    } else if (mode === 'screen') {
      busy = true;
      notify('Creating the big-screen room…', 0);
      request('create', { screen: true }).then(result => {
        busy = false;
        if (result.error) {
          show('home');
          return notify(result.error);
        }
        enter(result);
      });
    }
  }

  if (mode === 'join' || mode === 'host') setup();
  else show('home');
  socket.on('connect', () => {
    wasConnected = true;
    resumeOrOpen();
  });
  socket.on('connect_error', () => notify(wasConnected ? 'Reconnecting…' : 'Connecting to the game server…', 0));
  socket.on('disconnect', () => {
    unlockControls();
    if (room) notify('Connection lost. Reconnecting…', 0);
  });
  socket.on('arena:closed', () => {
    if (room) forget(seatKey(room.code), sessionStorage);
    room = null;
    canResume = false;
    frame = null;
    view.reset();
    show('home');
    notify('The host closed the room.');
  });
  socket.on('arena:room', state => {
    if (!room) return;
    profiles = new Map(state.roster.map(p => [p.id, p]));
    if (state.phase === 'lobby' && !editing) {
      frame = null;
      roundAt = -1;
      view.reset();
      renderLobby();
    }
  });

  const sorted = fighters => [...fighters].sort((a, b) => b.score - a.score || a.deaths - b.deaths)
    .filter(p => profiles.has(p.id)).map(p => ({ ...profiles.get(p.id), ...p }));

  function ingest(state) {
    if (!room) return;
    const phaseChanged = frame?.phase !== state.phase;
    const wasViewing = !$('match').hidden;
    if (editing) {
      editing = false;
      unlockControls();
    }
    if (!wasViewing || state.t < roundAt) {
      view.reset();
      unlockControls();
      ranking = feed = announcement = '';
      $('live-scores').replaceChildren();
      $('feed').replaceChildren();
      $('announcement').textContent = '';
      $('match-options').hidden = true;
    }
    frame = state;
    roundAt = state.t;
    view.update(state, room.id, profiles);
    show('match');
    if (!wasViewing) view.resize();
    const self = state.fighters.find(p => p.id === room.id);
    const profile = profiles.get(room.id);
    const play = !!profile && state.phase !== 'results';
    $('controls').hidden = !play;
    $('health-track').hidden = !self;
    $('hud-label').textContent = profile ? profile.name : 'Forest Shrine';
    if (self && profile) {
      const hp = classes[profile.role].hp;
      const canBat = self.bat && state.phase === 'playing';
      $('a').classList.toggle('ember-ready', canBat);
      $('health').style.width = self.hp / hp * 100 + '%';
      $('hud-health').textContent = self.hp + ' / ' + hp + ' HP';
      for (const [key, action] of Object.entries({ a: classes[profile.role].attack, s: classes[profile.role].skill, d: dash })) {
        const button = $(key);
        const bat = key === 'a' && canBat;
        const label = bat ? 'Bat ember' : action[0];
        if (button.dataset.label !== label) {
          button.dataset.label = label;
          button.querySelector('b').textContent = bat ? '✺' : action[1];
          button.querySelector('small').textContent = label;
          button.setAttribute('aria-label', label);
        }
        button.style.setProperty('--cool', (bat ? 0 : Math.min(100, self[key] / (action[2] * 10))) + '%');
      }
    } else $('hud-health').textContent = 'Room ' + room.code;
    const { ember } = state;
    const heat = ember.heat;
    const emberLabel = !ember.active ? 'Ember returns in ' + Math.max(1, Math.ceil(ember.left / 1000)) :
      heat === emberRules.maxHeat ? 'Ember overheated' : 'Emberball';
    $('ember-status').hidden = state.phase === 'countdown';
    $('ember-status').dataset.heat = heat;
    $('ember-status').setAttribute('aria-label', emberLabel + ', heat ' + heat + ' out of 4');
    if ($('ember-label').textContent !== emberLabel) $('ember-label').textContent = emberLabel;
    if ($('ember-heat').dataset.level !== String(heat)) {
      $('ember-heat').dataset.level = heat;
      $('ember-heat').style.setProperty('--ember-color', emberRules.colors[heat]);
      heatMarks.forEach((mark, i) => mark.classList.toggle('lit', i < heat));
    }

    const seconds = Math.ceil(Math.min(state.left, 90000) / 1000);
    $('time').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    const list = sorted(state.fighters);
    const leaders = list.slice(0, room.id ? 3 : 6);
    const rank = leaders.map(p => p.id + p.score).join(',');
    if (rank !== ranking) {
      ranking = rank;
      $('live-scores').replaceChildren(...leaders.map(p => {
        const li = element('li');
        const name = element('span', p.name);
        name.style.color = p.color;
        li.append(name, element('strong', p.score));
        return li;
      }));
    }
    const knockouts = JSON.stringify(state.kills);
    if (knockouts !== feed) {
      feed = knockouts;
      $('feed').replaceChildren(...state.kills.slice(-3).reverse().map(ko => {
        const row = element('li');
        const name = element('strong', ko.name);
        name.style.color = ko.color;
        row.append(name, document.createTextNode(' KO’d ' + ko.victim + (ko.cause === 'ember' ? ' with the ember' : '')));
        return row;
      }));
    }

    const message = state.phase === 'countdown' ? String(Math.max(1, Math.ceil((3000 - state.t) / 1000))) :
      state.phase === 'playing' && self && !self.hp ? 'Respawn in ' + Math.max(1, Math.ceil(self.respawn / 1000)) :
      state.phase === 'playing' && state.t < 3650 ? 'Fight!' : '';
    if (message !== announcement) {
      announcement = message;
      if (message.startsWith('Respawn')) $('announcement').replaceChildren(element('small', message));
      else $('announcement').textContent = message;
      if (state.phase === 'countdown') playTone('count');
      if (message === 'Fight!') playTone('start');
    }
    if (phaseChanged && state.phase === 'results') {
      unlockControls();
      $('match-options').hidden = true;
      $('standings').replaceChildren(...list.map(p => makeRow(p, true)));
      const winners = list.filter(p => state.winners.includes(p.id));
      $('victor').textContent = winners.length === 1 ? (winners[0].id === room.id ? 'You win!' : winners[0].name + ' wins!') : 'Round tied';
      $('replay').hidden = $('return-lobby').hidden = !room.host;
      $('waiting-replay').hidden = room.host;
      playTone('start');
    }
    $('results').hidden = state.phase !== 'results';
    for (const effect of state.effects.slice(0, 5)) {
      if (!room.id || effect.fighter === room.id || ['meteor', 'quake', 'ko'].includes(effect.kind) || effect.kind.startsWith('ember')) playTone(effect.kind, effect.amount);
    }
  }
  socket.on('arena:tick', ingest);

  function sendInput() {
    if (room?.id && socket.connected && ['countdown', 'playing'].includes(frame?.phase)) {
      socket.volatile.emit('arena:input', input);
    }
  }
  function updateInput() {
    const x = Number(pressed.has('KeyD') || pressed.has('ArrowRight')) - Number(pressed.has('KeyA') || pressed.has('ArrowLeft')) + axes.x;
    const y = Number(pressed.has('KeyS') || pressed.has('ArrowDown')) - Number(pressed.has('KeyW') || pressed.has('ArrowUp')) + axes.y;
    const length = Math.max(1, Math.hypot(x, y));
    input.x = x / length;
    input.y = y / length;
    input.attack = pointers.size > 0 || pressed.has('KeyJ');
    sendInput();
  }
  function unlockControls() {
    pressed.clear();
    pointers.clear();
    joystick = undefined;
    axes.x = axes.y = 0;
    $('knob').style.transform = '';
    updateInput();
  }
  function stickAt(event) {
    const bounds = $('stick').getBoundingClientRect();
    const dx = event.clientX - (bounds.left + bounds.width / 2);
    const dy = event.clientY - (bounds.top + bounds.height / 2);
    const radius = bounds.width * .31;
    const length = Math.hypot(dx, dy);
    const n = Math.max(radius, length);
    axes.x = length > 5 ? dx / n : 0;
    axes.y = length > 5 ? dy / n : 0;
    $('knob').style.transform = 'translate(' + axes.x * radius + 'px,' + axes.y * radius + 'px)';
    updateInput();
  }
  const stick = $('stick');
  stick.addEventListener('pointerdown', event => {
    if (joystick !== undefined || event.button > 0) return;
    event.preventDefault();
    unlockSound();
    joystick = event.pointerId;
    stick.setPointerCapture(joystick);
    stickAt(event);
  });
  stick.addEventListener('pointermove', event => {
    if (event.pointerId === joystick) stickAt(event);
  });
  for (const type of ['lostpointercapture', 'pointerup', 'pointercancel']) {
    stick.addEventListener(type, event => {
      if (event.pointerId !== joystick) return;
      joystick = undefined;
      axes.x = axes.y = 0;
      $('knob').style.transform = '';
      updateInput();
    });
  }
  function cast(key) {
    if (room?.id && socket.connected && frame?.phase === 'playing') socket.emit('arena:cast', key);
  }
  for (const key of ['a', 's', 'd']) {
    const button = $(key);
    button.addEventListener('pointerdown', event => {
      if (event.button > 0) return;
      event.preventDefault();
      unlockSound();
      cast(key);
      if (key === 'a') {
        button.setPointerCapture(event.pointerId);
        pointers.add(event.pointerId);
        updateInput();
      }
    });
    button.addEventListener('click', event => { if (event.detail === 0 && !event.pointerType) cast(key); });
    if (key === 'a') {
      for (const type of ['lostpointercapture', 'pointerup', 'pointercancel']) {
        button.addEventListener(type, event => {
          pointers.delete(event.pointerId);
          updateInput();
        });
      }
    }
  }
  const accepted = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ...Object.keys(keyFor)]);
  window.addEventListener('keydown', event => {
    if ($('controls').hidden || !accepted.has(event.code) || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('button, input, a')) return;
    event.preventDefault();
    if (event.repeat) return;
    pressed.add(event.code);
    unlockSound();
    if (keyFor[event.code]) cast(keyFor[event.code]);
    updateInput();
  });
  window.addEventListener('keyup', event => {
    if (pressed.delete(event.code)) updateInput();
  });
  window.addEventListener('blur', unlockControls);
  document.addEventListener('visibilitychange', () => { if (document.hidden) unlockControls(); });
  window.setInterval(sendInput, 45);

  function unlockSound() {
    if (!sound) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio && !audio) audio = new Audio();
    if (audio?.state === 'suspended') audio.resume().catch(() => {});
  }
  function syncSound() {
    for (const node of [$('sound'), $('sound-match')]) {
      node.textContent = sound ? 'Sound on' : 'Sound off';
      node.setAttribute('aria-pressed', sound);
    }
  }
  for (const node of [$('sound'), $('sound-match')]) node.addEventListener('click', () => {
    sound = !sound;
    save('emberwild-sound', sound, localStorage);
    syncSound();
    unlockSound();
    if (sound) playTone('count');
  });
  syncSound();

  const tones = {
    cast: [430, 200, .08, .065, 'triangle'], slash: [260, 82, .12, .12, 'sawtooth'], quake: [112, 40, .32, .26, 'triangle'],
    meteor: [157, 40, .38, .25, 'sawtooth'], bloom: [440, 680, .27, .11, 'triangle'], volley: [645, 152, .15, .10, 'triangle'],
    hit: [142, 65, .11, .12, 'triangle'], ko: [340, 91, .32, .16, 'triangle'], heal: [580, 880, .24, .11, 'sine'],
    emberReady: [320, 690, .22, .12, 'sine'], emberBat: [810, 330, .17, .17, 'triangle'],
    emberBounce: [590, 270, .09, .085, 'sine'], emberBurst: [119, 39, .36, .25, 'triangle'],
    emberFade: [330, 140, .18, .055, 'sine'], dash: [430, 91, .15, .08, 'triangle'], count: [462, 440, .11, .13, 'sine'], start: [450, 710, .32, .16, 'triangle']
  };
  function playTone(kind, strength) {
    if (!sound || audio?.state !== 'running') return;
    const [from, to, duration, volume, wave] = tones[kind] || tones.cast;
    const pitch = kind === 'emberBat' ? .85 + .12 * strength : 1;
    const at = audio.currentTime;
    if (at - lastTone < .05 && ['cast', 'hit'].includes(kind)) return;
    lastTone = at;
    const voice = audio.createOscillator();
    const gain = audio.createGain();
    voice.type = wave;
    voice.frequency.setValueAtTime(from * pitch, at);
    voice.frequency.exponentialRampToValueAtTime(to * pitch, at + duration);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    voice.connect(gain).connect(audio.destination);
    voice.start();
    voice.stop(at + duration);
  }

  let lastPreview = 0;
  function paint(now) {
    if (!$('match').hidden) view.draw(now);
    if (!$('setup').hidden && now - lastPreview > 31) {
      lastPreview = now;
      Arena.preview($('preview'), draft, now);
    }
    requestAnimationFrame(paint);
  }
  requestAnimationFrame(paint);
})();
