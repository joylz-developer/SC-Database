<template>
  <Teleport to="body">
    <div v-if="visible" class="qa-overlay" @click.self="closeModal">
      <div class="qa-modal" role="dialog" aria-modal="true" :aria-label="`Аукцион: ${itemName}`">
        <!-- Header -->
        <header class="qa-header">
          <div class="qa-title-group">
            <div class="qa-icon-box">
              <img :src="itemIcon" :alt="itemName" />
            </div>
            <div class="qa-title-text">
              <div class="qa-name-row">
                <h3 :class="itemColorClass">{{ itemName }}</h3>
                <span class="item-id-tag">#{{ itemId }}</span>
              </div>
              <span class="qa-subtitle">Быстрый просмотр аукциона (RU)</span>
            </div>
          </div>
          <div class="qa-header-actions">
            <button
              class="qa-icon-btn"
              :disabled="isLoading"
              @click="loadLots(true)"
              title="Обновить лоты с сервера"
              aria-label="Обновить лоты"
            >
              <svg :class="{ spinning: isLoading }" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
            </button>
            <button class="qa-close-btn" @click="closeModal" aria-label="Закрыть">&times;</button>
          </div>
        </header>

        <!-- Summary bar -->
        <section class="qa-summary" :class="{ 'qa-summary-readonly': readOnly }">
          <template v-if="!readOnly">
            <div class="qa-stat">
              <span class="qa-stat-label">Нужно</span>
              <span class="qa-stat-value">×{{ desiredQuantity }}</span>
            </div>
            <div class="qa-stat">
              <span class="qa-stat-label">В наличии (выкуп)</span>
              <span class="qa-stat-value" :class="{ warn: !isLoading && availableQty < desiredQuantity }">
                {{ isLoading ? '…' : `${availableQty} шт.` }}
              </span>
            </div>
            <div class="qa-stat">
              <span class="qa-stat-label">Средняя цена / шт.</span>
              <span class="qa-stat-value accent">
                {{ isLoading ? '…' : averagePrice !== null ? `${formatPrice(averagePrice)} ₽` : '—' }}
              </span>
            </div>
            <div class="qa-stat">
              <span class="qa-stat-label">
                {{ purchasedAmount > 0 && purchasedAmount < desiredQuantity ? `Итого за ×${purchasedAmount}` : `Итого за ×${desiredQuantity}` }}
              </span>
              <span class="qa-stat-value">
                {{ isLoading ? '…' : totalCost !== null ? `${formatPrice(totalCost)} ₽` : '—' }}
              </span>
            </div>
          </template>
          <template v-else>
            <div class="qa-stat">
              <span class="qa-stat-label">В наличии (выкуп)</span>
              <span class="qa-stat-value">
                {{ isLoading ? '…' : `${availableQty} шт.` }}
              </span>
            </div>
            <div class="qa-stat">
              <span class="qa-stat-label">Мин. цена / шт.</span>
              <span class="qa-stat-value accent">
                {{ isLoading ? '…' : minUnitPrice !== null ? `${formatPrice(minUnitPrice)} ₽` : '—' }}
              </span>
            </div>
          </template>
        </section>

        <!-- Warning if shortage -->
        <div v-if="!readOnly && !isLoading && availableQty > 0 && availableQty < desiredQuantity" class="qa-warning">
          На аукционе недостаточно лотов с выкупом: доступно {{ availableQty }} из {{ desiredQuantity }} шт. Средняя цена рассчитана по всем доступным лотам.
        </div>

        <!-- Controls -->
        <div class="qa-controls" :class="{ 'qa-controls-end': readOnly }">
          <span v-if="!readOnly" class="qa-legend">
            <span class="qa-legend-dot"></span>
            Подсвечены самые дешёвые лоты, входящие в расчёт средней цены
          </span>
          <label class="qa-toggle">
            <input type="checkbox" v-model="showNoBuyout" />
            <span class="qa-toggle-box"></span>
            Показать без выкупа
          </label>
        </div>

        <!-- Body -->
        <div class="qa-body">
          <div v-if="isLoading" class="qa-state">
            <div class="bom-spinner"></div>
            <p>Загрузка лотов аукциона…</p>
            <span>Ответ от API Stalcraft может занять 10–15 сек.</span>
          </div>
          <div v-else-if="displayedRows.length === 0" class="qa-state">
            <p>Нет активных лотов{{ showNoBuyout ? '' : ' с ценой выкупа' }}.</p>
          </div>
          <table v-else class="qa-table">
            <thead>
              <tr>
                <th class="col-center">#</th>
                <th class="col-right">Кол-во</th>
                <th class="col-right">Цена / шт.</th>
                <th class="col-right">Выкуп</th>
                <th class="col-right">Осталось</th>
                <th v-if="!readOnly" class="col-right">В расчёте</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, idx) in displayedRows"
                :key="row.lotId"
                :class="{ 'is-selected': !readOnly && row.takenAmount > 0, 'no-buyout': !row.hasBuyout }"
              >
                <td class="col-center muted">{{ idx + 1 }}</td>
                <td class="col-right mono">{{ row.amount }}</td>
                <td class="col-right mono strong">{{ row.hasBuyout ? formatPrice(row.pricePerUnit) : '—' }}</td>
                <td class="col-right mono">{{ row.hasBuyout ? formatPrice(row.buyoutPrice) : '—' }}</td>
                <td class="col-right mono muted">{{ formatRemaining(row.endTime) }}</td>
                <td v-if="!readOnly" class="col-right">
                  <span v-if="row.takenAmount > 0" class="qa-take-badge">
                    берём {{ row.takenAmount }} шт.
                  </span>
                  <span v-else-if="!row.hasBuyout" class="muted">без выкупа</span>
                  <span v-else class="muted">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Footer -->
        <footer class="qa-footer">
          <button v-if="itemSummary?.data" class="qa-btn secondary" @click="openFullPage">
            Открыть страницу предмета →
          </button>
          <div class="qa-footer-right">
            <button class="qa-btn secondary" @click="closeModal">Закрыть</button>
            <button
              v-if="!readOnly"
              class="qa-btn primary"
              :disabled="isLoading || averagePrice === null"
              @click="applyPrice"
            >
              Применить цену{{ averagePrice !== null ? ` (${formatPrice(averagePrice)} ₽)` : '' }}
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import type { AuctionLot, ItemSummary, MarketItem } from '../types/stalcraft';
import { fetchAuctionLots, GITHUB_BASE_URL } from '../services/dataService';

