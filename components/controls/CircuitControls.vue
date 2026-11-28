<template>
  <div class="space-y-4">
    <!-- 1. Plantillas y Proyecto -->
    <SettingSection title="Plantillas y Proyecto" :icon="Sparkles" storage-key="circuit_sec_presets">
      <div class="grid grid-cols-2 gap-1.5">
        <button
          v-for="p in PRESETS"
          :key="p.id"
          type="button"
          class="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-left text-xs font-medium text-gray-800 dark:text-gray-100 hover:border-brand hover:text-brand transition-colors"
          @click="store.applyPreset(p.id)"
        >
          {{ p.label }}
        </button>
      </div>
      <div class="flex gap-2 pt-1">
        <button
          type="button"
          class="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-2.5 py-1.5 text-xs text-gray-700 dark:text-gray-200 hover:border-brand"
          @click="downloadBlueprint"
        >
          <Save :size="13" /> Guardar .json
        </button>
        <label class="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-2.5 py-1.5 text-xs text-gray-700 dark:text-gray-200 hover:border-brand cursor-pointer">
          <FolderOpen :size="13" /> Cargar .json
          <input type="file" accept=".json,application/json" class="hidden" @change="uploadBlueprint" />
        </label>
      </div>
      <p v-if="importError" class="text-xs text-red-500">{{ importError }}</p>
    </SettingSection>

    <!-- 2. Tamaño y Terreno -->
    <SettingSection id="mapng-sec-area" title="Terreno y Escala" :icon="Mountain" storage-key="circuit_sec_terrain">
      <SettingCard>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-caption text-gray-500 dark:text-gray-400">Resolución (px)</span>
            <select
              :value="store.resolution"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1.5 text-xs text-gray-900 dark:text-gray-100"
              @change="onResolutionChange(Number($event.target.value))"
            >
              <option :value="512">512 × 512</option>
              <option :value="1024">1024 × 1024</option>
              <option :value="2048">2048 × 2048</option>
              <option :value="4096">4096 × 4096</option>
            </select>
          </label>
          <label class="block space-y-1">
            <span class="text-caption text-gray-500 dark:text-gray-400">Escala (m/px)</span>
            <select
              :value="store.metersPerPixel"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1.5 text-xs text-gray-900 dark:text-gray-100"
              @change="onMppChange(Number($event.target.value))"
            >
              <option :value="0.5">0.5 m/px (Alta def.)</option>
              <option :value="1">1 m/px (Estándar)</option>
              <option :value="2">2 m/px (Grande)</option>
            </select>
          </label>
        </div>
        <p class="text-micro text-gray-500 dark:text-gray-400">
          Área total jugable: <strong>{{ store.worldSpanM }} × {{ store.worldSpanM }} m</strong>
          ({{ ((store.worldSpanM * store.worldSpanM) / 1e6).toFixed(2) }} km²).
        </p>

        <div class="grid grid-cols-2 gap-2 pt-1">
          <label class="block space-y-1">
            <span class="text-caption text-gray-500 dark:text-gray-400">Relieve</span>
            <select
              v-model="store.terrainPreset"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1.5 text-xs text-gray-900 dark:text-gray-100"
              @change="store.persist()"
            >
              <option v-for="tp in TERRAIN_PRESETS" :key="tp.id" :value="tp.id">{{ tp.label }}</option>
            </select>
          </label>
          <label class="block space-y-1">
            <span class="text-caption text-gray-500 dark:text-gray-400">Bioma</span>
            <select
              v-model="store.biomeStyle"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1.5 text-xs text-gray-900 dark:text-gray-100"
              @change="store.persist()"
            >
              <option v-for="b in BIOME_STYLES" :key="b.id" :value="b.id">{{ b.label }}</option>
            </select>
          </label>
        </div>

        <div v-if="store.terrainPreset !== 'flat'" class="space-y-1 pt-1">
          <div class="flex justify-between text-caption text-gray-600 dark:text-gray-300">
            <span>Altura del relieve</span>
            <span class="font-mono">{{ store.terrainReliefM }} m</span>
          </div>
          <input
            type="range"
            min="0"
            max="120"
            step="2"
            v-model.number="store.terrainReliefM"
            class="w-full accent-brand"
            @change="store.persist()"
          />
          <div class="flex items-center justify-between text-caption text-gray-500 dark:text-gray-400">
            <span>Semilla: {{ store.terrainSeed }}</span>
            <button
              type="button"
              class="text-brand hover:underline"
              @click="store.terrainSeed = Math.floor(Math.random() * 9999); store.persist()"
            >
              Variar relieve
            </button>
          </div>
        </div>

        <label class="flex items-center justify-between pt-1 cursor-pointer">
          <span class="text-xs text-gray-700 dark:text-gray-200">Suavizar rasante y taludes de pista</span>
          <input
            type="checkbox"
            v-model="store.smoothTrackGrade"
            class="accent-brand"
            @change="store.persist()"
          />
        </label>
      </SettingCard>
    </SettingSection>

    <!-- 3. Pistas del Circuito -->
    <SettingSection title="Pistas y Trazados" :icon="Route" storage-key="circuit_sec_tracks">
      <div class="flex items-center justify-between gap-2">
        <span class="text-caption text-gray-500 dark:text-gray-400">{{ store.tracks.length }} trazado(s)</span>
        <button
          type="button"
          class="flex items-center gap-1 rounded-lg bg-brand px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-500"
          @click="store.activeTool = 'draw_track'"
        >
          <Plus :size="13" /> Dibujar pista
        </button>
      </div>

      <div v-if="store.tracks.length === 0" class="rounded-lg border border-dashed border-gray-300 dark:border-gray-600 p-3 text-center text-xs text-gray-500">
        No hay pistas aún. Haz clic en <strong>Dibujar pista</strong> y traza puntos en el lienzo derecho.
      </div>

      <div v-else class="space-y-1.5">
        <div
          v-for="tr in store.tracks"
          :key="tr.id"
          class="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition-colors"
          :class="selectedTrack?.id === tr.id
            ? 'border-brand bg-brand-50/60 dark:bg-brand/15 text-gray-900 dark:text-white'
            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-gray-400'"
          @click="store.selectedItem = { type: 'track', id: tr.id }"
        >
          <div class="min-w-0">
            <div class="font-semibold truncate">{{ tr.name }}</div>
            <div class="text-micro text-gray-500 dark:text-gray-400">
              {{ kindLabel(tr.kind) }} · {{ tr.width }} m · {{ Math.round(trackLen(tr)) }} m
            </div>
          </div>
          <button
            type="button"
            title="Eliminar pista"
            class="p-1 text-gray-400 hover:text-red-500"
            @click.stop="store.removeItem('track', tr.id)"
          >
            <Trash2 :size="13" />
          </button>
        </div>
      </div>

      <!-- Selected Track Inspector -->
      <SettingCard v-if="selectedTrack" class="mt-2">
        <div class="text-caption font-semibold text-gray-700 dark:text-gray-200">Editar pista seleccionada</div>
        <label class="block space-y-1">
          <span class="text-micro text-gray-500">Nombre</span>
          <input
            v-model="selectedTrack.name"
            type="text"
            class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
            @change="store.persist()"
          />
        </label>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Tipo</span>
            <select
              v-model="selectedTrack.kind"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
              @change="onTrackKindChange(selectedTrack)"
            >
              <option v-for="k in TRACK_KINDS" :key="k.id" :value="k.id">{{ k.label }}</option>
            </select>
          </label>
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Superficie</span>
            <select
              v-model="selectedTrack.surface"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
              @change="store.persist()"
            >
              <option value="asphalt">Asfalto</option>
              <option value="concrete">Hormigón</option>
              <option value="dirt">Tierra</option>
              <option value="gravel">Grava</option>
              <option value="cobblestone">Adoquín</option>
            </select>
          </label>
        </div>

        <div class="space-y-1">
          <div class="flex justify-between text-micro text-gray-500">
            <span>Ancho de calzada</span>
            <span class="font-mono">{{ selectedTrack.width }} m</span>
          </div>
          <input
            v-model.number="selectedTrack.width"
            type="range"
            min="4"
            max="24"
            step="0.5"
            class="w-full accent-brand"
            @change="store.persist()"
          />
        </div>

        <div class="grid grid-cols-2 gap-2 text-xs pt-1">
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" v-model="selectedTrack.closed" class="accent-brand" @change="store.persist()" />
            <span>Circuito cerrado</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" v-model="selectedTrack.smoothness" class="accent-brand" @change="store.persist()" />
            <span>Curvas suaves</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" v-model="selectedTrack.oneway" class="accent-brand" @change="store.persist()" />
            <span>Sentido único</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" v-model="selectedTrack.lit" class="accent-brand" @change="store.persist()" />
            <span>Iluminación</span>
          </label>
        </div>

        <button
          type="button"
          class="w-full rounded border border-gray-300 dark:border-gray-600 px-2 py-1 text-xs text-gray-700 dark:text-gray-200 hover:border-brand"
          @click="reverseTrack(selectedTrack)"
        >
          Invertir dirección del trazado
        </button>
      </SettingCard>

      <!-- Selected Node Elevation & Bridge/Tunnel -->
      <SettingCard v-if="selectedNode && selectedTrack" class="mt-2 border-brand/50">
        <div class="flex items-center justify-between">
          <span class="text-caption font-semibold text-brand">Nodo #{{ store.selectedItem.nodeIndex + 1 }}</span>
          <button
            v-if="selectedTrack.nodes.length > 2"
            type="button"
            class="text-micro text-red-500 hover:underline"
            @click="deleteSelectedNode"
          >
            Borrar nodo
          </button>
        </div>
        <div class="space-y-1">
          <div class="flex justify-between text-micro text-gray-500">
            <span>Elevación relativa (Z)</span>
            <span class="font-mono">{{ selectedNode.zOffset > 0 ? '+' : '' }}{{ selectedNode.zOffset || 0 }} m</span>
          </div>
          <input
            v-model.number="selectedNode.zOffset"
            type="range"
            min="-20"
            max="60"
            step="1"
            class="w-full accent-brand"
            @change="store.persist()"
          />
        </div>
        <label class="block space-y-1">
          <span class="text-micro text-gray-500">Estructura del tramo</span>
          <select
            v-model="selectedNode.structure"
            class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
            @change="store.persist()"
          >
            <option value="none">Normal sobre terreno</option>
            <option value="bridge">Puente / Viaducto</option>
            <option value="tunnel">Túnel</option>
          </select>
        </label>
      </SettingCard>
    </SettingSection>

    <!-- 4. Objetos y Mobiliario de Circuito -->
    <SettingSection title="Pianos, Vallas, Boxes y Objetos" :icon="Shield" storage-key="circuit_sec_racing_objects">
      <div class="grid grid-cols-5 gap-1 text-center text-micro">
        <button
          type="button"
          class="rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-1.5 hover:border-brand transition-colors"
          :class="{ 'border-brand ring-1 ring-brand/40': store.activeTool === 'place_kerb' }"
          title="Añadir piano adaptado a curva"
          @click="store.activeTool = 'place_kerb'"
        >
          <div class="font-bold text-sm text-gray-800 dark:text-gray-100">{{ store.kerbs.length }}</div>
          <div class="text-gray-500">Pianos</div>
        </button>
        <button
          type="button"
          class="rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-1.5 hover:border-brand transition-colors"
          :class="{ 'border-brand ring-1 ring-brand/40': store.activeTool === 'draw_barrier' }"
          title="Añadir valla o muro de protección"
          @click="store.activeTool = 'draw_barrier'"
        >
          <div class="font-bold text-sm text-gray-800 dark:text-gray-100">{{ store.barriers.length }}</div>
          <div class="text-gray-500">Vallas</div>
        </button>
        <button
          type="button"
          class="rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-1.5 hover:border-brand transition-colors"
          :class="{ 'border-brand ring-1 ring-brand/40': store.activeTool === 'place_gate' }"
          title="Añadir meta, semáforo o pasarela"
          @click="store.activeTool = 'place_gate'"
        >
          <div class="font-bold text-sm text-gray-800 dark:text-gray-100">{{ store.gates.length }}</div>
          <div class="text-gray-500">Metas</div>
        </button>
        <button
          type="button"
          class="rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-1.5 hover:border-brand transition-colors"
          :class="{ 'border-brand ring-1 ring-brand/40': store.activeTool === 'place_box' }"
          title="Añadir boxes o torre de control"
          @click="store.activeTool = 'place_box'"
        >
          <div class="font-bold text-sm text-gray-800 dark:text-gray-100">{{ store.boxes.length }}</div>
          <div class="text-gray-500">Boxes</div>
        </button>
        <button
          type="button"
          class="rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-1.5 hover:border-brand transition-colors"
          :class="{ 'border-brand ring-1 ring-brand/40': store.activeTool === 'place_prop' }"
          title="Añadir focos, neumáticos, comisarios o bolardos"
          @click="store.activeTool = 'place_prop'"
        >
          <div class="font-bold text-sm text-gray-800 dark:text-gray-100">{{ store.props.length }}</div>
          <div class="text-gray-500">Objetos</div>
        </button>
      </div>

      <!-- Inspector de Piano (Kerb) -->
      <SettingCard v-if="selectedKerb" class="border-brand/50">
        <div class="flex justify-between items-center">
          <span class="text-caption font-semibold text-brand">Piano seleccionado</span>
          <button type="button" class="text-micro text-red-500 hover:underline" @click="store.removeItem('kerb', selectedKerb.id)">Eliminar</button>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Color / Estilo</span>
            <select
              v-model="selectedKerb.style"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
              @change="store.persist()"
            >
              <option v-for="ks in KERB_STYLES" :key="ks.id" :value="ks.id">{{ ks.label }}</option>
            </select>
          </label>
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Borde de pista</span>
            <select
              :value="selectedKerb.side"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
              @change="onKerbSideChange(selectedKerb, Number($event.target.value))"
            >
              <option :value="-1">Izquierdo / Interior</option>
              <option :value="1">Derecho / Exterior</option>
            </select>
          </label>
        </div>
        <div class="space-y-1">
          <div class="flex justify-between text-micro text-gray-500">
            <span>Ancho del piano</span>
            <span class="font-mono">{{ selectedKerb.widthM }} m</span>
          </div>
          <input
            v-model.number="selectedKerb.widthM"
            type="range"
            min="0.6"
            max="2.5"
            step="0.1"
            class="w-full accent-brand"
            @change="store.persist()"
          />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Inicio tramo (m)</span>
            <input v-model.number="selectedKerb.startS" type="number" step="2" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
          </label>
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Fin tramo (m)</span>
            <input v-model.number="selectedKerb.endS" type="number" step="2" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
          </label>
        </div>
      </SettingCard>

      <!-- Inspector de Valla / Barrera -->
      <SettingCard v-if="selectedBarrier" class="border-brand/50">
        <div class="flex justify-between items-center">
          <span class="text-caption font-semibold text-brand">
            {{ selectedBarrier.mode === 'track' ? 'Valla adaptada a pista' : 'Valla libre' }}
          </span>
          <button type="button" class="text-micro text-red-500 hover:underline" @click="store.removeItem('barrier', selectedBarrier.id)">Eliminar</button>
        </div>
        <label class="block space-y-1">
          <span class="text-micro text-gray-500">Tipo de barrera</span>
          <select
            v-model="selectedBarrier.kind"
            class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
            @change="store.persist()"
          >
            <option v-for="bk in BARRIER_KINDS" :key="bk.id" :value="bk.id">{{ bk.label }}</option>
          </select>
        </label>
        <template v-if="selectedBarrier.mode === 'track'">
          <div class="grid grid-cols-2 gap-2">
            <label class="block space-y-1">
              <span class="text-micro text-gray-500">Lado</span>
              <select
                :value="selectedBarrier.side"
                class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
                @change="selectedBarrier.side = Number($event.target.value); store.persist()"
              >
                <option :value="-1">Izquierdo / Interior</option>
                <option :value="1">Derecho / Exterior</option>
              </select>
            </label>
            <label class="block space-y-1">
              <span class="text-micro text-gray-500">Separación (m)</span>
              <input
                v-model.number="selectedBarrier.offsetFromEdgeM"
                type="number"
                min="0.6"
                max="30"
                step="0.5"
                class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
                @change="store.persist()"
              />
            </label>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <label class="block space-y-1">
              <span class="text-micro text-gray-500">Inicio tramo (m)</span>
              <input v-model.number="selectedBarrier.startS" type="number" step="5" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
            </label>
            <label class="block space-y-1">
              <span class="text-micro text-gray-500">Fin tramo (m)</span>
              <input v-model.number="selectedBarrier.endS" type="number" step="5" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
            </label>
          </div>
        </template>
      </SettingCard>

      <!-- Inspector de Meta / Arco / Pasarela -->
      <SettingCard v-if="selectedGate" class="border-brand/50">
        <div class="flex justify-between items-center">
          <span class="text-caption font-semibold text-brand">Meta / Estructura</span>
          <button type="button" class="text-micro text-red-500 hover:underline" @click="store.removeItem('gate', selectedGate.id)">Eliminar</button>
        </div>
        <label class="block space-y-1">
          <span class="text-micro text-gray-500">Nombre</span>
          <input v-model="selectedGate.name" type="text" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
        </label>
        <label class="block space-y-1">
          <span class="text-micro text-gray-500">Tipo</span>
          <select v-model="selectedGate.kind" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()">
            <option v-for="gk in GATE_KINDS" :key="gk.id" :value="gk.id">{{ gk.label }}</option>
          </select>
        </label>
        <label class="flex items-center justify-between cursor-pointer text-xs">
          <span>Adaptar a línea de pista</span>
          <input type="checkbox" :checked="selectedGate.snapToTrack" class="accent-brand" @change="toggleSnapGate(selectedGate, $event.target.checked)" />
        </label>
        <label v-if="!selectedGate.snapToTrack" class="block space-y-1">
          <span class="text-micro text-gray-500">Ancho (m)</span>
          <input v-model.number="selectedGate.widthM" type="number" min="6" max="30" step="0.5" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
        </label>
      </SettingCard>

      <!-- Inspector de Boxes / Edificios -->
      <SettingCard v-if="selectedBox" class="border-brand/50">
        <div class="flex justify-between items-center">
          <span class="text-caption font-semibold text-brand">Boxes / Paddock</span>
          <button type="button" class="text-micro text-red-500 hover:underline" @click="store.removeItem('box', selectedBox.id)">Eliminar</button>
        </div>
        <label class="block space-y-1">
          <span class="text-micro text-gray-500">Nombre</span>
          <input v-model="selectedBox.name" type="text" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
        </label>
        <label class="block space-y-1">
          <span class="text-micro text-gray-500">Tipo de edificio</span>
          <select v-model="selectedBox.kind" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()">
            <option v-for="bx in BOX_KINDS" :key="bx.id" :value="bx.id">{{ bx.label }}</option>
          </select>
        </label>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Largo (m)</span>
            <input v-model.number="selectedBox.widthM" type="number" min="10" max="220" step="2" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
          </label>
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Fondo (m)</span>
            <input v-model.number="selectedBox.depthM" type="number" min="6" max="40" step="1" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
          </label>
        </div>
        <label class="flex items-center justify-between cursor-pointer text-xs">
          <span>Alinear con pista</span>
          <input type="checkbox" :checked="selectedBox.snapToTrack" class="accent-brand" @change="toggleSnapBoxOrProp(selectedBox, $event.target.checked)" />
        </label>
        <div v-if="selectedBox.snapToTrack" class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Lado</span>
            <select
              :value="selectedBox.side"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
              @change="selectedBox.side = Number($event.target.value); store.persist()"
            >
              <option :value="-1">Izquierdo</option>
              <option :value="1">Derecho</option>
            </select>
          </label>
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Separación (m)</span>
            <input v-model.number="selectedBox.offsetFromEdgeM" type="number" min="1" max="50" step="0.5" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
          </label>
        </div>
      </SettingCard>

      <!-- Inspector de Objeto de Circuito (Prop) -->
      <SettingCard v-if="selectedProp" class="border-brand/50">
        <div class="flex justify-between items-center">
          <span class="text-caption font-semibold text-brand">Objeto de circuito</span>
          <button type="button" class="text-micro text-red-500 hover:underline" @click="store.removeItem('prop', selectedProp.id)">Eliminar</button>
        </div>
        <label class="block space-y-1">
          <span class="text-micro text-gray-500">Tipo</span>
          <select v-model="selectedProp.kind" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()">
            <option v-for="pk in PROP_KINDS" :key="pk.id" :value="pk.id">{{ pk.label }}</option>
          </select>
        </label>
        <label v-if="selectedProp.kind === 'bollard_row'" class="block space-y-1">
          <span class="text-micro text-gray-500">Cantidad de bolardos</span>
          <input v-model.number="selectedProp.count" type="number" min="2" max="20" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
        </label>
        <label class="flex items-center justify-between cursor-pointer text-xs">
          <span>Adaptar al borde de pista</span>
          <input type="checkbox" :checked="selectedProp.snapToTrack" class="accent-brand" @change="toggleSnapBoxOrProp(selectedProp, $event.target.checked)" />
        </label>
        <div v-if="selectedProp.snapToTrack" class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Lado</span>
            <select
              :value="selectedProp.side"
              class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs"
              @change="selectedProp.side = Number($event.target.value); store.persist()"
            >
              <option :value="-1">Izquierdo</option>
              <option :value="1">Derecho</option>
            </select>
          </label>
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Separación (m)</span>
            <input v-model.number="selectedProp.offsetFromEdgeM" type="number" min="0.5" max="40" step="0.5" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
          </label>
        </div>
      </SettingCard>

      <!-- Lista compacta de elementos colocados -->
      <div v-if="racingObjectList.length" class="max-h-40 overflow-y-auto space-y-1 pr-0.5">
        <div
          v-for="item in racingObjectList"
          :key="item.uid"
          class="flex items-center justify-between gap-2 rounded border px-2 py-1 text-xs cursor-pointer transition-colors"
          :class="store.selectedItem?.type === item.type && store.selectedItem?.id === item.id
            ? 'border-brand bg-brand-50/50 dark:bg-brand/15 text-gray-900 dark:text-white'
            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:border-gray-400'"
          @click="store.selectedItem = { type: item.type, id: item.id }"
        >
          <span class="truncate">{{ item.label }}</span>
          <button
            type="button"
            class="text-gray-400 hover:text-red-500"
            title="Eliminar"
            @click.stop="store.removeItem(item.type, item.id)"
          >
            <Trash2 :size="12" />
          </button>
        </div>
      </div>
    </SettingSection>

    <!-- 5. Entorno y Puntos de Salida -->
    <SettingSection title="Entorno y Puntos de Salida" :icon="Flag" storage-key="circuit_sec_env">
      <div class="grid grid-cols-3 gap-1.5 text-center text-micro">
        <div class="rounded bg-gray-100 dark:bg-gray-800 p-1.5">
          <div class="font-bold text-sm text-gray-800 dark:text-gray-100">{{ store.areas.length }}</div>
          <div class="text-gray-500">Zonas</div>
        </div>
        <div class="rounded bg-gray-100 dark:bg-gray-800 p-1.5">
          <div class="font-bold text-sm text-gray-800 dark:text-gray-100">{{ store.stands.length }}</div>
          <div class="text-gray-500">Gradas</div>
        </div>
        <div class="rounded bg-gray-100 dark:bg-gray-800 p-1.5">
          <div class="font-bold text-sm text-gray-800 dark:text-gray-100">{{ store.woods.length }}</div>
          <div class="text-gray-500">Bosques</div>
        </div>
      </div>

      <!-- Stand inspector -->
      <SettingCard v-if="selectedStand">
        <div class="flex justify-between items-center">
          <span class="text-caption font-semibold text-brand">Grada seleccionada</span>
          <button type="button" class="text-micro text-red-500 hover:underline" @click="store.removeItem('stand', selectedStand.id)">Eliminar</button>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Largo (m)</span>
            <input v-model.number="selectedStand.widthM" type="number" min="20" max="300" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
          </label>
          <label class="block space-y-1">
            <span class="text-micro text-gray-500">Fondo (m)</span>
            <input v-model.number="selectedStand.depthM" type="number" min="8" max="40" class="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-xs" @change="store.persist()" />
          </label>
        </div>
      </SettingCard>

      <!-- Spawns list -->
      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-caption font-medium text-gray-600 dark:text-gray-300">Puntos de salida ({{ store.spawns.length }})</span>
          <button type="button" class="text-xs text-brand hover:underline" @click="store.activeTool = 'place_spawn'">+ Añadir</button>
        </div>
        <div
          v-for="sp in store.spawns"
          :key="sp.id"
          class="flex items-center gap-2 rounded-lg border px-2 py-1 text-xs"
          :class="store.selectedItem?.type === 'spawn' && store.selectedItem.id === sp.id
            ? 'border-brand bg-brand-50/40 dark:bg-brand/10'
            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'"
          @click="store.selectedItem = { type: 'spawn', id: sp.id }"
        >
          <input
            v-model="sp.name"
            type="text"
            class="min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
            @change="store.persist()"
          />
          <button
            type="button"
            class="rounded px-1.5 py-0.5 text-micro"
            :class="sp.kind === 'spawn' ? 'bg-brand text-white font-semibold' : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'"
            title="Usar como salida principal al iniciar el mapa"
            @click.stop="setDefaultSpawn(sp.id)"
          >
            {{ sp.kind === 'spawn' ? 'Principal' : 'Rápido' }}
          </button>
          <button
            v-if="store.spawns.length > 1"
            type="button"
            class="text-gray-400 hover:text-red-500"
            @click.stop="store.removeItem('spawn', sp.id)"
          >
            <Trash2 :size="12" />
          </button>
        </div>
      </div>
    </SettingSection>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { Sparkles, Mountain, Route, Shield, Flag, Plus, Trash2, Save, FolderOpen } from 'lucide-vue-next';
