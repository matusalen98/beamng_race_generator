// Presets and geometry helpers for the Race Circuit Builder.
// All coordinates are in local meters (x: east, y: north) centered at (0, 0).

export const CIRCUIT_CENTER = { lat: 35.0, lng: -105.0 };

export const TRACK_KINDS = [
  { id: 'circuit', label: 'Circuito GP (Asfalto)', defaultWidth: 12, defaultSurface: 'asphalt', closed: true },
  { id: 'kart', label: 'Karting', defaultWidth: 7.5, defaultSurface: 'asphalt', closed: true },
  { id: 'dirt', label: 'Tierra / Rallycross', defaultWidth: 14, defaultSurface: 'dirt', closed: true },
  { id: 'drag', label: 'Recta Drag', defaultWidth: 12, defaultSurface: 'asphalt', closed: false },
  { id: 'pit', label: 'Pit Lane', defaultWidth: 7, defaultSurface: 'asphalt', closed: false },
  { id: 'access', label: 'Acceso / Servicio', defaultWidth: 6, defaultSurface: 'asphalt', closed: false },
];

export const TERRAIN_PRESETS = [
  { id: 'flat', label: 'Llano' },
  { id: 'rolling', label: 'Colinas suaves' },
  { id: 'mountain', label: 'Montaña' },
  { id: 'valley', label: 'Valle' },
];

export const BIOME_STYLES = [
  { id: 'temperate', label: 'Pradera / Bosque' },
  { id: 'alpine', label: 'Alpino / Pinos' },
  { id: 'desert', label: 'Desierto / Árido' },
];

export const KERB_STYLES = [
  { id: 'red_white', label: 'Rojo / Blanco (FIA)', colorA: '#dc2626', colorB: '#f8fafc' },
  { id: 'blue_white', label: 'Azul / Blanco', colorA: '#2563eb', colorB: '#f8fafc' },
  { id: 'yellow_black', label: 'Amarillo / Negro', colorA: '#eab308', colorB: '#18181b' },
  { id: 'green_white', label: 'Verde / Blanco', colorA: '#16a34a', colorB: '#f8fafc' },
];

export const BARRIER_KINDS = [
  { id: 'guardrail', label: 'Guardarraíl metálico', color: '#94a3b8', defaultOffsetM: 2.0 },
  { id: 'tyre_wall', label: 'Barrera de neumáticos', color: '#1e293b', defaultOffsetM: 2.2 },
  { id: 'concrete_wall', label: 'Muro de hormigón', color: '#cbd5e1', defaultOffsetM: 1.8 },
  { id: 'catch_fence', label: 'Valla de seguridad (Catch Fence)', color: '#38bdf8', defaultOffsetM: 2.5 },
  { id: 'jersey', label: 'New Jersey hormigón', color: '#9ca3af', defaultOffsetM: 1.6 },
  { id: 'fence', label: 'Valla perimetral madera', color: '#a16207', defaultOffsetM: 3.5 },
];

export const GATE_KINDS = [
  { id: 'start_gantry', label: 'Arco Meta + Parrilla', color: '#f97316' },
  { id: 'start_lights', label: 'Puente Semáforos F1', color: '#ef4444' },
  { id: 'footbridge', label: 'Pasarela peatonal sobre pista', color: '#38bdf8' },
  { id: 'drag_tree', label: 'Semáforo Drag (Árbol de luces)', color: '#facc15' },
];

export const BOX_KINDS = [
  { id: 'pit_garages', label: 'Boxes / Garajes Pit Lane', defaultW: 64, defaultD: 14, defaultBays: 6, color: '#e2e8f0' },
  { id: 'race_control', label: 'Torre Dirección de Carrera', defaultW: 16, defaultD: 14, defaultBays: 1, color: '#38bdf8' },
  { id: 'paddock_tent', label: 'Carpa / Hospitality Paddock', defaultW: 28, defaultD: 14, defaultBays: 1, color: '#fb923c' },
];

export const PROP_KINDS = [
  { id: 'tyre_stack', label: 'Pila de neumáticos', color: '#1f2937', defaultOffsetM: 2.2 },
  { id: 'light_tower', label: 'Torre de iluminación', color: '#fde047', defaultOffsetM: 6.5 },
  { id: 'marshal_post', label: 'Puesto de comisarios', color: '#fb923c', defaultOffsetM: 4.5 },
  { id: 'bollard_row', label: 'Bolardos / Chicane', color: '#f43f5e', defaultOffsetM: 0.8 },
];

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Sample a Catmull-Rom spline through control nodes.
 * Returns [{ x, y, zOffset, structure, srcIndex }] spaced roughly every stepM meters.
 */
