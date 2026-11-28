<template>
  <!-- Mobile Restriction Overlay -->
  <MobileRestrictionOverlay />

  <!-- Main Application - Hidden on Mobile -->
  <div class="hidden md:flex h-screen w-full flex-col overflow-hidden bg-white dark:bg-gray-900 text-gray-900 dark:text-white">
    <div class="flex flex-1 min-h-0 w-full flex-row overflow-hidden">
      <AppSidebar
        :is-dark-mode="isDarkMode"
        :build-main-hash="buildMainHash"
        :build-main-time="buildMainTime"
        :build-dev-hash="buildDevHash"
        :build-dev-time="buildDevTime"
        @show-about="showAbout = true"
        @show-support="openSupportTip('manual')"
        @show-disclaimer="showDisclaimer = true"
        @show-stack="showStackInfo = true"
        @toggle-dark="store.toggleDarkMode"
      >
        <ControlPanel
          :center="center"
          :zoom="zoom"
          :resolution="resolution"
          :terrain-data="terrainData"
          :is-generating="isLoading"
          :generation-cache-key="lastGenerationKey"
          :generation-key-for="generationKeyFor"
          @update:preview-stale="(v) => previewStale = v"
          @generate="handleGenerate"
          @export-success="handleSingleExportSuccess"
        />
      </AppSidebar>

      <!-- Main Content Area -->
      <main class="flex-1 relative isolate flex flex-col h-full bg-gray-100 dark:bg-gray-950">
        <div class="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <MemoryWidget />
        </div>

        <ViewTabs
          :view-mode="viewMode"
          :can-preview="!!terrainData"
          @switch="(mode) => { viewMode = mode; }"
        />

        <!-- Views -->
        <div class="flex-1 relative w-full h-full">
          <!-- 2D Circuit CAD Editor View -->
          <div :class="['absolute inset-0 transition-all duration-300', viewMode !== 'location' ? 'opacity-0 invisible pointer-events-none' : 'opacity-100 visible']">
            <CircuitEditor />
          </div>

          <!-- Stale preview banner -->
          <div
            v-if="previewStale && viewMode !== 'location' && terrainData"
            class="absolute top-4 left-1/2 -translate-x-1/2 z-[700] flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500/95 text-white text-sm font-medium shadow-lg pointer-events-none"
          >
            <AlertTriangle :size="15" class="shrink-0" />
            El diseño cambió desde la última generación; vuelve a generar para actualizar la vista.
          </div>

          <!-- 2D Preview -->
          <div :class="['absolute inset-0 transition-all duration-300', viewMode === 'preview2d' ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none']">
            <Preview2D v-if="terrainData && viewMode === 'preview2d'" :terrain-data="terrainData" />
          </div>

          <!-- 3D Preview -->
          <div :class="['absolute inset-0 transition-all duration-300 bg-black', previewMode ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none']">
            <Suspense>
              <template #default>
                <Preview3D
                  v-if="terrainData && previewMode"
                  :terrain-data="terrainData"
                />
              </template>
              <template #fallback>
                <div class="w-full h-full flex items-center justify-center text-white flex-col gap-4">
                  <Loader2 class="animate-spin text-brand" :size="48" />
                  <div class="text-lg font-medium text-white">{{ t('app.loadingScene') }}</div>
                </div>
              </template>
            </Suspense>
          </div>

          <!-- Generation Progress Overlay -->
          <div v-if="isLoading" class="absolute inset-0 z-50 flex items-center justify-center p-4 pb-28 overflow-y-auto bg-gray-900/20 dark:bg-black/35">
            <StageLoader
              title="Construyendo circuito 3D"
              :finished="loadingFinished"
              :steps="generationSteps"
              :active-stage="loadingStage"
              :active-fraction="loadingStageFraction"
              :pct="loadingOverallPct"
              :status="loadingStatus"
              :done="loadingDone"
              :elapsed-ms="loadingElapsedMs"
              :elapsed-label="t('exportPanel.elapsed')"
              cancellable
              :cancel-label="t('common.cancel')"
              @cancel="cancelGeneration"
            />
          </div>
        </div>
      </main>
    </div>
  </div>

  <!-- Modals -->
  <AboutModal v-if="showAbout" @close="showAbout = false" />
  <DisclaimerModal v-if="showDisclaimer" @close="showDisclaimer = false" />
  <TechStackModal v-if="showStackInfo" @close="showStackInfo = false" />
  <SupportTipModal
    v-if="showSupportTip"
    :context="supportPromptContext"
    :kofi-url="KOFI_URL"
    @close="handleSupportTipClose"
  />
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { Loader2, AlertTriangle, Compass, Mountain, Grid3x3, Map as MapIcon, Shovel, Paintbrush } from 'lucide-vue-next';
import { useMainStore } from './stores/mainStore';
import { useCircuitStore } from './stores/circuitStore.js';
import { buildCircuitTerrainData } from './services/circuitBuilder.js';
import { CIRCUIT_CENTER } from './services/circuitPresets.js';
import { heavyJobRunning } from './services/heavyJob.js';
import { createGenerationProgress, GENERATION_STEP_GROUPS } from './services/generationProgress.js';
import { useBaseTexture } from './composables/useBaseTexture.js';
import { ensureTexture, hasTexture, textureKindOf } from './services/textureOnDemand.js';
import MobileRestrictionOverlay from './components/modals/MobileRestrictionOverlay.vue';
import MemoryWidget from './components/ui/MemoryWidget.vue';
import AboutModal from './components/modals/AboutModal.vue';
import DisclaimerModal from './components/modals/DisclaimerModal.vue';
import TechStackModal from './components/modals/TechStackModal.vue';
import SupportTipModal from './components/modals/SupportTipModal.vue';
import ControlPanel from './components/panels/ControlPanel.vue';
import CircuitEditor from './components/editor/CircuitEditor.vue';
import Preview3D from './components/three/Preview3D.vue';
import Preview2D from './components/map/Preview2D.vue';
import AppSidebar from './components/layout/AppSidebar.vue';
import ViewTabs from './components/ui/ViewTabs.vue';
import StageLoader from './components/ui/StageLoader.vue';

