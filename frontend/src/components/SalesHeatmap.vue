<template>
  <section v-if="entries.length > 0" class="sales-heatmap-card">
    <div class="hm-header">
      <div class="hm-title-group">
        <h3>Объём продаж по времени</h3>
        <div class="hm-subtitle">
          Ярче клетка — больше объём · нажмите на неделю для сворачивания, на клетку — для сделок
        </div>
      </div>

      <div class="hm-controls">
        <div class="aggregation-controls" role="tablist" aria-label="Метрика карты">
          <button
            @click="metric = 'amount'"
            :class="['aggregation-button', { active: metric === 'amount' }]"
          >
            Шт.
          </button>
          <button
            @click="metric = 'revenue'"
            :class="['aggregation-button', { active: metric === 'revenue' }]"
          >
            Сумма ₽
          </button>
        </div>

        <div class="aggregation-controls" role="tablist" aria-label="Интервал тепловой карты">
          <button
            v-for="opt in intervalOptions"
            :key="opt.label"
            @click="selectedIntervalMin = opt.minutes"
            :class="['aggregation-button', { active: selectedIntervalMin === opt.minutes }]"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>
    </div>

    <!-- Single horizontally synced & vertically bounded viewport -->
    <div class="hm-scroll-outer" @scroll.passive="hideTooltip">
      <div class="hm-scroll-x" :style="scrollInnerStyle">
        <!-- Sticky Top Time Header -->
        <div class="hm-row-layout hm-time-header-row">
          <div class="hm-left-col hm-time-corner">Время</div>
          <div class="hm-grid-col hm-time-row" :style="rowGridStyle">
            <div v-for="(col, cIdx) in timeColumns" :key="`th-${cIdx}`" class="hm-time-label">
              <span v-if="col.showLabel">{{ col.shortLabel }}</span>
            </div>
          </div>
          <div class="hm-right-col hm-totals-header">Итого</div>
        </div>

        <!-- Week blocks -->
        <div
          v-for="week in weekBlocks"
          :key="week.key"
          class="hm-week-block"
        >
          <!-- Weekly hourly sum row (always visible, click left label to toggle days) -->
          <div class="hm-row-layout hm-week-sum-row">
            <button
              type="button"
              class="hm-left-col hm-week-toggle"
              @click="toggleWeek(week.key)"
              :title="isWeekCollapsed(week.key) ? 'Показать дни недели' : 'Свернуть дни недели'"
            >
              <svg
                :class="['wk-chevron', { collapsed: isWeekCollapsed(week.key) }]"
                width="11" height="11" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
              <span class="wk-sum-label">{{ week.shortRange }}</span>
            </button>

            <div class="hm-grid-col hm-cells-row" :style="rowGridStyle">
              <div
                v-for="sumCell in week.hourlyTotals"
                :key="`ws-${week.key}-${sumCell.colIndex}`"
                :class="['hm-sum-cell', { 'has-data': sumCell.count > 0, peak: sumCell.isPeak }]"
                :style="{ height: sumCellHeightPx, backgroundColor: sumCell.bgColor }"
                @mouseenter="sumCell.count > 0 ? showTooltip($event, sumCell.hoverInfo, false) : hideTooltip()"
                @mouseleave="hideTooltip"
              >
                <span v-if="showInlineNumbers && sumCell.count > 0" :class="['hm-sum-val', { dark: sumCell.isDarkText }]">
                  {{ formatCompact(metric === 'revenue' ? sumCell.totalPrice : sumCell.amount) }}
                </span>
              </div>
            </div>

            <div class="hm-right-col hm-week-total">
              {{ week.weekTotal > 0 ? formatCompact(week.weekTotal) + (metric === 'revenue' ? ' ₽' : '') : '—' }}
            </div>
          </div>

          <!-- Daily rows for this week -->
          <template v-if="!isWeekCollapsed(week.key)">
            <div
              v-for="row in week.days"
              :key="`row-${row.key}`"
              class="hm-row-layout hm-day-row"
            >
              <div class="hm-left-col hm-day-label" :style="{ height: cellSizePx }">
                <span class="day-short">{{ row.dayShort }}</span>
                <span class="day-date">{{ row.dateShort }}</span>
              </div>

              <div class="hm-grid-col hm-cells-row" :style="rowGridStyle">
                <button
                  v-for="cell in row.cells"
                  :key="`c-${row.key}-${cell.colIndex}`"
                  type="button"
                  :class="['hm-cell', { clickable: cell.count > 0, peak: cell.isPeak, 'light-text': cell.isDarkText }]"
                  :style="getCellStyle(cell)"
                  :aria-label="`${row.longLabel} ${cell.timeLabel}: ${cell.amount} шт., ${formatAmount(cell.totalPrice)} ₽, ${cell.count} сделок`"
                  @mouseenter="cell.count > 0 ? showTooltip($event, cell.hoverInfo, true) : hideTooltip()"
                  @mouseleave="hideTooltip"
                  @focus="cell.count > 0 && showTooltip($event, cell.hoverInfo, true)"
                  @blur="hideTooltip"
                  @click="cell.count > 0 && openCellModal(cell)"
                >
                  <span v-if="showInlineNumbers && cell.count > 0" class="hm-cell-val">
                    {{ formatCompact(metric === 'revenue' ? cell.totalPrice : cell.amount) }}
                  </span>
                </button>
              </div>

              <div class="hm-right-col hm-day-total" :style="{ height: cellSizePx }">
                <span :class="{ empty: row.dayTotal === 0 }">
                  {{ row.dayTotal > 0 ? formatCompact(row.dayTotal) + (metric === 'revenue' ? ' ₽' : '') : '—' }}
                </span>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>

    <footer class="hm-footer">
      <div class="hm-stats">
        <span class="hm-stat-chip">
          Недель: <b>{{ weekBlocks.length }}</b> · Дней: <b>{{ loadedDaysCount }}</b>
        </span>
        <span class="hm-stat-chip">
          Всего: <b>{{ formatAmount(summaryStats.totalAmount) }} шт.</b> · на <b>{{ formatAmount(summaryStats.totalRevenue) }} ₽</b> · {{ summaryStats.totalDeals }} {{ pluralDeals(summaryStats.totalDeals) }}
        </span>
        <span v-if="summaryStats.peak" class="hm-stat-chip peak">
          Пик: <b>{{ summaryStats.peak.rowShortLabel }} {{ summaryStats.peak.timeLabel }}</b>
          ({{ metric === 'revenue' ? `${formatAmount(summaryStats.peak.totalPrice)} ₽` : `${formatAmount(summaryStats.peak.amount)} шт.` }})
        </span>
        <button
          v-if="canLoadMore"
          type="button"
          class="hm-load-more-btn"
          :disabled="isLoading"
          @click="emit('loadMore')"
        >
          {{ isLoading ? 'Загрузка…' : 'Ещё историю +' }}
        </button>
      </div>

      <div class="hm-legend">
        <span class="legend-num">0</span>
        <div class="legend-gradient-bar" aria-hidden="true"></div>
        <span class="legend-num">
          {{ formatCompact(scaleCap) }}{{ metric === 'revenue' ? ' ₽' : ' шт.' }}
        </span>
      </div>
    </footer>

    <Teleport to="body">
      <div
        v-if="hoveredInfo"
        ref="tooltipEl"
        class="hm-floating-tooltip"
        :class="tooltipPlacement"
        :style="tooltipStyle"
        role="tooltip"
      >
        <div class="hm-tt-title">{{ hoveredInfo.title }}</div>
        <div class="hm-tt-grid">
          <div class="hm-tt-row">
            <span class="hm-tt-label">Количество</span>
            <span class="hm-tt-value">{{ formatAmount(hoveredInfo.amount) }} шт.</span>
          </div>
          <div class="hm-tt-row">
            <span class="hm-tt-label">Сумма</span>
            <span class="hm-tt-value rub">{{ formatAmount(hoveredInfo.totalPrice) }} ₽</span>
          </div>
          <div class="hm-tt-row">
            <span class="hm-tt-label">Сделок</span>
            <span class="hm-tt-value">{{ hoveredInfo.count }} {{ pluralDeals(hoveredInfo.count) }}</span>
          </div>
          <div v-if="hoveredInfo.avgPrice !== null" class="hm-tt-row">
            <span class="hm-tt-label">Средняя цена</span>
            <span class="hm-tt-value">{{ formatPrice(hoveredInfo.avgPrice) }} ₽/шт.</span>
          </div>
        </div>
        <div v-if="tooltipIsClickable" class="hm-tt-hint">Нажмите, чтобы открыть сделки</div>
      </div>
    </Teleport>

    <TransactionModal
      :visible="isModalVisible"
      :transactions="selectedTransactions"
      :title="modalTitle"
      @close="isModalVisible = false"
    />
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import type { PriceHistoryEntry } from '../types/stalcraft';
import TransactionModal from './TransactionModal.vue';

