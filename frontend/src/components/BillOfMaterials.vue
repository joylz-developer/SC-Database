<template>
  <div class="bill-of-materials-section">
    <div v-if="isLoading" class="bom-loading-overlay">
      <div class="bom-spinner"></div>
      <p class="loading-text">Подведение итогов...</p>
    </div>
    <template v-if="bomResult">
      <h4>Итоги для этого варианта рецепта:</h4>
      <div class="bill-of-materials-layout">
        <div class="bom-main-column">
          <div class="materials-column">
            <h5>Необходимые ресурсы:</h5>
            <ul v-if="sortedRawMaterials.length > 0" class="summary-list">
              <li v-for="([id, data]) in sortedRawMaterials" :key="`raw-${id}`" class="summary-list-item">
                <div class="item-info clickable" @click="viewItemDetails(data.summary)" role="button" tabindex="0" @keydown.enter.space="viewItemDetails(data.summary)">
                  <label :for="`bom-owned-checkbox-raw-${id}`" class="custom-checkbox-label" @click.stop>
                    <input type="checkbox" :checked="ownedItemsSet.has(id)"
                      @change="handleBomItemOwnedToggle(id, ($event.target as HTMLInputElement).checked)"
                      :id="`bom-owned-checkbox-raw-${id}`" class="owned-checkbox-hidden" />
                    <span class="custom-checkbox-styled"></span>
                  </label>
                  <img :src="getItemIcon(data.summary)" :alt="data.summary?.name.lines.ru || id" class="summary-icon" />
                  <span class="item-name" :class="getItemColorClass(data.summary)">{{ data.summary?.name.lines.ru || id }}</span>
                </div>
                <div class="item-data">
                  <span>x{{ data.amount }}</span>
                  <div class="price-controls">
                    <button @click="handleAutoPriceRequest(id, data.amount)" 
                            :disabled="updatingPrices.has(id)"
                            class="control-button auto-price-button"
                            title="Рассчитать среднюю цену за необходимое количество">
                      <span v-if="updatingPrices.has(id)" class="spinner-small"></span>
                      <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="auction-icon">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v17.25m0 0c-1.472 0-2.882.265-4.185.75M12 20.25c1.472 0 2.882.265-4.185.75M18.75 4.97A48.416 48.416 0 0 0 12 4.5c-2.291 0-4.545.16-6.75.47m13.5 0c1.01.143 2.01.317 3 .52m-3-.52v16.5m-13.5-16.5v16.5m13.5 0a48.417 48.417 0 0 1-13.5 0" />
                      </svg>
                    </button>
                    <button @click="toggleUseMyPrice(id)" class="price-source-button" :class="{
                      'manual': materialsMarketData[id]?.useMyPrice,
                      'auction': !materialsMarketData[id]?.useMyPrice
                    }"
                      :title="materialsMarketData[id]?.useMyPrice ? 'Использовать цену с аукциона' : 'Использовать свою цену'">
                      {{ materialsMarketData[id]?.useMyPrice ? 'МОЯ' : 'АУК' }}
                    </button>
                    <input :id="`my-price-input-${id}`" type="number" :value="getEffectivePrice(id)"
                      @change="updateMyPrice(id, $event)" class="price-input" placeholder="—" />
                  </div>
                  <span class="cost-cell total-cost-cell">{{ formatPrice(getEffectivePrice(id) * data.amount) }}</span>
                </div>
              </li>
            </ul>
            <p v-else>Все ресурсы отмечены как имеющиеся или не требуются.</p>
          </div>
          
          <div class="owned-materials-column">
            <h5>Обязательные материалы</h5>
            <ul v-if="sortedOwnedMaterials.length > 0" class="summary-list">
              <li v-for="([id, data]) in sortedOwnedMaterials" :key="`owned-${id}`" class="summary-list-item">
                <div class="item-info clickable" @click="viewItemDetails(data.summary)" role="button" tabindex="0" @keydown.enter.space="viewItemDetails(data.summary)">
                  <label :for="`bom-owned-checkbox-skipped-${id}`" class="custom-checkbox-label" @click.stop>
                    <input type="checkbox" :checked="ownedItemsSet.has(id)"
                      @change="handleBomItemOwnedToggle(id, ($event.target as HTMLInputElement).checked)"
                      :id="`bom-owned-checkbox-skipped-${id}`" class="owned-checkbox-hidden" />
                    <span class="custom-checkbox-styled"></span>
                  </label>
                  <img :src="getItemIcon(data.summary)" :alt="data.summary?.name.lines.ru || id" class="summary-icon" />
                  <span class="item-name" :class="getItemColorClass(data.summary)">{{ data.summary?.name.lines.ru || id }}</span>
                </div>
                <div class="item-data">
                  <span>x{{ data.amount }}</span>
                   <div class="price-controls">
                     <button @click="handleAutoPriceRequest(id, data.amount)" 
                            :disabled="updatingPrices.has(id)"
                            class="control-button auto-price-button"
                            title="Рассчитать среднюю цену за необходимое количество">
                      <span v-if="updatingPrices.has(id)" class="spinner-small"></span>
                      <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="auction-icon">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v17.25m0 0c-1.472 0-2.882.265-4.185.75M12 20.25c1.472 0 2.882.265-4.185.75M18.75 4.97A48.416 48.416 0 0 0 12 4.5c-2.291 0-4.545.16-6.75.47m13.5 0c1.01.143 2.01.317 3 .52m-3-.52v16.5m-13.5-16.5v16.5m13.5 0a48.417 48.417 0 0 1-13.5 0" />
                      </svg>
                    </button>
                    <button @click="toggleUseMyPrice(id)" class="price-source-button" :class="{
                      'manual': materialsMarketData[id]?.useMyPrice,
                      'auction': !materialsMarketData[id]?.useMyPrice
                    }"
                      :title="materialsMarketData[id]?.useMyPrice ? 'Использовать цену с аукциона' : 'Использовать свою цену'">
                      {{ materialsMarketData[id]?.useMyPrice ? 'МОЯ' : 'АУК' }}
                    </button>
                    <input :id="`my-price-input-owned-${id}`" type="number" :value="getEffectivePrice(id)"
                      @change="updateMyPrice(id, $event)" class="price-input" placeholder="—" />
                  </div>
                  <span class="cost-cell total-cost-cell">{{ formatPrice(getEffectivePrice(id) * data.amount) }}</span>
                </div>
              </li>
            </ul>
            <p v-else>Нет материалов, учтенных как имеющиеся.</p>
          </div>

          <div class="cost-and-energy-column">
            <h5>Полная стоимость крафта</h5>
            <div class="energy-cost-input-group">
              <label for="energy-price-input">Цена за 1k энергии:</label>
              <input id="energy-price-input" type="number" v-model.number="energyPrice" @change="handleEnergyPriceUpdate" min="0" placeholder="0"/>
            </div>
            <div v-if="totalCost.isComplete">
              <p class="cost-breakdown">
                <span>Стоимость материалов:</span>
                <strong>{{ formatPrice(totalMaterialsCost.cost) }}</strong>
              </p>
              <p class="cost-breakdown">
                <span>Стоимость энергии ({{ formatPrice(bomResult.totalEnergy) }} ед.):</span>
                <strong>{{ formatPrice(totalEnergyCost) }}</strong>
              </p>
              <hr class="cost-separator"/>
              <p class="total-cost-summary">
                <span>Итого:</span>
                <strong>{{ formatPrice(totalCost.cost) }}</strong>
              </p>
            </div>
            <p v-else class="total-cost-incomplete">
              Невозможно рассчитать (не все цены заданы)
            </p>
          </div>
        </div>

        <div class="bom-side-column">
          <div class="surplus-column">
            <h5>Излишки производства:</h5>
            <ul v-if="bomResult.surplusMaterials.size > 0" class="summary-list">
              <li v-for="([id, data]) in bomResult.surplusMaterials" :key="`surplus-${id}`" class="summary-list-item">
                <div class="item-info clickable" @click="viewItemDetails(data.summary)" role="button" tabindex="0" @keydown.enter.space="viewItemDetails(data.summary)">
                  <img :src="getItemIcon(data.summary)" :alt="data.summary?.name.lines.ru || id" class="summary-icon" />
                  <span class="item-name" :class="getItemColorClass(data.summary)">{{ data.summary?.name.lines.ru || id }}</span>
                </div>
                <span class="surplus-amount">x {{ data.amount }}</span>
              </li>
            </ul>
            <p v-else>Излишков не будет.</p>
          </div>
        </div>
      </div>
    </template>
    <p v-else-if="!isLoading">Нет данных для итогов.</p>
  </div>
