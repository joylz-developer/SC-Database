<template>
  <div class="container">
    <header class="title-container">
      <div class="brand-group">
        <div class="brand-mark" aria-hidden="true">SC</div>
        <div>
          <h1 v-if="appView === 'list'">База данных Stalcraft</h1>
          <h1 v-else-if="appView === 'bonus'">Бонусы крафта</h1>
          <h1 v-else-if="appView === 'materials'">Рынок материалов</h1>
          <h1 v-else>Детали предмета</h1>
          <span class="title-subtitle">STALCRAFT · Explore DB</span>
        </div>
      </div>
      <nav class="nav-buttons" aria-label="Основная навигация">
        <button @click="goHome" :class="['nav-button', { active: appView === 'list' }]"
          aria-label="Поиск">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          Поиск
        </button>
        <button @click="navigateToBonusPage" :class="['nav-button', { active: appView === 'bonus' }]"
          aria-label="Настройка бонусов крафта">
          Бонусы крафта
        </button>
        <button @click="navigateToMaterialsMarket" :class="['nav-button', { active: appView === 'materials' }]"
          aria-label="Рынок материалов">
          Рынок материалов
        </button>
      </nav>
    </header>

    <div v-if="appView === 'list'" class="search-and-filter-controls">
      <div class="search-container">
        <span class="search-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        </span>
        <input type="text" v-model="searchTerm" id="appSearchInput" placeholder="Поиск по названию предмета..."
          aria-label="Поиск предметов" @input="scrollToTop" />
        <button v-if="searchTerm" @click="clearSearch" class="clear-search-button" aria-label="Очистить поиск">
          &#x2715;
        </button>
      </div>
      <button @click="isFilterPanelOpen = true" class="open-filters-button">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>
        Фильтры
        <span v-if="activeFiltersList.length > 0" class="filter-badge">{{ activeFiltersList.length }}</span>
      </button>
    </div>

    <!-- Active Filters Display -->
    <div v-if="appView === 'list' && activeFiltersList.length > 0" class="active-filters-display">
      <span v-for="filter in activeFiltersList" :key="filter.key" class="filter-tag">
        {{ filter.label }}
        <button @click="removeFilter(filter)" class="remove-tag-button"
          :aria-label="`Удалить фильтр ${filter.label}`">&#x2715;</button>
      </span>
    </div>

    <div v-if="appView === 'list' && !isLoading && allItems.length > 0" class="results-meta">
      <span>Найдено предметов: {{ filteredItems.length }} (показано {{ displayedItems.length }})</span>
    </div>

    <!-- Filter Panel -->
    <div v-if="isFilterPanelOpen" class="overlay" @click="isFilterPanelOpen = false"></div>
    <div class="filter-sidebar" :class="{ 'is-open': isFilterPanelOpen }">
      <div class="sidebar-top-bar">
        <h2>Фильтры и сортировка</h2>
        <button @click="isFilterPanelOpen = false" class="close-sidebar-button"
          aria-label="Закрыть панель фильтров">&times;</button>
      </div>
      <div class="filters-container-sidebar">
        <div class="filter-group">
          <div class="filter-header">
            <h3>Категории</h3>
            <button @click="resetCategoryFilters" class="reset-button"
              v-if="activeCategoryFilters.size > 0">Сбросить</button>
          </div>
          <div class="filter-buttons">
            <button v-for="(name, key) in categories" :key="key" @click="toggleCategoryFilter(key as string)"
              :class="['filter-button', { active: activeCategoryFilters.has(key as string) }]">
              {{ name }}
            </button>
          </div>
        </div>
        <div class="filter-group">
          <div class="filter-header">
            <h3>Ранг</h3>
            <button @click="resetRankFilters" class="reset-button" v-if="activeRankFilters.size > 0">Сбросить</button>
          </div>
          <div class="filter-buttons">
            <button v-for="(name, key) in ranks" :key="key" @click="toggleRankFilter(key as string)"
              :class="['filter-button', { active: activeRankFilters.has(key as string) }]">
              {{ name }}
            </button>
          </div>
        </div>
        <div class="filter-group">
          <div class="filter-header">
            <h3>Крафт</h3>
            <button @click="resetCraftFilter" class="reset-button" v-if="craftFilter !== null">Сбросить</button>
          </div>
          <div class="filter-buttons">
            <button @click="toggleCraftFilter('craftable')"
              :class="['filter-button', { active: craftFilter === 'craftable' }]">
              Крафтится
            </button>
            <button @click="toggleCraftFilter('non-craftable')"
              :class="['filter-button', { active: craftFilter === 'non-craftable' }]">
              Не крафтится
            </button>
          </div>
        </div>
        <div class="filter-group">
          <div class="filter-header">
            <h3>Сортировка</h3>
            <button @click="resetSort" class="reset-button" v-if="activeSort">Сбросить</button>
          </div>
          <div class="filter-buttons">
            <button @click="setSort('name_asc')" :class="['filter-button', { active: activeSort === 'name_asc' }]">
              По наименованию (А-Я)
            </button>
            <button @click="setSort('name_desc')" :class="['filter-button', { active: activeSort === 'name_desc' }]">
              По наименованию (Я-А)
            </button>
            <button @click="setSort('rank_asc')" :class="['filter-button', { active: activeSort === 'rank_asc' }]">
              По рангу (возр.)
            </button>
            <button @click="setSort('rank_desc')" :class="['filter-button', { active: activeSort === 'rank_desc' }]">
              По рангу (уб.)
            </button>
          </div>
        </div>
      </div>
    </div>


    <div v-if="isLoading" class="loading-message">Загрузка данных...</div>
    <div v-else-if="error" class="error-message">{{ error }}</div>
    <div v-else class="content-area">

      <ItemDetails v-if="appView === 'details' && selectedItemPath" :key="selectedItemPath + '-' + currentViewMode"
        :item-path="selectedItemPath" :items-by-id-map="itemsByIdMap" :all-recipes="recipeData.recipes"
        :all-perks="recipeData.perks" :view-mode="currentViewMode" :initial-quantity="currentInitialQuantity"
        :materials-market-data="materialsMarketData" @view-item="navigateToItem"
        @navigate-to-recipe-view="navigateToRecipeView" @update-market-item="handleMarketItemUpdate" />

      <BonusCrafting v-else-if="appView === 'bonus'" :recipes="recipeData.recipes" :perks="recipeData.perks"
        :items-by-id-map="itemsByIdMap" :initial-bonus-data="bonusData" />

      <MaterialsMarket v-else-if="appView === 'materials'" :items-by-id-map="itemsByIdMap"
        :all-recipes="recipeData.recipes" :market-data="materialsMarketData" @update-market-item="handleMarketItemUpdate"
        @save-market-data="handleSaveMarketData" @view-item="navigateToItem" />


      <div v-else class="list-view-wrapper">
        <KeepAlive>
          <ItemList v-if="displayedItems.length > 0" :items-to-display="displayedItems" @show-details="navigateToItem"
            @load-more="loadMoreItems" />
        </KeepAlive>
        <div
          v-if="allItems.length > 0 && filteredItems.length === 0 && (searchTerm.trim() || activeCategoryFilters.size > 0 || activeRankFilters.size > 0 || craftFilter)"
          class="info-message">
          Ничего не найдено по вашему запросу.
        </div>
        <div v-if="allItems.length === 0 && !isLoading" class="info-message">
          Список предметов пуст. Попробуйте обновить страницу или проверьте консоль на наличие ошибок.
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue';
import ItemList from './components/ItemList.vue';
import ItemDetails from './components/ItemDetails.vue';
import BonusCrafting from './components/BonusCrafting.vue';
import MaterialsMarket from './components/MaterialsMarket.vue';
import { fetchItems, fetchRecipes, fetchBonusData, fetchMaterialsMarketData, saveMaterialsMarketData } from './services/dataService';
import type { ItemSummary, RecipeData, ItemsByIdMap, ViewMode, BonusData, MaterialsMarketData, MarketItem } from './types/stalcraft';