import SettingSection from '../base/SettingSection.vue';
import SettingCard from '../base/SettingCard.vue';
import { useCircuitStore } from '../../stores/circuitStore.js';
import {
  TRACK_KINDS,
  KERB_STYLES,
  BARRIER_KINDS,
  GATE_KINDS,
  BOX_KINDS,
  PROP_KINDS,
  TERRAIN_PRESETS,
  BIOME_STYLES,
  trackLengthMeters,
  projectOntoTracks,
} from '../../services/circuitPresets.js';

const PRESETS = [
  { id: 'gp_classic', label: 'Circuito GP Clásico' },
  { id: 'karting_technical', label: 'Kartódromo Técnico' },
  { id: 'dirt_rallycross', label: 'Óvalo / Rally Tierra' },
  { id: 'drag_and_club', label: 'Drag 1/4 + Club' },
  { id: 'empty', label: 'Lienzo en blanco' },
];

const store = useCircuitStore();
const importError = ref('');

const selectedTrack = computed(() => {
  if (store.selectedItem?.type !== 'track') return null;
  return store.tracks.find((t) => t.id === store.selectedItem.id) || null;
});

const selectedNode = computed(() => {
  if (!selectedTrack.value || !Number.isInteger(store.selectedItem?.nodeIndex)) return null;
  return selectedTrack.value.nodes[store.selectedItem.nodeIndex] || null;
});