const store = useMainStore();
const circuitStore = useCircuitStore();
const { t } = useI18n({ useScope: 'global' });

const {
  center,
  zoom,
  resolution,
  isDarkMode,
  terrainData,
  lastGenerationKey,
  isLoading,
  loadingStatus,
  previewMode,
  viewMode,
} = storeToRefs(store);

onMounted(() => {
  circuitStore.syncSpawnsToMainStore();
});

const { baseTexture } = useBaseTexture();
watch(() => [baseTexture.value, store.terrainData], async ([choice, td]) => {
  const kind = textureKindOf(choice);
  if (!kind || !td || hasTexture(td, kind) || !(td.osmFeatures?.length > 0)) return;
  store.texturePreparing = kind;
  try {
    if (await ensureTexture(td, kind) && store.terrainData === td) store.texturesMade++;
  } catch (e) {
    console.warn(`[Textures] could not prepare ${kind}:`, e?.message || e);
  } finally {
    if (store.texturePreparing === kind) store.texturePreparing = '';
  }
});

watch(isLoading, (loading) => { heavyJobRunning.value = !!loading; });

const showStackInfo = ref(false);
const showAbout = ref(false);
const showDisclaimer = ref(false);
const showSupportTip = ref(false);
const supportPromptContext = ref('manual');
const previewStale = ref(false);
const loadingFinished = ref(false);

const KOFI_URL = 'https://ko-fi.com/nikluz';
const TIP_LAST_SHOWN_KEY = 'mapng_tip_last_shown_at';
const TIP_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const openSupportTip = (context = 'manual') => {
  supportPromptContext.value = context;
  showSupportTip.value = true;
};
const handleSupportTipClose = () => { showSupportTip.value = false; };
const handleSingleExportSuccess = () => {
  const last = Number(localStorage.getItem(TIP_LAST_SHOWN_KEY) || '0');
  if (!Number.isFinite(last) || last <= 0 || (Date.now() - last) > TIP_COOLDOWN_MS) {
    openSupportTip('single');
    localStorage.setItem(TIP_LAST_SHOWN_KEY, String(Date.now()));
  }
};

/* global __BUILD_MAIN_HASH__, __BUILD_MAIN_TIME__, __BUILD_DEV_HASH__, __BUILD_DEV_TIME__ */
const formatBuildTime = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return 'n/a';
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toLocaleString();
};
const buildMainHash = String(typeof __BUILD_MAIN_HASH__ !== 'undefined' ? __BUILD_MAIN_HASH__ : 'local');
const buildMainTime = formatBuildTime(typeof __BUILD_MAIN_TIME__ !== 'undefined' ? __BUILD_MAIN_TIME__ : '');
const buildDevHash = String(typeof __BUILD_DEV_HASH__ !== 'undefined' ? __BUILD_DEV_HASH__ : 'circuit-studio');
const buildDevTime = formatBuildTime(typeof __BUILD_DEV_TIME__ !== 'undefined' ? __BUILD_DEV_TIME__ : '');

// Progress tracking
const loadingOverallPct = ref(0);
const loadingDone = ref([]);
const loadingElapsedMs = ref(0);
const loadingStage = ref(null);
const loadingStageFraction = ref(0);
const loadingWeights = ref({});
let generationProgress = null;
let generationTimer = null;
let generationStartedAt = 0;
let abortController = null;

const GENERATION_STEP_ICONS = {
  prepare: Compass,
  elevation: Mountain,
  terrain: Grid3x3,
  mapData: MapIcon,
  shaping: Shovel,
  textures: Paintbrush,
};
const generationSteps = computed(() => GENERATION_STEP_GROUPS.map((g) => ({
  key: g.key,
  label: t(`progressStages.generate.${g.key}`),
  icon: GENERATION_STEP_ICONS[g.key],
  members: g.members.map((m) => [m, Number(loadingWeights.value[m]) || 0]),
})));

