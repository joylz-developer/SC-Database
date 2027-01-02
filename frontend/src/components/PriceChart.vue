<template>
  <div class="price-chart-container">
    <div class="chart-header">
      <div class="header-main">
        <h3>История покупок</h3>
        <span class="header-hint" v-if="chartData.length > 0">
          Колесо — масштаб · Перетаскивание — сдвиг
        </span>
      </div>
      <div class="header-controls">
        <div v-if="isArtifact" class="aggregation-controls">
          <button
            v-for="q in Object.keys(artifactQualityMap)"
            :key="`q-chart-filter-${q}`"
            @click="toggleQualityFilter(Number(q))"
            :class="['aggregation-button', { active: activeQualityFilters.has(Number(q)) }]"
            :style="activeQualityFilters.has(Number(q)) ? { backgroundColor: artifactQualityMap[Number(q)].color, color: '#0b0d11', fontWeight: 600 } : {}">
            {{ artifactQualityMap[Number(q)].name }}
          </button>
          <button @click="resetQualityFilters" class="aggregation-button reset" v-if="activeQualityFilters.size > 0">Сбросить</button>
        </div>
        <div v-if="isArtifact" class="artifact-ptn-bar" ref="ptnDropdownsRef">
          <span class="ptn-bar-label">Заточка</span>
          <div class="ptn-dropdown">
            <button
              type="button"
              class="ptn-dropdown-trigger"
              :class="{ open: openPtnDropdown === 'min' }"
              aria-label="Минимальная заточка (история)"
              @click.stop="openPtnDropdown = openPtnDropdown === 'min' ? null : 'min'"
            >
              <span>{{ formatPtn(ptnMin) }}</span>
              <svg class="ptn-dropdown-chevron" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </button>
            <div v-if="openPtnDropdown === 'min'" class="ptn-dropdown-menu" role="listbox">
              <button
                v-for="lvl in 16"
                :key="`chart-ptn-min-${lvl - 1}`"
                type="button"
                role="option"
                :aria-selected="ptnMin === lvl - 1"
                :class="['ptn-dropdown-option', { active: ptnMin === lvl - 1 }]"
                @click="ptnMin = lvl - 1; openPtnDropdown = null"
              >
                {{ lvl - 1 === 0 ? '0' : `+${lvl - 1}` }}
              </button>
            </div>
          </div>
          <span class="ptn-sep">—</span>
          <div class="ptn-dropdown">
            <button
              type="button"
              class="ptn-dropdown-trigger"
              :class="{ open: openPtnDropdown === 'max' }"
              aria-label="Максимальная заточка (история)"
              @click.stop="openPtnDropdown = openPtnDropdown === 'max' ? null : 'max'"
            >
              <span>{{ formatPtn(ptnMax) }}</span>
              <svg class="ptn-dropdown-chevron" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </button>
            <div v-if="openPtnDropdown === 'max'" class="ptn-dropdown-menu" role="listbox">
              <button
                v-for="lvl in 16"
                :key="`chart-ptn-max-${lvl - 1}`"
                type="button"
                role="option"
                :aria-selected="ptnMax === lvl - 1"
                :class="['ptn-dropdown-option', { active: ptnMax === lvl - 1 }]"
                @click="ptnMax = lvl - 1; openPtnDropdown = null"
              >
                {{ lvl - 1 === 0 ? '0' : `+${lvl - 1}` }}
              </button>
            </div>
          </div>
          <div class="ptn-presets">
            <button
              v-for="preset in ptnPresets"
              :key="`chart-preset-${preset.label}`"
              type="button"
              :class="['ptn-preset-btn', { active: ptnMin === preset.min && ptnMax === preset.max }]"
              @click="setPtnRange(preset.min, preset.max); openPtnDropdown = null"
            >
              {{ preset.label }}
            </button>
          </div>
        </div>
        <div class="aggregation-controls">
          <button @click="resetFilters" :class="{ active: aggregationIntervalMs === null }"
            class="aggregation-button">
            Сделки
          </button>
          <button v-for="btn in aggregationButtons" :key="btn.label" @click="setAggregation(btn.value)"
            :class="{ active: aggregationIntervalMs === btn.value }" class="aggregation-button">
            {{ btn.label }}
          </button>
        </div>
        <div class="aggregation-controls">
          <button
            @click="hideOutliers = !hideOutliers"
            :class="['aggregation-button outlier-toggle', { active: hideOutliers }]"
            :title="hideOutliers ? 'Выбросы скрыты — нажмите, чтобы показать все сделки' : 'Нажмите, чтобы скрыть аномально дорогие и дешёвые сделки'"
          >
            Без выбросов<span v-if="hideOutliers && outlierCount > 0" class="outlier-badge">{{ outlierCount }}</span>
          </button>
        </div>
        <div class="settings-container">
          <button @click.stop="isSettingsOpen = !isSettingsOpen" class="settings-button" title="Настройки" aria-label="Настройки графика">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3"></circle>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
            </svg>
          </button>
          <div v-if="isSettingsOpen" class="settings-popover" ref="settingsPopoverRef">
            <button @click="clearCache" class="clear-cache-button">Удалить кэш истории</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="priceStats && chartData.length > 0" class="chart-stats-strip">
      <div class="stat-pill">
        <span class="stat-label">Мин</span>
        <span class="stat-value">{{ formatFullPrice(priceStats.min) }}</span>
      </div>
      <div class="stat-pill">
        <span class="stat-label">Средняя</span>
        <span class="stat-value accent">{{ formatFullPrice(priceStats.avg) }}</span>
      </div>
      <div class="stat-pill">
        <span class="stat-label">Макс</span>
        <span class="stat-value">{{ formatFullPrice(priceStats.max) }}</span>
      </div>
      <div class="stat-pill">
        <span class="stat-label">Записей</span>
        <span class="stat-value">{{ priceStats.count }}</span>
      </div>
      <div v-if="hideOutliers && outlierCount > 0" class="stat-pill muted-pill">
        <span class="stat-label">Скрыто выбросов</span>
        <span class="stat-value">{{ outlierCount }}</span>
      </div>
    </div>

    <div v-if="isLoading && chartData.length === 0" class="inline-loader chart-loading">
      <div class="inline-loader-row">
        <span class="inline-spinner"></span>
        <span>Загрузка истории цен...</span>
      </div>
      <div class="skeleton-stack">
        <div class="skeleton-bar" style="width: 90%"></div>
        <div class="skeleton-bar" style="width: 66%"></div>
        <div class="skeleton-bar" style="width: 48%"></div>
      </div>
    </div>
    <div v-else-if="error" class="chart-error">{{ error }}</div>
    <div v-else-if="!chartData || chartData.length === 0" class="chart-empty">Нет данных о покупках.</div>
    <div v-else class="chart-container-with-legend">
      <div class="chart-wrapper" ref="chartWrapperRef" @mousemove="onMouseMove" @mouseleave="onMouseLeave"
        :style="{ cursor: isPanning ? 'grabbing' : 'crosshair' }">
        <!-- Price Chart -->
        <svg :width="width" :height="priceChartHeight" @wheel.prevent="onWheel" @mousedown.prevent="onMouseDown">
          <defs>
            <clipPath :id="`chart-area-clip-price-${itemId}`">
              <rect :x="padding.left - 4" :y="padding.top - 6" :width="chartAreaWidth + 8" :height="priceChartAreaHeight + 12"></rect>
            </clipPath>
            <linearGradient :id="`price-area-grad-${itemId}`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#f5c518" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#f5c518" stop-opacity="0" />
            </linearGradient>
          </defs>

          <g class="axes-and-grid price-grid">
            <g v-for="tick in yPriceAxisTicks" :key="`y-price-tick-${tick.value}`">
              <line class="grid-line" :x1="padding.left" :y1="tick.y" :x2="width - padding.right" :y2="tick.y" />
              <text :x="padding.left - 10" :y="tick.y" text-anchor="end" alignment-baseline="middle" class="axis-label">{{
                formatPrice(tick.value) }}</text>
            </g>
            <g>
              <g v-for="(tick, index) in xAxisTicks" :key="`x-price-tick-${index}`">
                <line class="grid-line vertical" :x1="tick.x" :y1="padding.top" :x2="tick.x"
                  :y2="priceChartHeight - padding.bottom" />
                <text :x="tick.x" :y="priceChartHeight - padding.bottom + 16" text-anchor="middle" class="axis-label">
                  <tspan v-for="(line, lineIndex) in tick.label" :key="lineIndex" :x="tick.x" :dy="lineIndex === 0 ? 0 : '1.25em'">
                    {{ line }}
                  </tspan>
                </text>
              </g>
            </g>
            <line :x1="padding.left" :y1="priceChartHeight - padding.bottom" :x2="width - padding.right"
              :y2="priceChartHeight - padding.bottom" stroke="rgba(255,255,255,0.12)" />
          </g>

          <g :clip-path="`url(#chart-area-clip-price-${itemId})`">
            <g v-for="(qualityData, quality) in pathDataByQuality" :key="`path-group-${quality}`">
              <path v-if="qualityData.areaPath && !isArtifact" :d="qualityData.areaPath"
                :fill="`url(#price-area-grad-${itemId})`" stroke="none" />
              <path :d="qualityData.path" :stroke="qualityData.color" stroke-width="2" stroke-linejoin="round" fill="none" />
              <g v-if="aggregationIntervalMs === null">
                <circle v-for="(point, index) in qualityData.points" :key="`circle-${quality}-${index}`"
                  :cx="point.x" :cy="point.y" r="3"
                  :fill="`${getArtifactQualityColor(point.original.additional?.qlt, 0.35)}`"
                  :stroke="`${getArtifactQualityColor(point.original.additional?.qlt)}`"
                  stroke-width="1.5" />
              </g>
            </g>
          </g>

          <g>
            <line v-if="tooltip.visible" class="tooltip-line" :x1="tooltip.svgX" :y1="padding.top" :x2="tooltip.svgX"
              :y2="priceChartHeight - padding.bottom" />
            <circle v-if="tooltip.visible" class="tooltip-circle" :cx="tooltip.svgX" :cy="tooltip.svgY" r="5"
              :fill="tooltip.color || '#12151c'" :stroke="tooltip.strokeColor || '#f5c518'" stroke-width="2" />
          </g>
        </svg>

        <ChartTooltip :visible="tooltip.visible" :top="tooltip.top" :left="tooltip.left" :data="tooltip.data" />
      </div>
    </div>
    <div class="chart-actions">
      <button @click="refreshHistory" class="action-button" :disabled="isLoading">
        <span v-if="isLoading" class="btn-spinner"></span>
        Обновить
      </button>
      <button v-if="canLoadMore" @click="loadMoreHistory" class="action-button" :disabled="isLoading">
        <span v-if="isLoading" class="btn-spinner"></span>
        {{ isLoading ? 'Загрузка...' : 'Загрузить ещё' }}
      </button>
    </div>
    <TransactionModal
      :visible="isModalVisible"
      :transactions="selectedTransactions"
      :title="modalTitle"
      @close="closeModal" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch, nextTick, reactive } from 'vue';
