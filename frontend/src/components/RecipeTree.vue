<template>
  <div v-if="recipe" class="recipe-instance">
    <div class="recipe-controls">
      <div class="recipe-meta">
        <div class="recipe-icon-box">
          <img :src="getItemIcon(rootItemId)" :alt="rootItemName" class="recipe-header-icon" />
        </div>
        <strong class="recipe-title" :class="getItemColorClassById(rootItemId)">{{ rootItemName }}</strong>
        <span class="meta-chip" v-if="viewMode === 'recipeOnly'">
          Выход: <b>{{ totalYield }} шт.</b>
        </span>
        <span class="meta-chip" v-else-if="viewMode === 'full' && recipe.resultAmount > 1">
          За крафт: <b>×{{ recipe.resultAmount }}</b>
        </span>
        <span class="meta-chip energy" v-if="viewMode === 'recipeOnly'">
          Энергия: <b>{{ formatNumber(totalEnergy) }}</b>
        </span>
        <span class="meta-chip energy" v-else>
          Энергия: <b>{{ formatNumber(recipe.energy) }}</b>
        </span>
      </div>
      <div class="recipe-actions">
        <button @click="expandAllNodes" class="tree-action-btn">Развернуть всё</button>
        <button @click="collapseAllNodes" class="tree-action-btn">Свернуть всё</button>
        <button v-if="viewMode === 'full'" @click="emitNavigateToRecipeView"
          class="view-recipe-separately-button">
          Калькулятор крафта →
        </button>
      </div>
    </div>
    <div class="tree-search-wrap">
      <div class="tree-search-bar">
        <span class="tree-search-icon" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </span>
        <input
          v-model="materialSearchQuery"
          type="text"
          class="tree-search-input"
          placeholder="Поиск по материалам в ветке крафта..."
          aria-label="Поиск по материалам в ветке крафта"
          @focus="isSearchOpen = true"
          @blur="handleSearchBlur"
          @keydown.esc="closeSearchDropdown"
        />
        <span v-if="activeSearchMaterial" class="tree-search-active-chip">
          <span :class="getItemColorClassById(activeSearchMaterial.itemId)">{{ activeSearchMaterial.name }}</span>
          <span v-if="activeSearchMaterial.occurrences.length > 1" class="match-counter">
            {{ activeOccurrenceIdx + 1 }}/{{ activeSearchMaterial.occurrences.length }}
          </span>
          <button
            v-if="activeSearchMaterial.occurrences.length > 1"
            type="button"
            class="match-next-btn"
            title="Перейти к следующему вхождению"
            @click="cycleNextOccurrence"
          >
            →
          </button>
        </span>
        <button
          v-if="materialSearchQuery || activeSearchItemId"
          type="button"
          class="tree-search-clear"
          title="Сбросить поиск и подсветку"
          aria-label="Сбросить поиск и подсветку"
          @click="clearMaterialSearch"
        >
          ×
        </button>
      </div>

      <div v-if="isSearchOpen && filteredMaterials.length > 0" class="tree-search-dropdown" role="listbox">
        <button
          v-for="mat in filteredMaterials"
          :key="`mat-opt-${mat.itemId}`"
          type="button"
          class="tree-search-option"
          :class="{ active: activeSearchItemId === mat.itemId }"
          role="option"
          @mousedown.prevent="selectMaterial(mat)"
        >
          <img :src="mat.icon" :alt="mat.name" class="ts-opt-icon" />
          <span class="ts-opt-name" :class="mat.colorClass">{{ mat.name }}</span>
          <span class="item-id-tag">#{{ mat.itemId }}</span>
          <span class="ts-opt-meta">
            <span v-if="mat.occurrences.length > 1" class="ts-opt-branches">
              {{ mat.occurrences.length }} {{ pluralBranches(mat.occurrences.length) }}
            </span>
            <span class="ts-opt-type" :class="{ craftable: mat.isCraftable }">
              {{ mat.isCraftable ? 'крафт' : 'ресурс' }}
            </span>
          </span>
        </button>
      </div>
      <div v-else-if="isSearchOpen && materialSearchQuery.trim()" class="tree-search-dropdown tree-search-empty">
        Материалы по запросу «{{ materialSearchQuery.trim() }}» не найдены.
      </div>
    </div>

    <div class="ingredients-tree">
      <RecipeNode v-for="(ingredient, index) in recipe.ingredients"
        :key="`${rootItemId}-ing-${ingredient.item}-${index}`"
        :node-path="`${rootItemId}/${ingredient.item}_${index}`" :item-id="ingredient.item"
        :base-amount-per-craft="ingredient.amount" :parent-craft-output="recipe.resultAmount"
        :target-amount="calculateChildTargetAmount(ingredient.amount)" :items-by-id-map="itemsByIdMap"
        :all-recipes="allRecipes" :depth="0" :item-icon-base-url="GITHUB_BASE_URL"
        :processing-stack="new Set([rootItemId])" :owned-items-set-from-parent="ownedItemsSet"
        :ancestor-is-owned="false" :ultimate-root-item-id="rootItemId" :expand-all-signal="expandAllSignal"
        :expand-collapse-trigger-key="expandCollapseTriggerKey"
        :reveal-ancestor-paths="revealAncestorPaths"
        :highlight-node-path="highlightNodePath"
        :highlight-item-id="activeSearchItemId"
        :reveal-trigger-key="revealTriggerKey"
        :recipe-selections="recipeSelections"
        @view-item="handleViewItem"
        @recipe-selection-changed="handleRecipeSelection" @material-state-changed="handleMaterialState" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, defineProps, defineEmits } from 'vue';
