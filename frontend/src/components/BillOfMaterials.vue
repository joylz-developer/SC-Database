<template>
  <div class="bill-of-materials-section">
    <div v-if="isLoading" class="bom-loading-overlay">
      <div class="bom-spinner"></div>
      <p class="loading-text">Подведение итогов...</p>
    </div>
    <template v-if="bomResult">
      <div class="bom-section-header">
        <div class="bom-section-title">
          <h4>Сводка материалов и стоимости</h4>
          <span class="bom-count-pill" v-if="sortedRawMaterials.length > 0">
            Ресурсов: {{ sortedRawMaterials.length }}
          </span>
        </div>
        <div class="energy-header-field">
          <label for="energy-price-input">Цена за 1k энергии</label>
          <input id="energy-price-input" type="number" v-model.number="energyPrice" @change="handleEnergyPriceUpdate" min="0" placeholder="0" class="bom-price-input" />
        </div>
      </div>

      <div class="bom-grid">
        <!-- Left column: Required & Owned materials tables -->
        <div class="bom-left">
          <div class="bom-card">
            <div class="bom-card-header">
              <h5>Необходимые ресурсы</h5>
            </div>

            <div v-if="sortedRawMaterials.length > 0" class="bom-table-wrap">
              <div class="bom-table-head">
                <span>Ресурс</span>
                <span class="col-right">Кол-во</span>
                <span class="col-center" title="Подтянуть цену с аукциона">Аук</span>
                <span class="col-center">Источник</span>
                <span class="col-right">Цена / шт.</span>
                <span class="col-right">Сумма</span>
                <span class="col-left">Доля</span>
              </div>
              <div v-for="([id, data]) in sortedRawMaterials" :key="`raw-${id}`" class="bom-row">
                <div class="bom-item-cell clickable" @click="viewItemDetails(data.summary)" role="button" tabindex="0" @keydown.enter.space="viewItemDetails(data.summary)">
                  <img :src="getItemIcon(data.summary)" :alt="data.summary?.name.lines.ru || id" class="bom-icon" />
                  <span class="bom-item-name" :class="getItemColorClass(data.summary)">{{ data.summary?.name.lines.ru || id }}</span>
                  <button @click.stop="openQuickAuction(id, data.summary, data.amount)"
                    @keydown.stop
                    class="bom-fetch-btn preview bom-eye-btn"
                    title="Открыть аукцион">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="m14 13-7.5 7.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L11 10"/>
                      <path d="m16 16 6-6"/>
                      <path d="m8 8 6-6"/>
                      <path d="m9 7 8 8"/>
                      <path d="m21 11-8-8"/>
                    </svg>
                  </button>
                  <span
                    v-if="isCyclicMaterial(id)"
                    class="bom-key-badge"
                    tabindex="0"
                    aria-label="ключевой: нельзя крафтить - нужно купить"
                    @click.stop
                    @mouseenter="showKeyTooltip($event, id)"
                    @mouseleave="hideKeyTooltip"
                    @focus="showKeyTooltip($event, id)"
                    @blur="hideKeyTooltip"
                  >
                    ключевой
                  </span>
                </div>
                <span class="bom-qty col-right">×{{ data.amount }}</span>
                <div class="col-center bom-auc-actions">
                  <button @click="handleAutoPriceRequest(id, data.amount)"
                    :disabled="updatingPrices.has(id)"
                    class="bom-fetch-btn"
                    title="Обновить среднюю цену с аукциона за нужное количество">
                    <span v-if="updatingPrices.has(id)" class="spinner-small"></span>
                    <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
                      <path d="M21 3v5h-5"/>
                    </svg>
                  </button>
                </div>
                <div class="col-center">
                  <button @click="toggleUseMyPrice(id)" class="price-source-button" :class="{
                    'manual': materialsMarketData[id]?.useMyPrice,
                    'auction': !materialsMarketData[id]?.useMyPrice
                  }"
                    :title="materialsMarketData[id]?.useMyPrice ? 'Переключить на цену с аукциона' : 'Переключить на свою цену'">
                    {{ materialsMarketData[id]?.useMyPrice ? 'МОЯ' : 'АУК' }}
                  </button>
                </div>
                <div class="col-right">
                  <input :id="`my-price-input-${id}`" type="number" :value="getEffectivePrice(id)"
                    @change="updateMyPrice(id, $event)" class="bom-price-input" placeholder="—" />
                </div>
                <span class="bom-sum col-right">{{ formatPrice(getLineSum(id, data.amount)) }}</span>
                <div class="bom-share-cell">
                  <template v-if="getSharePercent(id, data.amount) !== null">
                    <div class="bom-share-track">
                      <div class="bom-share-fill" :style="{ width: `${getSharePercent(id, data.amount)}%` }"></div>
                    </div>
                    <span class="bom-share-pct">{{ getSharePercent(id, data.amount) }}%</span>
                  </template>
                  <span v-else class="bom-share-pct empty">—</span>
                </div>
              </div>
            </div>
            <p v-else class="bom-empty-note">Все ресурсы отмечены как имеющиеся или не требуются.</p>

            <div v-if="cyclicMaterialsList.length > 0" class="bom-cyclic-note">
              <div class="bom-cyclic-note-head">
                <span class="bom-key-badge static">ключевой</span>
                <strong>Почему эти предметы нельзя скрафтить в этом рецепте</strong>
              </div>
              <p class="bom-cyclic-note-text">
                У предметов
                <b>{{ cyclicMaterialsList.join(', ') }}</b>
                есть собственный рецепт крафта, но в выбранной цепочке он образует <b>цикл</b>
                <template v-if="cyclicAncestorNames.length > 0">
                  (требует <b>{{ cyclicAncestorNames.join(', ') }}</b>, которые сами находятся выше в этом же дереве).
                </template>
                <template v-else>
                  (требует ресурс, который сам находится выше в этом же дереве).
                </template>
                Развернуть их дальше нельзя — нужно купить на аукционе или взять со склада, поэтому они включены в общую таблицу и в итоговую стоимость крафта.
              </p>
            </div>
          </div>

          <div v-if="sortedOwnedMaterials.length > 0" class="bom-card">
            <div class="bom-card-header">
              <h5>Уже имеется / пропущено</h5>
              <span class="bom-count-pill">{{ sortedOwnedMaterials.length }}</span>
            </div>
            <div class="bom-table-wrap">
              <div class="bom-table-head">
                <span>Ресурс</span>
                <span class="col-right">Кол-во</span>
                <span class="col-center">Аук</span>
                <span class="col-center">Источник</span>
                <span class="col-right">Цена / шт.</span>
                <span class="col-right">Сумма</span>
                <span class="col-left">Доля</span>
              </div>
              <div v-for="([id, data]) in sortedOwnedMaterials" :key="`owned-${id}`" class="bom-row">
                <div class="bom-item-cell clickable" @click="viewItemDetails(data.summary)" role="button" tabindex="0" @keydown.enter.space="viewItemDetails(data.summary)">
                  <label :for="`bom-owned-checkbox-skipped-${id}`" class="custom-checkbox-label" @click.stop>
                    <input type="checkbox" :checked="ownedItemsSet.has(id)"
                      @change="handleBomItemOwnedToggle(id, ($event.target as HTMLInputElement).checked)"
                      :id="`bom-owned-checkbox-skipped-${id}`" class="owned-checkbox-hidden" />
                    <span class="custom-checkbox-styled"></span>
                  </label>
                  <img :src="getItemIcon(data.summary)" :alt="data.summary?.name.lines.ru || id" class="bom-icon" />
                  <span class="bom-item-name" :class="getItemColorClass(data.summary)">{{ data.summary?.name.lines.ru || id }}</span>
                  <button @click.stop="openQuickAuction(id, data.summary, data.amount)"
                    @keydown.stop
                    class="bom-fetch-btn preview bom-eye-btn"
                    title="Открыть аукцион">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="m14 13-7.5 7.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L11 10"/>
                      <path d="m16 16 6-6"/>
                      <path d="m8 8 6-6"/>
                      <path d="m9 7 8 8"/>
                      <path d="m21 11-8-8"/>
                    </svg>
                  </button>
                </div>
                <span class="bom-qty col-right">×{{ data.amount }}</span>
                <div class="col-center bom-auc-actions">
                  <button @click="handleAutoPriceRequest(id, data.amount)"
                    :disabled="updatingPrices.has(id)"
                    class="bom-fetch-btn"
                    title="Обновить среднюю цену с аукциона за нужное количество">
                    <span v-if="updatingPrices.has(id)" class="spinner-small"></span>
                    <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
                      <path d="M21 3v5h-5"/>
                    </svg>
                  </button>
                </div>
                <div class="col-center">
                  <button @click="toggleUseMyPrice(id)" class="price-source-button" :class="{
                    'manual': materialsMarketData[id]?.useMyPrice,
                    'auction': !materialsMarketData[id]?.useMyPrice
                  }"
                    :title="materialsMarketData[id]?.useMyPrice ? 'Переключить на цену с аукциона' : 'Переключить на свою цену'">
                    {{ materialsMarketData[id]?.useMyPrice ? 'МОЯ' : 'АУК' }}
                  </button>
                </div>
                <div class="col-right">
                  <input :id="`my-price-input-owned-${id}`" type="number" :value="getEffectivePrice(id)"
                    @change="updateMyPrice(id, $event)" class="bom-price-input" placeholder="—" />
                </div>
                <span class="bom-sum col-right">{{ formatPrice(getLineSum(id, data.amount)) }}</span>
                <div class="bom-share-cell">
                  <template v-if="getSharePercent(id, data.amount) !== null">
                    <div class="bom-share-track">
                      <div class="bom-share-fill" :style="{ width: `${getSharePercent(id, data.amount)}%` }"></div>
                    </div>
                    <span class="bom-share-pct">{{ getSharePercent(id, data.amount) }}%</span>
                  </template>
                  <span v-else class="bom-share-pct empty">—</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Right sticky column: Total cost + Surplus chips -->
        <aside class="bom-right">
          <div class="bom-card bom-summary-card">
            <div class="bom-card-header">
              <h5>Стоимость крафта</h5>
            </div>

            <div v-if="totalCost.isComplete" class="cost-rows">
              <div class="cost-row">
                <span>Материалы</span>
                <strong>{{ formatPrice(totalMaterialsCost.cost) }} ₽</strong>
              </div>
              <div class="cost-row">
                <span>Энергия ({{ formatPrice(bomResult.totalEnergy) }} ед.)</span>
                <strong>{{ formatPrice(totalEnergyCost) }} ₽</strong>
              </div>
              <div class="cost-total-row">
                <span>Итого</span>
                <strong>{{ formatPrice(totalCost.cost) }} ₽</strong>
              </div>
            </div>
            <p v-else class="bom-incomplete-note">
              Задайте цены для всех ресурсов слева, чтобы рассчитать итоговую стоимость.
            </p>
          </div>

          <div class="bom-card">
            <div class="bom-card-header">
              <h5>Излишки производства</h5>
              <span v-if="bomResult.surplusMaterials.size > 0" class="bom-count-pill">
                {{ bomResult.surplusMaterials.size }}
              </span>
            </div>
            <div v-if="bomResult.surplusMaterials.size > 0" class="surplus-grid">
              <div v-for="([id, data]) in bomResult.surplusMaterials" :key="`surplus-${id}`"
                class="surplus-chip clickable" @click="viewItemDetails(data.summary)" role="button" tabindex="0" @keydown.enter.space="viewItemDetails(data.summary)">
                <img :src="getItemIcon(data.summary)" :alt="data.summary?.name.lines.ru || id" class="surplus-icon" />
                <span class="surplus-name" :class="getItemColorClass(data.summary)">{{ data.summary?.name.lines.ru || id }}</span>
                <span class="surplus-qty">×{{ data.amount }}</span>
              </div>
            </div>
            <p v-else class="bom-empty-note">Излишков не будет.</p>
          </div>
        </aside>
      </div>
    </template>
    <p v-else-if="!isLoading" class="bom-empty-note">Нет данных для итогов.</p>

    <Teleport to="body">
      <div
        v-if="keyTooltip.visible"
        ref="keyTooltipEl"
        class="bom-key-tooltip"
        :style="keyTooltipStyle"
        role="tooltip"
      >
        <div class="bom-key-tt-main">нельзя крафтить - нужно купить</div>
        <div v-if="keyTooltip.reason" class="bom-key-tt-sub">{{ keyTooltip.reason }}</div>
      </div>
    </Teleport>

    <QuickAuctionModal
      :visible="quickAuction.visible"
      :item-id="quickAuction.itemId"
      :item-summary="quickAuction.itemSummary"
      :desired-quantity="quickAuction.desiredQuantity"
      @close="closeQuickAuction"
      @apply-price="handleQuickApplyPrice"
      @view-item="emit('viewItem', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { defineProps, defineEmits, computed, ref, reactive, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import type { BillOfMaterialsResult, ItemSummary, MaterialsMarketData, MarketItem } from '../types/stalcraft';
