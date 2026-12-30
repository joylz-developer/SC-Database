<template>
  <div id="detailsContainer">
    <button id="backButton" @click="goBack" class="back-button" aria-label="Назад">← Назад</button>
    <LoadingSpinner v-if="isLoadingDetails && !itemDetails" :message="loadingMessage" />
    <div v-else-if="error" class="error-message">{{ error }}</div>
    <div v-else-if="itemDetails" class="details-content">
      <div class="details-header">
        <img
          :src="iconUrl"
          :alt="itemName"
          :class="{ 'header-item-link': viewMode === 'recipeOnly' }"
          :role="viewMode === 'recipeOnly' ? 'link' : undefined"
          :tabindex="viewMode === 'recipeOnly' ? 0 : undefined"
          :title="viewMode === 'recipeOnly' ? `Открыть страницу «${itemName}»` : undefined"
          @click="viewMode === 'recipeOnly' && navigateToAnotherItem(props.itemPath, 'full')"
          @keydown.enter.space.prevent="viewMode === 'recipeOnly' && navigateToAnotherItem(props.itemPath, 'full')"
        />
        <h2 :class="getItemColorClassById(currentItemId)">
          <span
            :class="{ 'header-item-link': viewMode === 'recipeOnly' }"
            :role="viewMode === 'recipeOnly' ? 'link' : undefined"
            :tabindex="viewMode === 'recipeOnly' ? 0 : undefined"
            :title="viewMode === 'recipeOnly' ? `Открыть страницу «${itemName}»` : undefined"
            @click="viewMode === 'recipeOnly' && navigateToAnotherItem(props.itemPath, 'full')"
            @keydown.enter.space.prevent="viewMode === 'recipeOnly' && navigateToAnotherItem(props.itemPath, 'full')"
          >{{ itemName }}</span>
          <span class="item-id-tag" @click.stop="copyId($event, currentItemId)" title="Нажмите, чтобы скопировать ID">#{{ currentItemId }}</span>
          <button
            v-if="viewMode === 'recipeOnly' && currentItemId"
            type="button"
            class="header-auction-btn"
            title="Быстрый просмотр лотов аукциона"
            @click.stop="openHeaderQuickAuction"
          >
            Аукцион
          </button>
        </h2>
      </div>

      <div v-if="viewMode === 'recipeOnly'" class="quantity-input-section">
        <label :for="`quantity-input-${currentItemId}`">Необходимое количество:</label>
        <div class="quantity-controls">
          <button @click="changeQuantityByStacks(-5)" class="quantity-btn">-5</button>
          <button @click="changeQuantityByStacks(-1)" class="quantity-btn">-1</button>
          <input type="number" :id="`quantity-input-${currentItemId}`" v-model.number="desiredOutputQuantity" min="1"
            class="desired-quantity-input" @input="handleQuantityInput" />
          <button @click="changeQuantityByStacks(1)" class="quantity-btn">+1</button>
          <button @click="changeQuantityByStacks(5)" class="quantity-btn">+5</button>
        </div>
      </div>

      <div v-if="viewMode === 'full'" class="details-grid">
        <div class="item-properties-column">
          <div v-if="craftingInfo" class="item-category-info">
            <p><strong>Категория крафта:</strong> {{ craftingInfo.category }} <span
                v-if="craftingInfo.level !== null">(Уровень {{ craftingInfo.level }})</span></p>
            <p v-if="craftingInfo.subcategory"><strong>Подкатегория:</strong> {{ craftingInfo.subcategory }}</p>
          </div>
          <hr v-if="craftingInfo" class="details-separator" />
          <template v-if="itemDetails.infoBlocks && itemDetails.infoBlocks.length > 0">
            <template v-for="(block, index) in itemDetails.infoBlocks" :key="index">
              <table class="details-table"
                v-if="block.elements && block.elements.length > 0 && block.elements.some(el => el.type !== 'usage')">
                <tbody>
                  <template v-for="(element, elIndex) in block.elements" :key="elIndex">
                    <tr v-if="element.type === 'key-value'">
                      <td class="key-cell">{{ element.key?.lines?.ru }}</td>
                      <td class="value-cell">{{ formatInfoBlockValue(element) }}</td>
                    </tr>
                    <tr v-else-if="element.type === 'numeric' || element.type === 'range'">
                       <td class="key-cell" :style="{ color: element.formatted?.nameColor ? '#' + element.formatted.nameColor : 'inherit' }">
                        {{ element.name?.lines?.ru }}
                      </td>
                      <td class="value-cell" :style="{ color: element.formatted?.valueColor ? '#' + element.formatted.valueColor : 'inherit' }">
                        {{ formatInfoBlockValue(element) }}
                      </td>
                    </tr>
                    <tr v-else-if="element.type === 'text' && element.text?.lines?.ru">
                      <td colspan="2" class="full-width-cell">{{ element.text.lines.ru }}</td>
                    </tr>
                  </template>
                </tbody>
              </table>
              <hr
                v-if="index < itemDetails.infoBlocks.length - 1 && block.elements && block.elements.length > 0 && block.elements.some(el => el.type !== 'usage')"
                class="details-separator" />
            </template>
          </template>
        </div>
        <div class="auction-column">
          <div class="auction-header">
            <h3>Аукцион (RU)</h3>
            <div class="auction-toggles">
              <label class="show-price-toggle">
                <input type="checkbox" v-model="showNoBuyout" />
                <span class="custom-checkmark"></span>
                Показать без выкупа
              </label>
              <label class="show-price-toggle">
                <input type="checkbox" v-model="showCurrentPrice" />
                <span class="custom-checkmark"></span>
                Показать текущую цену
              </label>
            </div>
          </div>

          <div v-if="isAuctionLoading" class="auction-loading">Загрузка лотов...</div>
          <div v-else-if="processedAndSortedAuctionData.length > 0" class="auction-table-container">
            <table class="auction-table">
              <thead>
                <tr>
                  <th @click="sortBy('position')" class="sortable">
                    #
                    <span v-if="sortKey === 'position'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('amount')" class="sortable">
                    Кол-во
                    <span v-if="sortKey === 'amount'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('pricePerUnit')" class="sortable">
                    Цена за 1 шт.
                    <span v-if="sortKey === 'pricePerUnit'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th v-if="showCurrentPrice" @click="sortBy('currentPrice')" class="sortable">
                    Текущая цена
                    <span v-if="sortKey === 'currentPrice'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('buyoutPrice')" class="sortable">
                    Цена выкупа
                    <span v-if="sortKey === 'buyoutPrice'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('remainingTime')" class="sortable">
                    Оставшееся время
                    <span v-if="sortKey === 'remainingTime'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <template v-for="row in processedAndSortedAuctionData" :key="row.lotId || row.groupId">
                   <tr v-if="row.isGroup" class="group-header" @click="toggleGroup(row.groupId)" :class="getPriceTierClass(row.pricePerUnit)">
                      <td>{{ row.position }}</td>
                      <td>{{ row.amount }} ({{ row.count }} лотов)</td>
                      <td>{{ formatPricePerUnit(row.buyoutPrice, row.amount) }}</td>
                      <td v-if="showCurrentPrice">—</td>
                      <td>{{ formatPrice(row.buyoutPrice) }}</td>
                      <td>{{ row.remainingTime }}</td>
                    </tr>
                    <tr v-else :class="getPriceTierClass(row.pricePerUnit)">
                      <td>{{ row.position }}</td>
                      <td>{{ row.amount }}</td>
                      <td>{{ formatPricePerUnit(row.buyoutPrice, row.amount) }}</td>
                      <td v-if="showCurrentPrice">{{ formatPrice(row.currentPrice ?? row.startPrice) }}</td>
                      <td>{{ formatPrice(row.buyoutPrice) }}</td>
                      <td>{{ row.remainingTime }}</td>
                    </tr>
                  <template v-if="row.isGroup && expandedGroupIds.has(row.groupId)">
                     <tr v-for="lot in row.lots" :key="lot.lotId" class="grouped-lot" :class="getPriceTierClass(lot.pricePerUnit)">
                      <td></td>
                      <td>{{ lot.amount }}</td>
                      <td>{{ formatPricePerUnit(lot.buyoutPrice, lot.amount) }}</td>
                      <td v-if="showCurrentPrice">{{ formatPrice(lot.currentPrice ?? lot.startPrice) }}</td>
                      <td>{{ formatPrice(lot.buyoutPrice) }}</td>
                      <td>{{ lot.remainingTime }}</td>
                    </tr>
                  </template>
                </template>
              </tbody>
            </table>
          </div>
          <div v-else class="auction-empty">Нет лотов на аукционе.</div>
        </div>
      </div>

      <div v-if="viewMode === 'full' && currentItemId" class="analytics-stack">
        <PriceChart ref="priceChartRef" :item-id="currentItemId" region="ru" :category="itemCategory" :is-artifact="isArtifact"
          @history-updated="handleHistoryUpdated" />
        <SalesHeatmap
          :entries="salesHistoryEntries"
          :can-load-more="salesHistoryMeta.canLoadMore"
          :is-loading="salesHistoryMeta.isLoading"
          @load-more="priceChartRef?.loadMoreHistory()"
        />
        <LotSizeRating
          :entries="salesHistoryEntries"
          :can-load-more="salesHistoryMeta.canLoadMore"
          :is-loading="salesHistoryMeta.isLoading"
          @load-more="priceChartRef?.loadMoreHistory()"
        />
      </div>

      <div class="recipes-and-usage-section">
        <div v-if="recipesProducingCurrentItem.length > 0" class="recipe-section-block">
          <h3>{{ recipesProducingCurrentItem.length > 1 ? 'Рецепты создания' : 'Рецепт создания' }}</h3>
          <div v-if="recipesProducingCurrentItem.length > 1" class="recipe-variant-tabs">
            <button v-for="(recipe, index) in recipesProducingCurrentItem" :key="`tab-${index}`"
              @click="selectedRecipeTabIndex = index"
              :class="['tab-button', { active: selectedRecipeTabIndex === index }]">
              Вариант {{ index + 1 }}
            </button>
          </div>
          <div v-for="(recipe, recipeIdx) in recipesProducingCurrentItem" :key="`recipe-instance-${recipeIdx}`">
            <RecipeTree v-show="selectedRecipeTabIndex === recipeIdx || recipesProducingCurrentItem.length === 1"
              :root-item-id="currentItemId" :recipe="recipe" :target-output-quantity="desiredOutputQuantity"
              :items-by-id-map="itemsByIdMap" :all-recipes="allRecipes" :view-mode="viewMode"
              :owned-items-set="userManuallyOwnedItemsSet" :recipe-selections="userRecipeSelections"
              :total-energy="calculateTotalEnergyForRecipeHeader(recipe)"
              :total-yield="calculateTotalYieldForRecipe(recipe)" @view-item="navigateToAnotherItem"
              @recipe-selection-changed="handleRecipeSelectionUpdate"
              @material-state-changed="handleMaterialStateUpdate" @navigate-to-recipe-view="emitNavigateToRecipeView" />
          </div>
          <BillOfMaterials v-if="viewMode === 'recipeOnly' && currentItemId" :is-loading="isAnyBoMCalculating"
            :bom-result="actualBomResults.get(selectedRecipeTabIndex) || null"
            :owned-items-set="userManuallyOwnedItemsSet" :materials-market-data="materialsMarketData"
            :updating-prices="updatingPrices" @item-owned-toggle="handleBomItemOwnedToggle"
            @update-market-item="handleMarketItemUpdate" @view-item="navigateToAnotherItem"
            @auto-price-request="handleAutoPriceRequest" />

        </div>
        <div v-else-if="viewMode === 'recipeOnly'">
          <p>Для этого предмета нет известных рецептов крафта.</p>
        </div>

        <div v-if="usageInRecipes.length > 0 && viewMode === 'full'" class="usage-section-wrapper">
          <hr class="details-separator" />
          <div class="usage-section">
            <h3>Используется для крафтов:</h3>
            <div class="usage-list">
              <div v-for="usageItem in usageInRecipes" :key="usageItem.data" class="usage-item"
                @click="navigateToAnotherItem(usageItem.data, 'full')" role="button"
                :aria-label="`Открыть детали для ${usageItem.name.lines.ru}`" tabindex="0">
                <img :src="GITHUB_BASE_URL + usageItem.icon" :alt="usageItem.name.lines.ru" />
                <div :class="['usage-item-name', getItemColorClassById(extractIdFromPath(usageItem.data))]">
                  {{ usageItem.name.lines.ru }}
                  <span class="item-id-tag" @click.stop="copyId($event, extractIdFromPath(usageItem.data))">#{{
      extractIdFromPath(usageItem.data) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <QuickAuctionModal
      :visible="headerQuickAuctionVisible"
      :item-id="currentItemId"
      :item-summary="itemsByIdMap[currentItemId]"
      :desired-quantity="desiredOutputQuantity > 0 ? desiredOutputQuantity : 1"
      :read-only="true"
      @close="headerQuickAuctionVisible = false"
      @apply-price="handleHeaderApplyPrice"
      @view-item="navigateToAnotherItem($event, 'full')"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, defineProps, defineEmits, reactive, onMounted, onBeforeUnmount } from 'vue';
