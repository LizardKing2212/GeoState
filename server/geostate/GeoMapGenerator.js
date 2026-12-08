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

      // Inset polygon slightly towards node center to create distinct country borders
      const cx = n.x;
      const cy = n.y;
      n.polygon = poly.map(pt => [
        Math.round(cx + (pt[0] - cx) * insetFactor),
        Math.round(cy + (pt[1] - cy) * insetFactor)
      ]);
    });
  }

  /**
   * Generates a large strategic geometric map
   * @param {string} preset - 'standard' (24 nodes), 'large' (34 nodes), 'epic' (38 nodes)
   */
  static generateMap(preset = 'large') {
    const W = GEO_CONSTANTS.WORLD_WIDTH;
    const H = GEO_CONSTANTS.WORLD_HEIGHT;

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

    const nodes = [];

    function dist(x1, y1, x2, y2) {
      return Math.hypot(x1 - x2, y1 - y2);
    }

    // 1. Guaranteed balanced starting positions for up to 10 players on outer perimeter
    const perimeterAngles = [];
    const numStartingSlots = GEO_CONSTANTS.MAX_PLAYERS || 10;
    for (let idx = 0; idx < numStartingSlots; idx++) {
      // Offset slightly to balance symmetrically across 16:9 widescreen canvas
      perimeterAngles.push((idx / numStartingSlots) * Math.PI * 2 + Math.PI * 0.05);
    }

    const centerX = W / 2;
    const centerY = H / 2;
    const radiusX = usableW * 0.44;
    const radiusY = usableH * 0.42;

    const startingSlots = [];
    perimeterAngles.forEach((angle, idx) => {
      const px = Math.round(centerX + Math.cos(angle) * radiusX);
      const py = Math.round(centerY + Math.sin(angle) * radiusY);
      const startNode = {
        id: `node_start_${idx}`,
        name: `Citadel ${String.fromCharCode(65 + idx)}`,
        x: px,
        y: py,
        type: 'capital',
        radius: GEO_CONSTANTS.NODE_TYPES.capital.radius,
        garrison: 35,
        initialGarrison: 35,
        maxGarrison: GEO_CONSTANTS.UPGRADES.fortify.levels[0].cap,
        owner: null,
        isStartingSlot: true,
        slotIndex: idx,
        shape: GEO_CONSTANTS.NODE_TYPES.capital.shape,
        baseGenRate: GEO_CONSTANTS.NODE_TYPES.capital.baseGenRate,
        energyPerSec: GEO_CONSTANTS.NODE_TYPES.capital.energyPerSec
      };
      nodes.push(startNode);
      startingSlots.push(startNode);
    });

    // 2. Central Nexus / Core Fortresses
    const coreNodes = [
      { name: 'Omega Nexus', x: centerX, y: centerY, type: 'capital', garrison: 40 },
      { name: 'Core North', x: centerX, y: centerY - usableH * 0.22, type: 'fortress', garrison: 25 },
      { name: 'Core South', x: centerX, y: centerY + usableH * 0.22, type: 'fortress', garrison: 25 },
      { name: 'Core West', x: centerX - usableW * 0.23, y: centerY, type: 'fortress', garrison: 25 },
      { name: 'Core East', x: centerX + usableW * 0.23, y: centerY, type: 'fortress', garrison: 25 }
    ];

    coreNodes.forEach((cn, i) => {
      const typeInfo = GEO_CONSTANTS.NODE_TYPES[cn.type];
      const isCenter = (i === 0);
      nodes.push({
        id: `node_core_${i}`,
        name: cn.name,
        baseName: cn.name,
        x: Math.round(cn.x),
        y: Math.round(cn.y),
        type: cn.type,
        radius: typeInfo.radius,
        garrison: cn.garrison,
        initialGarrison: cn.garrison,
        maxGarrison: GEO_CONSTANTS.UPGRADES.fortify.levels[0].cap,
        owner: null,
        isStartingSlot: false,
        isHill: false,
        isCenterNode: isCenter,
        shape: typeInfo.shape,
        baseGenRate: typeInfo.baseGenRate,
        energyPerSec: typeInfo.energyPerSec
      });
    });

    // 3. Fill intermediate space with tactical outposts and nexus nodes
    let attempts = 0;
    let nodeIndex = 1;
    const types = ['nexus', 'outpost', 'outpost', 'fortress', 'outpost'];

    while (nodes.length < targetCount && attempts < 2000) {
      attempts++;
      const candidateX = Math.round(marginX + Math.random() * usableW);
      const candidateY = Math.round(marginY + Math.random() * usableH);

      let tooClose = false;
      for (const n of nodes) {
        if (dist(candidateX, candidateY, n.x, n.y) < minDistance) {
          tooClose = true;
          break;
        }
      }

      if (!tooClose) {
        const typeKey = types[nodeIndex % types.length];
        const typeInfo = GEO_CONSTANTS.NODE_TYPES[typeKey];
        const garrison = Math.floor(Math.random() * 12) + 10;

        nodes.push({
          id: `node_sec_${nodeIndex}`,
          name: `Sector ${nodeIndex < 10 ? '0' + nodeIndex : nodeIndex}`,
          x: candidateX,
          y: candidateY,
          type: typeKey,
          radius: typeInfo.radius,
          garrison,
          initialGarrison: garrison,
          maxGarrison: GEO_CONSTANTS.UPGRADES.fortify.levels[0].cap,
          owner: null,
          isStartingSlot: false,
          shape: typeInfo.shape,
          baseGenRate: typeInfo.baseGenRate,
          energyPerSec: typeInfo.energyPerSec
        });
        nodeIndex++;
      }
    }

    // 4. Compute Voronoi territory cells for all nodes!
    GeoMapGenerator.computeTerritoryPolygons(nodes, W, H, 30, 0.95);

    // 5. Generate visual vector connections
    const connections = [];
    const connectionKeySet = new Set();
    const maxLinkDist = 480;

    for (let i = 0; i < nodes.length; i++) {
      const neighbors = [];
      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        const d = dist(nodes[i].x, nodes[i].y, nodes[j].x, nodes[j].y);
        if (d <= maxLinkDist) {
          neighbors.push({ idx: j, d });
        }
      }

      neighbors.sort((a, b) => a.d - b.d);
      for (let k = 0; k < Math.min(3, neighbors.length); k++) {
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

    return {
      nodes,
      connections,
      startingSlots
    };
  }
}

module.exports = GeoMapGenerator;