import { GITHUB_BASE_URL } from '../services/dataService';
import QuickAuctionModal from './QuickAuctionModal.vue';

const props = defineProps<{
  bomResult: BillOfMaterialsResult | null;
  isLoading: boolean;
  ownedItemsSet: Set<string>;
  materialsMarketData: MaterialsMarketData;
  updatingPrices: Set<string>;
}>();

const emit = defineEmits<{
  (e: 'itemOwnedToggle', itemId: string, isOwned: boolean): void;
  (e: 'updateMarketItem', itemId: string, data: Partial<MarketItem>): void;
  (e: 'viewItem', path: string): void;
  (e: 'autoPriceRequest', itemId: string, desiredQuantity: number): void;
}>();

const energyPrice = ref(0);

const quickAuction = reactive<{
  visible: boolean;
  itemId: string;
  itemSummary?: ItemSummary;
  desiredQuantity: number;
}>({
  visible: false,
  itemId: '',
  itemSummary: undefined,
  desiredQuantity: 1,
});

const openQuickAuction = (itemId: string, itemSummary: ItemSummary | undefined, desiredQuantity: number) => {
  quickAuction.itemId = itemId;
  quickAuction.itemSummary = itemSummary;
  quickAuction.desiredQuantity = desiredQuantity;
  quickAuction.visible = true;
};