import { fetchItemDetails, fetchAuctionLots, GITHUB_BASE_URL } from '../services/dataService';
import type { FullItemData, ItemSummary, Recipe, ItemsByIdMap, ViewMode, BillOfMaterialsResult, Perk, AuctionLot, AuctionDataRow, MaterialsMarketData, MarketItem, InfoElement, AuctionLotGroup } from '../types/stalcraft';
import LoadingSpinner from './LoadingSpinner.vue';
import PriceChart from './PriceChart.vue';
import SalesHeatmap from './SalesHeatmap.vue';
import LotSizeRating from './LotSizeRating.vue';
import RecipeTree from './RecipeTree.vue';
import BillOfMaterials from './BillOfMaterials.vue';
import QuickAuctionModal from './QuickAuctionModal.vue';

const props = defineProps<{
  itemPath: string;
  itemsByIdMap: ItemsByIdMap;
  allRecipes: Recipe[];
  allPerks: Perk[];
  viewMode: ViewMode;
  initialQuantity: number;
  materialsMarketData: MaterialsMarketData;
}>();

const emit = defineEmits<{
  (e: 'viewItem', path: string, mode?: ViewMode, quantity?: number): void;
  (e: 'navigateToRecipeView', path: string, quantity: number): void;
  (e: 'updateMarketItem', itemId: string, data: Partial<MarketItem>): void;
}>();