interface HoverInfo {
  title: string;
  amount: number;
  totalPrice: number;
  count: number;
  avgPrice: number | null;
}

interface HeatmapCell {
  rowKey: string;
  rowShortLabel: string;
  rowLongLabel: string;
  colIndex: number;
  timeLabel: string;
  amount: number;
  totalPrice: number;
  count: number;
  avgPrice: number | null;
  intensity: number;
  isDarkText: boolean;
  isPeak: boolean;
  hoverInfo: HoverInfo;
  transactions: PriceHistoryEntry[];
}

interface WeekSumCell {
  colIndex: number;
  amount: number;
  totalPrice: number;
  count: number;
  bgColor: string;
  isDarkText: boolean;
  isPeak: boolean;
  hoverInfo: HoverInfo;
}

interface HeatmapRow {
  key: string;
  dayShort: string;
  dateShort: string;
  longLabel: string;
  shortLabel: string;
  dayTotal: number;
  cells: HeatmapCell[];
}

interface WeekBlock {
  key: string;
  startMs: number;
  shortRange: string;
  weekTotal: number;
  hourlyTotals: WeekSumCell[];
  days: HeatmapRow[];
}

const DEFAULT_EXPANDED_WEEKS = 2;

const props = defineProps<{
  entries: PriceHistoryEntry[];
  canLoadMore?: boolean;
  isLoading?: boolean;
}>();

