<template>
  <div class="absolute top-4 right-4 z-20 flex items-center gap-1.5 bg-white/95 dark:bg-gray-800/95 backdrop-blur rounded-2xl p-1.5 shadow-lg border border-gray-200/80 dark:border-gray-700">
    <span
      data-testid="circuit-studio-badge"
      class="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs whitespace-nowrap text-emerald-700 dark:text-emerald-300 font-medium"
      title="Editor offline de circuitos personalizados para BeamNG.drive"
    >
      <Flag :size="14" />
      Circuit Studio · Offline
    </span>
    <span v-if="preparingName" data-testid="texture-preparing" role="status" class="flex items-center gap-1.5 h-8 px-2 rounded-lg text-xs whitespace-nowrap text-brand">
      <Loader2 :size="14" class="animate-spin" />{{ t('view.preparingTexture', { name: preparingName }) }}
    </span>
    <BaseButton
      v-for="tab in TABS" :key="tab.id"
      size="sm"
      variant="ghost"
      class="view-tab"
      :class="viewMode === tab.id ? 'view-tab--active' : 'view-tab--inactive'"
      :disabled="tab.needsData && !canPreview"
      :title="tab.needsData && !canPreview ? t('view.needsData') : ''"
      :aria-pressed="viewMode === tab.id"
      @click="$emit('switch', tab.id)"
    >
      <component :is="tab.icon" :size="16" />
      {{ tab.labelText || t(tab.label) }}
    </BaseButton>
  </div>
</template>

<style scoped>
.view-tab {
  @apply flex items-center gap-2 rounded-lg px-3 py-2 transition-all duration-150;
}

.view-tab--active {
  @apply bg-gray-900 dark:bg-gray-700 text-white shadow-sm;
}

.view-tab--inactive {
  @apply text-gray-600 dark:text-gray-300;
}

.view-tab:disabled {
  @apply opacity-50 cursor-not-allowed;
}

.view-tab--active:hover {
  @apply bg-gray-900 dark:bg-gray-700 text-white;
}

.view-tab--inactive:hover {
  @apply bg-transparent text-gray-800 dark:text-white;
}
</style>

<script setup>
import { useI18n } from 'vue-i18n';
import BaseButton from '../base/BaseButton.vue';
import { computed } from 'vue';
import { Flag, Layers, Map as MapIcon, Loader2, PenTool } from 'lucide-vue-next';
import { useMainStore } from '../../stores/mainStore';

const { t } = useI18n({ useScope: 'global' });
const store = useMainStore();
const preparingName = computed(() => ({ osm: t('exportPanel.osm'), hybrid: t('exportPanel.satelliteHybrid'), game: t('exportPanel.gameTexture') }[store.texturePreparing] || ''));

const TABS = [
  { id: 'location', labelText: 'Diseñar', label: 'view.location', icon: PenTool },
  { id: 'preview2d', label: 'view.preview2d', icon: MapIcon, needsData: true },
  { id: 'preview3d', label: 'view.preview3d', icon: Layers, needsData: true },
];

defineProps({
  viewMode: { type: String, default: 'location' },
  canPreview: { type: Boolean, default: false },
});

defineEmits(['switch']);
</script>
