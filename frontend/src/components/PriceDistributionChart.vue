<template>
  <div class="distribution-chart-container">
    <div v-if="isLoading" class="chart-message">Анализ лотов...</div>
    <div v-else-if="!lots || lots.length === 0" class="chart-message">Нет лотов для построения графика.</div>
    <div v-else-if="chartData.length === 0" class="chart-message">Недостаточно данных для анализа распределения.</div>
    <div v-else class="chart-wrapper" ref="chartWrapperRef">
      <svg :width="width" :height="height" @mouseleave="onMouseLeave">
        <!-- Axes and Grid Lines -->
        <g class="grid-lines">
          <g v-for="tick in yAxisTicks" :key="`y-grid-${tick.value}`">
            <line :x1="padding.left" :y1="tick.y" :x2="width - padding.right" :y2="tick.y"></line>
          </g>
        </g>

        <!-- Bars -->
        <g class="bars">
          <rect v-for="(bar, index) in bars" :key="`bar-${index}`" :x="bar.x" :y="bar.y" :width="bar.width"
            :height="bar.height" class="bar" @mousemove="onMouseMove(bar, $event)" />
        </g>

        <!-- Axes Lines -->
        <g class="axes">
          <line :x1="padding.left" :y1="padding.top" :x2="padding.left" :y2="height - padding.bottom"
            class="axis-line"></line>
          <line :x1="padding.left" :y1="height - padding.bottom" :x2="width - padding.right"
            :y2="height - padding.bottom" class="axis-line"></line>
        </g>

        <!-- Labels -->
        <g class="labels y-labels">
          <text v-for="tick in yAxisTicks" :key="`y-label-${tick.value}`" :x="padding.left - 8" :y="tick.y">{{
            formatPrice(tick.value) }}</text>
        </g>
        <g class="labels x-labels">
          <text v-for="tick in xAxisTicks" :key="`x-label-${tick.label}`" :x="tick.x" :y="height - padding.bottom + 15">
            {{ tick.label }} шт.</text>
        </g>
      </svg>
      <div v-if="tooltip.visible" class="chart-tooltip" :style="{ top: tooltip.top, left: tooltip.left }">
        <p><strong>Лот по:</strong> {{ tooltip.data.quantity }} шт. ({{ tooltip.data.count }} предл.)</p>
        <p><strong>Цена за ед.:</strong> от {{ formatPrice(tooltip.data.minPrice) }} до {{ formatPrice(tooltip.data.maxPrice) }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, defineProps, onMounted, onUnmounted, reactive } from 'vue';
import type { AuctionLot } from '../types/stalcraft';

const props = defineProps<{
  lots: AuctionLot[];
}>();

const isLoading = ref(false);
const width = ref(500);
const height = ref(220);
const padding = { top: 10, right: 20, bottom: 30, left: 60 };

const chartWrapperRef = ref<HTMLDivElement | null>(null);

const tooltip = reactive({
  visible: false,
  top: '0px',
  left: '0px',
  data: { quantity: 0, minPrice: 0, maxPrice: 0, count: 0 }
});

const onMouseMove = (barData: any, event: MouseEvent) => {
  if (!chartWrapperRef.value) return;
  const chartRect = chartWrapperRef.value.getBoundingClientRect();
  tooltip.visible = true;
  tooltip.top = (event.clientY - chartRect.top) + 15 + 'px';
  tooltip.left = (event.clientX - chartRect.left) + 15 + 'px';
  tooltip.data = barData.data;
};

const onMouseLeave = () => {
  tooltip.visible = false;
};

const chartData = computed(() => {
  const validLots = props.lots
    .filter(l => l.buyoutPrice != null && l.buyoutPrice > 0 && l.amount > 0)
    .map(l => ({ ...l, pricePerUnit: l.buyoutPrice! / l.amount }));

  if (validLots.length < 1) return [];

  const lotsByAmount = new Map<number, { prices: number[], count: number }>();
  validLots.forEach(lot => {
    if (!lotsByAmount.has(lot.amount)) {
      lotsByAmount.set(lot.amount, { prices: [], count: 0 });
    }
    const group = lotsByAmount.get(lot.amount)!;
    group.prices.push(lot.pricePerUnit);
    group.count++;
  });
  
  const sortedAmounts = Array.from(lotsByAmount.entries())
    .sort(([, a], [, b]) => b.count - a.count)
    .slice(0, 7)
    .map(([amount]) => amount)
    .sort((a, b) => a - b); 

  const results: { quantity: number; minPrice: number; maxPrice: number; count: number }[] = [];
  sortedAmounts.forEach(amount => {
    const group = lotsByAmount.get(amount)!;
    const minPrice = Math.min(...group.prices);
    const maxPrice = Math.max(...group.prices);
    results.push({
      quantity: amount,
      minPrice: minPrice,
      maxPrice: maxPrice,
      count: group.count
    });
  });

  return results;
});


