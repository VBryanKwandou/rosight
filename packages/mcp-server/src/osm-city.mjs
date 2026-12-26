import fs from 'node:fs';
import path from 'node:path';

export const OSM_CITY_PRESETS = {
  los_angeles_pershing: {
    name: 'Downtown Los Angeles (Pershing Square & Bunker Hill)',
    minLat: 34.0468,
    minLon: -118.2562,
    maxLat: 34.0512,
    maxLon: -118.2504,
  },
  jakarta_sudirman: {
    name: 'Jakarta Sudirman CBD (Bundaran HI)',
    minLat: -6.1965,
    minLon: 106.8205,
    maxLat: -6.1925,
    maxLon: 106.8255,
  },
  tokyo_shibuya: {
    name: 'Tokyo Shibuya Crossing & Center-Gai',
    minLat: 35.6578,
    minLon: 139.6982,
    maxLat: 35.6614,
    maxLon: 139.7026,
  },
  nyc_midtown: {
    name: 'New York Midtown (Bryant Park & 5th Ave)',
    minLat: 40.7518,
    minLon: -73.9862,
    maxLat: 40.7554,
    maxLon: -73.9812,
  },
  miami_southbeach: {
    name: 'Miami Beach Ocean Drive',
    minLat: 25.7785,
    minLon: -80.1338,
    maxLat: 25.7825,
    maxLon: -80.1292,
  },
  london_soho: {
    name: 'London Soho & Piccadilly',
    minLat: 51.5104,
    minLon: -0.1372,
    maxLat: 51.5142,
    maxLon: -0.1318,
  },
  paris_louvre: {
    name: 'Paris Rue de Rivoli & Palais-Royal',
    minLat: 48.8615,
    minLon: 2.3335,
    maxLat: 48.8652,
    maxLon: 2.3388,
  },
  singapore_marina: {
    name: 'Singapore Raffles Place & Boat Quay',
    minLat: 1.2825,
    minLon: 103.8485,
    maxLat: 1.2865,
    maxLon: 103.8535,
  },
};

function round2(n) {
  return Math.round(n * 100) / 100;
}

const OSM_COLOR_NAMES = {
  beige: '#E6DEC8',
  white: '#F4F4F0',
  gray: '#9CA3AF',
  grey: '#9CA3AF',
  lightgray: '#D1D5DB',
  lightgrey: '#D1D5DB',
  darkgray: '#525866',
  darkgrey: '#525866',
  tan: '#D2B48C',
  brown: '#8D6E63',
  red: '#A54A42',
  cream: '#F5F0DC',
  sand: '#DFD2B5',
  silver: '#CBD5E1',
  blue: '#6488A8',
  green: '#6E8F78',
  black: '#2A2F38',
  yellow: '#E8D589',
  orange: '#D98B4E',
};

/**
 * Normalizes OSM building:colour / roof:colour strings (#RRGGBB, #RGB, color names, or semicolon lists) into #RRGGBB.
 */
export function normalizeOsmColor(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw
    .split(/[;,]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  for (const trimmed of parts) {
    if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
      return trimmed.toUpperCase();
    }
    if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
      const r = trimmed[1];
      const g = trimmed[2];
      const b = trimmed[3];
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    if (OSM_COLOR_NAMES[trimmed]) {
      return OSM_COLOR_NAMES[trimmed];
    }
  }
  return null;
}

/**
 * Maps OSM building:material values to Roblox Enum.Material names.
 */
export function normalizeOsmMaterial(raw) {
  if (!raw || typeof raw !== 'string') return 'Concrete';
  const m = raw.trim().toLowerCase();
  if (m === 'glass' || m === 'mirror') return 'Glass';
  if (m === 'concrete' || m === 'cement_block') return 'Concrete';
  if (m === 'brick') return 'Brick';
  if (m === 'stone' || m === 'limestone' || m === 'granite' || m === 'marble' || m === 'sandstone') return 'Slate';
  if (m === 'metal' || m === 'steel' || m === 'aluminium' || m === 'aluminum' || m === 'copper') return 'Metal';
  if (m === 'plaster' || m === 'stucco') return 'SmoothPlastic';
  if (m === 'wood' || m === 'timber') return 'Wood';
  return 'Concrete';
}

/**
 * Removes consecutive near-duplicate vertices and closing duplicate vertex from projected polygon points.
 */
export function dedupePolygon(pts) {
  const out = [];
  for (const p of pts || []) {
    const x = Array.isArray(p) ? p[0] : p.x;
    const z = Array.isArray(p) ? p[1] : p.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (out.length === 0 || Math.hypot(x - out[out.length - 1][0], z - out[out.length - 1][1]) >= 0.15) {
      out.push([round2(x), round2(z)]);
    }
  }
  if (out.length >= 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.25) {
    out.pop();
  }
  return out;
}

export function signedArea2D(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    area += x1 * z2 - x2 * z1;
  }
  return area * 0.5;
}

export function ensureCCW(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return ring || [];
  return signedArea2D(ring) < 0 ? [...ring].reverse() : [...ring];
}

export function ensureCW(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return ring || [];
  return signedArea2D(ring) > 0 ? [...ring].reverse() : [...ring];
}