import { fetchPriceHistory, API_BASE_URL } from '../services/dataService';
import type { PriceHistoryEntry } from '../types/stalcraft';
import ChartTooltip from './ChartTooltip.vue';
import TransactionModal from './TransactionModal.vue';

interface AggregatedDataPoint {
  time: number;
  price: number; // Weighted average price
  amount: number; // Total amount/volume
  totalPrice: number; // Total price for all transactions in bucket
  originalCount: number;
  startDate: Date;
  endDate: Date;
  quality?: number;
}

const HISTORY_LIMIT = 200;

const props = defineProps<{
  itemId: string;
  region: string;
  category: string | null;
  isArtifact: boolean;
}>();

const emit = defineEmits<{
  (e: 'historyUpdated', entries: PriceHistoryEntry[], meta: { canLoadMore: boolean; isLoading: boolean }): void;
}>();

const isLoading = ref(true);
const error = ref<string | null>(null);
const chartData = ref<PriceHistoryEntry[]>([]);
const chartWrapperRef = ref<HTMLDivElement | null>(null);
const aggregationIntervalMs = ref<number | null>(null);

const width = ref(500);
const priceChartHeight = ref(280);
const padding = { top: 18, right: 18, bottom: 42, left: 60 };
const pricePaddingBottom = computed(() => padding.bottom);