export function sampleTrackSpline(nodes, { closed = false, smooth = true, stepM = 6 } = {}) {
  if (!Array.isArray(nodes) || nodes.length < 2) return [];
  const pts = nodes.map((n) => ({
    x: Number(n.x) || 0,
    y: Number(n.y) || 0,
    zOffset: Number(n.zOffset) || 0,
    structure: n.structure || 'none',
  }));

  if (!smooth || pts.length < 3) {
    const out = [];
    const segCount = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.round(len / stepM));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          zOffset: a.zOffset + (b.zOffset - a.zOffset) * t,
          structure: a.structure !== 'none' ? a.structure : b.structure,
          srcIndex: i,
        });
      }
    }
    const last = closed ? out[0] : pts[pts.length - 1];
    if (last) out.push({ ...last, srcIndex: pts.length - 1 });
    return out;
  }

  const n = pts.length;
  const get = (i) => {
    if (closed) return pts[((i % n) + n) % n];
    if (i < 0) {
      return {
        x: 2 * pts[0].x - pts[1].x,
        y: 2 * pts[0].y - pts[1].y,
        zOffset: pts[0].zOffset,
        structure: pts[0].structure,
      };
    }
    if (i >= n) {
      return {
        x: 2 * pts[n - 1].x - pts[n - 2].x,
        y: 2 * pts[n - 1].y - pts[n - 2].y,
        zOffset: pts[n - 1].zOffset,
        structure: pts[n - 1].structure,
      };
    }
    return pts[i];
  };

  const out = [];
  const segCount = closed ? n : n - 1;
  const cr = (p0, p1, p2, p3, t) => {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (
      2 * p1
      + (-p0 + p2) * t
      + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
      + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  };

  for (let i = 0; i < segCount; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = Math.max(3, Math.round((chord * 1.15) / stepM));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const st = p1.structure !== 'none' && p2.structure !== 'none'
        ? p1.structure
        : (t < 0.5 ? p1.structure : p2.structure);
      out.push({
        x: cr(p0.x, p1.x, p2.x, p3.x, t),
        y: cr(p0.y, p1.y, p2.y, p3.y, t),
        zOffset: cr(p0.zOffset, p1.zOffset, p2.zOffset, p3.zOffset, t),
        structure: st,
        srcIndex: i,
      });
    }
  }
  if (closed && out.length > 0) {
    out.push({ ...out[0], srcIndex: n - 1 });
  } else {
    out.push({ ...pts[n - 1], srcIndex: n - 1 });
  }
  return out;
}

export function trackLengthMeters(nodes, opts = {}) {
  const pts = sampleTrackSpline(nodes, { ...opts, stepM: 4 });
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return total;
}

/**
 * Sample a track with cumulative arc-length `s`, unit tangent `(tx, ty)`, and left normal `(nx, ny)`.
 */
export function sampleTrackArc(track, stepM = 3) {
  if (!track || !Array.isArray(track.nodes) || track.nodes.length < 2) {
    return { pts: [], totalLen: 0, closed: false, track };
  }
  const raw = sampleTrackSpline(track.nodes, {
    closed: !!track.closed,
    smooth: track.smoothness !== false,
    stepM,
  });
  if (raw.length < 2) return { pts: [], totalLen: 0, closed: !!track.closed, track };

  const pts = [];
  let acc = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) {
      acc += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    }
    const prev = raw[i === 0 ? (track.closed && raw.length > 2 ? raw.length - 2 : 0) : i - 1];
    const next = raw[i === raw.length - 1 ? (track.closed && raw.length > 2 ? 1 : raw.length - 1) : i + 1];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const L = Math.hypot(dx, dy) || 1;
    const tx = dx / L;
    const ty = dy / L;
    pts.push({
      x: raw[i].x,
      y: raw[i].y,
      zOffset: raw[i].zOffset || 0,
      structure: raw[i].structure || 'none',
      s: acc,
      tx,
      ty,
      nx: -ty,
      ny: tx,
      headingRad: Math.atan2(ty, tx),
    });
  }
  if (track.closed && pts.length > 2) {
    pts[pts.length - 1].tx = pts[0].tx;
    pts[pts.length - 1].ty = pts[0].ty;
    pts[pts.length - 1].nx = pts[0].nx;
    pts[pts.length - 1].ny = pts[0].ny;
    pts[pts.length - 1].headingRad = pts[0].headingRad;
  }
  return { pts, totalLen: acc, closed: !!track.closed, track };
}

