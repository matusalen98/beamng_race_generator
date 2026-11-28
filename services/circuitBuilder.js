import { frameBounds, offsetLatLng } from './mapFrame.js';
import { smoothRoadsInHeightmap } from './roadSmoother.js';
import {
  generateOSMTexture,
  generateHybridTexture,
  generateGameTexture,
} from './osmTexture.js';
import {
  CIRCUIT_CENTER,
  sampleTrackSpline,
  extractTrackEdgePolyline,
} from './circuitPresets.js';

// Deterministic 2D hash & smooth value noise for procedural terrain
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise2D(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x, y, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (noise2D(x * freq, y * freq, seed + i * 101) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / (norm || 1);
}

function baseTerrainHeight(x, y, worldSpanM, { terrainPreset, terrainReliefM, terrainSeed }) {
  const baseZ = 15;
  const relief = Math.max(0, Number(terrainReliefM) || 0);
  if (terrainPreset === 'flat' || relief === 0) return baseZ;

  const half = worldSpanM / 2;
  const nx = x / Math.max(100, half);
  const ny = y / Math.max(100, half);

  if (terrainPreset === 'rolling') {
    const n = fbm2D(x / 220, y / 220, terrainSeed, 4);
    const undulation = Math.sin(x / 180) * Math.cos(y / 210) * 0.25;
    return baseZ + (n * 0.8 + undulation + 0.5) * relief;
  }

  if (terrainPreset === 'mountain') {
    const peak1 = Math.exp(-((nx - 0.35) ** 2 + (ny - 0.35) ** 2) / 0.18);
    const peak2 = 0.75 * Math.exp(-((nx + 0.45) ** 2 + (ny + 0.3) ** 2) / 0.22);
    const detail = fbm2D(x / 140, y / 140, terrainSeed, 4) * 0.22;
    return baseZ + Math.max(0, peak1 + peak2 + detail) * relief;
  }

  if (terrainPreset === 'valley') {
    const ridge = Math.min(1.4, (nx * nx * 0.65 + ny * ny * 0.85));
    const detail = fbm2D(x / 180, y / 180, terrainSeed, 4) * 0.25;
    return baseZ + Math.max(0, ridge + detail) * relief;
  }

  return baseZ;
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function splitTrackRuns(pts, closed) {
  if (pts.length < 2) return [];
  const runs = [];
  let curStruct = pts[0].structure || 'none';
  let curPts = [pts[0]];

  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const st = p.structure || 'none';
    if (st !== curStruct && curPts.length >= 2) {
      curPts.push(p);
      runs.push({ structure: curStruct, pts: curPts });
      curStruct = st;
      curPts = [p];
    } else {
      curPts.push(p);
    }
  }
  if (curPts.length >= 2) {
    runs.push({ structure: curStruct, pts: curPts });
  }
  if (closed && runs.length === 1 && runs[0].pts.length >= 3) {
    const first = runs[0].pts[0];
    const last = runs[0].pts[runs[0].pts.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) > 0.1) {
      runs[0].pts.push({ ...first });
    }
  }
  return runs;
}