const closeQuickAuction = () => {
  quickAuction.visible = false;
};

const handleQuickApplyPrice = (itemId: string, data: Partial<MarketItem>) => {
  emit('updateMarketItem', itemId, data);
};

onMounted(() => {
    const savedPrice = props.materialsMarketData['_energyPrice']?.myPrice;
    if (savedPrice !== null && savedPrice !== undefined) {
        energyPrice.value = savedPrice;
    }
});

watch(() => props.materialsMarketData, (newVal) => {
    const savedPrice = newVal['_energyPrice']?.myPrice;
    if (savedPrice !== null && savedPrice !== undefined) {
        energyPrice.value = savedPrice;
    }
}, { deep: true });

const handleEnergyPriceUpdate = () => {
    const newPrice = Number(energyPrice.value);
    if (!isNaN(newPrice) && newPrice >= 0) {
        emit('updateMarketItem', '_energyPrice', { myPrice: newPrice });
    } else if (energyPrice.value === null || String(energyPrice.value).trim() === '') {
        emit('updateMarketItem', '_energyPrice', { myPrice: 0 });
    }
};

const handleBomItemOwnedToggle = (itemId: string, isOwned: boolean) => {
  emit('itemOwnedToggle', itemId, isOwned);
};

const handleAutoPriceRequest = (itemId: string, amount: number) => {
  emit('autoPriceRequest', itemId, amount);
};

