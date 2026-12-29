<template>
  <div class="materials-market-container">
    <div class="market-controls">
      <div class="search-container">
        <input type="text" v-model="searchTerm" placeholder="Поиск по материалам..." aria-label="Поиск материалов" />
      </div>
      <div class="buttons-container">
        <button @click="fetchAllAuctionData" :disabled="isLoading" class="control-button fetch-button">
          <span v-if="!isLoading">Обновить данные с аукциона</span>
          <span v-else>
            <div class="spinner-small"></div> Загрузка...
          </span>
        </button>
        <button @click="handleSave" :class="saveButtonClass" :disabled="saveStatus === 'saving'" class="control-button">
          {{ saveButtonText }}
        </button>
      </div>
    </div>
    <div v-if="isLoading" class="loading-bar-container">
      <div class="loading-bar" :style="{ width: progressPercentage + '%' }"></div>
      <span class="progress-text">{{ progressMessage }}</span>
    </div>
    <div class="table-container">
      <table class="market-table">
        <thead>
          <tr>
            <th @click="setSort('name')" class="sortable">Предмет</th>
            <th>Источник цены</th>
            <th @click="setSort('myPrice')" class="sortable">Моя цена</th>
            <th @click="setSort('auctionPrice')" class="sortable">Цена за 1 ед. (аукцион)</th>
            <th>Желаемое кол-во</th>
            <th @click="setSort('auctionQuantity')" class="sortable">Кол-во на аукционе</th>
            <th @click="setSort('lastFetched')" class="sortable">Обновлено</th>
            <th class="actions-cell">Действия</th>
          </tr>
        </thead>
        <tbody v-if="dataIsReady">
          <template v-for="material in sortedAndFilteredMaterials" :key="material.id">
            <tr class="material-row">
              <td class="item-cell-container">
                <div class="item-cell" @click="viewItemDetails(material.id)" role="button"
                  :aria-label="`Посмотреть детали для ${material.name}`" tabindex="0"
                  @keydown.enter.space="viewItemDetails(material.id)">
                  <img :src="material.icon" :alt="material.name" />
                  <span :class="material.colorClass">{{ material.name }}</span>
                </div>
              </td>
              <td>
                <button @click="toggleUseMyPrice(material.id)" class="price-source-button" :class="{
          'manual': localMarketData[material.id].useMyPrice,
          'auction': !localMarketData[material.id].useMyPrice
        }"
                  :title="localMarketData[material.id].useMyPrice ? 'Использовать цену с аукциона' : 'Использовать свою цену'">
                  {{ localMarketData[material.id].useMyPrice ? 'МОЯ' : 'АУК' }}
                </button>
              </td>
              <td>
                <div class="quantity-input-wrapper">
                  <button @mousedown="startChangingValue(() => decrementMyPrice(material.id))"
                    @mouseup="stopChangingValue" @mouseleave="stopChangingValue" class="quantity-btn">-</button>
                  <input type="number" v-model.number="localMarketData[material.id].myPrice"
                    @change="updateMyPrice(material.id)"
                    :class="{ 'input-error': invalidInputs.has(material.id + '-myPrice') }" class="price-input"
                    placeholder="—" min="0" />
                  <button @mousedown="startChangingValue(() => incrementMyPrice(material.id))"
                    @mouseup="stopChangingValue" @mouseleave="stopChangingValue" class="quantity-btn">+</button>
                </div>
              </td>
              <td :class="getPriceClass(material.id)">{{ formatPrice(displayAuctionPrices[material.id]) || '—' }}</td>
              <td>
                <div class="quantity-input-wrapper">
                  <button @mousedown="startChangingValue(() => decrementDesiredQuantity(material.id))"
                    @mouseup="stopChangingValue" @mouseleave="stopChangingValue" class="quantity-btn">-</button>
                  <input type="number" v-model.number="localMarketData[material.id].desiredQuantity"
                    @change="updateDesiredQuantity(material.id)"
                    :class="{ 'input-error': invalidInputs.has(material.id + '-desired') }" class="quantity-input"
                    placeholder="—" min="0" />
                  <button @mousedown="startChangingValue(() => incrementDesiredQuantity(material.id))"
                    @mouseup="stopChangingValue" @mouseleave="stopChangingValue" class="quantity-btn">+</button>
                </div>
              </td>
              <td>{{ localMarketData[material.id].auctionQuantity || '—' }}</td>
              <td>{{ formatLastFetched(localMarketData[material.id].lastFetched) }}</td>
              <td class="actions-cell">
                <div class="actions-wrapper">
                  <button @click="toggleRow(material.id)" class="control-button expand-button"
                    title="Показать/скрыть график">
                    {{ expandedRows.has(material.id) ? '−' : '+' }}
                  </button>
                  <button @click="fetchSingleAuctionData(material.id)"
                    :disabled="isLoading || updatingItems.has(material.id)" class="control-button update-single-button"
                    title="Обновить цену">
                    <span v-if="updatingItems.has(material.id)" class="spinner-small"></span>
                    <span v-else>🔄</span>
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="expandedRows.has(material.id)" class="chart-row">
              <td :colspan="8">
                <PriceDistributionChart :lots="auctionLotsCache[material.id] || []" />
              </td>
            </tr>
          </template>
        </tbody>
        <tbody v-else>
          <tr>
            <td colspan="8" style="text-align: center; padding: 40px;">Инициализация рынка материалов...</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, reactive, watch, defineEmits } from 'vue';