export function pointInPolygon2D(pt, ring) {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  const [px, pz] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Merges an outer CCW ring with one or more CW inner courtyard holes using deterministic bridge edges
 * so ear-clipping triangulates only the solid frame while leaving interior courtyards open.
 */
export function cutPolygonHoles(outerRing, innerRings = []) {
  let outer = ensureCCW(dedupePolygon(outerRing));
  if (outer.length < 3 || !Array.isArray(innerRings) || innerRings.length === 0) return outer;

  const holes = innerRings
    .map((h) => ensureCW(dedupePolygon(h)))
    .filter((h) => h.length >= 3)
    .map((h) => {
      let maxIdx = 0;
      for (let i = 1; i < h.length; i++) {
        if (h[i][0] > h[maxIdx][0]) maxIdx = i;
      }
      return { ring: h, maxIdx, maxX: h[maxIdx][0] };
    })
    .sort((a, b) => b.maxX - a.maxX);

  for (const hole of holes) {
    const hRing = hole.ring;
    const M = hRing[hole.maxIdx];
    const mx = M[0];
    const mz = M[1];

    let bestEdgeIdx = -1;
    let bestRayX = Infinity;
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i];
      const b = outer[(i + 1) % outer.length];
      if ((a[1] > mz && b[1] > mz) || (a[1] < mz && b[1] < mz)) continue;
      if (Math.abs(b[1] - a[1]) < 1e-9) continue;
      const t = (mz - a[1]) / (b[1] - a[1]);
      if (t < -1e-6 || t > 1 + 1e-6) continue;
      const ix = a[0] + t * (b[0] - a[0]);
      if (ix >= mx - 1e-6 && ix < bestRayX) {
        bestRayX = ix;
        bestEdgeIdx = i;
      }
    }

    let bridgeIdx = 0;
    if (bestEdgeIdx >= 0) {
      const ea = outer[bestEdgeIdx];
      const eb = outer[(bestEdgeIdx + 1) % outer.length];
      const V = ea[0] >= eb[0] ? ea : eb;
      let vIdx = ea[0] >= eb[0] ? bestEdgeIdx : (bestEdgeIdx + 1) % outer.length;
      const I = [bestRayX, mz];
      let bestDist = Infinity;
      for (let i = 0; i < outer.length; i++) {
        const P = outer[i];
        if (P[0] < mx - 1e-6) continue;
        if (pointInTriangle2D(P, M, I, V)) {
          const d = Math.hypot(P[0] - mx, P[1] - mz);
          if (d < bestDist) {
            bestDist = d;
            bridgeIdx = i;
            vIdx = i;
          }
        }
      }
      bridgeIdx = vIdx;
    } else {
      let bestD = Infinity;
      for (let i = 0; i < outer.length; i++) {
        const d = Math.hypot(outer[i][0] - mx, outer[i][1] - mz);
        if (d < bestD) {
          bestD = d;
          bridgeIdx = i;
        }
      }
    }

    const rotatedHole = [...hRing.slice(hole.maxIdx), ...hRing.slice(0, hole.maxIdx)];
    outer = [
      ...outer.slice(0, bridgeIdx + 1),
      ...rotatedHole,
      M,
      outer[bridgeIdx],
      ...outer.slice(bridgeIdx + 1),
    ];
  }

  return outer;
}

export function triangulatePolygonWithHoles(outerRing, innerRings = []) {
  const merged = cutPolygonHoles(outerRing, innerRings);
  return earClipTriangulate(merged);
}