const updateMyPrice = (itemId: string, event: Event) => {
  const value = (event.target as HTMLInputElement).value;
  const newPrice = value === '' ? null : Number(value);
  // Когда пользователь вводит цену, он намеревается использовать свою цену.
  emit('updateMarketItem', itemId, { myPrice: newPrice, useMyPrice: true });
};

const toggleUseMyPrice = (itemId: string) => {
  const currentStatus = props.materialsMarketData[itemId]?.useMyPrice || false;
  emit('updateMarketItem', itemId, { useMyPrice: !currentStatus });
};

const getItemIcon = (itemSummary?: ItemSummary): string => {
  return itemSummary?.icon ? GITHUB_BASE_URL + itemSummary.icon : '/vite.svg';
};

const getItemColorClass = (itemSummary?: ItemSummary): string => {
  if (!itemSummary?.color) return 'color-rank-default';
  return 'color-rank-' + itemSummary.color.toLowerCase().replace('rank_', '');
};

const formatPrice = (value: number | null | undefined): string => {
  if (value === null || value === undefined || isNaN(value)) return '—';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(value));
}

const getEffectivePrice = (itemId: string): number | null => {
  const marketInfo = props.materialsMarketData[itemId];
  if (!marketInfo) return null;
  const raw = marketInfo.useMyPrice && marketInfo.myPrice !== null
    ? marketInfo.myPrice
    : marketInfo.auctionPrice ?? null;
  return raw !== null ? Math.round(raw) : null;
};

