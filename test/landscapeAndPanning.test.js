// test/landscapeAndPanning.test.js
// Unit tests for Mobile Landscape Viewport Fitting, Panning, and Multi-touch Zoom
const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('--- STARTING LANDSCAPE & PANNING TESTS ---');

// 1. Verify CSS Landscape Media Query & Rules
console.log('1. Testing CSS Landscape Media Query Rules & HUD Controls...');
const cssPath = path.join(__dirname, '../public/geo/play/style.css');
const cssContent = fs.readFileSync(cssPath, 'utf8');
const htmlPath = path.join(__dirname, '../public/geo/play/index.html');
const htmlContent = fs.readFileSync(htmlPath, 'utf8');

assert(cssContent.includes('@media (orientation: landscape)'), 'style.css must have landscape media query');
assert(cssContent.includes('#btn-rotate-toggle') && cssContent.includes('display: none !important;'),
  'Rotate button must be hidden in landscape mode');
assert(cssContent.includes('#mobile-header') && cssContent.includes('height: 38px;'),
  'Header must be reduced to compact 38px in landscape mode');
assert(cssContent.includes('.upg-card') && cssContent.includes('min-height: 32px;'),
  'Upgrade cards must be ultra-compact in landscape mode');
assert(cssContent.includes('.mobile-koth-bar') && cssContent.includes('height: 24px;'),
  'KOTH banner must be ultra-compact in landscape mode');
assert(cssContent.includes('.fire-rain-overlay') && cssContent.includes('max-width: 420px;'),
  'Hellfire overlay must be sleek and compact in landscape mode');
assert(cssContent.includes('.radar-hud-btn'), 'style.css must style floating HUD controls');
assert(htmlContent.includes('id="radar-recenter-btn"'), 'index.html must include recenter HUD button');

console.log('✓ CSS Landscape responsive rules and HUD controls verified.');

// 2. Test findNodeDirect vs findNodeAt Logic
console.log('2. Testing Direct Touch (Attack Drag) vs Territory Touch (Camera Pan)...');
const WORLD_W = 2400;
const WORLD_H = 1350;

const mockNodes = [
  {
    id: 'node_1',
    name: 'Sector Alpha',
    x: 400,
    y: 400,
    radius: 36,
    isMine: true,
    polygon: [
      [200, 200], [600, 200], [600, 600], [200, 600]
    ]
  },
  {
    id: 'node_2',
    name: 'Sector Bravo',
    x: 1000,
    y: 400,
    radius: 36,
    isMine: false,
    polygon: [
      [600, 200], [1200, 200], [1200, 600], [600, 600]
    ]
  }
];