const offset = ref(0);
const totalHistoryCount = ref(0);
const canLoadMore = computed(() => chartData.value.length < totalHistoryCount.value);

const isModalVisible = ref(false);
const selectedTransactions = ref<PriceHistoryEntry[]>([]);
const modalTitle = ref('');

const tooltip = reactive({
  visible: false,
  top: 0,
  left: 0,
  svgX: 0,
  svgY: 0,
  data: {} as any,
  color: '#1a1a1a',
  strokeColor: '#f2c200',
});

const viewDomain = reactive({
  minDate: null as number | null,
  maxDate: null as number | null,
});

const isPanning = ref(false);
const panStart = reactive({ x: 0, minDate: 0, maxDate: 0 });

const aggregationButtons = [
  { label: '1ч', value: 3600 * 1000 },
  { label: '3ч', value: 3 * 3600 * 1000 },
  { label: '6ч', value: 6 * 3600 * 1000 },
  { label: '12ч', value: 12 * 3600 * 1000 },
  { label: '1д', value: 24 * 3600 * 1000 },
  { label: '3д', value: 3 * 24 * 3600 * 1000 },
  { label: '1н', value: 7 * 24 * 3600 * 1000 },
];

const chartAreaWidth = computed(() => Math.max(0, width.value - padding.left - padding.right));
const priceChartAreaHeight = computed(() => Math.max(0, priceChartHeight.value - padding.top - padding.bottom));

const hideOutliers = ref(true);

const outlierBounds = computed(() => {
  const prices = rawProcessedData.value
    .map(p => p.price)
    .filter(p => Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);

  if (prices.length < 8) return null;

  const q = (p: number) => prices[Math.min(prices.length - 1, Math.floor(prices.length * p))];
  const q1 = q(0.25);
  const median = q(0.5);
  const q3 = q(0.75);
  const iqr = q3 - q1;

  if (iqr > 0) {
    // Tukey fence (2.0 * IQR): catches genuine spikes/dumps without removing normal swings
    return {
      low: Math.max(0, q1 - 2.0 * iqr),
      high: q3 + 2.0 * iqr,
    };
  }
  // If prices are extremely tight (IQR === 0), filter only wild outliers beyond 50%..180% of median
  return {
    low: median * 0.5,
    high: median * 1.8,
  };
});

const outlierCount = computed(() => {
  if (!outlierBounds.value) return 0;
  const { low, high } = outlierBounds.value;
  return rawProcessedData.value.filter(p => p.price < low || p.price > high).length;
});

const priceStats = computed(() => {
  const pts = processedData.value;
  if (pts.length === 0) return null;
  const prices = pts.map(p => p.price).filter(p => Number.isFinite(p));
  if (prices.length === 0) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
  return { min, avg, max, count: pts.length };
});