const emit = defineEmits<{
  (e: 'loadMore'): void;
}>();

const intervalOptions = [
  { label: '15м', minutes: 15 },
  { label: '30м', minutes: 30 },
  { label: '1ч', minutes: 60 },
];

const metric = ref<'amount' | 'revenue'>('amount');
const selectedIntervalMin = ref(60);
const hoveredInfo = ref<HoverInfo | null>(null);
const tooltipEl = ref<HTMLElement | null>(null);
const tooltipIsClickable = ref(false);
const tooltipPlacement = ref<'right' | 'left' | 'top' | 'bottom'>('right');
const tooltipReady = ref(false);
const tooltipCoords = ref({ left: 0, top: 0 });
const tooltipStyle = computed(() => ({
  left: `${tooltipCoords.value.left}px`,
  top: `${tooltipCoords.value.top}px`,
  visibility: tooltipReady.value ? ('visible' as const) : ('hidden' as const),
}));

const TOOLTIP_MARGIN = 10;
const TOOLTIP_GAP = 14;

const positionTooltip = (target: HTMLElement) => {
  const tt = tooltipEl.value;
  if (!tt) return;

  const rect = target.getBoundingClientRect();
  const ttWidth = tt.offsetWidth;
  const ttHeight = tt.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const spaceRight = vw - rect.right - TOOLTIP_MARGIN;
  const spaceLeft = rect.left - TOOLTIP_MARGIN;
  const spaceTop = rect.top - TOOLTIP_MARGIN;

  let left = 0;
  let top = 0;

  if (spaceRight >= ttWidth + TOOLTIP_GAP) {
    // Prefer right side of the cell so we never cover the hovered cell or row above/below
    tooltipPlacement.value = 'right';
    left = rect.right + TOOLTIP_GAP;
    top = rect.top + rect.height / 2 - ttHeight / 2;
    top = Math.max(TOOLTIP_MARGIN, Math.min(vh - ttHeight - TOOLTIP_MARGIN, top));
  } else if (spaceLeft >= ttWidth + TOOLTIP_GAP) {
    tooltipPlacement.value = 'left';
    left = rect.left - ttWidth - TOOLTIP_GAP;
    top = rect.top + rect.height / 2 - ttHeight / 2;
    top = Math.max(TOOLTIP_MARGIN, Math.min(vh - ttHeight - TOOLTIP_MARGIN, top));
  } else if (spaceTop >= ttHeight + TOOLTIP_GAP) {
    tooltipPlacement.value = 'top';
    top = rect.top - ttHeight - TOOLTIP_GAP;
    left = rect.left + rect.width / 2 - ttWidth / 2;
    left = Math.max(TOOLTIP_MARGIN, Math.min(vw - ttWidth - TOOLTIP_MARGIN, left));
  } else {
    tooltipPlacement.value = 'bottom';
    top = rect.bottom + TOOLTIP_GAP;
    left = rect.left + rect.width / 2 - ttWidth / 2;
    left = Math.max(TOOLTIP_MARGIN, Math.min(vw - ttWidth - TOOLTIP_MARGIN, left));
  }

  tooltipCoords.value = { left: Math.round(left), top: Math.round(top) };
  tooltipReady.value = true;
};

