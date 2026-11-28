<template>
  <div
    ref="containerEl"
    class="relative w-full h-full select-none overflow-hidden bg-slate-950"
    tabindex="0"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
  >
    <canvas
      ref="canvasEl"
      class="w-full h-full block"
      :class="cursorClass"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @dblclick="onDoubleClick"
      @wheel.prevent="onWheel"
      @contextmenu.prevent
    />

    <!-- Top-left floating editor toolbar -->
    <div class="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-1 rounded-2xl border border-gray-700/80 bg-gray-900/92 backdrop-blur px-2 py-1.5 shadow-xl text-xs text-gray-100 max-w-[calc(100%-26rem)]">
      <button
        v-for="tool in TOOLS"
        :key="tool.id"
        type="button"
        :title="tool.hint"
        class="flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors whitespace-nowrap"
        :class="store.activeTool === tool.id
          ? 'bg-brand text-white font-semibold shadow-sm'
          : 'text-gray-300 hover:bg-gray-800 hover:text-white'"
        @click="selectTool(tool.id)"
      >
        <component :is="tool.icon" :size="14" />
        <span>{{ tool.label }}</span>
      </button>

      <div class="h-5 w-px bg-gray-700 mx-0.5" />

      <!-- Contextual sub-options for active tool -->
      <select
        v-if="store.activeTool === 'draw_track'"
        v-model="store.newTrackKind"
        class="rounded-lg border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-brand"
        title="Tipo de pista a dibujar"
      >
        <option v-for="k in TRACK_KINDS" :key="k.id" :value="k.id">{{ k.label }}</option>
      </select>

      <select
        v-if="store.activeTool === 'place_kerb'"
        v-model="store.newKerbStyle"
        class="rounded-lg border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-brand"
        title="Estilo del piano"
      >
        <option v-for="k in KERB_STYLES" :key="k.id" :value="k.id">{{ k.label }}</option>
      </select>

      <template v-if="store.activeTool === 'draw_barrier'">
        <select
          v-model="store.newBarrierKind"
          class="rounded-lg border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-brand"
          title="Tipo de valla o barrera"
        >
          <option v-for="b in BARRIER_KINDS" :key="b.id" :value="b.id">{{ b.label }}</option>
        </select>
        <label class="flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-800/90 px-2 py-1 text-xs cursor-pointer" title="Adapta la valla automáticamente siguiendo la curva de la pista">
          <input type="checkbox" v-model="store.newBarrierFollowTrack" class="accent-brand" @change="cancelDraft()" />
          <span>Adaptar a pista</span>
        </label>
        <label v-if="store.newBarrierFollowTrack" class="flex items-center gap-1 text-xs text-gray-300 px-1" title="Separación desde el borde del asfalto">
          <span>Sep:</span>
          <input
            v-model.number="store.newBarrierOffsetM"
            type="number"
            min="0.6"
            max="25"
            step="0.5"
            class="w-12 rounded border border-gray-600 bg-gray-800 px-1 py-0.5 text-xs text-center"
          />
          <span>m</span>
        </label>
      </template>

      <select
        v-if="store.activeTool === 'place_gate'"
        v-model="store.newGateKind"
        class="rounded-lg border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-brand"
        title="Tipo de meta o puente"
      >
        <option v-for="g in GATE_KINDS" :key="g.id" :value="g.id">{{ g.label }}</option>
      </select>

      <select
        v-if="store.activeTool === 'place_box'"
        v-model="store.newBoxKind"
        class="rounded-lg border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-brand"
        title="Tipo de edificio / boxes"
      >
        <option v-for="b in BOX_KINDS" :key="b.id" :value="b.id">{{ b.label }}</option>
      </select>

      <template v-if="store.activeTool === 'place_prop'">
        <select
          v-model="store.newPropKind"
          class="rounded-lg border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-brand"
          title="Objeto de circuito"
        >
          <option v-for="p in PROP_KINDS" :key="p.id" :value="p.id">{{ p.label }}</option>
        </select>
        <label class="flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-800/90 px-2 py-1 text-xs cursor-pointer" title="Alinear automáticamente al borde de la pista">
          <input type="checkbox" v-model="store.newPropFollowTrack" class="accent-brand" />
          <span>Adaptar a pista</span>
        </label>
      </template>

      <select
        v-if="store.activeTool === 'draw_area'"
        v-model="store.newAreaSurface"
        class="rounded-lg border border-gray-600 bg-gray-800 px-2 py-1 text-xs text-gray-100 focus:outline-none focus:border-brand"
        title="Superficie de la zona"
      >
        <option value="asphalt">Paddock (Asfalto)</option>
        <option value="gravel">Escapatoria (Grava)</option>
        <option value="sand">Escapatoria (Arena)</option>
      </select>

      <button
        type="button"
        :disabled="!store.canUndo"
        title="Deshacer (Ctrl+Z)"
        class="rounded-lg p-1.5 text-gray-300 hover:bg-gray-800 hover:text-white disabled:opacity-35 disabled:pointer-events-none"
        @click="store.undo()"
      >
        <Undo2 :size="14" />
      </button>
      <button
        type="button"
        :disabled="!store.canRedo"
        title="Rehacer (Ctrl+Y)"
        class="rounded-lg p-1.5 text-gray-300 hover:bg-gray-800 hover:text-white disabled:opacity-35 disabled:pointer-events-none"
        @click="store.redo()"
      >
        <Redo2 :size="14" />
      </button>
      <button
        type="button"
        :title="snapToGrid ? 'Ajuste a grilla (10 m): Activado' : 'Ajuste a grilla: Desactivado'"
        class="rounded-lg p-1.5 transition-colors"
        :class="snapToGrid ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40' : 'text-gray-400 hover:bg-gray-800'"
        @click="snapToGrid = !snapToGrid"
      >
        <Magnet :size="14" />
      </button>
      <button
        type="button"
        title="Centrar vista en el circuito"
        class="rounded-lg p-1.5 text-gray-300 hover:bg-gray-800 hover:text-white"
        @click="fitView"
      >
        <Maximize2 :size="14" />
      </button>
    </div>

    <!-- Active track-adapted span banner (kerb or track-adapted barrier) -->
    <div
      v-if="trackSpanDraft"
      class="absolute top-16 left-4 z-20 flex items-center gap-2 rounded-xl border border-amber-400/60 bg-gray-900/95 px-3 py-1.5 text-xs text-gray-100 shadow-lg"
    >
      <span>
        {{ trackSpanDraft.kind === 'kerb' ? 'Piano adaptado a curva' : 'Valla adaptada a pista' }}:
        mueve el ratón por la curva y haz clic para fijar el final · Esc cancelar
      </span>
      <button
        type="button"
        class="rounded bg-gray-700 px-2 py-0.5 text-gray-200 hover:bg-gray-600"
        @click="cancelDraft"
      >
        Cancelar
      </button>
    </div>

    <!-- Helper tip for track-adapted tools before first click -->
    <div
      v-else-if="toolBannerText"
      class="absolute top-16 left-4 z-20 flex items-center gap-2 rounded-xl border border-gray-700/80 bg-gray-900/90 px-3 py-1.5 text-xs text-gray-200 shadow-lg pointer-events-none"
    >
      <span>{{ toolBannerText }}</span>
    </div>

    <!-- Active polyline/polygon drawing banner -->
    <div
      v-if="draftPoints.length > 0"
      class="absolute top-16 left-4 z-20 flex items-center gap-2 rounded-xl border border-brand/50 bg-gray-900/95 px-3 py-1.5 text-xs text-gray-100 shadow-lg"
    >
      <span>{{ draftPoints.length }} punto(s) · Doble clic o Enter para finalizar · Esc cancelar</span>
      <button
        v-if="draftPoints.length >= ((store.activeTool === 'draw_track' || store.activeTool === 'draw_barrier') ? 2 : 3)"
        type="button"
        class="rounded bg-brand px-2 py-0.5 font-semibold text-white hover:bg-brand-500"
        @click="finishDraft(false)"
      >
        Finalizar
      </button>
      <button
        v-if="store.activeTool === 'draw_track' && draftPoints.length >= 3"
        type="button"
        class="rounded bg-emerald-600 px-2 py-0.5 font-semibold text-white hover:bg-emerald-500"
        @click="finishDraft(true)"
      >
        Cerrar bucle
      </button>
      <button
        type="button"
        class="rounded bg-gray-700 px-2 py-0.5 text-gray-200 hover:bg-gray-600"
        @click="cancelDraft"
      >
        Cancelar
      </button>
    </div>

    <!-- Bottom-left status & legend -->
    <div class="absolute bottom-4 left-4 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-gray-700/80 bg-gray-900/90 backdrop-blur px-3 py-1.5 text-xs text-gray-300 shadow-lg pointer-events-none">
      <span class="font-mono text-gray-200">
        X: {{ Math.round(cursorWorld.x) }} m · Y: {{ Math.round(cursorWorld.y) }} m
      </span>
      <span class="text-gray-500">|</span>
      <span>Área: {{ store.worldSpanM }} × {{ store.worldSpanM }} m ({{ store.resolution }} px @ {{ store.metersPerPixel }} m/px)</span>
      <span class="text-gray-500">|</span>
      <span>Longitud total: {{ totalLengthText }}</span>
      <span class="hidden sm:inline text-gray-500">| Clic der. / rueda: mover y zoom</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import {
  MousePointer2,
  Spline,
  Shield,
  FlagTriangleRight,
  Warehouse,
  Cone,
  Square,
  Landmark,
  Trees,
  Waves,
  Flag,
  Undo2,
  Redo2,
  Magnet,
  Maximize2,
  StretchHorizontal,
} from 'lucide-vue-next';
import { useCircuitStore } from '../../stores/circuitStore.js';
import {
  TRACK_KINDS,
  KERB_STYLES,
  BARRIER_KINDS,
  GATE_KINDS,
  BOX_KINDS,
  PROP_KINDS,
  sampleTrackSpline,
  trackLengthMeters,
  projectOntoTracks,
  extractTrackEdgePolyline,
  wrapArcS,
} from '../../services/circuitPresets.js';