</template>

<script setup lang="ts">
import { defineProps, defineEmits, computed, ref, watch, onMounted } from 'vue';
import type { BillOfMaterialsResult, ItemSummary, MaterialsMarketData, MarketItem } from '../types/stalcraft';
import { GITHUB_BASE_URL } from '../services/dataService';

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
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value);
}

const getEffectivePrice = (itemId: string): number | null => {
  const marketInfo = props.materialsMarketData[itemId];
  if (!marketInfo) return null;
  if (marketInfo.useMyPrice && marketInfo.myPrice !== null) {
    return marketInfo.myPrice;
  }
  return marketInfo.auctionPrice ?? null;
};

const sortedRawMaterials = computed(() => {
  if (!props.bomResult) return [];
  return Array.from(props.bomResult.rawMaterials.entries()).sort(([, a], [, b]) => {
    return (a.summary?.name.lines.ru || '').localeCompare(b.summary?.name.lines.ru || '');
  });
});

const sortedOwnedMaterials = computed(() => {
  if (!props.bomResult) return [];
  return Array.from(props.bomResult.ownedSkippedMaterials.entries()).sort(([, a], [, b]) => {
    return (a.summary?.name.lines.ru || '').localeCompare(b.summary?.name.lines.ru || '');
  });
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
/* Scoped styles are now in global.css to be shared with MaterialsMarket if needed */
.item-info {
  display: flex;
  align-items: center;
  gap: 8px;
}
.clickable {
  cursor: pointer;
  border-radius: 4px;
  padding: 2px 4px;
  margin: -2px -4px; /* Compensate for padding to not shift layout */
}
.clickable:hover, .clickable:focus-visible {
  background-color: rgba(255, 255, 255, 0.05);
  outline: none;
}
.clickable:hover .item-name, .clickable:focus-visible .item-name {
  color: #f2c200 !important;
}
.auction-icon {
  width: 18px;
  height: 18px;
}
</style>