const itemDetails = ref<FullItemData | null>(null);
const isLoadingDetails = ref<boolean>(true);
const auctionLots = ref<AuctionLot[]>([]);
const isAuctionLoading = ref(true);
const error = ref<string | null>(null);
const loadingMessage = ref<string>("Загрузка деталей предмета...");
const desiredOutputQuantity = ref<number>(1);
const timerId = ref<number | undefined>(undefined);

const userRecipeSelections = reactive(new Map<string, number>());
const userManuallyOwnedItemsSet = reactive(new Set<string>());
const actualBomResults = reactive(new Map<number, BillOfMaterialsResult>());
const isAnyBoMCalculating = ref(false);
const selectedRecipeTabIndex = ref(0);

const showCurrentPrice = ref(false);
const showNoBuyout = ref(false);
const sortKey = ref<string | null>('pricePerUnit');
const sortDirection = ref<'asc' | 'desc'>('asc');
const updatingPrices = ref(new Set<string>());
const expandedGroupIds = ref(new Set<string>());
const salesHistoryEntries = ref<import('../types/stalcraft').PriceHistoryEntry[]>([]);
const salesHistoryMeta = reactive({ canLoadMore: false, isLoading: false });
const priceChartRef = ref<{ loadMoreHistory: () => void } | null>(null);

const handleHistoryUpdated = (
  entries: import('../types/stalcraft').PriceHistoryEntry[],
  meta: { canLoadMore: boolean; isLoading: boolean }
) => {
  salesHistoryEntries.value = entries;
  salesHistoryMeta.canLoadMore = meta.canLoadMore;
  salesHistoryMeta.isLoading = meta.isLoading;
};

const currentItemId = computed(() => props.itemPath?.split('/').pop()?.replace('.json', '') || '');
const itemCategory = computed(() => {
  if (!props.itemPath) return null;
  const parts = props.itemPath.split('/');
  return parts.length > 2 ? parts[2] : null;
});
const isArtifact = computed(() => itemCategory.value === 'artefact');

const artifactQualityMap: Record<number, { name: string; color: string; className: string }> = {
  0: { name: 'Обычное', color: '#9e9e9e', className: 'color-quality-0' },
  1: { name: 'Необычное', color: '#66bb6a', className: 'color-quality-1' },
  2: { name: 'Особое', color: '#42a5f5', className: 'color-quality-2' },
  3: { name: 'Редкое', color: '#ab47bc', className: 'color-quality-3' },
  4: { name: 'Исключительное', color: '#ef5350', className: 'color-quality-4' },
  5: { name: 'Легендарное', color: '#ffa726', className: 'color-quality-5' },
};

const headerQuickAuctionVisible = ref(false);

const openHeaderQuickAuction = () => {
  if (!currentItemId.value) return;
  headerQuickAuctionVisible.value = true;
};

const handleHeaderApplyPrice = (itemId: string, data: Partial<MarketItem>) => {
  emit('updateMarketItem', itemId, data);
};

const fallbackCopyText = (text: string): boolean => {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

const copyId = async (event: MouseEvent, text: string) => {
  const el = event.target as HTMLElement;
  const originalText = el.textContent;
  if (!text) return;

  let copied = false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = fallbackCopyText(text);
    }
  } else {
    copied = fallbackCopyText(text);
  }

  if (copied) {
    el.textContent = 'Скопировано!';
    el.style.color = '#66bb6a';
  } else {
    el.textContent = 'Ошибка!';
    el.style.color = '#ef5350';
  }
  setTimeout(() => {
    el.textContent = originalText;
    el.style.color = '';
  }, 1500);
};


