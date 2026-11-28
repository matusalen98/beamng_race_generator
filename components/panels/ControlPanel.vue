<template>
  <div class="flex-1 min-h-0 flex flex-col">
    <WizardLayout v-model="step" :steps="wizardSteps">
      <template #bar>
        <div :title="t(store.advancedMode ? 'controlPanel.modeAdvancedHint' : 'controlPanel.modeBasicHint')">
          <SegmentedControl
            :model-value="store.advancedMode ? 'advanced' : 'basic'"
            @update:model-value="store.setAdvancedMode($event === 'advanced')"
            :options="[
              { value: 'basic', label: t('controlPanel.modeBasic') },
              { value: 'advanced', label: t('controlPanel.modeAdvanced') },
            ]"
          />
        </div>
      </template>

      <!-- 1. Diseñar circuito y terreno -->
      <div v-show="step === 1" class="space-y-4">
        <CircuitControls />
      </div>

      <!-- 2. Resumen y generación -->
      <div v-show="step === 2" class="space-y-4">
        <div v-if="store.advancedMode" class="space-y-1.5" data-testid="workflow-choice">
          <div class="text-micro font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">{{ t('wizard.making') }}</div>
          <div role="radiogroup" :aria-label="t('wizard.making')" class="grid grid-cols-3 gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            <button
              v-for="w in WORKFLOWS" :key="w" type="button" role="radio" :aria-checked="workflow === w" :data-testid="`workflow-${w}`"
              class="px-2 py-1 rounded text-caption transition-colors"
              :class="workflow === w ? 'bg-brand text-white shadow-sm font-medium' : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-white dark:hover:bg-gray-700'"
              @click="workflow = w"
            >{{ t(`wizard.flow_${w}`) }}</button>
          </div>
          <p class="text-caption leading-snug text-gray-500 dark:text-gray-400">{{ t(`wizard.flowHint_${workflow}`) }}</p>
        </div>

        <div class="space-y-1.5">
          <div class="text-micro font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">{{ t('wizard.review') }}</div>
          <GenerateSummary rows :items="summaryItems" @step="(n) => step = n" />
          <p class="text-caption leading-snug text-gray-500 dark:text-gray-400">
            Todo el circuito, su relieve, aceras, pianos, gradas y texturas se generan localmente sin conexión a mapas reales.
          </p>
        </div>

        <div
          v-if="terrainData && !isGenerating"
          class="rounded-lg border px-3 py-2 text-caption"
          :class="isCached ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-900/10' : 'border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-900/10'"
        >
          <div class="flex items-center gap-1.5 font-semibold" :class="isCached ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'">
            <CheckCircle2 v-if="isCached" :size="13" class="shrink-0" />
            <AlertTriangle v-else :size="13" class="shrink-0" />
            {{ isCached ? t('wizard.generated') : t('wizard.generatedStale') }}
          </div>
          <button type="button" class="mt-1 text-brand hover:underline" @click="step = 3">{{ t('wizard.toExport') }}</button>
        </div>
      </div>

      <!-- 3. Exportar a BeamNG.drive -->
      <div v-show="step === 3" class="space-y-5">
        <div v-if="exportStale" class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 px-3 py-2.5 space-y-2">
          <p class="flex items-start gap-1.5 text-caption leading-snug font-medium text-amber-800 dark:text-amber-200">
            <AlertTriangle :size="13" class="shrink-0 mt-px" />
            El diseño del circuito cambió desde la última generación. Regenera antes de exportar para incluir tus cambios.
          </p>
          <button
            type="button"
            class="px-3 py-1 rounded bg-brand hover:bg-brand-500 text-white text-caption font-semibold"
            @click="$emit('generate', false)"
          >{{ t('wizard.generateAgain') }}</button>
        </div>

        <h3 v-if="terrainData && !isGenerating" class="flex items-center gap-2 pt-4 border-t border-gray-200 dark:border-gray-600 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 :size="14" class="shrink-0" />
          {{ t('exportPanel.readyToExport') }}
          <span class="text-caption font-normal text-gray-500 dark:text-gray-400">{{ terrainData.width }}×{{ terrainData.height }}</span>
        </h3>

        <TerrainStats
          :terrain-data="terrainData"
          :meters-per-pixel="circuitStore.metersPerPixel"
          :area-display="areaDisplay"
        />

        <div v-if="terrainData && !isGenerating">
          <ExportPanel
            button-target="#mapng-wizard-export"
            :terrain-data="terrainData"
            :is-generating="isGenerating"
            :center="center"
            :zoom="zoom"
            :resolution="circuitStore.resolution"
            elevation-source="none"
            gpxz-api-key=""
            :gpxz-status="null"
            :fetch-o-s-m="true"
            :surrounding-tile-positions="[]"
            @export-success="$emit('exportSuccess', $event)"
          />
        </div>
      </div>

      <template #footer>
        <template v-if="step < 3">
          <GenerateSummary compact :items="summaryItems" @step="(n) => step = n" />
          <GenerateActions
            :is-generating="isGenerating"
            :is-cached="isCached"
            :nothing-to-generate="circuitStore.tracks.length === 0 && circuitStore.areas.length === 0"
            @generate="$emit('generate', false)"
            @ready="step = 3; if (store.viewMode === 'location' && terrainData) store.viewMode = 'preview2d'"
          />
        </template>
        <p v-if="step === 3 && exportStale" class="flex items-center gap-1.5 text-micro leading-snug text-amber-700 dark:text-amber-300">
          <AlertTriangle :size="11" class="shrink-0" />{{ t('wizard.exportStaleShort') }}
        </p>
        <div v-show="step === 3" id="mapng-wizard-export" class="space-y-2"></div>
      </template>
    </WizardLayout>

    <!-- Share / Backup circuit blueprint JSON -->
    <ShareDialog>
      <div class="space-y-3 text-xs text-gray-700 dark:text-gray-200">
        <p class="text-caption text-gray-500 dark:text-gray-400">
          Guarda, copia o importa el diseño completo de tu circuito en formato JSON local.
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="px-3 py-1.5 rounded bg-brand hover:bg-brand-500 text-white font-semibold"
            @click="copyBlueprint"
          >Copiar JSON</button>
          <button
            type="button"
            class="px-3 py-1.5 rounded border border-gray-300 dark:border-gray-600 hover:border-brand"
            @click="saveBlueprintFile"
          >Descargar .json</button>
          <label class="px-3 py-1.5 rounded border border-gray-300 dark:border-gray-600 hover:border-brand cursor-pointer">
            Cargar .json
            <input type="file" accept=".json,application/json" class="hidden" @change="loadBlueprintFile" />
          </label>
        </div>
        <p v-if="blueprintStatus" class="text-micro text-emerald-600 dark:text-emerald-400">{{ blueprintStatus }}</p>
      </div>
    </ShareDialog>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { AlertTriangle, CheckCircle2 } from 'lucide-vue-next';