const PAGE_SIZE = 60;

const allItems = ref<ItemSummary[]>([]);
const recipeData = ref<RecipeData>({ recipes: [], perks: [] });
const bonusData = ref<BonusData>({});
const materialsMarketData = ref<MaterialsMarketData>({});
const itemsByIdMap = ref<ItemsByIdMap>({});
const selectedItemPath = ref<string | null>(null);
const isLoading = ref<boolean>(true);
const error = ref<string | null>(null);
const searchTerm = ref('');
const isFilterPanelOpen = ref(false);

const activeCategoryFilters = ref(new Set<string>());
const activeRankFilters = ref(new Set<string>());
const craftFilter = ref<'craftable' | 'non-craftable' | null>(null);
const craftableItemIds = ref(new Set<string>());
const ingredientItemIds = ref(new Set<string>());
const activeSort = ref<string | null>(null);


const categories: Record<string, string> = {
  weapon: 'Оружие',
  armor: 'Броня',
  containers: 'Контейнеры',
  backpacks: 'Рюкзаки',
  device: 'Устройства',
  artefact: 'Артефакты',
  medicine: 'Медицина',
  bullet: 'Патроны',
  attachment: 'Обвесы',
  weapon_modules: 'Модули',
  grenade: 'Гранаты',
  food: 'Еда',
  drink: 'Напитки',
  misc: 'Материалы',
  cosmetics: 'Косметика',
  other: 'Прочее',
};