const selectedStand = computed(() => {
  if (store.selectedItem?.type !== 'stand') return null;
  return store.stands.find((s) => s.id === store.selectedItem.id) || null;
});

const selectedKerb = computed(() => {
  if (store.selectedItem?.type !== 'kerb') return null;
  return store.kerbs.find((k) => k.id === store.selectedItem.id) || null;
});

const selectedBarrier = computed(() => {
  if (store.selectedItem?.type !== 'barrier') return null;
  return store.barriers.find((b) => b.id === store.selectedItem.id) || null;
});

const selectedGate = computed(() => {
  if (store.selectedItem?.type !== 'gate') return null;
  return store.gates.find((g) => g.id === store.selectedItem.id) || null;
});

const selectedBox = computed(() => {
  if (store.selectedItem?.type !== 'box') return null;
  return store.boxes.find((b) => b.id === store.selectedItem.id) || null;
});

const selectedProp = computed(() => {
  if (store.selectedItem?.type !== 'prop') return null;
  return store.props.find((p) => p.id === store.selectedItem.id) || null;
});

const racingObjectList = computed(() => {
  const list = [];
  for (const k of store.kerbs) {
    const st = KERB_STYLES.find((s) => s.id === k.style)?.label || 'Piano';
    list.push({ uid: `kerb-${k.id}`, type: 'kerb', id: k.id, label: `Piano (${st})` });
  }
  for (const b of store.barriers) {
    const bk = BARRIER_KINDS.find((x) => x.id === b.kind)?.label || 'Valla';
    list.push({ uid: `bar-${b.id}`, type: 'barrier', id: b.id, label: `${bk}${b.mode === 'track' ? ' (Pista)' : ''}` });
  }
  for (const g of store.gates) {
    list.push({ uid: `gate-${g.id}`, type: 'gate', id: g.id, label: g.name || 'Meta' });
  }
  for (const bx of store.boxes) {
    list.push({ uid: `box-${bx.id}`, type: 'box', id: bx.id, label: bx.name || 'Boxes' });
  }
  for (const pr of store.props) {
    const pk = PROP_KINDS.find((x) => x.id === pr.kind)?.label || 'Objeto';
    list.push({ uid: `prop-${pr.id}`, type: 'prop', id: pr.id, label: pk });
  }
  return list;
});

