<template>
  <section v-if="entries.length > 0 && weekBuckets.length > 0" class="lot-rating-card">
    <header class="lr-header">
      <div class="lr-title-group">
        <h3>Рейтинг размеров лота по неделям</h3>
        <span class="lr-subtitle" v-if="activeWeek">
          Неделя <b>{{ activeWeek.label }}</b> · {{ grandTotals.deals }} {{ pluralDeals(grandTotals.deals) }}
          <span v-if="activeWeek.daysWithData < 7" class="lr-partial"> (данные за {{ activeWeek.daysWithData }} дн.)</span>
        </span>
      </div>

      <div class="lr-header-right">
        <div class="lr-total-pill">
          <span class="lr-total-label">Оборот за неделю</span>
          <span class="lr-total-value">{{ formatNumber(grandTotals.revenue) }} ₽</span>
          <span class="lr-total-sub">{{ formatNumber(grandTotals.units) }} шт. · ср. {{ formatPrice(grandTotals.avgUnitPrice) }} ₽/шт.</span>
        </div>
      </div>
    </header>

    <!-- Week selector bar -->
    <div class="lr-week-bar">
      <button
        type="button"
        class="lr-week-nav"
        :disabled="selectedWeekIndex >= weekBuckets.length - 1"
        @click="selectedWeekIndex++"
        title="Предыдущая (более ранняя) неделя"
        aria-label="Предыдущая неделя"
      >
        ←
      </button>

      <div class="lr-week-pills" role="tablist" aria-label="Выбор недели">
        <button
          v-for="(w, idx) in weekBuckets"
          :key="w.key"
          type="button"
          :class="['lr-week-pill', { active: selectedWeekIndex === idx }]"
          @click="selectedWeekIndex = idx"
        >
          <span class="wk-range">{{ w.label }}</span>
          <span class="wk-count">{{ w.entries.length }}</span>
        </button>
      </div>

      <button
        type="button"
        class="lr-week-nav"
        :disabled="selectedWeekIndex <= 0"
        @click="selectedWeekIndex--"
        title="Следующая (более свежая) неделя"
        aria-label="Следующая неделя"
      >
        →
      </button>

      <button
        v-if="canLoadMore"
        type="button"
        class="lr-load-more"
        :disabled="isLoading"
        @click="emit('loadMore')"
      >
        {{ isLoading ? 'Загрузка…' : 'Ещё недели +' }}
      </button>
    </div>

    <!-- Top 3 recommendation hero cards -->
    <div class="lr-highlights">
      <article v-if="bestOverall" class="lr-hero gold" @click="openLotModal(bestOverall)">
        <div class="lr-hero-top">
          <span class="lr-hero-badge gold">Лучший выбор</span>
          <span class="lr-hero-score">{{ bestOverall.score }}/100</span>
        </div>
        <div class="lr-hero-main">
          <span class="lr-hero-size">×{{ bestOverall.amount }}</span>
          <div class="lr-hero-metrics">
            <span class="lr-hero-price">{{ formatPrice(bestOverall.avgUnitPrice) }} ₽/шт.</span>
            <span class="lr-hero-lot">лот ≈ {{ formatNumber(bestOverall.avgLotPrice) }} ₽</span>
          </div>
        </div>
        <div class="lr-hero-foot">
          <span>Оборот: <b>{{ formatNumber(bestOverall.revenue) }} ₽</b> ({{ bestOverall.revenueShare.toFixed(0) }}%)</span>
          <span>{{ bestOverall.deals }} {{ pluralDeals(bestOverall.deals) }}</span>
        </div>
      </article>

      <article v-if="fastestLot" class="lr-hero green" @click="openLotModal(fastestLot)">
        <div class="lr-hero-top">
          <span class="lr-hero-badge green">Быстрее всего</span>
          <span class="lr-hero-share">{{ fastestLot.dealShare.toFixed(0) }}% сделок</span>
        </div>
        <div class="lr-hero-main">
          <span class="lr-hero-size">×{{ fastestLot.amount }}</span>
          <div class="lr-hero-metrics">
            <span class="lr-hero-price">{{ fastestLot.deals }} {{ pluralDeals(fastestLot.deals) }}</span>
            <span class="lr-hero-lot">продано {{ formatNumber(fastestLot.units) }} шт.</span>
          </div>
        </div>
        <div class="lr-hero-foot">
          <span>Ср. цена: <b>{{ formatPrice(fastestLot.avgUnitPrice) }} ₽/шт.</b></span>
          <span>Оборот: {{ formatNumber(fastestLot.revenue) }} ₽</span>
        </div>
      </article>

      <article v-if="bestPriceLot" class="lr-hero blue" @click="openLotModal(bestPriceLot)">
        <div class="lr-hero-top">
          <span class="lr-hero-badge blue">Выгоднее цена</span>
          <span :class="['lr-delta-pill', deltaClass(bestPriceLot.priceDeltaPct)]">
            {{ formatDelta(bestPriceLot.priceDeltaPct) }}
          </span>
        </div>
        <div class="lr-hero-main">
          <span class="lr-hero-size">×{{ bestPriceLot.amount }}</span>
          <div class="lr-hero-metrics">
            <span class="lr-hero-price">{{ formatPrice(bestPriceLot.avgUnitPrice) }} ₽/шт.</span>
            <span class="lr-hero-lot">лот ≈ {{ formatNumber(bestPriceLot.avgLotPrice) }} ₽</span>
          </div>
        </div>
        <div class="lr-hero-foot">
          <span>{{ bestPriceLot.deals }} {{ pluralDeals(bestPriceLot.deals) }}</span>
          <span>{{ bestPriceLot.deals < 3 ? 'мало данных' : `медиана: ${formatPrice(bestPriceLot.medianUnitPrice)} ₽` }}</span>
        </div>
      </article>
    </div>

    <!-- Full Ranked Table -->
    <div class="lr-table-wrap">
      <table class="lr-table">
        <thead>
          <tr>
            <th class="col-center">#</th>
            <th>Размер лота</th>
            <th class="col-right">Сделок</th>
            <th class="col-right">Продано шт.</th>
            <th class="col-right">Сумма (оборот)</th>
            <th class="col-right">Ср. цена / шт.</th>
            <th class="col-right">Ср. цена лота</th>
            <th class="col-right">Рейтинг</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, idx) in displayedRows"
            :key="`lot-size-${activeWeek?.key}-${row.amount}`"
            class="lr-row"
            :class="{ top1: idx === 0 }"
            @click="openLotModal(row)"
          >
            <td class="col-center">
              <span :class="['lr-rank', `rank-${idx + 1}`]">{{ idx + 1 }}</span>
            </td>
            <td>
              <div class="lr-size-cell">
                <span class="lr-size-badge">×{{ row.amount }}</span>
                <span v-if="row.tags.includes('overall')" class="lr-tag gold">лучший</span>
                <span v-if="row.tags.includes('revenue')" class="lr-tag amber">макс. оборот</span>
                <span v-if="row.tags.includes('fastest')" class="lr-tag green">чаще</span>
                <span v-if="row.tags.includes('price')" class="lr-tag blue">выгоднее</span>
                <span v-if="row.deals < 3" class="lr-tag muted">мало сделок</span>
              </div>
            </td>
            <td class="col-right mono">
              <span>{{ row.deals }}</span>
              <span class="lr-pct">{{ row.dealShare.toFixed(0) }}%</span>
            </td>
            <td class="col-right mono muted">{{ formatNumber(row.units) }}</td>
            <td class="col-right">
              <div class="lr-bar-cell">
                <span class="mono strong">{{ formatNumber(row.revenue) }} ₽</span>
                <div class="lr-mini-bar">
                  <div class="lr-mini-fill amber" :style="{ width: `${Math.max(2, row.revenueShare)}%` }"></div>
                </div>
                <span class="lr-pct">{{ row.revenueShare.toFixed(0) }}%</span>
              </div>
            </td>
            <td class="col-right mono" :title="`Медиана: ${formatPrice(row.medianUnitPrice)} ₽/шт.`">
              <span>{{ formatPrice(row.avgUnitPrice) }} ₽</span>
              <span :class="['lr-delta', deltaClass(row.priceDeltaPct)]">
                {{ formatDelta(row.priceDeltaPct) }}
              </span>
            </td>
            <td class="col-right mono muted">{{ formatNumber(row.avgLotPrice) }} ₽</td>
            <td class="col-right">
              <div class="lr-score-cell">
                <div class="lr-mini-bar score">
                  <div class="lr-mini-fill green" :style="{ width: `${row.score}%` }"></div>
                </div>
                <span class="mono strong lr-score-num">{{ row.score }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="lotStats.length > DEFAULT_VISIBLE_ROWS" class="lr-more-wrap">
      <button type="button" class="lr-more-btn" @click="showAll = !showAll">
        {{ showAll ? 'Свернуть до топ-8' : `Показать все размеры (${lotStats.length})` }}
      </button>
    </div>

    <p class="lr-hint">
      Рейтинг (0–100) считается отдельно за выбранную неделю: оборот (40%), частота сделок (40%) и цена за 1 шт. (20%) с поправкой на надёжность при 1–2 сделках. Наведите на цену, чтобы увидеть медиану.
    </p>

    <TransactionModal
      :visible="isModalVisible"
      :transactions="selectedTransactions"
      :title="modalTitle"
      @close="isModalVisible = false"
    />
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import type { PriceHistoryEntry } from '../types/stalcraft';
import TransactionModal from './TransactionModal.vue';

interface WeekBucket {
  key: string;
  startMs: number;
  label: string;
  daysWithData: number;
  entries: PriceHistoryEntry[];
}

interface LotStat {
  amount: number;
  deals: number;
  units: number;
  revenue: number;
  revenueShare: number;
  dealShare: number;
  avgUnitPrice: number;
  medianUnitPrice: number;
  avgLotPrice: number;
  priceDeltaPct: number;
  score: number;
  tags: string[];
  transactions: PriceHistoryEntry[];
}

const DEFAULT_VISIBLE_ROWS = 8;

const props = defineProps<{
  entries: PriceHistoryEntry[];
  canLoadMore?: boolean;
  isLoading?: boolean;
}>();

const emit = defineEmits<{
  (e: 'loadMore'): void;
}>();

const selectedWeekIndex = ref(0);
const showAll = ref(false);
const isModalVisible = ref(false);
const selectedTransactions = ref<PriceHistoryEntry[]>([]);
const modalTitle = ref('');

const pad2 = (n: number) => n.toString().padStart(2, '0');
const fmtDayMonth = (d: Date) => `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`;

const getWeekStart = (dt: Date): Date => {
  // Monday as start of week
  const d = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const dayOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dayOffset);
  return d;
};