import type { Recipe, ItemsByIdMap, ViewMode } from '../types/stalcraft';
import RecipeNode from './RecipeNode.vue';
import { GITHUB_BASE_URL } from '../services/dataService';

interface MaterialOccurrence {
  nodePath: string;
  ancestorPaths: string[];
}

interface SearchableMaterial {
  itemId: string;
  name: string;
  nameEn: string;
  icon: string;
  colorClass: string;
  isCraftable: boolean;
  occurrences: MaterialOccurrence[];
}

const props = defineProps<{
    rootItemId: string;
    recipe: Recipe | undefined;
    targetOutputQuantity: number;
    itemsByIdMap: ItemsByIdMap;
    allRecipes: Recipe[];
    viewMode: ViewMode;
    ownedItemsSet: Set<string>;
    recipeSelections?: Map<string, number>;
    totalEnergy: number;
    totalYield: number;
}>();

const emit = defineEmits<{
  (e: 'viewItem', path: string): void;
  (e: 'recipeSelectionChanged', nodePath: string, itemId: string, recipeIndex: number): void;
  (e: 'materialStateChanged', itemId: string, isOwned: boolean): void;
  (e: 'navigateToRecipeView', path: string, quantity: number): void;
}>();

const expandCollapseTriggerKey = ref(0);
const expandAllSignal = ref(true);

const materialSearchQuery = ref('');
const isSearchOpen = ref(false);
const activeSearchItemId = ref('');
const activeOccurrenceIdx = ref(0);
const revealAncestorPaths = ref<Set<string>>(new Set());
const highlightNodePath = ref('');
const revealTriggerKey = ref(0);

const rootItemSummary = computed(() => props.itemsByIdMap[props.rootItemId]);
const rootItemName = computed(() => rootItemSummary.value?.name.lines.ru || props.rootItemId);

const getItemIcon = (itemId: string): string => props.itemsByIdMap[itemId]?.icon ? GITHUB_BASE_URL + props.itemsByIdMap[itemId].icon : '/vite.svg';
const getItemColorClassById = (itemId: string): string => {
  const item = props.itemsByIdMap[itemId];
  if (!item?.color) return 'color-rank-default';
  return 'color-rank-' + item.color.toLowerCase().replace('rank_', '');
};