let tooltipSeq = 0;

const showTooltip = (event: MouseEvent | FocusEvent, info: HoverInfo, clickable: boolean) => {
  const target = event.currentTarget as HTMLElement | null;
  const seq = ++tooltipSeq;
  tooltipReady.value = false;
  hoveredInfo.value = info;
  tooltipIsClickable.value = clickable;
  if (!target) return;
  nextTick(() => {
    if (seq === tooltipSeq && hoveredInfo.value) {
      positionTooltip(target);
    }
  });
};

const hideTooltip = () => {
  tooltipSeq++;
  hoveredInfo.value = null;
  tooltipReady.value = false;
};

onMounted(() => {
  window.addEventListener('scroll', hideTooltip, true);
  window.addEventListener('resize', hideTooltip);
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', hideTooltip, true);
  window.removeEventListener('resize', hideTooltip);
});

const collapsedWeeks = ref<Set<string>>(new Set());
const initializedWeeks = ref<Set<string>>(new Set());

const isModalVisible = ref(false);
const selectedTransactions = ref<PriceHistoryEntry[]>([]);
const modalTitle = ref('');

const WEEKDAYS = [
  { shortName: 'Пн', fullName: 'Понедельник' },
  { shortName: 'Вт', fullName: 'Вторник' },
  { shortName: 'Ср', fullName: 'Среда' },
  { shortName: 'Чт', fullName: 'Четверг' },
  { shortName: 'Пт', fullName: 'Пятница' },
  { shortName: 'Сб', fullName: 'Суббота' },
  { shortName: 'Вс', fullName: 'Воскресенье' },
];

// Monotonic dark -> deep bronze -> ochre -> amber -> luminous gold
const HEAT_STOPS: [number, number, number][] = [
  [26, 31, 42],
  [74, 58, 22],
  [138, 102, 18],
  [208, 152, 16],
  [248, 208, 66],
];

const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);

