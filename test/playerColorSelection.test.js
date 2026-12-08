// test/playerColorSelection.test.js
// Unit tests for Player Color Selection, Unique Color Enforcement, and Fullscreen Over Search Bar

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const GeoRoom = require('../server/geostate/GeoRoom');
const GEO_CONSTANTS = require('../shared/geoConstants');

console.log('--- STARTING PLAYER COLOR SELECTION & FULLSCREEN TESTS ---');

// 1. Test Player Joins and Unique Color Assignment
console.log('1. Testing Player Joins and Unique Color Assignment...');
const room = new GeoRoom('COLR', 'host_1');

const p1 = room.addPlayer('player_1', 'Commander Alpha');
assert(p1.success, 'Player 1 should join');
assert.strictEqual(p1.player.color.id, 'crimson', 'Player 1 gets first color (crimson)');

const p2 = room.addPlayer('player_2', 'Commander Bravo');
assert(p2.success, 'Player 2 should join');
assert.strictEqual(p2.player.color.id, 'cyan', 'Player 2 gets second color (cyan)');
assert.notStrictEqual(p1.player.color.id, p2.player.color.id, 'Players must not have the same color');

console.log('✓ Unique initial color assignment verified.');

// 2. Test Player Changing Color to Available Color
console.log('2. Testing Player Changing Color to Available Color...');
const resChange = room.setPlayerColor('player_1', 'lime');
assert(resChange.success, 'Player 1 should switch to lime');
assert.strictEqual(resChange.color.id, 'lime', 'New color should be lime');
assert.strictEqual(room.players.get('player_1').color.id, 'lime', 'Room state must reflect lime');

console.log('✓ Player color change to free color verified.');

// 3. Test Preventing Two Players Having the Same Color
console.log('3. Testing Duplicate Color Rejection...');
// Player 2 attempts to pick lime (already owned by Player 1)
const resDuplicate = room.setPlayerColor('player_2', 'lime');
assert.strictEqual(resDuplicate.success, false, 'Player 2 picking Player 1 color must be rejected');
assert(resDuplicate.message.includes('already taken'), 'Error message must state color is taken');
assert.strictEqual(room.players.get('player_2').color.id, 'cyan', 'Player 2 color must remain cyan');

// Player 1 attempts to pick cyan (already owned by Player 2)
const resDuplicate2 = room.setPlayerColor('player_1', 'cyan');
assert.strictEqual(resDuplicate2.success, false, 'Player 1 picking Player 2 color must be rejected');
assert.strictEqual(room.players.get('player_1').color.id, 'lime', 'Player 1 color must remain lime');

console.log('✓ Duplicate color rejection strictly enforced.');

// 4. Test AI Bot Color Yielding to Human Player
console.log('4. Testing AI Bot Color Yielding to Human Player...');
const b1 = room.addAIBot();
assert(b1.success, 'Bot should be added');
const botInitialColorId = b1.bot.color.id;
// Bot took the first available color (crimson, since p1 switched to lime and p2 has cyan)
assert.strictEqual(botInitialColorId, 'crimson', 'Bot takes first available color');

// Player 2 wants to take crimson (which bot currently holds)
const resStealBot = room.setPlayerColor('player_2', 'crimson');
assert(resStealBot.success, 'Player 2 should successfully claim crimson');
assert.strictEqual(room.players.get('player_2').color.id, 'crimson', 'Player 2 should now be crimson');

// Bot must have been reassigned to a different unused color
const updatedBot = room.aiBots.get(b1.bot.id);
assert.notStrictEqual(updatedBot.color.id, 'crimson', 'Bot must have yielded crimson');
assert.notStrictEqual(updatedBot.color.id, 'lime', 'Bot must not take Player 1 color');
console.log(`✓ Bot yielded crimson and reassigned to: ${updatedBot.color.name} (${updatedBot.color.id})`);

// 5. Test Color Cannot Be Changed After Match Starts
console.log('5. Testing Color Lock Once Game Starts...');
room.startGame();
assert.strictEqual(room.state, 'playing');

const resDuringGame = room.setPlayerColor('player_1', 'violet');
assert.strictEqual(resDuringGame.success, false, 'Color cannot be changed during match');
assert(resDuringGame.message.includes('during match') || resDuringGame.message.includes('progress'));

console.log('✓ In-game color lock verified.');

// 6. Test Preferred Color on Join
console.log('6. Testing Preferred Color on Join...');
const room2 = new GeoRoom('COL2', 'host_2');
const joinWithPref = room2.addPlayer('player_pref', 'Commander Amber', 'amber');
assert(joinWithPref.success, 'Join with preferred color should succeed');
assert.strictEqual(joinWithPref.player.color.id, 'amber', 'Player should receive preferred color amber');

// Second player tries to join with amber preferred
const joinWithTakenPref = room2.addPlayer('player_pref2', 'Commander Other', 'amber');
assert(joinWithTakenPref.success, 'Join should succeed');
assert.notStrictEqual(joinWithTakenPref.player.color.id, 'amber', 'Taken preferred color must not be assigned');
assert.strictEqual(joinWithTakenPref.player.color.id, 'crimson', 'Player gets first available color');

console.log('✓ Preferred color join logic verified.');

// 7. Verify Client HTML and CSS for Color Palette and Fullscreen
console.log('7. Testing HTML and CSS for Color Palette and Fullscreen...');
const htmlPath = path.join(__dirname, '../public/geo/play/index.html');
const cssPath = path.join(__dirname, '../public/geo/play/style.css');
const htmlContent = fs.readFileSync(htmlPath, 'utf8');
const cssContent = fs.readFileSync(cssPath, 'utf8');

assert(htmlContent.includes('id="lobby-color-palette"'), 'index.html must have lobby-color-palette');
assert(htmlContent.includes('id="join-color-palette"'), 'index.html must have join-color-palette');
assert(htmlContent.includes('id="btn-fullscreen"'), 'index.html must have btn-fullscreen');

assert(cssContent.includes('.color-swatch-btn'), 'style.css must style color swatches');
assert(cssContent.includes('.color-swatch-btn.taken'), 'style.css must style taken colors');
assert(cssContent.includes('.color-swatch-btn.selected'), 'style.css must style selected color');
assert(cssContent.includes(':fullscreen') && cssContent.includes(':-webkit-full-screen'),
  'style.css must include fullscreen rules to expand over the search bar');

console.log('✓ Client HTML and CSS color & fullscreen rules verified.');

console.log('----------------------------------------------------');
console.log('ALL PLAYER COLOR SELECTION & FULLSCREEN TESTS PASSED! 🎨⛶✨');
console.log('----------------------------------------------------');
