const GEO_CONSTANTS = require('../../shared/geoConstants');

class GeoMapGenerator {
  /**
   * Sutherland-Hodgman convex polygon clipper
   */
  static clipPolygon(poly, M, N) {
    if (!poly || poly.length === 0) return [];
    const out = [];
    const len = poly.length;
    for (let i = 0; i < len; i++) {
      const A = poly[i];
      const B = poly[(i + 1) % len];
      const inA = (A[0] - M[0]) * N[0] + (A[1] - M[1]) * N[1] >= -1e-5;
      const inB = (B[0] - M[0]) * N[0] + (B[1] - M[1]) * N[1] >= -1e-5;

      if (inA && inB) {
        out.push(B);
      } else if (inA && !inB) {
        const denom = (B[0] - A[0]) * N[0] + (B[1] - A[1]) * N[1];
        if (Math.abs(denom) > 1e-9) {
          const t = ((M[0] - A[0]) * N[0] + (M[1] - A[1]) * N[1]) / denom;
          out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
        }
      } else if (!inA && inB) {
        const denom = (B[0] - A[0]) * N[0] + (B[1] - A[1]) * N[1];
        if (Math.abs(denom) > 1e-9) {
          const t = ((M[0] - A[0]) * N[0] + (M[1] - A[1]) * N[1]) / denom;
          out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
        }
        out.push(B);
      }
    }
    return out;
  }

  /**
   * Computes Voronoi territory polygons with inset borders for all nodes
   */
  static computeTerritoryPolygons(nodes, W, H, margin = 30, insetFactor = 0.95) {
    nodes.forEach((n, i) => {
      let poly = [
        [margin, margin],
        [W - margin, margin],
        [W - margin, H - margin],
        [margin, H - margin]
      ];

      nodes.forEach((other, j) => {
        if (i === j) return;
        const M = [(n.x + other.x) / 2, (n.y + other.y) / 2];
        const N = [n.x - other.x, n.y - other.y];
        poly = GeoMapGenerator.clipPolygon(poly, M, N);
      });

      const cx = n.x;
      const cy = n.y;
      n.polygon = poly.map(pt => [
        Math.round(cx + (pt[0] - cx) * insetFactor),
        Math.round(cy + (pt[1] - cy) * insetFactor)
      ]);
    });
  }

  static createCoreNode({ id, name, x, y, type, garrison, isCenterNode = false, zone = 'center' }) {
    const typeInfo = GEO_CONSTANTS.NODE_TYPES[type];
    return {
      id,
      name,
      baseName: name,
      x: Math.round(x),
      y: Math.round(y),
      type,
      radius: typeInfo.radius,
      garrison,
      initialGarrison: garrison,
      maxGarrison: GEO_CONSTANTS.UPGRADES.fortify.levels[0].cap,
      owner: null,
      isStartingSlot: false,
      isHill: false,
      isCenterNode,
      zone,
      shape: typeInfo.shape,
      baseGenRate: typeInfo.baseGenRate,
      energyPerSec: typeInfo.energyPerSec
    };
  }

  static createStartingSlots(angles, centerX, centerY, radiusX, radiusY, zoneFn = () => 'perimeter') {
    const slots = [];
    angles.forEach((angle, idx) => {
      const px = Math.round(centerX + Math.cos(angle) * radiusX);
      const py = Math.round(centerY + Math.sin(angle) * radiusY);
      const cap = GEO_CONSTANTS.NODE_TYPES.capital;
      slots.push({
        id: `node_start_${idx}`,
        name: `Citadel ${String.fromCharCode(65 + idx)}`,
        x: px,
        y: py,
        type: 'capital',
        radius: cap.radius,
        garrison: 35,
        initialGarrison: 35,
        maxGarrison: GEO_CONSTANTS.UPGRADES.fortify.levels[0].cap,
        owner: null,
        isStartingSlot: true,
        slotIndex: idx,
        zone: zoneFn(idx, px, py),
        shape: cap.shape,
        baseGenRate: cap.baseGenRate,
        energyPerSec: cap.energyPerSec
      });
    });
    return slots;
  }