const store = useCircuitStore();

const TOOLS = [
  { id: 'select', label: 'Editar', hint: 'Seleccionar y mover elementos o nodos', icon: MousePointer2 },
  { id: 'draw_track', label: 'Pista', hint: 'Trazar una nueva pista, recta drag o pit lane', icon: Spline },
  { id: 'place_kerb', label: 'Pianos', hint: 'Colocar piano adaptado automáticamente al borde/curva de la pista', icon: StretchHorizontal },
  { id: 'draw_barrier', label: 'Vallas', hint: 'Guardarraíles, muros, barreras de neumáticos y vallas', icon: Shield },
  { id: 'place_gate', label: 'Meta', hint: 'Meta de salida, semáforos F1, pasarela o árbol drag (se ajusta a la pista)', icon: FlagTriangleRight },
  { id: 'place_box', label: 'Boxes', hint: 'Boxes / garajes pit lane, torre de control o carpas paddock', icon: Warehouse },
  { id: 'place_prop', label: 'Objetos', hint: 'Torres de luz, pilas de neumáticos, puestos de comisarios y bolardos', icon: Cone },
  { id: 'draw_area', label: 'Zonas', hint: 'Dibujar paddock asfaltado o escapatoria de grava', icon: Square },
  { id: 'place_stand', label: 'Grada', hint: 'Colocar grada orientada hacia la pista', icon: Landmark },
  { id: 'place_wood', label: 'Bosque', hint: 'Colocar zona arbolada', icon: Trees },
  { id: 'draw_water', label: 'Lago', hint: 'Dibujar zona de agua', icon: Waves },
  { id: 'place_spawn', label: 'Salida', hint: 'Punto de aparición del coche en BeamNG', icon: Flag },
];

const containerEl = ref(null);
const canvasEl = ref(null);
const snapToGrid = ref(false);
const cursorWorld = ref({ x: 0, y: 0 });
const draftPoints = ref([]);
const trackSpanDraft = ref(null); // { kind: 'kerb'|'barrier', trackId, startS, side }
const spaceDown = ref(false);

const camX = ref(0);
const camY = ref(0);
const pxPerM = ref(0.65);

let dragState = null;
let hoverTarget = null;
let rafId = 0;

const totalLengthText = computed(() => {
  const m = store.tracks.reduce((sum, tr) => sum + trackLengthMeters(tr.nodes, { closed: tr.closed, smooth: tr.smoothness }), 0);
  return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
});

const toolBannerText = computed(() => {
  if (store.activeTool === 'place_kerb') {
    return 'Acércate al borde interior o exterior de una curva: clic 1 inicio y clic 2 fin (o doble clic para piano rápido de 35 m).';
  }
  if (store.activeTool === 'draw_barrier') {
    return store.newBarrierFollowTrack
      ? 'Modo adaptado a pista: haz clic en un borde de pista y luego más adelante en la curva para trazar la valla automáticamente.'
      : 'Modo libre: haz clic para trazar puntos de la valla (doble clic para terminar).';
  }
  if (store.activeTool === 'place_gate') {
    return 'Acércate a la pista: el arco de meta se alinea y ajusta automáticamente al ancho del trazado.';
  }
  if (store.activeTool === 'place_box') {
    return 'Haz clic junto al Pit Lane o recta principal: los boxes se orientarán automáticamente hacia la pista.';
  }
  if (store.activeTool === 'place_prop') {
    return store.newPropFollowTrack
      ? 'Acércate a un borde de la pista para alinear y orientar el objeto automáticamente.'
      : 'Haz clic en cualquier punto del circuito para colocar el objeto.';
  }
  return '';
});

const cursorClass = computed(() => {
  if (spaceDown.value || dragState?.kind === 'pan') return 'cursor-grabbing';
  if (store.activeTool === 'select') return hoverTarget ? 'cursor-pointer' : 'cursor-default';
  return 'cursor-crosshair';
});

function selectTool(id) {
  if (draftPoints.value.length || trackSpanDraft.value) cancelDraft();
  store.activeTool = id;
}

function worldToScreen(wx, wy) {
  const canvas = canvasEl.value;
  if (!canvas) return { sx: 0, sy: 0 };
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  return {
    sx: w / 2 + (wx - camX.value) * pxPerM.value,
    sy: h / 2 - (wy - camY.value) * pxPerM.value,
  };
}

function screenToWorld(sx, sy) {
  const canvas = canvasEl.value;
  if (!canvas) return { x: 0, y: 0 };
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  let x = camX.value + (sx - w / 2) / pxPerM.value;
  let y = camY.value - (sy - h / 2) / pxPerM.value;
  if (snapToGrid.value) {
    x = Math.round(x / 10) * 10;
    y = Math.round(y / 10) * 10;
  }
  return { x, y };
}

function clampToMap(wx, wy) {
  const half = store.worldSpanM / 2 - 4;
  return {
    x: Math.max(-half, Math.min(half, wx)),
    y: Math.max(-half, Math.min(half, wy)),
  };
}

function fitView() {
  const canvas = canvasEl.value;
  if (!canvas) return;
  const w = canvas.clientWidth || 800;
  const h = canvas.clientHeight || 600;
  const span = store.worldSpanM || 1024;
  pxPerM.value = Math.max(0.12, Math.min(3, (Math.min(w, h) * 0.84) / span));
  camX.value = 0;
  camY.value = 0;
  scheduleDraw();
}

function getKerbPolyline(kb) {
  const tr = store.tracks.find((t) => t.id === kb.trackId);
  if (!tr) return [];
  const side = kb.side >= 0 ? 1 : -1;
  const kerbW = Number(kb.widthM) || 1.0;
  const offsetM = side * ((Number(tr.width) || 12) / 2 - 0.1 + kerbW / 2);
  return extractTrackEdgePolyline(tr, kb.startS, kb.endS, offsetM, 2.5);
}

function getBarrierPolyline(bar) {
  if (bar.mode === 'track') {
    const tr = store.tracks.find((t) => t.id === bar.trackId);
    if (!tr) return [];
    const side = bar.side >= 0 ? 1 : -1;
    const offsetM = side * ((Number(tr.width) || 12) / 2 + Math.max(0.6, Number(bar.offsetFromEdgeM) || 2.0));
    return extractTrackEdgePolyline(tr, bar.startS, bar.endS, offsetM, 3.0);
  }
  return bar.nodes || [];
}

function distToPolyline(pts, wx, wy) {
  let minD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((wx - a.x) * dx + (wy - a.y) * dy) / l2));
    const d = Math.hypot(wx - (a.x + dx * u), wy - (a.y + dy * u));
    if (d < minD) minD = d;
  }
  return minD;
}

