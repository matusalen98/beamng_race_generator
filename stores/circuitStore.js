import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import {
  CIRCUIT_CENTER,
  TRACK_KINDS,
  BARRIER_KINDS,
  BOX_KINDS,
  PROP_KINDS,
  buildCircuitPreset,
  uid,
  sampleTrackArc,
  sampleAtArcDistance,
  projectOntoTracks,
  nearestPointOnTracks,
} from '../services/circuitPresets.js';
import { offsetLatLng } from '../services/mapFrame.js';
import { useMainStore } from './mainStore.js';

const STORAGE_KEY = 'mapng_circuit_project_v1';

export function metersToLatLng(x, y, center = CIRCUIT_CENTER) {
  return offsetLatLng(center, x, y);
}

export function headingRadToCompassDeg(headingRad) {
  return ((90 - (Number(headingRad) || 0) * (180 / Math.PI)) % 360 + 360) % 360;
}

export const useCircuitStore = defineStore('circuit', () => {
  const mainStore = useMainStore();

  const loadSaved = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.tracks)) {
        return parsed;
      }
    } catch {
      /* ignore corrupt storage */
    }
    return null;
  };

  const saved = loadSaved();
  const initialResolution = [512, 1024, 2048, 4096].includes(Number(saved?.resolution))
    ? Number(saved.resolution)
    : 1024;
  const initialMpp = [0.5, 1, 2].includes(Number(saved?.metersPerPixel))
    ? Number(saved.metersPerPixel)
    : 1;
  const initialPreset = saved || {
    resolution: initialResolution,
    metersPerPixel: initialMpp,
    smoothTrackGrade: true,
    terrainSeed: 42,
    ...buildCircuitPreset('gp_classic', initialResolution * initialMpp),
  };

  const resolution = ref(initialPreset.resolution || 1024);
  const metersPerPixel = ref(initialPreset.metersPerPixel || 1);
  const terrainPreset = ref(initialPreset.terrainPreset || 'rolling');
  const terrainReliefM = ref(Number.isFinite(Number(initialPreset.terrainReliefM)) ? Number(initialPreset.terrainReliefM) : 12);
  const terrainSeed = ref(Number.isFinite(Number(initialPreset.terrainSeed)) ? Number(initialPreset.terrainSeed) : 42);
  const biomeStyle = ref(initialPreset.biomeStyle || 'temperate');
  const smoothTrackGrade = ref(initialPreset.smoothTrackGrade !== false);

  const tracks = ref(Array.isArray(initialPreset.tracks) ? initialPreset.tracks : []);
  const areas = ref(Array.isArray(initialPreset.areas) ? initialPreset.areas : []);
  const stands = ref(Array.isArray(initialPreset.stands) ? initialPreset.stands : []);
  const woods = ref(Array.isArray(initialPreset.woods) ? initialPreset.woods : []);
  const waters = ref(Array.isArray(initialPreset.waters) ? initialPreset.waters : []);
  const kerbs = ref(Array.isArray(initialPreset.kerbs) ? initialPreset.kerbs : []);
  const barriers = ref(Array.isArray(initialPreset.barriers) ? initialPreset.barriers : []);
  const gates = ref(Array.isArray(initialPreset.gates) ? initialPreset.gates : []);
  const boxes = ref(Array.isArray(initialPreset.boxes) ? initialPreset.boxes : []);
  const props = ref(Array.isArray(initialPreset.props) ? initialPreset.props : []);
  const spawns = ref(Array.isArray(initialPreset.spawns) ? initialPreset.spawns : []);

  // Editor tools & options
  const activeTool = ref('select'); // 'select' | 'draw_track' | 'place_kerb' | 'draw_barrier' | 'place_gate' | 'place_box' | 'place_prop' | 'draw_area' | 'place_stand' | 'place_wood' | 'draw_water' | 'place_spawn'
  const newTrackKind = ref('circuit');
  const newAreaSurface = ref('asphalt');
  const newKerbStyle = ref('red_white');
  const newBarrierKind = ref('guardrail');
  const newBarrierFollowTrack = ref(true);
  const newBarrierOffsetM = ref(2.2);
  const newGateKind = ref('start_gantry');
  const newBoxKind = ref('pit_garages');
  const newPropKind = ref('tyre_stack');
  const newPropFollowTrack = ref(true);

  const selectedItem = ref(null); // { type: 'track'|'kerb'|'barrier'|'gate'|'box'|'prop'|'area'|'stand'|'wood'|'water'|'spawn', id, nodeIndex? }
  const revision = ref(1);

  const undoStack = ref([]);
  const redoStack = ref([]);

  const worldSpanM = computed(() => resolution.value * metersPerPixel.value);

  const snapshot = () => JSON.stringify({
    resolution: resolution.value,
    metersPerPixel: metersPerPixel.value,
    terrainPreset: terrainPreset.value,
    terrainReliefM: terrainReliefM.value,
    terrainSeed: terrainSeed.value,
    biomeStyle: biomeStyle.value,
    smoothTrackGrade: smoothTrackGrade.value,
    tracks: tracks.value,
    areas: areas.value,
    stands: stands.value,
    woods: woods.value,
    waters: waters.value,
    kerbs: kerbs.value,
    barriers: barriers.value,
    gates: gates.value,
    boxes: boxes.value,
    props: props.value,
    spawns: spawns.value,
  });

  function recomputeTrackAdapted() {
    if (!tracks.value.length) return;
    const arcCache = new Map();
    const getArc = (trackId) => {
      if (arcCache.has(trackId)) return arcCache.get(trackId);
      const tr = tracks.value.find((t) => t.id === trackId);
      const arc = tr ? sampleTrackArc(tr, 3) : null;
      arcCache.set(trackId, arc);
      return arc;
    };

    for (const g of gates.value) {
      if (!g.snapToTrack || !g.trackId) continue;
      const arc = getArc(g.trackId);
      if (!arc || !arc.pts.length) continue;
      const p = sampleAtArcDistance(arc, Number(g.s) || 0);
      if (!p) continue;
      g.x = Math.round(p.x * 10) / 10;
      g.y = Math.round(p.y * 10) / 10;
      g.angleRad = p.headingRad;
      g.widthM = Number(arc.track.width) || 12;
    }

    for (const bx of boxes.value) {
      if (!bx.snapToTrack || !bx.trackId) continue;
      const arc = getArc(bx.trackId);
      if (!arc || !arc.pts.length) continue;
      const p = sampleAtArcDistance(arc, Number(bx.s) || 0);
      if (!p) continue;
      const side = bx.side === 1 ? 1 : -1;
      const offset = Number(bx.offsetFromEdgeM) ?? 3.5;
      const dist = (Number(arc.track.width) || 12) / 2 + offset + (Number(bx.depthM) || 14) / 2;
      bx.x = Math.round((p.x + p.nx * side * dist) * 10) / 10;
      bx.y = Math.round((p.y + p.ny * side * dist) * 10) / 10;
      bx.angleRad = Math.atan2(-p.ny * side, -p.nx * side);
    }

    for (const pr of props.value) {
      if (!pr.snapToTrack || !pr.trackId) continue;
      const arc = getArc(pr.trackId);
      if (!arc || !arc.pts.length) continue;
      const p = sampleAtArcDistance(arc, Number(pr.s) || 0);
      if (!p) continue;
      const side = pr.side === 1 ? 1 : -1;
      const offset = Number(pr.offsetFromEdgeM) ?? 2.5;
      const dist = (Number(arc.track.width) || 12) / 2 + offset;
      pr.x = Math.round((p.x + p.nx * side * dist) * 10) / 10;
      pr.y = Math.round((p.y + p.ny * side * dist) * 10) / 10;
      pr.angleRad = pr.kind === 'light_tower' || pr.kind === 'marshal_post'
        ? Math.atan2(-p.ny * side, -p.nx * side)
        : p.headingRad;
    }
  }

  function syncSpawnsToMainStore() {
    const pts = (spawns.value || []).map((sp, idx) => {
      const { lat, lng } = metersToLatLng(sp.x, sp.y, CIRCUIT_CENTER);
      const isDefault = sp.kind === 'spawn' || (idx === 0 && !spawns.value.some((s) => s.kind === 'spawn'));
      return {
        id: sp.id.replace(/[^a-z0-9]/gi, '').slice(0, 10) || `sp${idx}`,
        kind: isDefault ? 'spawn' : 'quicktravel',
        name: sp.name || (isDefault ? 'Salida' : `Punto ${idx + 1}`),
        lat,
        lng,
        heading: headingRadToCompassDeg(sp.headingRad || 0),
        isDefault,
      };
    });
    mainStore.setCenter(CIRCUIT_CENTER, { force: true });
    mainStore.setResolution(resolution.value, { force: true });
    mainStore.setPoints(pts);
  }

  function persist() {
    recomputeTrackAdapted();
    revision.value += 1;
    syncSpawnsToMainStore();
    try {
      localStorage.setItem(STORAGE_KEY, snapshot());
    } catch {
      /* ignore quota error */
    }
  }

  function pushUndo() {
    undoStack.value = [...undoStack.value.slice(-39), snapshot()];
    redoStack.value = [];
  }

  function restoreSnapshot(jsonStr) {
    const data = JSON.parse(jsonStr);
    resolution.value = data.resolution || 1024;
    metersPerPixel.value = data.metersPerPixel || 1;
    terrainPreset.value = data.terrainPreset || 'rolling';
    terrainReliefM.value = Number(data.terrainReliefM) || 0;
    terrainSeed.value = Number(data.terrainSeed) || 42;
    biomeStyle.value = data.biomeStyle || 'temperate';
    smoothTrackGrade.value = data.smoothTrackGrade !== false;
    tracks.value = data.tracks || [];
    areas.value = data.areas || [];
    stands.value = data.stands || [];
    woods.value = data.woods || [];
    waters.value = data.waters || [];
    kerbs.value = data.kerbs || [];
    barriers.value = data.barriers || [];
    gates.value = data.gates || [];
    boxes.value = data.boxes || [];
    props.value = data.props || [];
    spawns.value = data.spawns || [];
    selectedItem.value = null;
    persist();
  }

  function undo() {
    if (!undoStack.value.length) return;
    const prev = undoStack.value[undoStack.value.length - 1];
    redoStack.value = [...redoStack.value, snapshot()];
    undoStack.value = undoStack.value.slice(0, -1);
    restoreSnapshot(prev);
  }

  function redo() {
    if (!redoStack.value.length) return;
    const next = redoStack.value[redoStack.value.length - 1];
    undoStack.value = [...undoStack.value, snapshot()];
    redoStack.value = redoStack.value.slice(0, -1);
    restoreSnapshot(next);
  }

  function applyPreset(presetId) {
    pushUndo();
    const p = buildCircuitPreset(presetId, worldSpanM.value);
    terrainPreset.value = p.terrainPreset;
    terrainReliefM.value = p.terrainReliefM;
    biomeStyle.value = p.biomeStyle;
    tracks.value = p.tracks || [];
    areas.value = p.areas || [];
    stands.value = p.stands || [];
    woods.value = p.woods || [];
    waters.value = p.waters || [];
    kerbs.value = p.kerbs || [];
    barriers.value = p.barriers || [];
    gates.value = p.gates || [];
    boxes.value = p.boxes || [];
    props.value = p.props || [];
    spawns.value = p.spawns || [];
    selectedItem.value = tracks.value[0] ? { type: 'track', id: tracks.value[0].id } : null;
    activeTool.value = tracks.value.length ? 'select' : 'draw_track';
    persist();
  }

  function addTrack(nodes, opts = {}) {
    pushUndo();
    const kindDef = TRACK_KINDS.find((k) => k.id === (opts.kind || newTrackKind.value)) || TRACK_KINDS[0];
    const id = uid('trk');
    tracks.value = [
      ...tracks.value,
      {
        id,
        name: opts.name || `${kindDef.label.split(' ')[0]} ${tracks.value.length + 1}`,
        kind: kindDef.id,
        width: opts.width ?? kindDef.defaultWidth,
        closed: opts.closed ?? kindDef.closed,
        smoothness: kindDef.id !== 'drag',
        oneway: kindDef.id !== 'access',
        surface: opts.surface || kindDef.defaultSurface,
        lit: kindDef.id === 'circuit' || kindDef.id === 'drag' || kindDef.id === 'kart',
        nodes: nodes.map((n) => ({
          x: Math.round(n.x * 10) / 10,
          y: Math.round(n.y * 10) / 10,
          zOffset: Number(n.zOffset) || 0,
          structure: n.structure || 'none',
        })),
      },
    ];
    selectedItem.value = { type: 'track', id };
    persist();
    return id;
  }

  function addKerb({ trackId, startS, endS, side = 1, widthM = 1.0, style = newKerbStyle.value }) {
    pushUndo();
    const id = uid('kerb');
    kerbs.value = [
      ...kerbs.value,
      {
        id,
        trackId,
        startS: Math.round(startS * 10) / 10,
        endS: Math.round(endS * 10) / 10,
        side: side >= 0 ? 1 : -1,
        widthM: Math.max(0.5, Math.min(2.5, Number(widthM) || 1.0)),
        style: style || 'red_white',
      },
    ];
    selectedItem.value = { type: 'kerb', id };
    persist();
    return id;
  }

  function addTrackBarrier({ trackId, startS, endS, side = -1, offsetFromEdgeM = newBarrierOffsetM.value, kind = newBarrierKind.value }) {
    pushUndo();
    const def = BARRIER_KINDS.find((b) => b.id === kind) || BARRIER_KINDS[0];
    const id = uid('bar');
    barriers.value = [
      ...barriers.value,
      {
        id,
        kind: def.id,
        mode: 'track',
        trackId,
        startS: Math.round(startS * 10) / 10,
        endS: Math.round(endS * 10) / 10,
        side: side >= 0 ? 1 : -1,
        offsetFromEdgeM: Math.max(0.6, Number(offsetFromEdgeM) || def.defaultOffsetM),
      },
    ];
    selectedItem.value = { type: 'barrier', id };
    persist();
    return id;
  }

  function addFreeBarrier(nodes, kind = newBarrierKind.value) {
    pushUndo();
    const def = BARRIER_KINDS.find((b) => b.id === kind) || BARRIER_KINDS[0];
    const id = uid('bar');
    barriers.value = [
      ...barriers.value,
      {
        id,
        kind: def.id,
        mode: 'free',
        nodes: nodes.map((n) => ({ x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10 })),
      },
    ];
    selectedItem.value = { type: 'barrier', id };
    persist();
    return id;
  }

  function addGate(x, y, kind = newGateKind.value) {
    pushUndo();
    const proj = projectOntoTracks(tracks.value, x, y);
    const snap = !!(proj && proj.dist < 50);
    const id = uid('gate');
    const labels = {
      start_gantry: 'Meta de Salida',
      start_lights: 'Semáforos Salida',
      footbridge: 'Pasarela',
      drag_tree: 'Árbol Drag',
    };
    gates.value = [
      ...gates.value,
      {
        id,
        name: `${labels[kind] || 'Meta'} ${gates.value.length + 1}`,
        kind,
        snapToTrack: snap,
        trackId: snap ? proj.trackId : null,
        s: snap ? Math.round(proj.s * 10) / 10 : 0,
        x: Math.round((snap ? proj.x : x) * 10) / 10,
        y: Math.round((snap ? proj.y : y) * 10) / 10,
        angleRad: snap ? proj.headingRad : 0,
        widthM: snap ? (Number(proj.track.width) || 12) : 14,
      },
    ];
    selectedItem.value = { type: 'gate', id };
    persist();
    return id;
  }

  function addBox(x, y, kind = newBoxKind.value) {
    pushUndo();
    const def = BOX_KINDS.find((k) => k.id === kind) || BOX_KINDS[0];
    const proj = projectOntoTracks(tracks.value, x, y);
    const snap = !!(proj && proj.dist < 85);
    const id = uid('box');
    const labels = {
      pit_garages: `Boxes ${boxes.value.length + 1}`,
      race_control: `Torre Control ${boxes.value.length + 1}`,
      paddock_tent: `Carpa Paddock ${boxes.value.length + 1}`,
    };
    let bx = x;
    let by = y;
    let angleRad = proj ? Math.atan2(proj.y - y, proj.x - x) : -Math.PI / 2;
    let side = -1;
    let offsetFromEdgeM = 4.0;
    if (snap) {
      side = proj.side;
      offsetFromEdgeM = Math.max(2.0, Math.round((proj.dist - (Number(proj.track.width) || 12) / 2 - def.defaultD / 2) * 10) / 10);
      const dist = (Number(proj.track.width) || 12) / 2 + offsetFromEdgeM + def.defaultD / 2;
      bx = proj.x + proj.nx * side * dist;
      by = proj.y + proj.ny * side * dist;
      angleRad = Math.atan2(-proj.ny * side, -proj.nx * side);
    }
    boxes.value = [
      ...boxes.value,
      {
        id,
        name: labels[kind] || `Boxes ${boxes.value.length + 1}`,
        kind: def.id,
        snapToTrack: snap,
        trackId: snap ? proj.trackId : null,
        s: snap ? Math.round(proj.s * 10) / 10 : 0,
        side,
        offsetFromEdgeM,
        x: Math.round(bx * 10) / 10,
        y: Math.round(by * 10) / 10,
        widthM: def.defaultW,
        depthM: def.defaultD,
        bays: def.defaultBays,
        angleRad,
      },
    ];
    selectedItem.value = { type: 'box', id };
    persist();
    return id;
  }

  function addProp(x, y, kind = newPropKind.value, followTrack = newPropFollowTrack.value) {
    pushUndo();
    const def = PROP_KINDS.find((k) => k.id === kind) || PROP_KINDS[0];
    const proj = followTrack ? projectOntoTracks(tracks.value, x, y) : null;
    const snap = !!(proj && proj.dist < 60);
    const id = uid('prop');
    let px = x;
    let py = y;
    let angleRad = 0;
    let side = -1;
    let offsetFromEdgeM = def.defaultOffsetM;
    if (snap) {
      side = proj.side;
      const edgeDist = Math.max(1.0, proj.dist - (Number(proj.track.width) || 12) / 2);
      offsetFromEdgeM = Math.round(Math.min(25, edgeDist) * 10) / 10;
      const dist = (Number(proj.track.width) || 12) / 2 + offsetFromEdgeM;
      px = proj.x + proj.nx * side * dist;
      py = proj.y + proj.ny * side * dist;
      angleRad = kind === 'light_tower' || kind === 'marshal_post'
        ? Math.atan2(-proj.ny * side, -proj.nx * side)
        : proj.headingRad;
    }
    props.value = [
      ...props.value,
      {
        id,
        kind: def.id,
        snapToTrack: snap,
        trackId: snap ? proj.trackId : null,
        s: snap ? Math.round(proj.s * 10) / 10 : 0,
        side,
        offsetFromEdgeM,
        x: Math.round(px * 10) / 10,
        y: Math.round(py * 10) / 10,
        angleRad,
        count: kind === 'bollard_row' ? 5 : 1,
      },
    ];
    selectedItem.value = { type: 'prop', id };
    persist();
    return id;
  }

  function addArea(nodes, surface = newAreaSurface.value) {
    pushUndo();
    const id = uid('area');
    areas.value = [
      ...areas.value,
      {
        id,
        name: surface === 'gravel' ? 'Escapatoria Grava' : surface === 'sand' ? 'Zona Arena' : 'Paddock Asfalto',
        surface,
        nodes: nodes.map((n) => ({ x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10 })),
      },
    ];
    selectedItem.value = { type: 'area', id };
    persist();
    return id;
  }

  function addStand(x, y) {
    pushUndo();
    const nearest = nearestPointOnTracks(tracks.value, x, y);
    const angleRad = nearest
      ? Math.atan2(nearest.y - y, nearest.x - x)
      : -Math.PI / 2;
    const id = uid('stand');
    stands.value = [
      ...stands.value,
      {
        id,
        name: `Grada ${stands.value.length + 1}`,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        widthM: 80,
        depthM: 16,
        angleRad,
      },
    ];
    selectedItem.value = { type: 'stand', id };
    persist();
    return id;
  }

  function addWood(x, y, radiusM = 85) {
    pushUndo();
    const id = uid('wood');
    woods.value = [
      ...woods.value,
      {
        id,
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        radiusM,
      },
    ];
    selectedItem.value = { type: 'wood', id };
    persist();
    return id;
  }

  function addWater(nodes) {
    pushUndo();
    const id = uid('water');
    waters.value = [
      ...waters.value,
      {
        id,
        name: `Lago ${waters.value.length + 1}`,
        nodes: nodes.map((n) => ({ x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10 })),
      },
    ];
    selectedItem.value = { type: 'water', id };
    persist();
    return id;
  }

  function addSpawn(x, y, headingRad = null) {
    pushUndo();
    const nearest = nearestPointOnTracks(tracks.value, x, y);
    const sx = nearest && nearest.dist < 22 ? nearest.x : x;
    const sy = nearest && nearest.dist < 22 ? nearest.y : y;
    const heading = headingRad !== null ? headingRad : (nearest ? nearest.headingRad : 0);
    const hasMain = spawns.value.some((s) => s.kind === 'spawn');
    const id = uid('sp');
    spawns.value = [
      ...spawns.value,
      {
        id,
        name: hasMain ? `Punto Rápido ${spawns.value.length}` : 'Parrilla de Salida',
        kind: hasMain ? 'quicktravel' : 'spawn',
        x: Math.round(sx * 10) / 10,
        y: Math.round(sy * 10) / 10,
        headingRad: heading,
      },
    ];
    selectedItem.value = { type: 'spawn', id };
    persist();
    return id;
  }

  function removeItem(type, id) {
    pushUndo();
    if (type === 'track') {
      tracks.value = tracks.value.filter((t) => t.id !== id);
      kerbs.value = kerbs.value.filter((k) => k.trackId !== id);
      barriers.value = barriers.value.filter((b) => !(b.mode === 'track' && b.trackId === id));
      for (const g of gates.value) if (g.trackId === id) { g.snapToTrack = false; g.trackId = null; }
      for (const bx of boxes.value) if (bx.trackId === id) { bx.snapToTrack = false; bx.trackId = null; }
      for (const pr of props.value) if (pr.trackId === id) { pr.snapToTrack = false; pr.trackId = null; }
    }
    if (type === 'kerb') kerbs.value = kerbs.value.filter((k) => k.id !== id);
    if (type === 'barrier') barriers.value = barriers.value.filter((b) => b.id !== id);
    if (type === 'gate') gates.value = gates.value.filter((g) => g.id !== id);
    if (type === 'box') boxes.value = boxes.value.filter((b) => b.id !== id);
    if (type === 'prop') props.value = props.value.filter((p) => p.id !== id);
    if (type === 'area') areas.value = areas.value.filter((a) => a.id !== id);
    if (type === 'stand') stands.value = stands.value.filter((s) => s.id !== id);
    if (type === 'wood') woods.value = woods.value.filter((w) => w.id !== id);
    if (type === 'water') waters.value = waters.value.filter((w) => w.id !== id);
    if (type === 'spawn') spawns.value = spawns.value.filter((s) => s.id !== id);
    if (selectedItem.value?.id === id) selectedItem.value = null;
    persist();
  }

  function exportBlueprintJson() {
    return JSON.stringify({
      app: 'mapng-circuit-studio',
      version: 2,
      ...JSON.parse(snapshot()),
    }, null, 2);
  }

  function importBlueprintJson(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || !Array.isArray(parsed.tracks)) {
      throw new Error('Archivo de circuito inválido.');
    }
    pushUndo();
    restoreSnapshot(JSON.stringify(parsed));
  }

  // Initial adaptation & sync on store creation
  recomputeTrackAdapted();
  syncSpawnsToMainStore();

  return {
    resolution,
    metersPerPixel,
    terrainPreset,
    terrainReliefM,
    terrainSeed,
    biomeStyle,
    smoothTrackGrade,
    tracks,
    areas,
    stands,
    woods,
    waters,
    kerbs,
    barriers,
    gates,
    boxes,
    props,
    spawns,
    activeTool,
    newTrackKind,
    newAreaSurface,
    newKerbStyle,
    newBarrierKind,
    newBarrierFollowTrack,
    newBarrierOffsetM,
    newGateKind,
    newBoxKind,
    newPropKind,
    newPropFollowTrack,
    selectedItem,
    revision,
    worldSpanM,
    canUndo: computed(() => undoStack.value.length > 0),
    canRedo: computed(() => redoStack.value.length > 0),
    pushUndo,
    persist,
    undo,
    redo,
    applyPreset,
    addTrack,
    addKerb,
    addTrackBarrier,
    addFreeBarrier,
    addGate,
    addBox,
    addProp,
    addArea,
    addStand,
    addWood,
    addWater,
    addSpawn,
    removeItem,
    syncSpawnsToMainStore,
    exportBlueprintJson,
    importBlueprintJson,
  };
});