function onKerbSideChange(kerb, side) {
  store.pushUndo();
  kerb.side = side >= 0 ? 1 : -1;
  store.persist();
}

function toggleSnapGate(gate, snap) {
  store.pushUndo();
  if (snap) {
    const proj = projectOntoTracks(store.tracks, gate.x, gate.y);
    if (proj) {
      gate.snapToTrack = true;
      gate.trackId = proj.trackId;
      gate.s = Math.round(proj.s * 10) / 10;
    } else {
      gate.snapToTrack = false;
    }
  } else {
    gate.snapToTrack = false;
  }
  store.persist();
}

function toggleSnapBoxOrProp(item, snap) {
  store.pushUndo();
  if (snap) {
    const proj = projectOntoTracks(store.tracks, item.x, item.y);
    if (proj) {
      item.snapToTrack = true;
      item.trackId = proj.trackId;
      item.s = Math.round(proj.s * 10) / 10;
      item.side = proj.side;
      const half = (Number(proj.track.width) || 12) / 2;
      const halfDepth = item.depthM ? Number(item.depthM) / 2 : 0;
      item.offsetFromEdgeM = Math.max(1.5, Math.round((proj.dist - half - halfDepth) * 10) / 10);
    } else {
      item.snapToTrack = false;
    }
  } else {
    item.snapToTrack = false;
  }
  store.persist();
}