export function wrapArcS(s, totalLen, closed) {
  if (totalLen <= 0) return 0;
  if (!closed) return Math.max(0, Math.min(totalLen, s));
  return ((s % totalLen) + totalLen) % totalLen;
}

/**
 * Interpolate track centerline + tangent + left normal at arc-length distance `s`.
 */
export function sampleAtArcDistance(arc, targetS) {
  const { pts, totalLen, closed } = arc;
  if (!pts.length) return null;
  if (pts.length === 1 || totalLen <= 1e-6) return { ...pts[0], s: 0 };
  const s = wrapArcS(targetS, totalLen, closed);
  let lo = 0;
  let hi = pts.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[Math.min(pts.length - 1, lo + 1)];
  const segLen = b.s - a.s;
  const t = segLen > 1e-6 ? Math.max(0, Math.min(1, (s - a.s) / segLen)) : 0;
  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tL = Math.hypot(tx, ty) || 1;
  const ux = tx / tL;
  const uy = ty / tL;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: ux,
    ty: uy,
    nx: -uy,
    ny: ux,
    headingRad: Math.atan2(uy, ux),
    s,
  };
}

/**
 * Shortest signed arc-length delta from sA to sB (handles closed wrap-around).
 */
export function shortestArcDelta(sA, sB, totalLen, closed) {
  let d = sB - sA;
  if (closed && totalLen > 0) {
    if (d > totalLen / 2) d -= totalLen;
    if (d < -totalLen / 2) d += totalLen;
  }
  return d;
}

/**
 * Extract a curved polyline parallel to a track between `startS` and `endS` at lateral offset `offsetM`
 * (+left, -right). Automatically wraps smoothly around closed loops and bends along every curve.
 */
export function extractTrackEdgePolyline(track, startS, endS, offsetM = 0, stepM = 3) {
  const arc = sampleTrackArc(track, Math.min(3, stepM));
  if (!arc.pts.length || arc.totalLen < 0.5) return [];

  const s0 = wrapArcS(startS, arc.totalLen, arc.closed);
  const delta = shortestArcDelta(s0, wrapArcS(endS, arc.totalLen, arc.closed), arc.totalLen, arc.closed);
  const span = Math.abs(delta);
  if (span < 0.5) return [];

  const dir = delta >= 0 ? 1 : -1;
  const steps = Math.max(2, Math.ceil(span / Math.max(1.5, stepM)));
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const s = s0 + dir * (span * i) / steps;
    const p = sampleAtArcDistance(arc, s);
    if (!p) continue;
    out.push({
      x: p.x + p.nx * offsetM,
      y: p.y + p.ny * offsetM,
      centerX: p.x,
      centerY: p.y,
      tx: p.tx,
      ty: p.ty,
      nx: p.nx,
      ny: p.ny,
      headingRad: p.headingRad,
      s: p.s,
    });
  }
  return out;
}

/**
 * Project world coordinates `(x, y)` onto the nearest track spline.
 * Returns { track, trackId, arc, s, totalLen, dist, x, y, tx, ty, nx, ny, headingRad, side, signedOffset }.
 */
export function projectOntoTracks(tracks, x, y, preferredTrackId = null) {
  let best = null;
  let bestDist = Infinity;
  const candidateTracks = preferredTrackId
    ? (tracks || []).filter((t) => t.id === preferredTrackId)
    : (tracks || []);
  const list = candidateTracks.length ? candidateTracks : (tracks || []);

  for (const tr of list) {
    const arc = sampleTrackArc(tr, 4);
    const pts = arc.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const l2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2));
      const px = a.x + dx * u;
      const py = a.y + dy * u;
      const d = Math.hypot(x - px, y - py);
      if (d < bestDist) {
        bestDist = d;
        const s = a.s + (b.s - a.s) * u;
        const interp = sampleAtArcDistance(arc, s) || a;
        const signedOffset = (x - px) * interp.nx + (y - py) * interp.ny;
        best = {
          track: tr,
          trackId: tr.id,
          arc,
          s,
          totalLen: arc.totalLen,
          dist: d,
          x: px,
          y: py,
          tx: interp.tx,
          ty: interp.ty,
          nx: interp.nx,
          ny: interp.ny,
          headingRad: interp.headingRad,
          side: signedOffset >= 0 ? 1 : -1,
          signedOffset,
        };
      }
    }
  }
  return best;
}