const sortBy = (key: string) => {
  if (sortKey.value === key) {
    sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
  } else {
    sortKey.value = key;
    sortDirection.value = 'asc';
  }
};

const getPricePerUnit = (lot: AuctionLot): number => {
  if (lot.buyoutPrice === null || lot.buyoutPrice === undefined || !lot.amount) return Infinity;
  return lot.buyoutPrice / lot.amount;
};

const priceThresholds = computed(() => {
  const validLots = auctionLots.value.filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0 && lot.amount > 0);
  if (validLots.length < 10) return null;

  const prices = validLots.map(lot => lot.buyoutPrice! / lot.amount).sort((a, b) => a - b);

  const p15_index = Math.floor(prices.length * 0.15);
  const p35_index = Math.floor(prices.length * 0.35);

  return {
    p15: prices[p15_index],
    p35: prices[p35_index],
  };
});

const getPriceTierClass = (pricePerUnit: number | null | undefined): string => {
  if (!priceThresholds.value) return '';
  const tier = getPriceTier(pricePerUnit);
  switch (tier) {
    case 0: return 'price-tier-cheap';
    case 1: return 'price-tier-average';
    case 2: return 'price-tier-expensive';
    default: return '';
  }
}

const getPriceTier = (pricePerUnit: number | null | undefined): number => {
  if (pricePerUnit == null || !priceThresholds.value) return 3; // default/last tier
  if (pricePerUnit <= priceThresholds.value.p15) return 0; // cheap (green)
  if (pricePerUnit <= priceThresholds.value.p35) return 1; // average (yellow)
  return 2; // expensive (red)
};

const toggleGroup = (groupId: string) => {
    if (expandedGroupIds.value.has(groupId)) {
        expandedGroupIds.value.delete(groupId);
    } else {
        expandedGroupIds.value.add(groupId);
    }
};

const processedAndSortedAuctionData = computed<AuctionDataRow[]>(() => {
    if (!auctionLots.value) return [];

    let lotsToProcess = auctionLots.value.map(lot => ({
        ...lot,
        pricePerUnit: getPricePerUnit(lot),
    }));

    if (!showNoBuyout.value) {
        lotsToProcess = lotsToProcess.filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0);
    }

    const groups = new Map<string, AuctionLot[]>();
    const singleLots: AuctionLot[] = [];

    for (const lot of lotsToProcess) {
        if (lot.buyoutPrice == null) {
            singleLots.push(lot);
            continue;
        }
        const key = `${lot.amount}-${lot.buyoutPrice}`;
        if (!groups.has(key)) {
            groups.set(key, []);
        }
        groups.get(key)!.push(lot);
    }

    const dataRows: AuctionDataRow[] = [...singleLots];

    for (const groupLots of groups.values()) {
        if (groupLots.length === 1) {
            dataRows.push(groupLots[0]);
        } else {
            groupLots.sort((a, b) => new Date(a.endTime).getTime() - new Date(b.endTime).getTime());
            const firstLot = groupLots[0];
            dataRows.push({
                isGroup: true,
                groupId: `${firstLot.amount}-${firstLot.buyoutPrice}`,
                lots: groupLots,
                amount: firstLot.amount,
                buyoutPrice: firstLot.buyoutPrice!,
                pricePerUnit: getPricePerUnit(firstLot),
                count: groupLots.length,
                endTime: firstLot.endTime,
                remainingTime: firstLot.remainingTime,
            });
        }
    }

    if (sortKey.value) {
        dataRows.sort((a, b) => {
            let valA: any, valB: any;
            const key = sortKey.value!;

            const getValue = (item: any, sortKey: string) => {
                if (sortKey === 'remainingTime') return new Date(item.endTime).getTime();
                if (sortKey === 'currentPrice' && !item.isGroup) return item.currentPrice ?? item.startPrice;
                return item[sortKey];
            };

            valA = getValue(a, key);
            valB = getValue(b, key);

            const isANull = valA === null || valA === undefined || valA === Infinity;
            const isBNull = valB === null || valB === undefined || valB === Infinity;

            if (isANull && isBNull) return 0;
            if (isANull) return 1;
            if (isBNull) return -1;
            
            if (sortDirection.value === 'asc') {
                return valA > valB ? 1 : valA < valB ? -1 : 0;
            } else {
                return valB > valA ? 1 : valB < valA ? -1 : 0;
            }
        });
    }

    return dataRows.map((row, index) => ({ ...row, position: index + 1 }));
});


const recipesProducingCurrentItem = computed(() => {
  if (!currentItemId.value || !props.allRecipes) return [];
  return props.allRecipes
    .filter(recipe => recipe.result.some(res => res.item === currentItemId.value))
    .map(recipe => {
      const resultEntry = recipe.result.find(res => res.item === currentItemId.value);
      return { ...recipe, resultAmount: resultEntry ? resultEntry.amount : 1 };
    });
});

const currentRecipeToDisplay = computed<Recipe | undefined>(() => {
  if (recipesProducingCurrentItem.value.length === 0) return undefined;
  const validIndex = Math.max(0, Math.min(selectedRecipeTabIndex.value, recipesProducingCurrentItem.value.length - 1));
  return recipesProducingCurrentItem.value[validIndex];
});

const craftingInfo = computed(() => {
  if (!currentRecipeToDisplay.value) return null;
  const recipe = currentRecipeToDisplay.value;
  const categoryName = recipe.category?.lines?.ru;
  const subcategoryName = recipe.subcategory?.lines?.ru;
  let skillLevel = null;
  let skillName = categoryName;

  if (recipe.requirements?.perks) {
    const perkId = Object.keys(recipe.requirements.perks)[0];
    if (perkId) {
      skillLevel = recipe.requirements.perks[perkId];
      const perkDetails = props.allPerks.find(p => p.id === perkId);
      if (perkDetails) skillName = perkDetails.name.lines.ru;
    }
  }
  if (!categoryName) return null;
  return { category: skillName, subcategory: subcategoryName, level: skillLevel };
});

