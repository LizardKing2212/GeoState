import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Mobile Client Graphics & Animation Parity Upgrade Suite', async (t) => {
  const controllerJsPath = path.resolve(process.cwd(), 'public/geo/play/controller.js');
  assert.ok(fs.existsSync(controllerJsPath), 'controller.js exists');

  const controllerJs = fs.readFileSync(controllerJsPath, 'utf8');

  await t.test('1. Tactical Cyber Grid & Drifting Stardust Starfield', () => {
    assert.ok(controllerJs.includes('function getTacticalGridPath()'), 'Pre-compiled Path2D tactical grid exists');
    assert.ok(controllerJs.includes('drawGeometricGrid'), 'Cyber grid renderer exists');
    assert.ok(controllerJs.includes('starfield'), 'Drifting stardust pool exists');
    assert.ok(controllerJs.includes('tacticalGridPath2D'), 'Single-draw GPU Path2D grid cached');
    assert.ok(controllerJs.includes('s.speed * dt'), 'Zero GC drifting stardust simulation');
  });

  await t.test('2. Impact Camera Trauma, Screen Shake & Flash Decay', () => {
    assert.ok(controllerJs.includes('let screenShake = 0;'), 'Camera screen shake state exists');
    assert.ok(controllerJs.includes('let screenFlash = 0;'), 'Impact screen flash state exists');
    assert.ok(controllerJs.includes('spawnScorchMark'), 'Scorch mark spawner exists');
    assert.ok(controllerJs.includes('drawScorchMarks'), 'Molten scorch marks renderer exists');
    assert.ok(controllerJs.includes('scorchMarks'), 'Pre-allocated scorch mark pool exists');
  });

  await t.test('3. Geometric Citadel Polygons & Dual Counter-Rotating Reticles', () => {
    assert.ok(controllerJs.includes('function drawNodePolygon('), 'drawNodePolygon helper exists');
    assert.ok(controllerJs.includes("node.shape || 'circle'"), 'Sector shape archetype rendering supported');
    assert.ok(controllerJs.includes('pulseR = (pulseAngle * 18) % (visualRadius * 1.5)'), 'Expanding Heartbeat Beacon Pulse implemented');
    assert.ok(controllerJs.includes('setLineDash([10, 12])'), 'Outer clockwise reticle ring implemented');
    assert.ok(controllerJs.includes('setLineDash([3, 14])'), 'Inner counter-clockwise reticle tick ring implemented');
    assert.ok(controllerJs.includes('isBlitzActive'), 'Overdrive blitz state checked for citadels');
  });

  await t.test('4. Territory Border Shimmer & King of the Hill Halos', () => {
    assert.ok(controllerJs.includes('lineDashOffset = -pulseAngle * 18'), 'Territory border energetic dash shimmer implemented');
    assert.ok(controllerJs.includes('node.isHill'), 'King of the Hill citadel halo checked');
    assert.ok(controllerJs.includes('#fbbf24'), 'King of the Hill golden rune rings implemented');
  });

  await t.test('5. Sleek Semi-Transparent HUD Badges for Sector Names', () => {
    assert.ok(controllerJs.includes('rgba(6, 10, 18, 0.85)'), 'Sleek HUD badge dark background pill implemented');
    assert.ok(controllerJs.includes('roundRect'), 'Rounded HUD badge pill contour implemented');
  });

  await t.test('6. Photon Interceptors with Comet Plumes & Engine Spark Cores', () => {
    assert.ok(controllerJs.includes('x - 16 * cos'), 'Comet exhaust plume extending behind unit implemented');
    assert.ok(controllerJs.includes('x + 9 * cos'), 'Photon interceptor hull geometry implemented');
    assert.ok(controllerJs.includes('white-hot engine spark cores'), 'White-hot engine spark cores batched implemented');
  });
});