const getLineSum = (itemId: string, amount: number): number | null => {
  const price = getEffectivePrice(itemId);
  return price !== null ? Math.round(price * amount) : null;
};

const isCyclicMaterial = (itemId: string): boolean => {
  return !!props.bomResult?.cyclicMaterials?.has(itemId);
};

const cyclicMaterialsList = computed<string[]>(() => {
  const set = props.bomResult?.cyclicMaterials;
  if (!set || set.size === 0) return [];
  return Array.from(set)
    .map(id => props.bomResult?.rawMaterials.get(id)?.summary?.name?.lines?.ru || id)
    .sort((a, b) => a.localeCompare(b, 'ru'));
});

const cyclicAncestorNames = computed<string[]>(() => {
  const reasonsMap = props.bomResult?.cyclicReasons;
  if (!reasonsMap || reasonsMap.size === 0) return [];
  const unique = new Set<string>();
  reasonsMap.forEach(arr => arr.forEach(name => unique.add(name)));
  return Array.from(unique).sort((a, b) => a.localeCompare(b, 'ru'));
});

const keyTooltipEl = ref<HTMLElement | null>(null);
const keyTooltip = reactive({
  visible: false,
  ready: false,
  left: 0,
  top: 0,
  reason: '',
});
const keyTooltipStyle = computed(() => ({
  left: `${keyTooltip.left}px`,
  top: `${keyTooltip.top}px`,
  visibility: keyTooltip.ready ? ('visible' as const) : ('hidden' as const),
}));

let keyTooltipSeq = 0;

const positionKeyTooltip = (target: HTMLElement) => {
  const tt = keyTooltipEl.value;
  if (!tt) return;
  const rect = target.getBoundingClientRect();
  const ttW = tt.offsetWidth;
  const ttH = tt.offsetHeight;
  const margin = 10;
  const gap = 8;

  let left = rect.left + rect.width / 2 - ttW / 2;
  left = Math.max(margin, Math.min(window.innerWidth - ttW - margin, left));

  let top = rect.top - ttH - gap;
  if (top < margin) {
    top = rect.bottom + gap;
  }

  keyTooltip.left = Math.round(left);
  keyTooltip.top = Math.round(top);
  keyTooltip.ready = true;
};

const showKeyTooltip = (event: MouseEvent | FocusEvent, itemId: string) => {
  const target = event.currentTarget as HTMLElement | null;
  if (!target) return;
  const seq = ++keyTooltipSeq;
  const reasons = props.bomResult?.cyclicReasons?.get(itemId);
  keyTooltip.reason = reasons && reasons.length > 0
    ? `Цикл через: ${reasons.join(', ')}`
    : '';
  keyTooltip.ready = false;
  keyTooltip.visible = true;
  nextTick(() => {
    if (seq === keyTooltipSeq && keyTooltip.visible) {
      positionKeyTooltip(target);
    }
  });
};

const hideKeyTooltip = () => {
  keyTooltipSeq++;
  keyTooltip.visible = false;
  keyTooltip.ready = false;
};

onMounted(() => {
  window.addEventListener('scroll', hideKeyTooltip, true);
  window.addEventListener('resize', hideKeyTooltip);
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', hideKeyTooltip, true);
  window.removeEventListener('resize', hideKeyTooltip);
});

const totalPricedMaterialsSum = computed(() => {
  if (!props.bomResult) return 0;
  let sum = 0;
  for (const [itemId, data] of props.bomResult.rawMaterials.entries()) {
    const line = getLineSum(itemId, data.amount);
    if (line !== null && line > 0) sum += line;
  }
  for (const [itemId, data] of props.bomResult.ownedSkippedMaterials.entries()) {
    const line = getLineSum(itemId, data.amount);
    if (line !== null && line > 0) sum += line;
  }
  return sum;
});

const getSharePercent = (itemId: string, amount: number): number | null => {
  const line = getLineSum(itemId, amount);
  const total = totalPricedMaterialsSum.value;
  if (line === null || total <= 0) return null;
  return Math.round((line / total) * 100);
};