function debounce<T extends (...args: any[]) => void>(fn: T, delay: number) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  return function (this: any, ...args: Parameters<T>) {
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => { fn.apply(this, args); }, delay);
  };
}

const extractIdFromPath = (path: string): string => path?.split('/').pop()?.replace('.json', '') || '';

const colorStringToClass = (colorString?: string): string => {
  if (!colorString) return 'color-rank-default';
  let processedString = colorString.toLowerCase().replace('rank_', '');
  return 'color-rank-' + processedString;
};

const getItemColorClassById = (itemId?: string): string => {
  if (!itemId) return 'color-rank-default';
  const item = props.itemsByIdMap[itemId];
  return colorStringToClass(item?.color);
};

const formatPrice = (price: number | null | undefined): string => {
  if (price === null || price === undefined) return '—';
  const numericPrice = Number(price);
  if (isNaN(numericPrice)) return '—';
  return new Intl.NumberFormat('ru-RU').format(numericPrice);
};

const formatPricePerUnit = (buyoutPrice: number | null | undefined, amount: number): string => {
  if (buyoutPrice === null || buyoutPrice === undefined || !amount) {
    return '—';
  }
  const numericPrice = Number(buyoutPrice);
  const numericAmount = Number(amount);
  if (isNaN(numericPrice) || isNaN(numericAmount) || numericAmount === 0) {
    return '—';
  }
  const pricePerUnit = numericPrice / numericAmount;

  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(pricePerUnit);
};


const formatRemainingTime = (endTimeString?: string): string => {
  if (!endTimeString) return "—";
  const endTime = new Date(endTimeString).getTime();
  if (isNaN(endTime)) return "Неверная дата";

  const now = Date.now();
  let totalSeconds = Math.floor((endTime - now) / 1000);

  if (totalSeconds <= 0) {
    return "Завершен";
  }

  const days = Math.floor(totalSeconds / 86400);
  totalSeconds %= 86400;
  const hours = Math.floor(totalSeconds / 3600);
  totalSeconds %= 3600;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  const hoursStr = hours.toString().padStart(2, '0');
  const minutesStr = minutes.toString().padStart(2, '0');
  const secondsStr = seconds.toString().padStart(2, '0');

  if (days > 0) {
    return `${days}д ${hoursStr}:${minutesStr}:${secondsStr}`;
  }
  return `${hoursStr}:${minutesStr}:${secondsStr}`;
};

const updateRemainingTimes = () => {
  auctionLots.value = auctionLots.value.map(lot => ({
    ...lot,
    remainingTime: formatRemainingTime(lot.endTime)
  }));
};

const startTimer = () => {
  stopTimer();
  updateRemainingTimes();
  timerId.value = window.setInterval(updateRemainingTimes, 1000);
};

const stopTimer = () => {
  if (timerId.value) {
    clearInterval(timerId.value);
    timerId.value = undefined;
  }
};

let loadRequestId = 0;

const loadDetailsAndAuction = (path: string) => {
  const currentRequestId = ++loadRequestId;
  isLoadingDetails.value = true;
  isAuctionLoading.value = true;
  itemDetails.value = null;
  auctionLots.value = [];
  const itemId = extractIdFromPath(path);

  loadingMessage.value = `Загрузка: ${props.itemsByIdMap[itemId]?.name?.lines?.ru || itemId}...`;
  error.value = null;

  fetchItemDetails(path)
    .then(fetchedDetails => {
      if (currentRequestId !== loadRequestId) return;
      itemDetails.value = fetchedDetails;
    })
    .catch(err => {
      if (currentRequestId !== loadRequestId) return;
      console.error(`Ошибка загрузки деталей для (${path}):`, err);
      error.value = 'Не удалось загрузить данные предмета.';
      itemDetails.value = null;
    })
    .finally(() => {
      if (currentRequestId !== loadRequestId) return;
      isLoadingDetails.value = false;
    });

  fetchAuctionLots(itemId)
    .then(fetchedLots => {
      if (currentRequestId !== loadRequestId) return;
      auctionLots.value = fetchedLots.map((lot, index) => ({
        ...lot,
        remainingTime: formatRemainingTime(lot.endTime),
        position: index + 1
      }));

      if (auctionLots.value.length > 0) {
        startTimer();
      }
    })
    .catch(err => {
      if (currentRequestId !== loadRequestId) return;
      console.error(`Ошибка загрузки аукциона для (${itemId}):`, err);
      auctionLots.value = [];
    })
    .finally(() => {
      if (currentRequestId !== loadRequestId) return;
      isAuctionLoading.value = false;
    });
};

watch(() => props.itemPath, (newItemPath, oldItemPath) => {
  stopTimer();
  selectedRecipeTabIndex.value = 0;
  if (newItemPath) {
    if (newItemPath !== oldItemPath || !itemDetails.value || itemDetails.value.id !== currentItemId.value) {
      loadDetailsAndAuction(newItemPath);
      userRecipeSelections.clear();
    }
  } else {
    itemDetails.value = null;
    error.value = null;
    userRecipeSelections.clear();
  }
}, { immediate: true });


onBeforeUnmount(() => {
  stopTimer();
});

watch(() => props.viewMode, (newViewMode, oldViewMode) => {
  if (newViewMode !== oldViewMode) {
    stopTimer();
    if (auctionLots.value.length > 0) {
      startTimer();
    }
  }
});

watch([() => props.initialQuantity, recipesProducingCurrentItem], ([newInitialQuantity, recipes]) => {
  if (props.viewMode === 'recipeOnly') {
    const quantityFromProp = Number(newInitialQuantity);
    const firstRecipe = recipes[0];
    const defaultStackSize = firstRecipe ? firstRecipe.resultAmount : 1;

    // If the initial quantity is the default of 1 (e.g., from a URL without a ?qty= param)
    // and the recipe produces more than 1 item per craft, default to one full stack.
    // Otherwise, respect the quantity passed in props.
    if (quantityFromProp === 1 && defaultStackSize > 1) {
      desiredOutputQuantity.value = defaultStackSize;
    } else {
      desiredOutputQuantity.value = quantityFromProp > 0 ? quantityFromProp : 1;
    }
  }
}, { immediate: true });

