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
    <div class="ingredients-tree">
      <RecipeNode v-for="(ingredient, index) in recipe.ingredients"
        :key="`${rootItemId}-ing-${ingredient.item}-${index}`"
        :node-path="`${rootItemId}/${ingredient.item}_${index}`" :item-id="ingredient.item"
        :base-amount-per-craft="ingredient.amount" :parent-craft-output="recipe.resultAmount"
        :target-amount="calculateChildTargetAmount(ingredient.amount)" :items-by-id-map="itemsByIdMap"
        :all-recipes="allRecipes" :depth="0" :item-icon-base-url="GITHUB_BASE_URL"
        :processing-stack="new Set([rootItemId])" :owned-items-set-from-parent="ownedItemsSet"
        :ancestor-is-owned="false" :ultimate-root-item-id="rootItemId" :expand-all-signal="expandAllSignal"
        :expand-collapse-trigger-key="expandCollapseTriggerKey" @view-item="handleViewItem"
        @recipe-selection-changed="handleRecipeSelection" @material-state-changed="handleMaterialState" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, defineProps, defineEmits } from 'vue';
import type { Recipe, ItemsByIdMap, ItemSummary, ViewMode } from '../types/stalcraft';
import RecipeNode from './RecipeNode.vue';
import { GITHUB_BASE_URL } from '../services/dataService';

const props = defineProps<{
    rootItemId: string;
    recipe: Recipe | undefined;
    targetOutputQuantity: number;
    itemsByIdMap: ItemsByIdMap;
    allRecipes: Recipe[];
    viewMode: ViewMode;
    ownedItemsSet: Set<string>;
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

const rootItemSummary = computed(() => props.itemsByIdMap[props.rootItemId]);
const rootItemName = computed(() => rootItemSummary.value?.name.lines.ru || props.rootItemId);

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
const getItemIcon = (itemId: string): string => props.itemsByIdMap[itemId]?.icon ? GITHUB_BASE_URL + props.itemsByIdMap[itemId].icon : '/vite.svg';
const getItemColorClassById = (itemId: string): string => {
  const item = props.itemsByIdMap[itemId];
  if (!item?.color) return 'color-rank-default';
  return 'color-rank-' + item.color.toLowerCase().replace('rank_', '');
};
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

.ingredients-tree {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>