  static fillSectors({
    nodes,
    targetCount,
    minDistance,
    sampleCandidate,
    defaultZone = 'neutral'
  }) {
    const types = ['nexus', 'outpost', 'outpost', 'fortress', 'outpost'];
    let nodeIndex = 1;
    let attempts = 0;
    let activeMinDist = minDistance;

    while (nodes.length < targetCount && attempts < 4500) {
      attempts++;
      // Relax spacing slightly only if very dense maps struggle to place final sectors
      if (attempts === 2000) activeMinDist = Math.max(105, Math.round(minDistance * 0.85));
      if (attempts === 3200) activeMinDist = Math.max(88, Math.round(minDistance * 0.72));

      const cand = sampleCandidate(attempts, nodeIndex);
      if (!cand) continue;

      const cx = Math.max(120, Math.min(GEO_CONSTANTS.WORLD_WIDTH - 120, Math.round(cand.x)));
      const cy = Math.max(100, Math.min(GEO_CONSTANTS.WORLD_HEIGHT - 100, Math.round(cand.y)));

      let tooClose = false;
      for (const n of nodes) {
        if (Math.hypot(cx - n.x, cy - n.y) < activeMinDist) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const typeKey = types[nodeIndex % types.length];
      const typeInfo = GEO_CONSTANTS.NODE_TYPES[typeKey];
      const garrison = Math.floor(Math.random() * 12) + 10;

      nodes.push({
        id: `node_sec_${nodeIndex}`,
        name: `Sector ${nodeIndex < 10 ? '0' + nodeIndex : nodeIndex}`,
        x: cx,
        y: cy,
        type: typeKey,
        radius: typeInfo.radius,
        garrison,
        initialGarrison: garrison,
        maxGarrison: GEO_CONSTANTS.UPGRADES.fortify.levels[0].cap,
        owner: null,
        isStartingSlot: false,
        zone: cand.zone || defaultZone,
        shape: typeInfo.shape,
        baseGenRate: typeInfo.baseGenRate,
        energyPerSec: typeInfo.energyPerSec
      });
      nodeIndex++;
    }
  }

  static buildConnections(nodes, mapStyle) {
    const connections = [];
    const connectionKeySet = new Set();
    const maxLinkDist = mapStyle === 'twin_galaxies' ? 560 : 480;

    function canConnect(a, b) {
      if (mapStyle === 'twin_galaxies') {
        const aBridge = a.zone === 'bridge';
        const bBridge = b.zone === 'bridge';
        // Never jump across the dark rift without passing through a bridge chokepoint
        if (!aBridge && !bBridge && a.zone !== b.zone) return false;
      }
      return true;
    }

    for (let i = 0; i < nodes.length; i++) {
      const neighbors = [];
      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        if (!canConnect(nodes[i], nodes[j])) continue;
        const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
        if (d <= maxLinkDist) {
          neighbors.push({ idx: j, d });
        }
      }

      neighbors.sort((a, b) => a.d - b.d);
      const maxLinks = nodes[i].zone === 'bridge' ? 4 : 3;
      for (let k = 0; k < Math.min(maxLinks, neighbors.length); k++) {
        const j = neighbors[k].idx;
        const key = i < j ? `${nodes[i].id}_${nodes[j].id}` : `${nodes[j].id}_${nodes[i].id}`;
        if (!connectionKeySet.has(key)) {
          connectionKeySet.add(key);
          connections.push({
            id: key,
            from: nodes[i].id,
            to: nodes[j].id,
            fromX: nodes[i].x,
            fromY: nodes[i].y,
            toX: nodes[j].x,
            toY: nodes[j].y,
            distance: neighbors[k].d
          });
        }
      }
    }

    return connections;
  }