import { provideSectionGroup } from '../../composables/useSectionGroup.js';
import { useWorkflow, WORKFLOWS } from '../../composables/useWorkflow.js';
import { useMainStore } from '../../stores/mainStore';
import { useCircuitStore } from '../../stores/circuitStore.js';
import { trackLengthMeters, TERRAIN_PRESETS, BIOME_STYLES } from '../../services/circuitPresets.js';
import SegmentedControl from '../base/SegmentedControl.vue';
import CircuitControls from '../controls/CircuitControls.vue';
import GenerateActions from '../controls/GenerateActions.vue';
import TerrainStats from '../controls/TerrainStats.vue';
import GenerateSummary from '../ui/GenerateSummary.vue';
import WizardLayout from '../ui/WizardLayout.vue';
import ExportPanel from './ExportPanel.vue';
import ShareDialog from '../modals/ShareDialog.vue';

provideSectionGroup();

const { t } = useI18n({ useScope: 'global' });
const store = useMainStore();
const circuitStore = useCircuitStore();
const { workflow } = useWorkflow();

const props = defineProps({
  center: { type: Object, required: true },
  zoom: { type: Number, default: 16 },
  resolution: { type: Number, default: 1024 },
  terrainData: { type: Object, default: null },
  isGenerating: { type: Boolean, default: false },
  generationCacheKey: { type: String, default: null },
  generationKeyFor: { type: Function, default: null },
});