const intensityToColor = (t: number, emptyColor = '#141923'): string => {
  if (t <= 0) return emptyColor;
  const clamped = Math.max(0.08, Math.min(1, t));
  const scaled = clamped * (HEAT_STOPS.length - 1);
  const idx = Math.min(HEAT_STOPS.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const c0 = HEAT_STOPS[idx];
  const c1 = HEAT_STOPS[idx + 1];
  return `rgb(${lerp(c0[0], c1[0], localT)}, ${lerp(c0[1], c1[1], localT)}, ${lerp(c0[2], c1[2], localT)})`;
};

const pad2 = (n: number) => n.toString().padStart(2, '0');
const toDateKey = (dt: Date): string => `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
const formatShortDate = (dt: Date): string => `${pad2(dt.getDate())}.${pad2(dt.getMonth() + 1)}`;
const formatLongDate = (dt: Date): string => {
  const dayIdx = (dt.getDay() + 6) % 7;
  return `${WEEKDAYS[dayIdx].fullName}, ${pad2(dt.getDate())}.${pad2(dt.getMonth() + 1)}.${dt.getFullYear().toString().slice(-2)}`;
};
const formatMinutes = (totalMinutes: number): string => {
  const m = totalMinutes % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
};
const getWeekStart = (dt: Date): Date => {
  const d = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

const colCount = computed(() => Math.floor(1440 / selectedIntervalMin.value));
const showInlineNumbers = computed(() => selectedIntervalMin.value === 60);

const cellSize = computed(() => {
  if (selectedIntervalMin.value <= 15) return 18;
  if (selectedIntervalMin.value <= 30) return 22;
  return 27;
});

const sumCellHeightPx = computed(() => (selectedIntervalMin.value === 60 ? '22px' : '16px'));

const cellGap = computed(() => (selectedIntervalMin.value <= 15 ? 3 : 4));
const isScrollable = computed(() => colCount.value > 24);
const cellSizePx = computed(() => `${cellSize.value}px`);

const scrollInnerStyle = computed(() => {
  if (!isScrollable.value) return { width: '100%' };
  // left col (96px) + right col (66px) + gaps (~20px) + grid
  const gridW = colCount.value * cellSize.value + (colCount.value - 1) * cellGap.value;
  return { minWidth: `${gridW + 186}px` };
});

const rowGridStyle = computed(() => {
  if (!isScrollable.value) {
    return {
      gridTemplateColumns: `repeat(${colCount.value}, minmax(0, 1fr))`,
      gap: `${cellGap.value}px`,
    };
  }
  return {
    gridTemplateColumns: `repeat(${colCount.value}, ${cellSize.value}px)`,
    gap: `${cellGap.value}px`,
  };
});

const getCellStyle = (cell: HeatmapCell) => ({
  height: `${cellSize.value}px`,
  backgroundColor: intensityToColor(cell.intensity),
});

const timeColumns = computed(() => {
  const interval = selectedIntervalMin.value;
  const count = colCount.value;
  const labelEveryMin = interval <= 15 ? 60 : 120;

  return Array.from({ length: count }, (_, idx) => {
    const startMin = idx * interval;
    const endMin = startMin + interval;
    const showLabel = startMin % labelEveryMin === 0;
    return {
      index: idx,
      startMin,
      endMin,
      showLabel,
      shortLabel: formatMinutes(startMin),
      fullLabel: `${formatMinutes(startMin)} – ${endMin === 1440 ? '24:00' : formatMinutes(endMin)}`,
    };
  });
});

const calendarDays = computed(() => {
  if (props.entries.length === 0) return [] as { key: string; date: Date; dayIdx: number; weekKey: string; weekStart: Date }[];
  let minDayMs = Infinity;
  let maxDayMs = -Infinity;

  for (const entry of props.entries) {
    const dt = new Date(entry.time);
    if (isNaN(dt.getTime())) continue;
    const dayStart = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
    if (dayStart < minDayMs) minDayMs = dayStart;
    if (dayStart > maxDayMs) maxDayMs = dayStart;
  }

  if (!Number.isFinite(minDayMs) || !Number.isFinite(maxDayMs)) return [];

  const result: { key: string; date: Date; dayIdx: number; weekKey: string; weekStart: Date }[] = [];
  const cursor = new Date(maxDayMs);
  let safety = 0;
  while (cursor.getTime() >= minDayMs && safety < 90) {
    const d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
    const ws = getWeekStart(d);
    result.push({
      key: toDateKey(d),
      date: d,
      dayIdx: (d.getDay() + 6) % 7,
      weekKey: toDateKey(ws),
      weekStart: ws,
    });
    cursor.setDate(cursor.getDate() - 1);
    safety++;
  }
  return result;
});

const loadedDaysCount = computed(() => calendarDays.value.length);

const isWeekCollapsed = (weekKey: string) => collapsedWeeks.value.has(weekKey);

const toggleWeek = (weekKey: string) => {
  const next = new Set(collapsedWeeks.value);
  if (next.has(weekKey)) next.delete(weekKey);
  else next.add(weekKey);
  collapsedWeeks.value = next;
};

const matrixData = computed(() => {
  const cols = colCount.value;
  const interval = selectedIntervalMin.value;

  const dayMap = new Map<string, { amount: number; totalPrice: number; count: number; transactions: PriceHistoryEntry[] }[]>();
  for (const d of calendarDays.value) {
    dayMap.set(
      d.key,
      Array.from({ length: cols }, () => ({ amount: 0, totalPrice: 0, count: 0, transactions: [] }))
    );
  }

  let totalAmount = 0;
  let totalRevenue = 0;
  let totalDeals = 0;

  for (const entry of props.entries) {
    const dt = new Date(entry.time);
    if (isNaN(dt.getTime())) continue;
    const dayBuckets = dayMap.get(toDateKey(dt));
    if (!dayBuckets) continue;

    const minuteOfDay = dt.getHours() * 60 + dt.getMinutes();
    const colIdx = Math.min(cols - 1, Math.floor(minuteOfDay / interval));
    const bucket = dayBuckets[colIdx];
    const amt = entry.amount || 0;
    const rev = entry.price || 0;
    bucket.amount += amt;
    bucket.totalPrice += rev;
    bucket.count += 1;
    bucket.transactions.push(entry);
    totalAmount += amt;
    totalRevenue += rev;
    totalDeals += 1;
  }

  const getMetricValue = (b: { amount: number; totalPrice: number }) =>
    metric.value === 'revenue' ? b.totalPrice : b.amount;

  const nonZeroValues: number[] = [];
  let maxVal = 0;
  for (const buckets of dayMap.values()) {
    for (let c = 0; c < cols; c++) {
      const v = getMetricValue(buckets[c]);
      if (v > 0) {
        nonZeroValues.push(v);
        if (v > maxVal) maxVal = v;
      }
    }
  }
  nonZeroValues.sort((a, b) => a - b);

  const p95 =
    nonZeroValues.length >= 10
      ? nonZeroValues[Math.min(nonZeroValues.length - 1, Math.floor(nonZeroValues.length * 0.95))]
      : maxVal;
  const scaleCap = Math.max(1, p95 || maxVal || 1);

  let peakCell: HeatmapCell | null = null;
  let peakVal = 0;

  // Group days into calendar weeks (newest first)
  const weeksMap = new Map<string, { weekStart: Date; days: typeof calendarDays.value }>();
  for (const d of calendarDays.value) {
    if (!weeksMap.has(d.weekKey)) {
      weeksMap.set(d.weekKey, { weekStart: d.weekStart, days: [] });
    }
    weeksMap.get(d.weekKey)!.days.push(d);
  }

  const weeks: WeekBlock[] = Array.from(weeksMap.entries())
    .sort(([, a], [, b]) => b.weekStart.getTime() - a.weekStart.getTime())
    .map(([weekKey, wData]) => {
      const wkEnd = new Date(
        wData.weekStart.getFullYear(),
        wData.weekStart.getMonth(),
        wData.weekStart.getDate() + 6
      );
      const shortRange = `${formatShortDate(wData.weekStart)}–${formatShortDate(wkEnd)}`;

      const sumBuckets = Array.from({ length: cols }, () => ({
        amount: 0,
        totalPrice: 0,
        count: 0,
      }));
      let weekTotal = 0;

      const dayRows: HeatmapRow[] = wData.days.map(d => {
        const w = WEEKDAYS[d.dayIdx];
        const ds = formatShortDate(d.date);
        const longLabel = formatLongDate(d.date);
        const shortLabel = `${w.shortName} ${ds}`;
        const buckets = dayMap.get(d.key)!;
        let dayTotal = 0;

        const cells: HeatmapCell[] = timeColumns.value.map(col => {
          const b = buckets[col.index];
          const v = getMetricValue(b);
          dayTotal += v;
          weekTotal += v;

          sumBuckets[col.index].amount += b.amount;
          sumBuckets[col.index].totalPrice += b.totalPrice;
          sumBuckets[col.index].count += b.count;

          const intensity = v > 0 ? Math.min(1, Math.pow(v / scaleCap, 0.55)) : 0;
          const avgPrice = b.amount > 0 ? b.totalPrice / b.amount : null;
          const cell: HeatmapCell = {
            rowKey: d.key,
            rowShortLabel: shortLabel,
            rowLongLabel: longLabel,
            colIndex: col.index,
            timeLabel: col.fullLabel,
            amount: b.amount,
            totalPrice: b.totalPrice,
            count: b.count,
            avgPrice,
            intensity,
            isDarkText: intensity >= 0.68,
            isPeak: maxVal > 0 && v === maxVal,
            hoverInfo: {
              title: `${longLabel}, ${col.fullLabel}`,
              amount: b.amount,
              totalPrice: b.totalPrice,
              count: b.count,
              avgPrice,
            },
            transactions: b.transactions,
          };
          if (v > 0 && v > peakVal) {
            peakVal = v;
            peakCell = cell;
          }
          return cell;
        });

        return {
          key: d.key,
          dayShort: w.shortName,
          dateShort: ds,
          longLabel,
          shortLabel,
          dayTotal,
          cells,
        };
      });

      const weekMaxHourly = Math.max(0, ...sumBuckets.map(sb => getMetricValue(sb)));
      const hourlyTotals: WeekSumCell[] = timeColumns.value.map(col => {
        const sb = sumBuckets[col.index];
        const v = getMetricValue(sb);
        const t = weekMaxHourly > 0 && v > 0 ? Math.min(1, Math.pow(v / weekMaxHourly, 0.65)) : 0;
        const avgPrice = sb.amount > 0 ? sb.totalPrice / sb.amount : null;
        return {
          colIndex: col.index,
          amount: sb.amount,
          totalPrice: sb.totalPrice,
          count: sb.count,
          bgColor: intensityToColor(t, '#19202e'),
          isDarkText: t >= 0.68,
          isPeak: weekMaxHourly > 0 && v === weekMaxHourly,
          hoverInfo: {
            title: `Σ неделя ${shortRange}, ${col.fullLabel}`,
            amount: sb.amount,
            totalPrice: sb.totalPrice,
            count: sb.count,
            avgPrice,
          },
        };
      });

      return {
        key: weekKey,
        startMs: wData.weekStart.getTime(),
        shortRange,
        weekTotal,
        hourlyTotals,
        days: dayRows,
      };
    });

  return { weeks, totalAmount, totalRevenue, totalDeals, peakCell, scaleCap };
});

// Auto-collapse older weeks beyond DEFAULT_EXPANDED_WEEKS when they first appear
watch(
  () => matrixData.value.weeks.map(w => w.key),
  (weekKeys) => {
    const nextCollapsed = new Set(collapsedWeeks.value);
    let changed = false;
    weekKeys.forEach((wk, idx) => {
      if (!initializedWeeks.value.has(wk)) {
        initializedWeeks.value.add(wk);
        if (idx >= DEFAULT_EXPANDED_WEEKS) {
          nextCollapsed.add(wk);
          changed = true;
        }
      }
    });
    if (changed) {
      collapsedWeeks.value = nextCollapsed;
    }
  },
  { immediate: true }
);

const weekBlocks = computed(() => matrixData.value.weeks);
const scaleCap = computed(() => matrixData.value.scaleCap);
const summaryStats = computed(() => ({
  totalAmount: matrixData.value.totalAmount,
  totalRevenue: matrixData.value.totalRevenue,
  totalDeals: matrixData.value.totalDeals,
  peak: matrixData.value.peakCell,
}));

const openCellModal = (cell: HeatmapCell) => {
  hideTooltip();
  selectedTransactions.value = [...cell.transactions].sort(
    (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()
  );
  modalTitle.value = `${cell.rowLongLabel}, ${cell.timeLabel}`;
  isModalVisible.value = true;
};

const formatAmount = (value: number): string =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(value));

const formatCompact = (value: number): string => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1_000)}k`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return Math.round(value).toString();
};