const weekBuckets = computed<WeekBucket[]>(() => {
  const map = new Map<string, { start: Date; entries: PriceHistoryEntry[]; days: Set<string> }>();

  for (const e of props.entries) {
    const dt = new Date(e.time);
    if (isNaN(dt.getTime()) || !e.amount || e.amount <= 0) continue;
    const wkStart = getWeekStart(dt);
    const key = `${wkStart.getFullYear()}-${pad2(wkStart.getMonth() + 1)}-${pad2(wkStart.getDate())}`;
    if (!map.has(key)) {
      map.set(key, { start: wkStart, entries: [], days: new Set() });
    }
    const bucket = map.get(key)!;
    bucket.entries.push(e);
    bucket.days.add(`${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`);
  }

  return Array.from(map.entries())
    .map(([key, b]) => {
      const end = new Date(b.start.getFullYear(), b.start.getMonth(), b.start.getDate() + 6);
      return {
        key,
        startMs: b.start.getTime(),
        label: `${fmtDayMonth(b.start)} – ${fmtDayMonth(end)}`,
        daysWithData: b.days.size,
        entries: b.entries,
      };
    })
    .sort((a, b) => b.startMs - a.startMs); // newest week first
});

watch(weekBuckets, (list) => {
  if (selectedWeekIndex.value >= list.length) {
    selectedWeekIndex.value = Math.max(0, list.length - 1);
  }
});