function hitTest(sx, sy) {
  const threshPx = 11;
  const worldPt = screenToWorld(sx, sy);

  // 1. Selected spawn direction handle
  if (store.selectedItem?.type === 'spawn') {
    const sp = store.spawns.find((s) => s.id === store.selectedItem.id);
    if (sp) {
      const ang = sp.headingRad || 0;
      const tipX = sp.x + Math.cos(ang) * (24 / pxPerM.value);
      const tipY = sp.y + Math.sin(ang) * (24 / pxPerM.value);
      const p = worldToScreen(tipX, tipY);
      if (Math.hypot(sx - p.sx, sy - p.sy) <= threshPx) {
        return { kind: 'spawn_dir', id: sp.id };
      }
    }
  }

  // 2. Spawns
  for (const sp of store.spawns) {
    const p = worldToScreen(sp.x, sp.y);
    if (Math.hypot(sx - p.sx, sy - p.sy) <= threshPx + 2) {
      return { kind: 'spawn_move', id: sp.id };
    }
  }

  // 3. Gates (Meta / Pasarelas)
  for (const gt of store.gates) {
    const p = worldToScreen(gt.x, gt.y);
    const hitR = Math.max(12, ((gt.widthM || 12) * pxPerM.value) * 0.55);
    if (Math.hypot(sx - p.sx, sy - p.sy) <= hitR) {
      return { kind: 'gate_move', id: gt.id };
    }
  }

  // 4. Trackside Props
  for (const pr of store.props) {
    const p = worldToScreen(pr.x, pr.y);
    if (Math.hypot(sx - p.sx, sy - p.sy) <= threshPx + 2) {
      return { kind: 'prop_move', id: pr.id };
    }
  }

  // 5. Boxes / Pit Garages (rotation handle + body)
  for (const bx of store.boxes) {
    if (store.selectedItem?.type === 'box' && store.selectedItem.id === bx.id && !bx.snapToTrack) {
      const ang = bx.angleRad || 0;
      const hDist = (bx.depthM || 14) / 2 + 16 / pxPerM.value;
      const hp = worldToScreen(bx.x + Math.cos(ang) * hDist, bx.y + Math.sin(ang) * hDist);
      if (Math.hypot(sx - hp.sx, sy - hp.sy) <= threshPx) {
        return { kind: 'box_rot', id: bx.id };
      }
    }
    const p = worldToScreen(bx.x, bx.y);
    if (Math.hypot(sx - p.sx, sy - p.sy) <= Math.max(14, ((bx.widthM || 40) * pxPerM.value) * 0.45)) {
      return { kind: 'box_move', id: bx.id };
    }
  }

  // 6. Track nodes & segment midpoints
  for (const tr of store.tracks) {
    for (let i = 0; i < tr.nodes.length; i++) {
      const n = tr.nodes[i];
      const p = worldToScreen(n.x, n.y);
      if (Math.hypot(sx - p.sx, sy - p.sy) <= threshPx) {
        return { kind: 'track_node', id: tr.id, nodeIndex: i };
      }
    }
  }

  for (const tr of store.tracks) {
    const count = tr.closed ? tr.nodes.length : tr.nodes.length - 1;
    for (let i = 0; i < count; i++) {
      const a = tr.nodes[i];
      const b = tr.nodes[(i + 1) % tr.nodes.length];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const mp = worldToScreen(mx, my);
      if (Math.hypot(sx - mp.sx, sy - mp.sy) <= 9) {
        return { kind: 'track_midpoint', id: tr.id, insertIndex: i + 1, x: mx, y: my };
      }
    }
  }

  // 7. Freehand barrier vertices
  for (const bar of store.barriers) {
    if (bar.mode !== 'free' || !Array.isArray(bar.nodes)) continue;
    for (let i = 0; i < bar.nodes.length; i++) {
      const p = worldToScreen(bar.nodes[i].x, bar.nodes[i].y);
      if (Math.hypot(sx - p.sx, sy - p.sy) <= threshPx) {
        return { kind: 'barrier_node', id: bar.id, nodeIndex: i };
      }
    }
  }

  // 8. Stands (rotation handle + body)
  for (const st of store.stands) {
    const ang = st.angleRad || 0;
    const hDist = (st.depthM || 16) / 2 + 16 / pxPerM.value;
    const hp = worldToScreen(st.x + Math.cos(ang) * hDist, st.y + Math.sin(ang) * hDist);
    if (store.selectedItem?.type === 'stand' && store.selectedItem.id === st.id && Math.hypot(sx - hp.sx, sy - hp.sy) <= threshPx) {
      return { kind: 'stand_rot', id: st.id };
    }
    const p = worldToScreen(st.x, st.y);
    if (Math.hypot(sx - p.sx, sy - p.sy) <= Math.max(14, ((st.widthM || 60) * pxPerM.value) * 0.35)) {
      return { kind: 'stand_move', id: st.id };
    }
  }

  // 9. Area & Water vertices
  for (const area of store.areas) {
    for (let i = 0; i < area.nodes.length; i++) {
      const p = worldToScreen(area.nodes[i].x, area.nodes[i].y);
      if (Math.hypot(sx - p.sx, sy - p.sy) <= threshPx) {
        return { kind: 'area_node', id: area.id, nodeIndex: i };
      }
    }
  }
  for (const wt of store.waters) {
    for (let i = 0; i < wt.nodes.length; i++) {
      const p = worldToScreen(wt.nodes[i].x, wt.nodes[i].y);
      if (Math.hypot(sx - p.sx, sy - p.sy) <= threshPx) {
        return { kind: 'water_node', id: wt.id, nodeIndex: i };
      }
    }
  }

  // 10. Woods (radius handle + center)
  for (const w of store.woods) {
    const edgeP = worldToScreen(w.x + w.radiusM, w.y);
    if (store.selectedItem?.type === 'wood' && store.selectedItem.id === w.id && Math.hypot(sx - edgeP.sx, sy - edgeP.sy) <= threshPx) {
      return { kind: 'wood_rad', id: w.id };
    }
    const p = worldToScreen(w.x, w.y);
    if (Math.hypot(sx - p.sx, sy - p.sy) <= 14) {
      return { kind: 'wood_move', id: w.id };
    }
  }

  // 11. Kerbs & Barriers polyline selection
  const polyHitM = Math.max(4, 9 / pxPerM.value);
  for (const kb of store.kerbs) {
    const pts = getKerbPolyline(kb);
    if (pts.length >= 2 && distToPolyline(pts, worldPt.x, worldPt.y) <= polyHitM) {
      return { kind: 'kerb_select', id: kb.id };
    }
  }
  for (const bar of store.barriers) {
    const pts = getBarrierPolyline(bar);
    if (pts.length >= 2 && distToPolyline(pts, worldPt.x, worldPt.y) <= polyHitM) {
      return { kind: 'barrier_select', id: bar.id };
    }
  }

  // 12. Click near a track line to select that track
  for (const tr of store.tracks) {
    const pts = sampleTrackSpline(tr.nodes, { closed: tr.closed, smooth: tr.smoothness, stepM: 8 });
    const hitDistM = Math.max((tr.width || 10) * 0.75, 10 / pxPerM.value);
    if (distToPolyline(pts, worldPt.x, worldPt.y) <= hitDistM) {
      return { kind: 'track_select', id: tr.id };
    }
  }

  return null;
}

function getLocalPos(e) {
  const rect = canvasEl.value.getBoundingClientRect();
  return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
}