const iconUrl = computed(() => {
  const itemSummary = props.itemsByIdMap[currentItemId.value || ''];
  if (itemSummary?.icon) return GITHUB_BASE_URL + itemSummary.icon;
  if (props.itemPath) return GITHUB_BASE_URL + props.itemPath.replace('/items/', '/icons/').replace('.json', '.png');
  return '/vite.svg';
});

const itemName = computed(() => {
  const summary = props.itemsByIdMap[currentItemId.value || ''];
  if (summary) return summary.name?.lines?.ru || 'Н/Д';
  return itemDetails.value?.name?.lines?.ru || 'Н/Д';
});

const changeQuantityByStacks = (stacks: number) => {
  const stackSize = currentRecipeToDisplay.value?.resultAmount || 1;
  if (stackSize <= 0) return;

  const currentCrafts = Math.ceil(desiredOutputQuantity.value / stackSize);
  let newCrafts = currentCrafts + stacks;

  newCrafts = Math.max(1, newCrafts);

  desiredOutputQuantity.value = newCrafts * stackSize;
};

const handleQuantityInput = (event: Event) => {
  const input = event.target as HTMLInputElement;
  let numValue = parseInt(input.value, 10);
  if (isNaN(numValue) || numValue < 1) {
    if (desiredOutputQuantity.value < 1 || isNaN(desiredOutputQuantity.value)) {
      desiredOutputQuantity.value = 1;
    }
  }
};

const calculateTotalYieldForRecipe = (recipe: { resultAmount: number }): number => {
  const currentDesiredQuantity = desiredOutputQuantity.value > 0 ? desiredOutputQuantity.value : 1;
  if (recipe.resultAmount <= 0) return 0;
  const craftsNeeded = Math.ceil(currentDesiredQuantity / recipe.resultAmount);
  return craftsNeeded * recipe.resultAmount;
};

const calculateTotalEnergyForRecipeHeader = (recipe: { resultAmount: number; energy: number }): number => {
  if (props.viewMode === 'recipeOnly') {
    const qty = desiredOutputQuantity.value > 0 ? desiredOutputQuantity.value : 1;
    if (recipe.resultAmount <= 0) return recipe.energy;
    const craftsNeeded = Math.ceil(qty / recipe.resultAmount);
    return craftsNeeded * recipe.energy;
  } else {
    return recipe.energy;
  }
};

const usageInRecipes = computed(() => {
  if (!currentItemId.value || !props.allRecipes) return [];
  const usedIn: ItemSummary[] = [];
  const seenResultItems = new Set<string>();
  props.allRecipes.forEach(recipe => {
    if (recipe.ingredients.some(ing => ing.item === currentItemId.value)) {
      recipe.result.forEach(res => {
        if (!seenResultItems.has(res.item)) {
          const resultItemData = props.itemsByIdMap[res.item];
          if (resultItemData) {
            usedIn.push(resultItemData);
            seenResultItems.add(res.item);
          }
        }
      });
    }
  });
  return usedIn.sort((a, b) => a.name.lines.ru.localeCompare(b.name.lines.ru));
});

const goBack = () => { window.history.back(); };
const navigateToAnotherItem = (path?: string, mode: ViewMode = 'full') => { if (path) { emit('viewItem', path, mode); } };
const emitNavigateToRecipeView = (path: string, quantity: number) => { emit('navigateToRecipeView', path, quantity > 0 ? quantity : 1); };

