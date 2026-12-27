<template>
    <div v-if="recipe" class="recipe-instance">
      <div class="recipe-controls">
        <p class="recipe-meta">
            <img :src="getItemIcon(rootItemId)" :alt="rootItemName" class="recipe-header-icon" />
            <strong :class="getItemColorClassById(rootItemId)">{{ rootItemName }}</strong>
            <span v-if="viewMode === 'recipeOnly'">(Будет произведено: {{ totalYield }})</span>
            <span v-else-if="viewMode === 'full' && recipe.resultAmount > 1">→ x{{ recipe.resultAmount }} за крафт</span>
            
            <span v-if="viewMode === 'recipeOnly'">| Всего Э: {{ totalEnergy }}</span>
            <span v-else>| Энергия: {{ recipe.energy }}</span>
        </p>
        <div class="recipe-actions">
          <button @click="expandAllNodes" class="expand-all-nodes-button">Развернуть всё</button>
          <button @click="collapseAllNodes" class="collapse-all-nodes-button">Свернуть всё</button>
          <button v-if="viewMode === 'full'" @click="emitNavigateToRecipeView"
            class="view-recipe-separately-button">
            Посмотреть рецепт отдельно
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

const getItemIcon = (itemId: string): string => props.itemsByIdMap[itemId]?.icon ? GITHUB_BASE_URL + props.itemsByIdMap[itemId].icon : '/vite.svg';
const getItemColorClassById = (itemId: string): string => {
  const item = props.itemsByIdMap[itemId];
  if (!item?.color) return 'color-rank-default';
  return 'color-rank-' + item.color.toLowerCase().replace('rank_', '');
};
</script>

<style scoped>
.recipe-instance {
  margin-bottom: 20px;
  border: 1px solid #3a3a3a;
  padding: 15px;
  border-radius: 6px;
  background-color: #2c2c2c;
}

.recipe-controls {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
  flex-wrap: wrap;
  gap: 10px;
}

.recipe-meta {
  font-size: 1em;
  color: #ccc;
  margin-bottom: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-grow: 1;
  flex-wrap: wrap;
}

.recipe-header-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.recipe-actions {
  display: flex;
  gap: 10px;
  margin-left: auto;
}

.expand-all-nodes-button,
.collapse-all-nodes-button,
.view-recipe-separately-button {
  padding: 6px 12px;
  font-size: 0.9em;
  color: #fff;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.2s;
  white-space: nowrap;
}

.expand-all-nodes-button {
  background-color: #28a745;
}
.expand-all-nodes-button:hover {
  background-color: #218838;
}

.collapse-all-nodes-button {
  background-color: #dc3545;
}
.collapse-all-nodes-button:hover {
  background-color: #c82333;
}

.view-recipe-separately-button {
  background-color: #007bff;
}
.view-recipe-separately-button:hover {
  background-color: #0056b3;
}

.ingredients-tree {
  margin-left: 0;
}
</style>