import { fetchAuctionLots, GITHUB_BASE_URL } from '../services/dataService';
import type { ItemsByIdMap, Recipe, MaterialsMarketData, MarketItem, AuctionLot } from '../types/stalcraft';
import PriceDistributionChart from './PriceDistributionChart.vue';

type SaveStatus = 'idle' | 'saving' | 'success' | 'error';

const props = defineProps<{
  itemsByIdMap: ItemsByIdMap;
  allRecipes: Recipe[];
  marketData: MaterialsMarketData;
}>();

const emit = defineEmits<{
  (e: 'viewItem', path: string): void;
  (e: 'updateMarketItem', itemId: string, data: Partial<MarketItem>): void;
  (e: 'saveMarketData', data: MaterialsMarketData): void;
}>();

const isLoading = ref(false);
const localMarketData = ref<MaterialsMarketData>({});
const auctionLotsCache = reactive<Record<string, AuctionLot[]>>({});
const dataIsReady = ref(false);
const searchTerm = ref('');
const sortKey = ref('name');
const sortOrder = ref<'asc' | 'desc'>('asc');
const saveStatus = ref<SaveStatus>('idle');
const progressMessage = ref('');
const progressPercentage = ref(0);
const updatingItems = ref(new Set<string>());
const expandedRows = ref(new Set<string>());
const invalidInputs = ref(new Set<string>());

let intervalId: number | null = null;
let timeoutId: number | null = null;

const allMaterials = computed(() => {
  const ingredientIds = new Set<string>();
  props.allRecipes.forEach(recipe => {
    recipe.ingredients.forEach(ing => ingredientIds.add(ing.item));
  });

  return Array.from(ingredientIds)
    .map(id => {
      const itemInfo = props.itemsByIdMap[id];
      if (!itemInfo) return null;
      return {
        id,
        name: itemInfo.name.lines.ru,
        icon: GITHUB_BASE_URL + itemInfo.icon,
        colorClass: `color-rank-${itemInfo.color.toLowerCase().replace('rank_', '')}`,
      };
    })
    .filter(Boolean) as { id: string; name: string; icon: string; colorClass: string }[];
});