export function nearestPointOnTracks(tracks, x, y) {
  return projectOntoTracks(tracks, x, y);
}

function scalePts(pts, s) {
  return pts.map((p) => ({
    ...p,
    x: Math.round(p.x * s * 10) / 10,
    y: Math.round(p.y * s * 10) / 10,
  }));
}

function makePresetKerbAtFraction(tr, arc, fracStart, fracEnd, side = 1, style = 'red_white', widthM = 1.0) {
  return {
    id: uid('kerb'),
    trackId: tr.id,
    startS: Math.round(arc.totalLen * fracStart * 10) / 10,
    endS: Math.round(arc.totalLen * fracEnd * 10) / 10,
    side,
    widthM,
    style,
  };
}

function makePresetGateAtS(tr, arc, sDist, kind = 'start_gantry', name = 'Meta de Salida') {
  const p = sampleAtArcDistance(arc, sDist);
  if (!p) return null;
  return {
    id: uid('gate'),
    name,
    kind,
    snapToTrack: true,
    trackId: tr.id,
    s: Math.round(p.s * 10) / 10,
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
    angleRad: p.headingRad,
    widthM: Number(tr.width) || 12,
  };
}

function makePresetBoxOnTrack(tr, arc, sDist, side, offsetFromEdgeM, kind, name, opts = {}) {
  const p = sampleAtArcDistance(arc, sDist);
  if (!p) return null;
  const def = BOX_KINDS.find((k) => k.id === kind) || BOX_KINDS[0];
  const widthM = opts.widthM ?? def.defaultW;
  const depthM = opts.depthM ?? def.defaultD;
  const dist = (Number(tr.width) || 12) / 2 + offsetFromEdgeM + depthM / 2;
  return {
    id: uid('box'),
    name,
    kind,
    snapToTrack: true,
    trackId: tr.id,
    s: Math.round(p.s * 10) / 10,
    side,
    offsetFromEdgeM,
    x: Math.round((p.x + p.nx * side * dist) * 10) / 10,
    y: Math.round((p.y + p.ny * side * dist) * 10) / 10,
    widthM,
    depthM,
    bays: opts.bays ?? def.defaultBays,
    angleRad: Math.atan2(-p.ny * side, -p.nx * side),
  };
}