const formatPrice = (value: number): string =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value);

const pluralDeals = (n: number): string => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'сделка';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'сделки';
  return 'сделок';
};
</script>

<style scoped>
.sales-heatmap-card {
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 20px 22px;
  box-shadow: var(--shadow-sm);
}

.hm-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 14px;
}

.hm-title-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 240px;
}

.hm-title-group h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.hm-subtitle {
  font-size: 12px;
  line-height: 20px;
  color: var(--text-muted);
}

.hm-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

/* Bounded vertical height + horizontal scroll when 15m / 30m */
.hm-scroll-outer {
  max-height: 520px;
  overflow: auto;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background-color: var(--bg-canvas);
  padding: 0 8px 8px;
}

.hm-scroll-x {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hm-row-layout {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) 66px;
  align-items: center;
  gap: 10px;
}

/* Sticky top time header */
.hm-time-header-row {
  position: sticky;
  top: 0;
  z-index: 5;
  background-color: var(--bg-canvas);
  padding: 10px 0 6px;
  border-bottom: 1px solid var(--border-subtle);
}

.hm-time-corner {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  text-align: right;
  padding-right: 4px;
}

.hm-time-row {
  display: grid;
  align-items: end;
}

.hm-time-label {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: visible;
  line-height: 1;
}