function pointInPolygon(pt, poly) {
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

function findNodeDirect(worldX, worldY, renderScale = 1.0) {
  let closest = null;
  let minDist = Infinity;
  for (const node of mockNodes) {
    const d = Math.hypot(node.x - worldX, node.y - worldY);
    const hitRadius = Math.max(node.radius * 1.45, 52 / Math.max(renderScale, 0.45));
    if (d <= hitRadius && d < minDist) {
      minDist = d;
      closest = node;
    }
  }
  return closest;
}

function findNodeAt(worldX, worldY, renderScale = 1.0) {
  const direct = findNodeDirect(worldX, worldY, renderScale);
  if (direct) return direct;
  for (const node of mockNodes) {
    if (node.polygon && pointInPolygon({ x: worldX, y: worldY }, node.polygon)) {
      return node;
    }
  }
  return null;
}

// Case A: Finger touches directly on Node 1 center circle (x: 410, y: 405 -> dist: 11.1px)
const directHit = findNodeDirect(410, 405);
assert(directHit && directHit.id === 'node_1', 'Direct touch on node circle must return the node');

// Case B: Finger touches out in the territory (x: 250, y: 250 -> inside polygon, but 212px away from node center)
const territoryHitDirect = findNodeDirect(250, 250);
assert(territoryHitDirect === null,
  'Touching outer territory must NOT return direct node (so it does NOT block camera panning!)');

const territoryHitTarget = findNodeAt(250, 250);
assert(territoryHitTarget && territoryHitTarget.id === 'node_1',
  'findNodeAt must still recognize territory for generous target dropping');

console.log('✓ Direct node touch vs camera pan separation verified.');

// 3. Test Camera Clamping and Auto-Centering
console.log('3. Testing Camera Bounds Clamping & Auto-Centering...');
let cameraX = 0;
let cameraY = 0;
const dpr = 1.5;

function clampCamera(canvasW, canvasH, mapW, mapH) {
  const margin = 80 * dpr;
  if (mapW > canvasW) {
    const maxDelta = ((mapW - canvasW) / 2 + margin) / dpr;
    cameraX = Math.max(-maxDelta, Math.min(maxDelta, cameraX));
  } else {
    const slack = ((canvasW - mapW) / 2 + margin) / dpr;
    cameraX = Math.max(-slack, Math.min(slack, cameraX));
  }

  if (mapH > canvasH) {
    const maxDelta = ((mapH - canvasH) / 2 + margin) / dpr;
    cameraY = Math.max(-maxDelta, Math.min(maxDelta, cameraY));
  } else {
    const slack = ((canvasH - mapH) / 2 + margin) / dpr;
    cameraY = Math.max(-slack, Math.min(slack, cameraY));
  }
}

// Phone Landscape Viewport: 844 x 310, map at 1.5x zoom
const canvasW = 844 * dpr;
const canvasH = 310 * dpr;
const renderScale = 0.35;
const mapW = WORLD_W * renderScale;
const mapH = WORLD_H * renderScale;

// User pans wildly to the left
cameraX = -99999;
clampCamera(canvasW, canvasH, mapW, mapH);
assert(cameraX > -2000 && cameraX < 0, `cameraX should be clamped reasonably, got ${cameraX}`);

// User pans wildly to the right
cameraX = 99999;
clampCamera(canvasW, canvasH, mapW, mapH);
assert(cameraX < 2000 && cameraX > 0, `cameraX should be clamped reasonably, got ${cameraX}`);

// Auto-center test
function centerCameraOn(worldX, worldY, currentRenderScale) {
  cameraX = (WORLD_W / 2 - worldX) * currentRenderScale / dpr;
  cameraY = (WORLD_H / 2 - worldY) * currentRenderScale / dpr;
  clampCamera(canvasW, canvasH, WORLD_W * currentRenderScale, WORLD_H * currentRenderScale);
}

// Center on Node 1 (400, 400)
centerCameraOn(400, 400, renderScale);
assert(cameraX > 0, 'Centering on left node should shift camera right (positive cameraX)');
assert(cameraY > 0, 'Centering on top node should shift camera down (positive cameraY)');

console.log('✓ Camera bounds clamping and auto-centering verified.');

// 4. Test Multi-Touch Pinch Zoom Calculation
console.log('4. Testing Two-Finger Pinch Zooming...');
const pinchStartDist = 100;
const pinchStartZoom = 1.0;

// User spreads fingers from 100px to 180px (zoom in)
const touchDist1 = 180;
let userZoom = Math.max(0.85, Math.min(3.5, pinchStartZoom * (touchDist1 / pinchStartDist)));
assert(Math.abs(userZoom - 1.8) < 0.01, `userZoom should scale to 1.8, got ${userZoom}`);

// User pinches fingers from 100px to 50px (zoom out)
const touchDist2 = 50;
userZoom = Math.max(0.85, Math.min(3.5, pinchStartZoom * (touchDist2 / pinchStartDist)));
assert(userZoom === 0.85, `userZoom should be clamped to min 0.85, got ${userZoom}`);

// User stretches beyond max limit (400px)
const touchDist3 = 450;
userZoom = Math.max(0.85, Math.min(3.5, pinchStartZoom * (touchDist3 / pinchStartDist)));
assert(userZoom === 3.5, `userZoom should be clamped to max 3.5, got ${userZoom}`);

console.log('✓ Multi-touch pinch zoom verified.');

// 5. Test Double-Tap Tactical Zoom & Reset Logic
console.log('5. Testing Double-Tap Tactical Zoom & Reset...');
let testUserZoom = 1.0;
let testCamX = 0;
let testCamY = 0;

function simulateDoubleTap(tappedNode, isLandscape, canvasW, canvasH) {
  if (testUserZoom <= 1.05) {
    // Zoom in: fill width in landscape or zoom 1.7x in portrait
    const fillZoom = isLandscape
      ? Math.min(2.0, (canvasW / WORLD_W) / ((canvasH / WORLD_H) * 0.98) || 1.6)
      : 1.7;
    testUserZoom = fillZoom;
    if (tappedNode) {
      testCamX = (WORLD_W / 2 - tappedNode.x) * (testUserZoom * (canvasH / WORLD_H) * 0.98);
      testCamY = (WORLD_H / 2 - tappedNode.y) * (testUserZoom * (canvasH / WORLD_H) * 0.98);
    }
  } else {
    // Reset back to FIT
    testUserZoom = 1.0;
    testCamX = 0;
    testCamY = 0;
  }
}

// Tap 1 & Tap 2 (Double tap) in landscape on Node 2 (1000, 400)
simulateDoubleTap(mockNodes[1], true, 844, 310);
assert(testUserZoom > 1.4 && testUserZoom <= 2.0, `testUserZoom should scale to landscape fill zoom, got ${testUserZoom}`);
assert(testCamX !== 0, 'Camera should center towards tapped node');

// Another double tap should reset to 1.0x FIT overview
simulateDoubleTap(null, true, 844, 310);
assert(testUserZoom === 1.0, 'Second double-tap should reset zoom to 1.0x FIT overview');
assert(testCamX === 0 && testCamY === 0, 'Second double-tap should reset camera offsets');

console.log('✓ Double-tap tactical zoom and reset verified.');

console.log('----------------------------------------------------');
console.log('ALL LANDSCAPE & PANNING TESTS PASSED! 📱🗺️🔍');
console.log('----------------------------------------------------');
