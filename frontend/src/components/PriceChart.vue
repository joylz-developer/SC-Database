<template>
  <div class="price-chart-container">
    <div class="chart-header">
      <div class="header-main">
        <h3>История покупок</h3>
      </div>
      <div class="header-controls">
         <div v-if="isArtifact" class="aggregation-controls">
            <button 
              v-for="q in Object.keys(artifactQualityMap)" 
              :key="`q-chart-filter-${q}`"
              @click="toggleQualityFilter(Number(q))"
              :class="['aggregation-button', { active: activeQualityFilters.has(Number(q)) }]"
              :style="activeQualityFilters.has(Number(q)) ? { backgroundColor: artifactQualityMap[Number(q)].color, color: '#1a1a1a', borderColor: artifactQualityMap[Number(q)].color } : {}">
              {{ artifactQualityMap[Number(q)].name }}
            </button>
            <button @click="activeQualityFilters.clear()" class="aggregation-button reset" v-if="activeQualityFilters.size > 0">Сбросить</button>
         </div>
        <div class="aggregation-controls">
          <button v-for="btn in aggregationButtons" :key="btn.label" @click="setAggregation(btn.value)"
            :class="{ active: aggregationIntervalMs === btn.value }" class="aggregation-button">
            {{ btn.label }}
          </button>
          <button @click="resetFilters" :class="{ active: aggregationIntervalMs === null }"
            class="aggregation-button reset">
            Сбросить
          </button>
        </div>
        <div class="settings-container">
          <button @click.stop="isSettingsOpen = !isSettingsOpen" class="settings-button" title="Настройки">⚙️</button>
          <div v-if="isSettingsOpen" class="settings-popover" ref="settingsPopoverRef">
            <button @click="clearCache" class="clear-cache-button">Удалить кэш</button>
          </div>
        </div>
      </div>
    </div>
    <div v-if="isLoading && chartData.length === 0" class="chart-loading">Загрузка истории цен...</div>
    <div v-else-if="error" class="chart-error">{{ error }}</div>
    <div v-else-if="!chartData || chartData.length === 0" class="chart-empty">Нет данных о покупках.</div>
    <div v-else class="chart-container-with-legend">
      <div class="chart-wrapper" ref="chartWrapperRef" @mousemove="onMouseMove" @mouseleave="onMouseLeave"
        :style="{ cursor: isPanning ? 'grabbing' : 'grab' }">
        <!-- Price Chart -->
        <svg :width="width" :height="priceChartHeight" @wheel.prevent="onWheel" @mousedown.prevent="onMouseDown">
          <defs>
            <clipPath id="chart-area-clip-price">
              <rect :x="padding.left" :y="padding.top" :width="chartAreaWidth" :height="priceChartAreaHeight"></rect>
            </clipPath>
          </defs>

          <g class="axes-and-grid price-grid">
            <g v-for="tick in yPriceAxisTicks" :key="`y-price-tick-${tick.value}`">
              <line class="grid-line" :x1="padding.left" :y1="tick.y" :x2="width - padding.right" :y2="tick.y" />
              <text :x="padding.left - 8" :y="tick.y" text-anchor="end" alignment-baseline="middle" class="axis-label">{{
                formatPrice(tick.value) }}</text>
            </g>
            <g>
              <g v-for="(tick, index) in xAxisTicks" :key="`x-price-tick-${index}`">
                <line class="grid-line" :x1="tick.x" :y1="padding.top" :x2="tick.x"
                  :y2="priceChartHeight - padding.bottom" />
              </g>
            </g>
            <line :x1="padding.left" :y1="padding.top" :x2="padding.left" :y2="priceChartHeight - padding.bottom"
              stroke="#555" />
            <line :x1="padding.left" :y1="priceChartHeight - padding.bottom" :x2="width - padding.right"
              :y2="priceChartHeight - padding.bottom" stroke="#555" />
          </g>

          <g clip-path="url(#chart-area-clip-price)">
             <g v-for="(qualityData, quality) in pathDataByQuality" :key="`path-group-${quality}`">
              <path :d="qualityData.path" :stroke="qualityData.color" stroke-width="2" fill="none" />
              <g v-if="aggregationIntervalMs === null">
                  <circle v-for="(point, index) in qualityData.points" :key="`circle-${quality}-${index}`" 
                    :cx="point.x" :cy="point.y" r="3"
                    :fill="`${getArtifactQualityColor(point.original.additional?.qlt, 0.4)}`"
                    :stroke="`${getArtifactQualityColor(point.original.additional?.qlt)}`"
                    stroke-width="1.5" />
              </g>
            </g>
          </g>

          <g>
            <line v-if="tooltip.visible" class="tooltip-line" :x1="tooltip.svgX" :y1="padding.top" :x2="tooltip.svgX"
              :y2="priceChartHeight - padding.bottom" />
            <circle v-if="tooltip.visible" class="tooltip-circle" :cx="tooltip.svgX" :cy="tooltip.svgY" r="5"
              :fill="tooltip.color || '#1a1a1a'" :stroke="tooltip.strokeColor || '#f2c200'" stroke-width="2" />
          </g>
        </svg>

        <!-- Volume Chart -->
        <svg :width="width" :height="volumeChartHeight" @wheel.prevent="onWheel" @mousedown.prevent="onMouseDown"
          style="margin-top: -1px;">
          <defs>
            <clipPath id="chart-area-clip-volume">
              <rect :x="padding.left" :y="padding.top" :width="chartAreaWidth" :height="volumeChartAreaHeight"></rect>
            </clipPath>
          </defs>

          <g class="axes-and-grid volume-grid">
            <g v-for="tick in yVolumeAxisTicks" :key="`y-volume-tick-${tick.value}`">
              <line class="grid-line" :x1="padding.left" :y1="tick.y" :x2="width - padding.right" :y2="tick.y" />
              <text :x="padding.left - 8" :y="tick.y" text-anchor="end" alignment-baseline="middle" class="axis-label">{{
                formatAmount(tick.value) }}</text>
            </g>
            <g>
              <g v-for="(tick, index) in xAxisTicks" :key="`x-volume-tick-${index}`">
                <line class="grid-line" :x1="tick.x" :y1="padding.top" :x2="tick.x"
                  :y2="volumeChartHeight - padding.bottom" />
                <text :x="tick.x" :y="volumeChartHeight - padding.bottom + 15" text-anchor="middle" class="axis-label">
                  <tspan v-for="(line, lineIndex) in tick.label" :key="lineIndex" :x="tick.x" :dy="lineIndex === 0 ? 0 : '1.2em'">
                    {{ line }}
                  </tspan>
                </text>
              </g>
            </g>
            <line :x1="padding.left" :y1="padding.top" :x2="padding.left" :y2="volumeChartHeight - padding.bottom"
              stroke="#555" />
            <line :x1="padding.left" :y1="volumeChartHeight - padding.bottom" :x2="width - padding.right"
              :y2="volumeChartHeight - padding.bottom" stroke="#555" />
          </g>

          <g clip-path="url(#chart-area-clip-volume)">
            <rect v-for="(bar, index) in volumeBars" :key="`bar-${index}`" 
                  :x="bar.x" :y="bar.y" :width="bar.width" :height="bar.height" 
                  class="volume-bar" @click="openTransactionModal(bar.original)" />
          </g>

          <g>
            <line v-if="tooltip.visible" class="tooltip-line" :x1="tooltip.svgX" :y1="padding.top" :x2="tooltip.svgX"
              :y2="volumeChartHeight - padding.bottom" />
          </g>
        </svg>

        <ChartTooltip :visible="tooltip.visible" :top="tooltip.top" :left="tooltip.left" :data="tooltip.data" />
      </div>
    </div>
    <div class="chart-actions">
      <button @click="refreshHistory" class="action-button" :disabled="isLoading">Обновить</button>
      <button v-if="canLoadMore" @click="loadMoreHistory" class="action-button" :disabled="isLoading">
        {{ isLoading ? 'Загрузка...' : 'Загрузить еще' }}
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