const searchableMaterials = computed<SearchableMaterial[]>(() => {
  if (!props.recipe) return [];
  const map = new Map<string, SearchableMaterial>();
  // Force reactivity when user changes any inline recipe selection
  const selections = props.recipeSelections ? Array.from(props.recipeSelections.entries()) : [];
  const selectionsMap = new Map(selections);

  const walk = (
    itemId: string,
    nodePath: string,
    ancestorPaths: string[],
    stack: Set<string>
  ) => {
    const isRecursive = stack.has(itemId);
    const availableRecipes = props.allRecipes.filter(r => r.result.some(res => res.item === itemId));
    const isCraftable = !isRecursive && availableRecipes.some(r => !r.ingredients.some(ing => stack.has(ing.item)));

    let entry = map.get(itemId);
    if (!entry) {
      const summary = props.itemsByIdMap[itemId];
      entry = {
        itemId,
        name: summary?.name?.lines?.ru || itemId,
        nameEn: summary?.name?.lines?.en || '',
        icon: getItemIcon(itemId),
        colorClass: getItemColorClassById(itemId),
        isCraftable,
        occurrences: [],
      };
      map.set(itemId, entry);
    } else if (isCraftable) {
      entry.isCraftable = true;
    }

    entry.occurrences.push({
      nodePath,
      ancestorPaths: [...ancestorPaths],
    });

    if (!isCraftable || availableRecipes.length === 0) return;

    let selectedIdx = selectionsMap.get(itemId);
    const firstNonCyclic = availableRecipes.findIndex(r => !r.ingredients.some(ing => stack.has(ing.item)));
    if (selectedIdx === undefined) {
      selectedIdx = firstNonCyclic >= 0 ? firstNonCyclic : 0;
    } else if (
      firstNonCyclic >= 0 &&
      availableRecipes[selectedIdx]?.ingredients.some(ing => stack.has(ing.item))
    ) {
      selectedIdx = firstNonCyclic;
    }
    const chosen = availableRecipes[Math.max(0, Math.min(selectedIdx, availableRecipes.length - 1))];
    if (!chosen || chosen.ingredients.some(ing => stack.has(ing.item))) return;

    const nextStack = new Set(stack).add(itemId);
    const nextAncestors = [...ancestorPaths, nodePath];
    chosen.ingredients.forEach((ing, idx) => {
      walk(ing.item, `${nodePath}/${ing.item}_${idx}`, nextAncestors, nextStack);
    });
  };

  const rootStack = new Set([props.rootItemId]);
  props.recipe.ingredients.forEach((ing, idx) => {
    walk(ing.item, `${props.rootItemId}/${ing.item}_${idx}`, [], rootStack);
  });

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
});

const filteredMaterials = computed(() => {
  const q = materialSearchQuery.value.trim().toLowerCase();
  if (!q) return searchableMaterials.value;
  return searchableMaterials.value.filter(mat =>
    mat.name.toLowerCase().includes(q) ||
    mat.nameEn.toLowerCase().includes(q) ||
    mat.itemId.toLowerCase().includes(q)
  );
});

const activeSearchMaterial = computed(() =>
  searchableMaterials.value.find(m => m.itemId === activeSearchItemId.value) || null
);

const triggerRevealForMaterial = (mat: SearchableMaterial, occurrenceIndex: number) => {
  const ancestors = new Set<string>();
  mat.occurrences.forEach(occ => {
    occ.ancestorPaths.forEach(p => ancestors.add(p));
  });
  revealAncestorPaths.value = ancestors;
  activeSearchItemId.value = mat.itemId;
  activeOccurrenceIdx.value = occurrenceIndex;
  highlightNodePath.value = mat.occurrences[occurrenceIndex]?.nodePath || '';
  revealTriggerKey.value++;
};

const selectMaterial = (mat: SearchableMaterial) => {
  const nextIdx =
    activeSearchItemId.value === mat.itemId && mat.occurrences.length > 1
      ? (activeOccurrenceIdx.value + 1) % mat.occurrences.length
      : 0;
  materialSearchQuery.value = mat.name;
  isSearchOpen.value = false;
  triggerRevealForMaterial(mat, nextIdx);
};

const cycleNextOccurrence = () => {
  const mat = activeSearchMaterial.value;
  if (!mat || mat.occurrences.length <= 1) return;
  const nextIdx = (activeOccurrenceIdx.value + 1) % mat.occurrences.length;
  triggerRevealForMaterial(mat, nextIdx);
};

const clearMaterialSearch = () => {
  materialSearchQuery.value = '';
  activeSearchItemId.value = '';
  activeOccurrenceIdx.value = 0;
  highlightNodePath.value = '';
  revealAncestorPaths.value = new Set();
  revealTriggerKey.value = 0;
  isSearchOpen.value = false;
};

const handleSearchBlur = () => {
  setTimeout(() => {
    isSearchOpen.value = false;
  }, 120);
};

const closeSearchDropdown = () => {
  isSearchOpen.value = false;
};

const pluralBranches = (n: number): string => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'ветка';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'ветки';
  return 'веток';
};

const expandAllNodes = () => {
    expandAllSignal.value = true;
    expandCollapseTriggerKey.value++;
};
const collapseAllNodes = () => {
    expandAllSignal.value = false;
    expandCollapseTriggerKey.value++;
};

const handleViewItem = (path: string) => emit('viewItem', path);
const handleRecipeSelection = (nodePath: string, itemId: string, recipeIndex: number) => {
    emit('recipeSelectionChanged', nodePath, itemId, recipeIndex);
};
const handleMaterialState = (itemId: string, isOwned: boolean) => emit('materialStateChanged', itemId, isOwned);
const emitNavigateToRecipeView = () => {
    if (rootItemSummary.value) {
        emit('navigateToRecipeView', rootItemSummary.value.data, 1);
    }
};