function generateBillOfMaterials(
  bomRootItemId: string,
  desiredRootOutput: number,
  rootRecipeForBoM: Recipe,
  allRecipes: Recipe[],
  itemsByIdMap: ItemsByIdMap,
  pathBasedRecipeSelections: Map<string, number>,
  manuallyOwnedItems: Set<string>
): BillOfMaterialsResult {

  const rawMaterialsMap = new Map<string, number>();
  const ownedSkippedMap = new Map<string, number>();
  const producedItemsMap = new Map<string, number>();
  const consumedAsIngredientMap = new Map<string, number>();
  const availablePool = new Map<string, number>();
  const cyclicMaterialsSet = new Set<string>();
  const cyclicReasonsMap = new Map<string, Set<string>>();
  const resolvedGlobalRecipeIndex = new Map<string, number>(pathBasedRecipeSelections);
  let currentTotalEnergy = 0;

  // Determine a consistent global recipe per itemId when none is explicitly selected:
  // if any branch makes recipe #0 cyclic, prefer the first non-cyclic recipe across all branches.
  function resolveDefaultRecipes(currentNodeId: string, processingStack: Set<string>): void {
    if (manuallyOwnedItems.has(currentNodeId)) return;
    const isRoot = processingStack.size === 0;
    if (isRoot) {
      const nextStack = new Set(processingStack).add(currentNodeId);
      for (const ing of rootRecipeForBoM.ingredients) {
        resolveDefaultRecipes(ing.item, nextStack);
      }
      return;
    }

    const availableRecipes = allRecipes.filter(r => r.result.some(res => res.item === currentNodeId));
    if (availableRecipes.length === 0) return;

    const firstNonCyclicIndex = availableRecipes.findIndex(
      r => !r.ingredients.some(ing => processingStack.has(ing.item))
    );

    if (!pathBasedRecipeSelections.has(currentNodeId)) {
      const existingDefault = resolvedGlobalRecipeIndex.get(currentNodeId);
      if (existingDefault === undefined) {
        if (firstNonCyclicIndex >= 0) {
          resolvedGlobalRecipeIndex.set(currentNodeId, firstNonCyclicIndex);
        }
      } else if (
        firstNonCyclicIndex >= 0 &&
        availableRecipes[existingDefault]?.ingredients.some(ing => processingStack.has(ing.item))
      ) {
        resolvedGlobalRecipeIndex.set(currentNodeId, firstNonCyclicIndex);
      }
    }

    const chosenIdx = resolvedGlobalRecipeIndex.get(currentNodeId) ?? (firstNonCyclicIndex >= 0 ? firstNonCyclicIndex : 0);
    const chosenRecipe = availableRecipes[chosenIdx] || availableRecipes[0];
    if (!chosenRecipe || chosenRecipe.ingredients.some(ing => processingStack.has(ing.item))) return;

    const nextStack = new Set(processingStack).add(currentNodeId);
    for (const ing of chosenRecipe.ingredients) {
      resolveDefaultRecipes(ing.item, nextStack);
    }
  }

  resolveDefaultRecipes(bomRootItemId, new Set());

  function processNode(currentNodeId: string, amountNeeded: number, currentPath: string, processingStack: Set<string>): void {
    if (manuallyOwnedItems.has(currentNodeId)) {
      ownedSkippedMap.set(currentNodeId, (ownedSkippedMap.get(currentNodeId) || 0) + amountNeeded);
      return;
    }

    const isRoot = processingStack.size === 0;
    const availableRecipes = allRecipes.filter(r => r.result.some(res => res.item === currentNodeId));
    if (!isRoot && availableRecipes.length === 0) {
      rawMaterialsMap.set(currentNodeId, (rawMaterialsMap.get(currentNodeId) || 0) + amountNeeded);
      return;
    }

    // Reuse excess intermediate items produced by earlier branches before crafting more.
    let remainingToCraft = amountNeeded;
    if (!isRoot) {
      const available = availablePool.get(currentNodeId) || 0;
      if (available > 0) {
        const usedFromPool = Math.min(available, remainingToCraft);
        availablePool.set(currentNodeId, available - usedFromPool);
        remainingToCraft -= usedFromPool;
      }
      if (remainingToCraft <= 0) {
        return;
      }
    }

    let chosenRecipe: Recipe | undefined;
    if (isRoot) {
      chosenRecipe = rootRecipeForBoM;
    } else {
      const firstNonCyclicIndex = availableRecipes.findIndex(
        r => !r.ingredients.some(ing => processingStack.has(ing.item))
      );
      let selectedRecipeIndex = resolvedGlobalRecipeIndex.get(currentNodeId);
      if (selectedRecipeIndex === undefined) {
        selectedRecipeIndex = firstNonCyclicIndex >= 0 ? firstNonCyclicIndex : 0;
      } else if (
        firstNonCyclicIndex >= 0 &&
        availableRecipes[selectedRecipeIndex]?.ingredients.some(ing => processingStack.has(ing.item))
      ) {
        selectedRecipeIndex = firstNonCyclicIndex;
      }
      chosenRecipe = availableRecipes[selectedRecipeIndex] || availableRecipes[0];
    }

    if (!chosenRecipe) {
      rawMaterialsMap.set(currentNodeId, (rawMaterialsMap.get(currentNodeId) || 0) + remainingToCraft);
      return;
    }

    const isNodeCyclic = chosenRecipe.ingredients.some(ing => processingStack.has(ing.item));
    if (isNodeCyclic) {
      rawMaterialsMap.set(currentNodeId, (rawMaterialsMap.get(currentNodeId) || 0) + remainingToCraft);
      cyclicMaterialsSet.add(currentNodeId);
      const reasons = cyclicReasonsMap.get(currentNodeId) || new Set<string>();
      for (const ing of chosenRecipe.ingredients) {
        if (processingStack.has(ing.item)) {
          reasons.add(itemsByIdMap[ing.item]?.name?.lines?.ru || ing.item);
        }
      }
      cyclicReasonsMap.set(currentNodeId, reasons);
      return;
    }

    const resultEntry = chosenRecipe.result.find(r => r.item === currentNodeId);
    const resultAmountPerCraft = resultEntry ? Math.max(1, resultEntry.amount) : 1;
    const craftsNeeded = Math.ceil(remainingToCraft / resultAmountPerCraft);
    const totalYield = craftsNeeded * resultAmountPerCraft;

    if (!isRoot && totalYield > remainingToCraft) {
      availablePool.set(currentNodeId, (availablePool.get(currentNodeId) || 0) + (totalYield - remainingToCraft));
    }

    producedItemsMap.set(currentNodeId, (producedItemsMap.get(currentNodeId) || 0) + totalYield);
    currentTotalEnergy += craftsNeeded * chosenRecipe.energy;

    const newProcessingStack = new Set(processingStack).add(currentNodeId);

    for (const [index, ingredient] of chosenRecipe.ingredients.entries()) {
      const ingredientAmountNeeded = craftsNeeded * ingredient.amount;
      const childPath = `${currentPath}/${ingredient.item}_${index}`;

      consumedAsIngredientMap.set(ingredient.item, (consumedAsIngredientMap.get(ingredient.item) || 0) + ingredientAmountNeeded);

      processNode(ingredient.item, ingredientAmountNeeded, childPath, newProcessingStack);
    }
  }

  processNode(bomRootItemId, desiredRootOutput, bomRootItemId, new Set());

  const surplusMaterialsMap = new Map<string, number>();
  for (const [itemId, produced] of producedItemsMap.entries()) {
    const consumed = consumedAsIngredientMap.get(itemId) || 0;
    if (produced > consumed) {
      surplusMaterialsMap.set(itemId, produced - consumed);
    }
  }

  // The root item is not a "surplus" material, only its overproduction is.
  // So, we remove it from the general surplus calculation first.
  surplusMaterialsMap.delete(bomRootItemId);

  // Then, add back any overproduction of the root item.
  const rootRecipeYield = rootRecipeForBoM.result.find(r => r.item === bomRootItemId)?.amount ?? 1;
  const rootCraftsNeeded = Math.ceil(desiredRootOutput / rootRecipeYield);
  const rootTotalYield = rootCraftsNeeded * rootRecipeYield;
  if (rootTotalYield > desiredRootOutput) {
    surplusMaterialsMap.set(bomRootItemId, rootTotalYield - desiredRootOutput);
  }

  const finalBom: BillOfMaterialsResult = {
    rawMaterials: new Map(),
    surplusMaterials: new Map(),
    ownedSkippedMaterials: new Map(),
    totalEnergy: currentTotalEnergy,
    cyclicMaterials: cyclicMaterialsSet,
    cyclicReasons: new Map(),
  };

  rawMaterialsMap.forEach((amount, id) => finalBom.rawMaterials.set(id, { amount, summary: itemsByIdMap[id] }));
  surplusMaterialsMap.forEach((amount, id) => finalBom.surplusMaterials.set(id, { amount, summary: itemsByIdMap[id] }));
  ownedSkippedMap.forEach((amount, id) => finalBom.ownedSkippedMaterials.set(id, { amount, summary: itemsByIdMap[id] }));
  cyclicReasonsMap.forEach((reasons, id) => finalBom.cyclicReasons!.set(id, Array.from(reasons)));

  return finalBom;
}