const sortByCostDesc = (
  a: [string, { amount: number; summary: ItemSummary | undefined }],
  b: [string, { amount: number; summary: ItemSummary | undefined }]
): number => {
  const sumA = getLineSum(a[0], a[1].amount);
  const sumB = getLineSum(b[0], b[1].amount);
  if (sumA !== null && sumB !== null && sumA !== sumB) return sumB - sumA;
  if (sumA !== null && sumB === null) return -1;
  if (sumA === null && sumB !== null) return 1;
  return (a[1].summary?.name.lines.ru || '').localeCompare(b[1].summary?.name.lines.ru || '', 'ru');
};

const sortedRawMaterials = computed(() => {
  if (!props.bomResult) return [];
  return Array.from(props.bomResult.rawMaterials.entries()).sort(sortByCostDesc);
});

const sortedOwnedMaterials = computed(() => {
  if (!props.bomResult) return [];
  return Array.from(props.bomResult.ownedSkippedMaterials.entries()).sort(sortByCostDesc);
});

const totalMaterialsCost = computed(() => {
    if (!props.bomResult) return { cost: 0, isComplete: true };

    let materialsCost = 0;
    let isComplete = true;

    const allMaterials = [
        ...Array.from(props.bomResult.rawMaterials.entries()),
        ...Array.from(props.bomResult.ownedSkippedMaterials.entries())
    ];

    for (const [itemId, data] of allMaterials) {
        const price = getEffectivePrice(itemId);
        if (price === null) {
            isComplete = false;
            break;
        }
        materialsCost += price * data.amount;
    }

    return { cost: materialsCost, isComplete: isComplete };
});

const totalEnergyCost = computed(() => {
    if (!props.bomResult || !energyPrice.value) return 0;
    return (props.bomResult.totalEnergy / 1000) * energyPrice.value;
});

const totalCost = computed(() => {
    const materials = totalMaterialsCost.value;
    if (!materials.isComplete) {
        return { cost: 0, isComplete: false };
    }
    return { cost: materials.cost + totalEnergyCost.value, isComplete: true };
});

const viewItemDetails = (itemSummary: ItemSummary | undefined) => {
  if (itemSummary?.data) {
    emit('viewItem', itemSummary.data);
  }
};
</script>

<style scoped>
.bom-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}