const props = defineProps<{
  visible: boolean;
  itemId: string;
  itemSummary?: ItemSummary;
  desiredQuantity: number;
  readOnly?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'applyPrice', itemId: string, data: Partial<MarketItem>): void;
  (e: 'viewItem', path: string): void;
}>();

const lots = ref<AuctionLot[]>([]);
const isLoading = ref(false);
const showNoBuyout = ref(false);
let activeRequestId = 0;

const itemName = computed(() => props.itemSummary?.name?.lines?.ru || props.itemId);
const itemIcon = computed(() =>
  props.itemSummary?.icon ? GITHUB_BASE_URL + props.itemSummary.icon : '/vite.svg'
);
const itemColorClass = computed(() => {
  if (!props.itemSummary?.color) return 'color-rank-default';
  return 'color-rank-' + props.itemSummary.color.toLowerCase().replace('rank_', '');
});

const loadLots = async (forceRefresh = false) => {
  if (!props.itemId) return;
  const reqId = ++activeRequestId;
  isLoading.value = true;
  if (forceRefresh) {
    lots.value = [];
  }
  try {
    const fetched = await fetchAuctionLots(props.itemId, forceRefresh);
    if (reqId !== activeRequestId) return;
    lots.value = fetched;
  } finally {
    if (reqId === activeRequestId) {
      isLoading.value = false;
    }
  }
};