const ranks: Record<string, string> = {
  DEFAULT: 'Обычный',
  RANK_NEWBIE: 'Новичок',
  RANK_STALKER: 'Сталкер',
  RANK_VETERAN: 'Ветеран',
  RANK_MASTER: 'Мастер',
  RANK_LEGEND: 'Легенда',
};

const rankOrder: Record<string, number> = {
  'DEFAULT': 0,
  'RANK_NEWBIE': 1,
  'RANK_STALKER': 2,
  'RANK_VETERAN': 3,
  'RANK_MASTER': 4,
  'RANK_LEGEND': 5,
};

const sortLabels: Record<string, string> = {
  'name_asc': 'По наименованию (А-Я)',
  'name_desc': 'По наименованию (Я-А)',
  'rank_asc': 'По рангу (возр.)',
  'rank_desc': 'По рангу (уб.)',
};

const appView = ref<'list' | 'details' | 'bonus' | 'materials'>('list');

const activeFiltersList = computed(() => {
  const list: { type: string, key: string, label: string }[] = [];

  activeCategoryFilters.value.forEach(key => {
    list.push({ type: 'category', key, label: categories[key] || key });
  });

  activeRankFilters.value.forEach(key => {
    list.push({ type: 'rank', key, label: ranks[key] || key });
  });

  if (craftFilter.value) {
    list.push({ type: 'craft', key: craftFilter.value, label: craftFilter.value === 'craftable' ? 'Крафтится' : 'Не крафтится' });
  }

  if (activeSort.value) {
    list.push({ type: 'sort', key: activeSort.value, label: `Сортировка: ${sortLabels[activeSort.value]}` });
  }

  return list;
});

const removeFilter = (filter: { type: string, key: string }) => {
  switch (filter.type) {
    case 'category':
      activeCategoryFilters.value.delete(filter.key);
      break;
    case 'rank':
      activeRankFilters.value.delete(filter.key);
      break;
    case 'craft':
      resetCraftFilter();
      break;
    case 'sort':
      resetSort();
      break;
  }
};


const toggleCategoryFilter = (category: string) => {
  const newSet = new Set(activeCategoryFilters.value);
  if (newSet.has(category)) {
    newSet.delete(category);
  } else {
    newSet.add(category);
  }
  activeCategoryFilters.value = newSet;
};

const resetCategoryFilters = () => {
  activeCategoryFilters.value = new Set();
};

const toggleRankFilter = (rank: string) => {
  const newSet = new Set(activeRankFilters.value);
  if (newSet.has(rank)) {
    newSet.delete(rank);
  } else {
    newSet.add(rank);
  }
  activeRankFilters.value = newSet;
};

const resetRankFilters = () => {
  activeRankFilters.value = new Set();
};