const activeWeek = computed(() => weekBuckets.value[selectedWeekIndex.value] || null);
const weekEntries = computed(() => activeWeek.value?.entries || []);

const grandTotals = computed(() => {
  let revenue = 0;
  let units = 0;
  let deals = 0;
  for (const e of weekEntries.value) {
    revenue += e.price || 0;
    units += e.amount;
    deals += 1;
  }
  return {
    revenue,
    units,
    deals,
    avgUnitPrice: units > 0 ? revenue / units : 0,
  };
});

const computeMedian = (values: number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};

const lotStats = computed<LotStat[]>(() => {
  const { revenue: totalRev, deals: totalDeals, avgUnitPrice: marketAvg } = grandTotals.value;
  if (totalDeals === 0) return [];

  const groups = new Map<
    number,
    { deals: number; units: number; revenue: number; unitPrices: number[]; transactions: PriceHistoryEntry[] }
  >();

  for (const e of weekEntries.value) {
    const key = e.amount;
    if (!groups.has(key)) {
      groups.set(key, { deals: 0, units: 0, revenue: 0, unitPrices: [], transactions: [] });
    }
    const g = groups.get(key)!;
    g.deals += 1;
    g.units += e.amount;
    g.revenue += e.price || 0;
    g.unitPrices.push((e.price || 0) / e.amount);
    g.transactions.push(e);
  }

  const rawRows: LotStat[] = Array.from(groups.entries()).map(([amount, g]) => {
    const revenueShare = totalRev > 0 ? (g.revenue / totalRev) * 100 : 0;
    const dealShare = totalDeals > 0 ? (g.deals / totalDeals) * 100 : 0;
    const avgUnitPrice = g.units > 0 ? g.revenue / g.units : 0;
    const medianUnitPrice = computeMedian(g.unitPrices);
    const avgLotPrice = g.deals > 0 ? g.revenue / g.deals : 0;
    const priceDeltaPct = marketAvg > 0 ? ((avgUnitPrice - marketAvg) / marketAvg) * 100 : 0;

    return {
      amount,
      deals: g.deals,
      units: g.units,
      revenue: g.revenue,
      revenueShare,
      dealShare,
      avgUnitPrice,
      medianUnitPrice,
      avgLotPrice,
      priceDeltaPct,
      score: 0,
      tags: [],
      transactions: g.transactions,
    };
  });

  const maxRevShare = Math.max(...rawRows.map(r => r.revenueShare), 1);
  const maxDealShare = Math.max(...rawRows.map(r => r.dealShare), 1);

  for (const r of rawRows) {
    const revScore = (r.revenueShare / maxRevShare) * 40;
    const dealScore = (r.dealShare / maxDealShare) * 40;
    const clampedDelta = Math.max(-30, Math.min(30, r.priceDeltaPct));
    const priceScore = ((clampedDelta + 30) / 60) * 20;
    // Stricter reliability penalty so a single random deal does not outrank multi-deal sizes
    const reliability = r.deals >= 3 ? 1 : r.deals === 2 ? 0.65 : 0.35;
    r.score = Math.round(Math.min(100, (revScore + dealScore + priceScore) * reliability));
  }

  rawRows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.revenue - a.revenue;
  });

  if (rawRows.length > 0) {
    rawRows[0].tags.push('overall');
  }

  const maxRevenueRow = [...rawRows].sort((a, b) => b.revenue - a.revenue)[0];
  if (maxRevenueRow && maxRevenueRow !== rawRows[0]) {
    maxRevenueRow.tags.push('revenue');
  }

  const fastestRow = [...rawRows].sort((a, b) => b.deals - a.deals || b.revenue - a.revenue)[0];
  if (fastestRow) {
    fastestRow.tags.push('fastest');
  }

  const liquidRows = rawRows.filter(r => r.deals >= 3);
  const bestPriceCandidates = liquidRows.length > 0 ? liquidRows : rawRows;
  const bestPriceRow = [...bestPriceCandidates].sort((a, b) => b.avgUnitPrice - a.avgUnitPrice)[0];
  if (bestPriceRow) {
    bestPriceRow.tags.push('price');
  }

  return rawRows;
});