function onPointerDown(e) {
  containerEl.value?.focus();
  const { sx, sy } = getLocalPos(e);
  const rawW = screenToWorld(sx, sy);
  const clamped = clampToMap(rawW.x, rawW.y);

  if (e.button === 1 || e.button === 2 || spaceDown.value) {
    dragState = {
      kind: 'pan',
      startSx: sx,
      startSy: sy,
      startCamX: camX.value,
      startCamY: camY.value,
    };
    canvasEl.value?.setPointerCapture?.(e.pointerId);
    return;
  }

  if (e.button !== 0) return;

  const tool = store.activeTool;

  // Track-adapted Kerb placement (2 clicks along curve, or Shift+Click for quick 35m curve kerb)
  if (tool === 'place_kerb') {
    const proj = projectOntoTracks(store.tracks, clamped.x, clamped.y, trackSpanDraft.value?.trackId || null);
    if (!proj || proj.dist > 45) return;
    if (e.shiftKey && !trackSpanDraft.value) {
      const halfSpan = Math.min(18, proj.totalLen * 0.15);
      store.addKerb({
        trackId: proj.trackId,
        startS: wrapArcS(proj.s - halfSpan, proj.totalLen, proj.arc.closed),
        endS: wrapArcS(proj.s + halfSpan, proj.totalLen, proj.arc.closed),
        side: proj.side,
        widthM: proj.track.kind === 'kart' ? 0.8 : 1.1,
      });
      scheduleDraw();
      return;
    }
    if (!trackSpanDraft.value) {
      trackSpanDraft.value = { kind: 'kerb', trackId: proj.trackId, startS: proj.s, side: proj.side };
      scheduleDraw();
      return;
    }
    if (Math.abs(proj.s - trackSpanDraft.value.startS) >= 2) {
      store.addKerb({
        trackId: trackSpanDraft.value.trackId,
        startS: trackSpanDraft.value.startS,
        endS: proj.s,
        side: trackSpanDraft.value.side,
        widthM: proj.track.kind === 'kart' ? 0.8 : 1.1,
      });
      trackSpanDraft.value = null;
      scheduleDraw();
    }
    return;
  }

  // Barrier placement: either track-adapted (2 clicks) or freehand polyline
  if (tool === 'draw_barrier') {
    if (store.newBarrierFollowTrack) {
      const proj = projectOntoTracks(store.tracks, clamped.x, clamped.y, trackSpanDraft.value?.trackId || null);
      if (!proj || proj.dist > 60) return;
      if (!trackSpanDraft.value) {
        trackSpanDraft.value = { kind: 'barrier', trackId: proj.trackId, startS: proj.s, side: proj.side };
        scheduleDraw();
        return;
      }
      if (Math.abs(proj.s - trackSpanDraft.value.startS) >= 2) {
        store.addTrackBarrier({
          trackId: trackSpanDraft.value.trackId,
          startS: trackSpanDraft.value.startS,
          endS: proj.s,
          side: trackSpanDraft.value.side,
          offsetFromEdgeM: store.newBarrierOffsetM,
          kind: store.newBarrierKind,
        });
        trackSpanDraft.value = null;
        scheduleDraw();
      }
      return;
    }
    draftPoints.value = [...draftPoints.value, clamped];
    scheduleDraw();
    return;
  }

  if (tool === 'place_gate') {
    store.addGate(clamped.x, clamped.y, store.newGateKind);
    store.activeTool = 'select';
    scheduleDraw();
    return;
  }

  if (tool === 'place_box') {
    store.addBox(clamped.x, clamped.y, store.newBoxKind);
    store.activeTool = 'select';
    scheduleDraw();
    return;
  }

  if (tool === 'place_prop') {
    store.addProp(clamped.x, clamped.y, store.newPropKind, store.newPropFollowTrack);
    scheduleDraw();
    return;
  }

  if (tool === 'draw_track' || tool === 'draw_area' || tool === 'draw_water') {
    if (draftPoints.value.length >= 3) {
      const first = worldToScreen(draftPoints.value[0].x, draftPoints.value[0].y);
      if (Math.hypot(sx - first.sx, sy - first.sy) < 14) {
        finishDraft(true);
        return;
      }
    }
    draftPoints.value = [...draftPoints.value, clamped];
    scheduleDraw();
    return;
  }

  if (tool === 'place_stand') {
    store.addStand(clamped.x, clamped.y);
    store.activeTool = 'select';
    scheduleDraw();
    return;
  }

  if (tool === 'place_wood') {
    store.addWood(clamped.x, clamped.y, Math.max(40, Math.round(store.worldSpanM * 0.08)));
    scheduleDraw();
    return;
  }

  if (tool === 'place_spawn') {
    store.addSpawn(clamped.x, clamped.y);
    store.activeTool = 'select';
    scheduleDraw();
    return;
  }

  // Select / edit mode
  const hit = hitTest(sx, sy);
  if (!hit) {
    store.selectedItem = null;
    dragState = {
      kind: 'pan',
      startSx: sx,
      startSy: sy,
      startCamX: camX.value,
      startCamY: camY.value,
    };
    canvasEl.value?.setPointerCapture?.(e.pointerId);
    scheduleDraw();
    return;
  }

  if (hit.kind === 'track_midpoint') {
    store.pushUndo();
    const tr = store.tracks.find((t) => t.id === hit.id);
    if (tr) {
      const prevNode = tr.nodes[hit.insertIndex - 1] || tr.nodes[0];
      const nextNode = tr.nodes[hit.insertIndex % tr.nodes.length] || prevNode;
      tr.nodes.splice(hit.insertIndex, 0, {
        x: Math.round(hit.x * 10) / 10,
        y: Math.round(hit.y * 10) / 10,
        zOffset: Math.round(((prevNode.zOffset || 0) + (nextNode.zOffset || 0)) * 5) / 10,
        structure: prevNode.structure === nextNode.structure ? prevNode.structure : 'none',
      });
      store.selectedItem = { type: 'track', id: tr.id, nodeIndex: hit.insertIndex };
      store.persist();
      dragState = { kind: 'track_node', id: tr.id, nodeIndex: hit.insertIndex, pushedUndo: true };
      canvasEl.value?.setPointerCapture?.(e.pointerId);
    }
    scheduleDraw();
    return;
  }

  if (hit.kind === 'track_select') {
    store.selectedItem = { type: 'track', id: hit.id };
    scheduleDraw();
    return;
  }
  if (hit.kind === 'kerb_select') {
    store.selectedItem = { type: 'kerb', id: hit.id };
    scheduleDraw();
    return;
  }
  if (hit.kind === 'barrier_select') {
    store.selectedItem = { type: 'barrier', id: hit.id };
    scheduleDraw();
    return;
  }

  if (hit.kind === 'track_node') {
    store.selectedItem = { type: 'track', id: hit.id, nodeIndex: hit.nodeIndex };
  } else if (hit.kind === 'barrier_node') {
    store.selectedItem = { type: 'barrier', id: hit.id, nodeIndex: hit.nodeIndex };
  } else if (hit.kind === 'area_node') {
    store.selectedItem = { type: 'area', id: hit.id, nodeIndex: hit.nodeIndex };
  } else if (hit.kind === 'water_node') {
    store.selectedItem = { type: 'water', id: hit.id, nodeIndex: hit.nodeIndex };
  } else if (hit.kind.startsWith('stand')) {
    store.selectedItem = { type: 'stand', id: hit.id };
  } else if (hit.kind.startsWith('box')) {
    store.selectedItem = { type: 'box', id: hit.id };
  } else if (hit.kind.startsWith('gate')) {
    store.selectedItem = { type: 'gate', id: hit.id };
  } else if (hit.kind.startsWith('prop')) {
    store.selectedItem = { type: 'prop', id: hit.id };
  } else if (hit.kind.startsWith('wood')) {
    store.selectedItem = { type: 'wood', id: hit.id };
  } else if (hit.kind.startsWith('spawn')) {
    store.selectedItem = { type: 'spawn', id: hit.id };
  }

  dragState = { ...hit, pushedUndo: false };
  canvasEl.value?.setPointerCapture?.(e.pointerId);
  scheduleDraw();
}