const isSettingsOpen = ref(false);
const settingsPopoverRef = ref<HTMLDivElement | null>(null);

const artifactQualityMap: Record<number, { name: string; color: string; className: string }> = {
  0: { name: 'Обычное', color: '#9e9e9e', className: 'color-quality-0' },
  1: { name: 'Необычное', color: '#66bb6a', className: 'color-quality-1' },
  2: { name: 'Особое', color: '#42a5f5', className: 'color-quality-2' },
  3: { name: 'Редкое', color: '#ab47bc', className: 'color-quality-3' },
  4: { name: 'Исключительное', color: '#ef5350', className: 'color-quality-4' },
  5: { name: 'Легендарное', color: '#ffa726', className: 'color-quality-5' },
};
const activeQualityFilters = ref(new Set<number>());
const ptnMin = ref<number>(0);
const ptnMax = ref<number>(15);
const openPtnDropdown = ref<'min' | 'max' | null>(null);
const ptnDropdownsRef = ref<HTMLElement | null>(null);

const ptnPresets = [
  { label: 'Все', min: 0, max: 15 },
  { label: '0', min: 0, max: 0 },
  { label: '+1–4', min: 1, max: 4 },
  { label: '+5–9', min: 5, max: 9 },
  { label: '+10–14', min: 10, max: 14 },
  { label: '+15', min: 15, max: 15 },
];

const formatPtn = (ptn: number): string => (ptn > 0 ? `+${ptn}` : '0');

const setPtnRange = (min: number, max: number) => {
  ptnMin.value = min;
  ptnMax.value = max;
  resetViewDomain();
};

const resetQualityFilters = () => {
  activeQualityFilters.value.clear();
  resetViewDomain();
};

watch(ptnMin, (val) => {
  if (val > ptnMax.value) ptnMax.value = val;
  resetViewDomain();
});

watch(ptnMax, (val) => {
  if (val < ptnMin.value) ptnMin.value = val;
  resetViewDomain();
});

const fullDomain = computed(() => {
  const data = filteredChartData.value;
  if (data.length === 0) return { min: null, max: null };
  const dates = data.map(d => new Date(d.time).getTime());
  return {
    min: Math.min(...dates),
    max: Math.max(...dates),
  };
});

function resetViewDomain() {
  if (fullDomain.value.min !== null && fullDomain.value.max !== null) {
    viewDomain.minDate = fullDomain.value.min;
    viewDomain.maxDate = fullDomain.value.max;
  } else {
    viewDomain.minDate = null;
    viewDomain.maxDate = null;
  }
};

const loadInitialHistory = async (forceRefresh: boolean = false) => {
  isLoading.value = true;
  error.value = null;
  if (forceRefresh) {
    chartData.value = [];
    offset.value = 0;
    totalHistoryCount.value = 0;
  }

  try {
    const data = await fetchPriceHistory(props.itemId, props.region, HISTORY_LIMIT, 0);
    chartData.value = data.prices.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
    totalHistoryCount.value = data.total;
    offset.value = data.prices.length;
    resetViewDomain();
  } catch (err) {
    error.value = "Не удалось загрузить историю цен.";
    console.error(err);
    chartData.value = [];
    resetViewDomain();
  } finally {
    isLoading.value = false;
  }
}

const refreshHistory = async () => {
  await loadInitialHistory(true);
};

const loadMoreHistory = async () => {
  if (isLoading.value || !canLoadMore.value) return;
  isLoading.value = true;
  error.value = null;

  try {
    const currentOffset = offset.value;
    const data = await fetchPriceHistory(props.itemId, props.region, HISTORY_LIMIT, currentOffset);
    
    const existingTimes = new Set(chartData.value.map(d => d.time));
    const uniqueNewPrices = data.prices.filter(p => !existingTimes.has(p.time));
    
    chartData.value = [...chartData.value, ...uniqueNewPrices].sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
    totalHistoryCount.value = data.total;
    offset.value = chartData.value.length;
    
    resetViewDomain();
  } catch (err) {
    error.value = "Не удалось загрузить больше данных.";
    console.error(err);
  } finally {
    isLoading.value = false;
  }
};


function updateWidth() {
  if (chartWrapperRef.value) {
    width.value = chartWrapperRef.value.clientWidth;
  }
}

function setAggregation(interval: number | null) {
  aggregationIntervalMs.value = interval;
  resetViewDomain();
}

const toggleQualityFilter = (quality: number) => {
    if (activeQualityFilters.value.has(quality)) {
        activeQualityFilters.value.delete(quality);
    } else {
        activeQualityFilters.value.add(quality);
    }
    resetViewDomain();
}

function resetFilters() {
  aggregationIntervalMs.value = null;
}