const debouncedRecalculateBoM = debounce(() => {
  if (props.viewMode !== 'recipeOnly' || !currentItemId.value || !currentRecipeToDisplay.value) {
    actualBomResults.clear();
    isAnyBoMCalculating.value = false;
    return;
  }
  isAnyBoMCalculating.value = true;

  const currentRecipe = currentRecipeToDisplay.value;
  const bom = generateBillOfMaterials(
    currentItemId.value,
    desiredOutputQuantity.value,
    currentRecipe,
    props.allRecipes,
    props.itemsByIdMap,
    userRecipeSelections,
    userManuallyOwnedItemsSet
  );
  actualBomResults.set(selectedRecipeTabIndex.value, bom);

  setTimeout(() => {
    isAnyBoMCalculating.value = false;
  }, 100);

}, 200);

watch([
  () => props.viewMode,
  desiredOutputQuantity,
  selectedRecipeTabIndex,
  () => Array.from(userRecipeSelections.entries()),
  () => Array.from(userManuallyOwnedItemsSet.values())
],
  debouncedRecalculateBoM,
  { deep: true, immediate: true }
);

const handleRecipeSelectionUpdate = (_nodePath: string, itemId: string, recipeIndex: number) => {
  userRecipeSelections.set(itemId, recipeIndex);
};

const handleMaterialStateUpdate = (itemId: string, isOwned: boolean) => {
  if (isOwned) {
    userManuallyOwnedItemsSet.add(itemId);
  } else {
    userManuallyOwnedItemsSet.delete(itemId);
  }
};

const handleBomItemOwnedToggle = (itemId: string, isOwned: boolean) => {
  handleMaterialStateUpdate(itemId, isOwned);
};

const handleMarketItemUpdate = (itemId: string, data: Partial<MarketItem>) => {
  emit('updateMarketItem', itemId, data);
};

const handleAutoPriceRequest = async (itemId: string, desiredQuantity: number) => {
  updatingPrices.value.add(itemId);
  try {
    const lots = await fetchAuctionLots(itemId, true);
    const buyoutLots = lots
      .filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0 && lot.amount > 0)
      .map(lot => ({ ...lot, pricePerUnit: lot.buyoutPrice! / lot.amount }))
      .sort((a, b) => a.pricePerUnit - b.pricePerUnit);

    let avgPrice: number | null = null;
    const availableQty = buyoutLots.reduce((sum, lot) => sum + lot.amount, 0);

    if (buyoutLots.length > 0) {
      let needed = desiredQuantity;
      let totalCost = 0;

      for (const lot of buyoutLots) {
        if (needed <= 0) break;
        const takeAmount = Math.min(needed, lot.amount);
        totalCost += takeAmount * lot.pricePerUnit;
        needed -= takeAmount;
      }

      const purchasedAmount = desiredQuantity - needed;

      if (purchasedAmount > 0) {
        avgPrice = totalCost / purchasedAmount;
      } else {
        const totalAvailable = buyoutLots.reduce((sum, lot) => sum + lot.amount, 0);
        if (totalAvailable > 0) {
            const totalAvailableCost = buyoutLots.reduce((sum, lot) => sum + (lot.buyoutPrice || 0), 0);
            avgPrice = totalAvailableCost / totalAvailable;
        } else {
            avgPrice = null;
        }
      }
    }

    const data: Partial<MarketItem> = {
      auctionPrice: avgPrice !== null ? Math.round(avgPrice) : null,
      auctionQuantity: availableQty,
      lastFetched: new Date().toISOString(),
      useMyPrice: false,
    };
    emit('updateMarketItem', itemId, data);

  } catch (e) {
    console.error(`Failed to fetch auto price for ${itemId}`, e);
  } finally {
    updatingPrices.value.delete(itemId);
  }
};

const formatInfoBlockValue = (element: InfoElement) => {
  const key = (element.key || element.name)?.lines?.ru;
  
  if (key === 'Эко-качество' && typeof element.value === 'number' && artifactQualityMap[element.value]) {
    return artifactQualityMap[element.value].name;
  }
  
  if (element.type === 'key-value') {
    return element.value?.lines?.ru || '';
  }
  
  if (element.type === 'numeric' || element.type === 'range') {
    // The JSON response for formatted.value is not a Translation object, but an object with language keys.
    const formattedValueObject = element.formatted?.value as any;
    if (formattedValueObject && typeof formattedValueObject === 'object' && 'ru' in formattedValueObject) {
      return formattedValueObject.ru;
    }
    return ''; 
  }
  
  return (element.value as any)?.lines?.ru || '';
};
</script>

<style>
/* Styles are defined in src/assets/styles/global.css */
</style>

<style scoped>
.header-item-link {
  cursor: pointer;
  transition: opacity var(--transition-fast), color var(--transition-fast);
  text-decoration: underline;
  text-decoration-color: transparent;
  text-underline-offset: 4px;
}

.header-item-link:hover,
.header-item-link:focus-visible {
  text-decoration-color: currentColor;
  opacity: 0.9;
  outline: none;
}

.header-auction-btn {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.01em;
  color: var(--accent);
  background-color: var(--accent-soft);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-sm);
  cursor: pointer;
  vertical-align: middle;
  transition: background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);
}

.header-auction-btn:hover,
.header-auction-btn:focus-visible {
  background-color: var(--accent);
  color: #0b0d11;
  border-color: var(--accent);
  outline: none;
}
</style>