const bestOverall = computed(() => lotStats.value[0] || null);
const fastestLot = computed(() =>
  lotStats.value.length > 0
    ? [...lotStats.value].sort((a, b) => b.deals - a.deals || b.revenue - a.revenue)[0]
    : null
);
const bestPriceLot = computed(() => {
  if (lotStats.value.length === 0) return null;
  const liquid = lotStats.value.filter(r => r.deals >= 3);
  const pool = liquid.length > 0 ? liquid : lotStats.value;
  return [...pool].sort((a, b) => b.avgUnitPrice - a.avgUnitPrice)[0];
});

const displayedRows = computed(() =>
  showAll.value ? lotStats.value : lotStats.value.slice(0, DEFAULT_VISIBLE_ROWS)
);

const openLotModal = (row: LotStat) => {
  selectedTransactions.value = [...row.transactions].sort(
    (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()
  );
  modalTitle.value = `Лот ×${row.amount} за ${activeWeek.value?.label || ''} (${row.deals} ${pluralDeals(row.deals)})`;
  isModalVisible.value = true;
};

const formatNumber = (val: number): string =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(val));

const formatPrice = (val: number): string =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(val);

const formatDelta = (pct: number): string => {
  if (Math.abs(pct) < 0.5) return '0%';
  return `${pct > 0 ? '+' : ''}${pct.toFixed(0)}%`;
};