const clearCache = async () => {
  if (confirm(`Вы уверены, что хотите удалить весь кэш истории для этого предмета? Данные будут загружены заново.`)) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/auction/${props.region}/${props.itemId}/history/cache`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Не удалось очистить кэш на сервере.');
      }
      console.log('Кэш успешно очищен.');
      isSettingsOpen.value = false;
      await refreshHistory();
    } catch (err) {
      console.error('Ошибка при очистке кэша:', err);
      alert('Произошла ошибка при попытке очистить кэш.');
    }
  }
};

const handleClickOutside = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    if (isSettingsOpen.value && settingsPopoverRef.value && !settingsPopoverRef.value.contains(target) && !target.closest('.settings-button')) {
        isSettingsOpen.value = false;
    }
    if (openPtnDropdown.value && ptnDropdownsRef.value && !ptnDropdownsRef.value.contains(target)) {
        openPtnDropdown.value = null;
    }
};

const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && openPtnDropdown.value) {
        openPtnDropdown.value = null;
    }
};

let resizeObserver: ResizeObserver | null = null;

function observeChartWrapper() {
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (chartWrapperRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => updateWidth());
    resizeObserver.observe(chartWrapperRef.value);
  }
}

onMounted(async () => {
  await loadInitialHistory();
  await nextTick();
  updateWidth();
  observeChartWrapper();
  window.addEventListener('resize', updateWidth);
  document.addEventListener('click', handleClickOutside);
  document.addEventListener('keydown', handleKeyDown);
});

watch(chartWrapperRef, (el) => {
  if (el) {
    updateWidth();
    observeChartWrapper();
  }
});

onUnmounted(() => {
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  window.removeEventListener('resize', updateWidth);
  window.removeEventListener('mousemove', onMouseMovePan);
  window.removeEventListener('mouseup', onMouseUp);
  document.removeEventListener('click', handleClickOutside);
  document.removeEventListener('keydown', handleKeyDown);
});

watch(() => props.itemId, () => {
  activeQualityFilters.value.clear();
  ptnMin.value = 0;
  ptnMax.value = 15;
  openPtnDropdown.value = null;
  loadInitialHistory();
});

function getArtifactQualityColor(qlt: number | null | undefined, opacity = 1): string {
  const q = qlt ?? -1;
  const color = props.isArtifact
    ? (artifactQualityMap[q]?.color || '#94a3b8')
    : '#f5c518';
  if (opacity === 1) return color;
  const hex = color.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

const filteredChartData = computed(() => {
    if (!props.isArtifact) {
        return chartData.value;
    }
    return chartData.value.filter(d => {
        if (activeQualityFilters.value.size > 0 && !activeQualityFilters.value.has(d.additional?.qlt ?? -1)) {
            return false;
        }
        const ptn = typeof d.additional?.ptn === 'number' ? d.additional.ptn : 0;
        if (ptn < ptnMin.value || ptn > ptnMax.value) {
            return false;
        }
        return true;
    });
});

watch([filteredChartData, canLoadMore, isLoading], ([entries, more, loading]) => {
  emit('historyUpdated', entries, { canLoadMore: more, isLoading: loading });
}, { immediate: true });

defineExpose({ loadMoreHistory });


const aggregatedData = computed<AggregatedDataPoint[]>(() => {
  if (!aggregationIntervalMs.value) return [];
  const interval = aggregationIntervalMs.value;
  
  const buckets = new Map<string, { totalPrice: number; totalAmount: number; count: number }>();

  filteredChartData.value.forEach(d => {
    const timestamp = new Date(d.time).getTime();
    const bucketStart = Math.floor(timestamp / interval) * interval;
    const quality = props.isArtifact ? (d.additional?.qlt ?? 'all') : 'all';
    const key = `${bucketStart}-${quality}`;

    if (!buckets.has(key)) {
      buckets.set(key, { totalPrice: 0, totalAmount: 0, count: 0 });
    }
    const bucket = buckets.get(key)!;
    bucket.totalPrice += d.price;
    bucket.totalAmount += d.amount;
    bucket.count++;
  });

  const result: AggregatedDataPoint[] = [];
  for (const [key, data] of buckets.entries()) {
    const [timeStr, qualityStr] = key.split('-');
    const time = Number(timeStr);
    result.push({
      time,
      price: data.totalAmount > 0 ? data.totalPrice / data.totalAmount : 0,
      amount: data.totalAmount,
      totalPrice: data.totalPrice,
      originalCount: data.count,
      startDate: new Date(time),
      endDate: new Date(time + interval),
      quality: qualityStr !== 'all' ? Number(qualityStr) : undefined,
    });
  }
  return result.sort((a, b) => a.time - b.time);
});


const rawProcessedData = computed(() => {
  return aggregationIntervalMs.value
    ? aggregatedData.value
    : filteredChartData.value.map(d => ({
        ...d,
        time: new Date(d.time).getTime(),
        price: d.amount > 0 ? d.price / d.amount : 0,
        totalPrice: d.price,
        amount: d.amount,
        quality: d.additional?.qlt,
      }));
});

const processedData = computed(() => {
  const data = rawProcessedData.value;
  if (!hideOutliers.value || !outlierBounds.value) return data;
  const { low, high } = outlierBounds.value;
  const filtered = data.filter(p => p.price >= low && p.price <= high);
  // Safety fallback: never wipe out the whole chart
  return filtered.length >= 2 ? filtered : data;
});

const scales = computed(() => {
  const data = processedData.value;
  if (data.length === 0) return { xScale: () => 0, yScalePrice: () => 0 };

  const minD = viewDomain.minDate ?? fullDomain.value.min ?? 0;
  const maxD = viewDomain.maxDate ?? fullDomain.value.max ?? 1;
  const dateRange = maxD - minD || 1;
  const xScale = (date: number) => padding.left + ((date - minD) / dateRange) * chartAreaWidth.value;

  const visiblePoints = data.filter(d => d.time >= minD && d.time <= maxD);
  const prices = (visiblePoints.length > 0 ? visiblePoints : data).map(d => d.price);

  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const span = rawMax - rawMin;

  let minPrice: number;
  let maxPrice: number;
  if (hideOutliers.value) {
    // Tight auto-scale around real trading range with 12% padding instead of anchoring to 0
    const pad = span > 0 ? span * 0.12 : Math.max(1, rawMax * 0.1);
    minPrice = Math.max(0, rawMin - pad);
    maxPrice = rawMax + pad;
  } else {
    minPrice = Math.min(0, rawMin);
    maxPrice = rawMax;
  }
  const priceRange = maxPrice - minPrice || 1;

  const yScalePrice = (price: number) => priceChartHeight.value - pricePaddingBottom.value - ((price - minPrice) / priceRange) * priceChartAreaHeight.value;

  return { xScale, yScalePrice, minPrice, maxPrice };
});


const yPriceAxisTicks = computed(() => {
  const { minPrice, maxPrice, yScalePrice } = scales.value;
  if (minPrice === undefined || maxPrice === undefined) return [];
  const ticks = [];
  for (let i = 0; i <= 4; i++) {
    const value = minPrice + (i / 4) * (maxPrice - minPrice);
    ticks.push({ value, y: yScalePrice(value) });
  }
  return ticks;
});

const xAxisTicks = computed(() => {
  const { minDate, maxDate } = viewDomain;
  if (!minDate || !maxDate) return [];
  const { xScale } = scales.value;

  const tickCount = Math.max(2, Math.floor(chartAreaWidth.value / 100));
  const ticks = [];
  const range = maxDate - minDate;

  if (tickCount < 2 || range <= 0) return [];

  const tickInterval = range / (tickCount - 1);
  for (let i = 0; i < tickCount; i++) {
    const value = minDate + (tickInterval * i);
    ticks.push({
      x: xScale(value),
      label: formatAxisDateLabel(new Date(value), range),
    });
  }
  return ticks;
});

const dataByQuality = computed(() => {
    const data = processedData.value;
    const groups: Record<string, any[]> = {};
    if (!props.isArtifact) {
        groups['-1'] = data;
    } else {
        data.forEach(d => {
            const q = d.additional?.qlt ?? -1;
            if (!groups[q]) groups[q] = [];
            groups[q].push(d);
        });
    }
    return groups;
});


const pathDataByQuality = computed(() => {
  const { xScale, yScalePrice } = scales.value;
  const baselineY = priceChartHeight.value - pricePaddingBottom.value;
  const paths: Record<string, { path: string; areaPath: string; color: string; points: any[] }> = {};
  for (const quality in dataByQuality.value) {
    const points = dataByQuality.value[quality].map(d => ({
      x: xScale(d.time),
      y: yScalePrice(d.price),
      original: d
    }));
    if (points.length > 0) {
      const path = points.map((p, i) => (i === 0 ? 'M' : 'L') + ` ${p.x},${p.y}`).join(' ');
      const first = points[0];
      const last = points[points.length - 1];
      const areaPath = points.length > 1
        ? `${path} L ${last.x},${baselineY} L ${first.x},${baselineY} Z`
        : '';
      paths[quality] = {
        path,
        areaPath,
        color: getArtifactQualityColor(Number(quality)),
        points
      };
    }
  }
  return paths;
});


function formatFullPrice(value: number) {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(value));
}

function formatPrice(value: number) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${Math.round(value / 100) / 10}k`;
  return Math.round(value).toString();
}