.hm-totals-header {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  text-align: right;
  padding-left: 4px;
  border-left: 1px solid var(--border-subtle);
}

/* Week blocks */
.hm-week-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 2px;
}

.hm-week-block + .hm-week-block {
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px solid var(--border-subtle);
}

.hm-week-sum-row {
  padding: 3px 0;
}

.hm-week-toggle {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  background: none;
  border: none;
  padding: 2px 4px 2px 0;
  cursor: pointer;
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 600;
  transition: color var(--transition-fast);
  white-space: nowrap;
}

.hm-week-toggle:hover {
  color: var(--accent);
}

.wk-chevron {
  transition: transform var(--transition-fast);
  flex-shrink: 0;
}

.wk-chevron.collapsed {
  transform: rotate(-90deg);
}

.hm-sum-cell {
  border-radius: 3px;
  border: 1px solid rgba(245, 197, 24, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: filter 110ms ease, border-color 110ms ease;
}

.hm-sum-cell.has-data:hover {
  border-color: rgba(255, 255, 255, 0.65);
  filter: brightness(1.15);
}

.hm-sum-cell.peak {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.45);
}

.hm-sum-val {
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  color: rgba(255, 255, 255, 0.85);
  letter-spacing: -0.03em;
  pointer-events: none;
}

.hm-sum-val.dark {
  color: #161308;
}