const applyGenerationProgress = ({ pct, completed, stage, stageFraction }) => {
  loadingOverallPct.value = pct;
  if (stage) {
    loadingStage.value = stage;
    loadingStageFraction.value = stageFraction ?? 0;
  }
  if (completed) loadingDone.value = [...loadingDone.value, completed];
};

const startGenerationProgress = (options) => {
  stopGenerationProgress();
  generationProgress = createGenerationProgress(options);
  loadingWeights.value = generationProgress.weights;
  loadingStage.value = null;
  loadingStageFraction.value = 0;
  generationStartedAt = performance.now();
  loadingOverallPct.value = 0;
  loadingDone.value = [];
  loadingElapsedMs.value = 0;
  generationTimer = setInterval(() => {
    loadingElapsedMs.value = performance.now() - generationStartedAt;
    if (generationProgress) applyGenerationProgress(generationProgress.tick());
  }, 200);
};

const stopGenerationProgress = () => {
  if (generationTimer) clearInterval(generationTimer);
  generationTimer = null;
  generationProgress = null;
};

const applyLoadingUpdate = (update) => {
  if (typeof update === 'string') {
    loadingStatus.value = update;
  } else if (update && typeof update === 'object') {
    if (update.status) loadingStatus.value = update.status;
    if (Number.isFinite(update.percent)) loadingOverallPct.value = update.percent;
  }
  if (generationProgress && loadingStatus.value) {
    applyGenerationProgress(generationProgress.update(loadingStatus.value, loadingOverallPct.value));
  }
};

const generationKeyFor = () => `${circuitStore.revision}:${circuitStore.resolution}:${circuitStore.metersPerPixel}`;

const openPreviewAfterGenerate = () => {
  if (viewMode.value !== 'preview3d') viewMode.value = 'preview2d';
};

watch(terrainData, (data) => {
  if (!data && viewMode.value !== 'location') viewMode.value = 'location';
});

const handleGenerate = async () => {
  const requestKey = generationKeyFor();
  if (terrainData.value && lastGenerationKey.value === requestKey) {
    openPreviewAfterGenerate();
    return;
  }

  if (abortController) {
    abortController.abort();
    abortController = null;
  }
  abortController = new AbortController();
  const { signal } = abortController;

  circuitStore.syncSpawnsToMainStore();
  store.setCenter(CIRCUIT_CENTER, { force: true });
  store.setResolution(circuitStore.resolution, { force: true });

  isLoading.value = true;
  startGenerationProgress({
    resolution: circuitStore.resolution,
    includeOSM: true,
    upload: false,
    raw: false,
    flat: circuitStore.terrainPreset === 'flat',
    source: 'none',
    groundFilter: false,
    smoothRoads: circuitStore.smoothTrackGrade,
  });
  applyLoadingUpdate('Iniciando generación del circuito...');

  if (terrainData.value) {
    terrainData.value = null;
    lastGenerationKey.value = null;
    await new Promise((r) => setTimeout(r, 80));
  }

  try {
    const projectSnapshot = JSON.parse(JSON.stringify({
      resolution: circuitStore.resolution,
      metersPerPixel: circuitStore.metersPerPixel,
      terrainPreset: circuitStore.terrainPreset,
      terrainReliefM: circuitStore.terrainReliefM,
      terrainSeed: circuitStore.terrainSeed,
      biomeStyle: circuitStore.biomeStyle,
      smoothTrackGrade: circuitStore.smoothTrackGrade,
      tracks: circuitStore.tracks,
      areas: circuitStore.areas,
      stands: circuitStore.stands,
      woods: circuitStore.woods,
      waters: circuitStore.waters,
      kerbs: circuitStore.kerbs,
      barriers: circuitStore.barriers,
      gates: circuitStore.gates,
      boxes: circuitStore.boxes,
      props: circuitStore.props,
      spawns: circuitStore.spawns,
    }));

    const data = await buildCircuitTerrainData(projectSnapshot, {
      onProgress: applyLoadingUpdate,
      signal,
    });
    terrainData.value = data;
    lastGenerationKey.value = requestKey;
    openPreviewAfterGenerate();
  } catch (error) {
    if (error?.name === 'AbortError') {
      applyLoadingUpdate('Generación cancelada.');
      return;
    }
    console.error('Failed to build circuit terrain:', error);
    applyLoadingUpdate(`Error: ${error?.message || error}`);
  } finally {
    if (lastGenerationKey.value === requestKey && terrainData.value && isLoading.value) {
      loadingFinished.value = true;
      await new Promise((r) => setTimeout(r, 350));
      loadingFinished.value = false;
    }
    isLoading.value = false;
    stopGenerationProgress();
    abortController = null;
  }
};

const cancelGeneration = () => {
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
};
</script>