const calculation = computed(() => {
  const buyoutLots = lots.value
    .filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0 && lot.amount > 0)
    .map(lot => ({
      ...lot,
      pricePerUnit: lot.buyoutPrice! / lot.amount,
      hasBuyout: true,
    }))
    .sort((a, b) => a.pricePerUnit - b.pricePerUnit);

  const availableQty = buyoutLots.reduce((sum, l) => sum + l.amount, 0);
  const takenMap = new Map<string, number>();

  let needed = Math.max(0, props.desiredQuantity);
  let totalCost = 0;

  for (const lot of buyoutLots) {
    if (needed <= 0) break;
    const take = Math.min(needed, lot.amount);
    totalCost += take * lot.pricePerUnit;
    takenMap.set(lot.lotId, take);
    needed -= take;
  }

  const purchasedAmount = Math.max(0, props.desiredQuantity) - needed;
  const averagePrice = purchasedAmount > 0 ? totalCost / purchasedAmount : null;

  return {
    buyoutLots,
    availableQty,
    takenMap,
    purchasedAmount,
    totalCost: purchasedAmount > 0 ? totalCost : null,
    averagePrice,
  };
});

const availableQty = computed(() => calculation.value.availableQty);
const purchasedAmount = computed(() => calculation.value.purchasedAmount);
const totalCost = computed(() => calculation.value.totalCost);
const averagePrice = computed(() => calculation.value.averagePrice);
const minUnitPrice = computed(() =>
  calculation.value.buyoutLots.length > 0 ? calculation.value.buyoutLots[0].pricePerUnit : null
);

const displayedRows = computed(() => {
  const withBuyout = calculation.value.buyoutLots.map(lot => ({
    ...lot,
    takenAmount: calculation.value.takenMap.get(lot.lotId) || 0,
  }));

  if (!showNoBuyout.value) return withBuyout;

  const withoutBuyout = lots.value
    .filter(lot => lot.buyoutPrice == null || lot.buyoutPrice <= 0)
    .map(lot => ({
      ...lot,
      pricePerUnit: Infinity,
      hasBuyout: false,
      takenAmount: 0,
    }));

  return [...withBuyout, ...withoutBuyout];
});

const formatPrice = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value);
};

const formatRemaining = (endTime?: string): string => {
  if (!endTime) return '—';
  const end = new Date(endTime).getTime();
  if (isNaN(end)) return '—';
  let diff = Math.floor((end - Date.now()) / 1000);
  if (diff <= 0) return 'Завершён';
  const days = Math.floor(diff / 86400);
  diff %= 86400;
  const hours = Math.floor(diff / 3600);
  diff %= 3600;
  const minutes = Math.floor(diff / 60);
  const hh = hours.toString().padStart(2, '0');
  const mm = minutes.toString().padStart(2, '0');
  return days > 0 ? `${days}д ${hh}:${mm}` : `${hh}:${mm}`;
};

const closeModal = () => emit('close');

const applyPrice = () => {
  if (averagePrice.value === null) return;
  emit('applyPrice', props.itemId, {
    auctionPrice: Math.round(averagePrice.value),
    auctionQuantity: availableQty.value,
    lastFetched: new Date().toISOString(),
    useMyPrice: false,
  });
  closeModal();
};

const openFullPage = () => {
  if (props.itemSummary?.data) {
    emit('viewItem', props.itemSummary.data);
    closeModal();
  }
};

const onKeyDown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.visible) {
    closeModal();
  }
};

watch(
  () => [props.visible, props.itemId],
  ([visible, itemId]) => {
    if (visible && itemId) {
      showNoBuyout.value = false;
      loadLots(false);
    }
  }
);

window.addEventListener('keydown', onKeyDown);
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown);
});
</script>

<style scoped>
.qa-overlay {
  position: fixed;
  inset: 0;
  background-color: rgba(5, 7, 10, 0.72);
  backdrop-filter: blur(6px);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1100;
  padding: 20px;
}

.qa-modal {
  width: 100%;
  max-width: 820px;
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.qa-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 18px 22px;
  border-bottom: 1px solid var(--border-subtle);
  background-color: var(--bg-surface-2);
}