.hm-week-total {
  text-align: right;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  color: var(--accent);
  padding-left: 6px;
  border-left: 1px solid var(--border-subtle);
  white-space: nowrap;
}

/* Day rows */
.hm-day-label {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  font-size: 11.5px;
  line-height: 1;
  padding-right: 4px;
  white-space: nowrap;
}

.day-short {
  font-weight: 600;
  color: var(--text-secondary);
}

.day-date {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.hm-cells-row {
  display: grid;
}

.hm-cell {
  border: 1px solid rgba(255, 255, 255, 0.03);
  border-radius: 4px;
  padding: 0;
  margin: 0;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: default;
  transition: border-color 110ms ease, filter 110ms ease;
}

.hm-cell-val {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
  line-height: 1;
  color: rgba(255, 255, 255, 0.78);
  pointer-events: none;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
}

.hm-cell.light-text .hm-cell-val {
  color: #161308;
}

.hm-cell.clickable {
  cursor: pointer;
}

.hm-cell.clickable:hover,
.hm-cell.clickable:focus-visible {
  border-color: rgba(255, 255, 255, 0.75);
  filter: brightness(1.16);
  outline: none;
}

.hm-cell.peak {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.65);
}

.hm-day-total {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
  padding-left: 6px;
  border-left: 1px solid var(--border-subtle);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.hm-day-total .empty {
  color: var(--text-muted);
  font-weight: 400;
}

.hm-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 12px;
}

.hm-stats {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.hm-stat-chip {
  font-size: 12px;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-variant-numeric: tabular-nums;
}

.hm-stat-chip b {
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-weight: 600;
}

.hm-stat-chip.peak b {
  color: var(--accent);
}

.hm-load-more-btn {
  padding: 4px 11px;
  font-size: 12px;
  font-weight: 500;
  color: var(--accent);
  background-color: var(--accent-soft);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-pill);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.hm-load-more-btn:hover:not(:disabled) {
  background-color: var(--accent);
  color: #0b0d11;
}

.hm-load-more-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.hm-legend {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--text-muted);
}

.legend-num {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-secondary);
}

.legend-gradient-bar {
  width: 110px;
  height: 10px;
  border-radius: var(--radius-pill);
  background: linear-gradient(
    90deg,
    #141923 0%,
    #4a3a16 28%,
    #8a6612 52%,
    #d09810 76%,
    #f8d042 100%
  );
  border: 1px solid rgba(255, 255, 255, 0.08);
}
</style>

<style>
.hm-floating-tooltip {
  position: fixed;
  z-index: 2000;
  pointer-events: none;
  min-width: 215px;
  max-width: 300px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.14));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.4;
  backdrop-filter: blur(8px);
}

.hm-tt-title {
  color: var(--text-primary);
  font-weight: 600;
  font-size: 12px;
  margin-bottom: 6px;
  padding-bottom: 5px;
  border-bottom: 1px solid var(--border-subtle);
}

.hm-tt-grid {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.hm-tt-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 14px;
}

.hm-tt-label {
  color: var(--text-muted);
  font-size: 11.5px;
}

.hm-tt-value {
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-weight: 600;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.hm-tt-value.rub {
  color: var(--accent);
}

.hm-tt-hint {
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid var(--border-subtle);
  font-size: 10.5px;
  color: var(--text-muted);
  text-align: center;
}
</style>