watch(() => props.marketData, (newData) => {
  const data: MaterialsMarketData = {};
  allMaterials.value.forEach(material => {
    const existingData = newData[material.id] || {};
    data[material.id] = {
      myPrice: existingData.myPrice ?? null,
      auctionPrice: existingData.auctionPrice ?? null,
      auctionQuantity: existingData.auctionQuantity ?? null,
      useMyPrice: existingData.useMyPrice || false,
      lastFetched: existingData.lastFetched || null,
      desiredQuantity: existingData.desiredQuantity ?? null,
    };
  });
  localMarketData.value = data;
  dataIsReady.value = true;
}, { deep: true, immediate: true });

const sortedAndFilteredMaterials = computed(() => {
  let materials = [...allMaterials.value];

  if (searchTerm.value) {
    const lowerSearch = searchTerm.value.toLowerCase();
    materials = materials.filter(m => m.name.toLowerCase().includes(lowerSearch));
  }

  materials.sort((a, b) => {
    let valA, valB;
    const dataA = localMarketData.value[a.id] || {};
    const dataB = localMarketData.value[b.id] || {};

    if (sortKey.value === 'name') {
      valA = a.name;
      valB = b.name;
    } else if (sortKey.value === 'lastFetched') {
      valA = dataA.lastFetched ? new Date(dataA.lastFetched!).getTime() : 0;
      valB = dataB.lastFetched ? new Date(dataB.lastFetched!).getTime() : 0;
    } else {
      valA = dataA[sortKey.value as keyof MarketItem] ?? null;
      valB = dataB[sortKey.value as keyof MarketItem] ?? null;

      if (valA === null) valA = Infinity;
      if (valB === null) valB = Infinity;
    }

    if (valA < valB) return sortOrder.value === 'asc' ? -1 : 1;
    if (valA > valB) return sortOrder.value === 'asc' ? 1 : -1;
    return 0;
  });

  return materials;
});

const setSort = (key: string) => {
  if (sortKey.value === key) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc';
  } else {
    sortKey.value = key;
    sortOrder.value = 'asc';
  }
};

const toggleRow = (materialId: string) => {
  if (expandedRows.value.has(materialId)) {
    expandedRows.value.delete(materialId);
  } else {
    expandedRows.value.add(materialId);
    if (!auctionLotsCache[materialId]) {
      fetchSingleAuctionData(materialId);
    }
  }
};

function viewItemDetails(materialId: string) {
  const item = props.itemsByIdMap[materialId];
  if (item && item.data) {
    emit('viewItem', item.data);
  }
}

async function fetchSingleAuctionData(materialId: string) {
  if (isLoading.value || updatingItems.value.has(materialId)) return;
  updatingItems.value.add(materialId);

  try {
    const lots = await fetchAuctionLots(materialId);
    const buyoutLots = lots.filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0);
    auctionLotsCache[materialId] = buyoutLots;

    const data: Partial<MarketItem> = { lastFetched: new Date().toISOString() };
    if (buyoutLots.length > 0) {
      data.auctionQuantity = buyoutLots.reduce((acc, lot) => acc + (lot.amount || 0), 0);
      const cheapestLot = buyoutLots[0];
      if (cheapestLot && cheapestLot.buyoutPrice != null && cheapestLot.amount > 0) {
        data.auctionPrice = cheapestLot.buyoutPrice / cheapestLot.amount;
      } else {
        data.auctionPrice = null;
      }
    } else {
      data.auctionPrice = null;
      data.auctionQuantity = 0;
    }
    emit('updateMarketItem', materialId, data);
  } catch (error) {
    console.error(`Failed to fetch auction data for ${materialId}:`, error);
  } finally {
    updatingItems.value.delete(materialId);
  }
}

async function fetchAllAuctionData() {
  isLoading.value = true;
  progressMessage.value = 'Начинаем обновление...';
  progressPercentage.value = 0;

  const materialsToFetch = [...allMaterials.value];
  const total = materialsToFetch.length;

  for (let i = 0; i < total; i++) {
    const material = materialsToFetch[i];
    progressMessage.value = `(${i + 1}/${total}) Загрузка: ${material.name}`;
    progressPercentage.value = ((i + 1) / total) * 100;
    fetchSingleAuctionData(material.id);
    await new Promise(resolve => setTimeout(resolve, 50));
  }

  progressMessage.value = 'Обновление завершено!';
  isLoading.value = false;
}

