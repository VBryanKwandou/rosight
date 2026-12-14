import fs from 'node:fs';
import path from 'node:path';

export const OSM_CITY_PRESETS = {
  los_angeles_pershing: {
    name: 'Downtown Los Angeles (Pershing Square & Bunker Hill)',
    minLat: 34.0472,
    minLon: -118.2555,
    maxLat: 34.0508,
    maxLon: -118.2512,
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
 * Normalizes OSM building:colour / roof:colour strings (#RRGGBB, #RGB, or color names) into #RRGGBB.
 */
export function normalizeOsmColor(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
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

function buildPolygonStructure(el, pts, scaleStudsPerMeter, isPart) {
  const polygon = dedupePolygon(pts);
  if (polygon.length < 3) return null;

  const triangles = earClipTriangulate(polygon);
  const absArea = Math.abs(signedArea2D(polygon));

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
    heightStuds = (9 + ((el.id % 5) * 4.5)) * scaleStudsPerMeter;
  }
  heightStuds = Math.max(10, Math.min(650, heightStuds));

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
  const bType = String(isPart ? el.tags['building:part'] || 'part' : el.tags.building || 'yes');
  const bName = el.tags.name || el.tags['addr:housename'] || '';

  return {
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
    polygon,
    triangles,
    enterable: false,
    _aabb: { minX: round2(bMinX), maxX: round2(bMaxX), minZ: round2(bMinZ), maxZ: round2(bMaxZ) },
  };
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
 * world geometry (exact multi-vertex building & stepped building:part polygons + ear-clipped roof triangles + parks + real roads + trees + bus stops).
 */
export function convertOsmElementsToCitySpec(
  elements,
  { scaleStudsPerMeter = 2.8, maxBuildings = 120, maxBuildingParts = 120, enterableQuota = 20 } = {}
) {
  const nodeMap = new Map();
  const trees = [];
  const busStops = [];

  for (const el of elements || []) {
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      nodeMap.set(el.id, { lat: el.lat, lon: el.lon, tags: el.tags || {} });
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

  const project = (lat, lon) => ({
    x: (lon - originLon) * metersPerDegLon * scaleStudsPerMeter,
    z: -(lat - originLat) * metersPerDegLat * scaleStudsPerMeter,
  });

  for (const [nid, node] of nodeMap.entries()) {
    const t = node.tags || {};
    if (t.natural === 'tree') {
      const p = project(node.lat, node.lon);
      trees.push({
        osmId: nid,
        x: round2(p.x),
        z: round2(p.z),
        species: t.species || t.genus || t.leaf_type || 'palm_urban',
      });
    } else if (t.highway === 'bus_stop' || t.public_transport === 'platform') {
      const p = project(node.lat, node.lon);
      busStops.push({
        osmId: nid,
        name: t.name || t['gtfs:stop_id'] || 'Metro Bus Stop',
        x: round2(p.x),
        z: round2(p.z),
      });
    }
  }

  const buildings = [];
  const buildingParts = [];
  const parks = [];
  const roads = [];
  const parkingCandidates = [];
  const roadNames = new Set();

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const PARK_LEISURE = new Set(['park', 'garden', 'pitch', 'playground']);
  const PARK_LANDUSE = new Set(['grass', 'recreation_ground', 'plaza', 'meadow']);

  for (const el of elements || []) {
    if (el.type !== 'way' || !Array.isArray(el.nodes) || !el.tags) continue;
    const pts = [];
    for (const nid of el.nodes) {
      const n = nodeMap.get(nid);
      if (n) pts.push(project(n.lat, n.lon));
    }
    if (pts.length < 2) continue;

    if (el.tags.building && pts.length >= 3) {
      const item = buildPolygonStructure(el, pts, scaleStudsPerMeter, false);
      if (item) {
        minX = Math.min(minX, item._aabb.minX);
        maxX = Math.max(maxX, item._aabb.maxX);
        minZ = Math.min(minZ, item._aabb.minZ);
        maxZ = Math.max(maxZ, item._aabb.maxZ);
        buildings.push(item);
      }
    } else if (el.tags['building:part'] && pts.length >= 3) {
      const item = buildPolygonStructure(el, pts, scaleStudsPerMeter, true);
      if (item) {
        minX = Math.min(minX, item._aabb.minX);
        maxX = Math.max(maxX, item._aabb.maxX);
        minZ = Math.min(minZ, item._aabb.minZ);
        maxZ = Math.max(maxZ, item._aabb.maxZ);
        buildingParts.push(item);
      }
    } else if ((PARK_LEISURE.has(el.tags.leisure) || PARK_LANDUSE.has(el.tags.landuse)) && pts.length >= 3) {
      const polygon = dedupePolygon(pts);
      if (polygon.length >= 3) {
        const triangles = earClipTriangulate(polygon);
        const area = Math.abs(signedArea2D(polygon));
        let sx = 0;
        let sz = 0;
        for (const [px, pz] of polygon) {
          sx += px;
          sz += pz;
        }
        parks.push({
          osmId: el.id,
          name: el.tags.name || el.tags.leisure || el.tags.landuse || 'Urban Park',
          kind: el.tags.leisure || el.tags.landuse || 'park',
          cx: round2(sx / polygon.length),
          cz: round2(sz / polygon.length),
          area: round2(area),
          polygon,
          triangles,
        });
      }
    } else if ((el.tags.amenity === 'parking' || el.tags.landuse === 'commercial') && pts.length >= 3) {
      const polygon = dedupePolygon(pts);
      if (polygon.length >= 3) {
        let sx = 0;
        let sz = 0;
        for (const [px, pz] of polygon) {
          sx += px;
          sz += pz;
        }
        parkingCandidates.push({
          x: round2(sx / polygon.length),
          z: round2(sz / polygon.length),
          source: el.tags.name || el.tags.amenity || 'open_lot',
          kind: el.tags.amenity === 'parking' ? 'parking_lot' : 'plaza_lot',
        });
      }
    } else if (el.tags.highway) {
      const hw = String(el.tags.highway);
      const rName = el.tags.name || '';
      if (rName) roadNames.add(rName);
      const isFootway = hw === 'footway' || hw === 'pedestrian' || hw === 'path' || hw === 'steps' || hw === 'cycleway';
      const widthStuds =
        hw === 'primary' || hw === 'trunk'
          ? 36
          : hw === 'secondary'
            ? 30
            : hw === 'tertiary' || hw === 'residential'
              ? 24
              : hw === 'service'
                ? 14
                : 8;

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        if (segLen < 4) continue;
        roads.push({
          osmId: el.id,
          name: rName,
          highway: hw,
          isFootway,
          cx: round2((a.x + b.x) * 0.5),
          cz: round2((a.z + b.z) * 0.5),
          length: round2(segLen + widthStuds * 0.4),
          width: widthStuds,
          yawDeg: round2((Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI),
        });
      }
    }
  }

  buildings.sort((a, b) => b.area - a.area);
  buildingParts.sort((a, b) => b.area - a.area);
  const selectedBuildings = buildings.slice(0, maxBuildings);
  const selectedParts = buildingParts.slice(0, maxBuildingParts);

  let enterableAssigned = 0;
  for (const b of selectedBuildings) {
    if (enterableAssigned >= enterableQuota) break;
    if (b.width >= 30 && b.depth >= 30) {
      b.enterable = true;
      enterableAssigned += 1;
    }
  }

  const allStructures = [...selectedBuildings, ...selectedParts];
  const openSlots = [];
  const clearance = 42;
  const safeMinX = Number.isFinite(minX) ? minX : -420;
  const safeMaxX = Number.isFinite(maxX) ? maxX : 420;
  const safeMinZ = Number.isFinite(minZ) ? minZ : -420;
  const safeMaxZ = Number.isFinite(maxZ) ? maxZ : 420;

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
    originLat - 0.0018,
    originLon - 0.0021,
    originLat + 0.0018,
    originLon + 0.0021,
    17,
    originLat,
    originLon
  );

  return {
    source: 'OpenStreetMap API v0.6 / Overpass (1:1 Multi-Vertex Polygon + building:part)',
    origin: { lat: round2(originLat), lon: round2(originLon) },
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
      buildingPartsCount: selectedParts.length,
      enterableBuildingsCount: enterableAssigned,
      parksCount: parks.length,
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
  maxBuildings = 120,
  maxBuildingParts = 120,
  enterableQuota = 20,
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