const toggleCraftFilter = (filter: 'craftable' | 'non-craftable') => {
  if (craftFilter.value === filter) {
    craftFilter.value = null;
  } else {
    craftFilter.value = filter;
  }
}

const resetCraftFilter = () => {
  craftFilter.value = null;
}

const setSort = (method: string) => {
  activeSort.value = activeSort.value === method ? null : method;
};

const resetSort = () => {
  activeSort.value = null;
};

const currentViewMode = ref<ViewMode>('full');
const currentInitialQuantity = ref<number>(1);
const displayedItems = ref<ItemSummary[]>([]);


const hasMoreItems = computed(() => displayedItems.value.length < filteredItems.value.length);

const scrollToTop = () => {
  if (appView.value === 'list') {
    window.scrollTo(0, 0);
  }
};

const handleHashChange = () => {
  const hash = window.location.hash;
  if (hash.startsWith('#/recipe/')) {
    const parts = hash.substring('#/recipe/'.length).split('?qty=');
    const path = decodeURIComponent(parts[0]);
    const quantity = parts[1] ? parseInt(parts[1], 10) : 1;

    selectedItemPath.value = path;
    currentViewMode.value = 'recipeOnly';
    currentInitialQuantity.value = isNaN(quantity) ? 1 : quantity;
    appView.value = 'details';
    isFilterPanelOpen.value = false;

  } else if (hash.startsWith('#/item/')) {
    const path = decodeURIComponent(hash.substring('#/item/'.length));
    selectedItemPath.value = path;
    currentViewMode.value = 'full';
    currentInitialQuantity.value = 1;
    appView.value = 'details';
    isFilterPanelOpen.value = false;
  } else if (hash.startsWith('#/bonus')) {
    selectedItemPath.value = null;
    appView.value = 'bonus';
    isFilterPanelOpen.value = false;
  } else if (hash.startsWith('#/materials')) {
    selectedItemPath.value = null;
    appView.value = 'materials';
    isFilterPanelOpen.value = false;
  } else {
    selectedItemPath.value = null;
    appView.value = 'list';
  }
  if (appView.value === 'details') {
    scrollToTop();
  }
};

const navigateToItem = (path: string, mode: ViewMode = 'full', quantity: number = 1) => {
  let newHash = '';
  if (mode === 'recipeOnly') {
    newHash = `#/recipe/${encodeURIComponent(path)}?qty=${quantity}`;
  } else {
    newHash = `#/item/${encodeURIComponent(path)}`;
  }

  if (window.location.hash !== newHash) {
    window.location.hash = newHash;
  } else {
    handleHashChange();
  }
};

const navigateToRecipeView = (path: string, quantity: number = 1) => {
  navigateToItem(path, 'recipeOnly', quantity);
};

const navigateToBonusPage = () => {
  window.location.hash = '#/bonus';
};

const navigateToMaterialsMarket = () => {
  window.location.hash = '#/materials';
};


const goHome = () => {
  searchTerm.value = '';
  activeCategoryFilters.value = new Set();
  activeRankFilters.value = new Set();
  craftFilter.value = null;
  activeSort.value = null;
  window.location.hash = '#/';
};

watch(searchTerm, (newSearchTerm) => {
  if (selectedItemPath.value && newSearchTerm.trim()) {
    goHome();
  }
});

onMounted(async () => {
  try {
    isLoading.value = true;
    error.value = null;
    const [itemsData, recipesDataResponse, bonusDataResponse, marketDataResponse] = await Promise.all([
      fetchItems(),
      fetchRecipes(),
      fetchBonusData(),
      fetchMaterialsMarketData()
    ]);
    allItems.value = itemsData;
    recipeData.value = recipesDataResponse;
    bonusData.value = bonusDataResponse;
    materialsMarketData.value = marketDataResponse;

    const map: ItemsByIdMap = {};
    itemsData.forEach(item => {
      const id = item.data.split('/').pop()?.replace('.json', '');
      if (id) {
        map[id] = item;
      }
    });
    itemsByIdMap.value = map;

    const craftableIds = new Set<string>();
    const ingredientIds = new Set<string>();
    recipesDataResponse.recipes.forEach(recipe => {
      recipe.result.forEach(res => {
        craftableIds.add(res.item);
      });
      recipe.ingredients.forEach(ing => {
        ingredientIds.add(ing.item);
      });
    });
    craftableItemIds.value = craftableIds;
    ingredientItemIds.value = ingredientIds;

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);

  } catch (err) {
    console.error("Ошибка загрузки данных:", err);
    error.value = "Не удалось загрузить данные. Пожалуйста, попробуйте позже.";
  } finally {
    isLoading.value = false;
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('hashchange', handleHashChange);
});