function calculateAveragePriceForQuantity(materialId: string): number | null {
  const data = localMarketData.value[materialId];
  const desiredQty = data?.desiredQuantity;
  const lots = auctionLotsCache[materialId] || [];

  if (!desiredQty || desiredQty <= 0 || !lots || lots.length === 0) {
    // If no desired quantity, return the base auction price (cheapest lot)
    return data?.auctionPrice ?? null;
  }

  const validLots = lots
    .filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0 && lot.amount > 0)
    .map(lot => ({ ...lot, pricePerUnit: lot.buyoutPrice! / lot.amount }))
    .sort((a, b) => a.pricePerUnit - b.pricePerUnit);

  if (validLots.length === 0) return null;

  let needed = desiredQty;
  let totalCost = 0;

  for (const lot of validLots) {
    const takeAmount = Math.min(needed, lot.amount);
    totalCost += takeAmount * lot.pricePerUnit;
    needed -= takeAmount;
    if (needed <= 0) break;
  }

  const purchasedAmount = desiredQty - needed;

  if (purchasedAmount > 0) {
      return totalCost / purchasedAmount;
  }
  
  // If we couldn't "buy" any items (e.g., desired quantity is higher than available)
  // still calculate the average price for what IS available.
  const totalAvailable = validLots.reduce((sum, lot) => sum + lot.amount, 0);
  if (totalAvailable > 0) {
    const totalAvailableCost = validLots.reduce((sum, lot) => sum + (lot.buyoutPrice || 0), 0);
    return totalAvailableCost / totalAvailable;
  }

  return null;
}


const displayAuctionPrices = computed(() => {
  const prices: Record<string, number | null> = {};
  for (const id in localMarketData.value) {
    prices[id] = calculateAveragePriceForQuantity(id);
  }
  return prices;
});

function formatPrice(value: number | null) {
  if (value === null || value === undefined) return null;
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value);
}

function formatLastFetched(dateString: string | null) {
  if (!dateString) return 'Никогда';
  const date = new Date(dateString);
  return date.toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
  });
}

function handleInvalidInput(inputId: string) {
  invalidInputs.value.add(inputId);
  setTimeout(() => {
    invalidInputs.value.delete(inputId);
  }, 500);
}

function updateMyPrice(materialId: string) {
  const itemData = localMarketData.value[materialId];
  let newPrice = itemData.myPrice;

  if (newPrice === null || newPrice === undefined || String(newPrice).trim() === '') {
    newPrice = null;
  } else {
    newPrice = Number(newPrice);
    if (isNaN(newPrice)) {
      newPrice = 0;
    }
  }

  if (newPrice !== null && newPrice < 0) {
    handleInvalidInput(materialId + '-myPrice');
    newPrice = 0;
  }

  itemData.myPrice = newPrice;
  emit('updateMarketItem', materialId, { myPrice: newPrice });
}

async function updateDesiredQuantity(materialId: string) {
  const data = localMarketData.value[materialId];
  if (!data) return;

  let newQuantity = data.desiredQuantity;
  if (newQuantity === null || newQuantity === undefined || String(newQuantity).trim() === '') {
    newQuantity = null;
  } else {
    newQuantity = Number(newQuantity);
    if (isNaN(newQuantity)) {
      newQuantity = 0;
    }
  }

  if (newQuantity !== null && newQuantity < 0) {
    newQuantity = 0;
    handleInvalidInput(materialId + '-desired');
  }

  data.desiredQuantity = newQuantity;

  if (newQuantity && newQuantity > 0 && !auctionLotsCache[materialId]) {
    await fetchSingleAuctionData(materialId);
  }

  // Only emit the change in desired quantity. The display will be handled by the computed property.
  // This prevents overwriting the base auctionPrice in the parent state.
  emit('updateMarketItem', materialId, {
    desiredQuantity: newQuantity,
  });
}