function buildOsmFeatures(project, center = CIRCUIT_CENTER) {
  const features = [];
  let seq = 1;
  const ll = (x, y) => offsetLatLng(center, x, y);
  const trackMap = new Map((project.tracks || []).map((t) => [t.id, t]));

  // 1. Tracks -> highway=raceway (or service)
  for (const tr of project.tracks || []) {
    const sampled = sampleTrackSpline(tr.nodes, {
      closed: !!tr.closed,
      smooth: tr.smoothness !== false,
      stepM: 6,
    });
    if (sampled.length < 2) continue;

    const runs = splitTrackRuns(sampled, !!tr.closed);
    for (let rIdx = 0; rIdx < runs.length; rIdx++) {
      const run = runs[rIdx];
      const isAccess = tr.kind === 'access';
      const tags = {
        name: tr.name || 'Circuito',
        highway: isAccess ? 'service' : 'raceway',
        width: String(Number(tr.width) || 12),
        surface: tr.surface || (tr.kind === 'dirt' ? 'dirt' : 'asphalt'),
        oneway: tr.oneway ? 'yes' : 'no',
        'mapng:custom_kerbs': (project.kerbs || []).some(function(k){return k.trackId===tr.id;}) ? 'yes' : '',
      };
      if (!isAccess) {
        tags.raceway = tr.kind === 'drag' ? 'drag' : tr.kind === 'pit' ? 'pit' : tr.kind === 'kart' ? 'kart' : 'circuit';
        if (tr.kind === 'kart') tags.sport = 'karting';
        if (tr.kind === 'drag') tags.sport = 'drag_racing';
        if (tr.kind === 'dirt') tags.sport = 'motocross';
      }
      if (tr.lit) tags.lit = 'yes';
      if (run.structure === 'bridge') {
        tags.bridge = 'yes';
        tags.layer = '1';
      } else if (run.structure === 'tunnel') {
        tags.tunnel = 'yes';
        tags.layer = '-1';
      }

      features.push({
        id: `${tr.id || `trk_${seq++}`}_r${rIdx}`,
        type: 'road',
        geometry: run.pts.map((p) => ll(p.x, p.y)),
        tags,
      });
    }
  }

  // 2. Areas (Paddock, Escapatorias de grava/arena)
  for (const area of project.areas || []) {
    if (!area.nodes || area.nodes.length < 3) continue;
    const ring = [...area.nodes, area.nodes[0]].map((p) => ll(p.x, p.y));
    const surface = area.surface || 'asphalt';
    let tags;
    if (surface === 'gravel' || surface === 'sand') {
      tags = {
        name: area.name || 'Escapatoria',
        natural: surface === 'sand' ? 'sand' : 'scree',
        surface,
        area: 'yes',
      };
    } else {
      tags = {
        name: area.name || 'Paddock',
        amenity: 'parking',
        parking: 'surface',
        surface: 'asphalt',
        area: 'yes',
      };
    }
    features.push({
      id: area.id || `area_${seq++}`,
      type: 'landuse',
      geometry: ring,
      tags,
    });
  }

  // 3. Grandstands (building=grandstand)
  for (const st of project.stands || []) {
    const hw = (Number(st.widthM) || 80) / 2;
    const hd = (Number(st.depthM) || 16) / 2;
    const ang = Number(st.angleRad) || 0;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    const lx = -fy;
    const ly = fx;
    const corners = [
      [st.x - lx * hw - fx * hd, st.y - ly * hw - fy * hd],
      [st.x + lx * hw - fx * hd, st.y + ly * hw - fy * hd],
      [st.x + lx * hw + fx * hd, st.y + ly * hw + fy * hd],
      [st.x - lx * hw + fx * hd, st.y - ly * hw + fy * hd],
    ];
    const ring = [...corners, corners[0]].map(([cx, cy]) => ll(cx, cy));
    features.push({
      id: st.id || `stand_${seq++}`,
      type: 'building',
      geometry: ring,
      tags: {
        building: 'grandstand',
        name: st.name || 'Tribuna',
        height: '9',
      },
    });
  }

  // 4. Boxes / Pit Garages / Race Control / Paddock Tents
  for (const bx of project.boxes || []) {
    const hw = (Number(bx.widthM) || 64) / 2;
    const hd = (Number(bx.depthM) || 14) / 2;
    const ang = Number(bx.angleRad) || 0;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    const lx = -fy;
    const ly = fx;
    const corners = [
      [bx.x - lx * hw - fx * hd, bx.y - ly * hw - fy * hd],
      [bx.x + lx * hw - fx * hd, bx.y + ly * hw - fy * hd],
      [bx.x + lx * hw + fx * hd, bx.y + ly * hw + fy * hd],
      [bx.x - lx * hw + fx * hd, bx.y - ly * hw + fy * hd],
    ];
    const ring = [...corners, corners[0]].map(([cx, cy]) => ll(cx, cy));
    const tags = bx.kind === 'race_control'
      ? { building: 'commercial', name: bx.name || 'Torre Control', height: '15', 'building:levels': '4', 'roof:shape': 'flat' }
      : bx.kind === 'paddock_tent'
        ? { building: 'warehouse', name: bx.name || 'Carpa Paddock', height: '5', 'building:levels': '1' }
        : { building: 'garages', name: bx.name || 'Boxes', height: '5.5', 'building:levels': '1' };
    features.push({
      id: bx.id || `box_${seq++}`,
      type: 'building',
      geometry: ring,
      tags,
    });
  }

  // 5. Track-adapted Kerbs (Pianos)
  for (const kb of project.kerbs || []) {
    const tr = trackMap.get(kb.trackId);
    if (!tr) continue;
    const side = kb.side >= 0 ? 1 : -1;
    const kerbW = Number(kb.widthM) || 1.1;
    const trackHalf = (Number(tr.width) || 12) / 2;
    const edgeOffset = side * Math.max(0.5, trackHalf - kerbW * 0.25);
    const edgePts = extractTrackEdgePolyline(tr, kb.startS, kb.endS, edgeOffset, 2.0);
    if (edgePts.length < 2) continue;
    features.push({
      id: kb.id || `kerb_${seq++}`,
      type: 'barrier',
      geometry: edgePts.map((p) => ll(p.x, p.y)),
      tags: {
        barrier: 'kerb',
        'mapng:circuit_kerb': 'yes',
        style: kb.style || 'red_white',
        width: String(kerbW),
        side: String(side),
        trackHalf: String(trackHalf),
      },
    });
  }

  // 6. Track-adapted or freehand Barriers & Fences
  for (const bar of project.barriers || []) {
    let pts = [];
    if (bar.mode === 'track') {
      const tr = trackMap.get(bar.trackId);
      if (!tr) continue;
      const side = bar.side >= 0 ? 1 : -1;
      const offsetM = side * ((Number(tr.width) || 12) / 2 + Math.max(0.8, Number(bar.offsetFromEdgeM) || 2.0));
      pts = extractTrackEdgePolyline(tr, bar.startS, bar.endS, offsetM, 3.0);
    } else if (Array.isArray(bar.nodes) && bar.nodes.length >= 2) {
      pts = bar.nodes;
    }
    if (pts.length < 2) continue;

    const barrierTag = bar.kind === 'tyre_wall' || bar.kind === 'concrete_wall'
      ? 'wall'
      : bar.kind === 'catch_fence' || bar.kind === 'fence'
        ? 'fence'
        : bar.kind === 'jersey'
          ? 'jersey_barrier'
          : 'guard_rail';

    features.push({
      id: bar.id || `bar_${seq++}`,
      type: 'barrier',
      geometry: pts.map((p) => ll(p.x, p.y)),
      tags: {
        barrier: barrierTag,
        'mapng:trackside': 'yes',
        barrierKind: bar.kind || 'guardrail',
      },
    });
  }

  // 7. Start Gates, Light Bridges & Footbridges (línea transversal sobre la pista)
  for (const gt of project.gates || []) {
    const ang = Number(gt.angleRad) || 0;
    const lx = -Math.sin(ang);
    const ly = Math.cos(ang);
    const hw = (Number(gt.widthM) || 12) / 2 + 1.0;
    features.push({
      id: gt.id || `gate_${seq++}`,
      type: 'barrier',
      geometry: [
        ll(gt.x - lx * hw, gt.y - ly * hw),
        ll(gt.x + lx * hw, gt.y + ly * hw),
      ],
      tags: {
        name: gt.name || 'Meta',
        barrier: 'gate',
        'mapng:circuit_gate': 'yes',
        gateKind: gt.kind || 'start_gantry',
        widthM: String(Number(gt.widthM) || 12),
        angleRad: String(ang),
      },
    });
  }

// 8. Trackside Props (casetas como building y pilas/torres como polígono barrier)
  for (const pr of project.props || []) {
    const kind = pr.kind || 'tyre_stack';
    const r = kind === 'marshal_post' ? 1.5 : 1.8;
    const ring = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ring.push(ll(pr.x + Math.cos(a) * r, pr.y + Math.sin(a) * r));
    }
    ring[ring.length - 1] = ring[0];
    features.push({
      id: pr.id || `prop_${seq++}`,
      type: kind === 'marshal_post' ? 'building' : 'barrier',
      geometry: ring,
      tags: kind === 'marshal_post'
        ? { building: 'yes', area: 'yes', height: '2.5', 'mapng:circuit_prop': kind, angleRad: String(Number(pr.angleRad) || 0), count: String(Number(pr.count) || 1) }
        : { area: 'yes', 'mapng:circuit_prop': kind, angleRad: String(Number(pr.angleRad) || 0), count: String(Number(pr.count) || 1) },
    });
  }

  // 9. Woods — type: 'vegetation' + natural: 'wood' + landuse: 'forest' para que MapNG los pinte y plante árboles
  for (let wIdx = 0; wIdx < (project.woods || []).length; wIdx++) {
    const w = project.woods[wIdx];
    const r = Math.max(15, Number(w.radiusM) || 75);
    const nSeg = 20;
    const ring = [];
    for (let i = 0; i <= nSeg; i++) {
      const a = (i / nSeg) * Math.PI * 2;
      const wobble = 1 + 0.1 * Math.sin(a * 3 + wIdx);
      ring.push(ll(w.x + Math.cos(a) * r * wobble, w.y + Math.sin(a) * r * wobble));
    }
    ring[ring.length - 1] = ring[0];
    features.push({
      id: w.id || `wood_${seq++}`,
      type: 'vegetation',
      geometry: ring,
      tags: {
        natural: 'wood',
        landuse: 'forest',
        leaf_type: project.biomeStyle === 'alpine' ? 'needleleaved' : 'mixed',
      },
    });
  }

  // 10. Waters (natural=water)
  for (const wt of project.waters || []) {
    if (!wt.nodes || wt.nodes.length < 3) continue;
    const ring = [...wt.nodes, wt.nodes[0]].map((p) => ll(p.x, p.y));
    features.push({
      id: wt.id || `water_${seq++}`,
      type: 'water',
      geometry: ring,
      tags: {
        natural: 'water',
        water: 'pond',
        name: wt.name || 'Lago',
      },
    });
  }

  return features;
}