const emit = defineEmits(['generate', 'exportSuccess', 'update:previewStale']);

const step = ref(1);
const furthestStep = ref(1);
watch(step, (n) => {
  furthestStep.value = Math.max(furthestStep.value, n);
  store.exportStepOpen = n === 3;
}, { immediate: true });

const isCached = computed(() => {
  if (!props.generationCacheKey || !props.terrainData || typeof props.generationKeyFor !== 'function') return false;
  return props.generationKeyFor() === props.generationCacheKey;
});

const exportStale = computed(() => !!props.terrainData && !props.isGenerating && !isCached.value);

watch(exportStale, (v) => emit('update:previewStale', v), { immediate: true });

watch(() => props.isGenerating, (now, before) => {
  if (before && !now && props.terrainData) step.value = 3;
});
watch(() => props.terrainData, (td) => {
  if (!td && step.value === 3) step.value = 2;
});

const wizardSteps = computed(() => [
  { key: 'design', label: 'Diseñar', done: furthestStep.value > 1 || !!props.terrainData },
  { key: 'generate', label: 'Generar', done: !!props.terrainData && isCached.value },
  { key: 'export', label: 'Exportar', locked: !props.terrainData, lockedReason: 'Genera primero la geometría 3D del circuito' },
]);

const totalTrackKm = computed(() => {
  let m = 0;
  for (const tr of circuitStore.tracks) {
    m += trackLengthMeters(tr.nodes, tr.closed, tr.smoothness !== false);
  }
  return m / 1000;
});

const areaDisplay = computed(() => {
  const sqM = circuitStore.worldSpanM * circuitStore.worldSpanM;
  return sqM >= 1_000_000
    ? `${(sqM / 1_000_000).toFixed(2)} km²`
    : `${Math.round(sqM).toLocaleString()} m²`;
});

const summaryItems = computed(() => {
  const terrainLabel = TERRAIN_PRESETS.find((p) => p.id === circuitStore.terrainPreset)?.label || circuitStore.terrainPreset;
  const biomeLabel = BIOME_STYLES.find((b) => b.id === circuitStore.biomeStyle)?.label || circuitStore.biomeStyle;
  const noTrack = circuitStore.tracks.length === 0;
  return [
    {
      key: 'tracks',
      rowLabel: 'Pistas',
      label: noTrack ? 'Sin pistas' : `${circuitStore.tracks.length} (${totalTrackKm.value.toFixed(2)} km)`,
      target: 'mapng-sec-area',
      step: 1,
      warn: noTrack,
    },
    {
      key: 'area',
      rowLabel: 'Tamaño',
      label: `${circuitStore.worldSpanM}m · ${circuitStore.resolution}px`,
      target: 'mapng-sec-area',
      step: 1,
    },
    {
      key: 'terrain',
      rowLabel: 'Terreno',
      label: `${terrainLabel} · ${biomeLabel}`,
      target: 'mapng-sec-area',
      step: 1,
    },
    {
      key: 'props',
      rowLabel: 'Entorno',
      label: `${circuitStore.stands.length} gradas · ${circuitStore.spawns.length} spawns`,
      target: 'mapng-sec-area',
      step: 1,
    },
  ];
});

const blueprintStatus = ref('');
const copyBlueprint = async () => {
  try {
    await navigator.clipboard.writeText(circuitStore.exportBlueprintJson());
    blueprintStatus.value = 'JSON del circuito copiado al portapapeles.';
  } catch {
    blueprintStatus.value = 'No se pudo copiar automáticamente; usa Descargar .json.';
  }
};
const saveBlueprintFile = () => {
  const blob = new Blob([circuitStore.exportBlueprintJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'circuito-mapng.json';
  a.click();
  URL.revokeObjectURL(url);
  blueprintStatus.value = 'Archivo JSON guardado.';
};
const loadBlueprintFile = async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    circuitStore.importBlueprintJson(await file.text());
    blueprintStatus.value = 'Circuito cargado correctamente.';
  } catch (err) {
    blueprintStatus.value = err?.message || 'Error al leer el archivo JSON.';
  }
};
</script>