const kindLabel = (id) => TRACK_KINDS.find((k) => k.id === id)?.label?.split(' ')[0] || id;
const trackLen = (tr) => trackLengthMeters(tr.nodes, { closed: tr.closed, smooth: tr.smoothness });

function onResolutionChange(val) {
  store.pushUndo();
  store.resolution = val;
  store.persist();
}

function onMppChange(val) {
  store.pushUndo();
  store.metersPerPixel = val;
  store.persist();
}

function onTrackKindChange(tr) {
  const def = TRACK_KINDS.find((k) => k.id === tr.kind);
  if (def) {
    tr.width = def.defaultWidth;
    tr.surface = def.defaultSurface;
    if (tr.kind === 'drag') tr.smoothness = false;
  }
  store.persist();
}

function reverseTrack(tr) {
  store.pushUndo();
  tr.nodes = [...tr.nodes].reverse();
  store.persist();
}

function deleteSelectedNode() {
  if (!selectedTrack.value || selectedTrack.value.nodes.length <= 2) return;
  store.pushUndo();
  selectedTrack.value.nodes.splice(store.selectedItem.nodeIndex, 1);
  store.selectedItem = { type: 'track', id: selectedTrack.value.id };
  store.persist();
}

function setDefaultSpawn(id) {
  store.pushUndo();
  for (const sp of store.spawns) {
    sp.kind = sp.id === id ? 'spawn' : 'quicktravel';
  }
  store.persist();
}

function downloadBlueprint() {
  const blob = new Blob([store.exportBlueprintJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'circuito-mapng.json';
  a.click();
  URL.revokeObjectURL(url);
}

async function uploadBlueprint(e) {
  importError.value = '';
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    store.importBlueprintJson(text);
  } catch (err) {
    importError.value = err?.message || 'No se pudo leer el archivo.';
  }
}
</script>