function formatAmount(value: number) {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return Math.round(value).toString();
}

function formatDate(date: Date, withTime = false) {
  if (!date) return '';
  const options: Intl.DateTimeFormatOptions = withTime
    ? { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', year: '2-digit' };
  return new Intl.DateTimeFormat('ru-RU', options).format(date);
}

function formatAxisDateLabel(date: Date, rangeMs: number): string[] {
  if (!date) return [''];

  // Less than 2 days -> HH:mm
  if (rangeMs < 2 * 24 * 3600 * 1000) {
    return [date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })];
  }

  // Less than 14 days -> dd.MM, HH:mm on separate lines
  if (rangeMs < 14 * 24 * 3600 * 1000) {
    const datePart = date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
    const timePart = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    return [datePart, timePart];
  }

  // More than 14 days -> dd.MM.yy
  return [date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })];
}


function onMouseMove(event: MouseEvent) {
  if (isPanning.value || !chartWrapperRef.value) return;
  
  const allPoints = Object.values(pathDataByQuality.value).flatMap(q => q.points);
  if (allPoints.length === 0) {
    tooltip.visible = false;
    return;
  }
  
  const svgRect = (chartWrapperRef.value.querySelector('svg') as SVGElement).getBoundingClientRect();
  const mouseX = event.clientX - svgRect.left;
  let closestPoint = allPoints[0];
  let minDistance = Math.abs(mouseX - closestPoint.x);
  
  for (let i = 1; i < allPoints.length; i++) {
    const distance = Math.abs(mouseX - allPoints[i].x);
    if (distance < minDistance) {
      minDistance = distance;
      closestPoint = allPoints[i];
    }
  }

  const originalData = closestPoint.original as any;
  const quality = originalData.additional?.qlt ?? originalData.quality ?? -1;
  const qualityInfo = artifactQualityMap[quality] || null;

  tooltip.visible = true;
  tooltip.top = event.clientY;
  tooltip.left = event.clientX;
  tooltip.svgX = closestPoint.x;
  tooltip.svgY = closestPoint.y;
  tooltip.color = getArtifactQualityColor(quality, 0.3);
  tooltip.strokeColor = getArtifactQualityColor(quality, 1);
  tooltip.data = {
    price: originalData.price,
    amount: originalData.amount,
    totalPrice: originalData.totalPrice,
    date: aggregationIntervalMs.value
      ? `${formatDate(originalData.startDate, true)} - ${formatDate(originalData.endDate, true)}`
      : formatDate(new Date(originalData.time), true),
    originalCount: originalData.originalCount,
    qualityName: qualityInfo?.name,
    qualityClassName: qualityInfo?.className,
    ptn: !aggregationIntervalMs.value ? originalData.additional?.ptn : undefined,
  };
}