function cross2D(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointInTriangle2D(p, a, b, c) {
  const c1 = cross2D(a, b, p);
  const c2 = cross2D(b, c, p);
  const c3 = cross2D(c, a, p);
  return c1 >= -1e-6 && c2 >= -1e-6 && c3 >= -1e-6;
}

/**
 * Deterministic ear-clipping triangulation of a simple 2D polygon [[x, z], ...].
 */
export function earClipTriangulate(ring) {
  const clean = ensureCCW(dedupePolygon(ring));
  if (clean.length < 3) return [];
  if (clean.length === 3) return [[clean[0], clean[1], clean[2]]];

  const triangles = [];
  const remaining = clean.map((_, i) => i);
  let guard = 0;
  const maxGuards = clean.length * clean.length * 3;

  while (remaining.length > 3 && guard < maxGuards) {
    let clipped = false;
    const n = remaining.length;
    for (let i = 0; i < n; i++) {
      const prevIdx = remaining[(i - 1 + n) % n];
      const currIdx = remaining[i];
      const nextIdx = remaining[(i + 1) % n];
      const a = clean[prevIdx];
      const b = clean[currIdx];
      const c = clean[nextIdx];

      if (cross2D(a, b, c) <= 1e-6) continue;

      let containsOther = false;
      for (let j = 0; j < n; j++) {
        const testIdx = remaining[j];
        if (testIdx === prevIdx || testIdx === currIdx || testIdx === nextIdx) continue;
        if (pointInTriangle2D(clean[testIdx], a, b, c)) {
          containsOther = true;
          break;
        }
      }
      if (!containsOther) {
        triangles.push([a, b, c]);
        remaining.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
    guard += 1;
  }

  if (remaining.length === 3) {
    triangles.push([clean[remaining[0]], clean[remaining[1]], clean[remaining[2]]]);
  } else if (remaining.length > 3) {
    const anchor = clean[remaining[0]];
    for (let i = 1; i < remaining.length - 1; i++) {
      triangles.push([anchor, clean[remaining[i]], clean[remaining[i + 1]]]);
    }
  }
  return triangles;
}

function stitchWayRings(memberRefs, wayMap, project) {
  const segments = [];
  for (const m of memberRefs) {
    const w = wayMap.get(m.ref);
    if (!w || !Array.isArray(w.nodes) || w.nodes.length < 2) continue;
    segments.push([...w.nodes]);
  }
  const rings = [];
  while (segments.length > 0) {
    let chain = segments.shift();
    let changed = true;
    while (changed && chain[0] !== chain[chain.length - 1]) {
      changed = false;
      const tail = chain[chain.length - 1];
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg[0] === tail) {
          chain = [...chain, ...seg.slice(1)];
          segments.splice(i, 1);
          changed = true;
          break;
        }
        if (seg[seg.length - 1] === tail) {
          chain = [...chain, ...[...seg].reverse().slice(1)];
          segments.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    const pts = [];
    for (const nid of chain) {
      const p = project(nid);
      if (p) pts.push(p);
    }
    const clean = dedupePolygon(pts);
    if (clean.length >= 3) rings.push(clean);
  }
  return rings;
}

function applyLandmarkSatelliteMetadata(item) {
  const lower = String(item.name || '').toLowerCase();
  const res = {
    colour: item.colour,
    roofColour: item.roofColour,
    material: item.material,
    roofShape: item.roofShape || 'flat',
    hasHelipad: false,
    facadesStyle: item.material === 'Glass' ? 'curtain_wall' : 'masonry',
    minHeightStuds: item.minHeightStuds,
    heightStuds: item.heightStuds,
  };

  if (lower.includes('millennium biltmore')) {
    res.colour = res.colour || '#D8C0A2';
    res.roofColour = res.roofColour || '#9E4B38';
    res.material = 'Brick';
    res.facadesStyle = 'historic_punched';
    if (res.heightStuds < 85) res.heightStuds = 135;
  } else if (lower.includes('pacmutual')) {
    res.colour = res.colour || '#D9C8B2';
    res.roofColour = res.roofColour || '#B85D43';
    res.material = 'Slate';
    res.facadesStyle = 'historic_punched';
  } else if (lower.includes('los angeles public library')) {
    res.colour = res.colour || '#E6DEC4';
    res.roofColour = res.roofColour || '#C7744E';
    res.material = 'Concrete';
    if (res.heightStuds >= 90) {
      res.roofShape = 'pyramidal';
    }
    res.facadesStyle = 'art_deco_ribs';
  } else if (lower.includes('pershing square bell tower')) {
    res.colour = '#7A549E';
    res.roofColour = '#D99B38';
    res.material = 'SmoothPlastic';
    res.facadesStyle = 'campanile';
  } else if (lower.includes('gas company tower')) {
    res.colour = res.colour || '#3F5569';
    res.roofColour = res.roofColour || '#566473';
    res.material = 'Glass';
    res.facadesStyle = 'curtain_wall';
    res.hasHelipad = true;
  } else if (lower.includes('u.s. bank tower') || lower.includes('us bank')) {
    res.colour = res.colour || '#8E99A4';
    res.roofColour = res.roofColour || '#B8BEC6';
    res.material = 'Glass';
    res.facadesStyle = 'curtain_wall';
    res.hasHelipad = true;
  } else if (lower.includes('two california plaza')) {
    res.colour = res.colour || '#48525C';
    res.roofColour = res.roofColour || '#5B626B';
    res.material = 'Glass';
    res.facadesStyle = 'curtain_wall';
    res.hasHelipad = true;
  } else if (lower.includes('one wilshire')) {
    res.colour = res.colour || '#ECEED6';
    res.roofColour = res.roofColour || '#CBD0CA';
    res.material = 'Glass';
    res.facadesStyle = 'ribbed_curtain';
    res.hasHelipad = true;
  } else if (lower.includes('611 place')) {
    res.colour = res.colour || '#F3F5DF';
    res.roofColour = res.roofColour || '#C9CCC2';
    res.material = 'Concrete';
    res.facadesStyle = 'ribbed_curtain';
    res.hasHelipad = true;
  } else if (lower.includes('at&t switching center')) {
    res.colour = res.colour || '#B4B0A8';
    res.roofColour = res.roofColour || '#7B8085';
    res.material = 'Concrete';
    res.facadesStyle = 'brutalist_ribs';
    res.hasHelipad = true;
  } else if (lower.includes('metro 417') || lower.includes('edison') || lower.includes('sb grand') || lower.includes('arcade') || lower.includes('trademark') || lower.includes('pershing square building')) {
    res.colour = res.colour || '#DFD2BC';
    res.roofColour = res.roofColour || '#B7AEA0';
    res.material = 'Slate';
    res.facadesStyle = 'historic_punched';
  }

  return res;
}

function buildPolygonStructure(el, pts, scaleStudsPerMeter, isPart, innerRings = []) {
  const polygon = ensureCCW(dedupePolygon(pts));
  if (polygon.length < 3) return null;

  const cleanInners = (innerRings || []).map((r) => ensureCW(dedupePolygon(r))).filter((r) => r.length >= 3);
  const triangles = cleanInners.length > 0 ? triangulatePolygonWithHoles(polygon, cleanInners) : earClipTriangulate(polygon);
  let absArea = Math.abs(signedArea2D(polygon));
  for (const h of cleanInners) absArea = Math.max(4, absArea - Math.abs(signedArea2D(h)));

  // Longest-edge OBB metrics retained for framing/metadata alongside true polygon & triangles
  let longestLen = 0;
  let yawRad = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > longestLen) {
      longestLen = len;
      yawRad = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
  }

  const cosA = Math.cos(-yawRad);
  const sinA = Math.sin(-yawRad);
  let uMin = Infinity;
  let uMax = -Infinity;
  let vMin = Infinity;
  let vMax = -Infinity;
  let bMinX = Infinity;
  let bMaxX = -Infinity;
  let bMinZ = Infinity;
  let bMaxZ = -Infinity;

  for (const [px, pz] of polygon) {
    const u = px * cosA - pz * sinA;
    const v = px * sinA + pz * cosA;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
    if (px < bMinX) bMinX = px;
    if (px > bMaxX) bMaxX = px;
    if (pz < bMinZ) bMinZ = pz;
    if (pz > bMaxZ) bMaxZ = pz;
  }

  const width = Math.max(4, uMax - uMin);
  const depth = Math.max(4, vMax - vMin);
  const uMid = (uMin + uMax) * 0.5;
  const vMid = (vMin + vMax) * 0.5;
  const cx = uMid * Math.cos(yawRad) - vMid * Math.sin(yawRad);
  const cz = uMid * Math.sin(yawRad) + vMid * Math.cos(yawRad);

  const rawHeightM = parseFloat(String(el.tags.height || '').replace(/[^\d.-]/g, ''));
  const rawMinHeightM = parseFloat(String(el.tags.min_height || '').replace(/[^\d.-]/g, ''));
  const rawLevels = parseFloat(el.tags['building:levels'] || '');
  const rawMinLevels = parseFloat(el.tags['building:min_level'] || '');

  let heightStuds = 12 * scaleStudsPerMeter;
  if (Number.isFinite(rawHeightM) && rawHeightM > 1) {
    heightStuds = rawHeightM * scaleStudsPerMeter;
  } else if (Number.isFinite(rawLevels) && rawLevels >= 1) {
    heightStuds = rawLevels * 3.6 * scaleStudsPerMeter;
  } else {
    heightStuds = (12 + ((el.id % 5) * 4.5)) * scaleStudsPerMeter;
  }
  heightStuds = Math.max(10, Math.min(920, heightStuds));

  let minHeightStuds = 0;
  if (Number.isFinite(rawMinHeightM) && rawMinHeightM > 0) {
    minHeightStuds = rawMinHeightM * scaleStudsPerMeter;
  } else if (Number.isFinite(rawMinLevels) && rawMinLevels > 0) {
    minHeightStuds = rawMinLevels * 3.6 * scaleStudsPerMeter;
  }
  minHeightStuds = Math.max(0, Math.min(heightStuds - 4, minHeightStuds));

  const colour = normalizeOsmColor(el.tags['building:colour'] || el.tags.colour);
  const roofColour = normalizeOsmColor(el.tags['roof:colour']);
  const material = normalizeOsmMaterial(el.tags['building:material'] || el.tags.material);
  const roofShape = String(el.tags['roof:shape'] || 'flat').toLowerCase();
  const bType = String(isPart ? el.tags['building:part'] || 'part' : el.tags.building || 'yes');
  const bName = el.tags.name || el.tags['addr:housename'] || '';

  const baseObj = {
    osmId: el.id,
    name: bName,
    buildingType: bType,
    isPart,
    levels: Number.isFinite(rawLevels) ? Math.round(rawLevels) : Math.max(1, Math.round(heightStuds / (3.6 * scaleStudsPerMeter))),
    cx: round2(cx),
    cz: round2(cz),
    width: round2(width),
    depth: round2(depth),
    yawDeg: round2((yawRad * 180) / Math.PI),
    area: round2(absArea > 1 ? absArea : width * depth),
    minHeightStuds: round2(minHeightStuds),
    heightStuds: round2(heightStuds),
    colour,
    roofColour,
    material,
    roofShape,
    polygon,
    innerPolygons: cleanInners,
    triangles,
    enterable: false,
    hasParts: false,
    omitOuterShell: false,
    _aabb: { minX: round2(bMinX), maxX: round2(bMaxX), minZ: round2(bMinZ), maxZ: round2(bMaxZ) },
  };

  const curated = applyLandmarkSatelliteMetadata(baseObj);
  baseObj.colour = curated.colour;
  baseObj.roofColour = curated.roofColour;
  baseObj.material = curated.material;
  baseObj.roofShape = curated.roofShape;
  baseObj.hasHelipad = curated.hasHelipad;
  baseObj.facadesStyle = curated.facadesStyle;
  baseObj.heightStuds = round2(curated.heightStuds);

  return baseObj;
}

function pointClearOfBuildings(x, z, clearanceRadius, allStructures) {
  for (const s of allStructures) {
    const a = s._aabb;
    if (
      x >= a.minX - clearanceRadius &&
      x <= a.maxX + clearanceRadius &&
      z >= a.minZ - clearanceRadius &&
      z <= a.maxZ + clearanceRadius
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Converts OpenStreetMap `map.json` or Overpass API elements into true 1:1 Roblox Studio
 * world geometry (multipolygon courtyards + stepped Simple-3D building:part + parking lots + plazas + water features + crossings + parks + roads + trees + bus stops).
 */
export function convertOsmElementsToCitySpec(
  elements,
  { scaleStudsPerMeter = 2.8, maxBuildings = 150, maxBuildingParts = 160, enterableQuota = 28 } = {}
) {
  const nodeMap = new Map();
  const wayMap = new Map();
  const trees = [];
  const busStops = [];
  const crossings = [];
  const trafficSignals = [];

  for (const el of elements || []) {
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      nodeMap.set(el.id, { lat: el.lat, lon: el.lon, tags: el.tags || {} });
    } else if (el.type === 'way' && Array.isArray(el.nodes)) {
      wayMap.set(el.id, { id: el.id, nodes: el.nodes, tags: el.tags || {} });
    }
  }

  let sumLat = 0;
  let sumLon = 0;
  let ptCount = 0;
  for (const pt of nodeMap.values()) {
    sumLat += pt.lat;
    sumLon += pt.lon;
    ptCount += 1;
  }
  const originLat = ptCount > 0 ? sumLat / ptCount : 0;
  const originLon = ptCount > 0 ? sumLon / ptCount : 0;
  const metersPerDegLat = 111132.92;
  const metersPerDegLon = 111412.84 * Math.cos((originLat * Math.PI) / 180);

  const projectLatLon = (lat, lon) => ({
    x: (lon - originLon) * metersPerDegLon * scaleStudsPerMeter,
    z: -(lat - originLat) * metersPerDegLat * scaleStudsPerMeter,
  });

  const projectNodeId = (nid) => {
    const n = nodeMap.get(nid);
    return n ? projectLatLon(n.lat, n.lon) : null;
  };

  for (const [nid, node] of nodeMap.entries()) {
    const t = node.tags || {};
    if (t.natural === 'tree') {
      const p = projectLatLon(node.lat, node.lon);
      trees.push({
        osmId: nid,
        x: round2(p.x),
        z: round2(p.z),
        lat: round2(node.lat * 10000) / 10000,
        lon: round2(node.lon * 10000) / 10000,
        species: t.species || t.genus || t.leaf_type || 'palm_urban',
      });
    } else if (t.highway === 'bus_stop' || t.public_transport === 'platform') {
      const p = projectLatLon(node.lat, node.lon);
      busStops.push({
        osmId: nid,
        name: t.name || t['gtfs:stop_id'] || 'Metro Bus Stop',
        x: round2(p.x),
        z: round2(p.z),
      });
    } else if (t.highway === 'crossing') {
      const p = projectLatLon(node.lat, node.lon);
      crossings.push({
        osmId: nid,
        crossingType: t.crossing || 'marked',
        x: round2(p.x),
        z: round2(p.z),
      });
    } else if (t.highway === 'traffic_signals') {
      const p = projectLatLon(node.lat, node.lon);
      trafficSignals.push({
        osmId: nid,
        x: round2(p.x),
        z: round2(p.z),
      });
    }
  }

  const buildings = [];
  const buildingParts = [];
  const parks = [];
  const plazas = [];
  const parkingLots = [];
  const waterFeatures = [];
  const roads = [];
  const parkingCandidates = [];
  const roadNames = new Set();

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const PARK_LEISURE = new Set(['park', 'garden', 'pitch', 'playground', 'dog_park']);
  const PARK_LANDUSE = new Set(['grass', 'recreation_ground', 'meadow', 'forest']);

  const recordBounds = (item) => {
    minX = Math.min(minX, item._aabb.minX);
    maxX = Math.max(maxX, item._aabb.maxX);
    minZ = Math.min(minZ, item._aabb.minZ);
    maxZ = Math.max(maxZ, item._aabb.maxZ);
  };

  const makeAreaItem = (el, pts, kind) => {
    const polygon = ensureCCW(dedupePolygon(pts));
    if (polygon.length < 3) return null;
    const triangles = earClipTriangulate(polygon);
    const area = Math.abs(signedArea2D(polygon));
    let sx = 0;
    let sz = 0;
    for (const [px, pz] of polygon) {
      sx += px;
      sz += pz;
    }
    return {
      osmId: el.id,
      name: el.tags?.name || kind,
      kind,
      cx: round2(sx / polygon.length),
      cz: round2(sz / polygon.length),
      area: round2(area),
      polygon,
      triangles,
    };
  };

  for (const el of elements || []) {
    if (el.type === 'way' && Array.isArray(el.nodes) && el.tags) {
      const pts = [];
      for (const nid of el.nodes) {
        const p = projectNodeId(nid);
        if (p) pts.push(p);
      }
      if (pts.length < 2) continue;

      const t = el.tags;
      // Pershing Square podium terrace (way 428021871) is mapped as leisure=sports_centre + building=yes in OSM; render as open stepped plaza terrace, not a walled box
      const isOpenPlazaDeck =
        t.building &&
        (t.leisure === 'sports_centre' || t.place === 'square' || (String(t.name || '').toLowerCase() === 'pershing square' && !t.name?.includes('Building')));

      if (isOpenPlazaDeck && pts.length >= 3) {
        const pl = makeAreaItem(el, pts, 'plaza_deck');
        if (pl) plazas.push(pl);
      } else if (t.building && pts.length >= 3) {
        const item = buildPolygonStructure(el, pts, scaleStudsPerMeter, false);
        if (item) {
          recordBounds(item);
          buildings.push(item);
        }
      } else if (t['building:part'] && pts.length >= 3) {
        const item = buildPolygonStructure(el, pts, scaleStudsPerMeter, true);
        if (item) {
          recordBounds(item);
          buildingParts.push(item);
        }
      } else if ((t.natural === 'water' || t.amenity === 'fountain' || t.leisure === 'swimming_pool') && pts.length >= 3) {
        const wf = makeAreaItem(el, pts, t.amenity === 'fountain' ? 'fountain' : 'water');
        if (wf) waterFeatures.push(wf);
      } else if ((t.place === 'square' || t.landuse === 'plaza' || (t.highway === 'pedestrian' && t.area === 'yes')) && pts.length >= 3) {
        const pl = makeAreaItem(el, pts, t.place || t.landuse || 'plaza');
        if (pl) plazas.push(pl);
      } else if ((PARK_LEISURE.has(t.leisure) || PARK_LANDUSE.has(t.landuse)) && pts.length >= 3) {
        const pk = makeAreaItem(el, pts, t.leisure || t.landuse || 'park');
        if (pk) parks.push(pk);
      } else if ((t.amenity === 'parking' || t.landuse === 'commercial') && pts.length >= 3) {
        const lot = makeAreaItem(el, pts, t.amenity === 'parking' ? 'parking' : 'commercial_lot');
        if (lot) {
          if (t.amenity === 'parking') parkingLots.push(lot);
          if (t.amenity === 'parking' || lot.area <= 80000) {
            parkingCandidates.push({
              x: lot.cx,
              z: lot.cz,
              area: lot.area,
              source: t.name || t.amenity || 'open_lot',
              kind: t.amenity === 'parking' ? 'parking_lot' : 'plaza_lot',
            });
          }
        }
      } else if (t.highway) {
        const hw = String(t.highway);
        const rName = t.name || '';
        if (rName) roadNames.add(rName);
        const isFootway = hw === 'footway' || hw === 'pedestrian' || hw === 'path' || hw === 'steps' || hw === 'cycleway';
        const widthStuds =
          hw === 'primary' || hw === 'trunk'
            ? 38
            : hw === 'secondary'
              ? 32
              : hw === 'tertiary' || hw === 'residential'
                ? 25
                : hw === 'service'
                  ? 14
                  : 8;

        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const segLen = Math.hypot(b.x - a.x, b.z - a.z);
          if (segLen < 1.0) continue;
          roads.push({
            osmId: el.id,
            name: rName,
            highway: hw,
            isFootway,
            ax: round2(a.x),
            az: round2(a.z),
            bx: round2(b.x),
            bz: round2(b.z),
            cx: round2((a.x + b.x) * 0.5),
            cz: round2((a.z + b.z) * 0.5),
            length: round2(segLen),
            width: widthStuds,
            yawDeg: round2((Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI),
          });
        }
      }
    } else if (el.type === 'relation' && el.tags?.type === 'multipolygon' && Array.isArray(el.members)) {
      const t = el.tags;
      const outerMembers = el.members.filter((m) => m.type === 'way' && m.role === 'outer');
      const innerMembers = el.members.filter((m) => m.type === 'way' && m.role === 'inner');
      const outerRings = stitchWayRings(outerMembers, wayMap, projectNodeId);
      const innerRings = stitchWayRings(innerMembers, wayMap, projectNodeId);
      if (outerRings.length === 0) continue;

      if (t.building || t['building:part']) {
        const isPart = !t.building && Boolean(t['building:part']);
        for (const outer of outerRings) {
          const item = buildPolygonStructure(el, outer, scaleStudsPerMeter, isPart, innerRings);
          if (item) {
            item.isMultipolygon = true;
            recordBounds(item);
            if (isPart) buildingParts.push(item);
            else buildings.push(item);
          }
        }
      } else if (PARK_LEISURE.has(t.leisure) || PARK_LANDUSE.has(t.landuse)) {
        for (const outer of outerRings) {
          const triangles = innerRings.length > 0 ? triangulatePolygonWithHoles(outer, innerRings) : earClipTriangulate(outer);
          const area = Math.abs(signedArea2D(outer));
          let sx = 0;
          let sz = 0;
          for (const [px, pz] of outer) {
            sx += px;
            sz += pz;
          }
          parks.push({
            osmId: el.id,
            name: t.name || t.leisure || t.landuse || 'Urban Park',
            kind: t.leisure || t.landuse || 'park',
            cx: round2(sx / outer.length),
            cz: round2(sz / outer.length),
            area: round2(area),
            polygon: outer,
            triangles,
          });
        }
      }
    }
  }

  // OSM Simple 3D Buildings rule: mark parent buildings covered >= 50% by child building:part volumes as omitOuterShell
  for (const b of buildings) {
    let matchedArea = 0;
    let matchedCount = 0;
    for (const p of buildingParts) {
      if (p.osmId === b.osmId) {
        matchedArea += p.area;
        matchedCount += 1;
        continue;
      }
      if (
        p.cx >= b._aabb.minX - 2 &&
        p.cx <= b._aabb.maxX + 2 &&
        p.cz >= b._aabb.minZ - 2 &&
        p.cz <= b._aabb.maxZ + 2 &&
        pointInPolygon2D([p.cx, p.cz], b.polygon)
      ) {
        matchedArea += p.area;
        matchedCount += 1;
        if (!p.name && b.name) {
          p.name = b.name;
          const inherited = applyLandmarkSatelliteMetadata(p);
          p.colour = p.colour || inherited.colour;
          p.roofColour = p.roofColour || inherited.roofColour;
          p.material = p.material === 'Concrete' ? inherited.material : p.material;
          p.facadesStyle = inherited.facadesStyle;
          p.roofShape = inherited.roofShape;
          p.hasHelipad = p.hasHelipad || (inherited.hasHelipad && p.heightStuds >= b.heightStuds * 0.85);
        }
      }
    }
    if (!b.isMultipolygon && matchedCount >= 2 && matchedArea >= b.area * 0.5) {
      b.hasParts = true;
      b.omitOuterShell = true;
    }
  }

  buildings.sort((a, b) => b.area - a.area);
  buildingParts.sort((a, b) => b.area - a.area);
  const selectedBuildings = buildings.slice(0, maxBuildings);
  const selectedParts = buildingParts.slice(0, maxBuildingParts);

  let enterableAssigned = 0;
  for (const b of selectedBuildings) {
    if (enterableAssigned >= enterableQuota) break;
    if (!b.omitOuterShell && b.minHeightStuds === 0 && b.width >= 32 && b.depth >= 32) {
      b.enterable = true;
      enterableAssigned += 1;
    }
  }

  const allStructures = [...selectedBuildings.filter((b) => !b.omitOuterShell), ...selectedParts];
  const openSlots = [];
  const clearance = 44;
  const safeMinX = Number.isFinite(minX) ? minX : -420;
  const safeMaxX = Number.isFinite(maxX) ? maxX : 420;
  const safeMinZ = Number.isFinite(minZ) ? minZ : -420;
  const safeMaxZ = Number.isFinite(maxZ) ? maxZ : 420;

  parkingCandidates.sort((a, b) => {
    const aPark = a.kind === 'parking_lot' ? 1 : 0;
    const bPark = b.kind === 'parking_lot' ? 1 : 0;
    if (aPark !== bPark) return bPark - aPark;
    return (b.area || 0) - (a.area || 0);
  });

  for (const cand of parkingCandidates) {
    if (
      pointClearOfBuildings(cand.x, cand.z, clearance, allStructures) &&
      openSlots.every((s) => Math.hypot(s.x - cand.x, s.z - cand.z) >= 180)
    ) {
      openSlots.push(cand);
    }
  }
  for (const park of parks) {
    if (openSlots.length >= 4) break;
    if (
      pointClearOfBuildings(park.cx, park.cz, clearance, allStructures) &&
      openSlots.every((s) => Math.hypot(s.x - park.cx, s.z - park.cz) >= 180)
    ) {
      openSlots.push({ x: park.cx, z: park.cz, source: park.name, kind: 'park_edge_lot' });
    }
  }
  if (openSlots.length < 2) {
    for (let gx = safeMinX + 60; gx <= safeMaxX - 60 && openSlots.length < 4; gx += 70) {
      for (let gz = safeMinZ + 60; gz <= safeMaxZ - 60 && openSlots.length < 4; gz += 70) {
        const rx = round2(gx);
        const rz = round2(gz);
        if (
          pointClearOfBuildings(rx, rz, clearance, allStructures) &&
          openSlots.every((s) => Math.hypot(s.x - rx, s.z - rz) >= 180)
        ) {
          openSlots.push({ x: rx, z: rz, source: 'open_urban_lot', kind: 'grid_clear_lot' });
        }
      }
    }
  }
  // Last-resort guaranteed peripheral open slots outside building bounds
  if (openSlots.length < 2) {
    const edgeA = { x: round2(safeMinX - 55), z: round2(safeMinZ - 55), source: 'west_lot', kind: 'perimeter_lot' };
    const edgeB = { x: round2(safeMaxX + 55), z: round2(safeMaxZ + 55), source: 'east_lot', kind: 'perimeter_lot' };
    if (openSlots.length === 0) openSlots.push(edgeA);
    if (openSlots.length === 1) openSlots.push(edgeB);
  }

  for (const s of selectedBuildings) delete s._aabb;
  for (const s of selectedParts) delete s._aabb;

  const satelliteReference = buildSatelliteTileReference(
    originLat - 0.0022,
    originLon - 0.0029,
    originLat + 0.0022,
    originLon + 0.0029,
    17,
    originLat,
    originLon
  );

  return {
    source: 'OpenStreetMap API v0.6 / Overpass (1:1 Multipolygon + Simple 3D building:part + Surface Layers)',
    origin: { lat: round2(originLat * 10000) / 10000, lon: round2(originLon * 10000) / 10000 },
    scaleStudsPerMeter,
    satelliteReference,
    bounds: {
      minX: round2(safeMinX),
      maxX: round2(safeMaxX),
      minZ: round2(safeMinZ),
      maxZ: round2(safeMaxZ),
    },
    stats: {
      nodesParsed: nodeMap.size,
      totalBuildingsExtracted: buildings.length,
      selectedBuildings: selectedBuildings.length,
      omitOuterShellCount: selectedBuildings.filter((b) => b.omitOuterShell).length,
      multipolygonBuildingsCount: selectedBuildings.filter((b) => b.isMultipolygon).length,
      buildingPartsCount: selectedParts.length,
      enterableBuildingsCount: enterableAssigned,
      parksCount: parks.length,
      plazasCount: plazas.length,
      parkingLotsCount: parkingLots.length,
      waterFeaturesCount: waterFeatures.length,
      crossingsCount: crossings.length,
      trafficSignalsCount: trafficSignals.length,
      treesCount: trees.length,
      busStopsCount: busStops.length,
      roadSegmentsCount: roads.length,
      namedRoadsCount: roadNames.size,
      openSlotsCount: openSlots.length,
    },
    namedRoads: [...roadNames],
    openSlots,
    buildings: selectedBuildings,
    buildingParts: selectedParts,
    parks,
    plazas,
    parkingLots,
    waterFeatures,
    crossings,
    trafficSignals,
    trees,
    busStops,
    roads,
  };
}

/**
 * Converts WGS84 (lat, lon) to Web Mercator Slippy Map tile (x, y) at zoom z.
 */
export function latLonToTile(lat, lon, zoom = 17) {
  const z = Math.max(0, Math.min(20, Math.floor(zoom)));
  const n = 2 ** z;
  const x = Math.max(0, Math.min(n - 1, Math.floor(((lon + 180) / 360) * n)));
  const latRad = (Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI) / 180;
  const y = Math.max(
    0,
    Math.min(n - 1, Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n))
  );
  return { z, x, y };
}

/**
 * Builds public, API-key-free satellite imagery tile references (Esri World Imagery + EOX Sentinel-2).
 */
export function buildSatelliteTileReference(minLat, minLon, maxLat, maxLon, zoom = 17, centerLatOverride, centerLonOverride) {
  const cLat = typeof centerLatOverride === 'number' ? centerLatOverride : (minLat + maxLat) * 0.5;
  const cLon = typeof centerLonOverride === 'number' ? centerLonOverride : (minLon + maxLon) * 0.5;
  const center = latLonToTile(cLat, cLon, zoom);
  const esriTemplate = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const eoxTemplate = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg';
  const fill = (tpl, t) => tpl.replace('{z}', String(t.z)).replace('{y}', String(t.y)).replace('{x}', String(t.x));

  return {
    esriWorldImageryTemplate: esriTemplate,
    eoxSentinel2Template: eoxTemplate,
    centerTile: {
      z: center.z,
      x: center.x,
      y: center.y,
      esriUrl: fill(esriTemplate, center),
      eoxUrl: fill(eoxTemplate, center),
    },
    bbox: { minLat: round2(minLat), minLon: round2(minLon), maxLat: round2(maxLat), maxLon: round2(maxLon) },
    attribution: 'Tiles © Esri; Sentinel-2 cloudless © EOX; Map data © OpenStreetMap contributors',
  };
}

/**
 * Queries live OpenStreetMap API for real-world city geometry and writes optional JSON snapshot.
 */
export async function fetchRealCityOsm({
  preset = 'los_angeles_pershing',
  minLat,
  minLon,
  maxLat,
  maxLon,
  scaleStudsPerMeter = 2.8,
  maxBuildings = 150,
  maxBuildingParts = 160,
  enterableQuota = 28,
  saveSnapshotPath,
} = {}) {
  const chosen = OSM_CITY_PRESETS[preset] || OSM_CITY_PRESETS.los_angeles_pershing;
  const sLat = typeof minLat === 'number' ? minLat : chosen.minLat;
  const wLon = typeof minLon === 'number' ? minLon : chosen.minLon;
  const nLat = typeof maxLat === 'number' ? maxLat : chosen.maxLat;
  const eLon = typeof maxLon === 'number' ? maxLon : chosen.maxLon;

  const osmUrl = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${wLon},${sLat},${eLon},${nLat}`;
  const res = await fetch(osmUrl, {
    headers: { 'User-Agent': 'RoSight-MCP/2.4 (https://rosight.vercel.app)' },
  });
  if (!res.ok) {
    throw new Error(`OpenStreetMap API error (${res.status}) for bbox ${wLon},${sLat},${eLon},${nLat}`);
  }
  const payload = await res.json();
  const citySpec = convertOsmElementsToCitySpec(payload.elements || [], {
    scaleStudsPerMeter,
    maxBuildings,
    maxBuildingParts,
    enterableQuota,
  });
  citySpec.preset = preset;
  citySpec.label = chosen.name;
  citySpec.satelliteReference = buildSatelliteTileReference(sLat, wLon, nLat, eLon, 17);

  if (saveSnapshotPath) {
    const abs = path.resolve(saveSnapshotPath);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, JSON.stringify(citySpec, null, 2), 'utf8');
    citySpec.savedSnapshotPath = abs;
  }

  return citySpec;
}