export function buildCircuitPreset(presetId = 'gp_classic', worldSpanM = 1024) {
  const s = Math.max(0.45, Math.min(2.2, worldSpanM / 1024));

  if (presetId === 'empty') {
    return {
      terrainPreset: 'flat',
      terrainReliefM: 0,
      biomeStyle: 'temperate',
      tracks: [],
      areas: [],
      stands: [],
      woods: [],
      waters: [],
      kerbs: [],
      barriers: [],
      gates: [],
      boxes: [],
      props: [],
      spawns: [
        { id: 'spawn_main', name: 'Parrilla de Salida', kind: 'spawn', x: 0, y: 0, headingRad: 0 },
      ],
    };
  }

  if (presetId === 'karting_technical') {
    const mainTrack = {
      id: uid('trk'),
      name: 'Circuito Karting',
      kind: 'kart',
      width: 7.5,
      closed: true,
      smoothness: true,
      oneway: true,
      surface: 'asphalt',
      lit: true,
      nodes: scalePts([
        { x: -160, y: -150, zOffset: 0, structure: 'none' },
        { x: 160, y: -150, zOffset: 0, structure: 'none' },
        { x: 240, y: -90, zOffset: 1, structure: 'none' },
        { x: 210, y: 20, zOffset: 2, structure: 'none' },
        { x: 80, y: 10, zOffset: 1, structure: 'none' },
        { x: 50, y: 130, zOffset: 3, structure: 'none' },
        { x: 190, y: 170, zOffset: 2, structure: 'none' },
        { x: 150, y: 260, zOffset: 1, structure: 'none' },
        { x: -60, y: 230, zOffset: 0, structure: 'none' },
        { x: -110, y: 90, zOffset: 0, structure: 'none' },
        { x: -240, y: 120, zOffset: 0, structure: 'none' },
        { x: -260, y: -50, zOffset: 0, structure: 'none' },
      ], s),
    };
    const arc = sampleTrackArc(mainTrack, 3);
    const gate = makePresetGateAtS(mainTrack, arc, 140 * s, 'start_lights', 'Salida Karting');
    const pitBox = makePresetBoxOnTrack(mainTrack, arc, 110 * s, -1, 6, 'pit_garages', 'Boxes Karting', { widthM: Math.round(44 * s), depthM: 11, bays: 4 });
    return {
      terrainPreset: 'rolling',
      terrainReliefM: 6,
      biomeStyle: 'temperate',
      tracks: [mainTrack],
      areas: [
        {
          id: uid('area'),
          name: 'Paddock Karting',
          surface: 'asphalt',
          nodes: scalePts([
            { x: -130, y: -265 },
            { x: 110, y: -265 },
            { x: 110, y: -185 },
            { x: -130, y: -185 },
          ], s),
        },
      ],
      stands: [
        { id: uid('stand'), name: 'Grada Principal', x: 0, y: Math.round(-120 * s), widthM: Math.round(70 * s), depthM: 14, angleRad: -Math.PI / 2 },
      ],
      woods: [
        { id: uid('wood'), x: Math.round(-350 * s), y: Math.round(240 * s), radiusM: Math.round(95 * s) },
        { id: uid('wood'), x: Math.round(350 * s), y: Math.round(260 * s), radiusM: Math.round(100 * s) },
        { id: uid('wood'), x: Math.round(340 * s), y: Math.round(-230 * s), radiusM: Math.round(85 * s) },
      ],
      waters: [],
      kerbs: [
        makePresetKerbAtFraction(mainTrack, arc, 0.18, 0.24, 1, 'blue_white', 0.8),
        makePresetKerbAtFraction(mainTrack, arc, 0.36, 0.43, -1, 'blue_white', 0.8),
        makePresetKerbAtFraction(mainTrack, arc, 0.62, 0.69, 1, 'red_white', 0.8),
      ],
      barriers: [
        {
          id: uid('bar'),
          kind: 'tyre_wall',
          mode: 'track',
          trackId: mainTrack.id,
          startS: Math.round(arc.totalLen * 0.17 * 10) / 10,
          endS: Math.round(arc.totalLen * 0.27 * 10) / 10,
          side: -1,
          offsetFromEdgeM: 2.0,
        },
        {
          id: uid('bar'),
          kind: 'tyre_wall',
          mode: 'track',
          trackId: mainTrack.id,
          startS: Math.round(arc.totalLen * 0.58 * 10) / 10,
          endS: Math.round(arc.totalLen * 0.68 * 10) / 10,
          side: -1,
          offsetFromEdgeM: 2.0,
        },
      ],
      gates: gate ? [gate] : [],
      boxes: pitBox ? [pitBox] : [],
      props: [],
      spawns: [
        { id: 'spawn_main', name: 'Salida Karting', kind: 'spawn', x: Math.round(-30 * s), y: Math.round(-150 * s), headingRad: 0 },
      ],
    };
  }

  if (presetId === 'dirt_rallycross') {
    const ovalTrack = {
      id: uid('trk'),
      name: 'Circuito Rallycross Tierra',
      kind: 'dirt',
      width: 14,
      closed: true,
      smoothness: true,
      oneway: true,
      surface: 'dirt',
      lit: false,
      nodes: scalePts([
        { x: -180, y: -170, zOffset: 0, structure: 'none' },
        { x: 180, y: -170, zOffset: 0, structure: 'none' },
        { x: 290, y: -70, zOffset: 2, structure: 'none' },
        { x: 270, y: 110, zOffset: 4, structure: 'none' },
        { x: 120, y: 180, zOffset: 3, structure: 'none' },
        { x: -20, y: 120, zOffset: 1, structure: 'none' },
        { x: -160, y: 190, zOffset: 2, structure: 'none' },
        { x: -300, y: 80, zOffset: 1, structure: 'none' },
        { x: -280, y: -90, zOffset: 0, structure: 'none' },
      ], s),
    };
    const arc = sampleTrackArc(ovalTrack, 3);
    const gate = makePresetGateAtS(ovalTrack, arc, 160 * s, 'start_gantry', 'Salida Rallycross');
    const tent = makePresetBoxOnTrack(ovalTrack, arc, 160 * s, -1, 14, 'paddock_tent', 'Carpa Asistencia', { widthM: Math.round(32 * s), depthM: 12 });
    return {
      terrainPreset: 'rolling',
      terrainReliefM: 12,
      biomeStyle: 'alpine',
      tracks: [ovalTrack],
      areas: [
        {
          id: uid('area'),
          name: 'Asistencia Tierra',
          surface: 'gravel',
          nodes: scalePts([
            { x: -140, y: -290 },
            { x: 140, y: -290 },
            { x: 140, y: -205 },
            { x: -140, y: -205 },
          ], s),
        },
      ],
      stands: [
        { id: uid('stand'), name: 'Tribuna Tierra', x: 0, y: Math.round(-215 * s), widthM: Math.round(90 * s), depthM: 16, angleRad: Math.PI / 2 },
      ],
      woods: [
        { id: uid('wood'), x: Math.round(-360 * s), y: Math.round(-260 * s), radiusM: Math.round(105 * s) },
        { id: uid('wood'), x: Math.round(370 * s), y: Math.round(250 * s), radiusM: Math.round(115 * s) },
        { id: uid('wood'), x: Math.round(-340 * s), y: Math.round(270 * s), radiusM: Math.round(95 * s) },
      ],
      waters: [
        {
          id: uid('water'),
          name: 'Laguna Interior',
          nodes: scalePts([
            { x: -70, y: -40 },
            { x: 80, y: -55 },
            { x: 95, y: 35 },
            { x: -55, y: 45 },
          ], s),
        },
      ],
      kerbs: [],
      barriers: [
        {
          id: uid('bar'),
          kind: 'guardrail',
          mode: 'track',
          trackId: ovalTrack.id,
          startS: Math.round(arc.totalLen * 0.2 * 10) / 10,
          endS: Math.round(arc.totalLen * 0.42 * 10) / 10,
          side: -1,
          offsetFromEdgeM: 2.5,
        },
      ],
      gates: gate ? [gate] : [],
      boxes: tent ? [tent] : [],
      props: [],
      spawns: [
        { id: 'spawn_main', name: 'Parrilla Rallycross', kind: 'spawn', x: Math.round(-50 * s), y: Math.round(-170 * s), headingRad: 0 },
      ],
    };
  }

  if (presetId === 'drag_and_club') {
    const dragTrack = {
      id: uid('trk'),
      name: 'Recta Drag 1/4 Milla',
      kind: 'drag',
      width: 12,
      closed: false,
      smoothness: false,
      oneway: true,
      surface: 'asphalt',
      lit: true,
      nodes: scalePts([
        { x: -320, y: -250, zOffset: 0, structure: 'none' },
        { x: 320, y: -250, zOffset: 0, structure: 'none' },
      ], s),
    };
    const clubTrack = {
      id: uid('trk'),
      name: 'Circuito Club',
      kind: 'circuit',
      width: 11,
      closed: true,
      smoothness: true,
      oneway: true,
      surface: 'asphalt',
      lit: true,
      nodes: scalePts([
        { x: -210, y: -110, zOffset: 0, structure: 'none' },
        { x: 190, y: -110, zOffset: 0, structure: 'none' },
        { x: 290, y: 0, zOffset: 3, structure: 'none' },
        { x: 230, y: 190, zOffset: 5, structure: 'none' },
        { x: 40, y: 230, zOffset: 4, structure: 'none' },
        { x: -50, y: 90, zOffset: 1, structure: 'none' },
        { x: -200, y: 180, zOffset: 2, structure: 'none' },
        { x: -300, y: 40, zOffset: 0, structure: 'none' },
      ], s),
    };
    const clubArc = sampleTrackArc(clubTrack, 3);
    const gate = makePresetGateAtS(clubTrack, clubArc, 175 * s, 'start_gantry', 'Meta Club');
    return {
      terrainPreset: 'flat',
      terrainReliefM: 4,
      biomeStyle: 'desert',
      tracks: [dragTrack, clubTrack],
      areas: [
        {
          id: uid('area'),
          name: 'Paddock Central',
          surface: 'asphalt',
          nodes: scalePts([
            { x: -180, y: -200 },
            { x: 140, y: -200 },
            { x: 140, y: -145 },
            { x: -180, y: -145 },
          ], s),
        },
      ],
      stands: [
        { id: uid('stand'), name: 'Grada Drag', x: Math.round(-160 * s), y: Math.round(-300 * s), widthM: Math.round(100 * s), depthM: 18, angleRad: Math.PI / 2 },
        { id: uid('stand'), name: 'Grada Club', x: 0, y: Math.round(-75 * s), widthM: Math.round(80 * s), depthM: 16, angleRad: -Math.PI / 2 },
      ],
      woods: [],
      waters: [],
      kerbs: [
        makePresetKerbAtFraction(clubTrack, clubArc, 0.22, 0.30, 1, 'yellow_black', 1.0),
        makePresetKerbAtFraction(clubTrack, clubArc, 0.56, 0.65, -1, 'yellow_black', 1.0),
      ],
      barriers: [],
      gates: gate ? [gate] : [],
      boxes: [],
      props: [],
      spawns: [
        { id: 'spawn_main', name: 'Salida Drag', kind: 'spawn', x: Math.round(-280 * s), y: Math.round(-250 * s), headingRad: 0 },
        { id: 'spawn_club', name: 'Parrilla Club', kind: 'quicktravel', x: Math.round(-60 * s), y: Math.round(-110 * s), headingRad: 0 },
      ],
    };
  }

  // Default: 'gp_classic'
  const gpTrack = {
    id: uid('trk'),
    name: 'Trazado GP Principal',
    kind: 'circuit',
    width: 13,
    closed: true,
    smoothness: true,
    oneway: true,
    surface: 'asphalt',
    lit: true,
    nodes: scalePts([
      { x: -240, y: -220, zOffset: 0, structure: 'none' },
      { x: 200, y: -220, zOffset: 0, structure: 'none' },
      { x: 340, y: -140, zOffset: 4, structure: 'none' },
      { x: 350, y: 40, zOffset: 8, structure: 'none' },
      { x: 190, y: 90, zOffset: 6, structure: 'none' },
      { x: 180, y: 240, zOffset: 10, structure: 'none' },
      { x: 10, y: 310, zOffset: 7, structure: 'none' },
      { x: -90, y: 170, zOffset: 3, structure: 'none' },
      { x: -190, y: 230, zOffset: 4, structure: 'none' },
      { x: -340, y: 140, zOffset: 2, structure: 'none' },
      { x: -360, y: -70, zOffset: 0, structure: 'none' },
    ], s),
  };
  const pitTrack = {
    id: uid('trk'),
    name: 'Pit Lane',
    kind: 'pit',
    width: 7,
    closed: false,
    smoothness: true,
    oneway: true,
    surface: 'asphalt',
    lit: true,
    nodes: scalePts([
      { x: -210, y: -222, zOffset: 0, structure: 'none' },
      { x: -140, y: -260, zOffset: 0, structure: 'none' },
      { x: 110, y: -260, zOffset: 0, structure: 'none' },
      { x: 185, y: -222, zOffset: 0, structure: 'none' },
    ], s),
  };

  const gpArc = sampleTrackArc(gpTrack, 3);
  const pitArc = sampleTrackArc(pitTrack, 3);
  const startGate = makePresetGateAtS(gpTrack, gpArc, 220 * s, 'start_gantry', 'Meta Principal');
  const bridgeGate = makePresetGateAtS(gpTrack, gpArc, Math.round(gpArc.totalLen * 0.56), 'footbridge', 'Pasarela Dunlop');
  const pitBox = makePresetBoxOnTrack(pitTrack, pitArc, pitArc.totalLen * 0.5, -1, 3.5, 'pit_garages', 'Boxes GP', { widthM: Math.round(90 * s), depthM: 14, bays: 8 });
  const controlTower = makePresetBoxOnTrack(pitTrack, pitArc, pitArc.totalLen * 0.72, -1, 3.5, 'race_control', 'Torre Control', { widthM: 16, depthM: 14, bays: 1 });

  return {
    terrainPreset: 'rolling',
    terrainReliefM: 12,
    biomeStyle: 'temperate',
    tracks: [gpTrack, pitTrack],
    areas: [
      {
        id: uid('area'),
        name: 'Paddock',
        surface: 'asphalt',
        nodes: scalePts([
          { x: -135, y: -340 },
          { x: 115, y: -340 },
          { x: 115, y: -275 },
          { x: -135, y: -275 },
        ], s),
      },
      {
        id: uid('area'),
        name: 'Escapatoria Curva 1',
        surface: 'gravel',
        nodes: scalePts([
          { x: 340, y: -210 },
          { x: 420, y: -180 },
          { x: 420, y: -70 },
          { x: 365, y: -70 },
        ], s),
      },
    ],
    stands: [
      { id: uid('stand'), name: 'Tribuna Meta', x: 0, y: Math.round(-175 * s), widthM: Math.round(120 * s), depthM: 18, angleRad: -Math.PI / 2 },
      { id: uid('stand'), name: 'Grada Norte', x: Math.round(50 * s), y: Math.round(355 * s), widthM: Math.round(90 * s), depthM: 16, angleRad: -Math.PI / 2 },
    ],
    woods: [
      { id: uid('wood'), x: Math.round(-380 * s), y: Math.round(310 * s), radiusM: Math.round(115 * s) },
      { id: uid('wood'), x: Math.round(380 * s), y: Math.round(320 * s), radiusM: Math.round(125 * s) },
      { id: uid('wood'), x: Math.round(-390 * s), y: Math.round(-330 * s), radiusM: Math.round(105 * s) },
      { id: uid('wood'), x: Math.round(390 * s), y: Math.round(-320 * s), radiusM: Math.round(95 * s) },
    ],
    waters: [
      {
        id: uid('water'),
        name: 'Lago del Circuito',
        nodes: scalePts([
          { x: -200, y: -50 },
          { x: -40, y: -70 },
          { x: -10, y: 25 },
          { x: -175, y: 40 },
        ], s),
      },
    ],
    kerbs: [
      makePresetKerbAtFraction(gpTrack, gpArc, 0.21, 0.26, 1, 'red_white', 1.1),
      makePresetKerbAtFraction(gpTrack, gpArc, 0.27, 0.32, -1, 'red_white', 1.1),
      makePresetKerbAtFraction(gpTrack, gpArc, 0.62, 0.68, -1, 'red_white', 1.1),
      makePresetKerbAtFraction(gpTrack, gpArc, 0.78, 0.85, 1, 'red_white', 1.1),
    ],
    barriers: [
      {
        id: uid('bar'),
        kind: 'guardrail',
        mode: 'track',
        trackId: gpTrack.id,
        startS: Math.round(gpArc.totalLen * 0.19 * 10) / 10,
        endS: Math.round(gpArc.totalLen * 0.34 * 10) / 10,
        side: -1,
        offsetFromEdgeM: 2.5,
      },
      {
        id: uid('bar'),
        kind: 'concrete_wall',
        mode: 'track',
        trackId: gpTrack.id,
        startS: Math.round(gpArc.totalLen * 0.02 * 10) / 10,
        endS: Math.round(gpArc.totalLen * 0.14 * 10) / 10,
        side: 1,
        offsetFromEdgeM: 2.0,
      },
      {
        id: uid('bar'),
        kind: 'tyre_wall',
        mode: 'track',
        trackId: gpTrack.id,
        startS: Math.round(gpArc.totalLen * 0.74 * 10) / 10,
        endS: Math.round(gpArc.totalLen * 0.87 * 10) / 10,
        side: -1,
        offsetFromEdgeM: 2.2,
      },
    ],
    gates: [startGate, bridgeGate].filter(Boolean),
    boxes: [pitBox, controlTower].filter(Boolean),
    props: [
      (() => {
        const p = sampleAtArcDistance(gpArc, gpArc.totalLen * 0.24);
        if (!p) return null;
        return {
          id: uid('prop'),
          kind: 'marshal_post',
          snapToTrack: true,
          trackId: gpTrack.id,
          s: Math.round(p.s * 10) / 10,
          side: -1,
          offsetFromEdgeM: 4.5,
          x: Math.round((p.x - p.nx * (gpTrack.width / 2 + 4.5)) * 10) / 10,
          y: Math.round((p.y - p.ny * (gpTrack.width / 2 + 4.5)) * 10) / 10,
          angleRad: Math.atan2(p.ny, p.nx),
        };
      })(),
    ].filter(Boolean),
    spawns: [
      { id: 'spawn_main', name: 'Parrilla de Salida', kind: 'spawn', x: Math.round(-50 * s), y: Math.round(-220 * s), headingRad: 0 },
      { id: 'spawn_pits', name: 'Pit Lane', kind: 'quicktravel', x: Math.round(-20 * s), y: Math.round(-260 * s), headingRad: 0 },
    ],
  };
}