function onMouseLeave() {
  tooltip.visible = false;
  if (isPanning.value) onMouseUp();
}

function onMouseDown(event: MouseEvent) {
  if (!chartWrapperRef.value || event.button !== 0) return;
  isPanning.value = true;
  panStart.x = event.clientX;
  panStart.minDate = viewDomain.minDate!;
  panStart.maxDate = viewDomain.maxDate!;
  window.addEventListener('mousemove', onMouseMovePan);
  window.addEventListener('mouseup', onMouseUp, { once: true });
}

function onMouseMovePan(event: MouseEvent) {
  if (!isPanning.value) return;
  const newRange = panStart.maxDate - panStart.minDate;
  if (chartAreaWidth.value === 0 || newRange === 0) return;
  const datePerPixel = newRange / chartAreaWidth.value;
  const dx = event.clientX - panStart.x;
  const dateOffset = dx * datePerPixel;

  let newMinDate = panStart.minDate - dateOffset;
  let newMaxDate = panStart.maxDate - dateOffset;

  if (fullDomain.value.min !== null && newMinDate < fullDomain.value.min) {
    newMinDate = fullDomain.value.min;
    newMaxDate = newMinDate + newRange;
  }
  if (fullDomain.value.max !== null && newMaxDate > fullDomain.value.max) {
    newMaxDate = fullDomain.value.max;
    newMinDate = newMaxDate - newRange;
  }
  viewDomain.minDate = newMinDate;
  viewDomain.maxDate = newMaxDate;
}

function onMouseUp() {
  isPanning.value = false;
  window.removeEventListener('mousemove', onMouseMovePan);
}

function onWheel(event: WheelEvent) {
  if (!chartWrapperRef.value || viewDomain.minDate === null || viewDomain.maxDate === null) return;
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
  const mouseX = event.clientX - rect.left;
  const plotMouseX = mouseX - padding.left;
  if (plotMouseX < 0 || plotMouseX > chartAreaWidth.value) return;

  const zoomFactor = event.deltaY < 0 ? 0.9 : 1.1;
  const currentRange = viewDomain.maxDate - viewDomain.minDate;

  let newRange = currentRange * zoomFactor;
  if (newRange < 60000) newRange = 60000;
  if (newRange > (fullDomain.value.max! - fullDomain.value.min!)) newRange = fullDomain.value.max! - fullDomain.value.min!;

  const mouseDateRatio = plotMouseX / chartAreaWidth.value;
  const currentDateAtMouse = viewDomain.minDate + currentRange * mouseDateRatio;

  let newMinDate = currentDateAtMouse - newRange * mouseDateRatio;
  let newMaxDate = currentDateAtMouse + newRange * (1 - mouseDateRatio);

  if (fullDomain.value.min !== null && newMinDate < fullDomain.value.min) {
    newMinDate = fullDomain.value.min;
    newMaxDate = newMinDate + newRange;
  }
  if (fullDomain.value.max !== null && newMaxDate > fullDomain.value.max) {
    newMaxDate = fullDomain.value.max;
    newMinDate = newMaxDate - newRange;
  }
  viewDomain.minDate = newMinDate;
  viewDomain.maxDate = newMaxDate;
}