const scales = computed(() => {
  const data = chartData.value;
  if (data.length === 0) {
    return { yScale: () => 0, xScale: () => 0, bandWidth: 0, maxPrice: 0, minPrice: 0 };
  }

  const plotWidth = width.value - padding.left - padding.right;
  const plotHeight = height.value - padding.top - padding.bottom;

  const allPrices = data.flatMap(d => [d.minPrice, d.maxPrice]);
  const minPrice = Math.min(...allPrices);
  const maxPrice = Math.max(...allPrices);
  
  const priceRange = maxPrice - minPrice;
  const pricePadding = priceRange > 0 ? priceRange * 0.1 : maxPrice * 0.2 || 10;

  const finalMaxPrice = maxPrice + pricePadding;
  const finalMinPrice = Math.max(0, minPrice - (priceRange > 0 ? pricePadding : 0) );

  const yScale = (price: number) => height.value - padding.bottom - ((price - finalMinPrice) / (finalMaxPrice - finalMinPrice)) * plotHeight;
  const xScale = (index: number) => padding.left + (index + 0.5) * (plotWidth / data.length);
  const bandWidth = (plotWidth / data.length) * 0.8;

  return { yScale, xScale, bandWidth, maxPrice: finalMaxPrice, minPrice: finalMinPrice };
});

const bars = computed(() => {
  const { yScale, xScale, bandWidth } = scales.value;
  return chartData.value.map((d, i) => ({
    x: xScale(i) - bandWidth / 2,
    y: yScale(d.maxPrice),
    width: bandWidth,
    height: Math.max(2, yScale(d.minPrice) - yScale(d.maxPrice)),
    data: d,
  }));
});

const yAxisTicks = computed(() => {
  const { yScale, maxPrice, minPrice } = scales.value;
  const tickCount = 4;
  const ticks = [];
  const range = maxPrice - minPrice;
  if (range <= 0) return [];
  for (let i = 0; i <= tickCount; i++) {
    const value = minPrice + (range / tickCount) * i;
    ticks.push({ value, y: yScale(value) });
  }
  return ticks;
});

const xAxisTicks = computed(() => {
  const { xScale } = scales.value;
  return chartData.value.map((d, i) => ({
    label: formatQuantity(d.quantity),
    x: xScale(i),
  }));
});

function formatPrice(value: number) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${Math.round(value / 100) / 10}k`;
  return Math.round(value).toString();
}

function formatQuantity(value: number) {
  if (value >= 1000) return `${value / 1000}k`;
  return value.toString();
}

function updateWidth() {
  if (chartWrapperRef.value) {
    width.value = chartWrapperRef.value.clientWidth;
  }
}

onMounted(() => {
  if (chartWrapperRef.value) {
    updateWidth();
    window.addEventListener('resize', updateWidth);
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', updateWidth);
});
</script>

<style scoped>
.distribution-chart-container {
  padding: 15px;
  background-color: #2e2e2e;
}

.chart-message {
  text-align: center;
  color: #aaa;
  padding: 20px;
}

.chart-wrapper {
  position: relative;
  width: 100%;
}

svg {
  display: block;
}

.grid-lines line {
  stroke: #444;
  stroke-width: 1px;
  stroke-dasharray: 2, 2;
}

.axis-line {
  stroke: #666;
  stroke-width: 1.5px;
}

.bar {
  fill: #f2c200;
  opacity: 0.7;
  transition: opacity 0.2s;
  rx: 2;
  ry: 2;
}

.bar:hover {
  opacity: 1;
}

.labels text {
  font-size: 10px;
  fill: #aaa;
  text-anchor: middle;
}

.y-labels text {
  text-anchor: end;
}

.chart-tooltip {
  position: absolute; /* Changed to absolute to be relative to the chart wrapper */
  pointer-events: none;
  background-color: rgba(26, 26, 26, 0.9);
  border: 1px solid #f2c200;
  border-radius: 6px;
  padding: 8px 12px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
  z-index: 100;
  font-size: 12px;
  color: #e0e0e0;
  transform: translate(15px, 15px);
  white-space: nowrap;
}

.chart-tooltip p {
  margin: 0;
  padding: 2px 0;
}

.chart-tooltip strong {
  color: #f2c200;
}
</style>