const calculateChildTargetAmount = (ingredientBaseAmount: number): number => {
    if (!props.recipe) return 0;
    const recipeOutput = props.recipe.resultAmount || 1;
    const craftsNeededForParent = Math.ceil(props.targetOutputQuantity / recipeOutput);
    return craftsNeededForParent * ingredientBaseAmount;
};

const formatNumber = (val: number): string => new Intl.NumberFormat('ru-RU').format(val);
</script>

<style scoped>
.recipe-instance {
  border: 1px solid var(--border-subtle);
  padding: 20px;
  border-radius: var(--radius-lg);
  background-color: var(--bg-surface);
  box-shadow: var(--shadow-sm);
}

.recipe-controls {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border-subtle);
  flex-wrap: wrap;
  gap: 12px;
}

.recipe-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 14px;
}

.recipe-icon-box {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-md);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.recipe-header-icon {
  width: 28px;
  height: 28px;
  object-fit: contain;
}

.recipe-title {
  font-size: 16px;
  font-weight: 600;
  margin-right: 4px;
}

.meta-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  color: var(--text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.meta-chip b {
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-weight: 600;
}

.meta-chip.energy b {
  color: var(--accent);
}

.recipe-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
  flex-wrap: wrap;
}

.tree-action-btn {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 500;
  background-color: var(--bg-surface-2);
  color: var(--text-secondary);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
  white-space: nowrap;
}

.tree-action-btn:hover {
  background-color: var(--bg-surface-3);
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.view-recipe-separately-button {
  padding: 6px 13px;
  font-size: 12px;
  font-weight: 600;
  background-color: var(--accent-soft);
  color: var(--accent);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
  white-space: nowrap;
}

.view-recipe-separately-button:hover {
  background-color: var(--accent);
  color: #0b0d11;
}

.tree-search-wrap {
  position: sticky;
  top: 72px;
  z-index: 30;
  margin: 0 -20px 12px;
  padding: 10px 20px;
  background-color: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
}

.tree-search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background-color: var(--bg-canvas);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.tree-search-bar:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-soft);
}

.tree-search-icon {
  display: inline-flex;
  align-items: center;
  color: var(--text-muted);
  flex-shrink: 0;
}

.tree-search-input {
  flex: 1;
  min-width: 140px;
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-size: 13px;
  padding: 2px 0;
}

.tree-search-input::placeholder {
  color: var(--text-muted);
}

.tree-search-active-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--accent-border);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
}

.match-counter {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-secondary);
}

.match-next-btn {
  background: var(--accent-soft);
  color: var(--accent);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-sm);
  padding: 0 5px;
  font-size: 11px;
  line-height: 18px;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.match-next-btn:hover {
  background: var(--accent);
  color: #0b0d11;
}

.tree-search-clear {
  background: transparent;
  border: none;
  color: var(--text-muted);
  font-size: 18px;
  line-height: 1;
  padding: 0 4px;
  cursor: pointer;
  border-radius: var(--radius-sm);
  flex-shrink: 0;
  transition: color var(--transition-fast), background-color var(--transition-fast);
}

.tree-search-clear:hover {
  color: var(--text-primary);
  background-color: var(--bg-surface-2);
}

.tree-search-dropdown {
  position: absolute;
  top: calc(100% - 6px);
  left: 20px;
  right: 20px;
  z-index: 40;
  max-height: 280px;
  overflow-y: auto;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-strong, var(--border-default));
  border-radius: var(--radius-md);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tree-search-option {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  cursor: pointer;
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}

.tree-search-option:hover,
.tree-search-option.active {
  background-color: var(--bg-surface-3);
  border-color: var(--border-default);
}

.ts-opt-icon {
  width: 22px;
  height: 22px;
  object-fit: contain;
  flex-shrink: 0;
}

.ts-opt-name {
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-opt-meta {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ts-opt-branches {
  font-size: 11px;
  font-family: var(--font-mono);
  color: var(--text-muted);
}

.ts-opt-type {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background-color: var(--bg-surface);
  color: var(--text-muted);
  border: 1px solid var(--border-subtle);
}

.ts-opt-type.craftable {
  color: var(--accent);
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
}

.tree-search-empty {
  padding: 12px 14px;
  font-size: 12.5px;
  color: var(--text-muted);
  text-align: center;
}

.ingredients-tree {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>