/**
 * Dibuja los bosques, pianos, vallas, metas y objetos del circuito sobre las texturas 2D
 * para que aparezcan inmediatamente en la vista previa al pulsar "Generar".
 */
function paintCircuitFeaturesOnCanvas(canvas, project, worldSpanM) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const scale = w / worldSpanM;
  const toPx = (x, y) => [(x + worldSpanM / 2) * scale, (worldSpanM / 2 - y) * scale];
  const trackMap = new Map((project.tracks || []).map((t) => [t.id, t]));

  ctx.save();

  // 1. Bosques (copas de árboles visibles en el mapa)
  for (let wIdx = 0; wIdx < (project.woods || []).length; wIdx++) {
    const wd = project.woods[wIdx];
    const r = Math.max(15, Number(wd.radiusM) || 75);
    const [cx, cy] = toPx(wd.x, wd.y);
    ctx.fillStyle = 'rgba(34, 82, 32, 0.34)';
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
    ctx.fill();

    const treeCount = Math.max(8, Math.round((r * r) / 140));
    for (let t = 0; t < treeCount; t++) {
      const ang = hash2(t, wIdx, 31) * Math.PI * 2;
      const dist = Math.sqrt(hash2(t, wIdx, 73)) * (r - 3);
      const [tx, ty] = toPx(wd.x + Math.cos(ang) * dist, wd.y + Math.sin(ang) * dist);
      const tr = Math.max(1.4, (2.2 + hash2(t, wIdx, 91) * 2.5) * scale);
      ctx.fillStyle = t % 2 === 0 ? 'rgba(28, 72, 26, 0.72)' : 'rgba(46, 98, 38, 0.72)';
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Pianos (Kerbs)
  for (const kb of project.kerbs || []) {
    const tr = trackMap.get(kb.trackId);
    if (!tr) continue;
    const side = kb.side >= 0 ? 1 : -1;
    const kerbW = Number(kb.widthM) || 1.1;
    const edgeOffset = side * Math.max(0.5, (Number(tr.width) || 12) / 2 - kerbW * 0.25);
    const pts = extractTrackEdgePolyline(tr, kb.startS, kb.endS, edgeOffset, 2.0);
    if (pts.length < 2) continue;

    const c1 = kb.style === 'yellow_black' ? '#f5c400' : kb.style === 'blue_white' ? '#1e78d6' : '#e52521';
    const c2 = kb.style === 'yellow_black' ? '#181818' : '#ffffff';
    const lw = Math.max(2, kerbW * scale * 1.3);

    ctx.lineCap = 'butt';
    ctx.lineWidth = lw;
    ctx.setLineDash([]);
    ctx.strokeStyle = c2;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const [px, py] = toPx(p.x, p.y);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    ctx.strokeStyle = c1;
    ctx.setLineDash([Math.max(3, 2.5 * scale), Math.max(3, 2.5 * scale)]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 3. Vallas y barreras
  for (const bar of project.barriers || []) {
    let pts = [];
    if (bar.mode === 'track') {
      const tr = trackMap.get(bar.trackId);
      if (!tr) continue;
      const side = bar.side >= 0 ? 1 : -1;
      const offsetM = side * ((Number(tr.width) || 12) / 2 + Math.max(0.8, Number(bar.offsetFromEdgeM) || 2.0));
      pts = extractTrackEdgePolyline(tr, bar.startS, bar.endS, offsetM, 3.0);
    } else if (Array.isArray(bar.nodes) && bar.nodes.length >= 2) {
      pts = bar.nodes;
    }
    if (pts.length < 2) continue;

    ctx.lineWidth = Math.max(1.8, 1.1 * scale);
    ctx.strokeStyle = bar.kind === 'tyre_wall' ? '#d93829' : bar.kind === 'catch_fence' ? '#64b5f6' : '#cfd8dc';
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const [px, py] = toPx(p.x, p.y);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  // 4. Metas y puentes
  for (const gt of project.gates || []) {
    const [gx, gy] = toPx(gt.x, gt.y);
    const ang = Number(gt.angleRad) || 0;
    const hw = ((Number(gt.widthM) || 12) / 2 + 1.2) * scale;
    const nx = -Math.sin(ang);
    const ny = -Math.cos(ang);
    ctx.strokeStyle = gt.kind === 'footbridge' ? '#90a4ae' : '#ffffff';
    ctx.lineWidth = Math.max(3, 2.2 * scale);
    ctx.beginPath();
    ctx.moveTo(gx - nx * hw, gy - ny * hw);
    ctx.lineTo(gx + nx * hw, gy + ny * hw);
    ctx.stroke();
  }

  // 5. Objetos de pista (Props)
  for (const pr of project.props || []) {
    const [px, py] = toPx(pr.x, pr.y);
    ctx.fillStyle = pr.kind === 'floodlight' ? '#ffd54f' : pr.kind === 'marshal_post' ? '#ff7043' : '#ef5350';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.4, 1.8 * scale), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function buildProceduralGroundCanvas(width, height, heightMap, minH, maxH, biomeStyle) {
  const texSize = Math.min(1024, width);
  const canvas = document.createElement('canvas');
  canvas.width = texSize;
  canvas.height = texSize;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(texSize, texSize);
  const data = img.data;

  const palettes = {
    temperate: { low: [76, 118, 56], high: [112, 134, 78] },
    alpine: { low: [62, 102, 54], high: [122, 128, 120] },
    desert: { low: [188, 158, 114], high: [162, 126, 92] },
  };
  const pal = palettes[biomeStyle] || palettes.temperate;
  const span = Math.max(1, maxH - minH);

  for (let py = 0; py < texSize; py++) {
    const gy = Math.min(height - 1, Math.floor((py / texSize) * height));
    for (let px = 0; px < texSize; px++) {
      const gx = Math.min(width - 1, Math.floor((px / texSize) * width));
      const h = heightMap[gy * width + gx];
      const t = Math.max(0, Math.min(1, (h - minH) / span));
      const grain = (hash2(px, py, 97) - 0.5) * 16;
      const idx = (py * texSize + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(pal.low[0] + (pal.high[0] - pal.low[0]) * t + grain)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(pal.low[1] + (pal.high[1] - pal.low[1]) * t + grain)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(pal.low[2] + (pal.high[2] - pal.low[2]) * t + grain)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

async function canvasToBlobAndUrl(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return { blob, url: blob ? URL.createObjectURL(blob) : '' };
}

export async function buildCircuitTerrainData(project, { onProgress, signal } = {}) {
  const width = Number(project.resolution) || 1024;
  const height = width;
  const mpp = Number(project.metersPerPixel) || 1;
  const worldSpanM = width * mpp;
  const bounds = frameBounds(CIRCUIT_CENTER, worldSpanM, worldSpanM);

  onProgress?.({ stage: 'osm', status: 'Construyendo geometría del circuito...', percent: 15 });
  signal?.throwIfAborted?.();

  const osmFeatures = buildOsmFeatures(project, CIRCUIT_CENTER);

  onProgress?.({ stage: 'elevation', status: 'Generando terreno y rasante...', percent: 35 });
  signal?.throwIfAborted?.();

  const elevationAnchors = [];
  for (const tr of project.tracks || []) {
    const sampled = sampleTrackSpline(tr.nodes, {
      closed: !!tr.closed,
      smooth: tr.smoothness !== false,
      stepM: 12,
    });
    for (const pt of sampled) {
      if (pt.structure === 'bridge' || pt.structure === 'tunnel') continue;
      if (Math.abs(pt.zOffset) > 0.05) {
        elevationAnchors.push({ x: pt.x, y: pt.y, zOffset: pt.zOffset });
      }
    }
  }

  const heightMap = new Float32Array(width * height);
  const halfSpan = worldSpanM / 2;
  const anchorRadius = 55;
  const anchorR2 = anchorRadius * anchorRadius;

  for (let r = 0; r < height; r++) {
    const y = halfSpan - ((r + 0.5) / height) * worldSpanM;
    for (let c = 0; c < width; c++) {
      const x = -halfSpan + ((c + 0.5) / width) * worldSpanM;
      let h = baseTerrainHeight(x, y, worldSpanM, project);

      if (elevationAnchors.length > 0) {
        let wSum = 0;
        let zSum = 0;
        let maxW = 0;
        for (let k = 0; k < elevationAnchors.length; k++) {
          const a = elevationAnchors[k];
          const dx = x - a.x;
          const dy = y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < anchorR2) {
            const d = Math.sqrt(d2) / anchorRadius;
            const w = (1 - d) * (1 - d) * (1 + 2 * d);
            wSum += w;
            zSum += w * a.zOffset;
            if (w > maxW) maxW = w;
          }
        }
        if (wSum > 0) {
          h += (zSum / wSum) * Math.min(1, maxW);
        }
      }

      for (const wt of project.waters || []) {
        if (wt.nodes?.length >= 3 && pointInPoly(x, y, wt.nodes)) {
          h -= 2.5;
        }
      }

      heightMap[r * width + c] = h;
    }
  }

  if (project.smoothTrackGrade !== false && osmFeatures.some((f) => f.type === 'road')) {
    onProgress?.({ stage: 'smooth', status: 'Suavizando rasante y taludes del circuito...', percent: 55 });
    smoothRoadsInHeightmap(heightMap, width, height, bounds, osmFeatures, mpp, {
      skipTracks: false,
      fine: mpp <= 1,
    });
  }

  let minHeight = Infinity;
  let maxHeight = -Infinity;
  for (let i = 0; i < heightMap.length; i++) {
    const v = heightMap[i];
    if (v < minHeight) minHeight = v;
    if (v > maxHeight) maxHeight = v;
  }
  if (!Number.isFinite(minHeight)) minHeight = 0;
  if (!Number.isFinite(maxHeight)) maxHeight = 0;

  onProgress?.({ stage: 'textures', status: 'Renderizando texturas del circuito...', percent: 72 });
  signal?.throwIfAborted?.();

  const satCanvas = buildProceduralGroundCanvas(width, height, heightMap, minHeight, maxHeight, project.biomeStyle);
  const satOut = await canvasToBlobAndUrl(satCanvas);

  const terrainData = {
    isCustomCircuit: true,
    circuitName: project.tracks?.[0]?.name || 'Circuito Personalizado',
    heightMap,
    width,
    height,
    minHeight,
    maxHeight,
    satelliteTextureUrl: satOut.url,
    bounds,
    osmFeatures,
    osmRequestInfo: {
      endpointUsed: 'circuit-studio',
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      elementCount: osmFeatures.length,
    },
    usgsFallback: false,
    kron86Fallback: false,
    coarseElevation: false,
    generationEdits: {
      raw: false,
      groundFilter: false,
      lowerWater: false,
      smoothRoads: project.smoothTrackGrade !== false,
      rawAreas: false,
    },
    processingMetersPerPixel: mpp,
    flat: project.terrainPreset === 'flat' && !elevationAnchors.length,
    raw: false,
    landCover: null,
    treeSpeciesMix: null,
  };

  const texOpts = { Roads: true, onProgress: (msg) => onProgress?.({ status: msg }) };

  onProgress?.({ stage: 'textures', status: 'Pintando textura OSM...', percent: 80 });
  const osmTex = await generateOSMTexture(terrainData, texOpts);
  if (osmTex.canvas) {
    paintCircuitFeaturesOnCanvas(osmTex.canvas, project, worldSpanM);
    const updated = await canvasToBlobAndUrl(osmTex.canvas);
    terrainData.osmTextureUrl = updated.url;
    terrainData.osmTextureCanvas = osmTex.canvas;
    terrainData.osmTextureBlob = updated.blob;
  } else {
    terrainData.osmTextureUrl = osmTex.url;
    terrainData.osmTextureCanvas = osmTex.canvas;
    terrainData.osmTextureBlob = osmTex.blob || null;
  }

  onProgress?.({ stage: 'textures', status: 'Pintando textura de juego BeamNG...', percent: 90 });
  const gameTex = await generateGameTexture(terrainData, texOpts);
  if (gameTex.canvas) {
    // paintCircuitFeaturesOnCanvas(gameTex.canvas, project, worldSpanM);
    const updated = await canvasToBlobAndUrl(gameTex.canvas);
    terrainData.gameTextureUrl = updated.url;
    terrainData.gameTextureCanvas = gameTex.canvas;
    terrainData.gameTextureBlob = updated.blob;
  } else {
    terrainData.gameTextureUrl = gameTex.url;
    terrainData.gameTextureCanvas = gameTex.canvas;
    terrainData.gameTextureBlob = gameTex.blob || null;
  }

  const hybridTex = await generateHybridTexture(terrainData, {
    ...texOpts,
    satelliteCanvas: satCanvas,
  });
  if (hybridTex.canvas) {
    paintCircuitFeaturesOnCanvas(hybridTex.canvas, project, worldSpanM);
    const updated = await canvasToBlobAndUrl(hybridTex.canvas);
    terrainData.hybridTextureUrl = updated.url;
    terrainData.hybridTextureCanvas = hybridTex.canvas;
    terrainData.hybridTextureBlob = updated.blob;
  } else {
    terrainData.hybridTextureUrl = hybridTex.url;
    terrainData.hybridTextureCanvas = hybridTex.canvas;
    terrainData.hybridTextureBlob = hybridTex.blob || null;
  }

  onProgress?.({ stage: 'done', status: 'Circuito listo para previsualizar y exportar.', percent: 100 });
  return terrainData;
}