const deltaClass = (pct: number): string => {
  if (pct >= 1) return 'up';
  if (pct <= -1) return 'down';
  return 'flat';
};

const pluralDeals = (n: number): string => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'сделка';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'сделки';
  return 'сделок';
};
</script>

<style scoped>
.lot-rating-card {
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 20px 22px;
  box-shadow: var(--shadow-sm);
}

.lr-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 14px;
}

.lr-title-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.lr-title-group h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  letter-spacing: -0.01em;
}

.lr-subtitle {
  font-size: 12px;
  color: var(--text-muted);
}

.lr-subtitle b {
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-weight: 600;
}

.lr-partial {
  color: var(--text-muted);
}

.lr-total-pill {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 8px 14px;
  border-radius: var(--radius-md);
  background: linear-gradient(180deg, rgba(245, 197, 24, 0.08) 0%, var(--bg-surface-2) 100%);
  border: 1px solid var(--accent-border);
}

.lr-total-label {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.lr-total-value {
  font-family: var(--font-mono);
  font-size: 18px;
  font-weight: 700;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.lr-total-sub {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-secondary);
}

/* Week selector */
.lr-week-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.lr-week-nav {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  background-color: var(--bg-surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all var(--transition-fast);
}

.lr-week-nav:hover:not(:disabled) {
  background-color: var(--bg-surface-3);
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.lr-week-nav:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.lr-week-pills {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  padding: 3px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.lr-week-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: none;
  border-radius: var(--radius-sm);
  background-color: transparent;
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.lr-week-pill:hover {
  background-color: var(--bg-surface-3);
  color: var(--text-primary);
}

.lr-week-pill.active {
  background-color: var(--accent);
  color: #0b0d11;
  font-weight: 600;
}

.wk-count {
  font-size: 10.5px;
  opacity: 0.7;
}

.lr-load-more {
  margin-left: auto;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--accent);
  background-color: var(--accent-soft);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.lr-load-more:hover:not(:disabled) {
  background-color: var(--accent);
  color: #0b0d11;
}

.lr-load-more:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* Top 3 Hero Cards */
.lr-highlights {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

@media (max-width: 900px) {
  .lr-highlights {
    grid-template-columns: 1fr;
  }
}

.lr-hero {
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.lr-hero:hover {
  background-color: var(--bg-surface-3);
}

.lr-hero.gold {
  border-color: var(--accent-border);
  background: linear-gradient(180deg, rgba(245, 197, 24, 0.06) 0%, var(--bg-surface-2) 100%);
}
.lr-hero.gold:hover {
  border-color: var(--accent);
}

.lr-hero.green:hover {
  border-color: rgba(74, 222, 128, 0.45);
}

.lr-hero.blue:hover {
  border-color: rgba(96, 165, 250, 0.45);
}

.lr-hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lr-hero-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.lr-hero-badge.gold {
  background-color: var(--accent-soft);
  color: var(--accent);
  border: 1px solid var(--accent-border);
}

.lr-hero-badge.green {
  background-color: var(--success-soft);
  color: #4ade80;
  border: 1px solid rgba(74, 222, 128, 0.3);
}

.lr-hero-badge.blue {
  background-color: var(--info-soft);
  color: #60a5fa;
  border: 1px solid rgba(96, 165, 250, 0.3);
}

.lr-hero-score,
.lr-hero-share {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--text-muted);
  font-weight: 600;
}

.lr-delta-pill {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
}

.lr-delta-pill.up {
  background-color: var(--success-soft);
  color: #4ade80;
}
.lr-delta-pill.down {
  background-color: var(--danger-soft);
  color: #f87171;
}
.lr-delta-pill.flat {
  color: var(--text-muted);
}

.lr-hero-main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.lr-hero-size {
  font-family: var(--font-mono);
  font-size: 26px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1;
}

.lr-hero-metrics {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.lr-hero-price {
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.lr-hero-lot {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
}

.lr-hero-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  color: var(--text-secondary);
  padding-top: 8px;
  border-top: 1px solid var(--border-subtle);
  font-variant-numeric: tabular-nums;
}

.lr-hero-foot b {
  color: var(--text-primary);
  font-family: var(--font-mono);
}

/* Ranked table */
.lr-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.lr-table {
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.lr-table th,
.lr-table td {
  padding: 9px 12px;
  border-bottom: 1px solid var(--border-subtle);
  white-space: nowrap;
}

.lr-table th {
  background-color: var(--bg-surface-2);
  color: var(--text-muted);
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-align: left;
  border-bottom: 1px solid var(--border-default);
}

.lr-row {
  cursor: pointer;
  transition: background-color var(--transition-fast);
}

.lr-row:last-child td {
  border-bottom: none;
}

.lr-row:hover td {
  background-color: var(--bg-surface-2);
}

.lr-row.top1 td {
  background-color: rgba(245, 197, 24, 0.05);
}

.lr-row.top1 td:first-child {
  box-shadow: inset 3px 0 0 var(--accent);
}

.lr-rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
  background-color: var(--bg-surface-2);
}

.lr-rank.rank-1 {
  background-color: var(--accent);
  color: #0b0d11;
}

.lr-rank.rank-2 {
  background-color: rgba(148, 163, 184, 0.28);
  color: #e2e8f0;
}

.lr-rank.rank-3 {
  background-color: rgba(217, 119, 6, 0.28);
  color: #fbbf24;
}

.lr-size-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.lr-size-badge {
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  min-width: 34px;
}

.lr-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 1.5px 6px;
  border-radius: var(--radius-pill);
}

.lr-tag.gold {
  background-color: var(--accent-soft);
  color: var(--accent);
}

.lr-tag.amber {
  background-color: rgba(245, 158, 11, 0.14);
  color: #fbbf24;
}

.lr-tag.green {
  background-color: var(--success-soft);
  color: #4ade80;
}

.lr-tag.blue {
  background-color: var(--info-soft);
  color: #60a5fa;
}

.lr-tag.muted {
  background-color: var(--bg-surface-3);
  color: var(--text-muted);
}

.lr-bar-cell,
.lr-score-cell {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.lr-mini-bar {
  width: 56px;
  height: 6px;
  border-radius: var(--radius-pill);
  background-color: var(--bg-surface-3);
  overflow: hidden;
  flex-shrink: 0;
}

.lr-mini-bar.score {
  width: 64px;
}

.lr-mini-fill {
  height: 100%;
  border-radius: var(--radius-pill);
}

.lr-mini-fill.amber {
  background-color: var(--accent);
}

.lr-mini-fill.green {
  background: linear-gradient(90deg, #26a641, #39d353);
}

.lr-pct {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  margin-left: 4px;
  min-width: 28px;
  display: inline-block;
  text-align: right;
}

.lr-delta {
  font-family: var(--font-mono);
  font-size: 11px;
  margin-left: 5px;
  font-weight: 600;
}

.lr-delta.up {
  color: #4ade80;
}

.lr-delta.down {
  color: #f87171;
}

.lr-delta.flat {
  color: var(--text-muted);
}

.lr-score-num {
  min-width: 24px;
  text-align: right;
}

.lr-more-wrap {
  display: flex;
  justify-content: center;
  margin-top: 12px;
}

.lr-more-btn {
  padding: 6px 14px;
  border-radius: var(--radius-md);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.lr-more-btn:hover {
  background-color: var(--bg-surface-3);
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.lr-hint {
  margin: 12px 0 0;
  font-size: 11.5px;
  color: var(--text-muted);
}

.col-center {
  text-align: center;
}

.col-right {
  text-align: right;
}

.mono {
  font-family: var(--font-mono);
}

.strong {
  font-weight: 600;
  color: var(--text-primary);
}

.muted {
  color: var(--text-muted);
}
</style>