  /**
   * Generates a balanced strategic geometric map
   * @param {string} preset - 'standard' (24), 'large' (34), 'epic' (42), 'colossal' (54)
   * @param {string} mapStyle - 'constellation' | 'twin_galaxies' | 'ring_belt' | 'quadrants'
   */
  static generateMap(preset = 'large', mapStyle = 'constellation') {
    const W = GEO_CONSTANTS.WORLD_WIDTH;
    const H = GEO_CONSTANTS.WORLD_HEIGHT;
    const validStyles = ['constellation', 'twin_galaxies', 'ring_belt', 'quadrants'];
    const resolvedStyle = validStyles.includes(mapStyle) ? mapStyle : 'constellation';

    let targetCount = 34;
    let minDistance = 195;
    let marginX = 180;
    let marginY = 140;

    if (preset === 'standard') {
      targetCount = 24;
      minDistance = 210;
    } else if (preset === 'epic') {
      targetCount = 42;
      minDistance = 175;
    } else if (preset === 'colossal' || preset === 'massive') {
      targetCount = 54;
      minDistance = 145;
      marginX = 140;
      marginY = 110;
    }

    const usableW = W - marginX * 2;
    const usableH = H - marginY * 2;
    const centerX = W / 2;
    const centerY = H / 2;
    const radiusX = usableW * 0.44;
    const radiusY = usableH * 0.42;

    let startingSlots = [];
    const nodes = [];

    if (resolvedStyle === 'twin_galaxies') {
      // 5 perimeter slots on Right arc, 5 on Left arc -> 2 & 4 players split evenly across both galaxies!
      const deg = d => (d * Math.PI) / 180;
      const twinAngles = [
        deg(-20), deg(-55), deg(30), deg(58), deg(0),
        deg(160), deg(125), deg(210), deg(238), deg(180)
      ];
      startingSlots = GeoMapGenerator.createStartingSlots(
        twinAngles,
        centerX,
        centerY,
        radiusX,
        radiusY,
        (_idx, px) => (px < centerX ? 'left' : 'right')
      );
      nodes.push(...startingSlots);

      // 3 Bridge Chokepoints across the central dark rift
      nodes.push(
        GeoMapGenerator.createCoreNode({
          id: 'node_core_0',
          name: 'Omega Nexus',
          x: centerX,
          y: centerY,
          type: 'capital',
          garrison: 40,
          isCenterNode: true,
          zone: 'bridge'
        }),
        GeoMapGenerator.createCoreNode({
          id: 'node_core_1',
          name: 'North Bridge',
          x: centerX,
          y: centerY - usableH * 0.28,
          type: 'fortress',
          garrison: 26,
          zone: 'bridge'
        }),
        GeoMapGenerator.createCoreNode({
          id: 'node_core_2',
          name: 'South Bridge',
          x: centerX,
          y: centerY + usableH * 0.28,
          type: 'fortress',
          garrison: 26,
          zone: 'bridge'
        })
      );

      GeoMapGenerator.fillSectors({
        nodes,
        targetCount,
        minDistance: Math.min(minDistance, 185),
        sampleCandidate: (_attempt, idx) => {
          const isLeft = idx % 2 === 1;
          const xMin = isLeft ? marginX : centerX + 210;
          const xMax = isLeft ? centerX - 210 : W - marginX;
          return {
            x: xMin + Math.random() * Math.max(80, xMax - xMin),
            y: marginY + Math.random() * usableH,
            zone: isLeft ? 'left' : 'right'
          };
        }
      });
    } else if (resolvedStyle === 'ring_belt') {
      const perimeterAngles = [];
      const numStartingSlots = GEO_CONSTANTS.MAX_PLAYERS || 10;
      for (let idx = 0; idx < numStartingSlots; idx++) {
        perimeterAngles.push((idx / numStartingSlots) * Math.PI * 2 + Math.PI * 0.05);
      }
      startingSlots = GeoMapGenerator.createStartingSlots(perimeterAngles, centerX, centerY, radiusX, radiusY);
      nodes.push(...startingSlots);

      // Rich Inner Vault protected by a sparse orbital moat
      const vaultCores = [
        { name: 'Omega Nexus', x: centerX, y: centerY, type: 'capital', garrison: 42 },
        { name: 'Vault North', x: centerX, y: centerY - usableH * 0.16, type: 'fortress', garrison: 26 },
        { name: 'Vault South', x: centerX, y: centerY + usableH * 0.16, type: 'fortress', garrison: 26 },
        { name: 'Vault West', x: centerX - usableW * 0.14, y: centerY, type: 'fortress', garrison: 26 },
        { name: 'Vault East', x: centerX + usableW * 0.14, y: centerY, type: 'fortress', garrison: 26 }
      ];
      vaultCores.forEach((cn, i) => {
        nodes.push(GeoMapGenerator.createCoreNode({
          id: `node_core_${i}`,
          name: cn.name,
          x: cn.x,
          y: cn.y,
          type: cn.type,
          garrison: cn.garrison,
          isCenterNode: i === 0
        }));
      });

      GeoMapGenerator.fillSectors({
        nodes,
        targetCount,
        minDistance: Math.min(minDistance, 180),
        sampleCandidate: (attempt) => {
          const angle = Math.random() * Math.PI * 2;
          // Keep majority on the outer orbital ring, with occasional bridge sectors after 1800 attempts
          const band = attempt > 2400
            ? (0.45 + Math.random() * 0.5)
            : (0.64 + Math.random() * 0.34);
          return {
            x: centerX + Math.cos(angle) * (usableW * 0.48 * band),
            y: centerY + Math.sin(angle) * (usableH * 0.47 * band)
          };
        }
      });
    } else if (resolvedStyle === 'quadrants') {
      // 10 perimeter slots avoiding N/S/E/W lanes so 4 players spawn 1 per quadrant
      const deg = d => (d * Math.PI) / 180;
      const quadAngles = [
        deg(24), deg(58),
        deg(118), deg(145), deg(166),
        deg(204), deg(238),
        deg(298), deg(325), deg(346)
      ];
      startingSlots = GeoMapGenerator.createStartingSlots(quadAngles, centerX, centerY, radiusX, radiusY);
      nodes.push(...startingSlots);

      const gateNodes = [
        { name: 'Omega Nexus', x: centerX, y: centerY, type: 'capital', garrison: 40 },
        { name: 'North Gate', x: centerX, y: centerY - usableH * 0.25, type: 'fortress', garrison: 24 },
        { name: 'South Gate', x: centerX, y: centerY + usableH * 0.25, type: 'fortress', garrison: 24 },
        { name: 'West Gate', x: centerX - usableW * 0.24, y: centerY, type: 'fortress', garrison: 24 },
        { name: 'East Gate', x: centerX + usableW * 0.24, y: centerY, type: 'fortress', garrison: 24 }
      ];
      gateNodes.forEach((cn, i) => {
        nodes.push(GeoMapGenerator.createCoreNode({
          id: `node_core_${i}`,
          name: cn.name,
          x: cn.x,
          y: cn.y,
          type: cn.type,
          garrison: cn.garrison,
          isCenterNode: i === 0
        }));
      });

      const laneGapX = 95;
      const laneGapY = 70;
      GeoMapGenerator.fillSectors({
        nodes,
        targetCount,
        minDistance: Math.min(minDistance, 180),
        sampleCandidate: (_attempt, idx) => {
          const q = idx % 4;
          const right = q === 0 || q === 3;
          const bottom = q === 0 || q === 1;
          const xMin = right ? centerX + laneGapX : marginX;
          const xMax = right ? W - marginX : centerX - laneGapX;
          const yMin = bottom ? centerY + laneGapY : marginY;
          const yMax = bottom ? H - marginY : centerY - laneGapY;
          return {
            x: xMin + Math.random() * Math.max(60, xMax - xMin),
            y: yMin + Math.random() * Math.max(60, yMax - yMin)
          };
        }
      });
    } else {
      // Classic Constellation layout
      const perimeterAngles = [];
      const numStartingSlots = GEO_CONSTANTS.MAX_PLAYERS || 10;
      for (let idx = 0; idx < numStartingSlots; idx++) {
        perimeterAngles.push((idx / numStartingSlots) * Math.PI * 2 + Math.PI * 0.05);
      }
      startingSlots = GeoMapGenerator.createStartingSlots(perimeterAngles, centerX, centerY, radiusX, radiusY);
      nodes.push(...startingSlots);

      const coreNodes = [
        { name: 'Omega Nexus', x: centerX, y: centerY, type: 'capital', garrison: 40 },
        { name: 'Core North', x: centerX, y: centerY - usableH * 0.22, type: 'fortress', garrison: 25 },
        { name: 'Core South', x: centerX, y: centerY + usableH * 0.22, type: 'fortress', garrison: 25 },
        { name: 'Core West', x: centerX - usableW * 0.23, y: centerY, type: 'fortress', garrison: 25 },
        { name: 'Core East', x: centerX + usableW * 0.23, y: centerY, type: 'fortress', garrison: 25 }
      ];

      coreNodes.forEach((cn, i) => {
        nodes.push(GeoMapGenerator.createCoreNode({
          id: `node_core_${i}`,
          name: cn.name,
          x: cn.x,
          y: cn.y,
          type: cn.type,
          garrison: cn.garrison,
          isCenterNode: i === 0
        }));
      });

      GeoMapGenerator.fillSectors({
        nodes,
        targetCount,
        minDistance,
        sampleCandidate: () => ({
          x: marginX + Math.random() * usableW,
          y: marginY + Math.random() * usableH
        })
      });
    }

    GeoMapGenerator.computeTerritoryPolygons(nodes, W, H, 30, 0.95);
    const connections = GeoMapGenerator.buildConnections(nodes, resolvedStyle);

    return {
      nodes,
      connections,
      startingSlots,
      mapStyle: resolvedStyle
    };
  }
}

module.exports = GeoMapGenerator;