const startChangingValue = (changeFn: () => void) => {
  stopChangingValue();
  changeFn();
  timeoutId = window.setTimeout(() => {
    intervalId = window.setInterval(changeFn, 100);
  }, 500);
};

const stopChangingValue = () => {
  if (timeoutId) clearTimeout(timeoutId);
  if (intervalId) clearInterval(intervalId);
  timeoutId = null;
  intervalId = null;
};


function incrementMyPrice(materialId: string) {
  const currentPrice = localMarketData.value[materialId].myPrice ?? 0;
  localMarketData.value[materialId].myPrice = currentPrice + 1;
  updateMyPrice(materialId);
}
function decrementMyPrice(materialId: string) {
  const currentPrice = localMarketData.value[materialId].myPrice ?? 0;
  localMarketData.value[materialId].myPrice = Math.max(0, currentPrice - 1);
  updateMyPrice(materialId);
}
function incrementDesiredQuantity(materialId: string) {
  const currentQty = localMarketData.value[materialId].desiredQuantity ?? 0;
  localMarketData.value[materialId].desiredQuantity = currentQty + 1;
  updateDesiredQuantity(materialId);
}
function decrementDesiredQuantity(materialId: string) {
  const currentQty = localMarketData.value[materialId].desiredQuantity ?? 0;
  localMarketData.value[materialId].desiredQuantity = Math.max(0, currentQty - 1);
  updateDesiredQuantity(materialId);
}


function toggleUseMyPrice(materialId: string) {
  const currentStatus = localMarketData.value[materialId].useMyPrice;
  const newStatus = !currentStatus;
  localMarketData.value[materialId].useMyPrice = newStatus;
  emit('updateMarketItem', materialId, { useMyPrice: newStatus });
}


const handleSave = async () => {
  saveStatus.value = 'saving';
  try {
    const dataToSave = JSON.parse(JSON.stringify(localMarketData.value));
    emit('saveMarketData', dataToSave);
    saveStatus.value = 'success';
  } catch (e) {
    console.error("Failed to save data", e);
    saveStatus.value = 'error';
  } finally {
    setTimeout(() => {
      saveStatus.value = 'idle';
    }, 2000);
  }
};

const saveButtonClass = computed(() => {
  return {
    'status-saving': saveStatus.value === 'saving',
    'status-success': saveStatus.value === 'success',
    'status-error': saveStatus.value === 'error',
  };
});

const saveButtonText = computed(() => {
  switch (saveStatus.value) {
    case 'saving': return 'Сохранение...';
    case 'success': return 'Сохранено!';
    case 'error': return 'Ошибка';
    default: return 'Сохранить "Мои цены"';
  }
});

const priceComparison = computed(() => {
  const comparison: Record<string, 'cheaper' | 'pricier' | 'equal'> = {};
  for (const id in localMarketData.value) {
    const item = localMarketData.value[id];
    const auctionPrice = displayAuctionPrices.value[id];
    if (item.myPrice !== null && auctionPrice !== null) {
      if (item.myPrice < auctionPrice) {
        comparison[id] = 'cheaper';
      } else if (item.myPrice > auctionPrice) {
        comparison[id] = 'pricier';
      } else {
        comparison[id] = 'equal';
      }
    }
  }
  return comparison;
});

function getPriceClass(materialId: string) {
  const comparison = priceComparison.value[materialId];
  return {
    'price-pricier': comparison === 'cheaper',
    'price-cheaper': comparison === 'pricier',
  };
}
</script>

<style scoped>
.table-container {
  max-height: calc(100vh - 200px);
  overflow-y: auto;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.actions-wrapper {
  display: flex;
  gap: 6px;
  justify-content: center;
}

.actions-cell {
  width: 1%;
  white-space: nowrap;
}
</style>