.bom-section-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.energy-header-field {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 5px 10px 5px 12px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.energy-header-field label {
  font-size: 12px;
  color: var(--text-secondary);
  font-weight: 500;
  white-space: nowrap;
}

.bom-section-header h4 {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.bom-count-pill {
  font-size: 11px;
  font-family: var(--font-mono);
  font-weight: 600;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.bom-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 18px;
  align-items: start;
}

@media (min-width: 1040px) {
  .bom-grid {
    grid-template-columns: minmax(0, 1.7fr) minmax(340px, 1fr);
  }
}

.bom-left,
.bom-right {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

@media (min-width: 1040px) {
  .bom-right {
    position: sticky;
    top: 84px;
  }
}

.bom-card {
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 16px;
}

.bom-summary-card {
  background: linear-gradient(180deg, rgba(245, 197, 24, 0.05) 0%, var(--bg-surface-2) 100%);
  border-color: var(--accent-border);
}

.bom-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.bom-card-header h5 {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-secondary);
}

.bom-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background-color: var(--bg-surface);
}

.bom-table-head,
.bom-row {
  display: grid;
  grid-template-columns: minmax(160px, 1fr) 50px 34px 54px 76px 84px 96px;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  min-width: 620px;
}

.bom-table-head {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  background-color: var(--bg-surface-2);
  border-bottom: 1px solid var(--border-default);
}

.bom-row {
  font-size: 13px;
  border-bottom: 1px solid var(--border-subtle);
  font-variant-numeric: tabular-nums;
  transition: background-color var(--transition-fast);
}

.bom-row:last-child {
  border-bottom: none;
}

.bom-row:hover {
  background-color: rgba(255, 255, 255, 0.025);
}

.bom-row.is-owned {
  opacity: 0.5;
}

.bom-item-cell {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.bom-icon {
  width: 26px;
  height: 26px;
  object-fit: contain;
  flex-shrink: 0;
}

.bom-item-name {
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.col-right {
  text-align: right;
  justify-self: end;
}

.col-center {
  text-align: center;
  justify-self: center;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.bom-qty {
  font-family: var(--font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.bom-auc-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.bom-eye-btn {
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  margin-left: 2px;
}

.bom-fetch-btn.preview:hover {
  background-color: var(--info-soft);
  border-color: rgba(59, 130, 246, 0.35);
  color: var(--info);
}

.bom-fetch-btn {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
  background-color: var(--bg-surface-2);
  color: var(--text-secondary);
  border: 1px solid var(--border-default);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all var(--transition-fast);
  padding: 0;
}

.bom-fetch-btn:hover:not(:disabled) {
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
}

.bom-fetch-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.bom-price-input {
  width: 88px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  color: var(--text-primary);
  border-radius: var(--radius-sm);
  padding: 5px 8px;
  text-align: right;
  font-family: var(--font-mono);
  font-size: 12px;
  transition: border-color var(--transition-fast);
  -moz-appearance: textfield;
}

.bom-price-input::-webkit-outer-spin-button,
.bom-price-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.bom-price-input:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-soft);
}

.bom-sum {
  font-family: var(--font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--accent);
}

.col-left {
  text-align: left;
}

.bom-share-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.bom-row .bom-price-input {
  width: 74px;
  padding: 5px 6px;
}

.bom-share-track {
  flex: 1;
  height: 6px;
  border-radius: var(--radius-pill);
  background-color: rgba(255, 255, 255, 0.08);
  overflow: hidden;
  min-width: 40px;
}

.bom-share-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background-color: var(--accent);
  transition: width 180ms ease;
}

.bom-share-pct {
  width: 30px;
  text-align: right;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.bom-share-pct.empty {
  width: 100%;
  text-align: left;
}

.cost-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cost-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

.cost-row strong {
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-weight: 600;
}

.cost-total-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--border-default);
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}

.cost-total-row strong {
  color: var(--accent);
  font-family: var(--font-mono);
}

.bom-incomplete-note,
.bom-empty-note {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
  line-height: 1.5;
}

.surplus-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 7px;
}

.surplus-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  transition: all var(--transition-fast);
  min-width: 0;
}

.surplus-chip:hover {
  background-color: var(--bg-surface-3);
  border-color: var(--accent-border);
}

.surplus-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
  flex-shrink: 0;
}

.surplus-name {
  font-size: 12px;
  font-weight: 500;
  line-height: 1.25;
  flex-grow: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.surplus-qty {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--success);
  flex-shrink: 0;
}

.clickable {
  cursor: pointer;
}

.clickable:hover .bom-item-name,
.clickable:hover .surplus-name {
  color: var(--accent) !important;
}

.bom-key-badge {
  display: inline-flex;
  align-items: center;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
  color: var(--danger);
  background-color: var(--danger-soft);
  border: 1px solid rgba(239, 68, 68, 0.28);
  padding: 3px 7px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
  flex-shrink: 0;
  cursor: help;
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}

.bom-key-badge:hover,
.bom-key-badge:focus-visible {
  background-color: rgba(239, 68, 68, 0.22);
  border-color: rgba(239, 68, 68, 0.55);
  outline: none;
}

.bom-key-badge.static {
  cursor: default;
}

.bom-cyclic-note {
  margin-top: 12px;
  padding: 11px 14px;
  border-radius: var(--radius-md);
  background-color: rgba(239, 68, 68, 0.06);
  border: 1px solid rgba(239, 68, 68, 0.22);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.bom-cyclic-note-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text-primary);
}

.bom-cyclic-note-text {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.bom-cyclic-note-text b {
  color: var(--text-primary);
  font-weight: 600;
}
</style>

<style>
.bom-key-tooltip {
  position: fixed;
  z-index: 2100;
  pointer-events: none;
  max-width: 280px;
  padding: 8px 11px;
  border-radius: var(--radius-md);
  background-color: var(--bg-surface-2);
  border: 1px solid rgba(239, 68, 68, 0.4);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55);
  line-height: 1.35;
}

.bom-key-tt-main {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}

.bom-key-tt-sub {
  margin-top: 3px;
  font-size: 11px;
  color: var(--text-muted);
}
</style>