const isLoading = ref(true);
const error = ref<string | null>(null);
const chartData = ref<PriceHistoryEntry[]>([]);
const chartWrapperRef = ref<HTMLDivElement | null>(null);
const aggregationIntervalMs = ref<number | null>(null);

const width = ref(500);
const priceChartHeight = ref(250);
const volumeChartHeight = ref(150);
const padding = { top: 20, right: 20, bottom: 40, left: 60 };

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

const chartAreaWidth = computed(() => width.value - padding.left - padding.right);
const priceChartAreaHeight = computed(() => priceChartHeight.value - padding.top - padding.bottom);
const volumeChartAreaHeight = computed(() => volumeChartHeight.value - padding.top - padding.bottom);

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
};

onMounted(async () => {
  await loadInitialHistory();
  await nextTick();
  updateWidth();
  window.addEventListener('resize', updateWidth);
  document.addEventListener('click', handleClickOutside);
});

onUnmounted(() => {
  window.removeEventListener('resize', updateWidth);
  window.removeEventListener('mousemove', onMouseMovePan);
  window.removeEventListener('mouseup', onMouseUp);
  document.removeEventListener('click', handleClickOutside);
});

watch(() => props.itemId, loadInitialHistory);

function getArtifactQualityColor(qlt: number | null | undefined, opacity = 1): string {
  const q = qlt ?? -1;
  const color = artifactQualityMap[q]?.color || '#888888';
  if (opacity === 1) return color;
  const hex = color.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

const filteredChartData = computed(() => {
    if (!props.isArtifact || activeQualityFilters.value.size === 0) {
        return chartData.value;
    }
    return chartData.value.filter(d => activeQualityFilters.value.has(d.additional?.qlt ?? -1));
});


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


const processedData = computed(() => {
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

const scales = computed(() => {
  const data = processedData.value;
  if (data.length === 0) return { xScale: () => 0, yScalePrice: () => 0, yScaleVolume: () => 0 };

  const minD = viewDomain.minDate ?? fullDomain.value.min ?? 0;
  const maxD = viewDomain.maxDate ?? fullDomain.value.max ?? 1;
  const dateRange = maxD - minD || 1;
  const xScale = (date: number) => padding.left + ((date - minD) / dateRange) * chartAreaWidth.value;

  const visiblePoints = data.filter(d => d.time >= minD && d.time <= maxD);
  const prices = visiblePoints.map(d => d.price);
  const amounts = visiblePoints.map(d => d.amount);

  const minPrice = Math.min(0, ...prices);
  const maxPrice = Math.max(...prices);
  const priceRange = maxPrice - minPrice || 1;

  const minVolume = 0;
  const maxVolume = Math.max(...amounts);
  const volumeRange = maxVolume - minVolume || 1;

  const yScalePrice = (price: number) => priceChartHeight.value - padding.bottom - ((price - minPrice) / priceRange) * priceChartAreaHeight.value;
  const yScaleVolume = (amount: number) => volumeChartHeight.value - padding.bottom - ((amount - minVolume) / volumeRange) * volumeChartAreaHeight.value;

  return { xScale, yScalePrice, yScaleVolume, minPrice, maxPrice, minVolume, maxVolume };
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

const yVolumeAxisTicks = computed(() => {
  const { minVolume, maxVolume, yScaleVolume } = scales.value;
  if (minVolume === undefined || maxVolume === undefined) return [];
  const ticks = [];
  for (let i = 0; i <= 3; i++) {
    const value = minVolume + (i / 3) * (maxVolume - minVolume);
    ticks.push({ value, y: yScaleVolume(value) });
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
    const paths: Record<string, { path: string, color: string, points: any[] }> = {};
    for (const quality in dataByQuality.value) {
        const points = dataByQuality.value[quality].map(d => ({
            x: xScale(d.time),
            y: yScalePrice(d.price),
            original: d
        }));
        if (points.length > 0) {
            const path = points.map((p, i) => (i === 0 ? 'M' : 'L') + ` ${p.x},${p.y}`).join(' ');
            paths[quality] = {
                path: path,
                color: getArtifactQualityColor(Number(quality)),
                points: points
            };
        }
    }
    return paths;
});


const volumeBars = computed(() => {
  if (!aggregationIntervalMs.value) return [];
  const { xScale, yScaleVolume } = scales.value;
  const barWidth = chartAreaWidth.value / (aggregatedData.value.length || 1) * 0.8;
  return aggregatedData.value.map(d => ({
    x: xScale(d.time) - barWidth / 2,
    y: yScaleVolume(d.amount),
    width: barWidth,
    height: volumeChartHeight.value - padding.bottom - yScaleVolume(d.amount),
    original: d
  }));
});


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
  background-color: #252525;
  padding: 20px;
  border-radius: 8px;
  border: 1px solid #333;
}

.chart-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 15px;
  margin-bottom: 20px;
}

.header-main h3 {
  margin: 0;
  color: #f2c200;
  font-size: 1.2em;
}

.header-controls {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
  margin-left: auto;
}

.settings-container {
  position: relative;
}

.settings-button {
  background: none;
  border: 1px solid #555;
  color: #ccc;
  cursor: pointer;
  padding: 6px 10px;
  border-radius: 5px;
  font-size: 1.2em;
  line-height: 1;
  transition: all 0.2s ease;
}

.settings-button:hover {
  background-color: #4a4a4a;
  border-color: #777;
  color: #fff;
}

.settings-popover {
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 5px;
  background-color: #333;
  border: 1px solid #555;
  border-radius: 5px;
  padding: 10px;
  z-index: 10;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.3);
}

.clear-cache-button {
  background-color: #a13a3a;
  color: white;
  border: 1px solid #c82333;
  padding: 8px 12px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.9em;
  white-space: nowrap;
  transition: background-color 0.2s;
}

.clear-cache-button:hover {
  background-color: #c82333;
}

.chart-loading,
.chart-error,
.chart-empty {
  text-align: center;
  color: #aaa;
  padding: 40px 0;
}

.chart-error {
  color: #ff6b6b;
}

.chart-container-with-legend {
  position: relative;
}

.chart-wrapper {
  position: relative;
}

svg {
  display: block;
}

.grid-line {
  stroke: #444;
  stroke-width: 1;
}

.axis-label {
  font-size: 11px;
  fill: #aaa;
}

.tooltip-line {
  stroke: #f2c200;
  stroke-width: 1;
  stroke-dasharray: 4, 4;
}

.chart-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 15px;
}

.action-button {
  padding: 8px 15px;
  border: 1px solid #555;
  background-color: #383838;
  color: #ccc;
  border-radius: 5px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.action-button:hover:not(:disabled) {
  background-color: #4a4a4a;
  border-color: #777;
  color: #fff;
}

.action-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.volume-bar {
  fill: #42a5f5;
  opacity: 0.7;
  transition: opacity 0.2s ease-in-out;
  cursor: pointer;
}
.volume-bar:hover {
  opacity: 1;
}
</style>