const filteredItems = computed(() => {
  const lowerSearchTerm = searchTerm.value.trim().toLowerCase();
  const extractIdFromPath = (path: string): string => path.split('/').pop()?.replace('.json', '') || '';

  let items = allItems.value.filter(item => {
    // Rank filter
    if (activeRankFilters.value.size > 0 && !activeRankFilters.value.has(item.color)) {
      return false;
    }

    // Category filter
    const pathParts = item.data.split('/');
    let itemCategory = pathParts[2];
    if (itemCategory === 'supply' && pathParts.length > 4) {
      itemCategory = pathParts[3];
    }
    if (activeCategoryFilters.value.size > 0 && !activeCategoryFilters.value.has(itemCategory)) {
      return false;
    }

    // Craft filter
    if (craftFilter.value) {
      const itemId = extractIdFromPath(item.data);
      if (craftFilter.value === 'craftable') {
        if (!craftableItemIds.value.has(itemId)) {
          return false;
        }
      }
      if (craftFilter.value === 'non-craftable') {
        if (craftableItemIds.value.has(itemId) || !ingredientItemIds.value.has(itemId)) {
          return false;
        }
      }
    }

    // Search term filter
    if (lowerSearchTerm && !item.name?.lines?.ru?.toLowerCase().includes(lowerSearchTerm)) {
      return false;
    }

    return true;
  });

  if (activeSort.value) {
    items.sort((a, b) => {
      const nameA = a.name?.lines?.ru?.toLowerCase() || '';
      const nameB = b.name?.lines?.ru?.toLowerCase() || '';
      const rankA = rankOrder[a.color] ?? -1;
      const rankB = rankOrder[b.color] ?? -1;

      switch (activeSort.value) {
        case 'name_asc':
          return nameA.localeCompare(nameB);
        case 'name_desc':
          return nameB.localeCompare(nameA);
        case 'rank_asc':
          return rankA - rankB;
        case 'rank_desc':
          return rankB - rankA;
        default:
          return 0;
      }
    });
  }

  return items;
});

watch(filteredItems, (newFilteredList) => {
  displayedItems.value = newFilteredList.slice(0, PAGE_SIZE);
  if (appView.value === 'list') {
    scrollToTop();
  }
}, { immediate: true });

const loadMoreItems = () => {
  if (isLoading.value || !hasMoreItems.value) return;
  const currentLength = displayedItems.value.length;
  const nextItems = filteredItems.value.slice(currentLength, currentLength + PAGE_SIZE);
  displayedItems.value.push(...nextItems);
};

const clearSearch = () => {
  searchTerm.value = '';
};

const handleSaveMarketData = async (data: MaterialsMarketData) => {
  materialsMarketData.value = data;
  try {
    await saveMaterialsMarketData(data);
  } catch (e) {
    console.error("Failed to save market data from App.vue", e);
  }
};

const handleMarketItemUpdate = async (itemId: string, updatedData: Partial<MarketItem>) => {
  if (!materialsMarketData.value[itemId]) {
    materialsMarketData.value[itemId] = {
      myPrice: null,
      auctionPrice: null,
      auctionQuantity: null,
      useMyPrice: false,
      lastFetched: null,
      desiredQuantity: null,
    };
  }
  Object.assign(materialsMarketData.value[itemId], updatedData);
  materialsMarketData.value = { ...materialsMarketData.value }; // Trigger reactivity
  try {
    await saveMaterialsMarketData(materialsMarketData.value);
  } catch (e) {
    console.error(`Failed to update market item ${itemId}`, e);
  }
};

</script>

<style>
/* Styles are defined in src/assets/styles/global.css */
</style>