.qa-title-group {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.qa-icon-box {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background-color: var(--bg-surface);
  border: 1px solid var(--border-default);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.qa-icon-box img {
  width: 34px;
  height: 34px;
  object-fit: contain;
}

.qa-title-text {
  min-width: 0;
}

.qa-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.qa-name-row h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.qa-subtitle {
  font-size: 11.5px;
  color: var(--text-muted);
}

.qa-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.qa-icon-btn,
.qa-close-btn {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  background-color: var(--bg-surface);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.qa-close-btn {
  font-size: 20px;
  line-height: 1;
}

.qa-icon-btn:hover:not(:disabled),
.qa-close-btn:hover {
  background-color: var(--bg-surface-3);
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.qa-icon-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.spinning {
  animation: qa-spin 0.8s linear infinite;
}

@keyframes qa-spin {
  to {
    transform: rotate(360deg);
  }
}

.qa-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 16px 22px 12px;
}

.qa-summary.qa-summary-readonly {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.qa-controls.qa-controls-end {
  justify-content: flex-end;
}

@media (max-width: 640px) {
  .qa-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.qa-stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
}

.qa-stat-label {
  font-size: 11px;
  color: var(--text-muted);
  font-weight: 500;
}

.qa-stat-value {
  font-family: var(--font-mono);
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.qa-stat-value.accent {
  color: var(--accent);
}

.qa-stat-value.warn {
  color: var(--warning);
}

.qa-warning {
  margin: 0 22px 10px;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background-color: var(--warning-soft);
  border: 1px solid rgba(245, 158, 11, 0.3);
  color: var(--warning);
  font-size: 12px;
}

.qa-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 0 22px 12px;
}

.qa-legend {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  color: var(--text-muted);
}

.qa-legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background-color: var(--accent);
  flex-shrink: 0;
}

.qa-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--text-secondary);
  cursor: pointer;
  user-select: none;
}

.qa-toggle input {
  display: none;
}

.qa-toggle-box {
  width: 15px;
  height: 15px;
  border-radius: 4px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-strong);
  position: relative;
  transition: all var(--transition-fast);
}

.qa-toggle input:checked + .qa-toggle-box {
  background-color: var(--accent);
  border-color: var(--accent);
}

.qa-toggle input:checked + .qa-toggle-box::after {
  content: '';
  position: absolute;
  left: 4px;
  top: 1px;
  width: 4px;
  height: 7px;
  border: solid #0b0d11;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.qa-body {
  flex: 1;
  overflow-y: auto;
  margin: 0 22px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background-color: var(--bg-canvas);
  min-height: 180px;
}

.qa-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 20px;
  color: var(--text-secondary);
  text-align: center;
}

.qa-state p {
  margin: 0;
  font-size: 13.5px;
}

.qa-state span {
  font-size: 11.5px;
  color: var(--text-muted);
}

.qa-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.qa-table th,
.qa-table td {
  padding: 9px 12px;
  border-bottom: 1px solid var(--border-subtle);
  white-space: nowrap;
}

.qa-table th {
  position: sticky;
  top: 0;
  background-color: var(--bg-surface-2);
  color: var(--text-muted);
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  border-bottom: 1px solid var(--border-default);
}

.qa-table tbody tr:last-child td {
  border-bottom: none;
}

.qa-table tbody tr:hover td {
  background-color: rgba(255, 255, 255, 0.03);
}

.qa-table tbody tr.is-selected td {
  background-color: rgba(245, 197, 24, 0.08);
}

.qa-table tbody tr.is-selected td:first-child {
  box-shadow: inset 3px 0 0 var(--accent);
}

.qa-table tbody tr.no-buyout td {
  opacity: 0.55;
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

.qa-take-badge {
  display: inline-block;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background-color: var(--accent-soft);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
}

.qa-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 14px 22px;
  margin-top: 14px;
  border-top: 1px solid var(--border-subtle);
  background-color: var(--bg-surface-2);
}

.qa-footer-right {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.qa-btn {
  padding: 8px 14px;
  border-radius: var(--radius-md);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all var(--transition-fast);
  border: 1px solid transparent;
  white-space: nowrap;
}

.qa-btn.secondary {
  background-color: var(--bg-surface);
  border-color: var(--border-default);
  color: var(--text-secondary);
}

.qa-btn.secondary:hover {
  background-color: var(--bg-surface-3);
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.qa-btn.primary {
  background-color: var(--accent);
  color: #0b0d11;
}

.qa-btn.primary:hover:not(:disabled) {
  background-color: var(--accent-hover);
}

.qa-btn.primary:disabled {
  background-color: var(--bg-surface-3);
  color: var(--text-muted);
  cursor: not-allowed;
}
</style>