function onPointerMove(e) {
  const { sx, sy } = getLocalPos(e);
  const w = screenToWorld(sx, sy);
  cursorWorld.value = w;

  if (!dragState) {
    if (store.activeTool === 'select') {
      const nextHover = hitTest(sx, sy);
      if (JSON.stringify(nextHover) !== JSON.stringify(hoverTarget)) {
        hoverTarget = nextHover;
        scheduleDraw();
      }
    } else if (
      draftPoints.value.length > 0
      || trackSpanDraft.value
      || ['place_kerb', 'draw_barrier', 'place_gate', 'place_box', 'place_prop'].includes(store.activeTool)
    ) {
      scheduleDraw();
    }
    return;
  }

  if (dragState.kind === 'pan') {
    camX.value = dragState.startCamX - (sx - dragState.startSx) / pxPerM.value;
    camY.value = dragState.startCamY + (sy - dragState.startSy) / pxPerM.value;
    scheduleDraw();
    return;
  }

  if (!dragState.pushedUndo) {
    store.pushUndo();
    dragState.pushedUndo = true;
  }

  const clamped = clampToMap(w.x, w.y);

  if (dragState.kind === 'track_node') {
    const tr = store.tracks.find((t) => t.id === dragState.id);
    if (tr && tr.nodes[dragState.nodeIndex]) {
      tr.nodes[dragState.nodeIndex].x = Math.round(clamped.x * 10) / 10;
      tr.nodes[dragState.nodeIndex].y = Math.round(clamped.y * 10) / 10;
    }
  } else if (dragState.kind === 'barrier_node') {
    const bar = store.barriers.find((b) => b.id === dragState.id);
    if (bar && bar.nodes?.[dragState.nodeIndex]) {
      bar.nodes[dragState.nodeIndex].x = Math.round(clamped.x * 10) / 10;
      bar.nodes[dragState.nodeIndex].y = Math.round(clamped.y * 10) / 10;
    }
  } else if (dragState.kind === 'area_node') {
    const ar = store.areas.find((a) => a.id === dragState.id);
    if (ar && ar.nodes[dragState.nodeIndex]) {
      ar.nodes[dragState.nodeIndex].x = Math.round(clamped.x * 10) / 10;
      ar.nodes[dragState.nodeIndex].y = Math.round(clamped.y * 10) / 10;
    }
  } else if (dragState.kind === 'water_node') {
    const wt = store.waters.find((x) => x.id === dragState.id);
    if (wt && wt.nodes[dragState.nodeIndex]) {
      wt.nodes[dragState.nodeIndex].x = Math.round(clamped.x * 10) / 10;
      wt.nodes[dragState.nodeIndex].y = Math.round(clamped.y * 10) / 10;
    }
  } else if (dragState.kind === 'gate_move') {
    const gt = store.gates.find((g) => g.id === dragState.id);
    if (gt) {
      if (gt.snapToTrack && gt.trackId) {
        const proj = projectOntoTracks(store.tracks, clamped.x, clamped.y, gt.trackId);
        if (proj) {
          gt.s = Math.round(proj.s * 10) / 10;
          gt.x = Math.round(proj.x * 10) / 10;
          gt.y = Math.round(proj.y * 10) / 10;
          gt.angleRad = proj.headingRad;
          gt.widthM = Number(proj.track.width) || 12;
        }
      } else {
        gt.x = Math.round(clamped.x * 10) / 10;
        gt.y = Math.round(clamped.y * 10) / 10;
      }
    }
  } else if (dragState.kind === 'box_move') {
    const bx = store.boxes.find((b) => b.id === dragState.id);
    if (bx) {
      if (bx.snapToTrack && bx.trackId) {
        const proj = projectOntoTracks(store.tracks, clamped.x, clamped.y, bx.trackId);
        if (proj) {
          const side = proj.side;
          const off = Math.max(1.5, Math.round((proj.dist - (Number(proj.track.width) || 12) / 2 - (bx.depthM || 14) / 2) * 10) / 10);
          const dist = (Number(proj.track.width) || 12) / 2 + off + (bx.depthM || 14) / 2;
          bx.s = Math.round(proj.s * 10) / 10;
          bx.side = side;
          bx.offsetFromEdgeM = off;
          bx.x = Math.round((proj.x + proj.nx * side * dist) * 10) / 10;
          bx.y = Math.round((proj.y + proj.ny * side * dist) * 10) / 10;
          bx.angleRad = Math.atan2(-proj.ny * side, -proj.nx * side);
        }
      } else {
        bx.x = Math.round(clamped.x * 10) / 10;
        bx.y = Math.round(clamped.y * 10) / 10;
      }
    }
  } else if (dragState.kind === 'box_rot') {
    const bx = store.boxes.find((b) => b.id === dragState.id);
    if (bx) bx.angleRad = Math.atan2(w.y - bx.y, w.x - bx.x);
  } else if (dragState.kind === 'prop_move') {
    const pr = store.props.find((p) => p.id === dragState.id);
    if (pr) {
      if (pr.snapToTrack && pr.trackId) {
        const proj = projectOntoTracks(store.tracks, clamped.x, clamped.y, pr.trackId);
        if (proj) {
          const side = proj.side;
          const off = Math.max(0.8, Math.min(30, Math.round((proj.dist - (Number(proj.track.width) || 12) / 2) * 10) / 10));
          const dist = (Number(proj.track.width) || 12) / 2 + off;
          pr.s = Math.round(proj.s * 10) / 10;
          pr.side = side;
          pr.offsetFromEdgeM = off;
          pr.x = Math.round((proj.x + proj.nx * side * dist) * 10) / 10;
          pr.y = Math.round((proj.y + proj.ny * side * dist) * 10) / 10;
          pr.angleRad = pr.kind === 'light_tower' || pr.kind === 'marshal_post'
            ? Math.atan2(-proj.ny * side, -proj.nx * side)
            : proj.headingRad;
        }
      } else {
        pr.x = Math.round(clamped.x * 10) / 10;
        pr.y = Math.round(clamped.y * 10) / 10;
      }
    }
  } else if (dragState.kind === 'stand_move') {
    const st = store.stands.find((s) => s.id === dragState.id);
    if (st) {
      st.x = Math.round(clamped.x * 10) / 10;
      st.y = Math.round(clamped.y * 10) / 10;
    }
  } else if (dragState.kind === 'stand_rot') {
    const st = store.stands.find((s) => s.id === dragState.id);
    if (st) st.angleRad = Math.atan2(w.y - st.y, w.x - st.x);
  } else if (dragState.kind === 'wood_move') {
    const wd = store.woods.find((x) => x.id === dragState.id);
    if (wd) {
      wd.x = Math.round(clamped.x * 10) / 10;
      wd.y = Math.round(clamped.y * 10) / 10;
    }
  } else if (dragState.kind === 'wood_rad') {
    const wd = store.woods.find((x) => x.id === dragState.id);
    if (wd) wd.radiusM = Math.max(15, Math.min(350, Math.round(Math.hypot(w.x - wd.x, w.y - wd.y))));
  } else if (dragState.kind === 'spawn_move') {
    const sp = store.spawns.find((s) => s.id === dragState.id);
    if (sp) {
      sp.x = Math.round(clamped.x * 10) / 10;
      sp.y = Math.round(clamped.y * 10) / 10;
    }
  } else if (dragState.kind === 'spawn_dir') {
    const sp = store.spawns.find((s) => s.id === dragState.id);
    if (sp) sp.headingRad = Math.atan2(w.y - sp.y, w.x - sp.x);
  }

  scheduleDraw();
}

function onPointerUp(e) {
  if (dragState && dragState.kind !== 'pan' && dragState.pushedUndo) {
    store.persist();
  }
  dragState = null;
  try { canvasEl.value?.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
}

function onDoubleClick() {
  if (store.activeTool === 'place_kerb') {
    const proj = projectOntoTracks(store.tracks, cursorWorld.value.x, cursorWorld.value.y);
    if (proj && proj.dist <= 45) {
      trackSpanDraft.value = null;
      const halfSpan = Math.min(18, proj.totalLen * 0.15);
      store.addKerb({
        trackId: proj.trackId,
        startS: wrapArcS(proj.s - halfSpan, proj.totalLen, proj.arc.closed),
        endS: wrapArcS(proj.s + halfSpan, proj.totalLen, proj.arc.closed),
        side: proj.side,
        widthM: proj.track.kind === 'kart' ? 0.8 : 1.1,
      });
      scheduleDraw();
    }
    return;
  }
  if (draftPoints.value.length >= 2 && (store.activeTool === 'draw_track' || store.activeTool === 'draw_barrier')) {
    const pts = draftPoints.value;
    if (pts.length >= 3 && Math.hypot(pts[pts.length - 1].x - pts[pts.length - 2].x, pts[pts.length - 1].y - pts[pts.length - 2].y) < 3) {
      draftPoints.value = pts.slice(0, -1);
    }
    finishDraft(false);
  } else if (draftPoints.value.length >= 3 && (store.activeTool === 'draw_area' || store.activeTool === 'draw_water')) {
    finishDraft(true);
  }
}

function finishDraft(closed) {
  const pts = draftPoints.value;
  if (store.activeTool === 'draw_track' && pts.length >= 2) {
    store.addTrack(pts, { closed });
    store.activeTool = 'select';
  } else if (store.activeTool === 'draw_barrier' && pts.length >= 2) {
    store.addFreeBarrier(pts, store.newBarrierKind);
    store.activeTool = 'select';
  } else if (store.activeTool === 'draw_area' && pts.length >= 3) {
    store.addArea(pts);
    store.activeTool = 'select';
  } else if (store.activeTool === 'draw_water' && pts.length >= 3) {
    store.addWater(pts);
    store.activeTool = 'select';
  }
  draftPoints.value = [];
  scheduleDraw();
}

function cancelDraft() {
  draftPoints.value = [];
  trackSpanDraft.value = null;
  scheduleDraw();
}

function onWheel(e) {
  const { sx, sy } = getLocalPos(e);
  const before = screenToWorld(sx, sy);
  const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
  pxPerM.value = Math.max(0.08, Math.min(8, pxPerM.value * factor));
  const after = screenToWorld(sx, sy);
  camX.value += before.x - after.x;
  camY.value += before.y - after.y;
  scheduleDraw();
}

function onKeyDown(e) {
  if (e.code === 'Space') {
    spaceDown.value = true;
  } else if (e.key === 'Escape') {
    if (draftPoints.value.length || trackSpanDraft.value) cancelDraft();
    else { store.selectedItem = null; scheduleDraw(); }
  } else if (e.key === 'Enter' && draftPoints.value.length >= 2) {
    finishDraft(store.activeTool !== 'draw_track' && store.activeTool !== 'draw_barrier');
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) store.redo();
    else store.undo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    store.redo();
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && store.selectedItem) {
    const sel = store.selectedItem;
    if (sel.type === 'track' && Number.isInteger(sel.nodeIndex)) {
      const tr = store.tracks.find((t) => t.id === sel.id);
      if (tr && tr.nodes.length > 2) {
        store.pushUndo();
        tr.nodes.splice(sel.nodeIndex, 1);
        store.selectedItem = { type: 'track', id: tr.id };
        store.persist();
        scheduleDraw();
      }
    } else {
      store.removeItem(sel.type, sel.id);
      scheduleDraw();
    }
  }
}