const openTransactionModal = (aggData: AggregatedDataPoint) => {
  const start = aggData.startDate.getTime();
  const end = aggData.endDate.getTime();
  
  const transactionsInBucket = filteredChartData.value.filter(d => {
    const time = new Date(d.time).getTime();
    return time >= start && time < end;
  });

  selectedTransactions.value = transactionsInBucket.sort((a,b) => new Date(b.time).getTime() - new Date(a.time).getTime());
  modalTitle.value = `Сделки с ${formatDate(aggData.startDate, true)} по ${formatDate(aggData.endDate, true)}`;
  isModalVisible.value = true;
};

const closeModal = () => {
    isModalVisible.value = false;
};
</script>
<style scoped>
.price-chart-container {
  background-color: var(--bg-surface);
  padding: 20px 22px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-sm);
}

.chart-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 14px;
}

.header-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.header-main h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.header-hint {
  font-size: 11px;
  color: var(--text-muted);
}

.header-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-left: auto;
}

.chart-stats-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  font-size: 12px;
}

.stat-label {
  color: var(--text-muted);
  font-weight: 500;
}

.stat-value {
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.stat-value.accent {
  color: var(--accent);
}

.outlier-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.outlier-badge {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: var(--radius-pill);
  background-color: rgba(11, 13, 17, 0.28);
  line-height: 1.45;
}

.stat-pill.muted-pill {
  border-style: dashed;
}

.stat-pill.muted-pill .stat-value {
  color: var(--text-secondary);
}

.settings-container {
  position: relative;
}

.settings-button {
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  color: var(--text-secondary);
  cursor: pointer;
  width: 34px;
  height: 34px;
  border-radius: var(--radius-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all var(--transition-fast);
}

.settings-button:hover {
  background-color: var(--bg-surface-3);
  border-color: var(--border-default);
  color: var(--text-primary);
}

.settings-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  padding: 8px;
  z-index: 15;
  box-shadow: var(--shadow-md);
}

.clear-cache-button {
  background-color: var(--danger-soft);
  color: var(--danger);
  border: 1px solid rgba(239, 68, 68, 0.3);
  padding: 7px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  transition: all var(--transition-fast);
}

.clear-cache-button:hover {
  background-color: var(--danger);
  color: #fff;
}

.chart-loading,
.chart-error,
.chart-empty {
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
  padding: 44px 0;
}

.chart-error {
  color: var(--danger);
}

.chart-container-with-legend {
  position: relative;
}

.chart-wrapper {
  position: relative;
  user-select: none;
}

svg {
  display: block;
}

.grid-line {
  stroke: rgba(255, 255, 255, 0.06);
  stroke-width: 1;
  stroke-dasharray: 3, 3;
}

.grid-line.vertical {
  stroke: rgba(255, 255, 255, 0.035);
  stroke-dasharray: none;
}

.axis-label {
  font-family: var(--font-mono);
  font-size: 10.5px;
  fill: #667085;
}

.tooltip-line {
  stroke: var(--accent);
  stroke-width: 1;
  stroke-dasharray: 4, 4;
  opacity: 0.7;
}

.chart-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.action-button {
  padding: 7px 14px;
  border: 1px solid var(--border-default);
  background-color: var(--bg-surface-2);
  color: var(--text-secondary);
  border-radius: var(--radius-md);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.action-button:hover:not(:disabled) {
  background-color: var(--bg-surface-3);
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.action-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.volume-bar {
  fill: var(--info);
  opacity: 0.55;
  transition: opacity var(--transition-fast);
  cursor: pointer;
}

.volume-bar:hover {
  opacity: 0.95;
}

.artifact-ptn-bar {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 4px 8px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.ptn-bar-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  margin-right: 2px;
}

.ptn-dropdown {
  position: relative;
}

.ptn-dropdown-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  min-width: 52px;
  padding: 3px 7px;
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: var(--text-primary);
  background-color: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.ptn-dropdown-trigger:hover,
.ptn-dropdown-trigger.open {
  border-color: var(--accent-border);
  background-color: var(--bg-surface-3);
}

.ptn-dropdown-chevron {
  color: var(--text-muted);
  transition: transform var(--transition-fast), color var(--transition-fast);
}

.ptn-dropdown-trigger.open .ptn-dropdown-chevron {
  transform: rotate(180deg);
  color: var(--accent);
}

.ptn-dropdown-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 30;
  min-width: 64px;
  max-height: 220px;
  overflow-y: auto;
  padding: 4px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.ptn-dropdown-option {
  width: 100%;
  padding: 5px 8px;
  text-align: left;
  font-size: 12px;
  font-family: var(--font-mono);
  color: var(--text-secondary);
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.ptn-dropdown-option:hover {
  background-color: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
}

.ptn-dropdown-option.active {
  background-color: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}

.ptn-sep {
  color: var(--text-muted);
  font-size: 12px;
}

.ptn-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.ptn-preset-btn {
  padding: 3px 7px;
  font-size: 11px;
  font-family: var(--font-mono);
  color: var(--text-secondary);
  background-color: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.ptn-preset-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.ptn-preset-btn.active {
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
  font-weight: 600;
}
</style>