function onKeyUp(e) {
  if (e.code === 'Space') spaceDown.value = false;
}

function scheduleDraw() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    draw();
  });
}

function drawStripedKerb(ctx, pts, styleId, widthM, isSelected) {
  if (pts.length < 2) return;
  const st = KERB_STYLES.find((k) => k.id === styleId) || KERB_STYLES[0];
  const linePx = Math.max(3, (widthM || 1.0) * pxPerM.value + 1.5);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  if (isSelected) {
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const p = worldToScreen(pt.x, pt.y);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.strokeStyle = '#FF6600';
    ctx.lineWidth = linePx + 4;
    ctx.stroke();
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = worldToScreen(pts[i].x, pts[i].y);
    const b = worldToScreen(pts[i + 1].x, pts[i + 1].y);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.strokeStyle = i % 2 === 0 ? st.colorA : st.colorB;
    ctx.lineWidth = linePx;
    ctx.stroke();
  }
}

function drawBarrierLine(ctx, pts, kind, isSelected, previewAlpha = 1) {
  if (pts.length < 2) return;
  const def = BARRIER_KINDS.find((b) => b.id === kind) || BARRIER_KINDS[0];
  ctx.save();
  ctx.globalAlpha = previewAlpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const trace = () => {
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const p = worldToScreen(pt.x, pt.y);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
  };

  if (isSelected) {
    trace();
    ctx.strokeStyle = '#FF6600';
    ctx.lineWidth = 7;
    ctx.stroke();
  }

  if (kind === 'tyre_wall') {
    trace();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(4, 1.5 * pxPerM.value);
    ctx.stroke();
    trace();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(2.5, 0.9 * pxPerM.value);
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (kind === 'catch_fence') {
    trace();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (kind === 'concrete_wall' || kind === 'jersey') {
    trace();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(4, 1.4 * pxPerM.value);
    ctx.stroke();
    trace();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = Math.max(2.2, 0.8 * pxPerM.value);
    ctx.stroke();
  } else {
    trace();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}

function drawGateObject(ctx, gt, isSelected, alpha = 1) {
  const p = worldToScreen(gt.x, gt.y);
  const wPx = Math.max(12, (gt.widthM || 12) * pxPerM.value);
  const ang = gt.angleRad || 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.sx, p.sy);
  ctx.rotate(-ang);

  if (gt.kind === 'footbridge') {
    ctx.fillStyle = isSelected ? '#FF6600' : '#0284c7';
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = isSelected ? 2.5 : 1.2;
    ctx.fillRect(-4, -wPx / 2 - 4, 8, wPx + 8);
    ctx.strokeRect(-4, -wPx / 2 - 4, 8, wPx + 8);
  } else {
    // Checkered line
    const squares = 8;
    const step = wPx / squares;
    for (let i = 0; i < squares; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#0f172a';
      ctx.fillRect(-3, -wPx / 2 + i * step, 3, step);
      ctx.fillStyle = i % 2 === 0 ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, -wPx / 2 + i * step, 3, step);
    }
    // Gantry bar
    ctx.strokeStyle = isSelected ? '#FF6600' : gt.kind === 'drag_tree' ? '#facc15' : '#f97316';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -wPx / 2 - 3);
    ctx.lineTo(0, wPx / 2 + 3);
    ctx.stroke();

    if (gt.kind === 'start_gantry' || gt.kind === 'start_lights') {
      for (let k = -2; k <= 2; k++) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, k * Math.min(5, wPx * 0.14), 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawBoxObject(ctx, bx, isSelected, alpha = 1) {
  const p = worldToScreen(bx.x, bx.y);
  const wPx = (bx.widthM || 64) * pxPerM.value;
  const dPx = (bx.depthM || 14) * pxPerM.value;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.sx, p.sy);
  ctx.rotate(-(bx.angleRad || 0));

  const fillCol = bx.kind === 'race_control'
    ? 'rgba(56, 189, 248, 0.78)'
    : bx.kind === 'paddock_tent'
      ? 'rgba(251, 146, 60, 0.78)'
      : 'rgba(241, 245, 249, 0.85)';
  ctx.fillStyle = isSelected ? 'rgba(249, 115, 22, 0.75)' : fillCol;
  ctx.strokeStyle = isSelected ? '#ffffff' : '#334155';
  ctx.lineWidth = isSelected ? 2 : 1.3;
  ctx.fillRect(-dPx / 2, -wPx / 2, dPx, wPx);
  ctx.strokeRect(-dPx / 2, -wPx / 2, dPx, wPx);

  // Garage bay lines for pit_garages
  if (bx.kind === 'pit_garages') {
    const bays = Math.max(2, Number(bx.bays) || 6);
    ctx.fillStyle = '#FF6600';
    ctx.fillRect(dPx / 2 - 3, -wPx / 2, 3, wPx);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < bays; i++) {
      const yBay = -wPx / 2 + (wPx * i) / bays;
      ctx.beginPath();
      ctx.moveTo(-dPx / 2, yBay);
      ctx.lineTo(dPx / 2, yBay);
      ctx.stroke();
    }
  }
  ctx.restore();

  if (alpha === 1) {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 10px sans-serif';
    ctx.fillText(bx.name || 'Boxes', p.sx + 8, p.sy - 6);
  }
}

function drawPropObject(ctx, pr, isSelected, alpha = 1) {
  const p = worldToScreen(pr.x, pr.y);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.sx, p.sy);
  ctx.rotate(-(pr.angleRad || 0));

  if (isSelected) {
    ctx.strokeStyle = '#FF6600';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (pr.kind === 'light_tower') {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(18, -8);
    ctx.lineTo(18, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (pr.kind === 'marshal_post') {
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.strokeRect(-4.5, -4.5, 9, 9);
  } else if (pr.kind === 'bollard_row') {
    for (let k = -2; k <= 2; k++) {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(k * 4, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // tyre_stack
    for (const [ox, oy, c] of [[-3, -2, '#ef4444'], [3, -2, '#f8fafc'], [0, 3, '#1e293b']]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(ox, oy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function draw() {
  const canvas = canvasEl.value;
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  if (!cw || !ch) return;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 0, cw, ch);

  const half = store.worldSpanM / 2;
  const tl = worldToScreen(-half, half);
  const br = worldToScreen(half, -half);
  const mapW = br.sx - tl.sx;
  const mapH = br.sy - tl.sy;

  const biomeBg = {
    temperate: '#1d3221',
    alpine: '#192b24',
    desert: '#3a2e1e',
  }[store.biomeStyle] || '#1d3221';
  ctx.fillStyle = biomeBg;
  ctx.fillRect(tl.sx, tl.sy, mapW, mapH);

  // Metric grid
  const stepM = pxPerM.value < 0.25 ? 200 : pxPerM.value < 0.6 ? 100 : 50;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = -Math.floor(half / stepM) * stepM; gx <= half; gx += stepM) {
    const p1 = worldToScreen(gx, half);
    const p2 = worldToScreen(gx, -half);
    ctx.moveTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
  }
  for (let gy = -Math.floor(half / stepM) * stepM; gy <= half; gy += stepM) {
    const p1 = worldToScreen(-half, gy);
    const p2 = worldToScreen(half, gy);
    ctx.moveTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
  }
  ctx.stroke();

  const o1 = worldToScreen(-half, 0);
  const o2 = worldToScreen(half, 0);
  const o3 = worldToScreen(0, half);
  const o4 = worldToScreen(0, -half);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(o1.sx, o1.sy);
  ctx.lineTo(o2.sx, o2.sy);
  ctx.moveTo(o3.sx, o3.sy);
  ctx.lineTo(o4.sx, o4.sy);
  ctx.stroke();

  ctx.strokeStyle = '#FF6600';
  ctx.lineWidth = 2;
  ctx.strokeRect(tl.sx, tl.sy, mapW, mapH);

  // 1. Waters
  for (const wt of store.waters) {
    if (!wt.nodes?.length) continue;
    const isSel = store.selectedItem?.type === 'water' && store.selectedItem.id === wt.id;
    ctx.beginPath();
    wt.nodes.forEach((n, idx) => {
      const p = worldToScreen(n.x, n.y);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(37, 99, 235, 0.42)';
    ctx.fill();
    ctx.strokeStyle = isSel ? '#60a5fa' : 'rgba(96, 165, 250, 0.75)';
    ctx.lineWidth = isSel ? 2.5 : 1.5;
    ctx.stroke();
    if (isSel || store.activeTool === 'select') {
      wt.nodes.forEach((n, idx) => {
        const p = worldToScreen(n.x, n.y);
        ctx.fillStyle = isSel && store.selectedItem.nodeIndex === idx ? '#ffffff' : '#60a5fa';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, isSel ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  // 2. Woods
  for (const w of store.woods) {
    const p = worldToScreen(w.x, w.y);
    const rPx = w.radiusM * pxPerM.value;
    const isSel = store.selectedItem?.type === 'wood' && store.selectedItem.id === w.id;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, rPx, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
    ctx.fill();
    ctx.strokeStyle = isSel ? '#4ade80' : 'rgba(74, 222, 128, 0.65)';
    ctx.lineWidth = isSel ? 2 : 1.2;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 4, 0, Math.PI * 2);
    ctx.fill();
    if (isSel) {
      const rp = worldToScreen(w.x + w.radiusM, w.y);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rp.sx, rp.sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 3. Paddock / Runoff Areas
  for (const ar of store.areas) {
    if (!ar.nodes?.length) continue;
    const isSel = store.selectedItem?.type === 'area' && store.selectedItem.id === ar.id;
    ctx.beginPath();
    ar.nodes.forEach((n, idx) => {
      const p = worldToScreen(n.x, n.y);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.closePath();
    ctx.fillStyle = ar.surface === 'gravel'
      ? 'rgba(180, 175, 160, 0.45)'
      : ar.surface === 'sand'
        ? 'rgba(217, 179, 108, 0.45)'
        : 'rgba(100, 116, 139, 0.55)';
    ctx.fill();
    ctx.strokeStyle = isSel ? '#f97316' : 'rgba(203, 213, 225, 0.7)';
    ctx.lineWidth = isSel ? 2.5 : 1.2;
    ctx.stroke();
    if (isSel || store.activeTool === 'select') {
      ar.nodes.forEach((n, idx) => {
        const p = worldToScreen(n.x, n.y);
        ctx.fillStyle = isSel && store.selectedItem.nodeIndex === idx ? '#FF6600' : '#cbd5e1';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, isSel ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  // 4. Tracks
  for (const tr of store.tracks) {
    const pts = sampleTrackSpline(tr.nodes, { closed: tr.closed, smooth: tr.smoothness, stepM: 5 });
    if (pts.length < 2) continue;
    const isSel = store.selectedItem?.type === 'track' && store.selectedItem.id === tr.id;
    const trackPx = Math.max(4, (Number(tr.width) || 12) * pxPerM.value);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const p = worldToScreen(pt.x, pt.y);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.strokeStyle = isSel ? '#FF6600' : '#f8fafc';
    ctx.lineWidth = trackPx + (isSel ? 4 : 2);
    ctx.stroke();

    ctx.strokeStyle = tr.kind === 'dirt' || tr.surface === 'dirt'
      ? '#7c4a2d'
      : tr.kind === 'pit'
        ? '#475569'
        : tr.kind === 'kart'
          ? '#1e293b'
          : '#334155';
    ctx.lineWidth = trackPx;
    ctx.stroke();

    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i].structure === 'bridge' || pts[i].structure === 'tunnel') {
        const a = worldToScreen(pts[i].x, pts[i].y);
        const b = worldToScreen(pts[i + 1].x, pts[i + 1].y);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.strokeStyle = pts[i].structure === 'bridge' ? '#38bdf8' : '#a855f7';
        ctx.lineWidth = Math.max(3, trackPx * 0.45);
        ctx.stroke();
      }
    }

    ctx.beginPath();
    pts.forEach((pt, i) => {
      const p = worldToScreen(pt.x, pt.y);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.strokeStyle = tr.kind === 'drag' ? 'rgba(250, 204, 21, 0.85)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (tr.oneway && pts.length >= 4) {
      const stride = Math.max(4, Math.floor(pts.length / 6));
      for (let i = 2; i < pts.length - 1; i += stride) {
        const a = pts[i];
        const b = pts[i + 1];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const p = worldToScreen(a.x, a.y);
        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.rotate(-ang);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -4);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    if (isSel && store.activeTool === 'select') {
      const count = tr.closed ? tr.nodes.length : tr.nodes.length - 1;
      for (let i = 0; i < count; i++) {
        const a = tr.nodes[i];
        const b = tr.nodes[(i + 1) % tr.nodes.length];
        const mp = worldToScreen((a.x + b.x) / 2, (a.y + b.y) / 2);
        const hovered = hoverTarget?.kind === 'track_midpoint' && hoverTarget.id === tr.id && hoverTarget.insertIndex === i + 1;
        ctx.fillStyle = hovered ? '#FF6600' : 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(mp.sx, mp.sy, hovered ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (isSel || store.activeTool === 'select') {
      tr.nodes.forEach((n, idx) => {
        const p = worldToScreen(n.x, n.y);
        const nodeSelected = isSel && store.selectedItem.nodeIndex === idx;
        ctx.fillStyle = nodeSelected ? '#FF6600' : n.structure === 'bridge' ? '#38bdf8' : n.structure === 'tunnel' ? '#a855f7' : '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, nodeSelected ? 7 : isSel ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isSel && Math.abs(n.zOffset || 0) > 0.2) {
          ctx.fillStyle = '#fde047';
          ctx.font = '10px monospace';
          ctx.fillText(`${n.zOffset > 0 ? '+' : ''}${Math.round(n.zOffset)}m`, p.sx + 8, p.sy - 6);
        }
      });
    }
  }

  // 5. Track-adapted Kerbs (Pianos)
  for (const kb of store.kerbs) {
    const pts = getKerbPolyline(kb);
    const isSel = store.selectedItem?.type === 'kerb' && store.selectedItem.id === kb.id;
    drawStripedKerb(ctx, pts, kb.style, kb.widthM, isSel);
  }

  // 6. Track-adapted & Freehand Barriers
  for (const bar of store.barriers) {
    const pts = getBarrierPolyline(bar);
    const isSel = store.selectedItem?.type === 'barrier' && store.selectedItem.id === bar.id;
    drawBarrierLine(ctx, pts, bar.kind, isSel, 1);
    if (bar.mode === 'free' && (isSel || store.activeTool === 'select')) {
      (bar.nodes || []).forEach((n, idx) => {
        const p = worldToScreen(n.x, n.y);
        ctx.fillStyle = isSel && store.selectedItem.nodeIndex === idx ? '#FF6600' : '#f8fafc';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, isSel ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  // 7. Gates (Metas, Semáforos, Pasarelas)
  for (const gt of store.gates) {
    const isSel = store.selectedItem?.type === 'gate' && store.selectedItem.id === gt.id;
    drawGateObject(ctx, gt, isSel, 1);
  }

  // 8. Boxes / Pit Garages / Race Control
  for (const bx of store.boxes) {
    const isSel = store.selectedItem?.type === 'box' && store.selectedItem.id === bx.id;
    drawBoxObject(ctx, bx, isSel, 1);
    if (isSel && !bx.snapToTrack) {
      const p = worldToScreen(bx.x, bx.y);
      const hDist = (bx.depthM || 14) / 2 + 16 / pxPerM.value;
      const hp = worldToScreen(bx.x + Math.cos(bx.angleRad || 0) * hDist, bx.y + Math.sin(bx.angleRad || 0) * hDist);
      ctx.strokeStyle = '#FF6600';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(hp.sx, hp.sy);
      ctx.stroke();
      ctx.fillStyle = '#FF6600';
      ctx.beginPath();
      ctx.arc(hp.sx, hp.sy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 9. Trackside Props
  for (const pr of store.props) {
    const isSel = store.selectedItem?.type === 'prop' && store.selectedItem.id === pr.id;
    drawPropObject(ctx, pr, isSel, 1);
  }

  // 10. Grandstands
  for (const st of store.stands) {
    const p = worldToScreen(st.x, st.y);
    const wPx = (st.widthM || 80) * pxPerM.value;
    const dPx = (st.depthM || 16) * pxPerM.value;
    const isSel = store.selectedItem?.type === 'stand' && store.selectedItem.id === st.id;

    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(-(st.angleRad || 0));
    ctx.fillStyle = isSel ? 'rgba(249, 115, 22, 0.7)' : 'rgba(226, 232, 240, 0.8)';
    ctx.strokeStyle = isSel ? '#ffffff' : '#475569';
    ctx.lineWidth = isSel ? 2 : 1.2;
    ctx.fillRect(-dPx / 2, -wPx / 2, dPx, wPx);
    ctx.strokeRect(-dPx / 2, -wPx / 2, dPx, wPx);
    ctx.fillStyle = '#FF6600';
    ctx.fillRect(dPx / 2 - 3, -wPx / 2, 3, wPx);
    ctx.restore();

    if (isSel) {
      const hDist = (st.depthM || 16) / 2 + 16 / pxPerM.value;
      const hp = worldToScreen(st.x + Math.cos(st.angleRad || 0) * hDist, st.y + Math.sin(st.angleRad || 0) * hDist);
      ctx.strokeStyle = '#FF6600';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(hp.sx, hp.sy);
      ctx.stroke();
      ctx.fillStyle = '#FF6600';
      ctx.beginPath();
      ctx.arc(hp.sx, hp.sy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 11. Spawn points
  for (const sp of store.spawns) {
    const p = worldToScreen(sp.x, sp.y);
    const isSel = store.selectedItem?.type === 'spawn' && store.selectedItem.id === sp.id;
    const ang = sp.headingRad || 0;
    const tipX = p.sx + Math.cos(ang) * 24;
    const tipY = p.sy - Math.sin(ang) * 24;

    ctx.strokeStyle = sp.kind === 'spawn' ? '#FF6600' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = sp.kind === 'spawn' ? '#FF6600' : '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = isSel ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isSel) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 11px sans-serif';
    ctx.fillText(sp.name || 'Salida', p.sx + 10, p.sy - 8);
  }

  // 12. Live Track-Adapted Hover Previews
  const cur = clampToMap(cursorWorld.value.x, cursorWorld.value.y);
  if (store.activeTool === 'place_kerb') {
    const proj = projectOntoTracks(store.tracks, cur.x, cur.y, trackSpanDraft.value?.trackId || null);
    if (proj && proj.dist <= 45) {
      const startS = trackSpanDraft.value ? trackSpanDraft.value.startS : wrapArcS(proj.s - 15, proj.totalLen, proj.arc.closed);
      const endS = trackSpanDraft.value ? proj.s : wrapArcS(proj.s + 15, proj.totalLen, proj.arc.closed);
      const side = trackSpanDraft.value ? trackSpanDraft.value.side : proj.side;
      const offsetM = side * ((Number(proj.track.width) || 12) / 2 + 0.45);
      const previewPts = extractTrackEdgePolyline(proj.track, startS, endS, offsetM, 2.5);
      ctx.save();
      ctx.globalAlpha = 0.72;
      drawStripedKerb(ctx, previewPts, store.newKerbStyle, 1.1, false);
      ctx.restore();
    }
  } else if (store.activeTool === 'draw_barrier' && store.newBarrierFollowTrack) {
    const proj = projectOntoTracks(store.tracks, cur.x, cur.y, trackSpanDraft.value?.trackId || null);
    if (proj && proj.dist <= 60 && trackSpanDraft.value) {
      const side = trackSpanDraft.value.side;
      const offsetM = side * ((Number(proj.track.width) || 12) / 2 + Math.max(0.6, Number(store.newBarrierOffsetM) || 2.2));
      const previewPts = extractTrackEdgePolyline(proj.track, trackSpanDraft.value.startS, proj.s, offsetM, 3.0);
      drawBarrierLine(ctx, previewPts, store.newBarrierKind, false, 0.75);
    } else if (proj && proj.dist <= 60) {
      const side = proj.side;
      const offsetM = side * ((Number(proj.track.width) || 12) / 2 + Math.max(0.6, Number(store.newBarrierOffsetM) || 2.2));
      const sp = worldToScreen(proj.x + proj.nx * offsetM, proj.y + proj.ny * offsetM);
      ctx.fillStyle = '#FF6600';
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (store.activeTool === 'place_gate') {
    const proj = projectOntoTracks(store.tracks, cur.x, cur.y);
    const snap = !!(proj && proj.dist < 50);
    drawGateObject(ctx, {
      kind: store.newGateKind,
      x: snap ? proj.x : cur.x,
      y: snap ? proj.y : cur.y,
      angleRad: snap ? proj.headingRad : 0,
      widthM: snap ? (Number(proj.track.width) || 12) : 14,
    }, false, 0.68);
  } else if (store.activeTool === 'place_box') {
    const def = BOX_KINDS.find((k) => k.id === store.newBoxKind) || BOX_KINDS[0];
    const proj = projectOntoTracks(store.tracks, cur.x, cur.y);
    const snap = !!(proj && proj.dist < 85);
    let bx = cur.x;
    let by = cur.y;
    let angleRad = -Math.PI / 2;
    if (snap) {
      const off = Math.max(2.0, proj.dist - (Number(proj.track.width) || 12) / 2 - def.defaultD / 2);
      const dist = (Number(proj.track.width) || 12) / 2 + off + def.defaultD / 2;
      bx = proj.x + proj.nx * proj.side * dist;
      by = proj.y + proj.ny * proj.side * dist;
      angleRad = Math.atan2(-proj.ny * proj.side, -proj.nx * proj.side);
    }
    drawBoxObject(ctx, {
      kind: def.id,
      x: bx,
      y: by,
      widthM: def.defaultW,
      depthM: def.defaultD,
      bays: def.defaultBays,
      angleRad,
    }, false, 0.65);
  } else if (store.activeTool === 'place_prop') {
    const def = PROP_KINDS.find((k) => k.id === store.newPropKind) || PROP_KINDS[0];
    const proj = store.newPropFollowTrack ? projectOntoTracks(store.tracks, cur.x, cur.y) : null;
    const snap = !!(proj && proj.dist < 60);
    let px = cur.x;
    let py = cur.y;
    let angleRad = 0;
    if (snap) {
      const edgeDist = Math.max(1.0, Math.min(25, proj.dist - (Number(proj.track.width) || 12) / 2));
      const dist = (Number(proj.track.width) || 12) / 2 + edgeDist;
      px = proj.x + proj.nx * proj.side * dist;
      py = proj.y + proj.ny * proj.side * dist;
      angleRad = def.id === 'light_tower' || def.id === 'marshal_post'
        ? Math.atan2(-proj.ny * proj.side, -proj.nx * proj.side)
        : proj.headingRad;
    }
    drawPropObject(ctx, { kind: def.id, x: px, y: py, angleRad }, false, 0.72);
  }

  // 13. Draft polyline / polygon while drawing
  if (draftPoints.value.length > 0) {
    const allPts = [...draftPoints.value, cur];
    ctx.beginPath();
    allPts.forEach((pt, idx) => {
      const p = worldToScreen(pt.x, pt.y);
      if (idx === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.strokeStyle = '#FF6600';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    draftPoints.value.forEach((pt, idx) => {
      const p = worldToScreen(pt.x, pt.y);
      ctx.fillStyle = idx === 0 ? '#22c55e' : '#ffffff';
      ctx.strokeStyle = '#FF6600';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, idx === 0 ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }
}

watch(() => store.revision, scheduleDraw);
watch(() => store.activeTool, scheduleDraw);
watch(() => store.selectedItem, scheduleDraw);
watch(() => store.worldSpanM, fitView);

let ro = null;
onMounted(() => {
  fitView();
  if (typeof ResizeObserver !== 'undefined' && containerEl.value) {
    ro = new ResizeObserver(() => scheduleDraw());
    ro.observe(containerEl.value);
  }
});

onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId);
  ro?.disconnect();
});
</script>
