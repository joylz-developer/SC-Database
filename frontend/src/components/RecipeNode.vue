<template>
  <div class="recipe-node" :class="{
    'is-owned': isVisuallyTreatedAsOwned,
    'is-search-match': isSearchMatch,
    'is-search-primary': isPrimaryHighlight
  }">
    <div ref="nodeLineEl" class="node-main-line">
      <label :for="`owned-checkbox-${itemId}-${depth}-${nodePath}`" class="custom-checkbox-label" @click.stop :title="localIsOwnedToggle ? 'Снять отметку' : 'Отметить как имеющийся'">
        <input type="checkbox" v-model="localIsOwnedToggle" :id="`owned-checkbox-${itemId}-${depth}-${nodePath}`"
          class="owned-checkbox-hidden" :aria-label="`Отметить ${nodeItemName} как имеющийся`"
          :disabled="isEssentialDueToCycle" />
        <span class="custom-checkbox-styled"></span>
      </label>
      <div class="node-info" @click.stop="toggleExpand" :class="{ 'clickable': isCraftable }">
        <span class="expand-toggle" v-if="isCraftable" role="button" :aria-expanded="isExpanded.toString()"
          :aria-label="isExpanded ? 'Свернуть рецепт' : 'Развернуть рецепт'">
          <svg :class="['chevron-icon', { expanded: isExpanded }]" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </span>
        <span v-else class="expand-placeholder"></span>

        <img :src="nodeIconUrl" :alt="nodeItemName" class="node-icon" @click.stop="emitViewItem" role="button"
          :aria-label="`Посмотреть детали для ${nodeItemName}`" tabindex="0" @keydown.enter.space="emitViewItem" />
        <span class="node-name" @click.stop="emitViewItem" role="link" tabindex="0" @keydown.enter.space="emitViewItem">
          <span :class="getItemColorClass(props.itemId)">{{ nodeItemName }}</span>
        </span>
        <span class="item-id-tag" @click.stop="copyId($event, props.itemId)">#{{ props.itemId }}</span>
        <span v-if="isEssentialDueToCycle" class="essential-indicator" :title="essentialIndicatorTitle">ключевой</span>
        <span class="node-quantity">×{{ targetAmountDisplay }}</span>

        <!-- Inline Recipe Tabs -->
        <div v-if="isCraftable && hasMultipleRecipes" class="recipe-tabs-inline">
          <button v-for="(recipe, index) in availableRecipes" :key="`tab-inline-${itemId}-${index}`"
            :class="['recipe-tab-button-inline', { active: selectedRecipeIndex === index }]"
            @click.stop="selectRecipe(index)" role="tab" :aria-selected="selectedRecipeIndex === index"
            :title="`Вариант ${index + 1}. Энергия: ${calculateTotalEnergyForRecipeOption(recipe)} для ${targetAmountDisplay}шт. Выход за цикл: ${getRecipeSingleCraftYield(recipe)}`">
            №{{ index + 1 }}
            <span v-if="isRecipeCyclic(recipe)" class="cycle-tab-indicator">(цикл!)</span>
          </button>
        </div>

        <span v-if="isCraftable && !isVisuallyTreatedAsOwned && nodeTotalYield !== targetAmountDisplay"
          class="node-produced-yield">
          выход: {{ nodeTotalYield }}
        </span>
        <span
          v-else-if="isCraftable && isVisuallyTreatedAsOwned && !isEssentialDueToCycle && nodeTotalYield !== targetAmountDisplay"
          class="node-produced-yield">
          потенц. выход: {{ nodeTotalYield }}
        </span>

        <span class="node-meta-right">
          <span v-if="localIsOwnedToggle && !isEssentialDueToCycle" class="owned-badge">Имеется</span>
          <span v-else-if="localIsOwnedToggle && isEssentialDueToCycle" class="owned-badge key">Ключевой</span>
          <span v-if="isCraftable && currentRecipeToDisplay && totalEnergyForNode > 0 && !isEssentialDueToCycle"
            class="energy-badge">
            {{ isVisuallyTreatedAsOwned ? 'потенц. ' : '' }}Э: {{ totalEnergyForNode }}
          </span>
        </span>
      </div>
    </div>

    <div v-if="isExpanded && isCraftable && currentRecipeToDisplay && !isSelectedRecipeCyclic && currentRecipeToDisplay.ingredients"
      class="node-children">
      <RecipeNode v-for="(ingredient, index) in currentRecipeToDisplay.ingredients"
        :key="`${props.nodePath}-child-${ingredient.item}-${index}`"
        :node-path="`${props.nodePath}/${ingredient.item}_${index}`" :item-id="ingredient.item"
        :base-amount-per-craft="ingredient.amount" :parent-craft-output="currentRecipeResultAmount"
        :target-amount="calculateChildTargetAmount(ingredient.amount)" :items-by-id-map="itemsByIdMap"
        :all-recipes="allRecipes" :depth="depth + 1" :item-icon-base-url="itemIconBaseUrl"
        :processing-stack="new Set(props.processingStack).add(props.itemId)"
        :owned-items-set-from-parent="ownedItemsSetFromParent" :ancestor-is-owned="isVisuallyTreatedAsOwned"
        :ultimate-root-item-id="props.ultimateRootItemId" :expand-all-signal="expandAllSignal"
        :expand-collapse-trigger-key="expandCollapseTriggerKey"
        :reveal-ancestor-paths="revealAncestorPaths"
        :highlight-node-path="highlightNodePath"
        :highlight-item-id="highlightItemId"
        :reveal-trigger-key="revealTriggerKey"
        :recipe-selections="recipeSelections"
        @view-item="handleViewItemBubble"
        @recipe-selection-changed="handleChildRecipeSelection" @material-state-changed="handleChildMaterialState" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, defineProps, defineEmits, watch, onMounted, nextTick } from 'vue';
import type { ItemSummary, Recipe, ItemsByIdMap } from '../types/stalcraft';

const props = defineProps<{
  nodePath: string; // Unique path for this node instance
  itemId: string;
  baseAmountPerCraft: number;
  parentCraftOutput: number;
  targetAmount: number;
  itemsByIdMap: ItemsByIdMap;
  allRecipes: Recipe[];
  depth: number;
  itemIconBaseUrl: string;
  processingStack: Set<string>;
  ownedItemsSetFromParent: Set<string>;
  ancestorIsOwned?: boolean;
  ultimateRootItemId: string; // ID of the top-most item in the entire tree
  expandCollapseTriggerKey: number;
  expandAllSignal: boolean;
  revealAncestorPaths?: Set<string>;
  highlightNodePath?: string;
  highlightItemId?: string;
  revealTriggerKey?: number;
  recipeSelections?: Map<string, number>;
}>();

const emit = defineEmits<{
  (e: 'viewItem', path: string): void;
  (e: 'recipeSelectionChanged', nodePath: string, itemId: string, recipeIndex: number): void;
  (e: 'materialStateChanged', itemId: string, isOwned: boolean): void; // itemId is fine for global owned state
}>();

const nodeLineEl = ref<HTMLElement | null>(null);
const isExpanded = ref(false);
const localSelectedRecipeIndex = ref<number>(0);

const isPrimaryHighlight = computed(() =>
  (props.revealTriggerKey || 0) > 0 &&
  !!props.highlightNodePath &&
  props.nodePath === props.highlightNodePath
);

const isSearchMatch = computed(() =>
  (props.revealTriggerKey || 0) > 0 &&
  (isPrimaryHighlight.value || (!!props.highlightItemId && props.itemId === props.highlightItemId))
);

const isRecursiveNode = computed(() => props.processingStack.has(props.itemId));

const isEssentialDueToCycle = computed(() => {
  return isRecursiveNode.value && props.itemId !== props.ultimateRootItemId;
});

const localIsOwnedToggle = computed({
  get: () => {
    return props.ownedItemsSetFromParent.has(props.itemId);
  },
  set: (newValue) => {
    if (!isEssentialDueToCycle.value) {
      emit('materialStateChanged', props.itemId, newValue);
    }
  }
});

const availableRecipes = computed<Recipe[]>(() => {
  return props.allRecipes.filter(recipe => recipe.result.some(res => res.item === props.itemId));
});

const isRecipeCyclic = (recipe: Recipe): boolean => {
  return recipe.ingredients.some(ing => props.processingStack.has(ing.item));
};

const hasNonCyclicRecipe = computed(() => {
  if (isRecursiveNode.value) return false;
  return availableRecipes.value.some(recipe => !isRecipeCyclic(recipe));
});

const isCraftable = computed(() => hasNonCyclicRecipe.value);

const hasMultipleRecipes = computed(() => availableRecipes.value.length > 1);

const selectedRecipeIndex = computed<number>(() => {
  const recipes = availableRecipes.value;
  if (recipes.length === 0) return 0;

  const firstNonCyclicIndex = recipes.findIndex(r => !isRecipeCyclic(r));
  const globalIdx = props.recipeSelections?.get(props.itemId);

  if (globalIdx !== undefined && globalIdx >= 0 && globalIdx < recipes.length) {
    if (!isRecipeCyclic(recipes[globalIdx]) || firstNonCyclicIndex < 0) {
      return globalIdx;
    }
    return firstNonCyclicIndex;
  }

  if (firstNonCyclicIndex >= 0) {
    return firstNonCyclicIndex;
  }

  return Math.max(0, Math.min(localSelectedRecipeIndex.value, recipes.length - 1));
});

const currentRecipeToDisplay = computed<Recipe | undefined>(() => {
  if (availableRecipes.value.length === 0) return undefined;
  const validIndex = Math.max(0, Math.min(selectedRecipeIndex.value, availableRecipes.value.length - 1));
  return availableRecipes.value[validIndex];
});

const isSelectedRecipeCyclic = computed(() => {
  if (!currentRecipeToDisplay.value) return false;
  return isRecipeCyclic(currentRecipeToDisplay.value);
});


const essentialIndicatorTitle = computed(() => {
  if (!isEssentialDueToCycle.value) return '';
  return `Этот материал необходим, так как он уже встречается выше в дереве крафта, создавая цикл.`;
});


const isVisuallyTreatedAsOwned = computed(() =>
  props.ancestorIsOwned ||
  localIsOwnedToggle.value ||
  isEssentialDueToCycle.value
);

const itemSummary = computed<ItemSummary | undefined>(() => props.itemsByIdMap[props.itemId]);
const nodeItemName = computed(() => itemSummary.value?.name?.lines?.ru || props.itemId || 'Неизвестный предмет');
const nodeIconUrl = computed(() => itemSummary.value?.icon ? props.itemIconBaseUrl + itemSummary.value.icon : '/vite.svg');

const colorStringToClass = (colorString?: string): string => {
  if (!colorString) {
    return 'color-rank-default';
  }
  let processedString = colorString.toLowerCase();
  if (processedString.startsWith('rank_')) {
    processedString = processedString.substring('rank_'.length);
  }
  processedString = processedString.replace(/_/g, '-');
  return 'color-rank-' + processedString;
};

const getItemColorClass = (itemId: string): string => {
  const item = props.itemsByIdMap[itemId];
  return colorStringToClass(item?.color);
};


const targetAmountDisplay = computed(() => {
  const ta = Number(props.targetAmount);
  return Math.max(1, Math.ceil(isNaN(ta) ? 1 : ta));
});


onMounted(() => {
  if (isCraftable.value && availableRecipes.value.length > 0 && !props.recipeSelections?.has(props.itemId)) {
    const firstNonCyclicIndex = availableRecipes.value.findIndex(r => !isRecipeCyclic(r));
    if (firstNonCyclicIndex > 0) {
      // Promote non-cyclic alternative (e.g. Polymers #2) globally across all branches
      emit('recipeSelectionChanged', props.nodePath, props.itemId, firstNonCyclicIndex);
    }
  }
});


const currentRecipeResultAmount = computed(() => {
  const recipe = currentRecipeToDisplay.value;
  if (!recipe) return 1;
  const resultEntry = recipe.result.find(r => r.item === props.itemId);
  return resultEntry ? Math.max(1, resultEntry.amount) : 1;
});

const nodeTotalYield = computed(() => {
  if (!isCraftable.value || currentRecipeResultAmount.value <= 0) {
    return targetAmountDisplay.value;
  }
  const craftsNeeded = Math.ceil(targetAmountDisplay.value / currentRecipeResultAmount.value);
  return craftsNeeded * currentRecipeResultAmount.value;
});


const totalEnergyForNode = computed(() => {
  if (!currentRecipeToDisplay.value || !isCraftable.value) return 0;
  const recipeOutput = currentRecipeResultAmount.value;
  if (recipeOutput === 0) return currentRecipeToDisplay.value.energy;

  const craftsNeeded = Math.ceil(targetAmountDisplay.value / recipeOutput);
  return craftsNeeded * currentRecipeToDisplay.value.energy;
});

const calculateTotalEnergyForRecipeOption = (recipe: Recipe): number => {
  const resultEntry = recipe.result.find(r => r.item === props.itemId);
  const recipeOutput = resultEntry ? Math.max(1, resultEntry.amount) : 1;
  if (recipeOutput === 0) return recipe.energy;

  const craftsNeeded = Math.ceil(targetAmountDisplay.value / recipeOutput);
  return craftsNeeded * recipe.energy;
};

const getRecipeSingleCraftYield = (recipe: Recipe): number => {
  const resultEntry = recipe.result.find(r => r.item === props.itemId);
  return resultEntry ? Math.max(1, resultEntry.amount) : 1;
};

const copyId = async (event: MouseEvent, text: string) => {
  const el = event.target as HTMLElement;
  const originalText = el.textContent;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    el.textContent = 'Скопировано!';
    el.style.color = '#66bb6a';
    setTimeout(() => {
      el.textContent = originalText;
      el.style.color = '';
    }, 1500);
  } catch (err) {
    console.error('Failed to copy:', err);
    el.textContent = 'Ошибка!';
    el.style.color = '#ef5350';
    setTimeout(() => {
      el.textContent = originalText;
      el.style.color = '';
    }, 1500);
  }
};


const toggleExpand = () => {
  if (isCraftable.value) {
    isExpanded.value = !isExpanded.value;
  }
};

const selectRecipe = (index: number) => {
  localSelectedRecipeIndex.value = index;
  if (isCraftable.value) {
    emit('recipeSelectionChanged', props.nodePath, props.itemId, index);
  }
  // Expand automatically only if the selected recipe is not cyclic
  if (!isExpanded.value && isCraftable.value && !isRecipeCyclic(availableRecipes.value[index])) {
    isExpanded.value = true;
  }
};

const emitViewItem = () => {
  if (itemSummary.value?.data) {
    emit('viewItem', itemSummary.value.data);
  }
};

const handleViewItemBubble = (path: string) => {
  emit('viewItem', path);
};

const handleChildRecipeSelection = (childNodePath: string, childItemId: string, childRecipeIndex: number) => {
  emit('recipeSelectionChanged', childNodePath, childItemId, childRecipeIndex);
};

const calculateChildTargetAmount = (ingredientBaseAmount: number): number => {
  const recipeOutput = currentRecipeResultAmount.value;
  if (recipeOutput === 0) return ingredientBaseAmount;

  const craftsNeededForParent = Math.ceil(targetAmountDisplay.value / recipeOutput);
  return craftsNeededForParent * ingredientBaseAmount;
};

const handleChildMaterialState = (childItemId: string, childIsOwned: boolean) => {
  emit('materialStateChanged', childItemId, childIsOwned);
};

watch(() => props.expandCollapseTriggerKey, () => {
  if (props.expandCollapseTriggerKey > 0) {
    if (isCraftable.value) {
      isExpanded.value = props.expandAllSignal;
    }
  }
}, { immediate: true });

watch(() => props.revealTriggerKey, () => {
  if ((props.revealTriggerKey || 0) > 0) {
    if (props.revealAncestorPaths?.has(props.nodePath) && isCraftable.value) {
      isExpanded.value = true;
    }
    if (props.highlightNodePath && props.nodePath === props.highlightNodePath) {
      nextTick(() => {
        nodeLineEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }
}, { immediate: true });

</script>

<style scoped>
.recipe-node.is-owned {
  opacity: 0.5;
}

.recipe-node.is-search-match > .node-main-line > .node-info {
  background-color: rgba(245, 197, 24, 0.08);
  border-color: rgba(245, 197, 24, 0.35);
}

.recipe-node.is-search-primary > .node-main-line > .node-info {
  background-color: rgba(245, 197, 24, 0.14);
  border-color: var(--accent);
  box-shadow: 0 0 0 2px rgba(245, 197, 24, 0.18);
}

.recipe-node.is-owned .node-name span,
.recipe-node.is-owned .node-quantity {
  color: var(--text-muted) !important;
  text-decoration: line-through;
  text-decoration-color: var(--text-muted);
}

.node-main-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.node-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  padding: 7px 10px;
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  flex-grow: 1;
  flex-wrap: wrap;
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}

.node-info.clickable {
  cursor: pointer;
}

.recipe-node .node-info:hover {
  background-color: var(--bg-surface-2);
  border-color: var(--border-subtle);
}

.expand-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  color: var(--accent);
  user-select: none;
  flex-shrink: 0;
}

.chevron-icon {
  transition: transform var(--transition-fast);
}

.chevron-icon.expanded {
  transform: rotate(90deg);
}

.expand-placeholder {
  display: inline-block;
  width: 18px;
  flex-shrink: 0;
}

.node-icon {
  width: 26px;
  height: 26px;
  object-fit: contain;
  vertical-align: middle;
  border-radius: 4px;
  cursor: pointer;
  flex-shrink: 0;
}

.recipe-node:not(.is-owned) .node-icon:hover,
.recipe-node:not(.is-owned) .node-icon:focus-visible {
  outline: 1px solid var(--accent-border);
}

.node-name {
  cursor: pointer;
  font-weight: 500;
  text-decoration: underline;
  text-decoration-color: transparent;
  transition: text-decoration-color var(--transition-fast), color var(--transition-fast);
}

.recipe-node:not(.is-owned) .node-name:hover > span,
.recipe-node:not(.is-owned) .node-name:focus-visible > span {
  color: var(--accent) !important;
  text-decoration-color: var(--accent) !important;
  outline: none;
}

.essential-indicator {
  font-size: 11px;
  font-weight: 600;
  color: var(--danger);
  background-color: var(--danger-soft);
  border: 1px solid rgba(239, 68, 68, 0.28);
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  cursor: help;
}

.node-quantity {
  color: var(--accent);
  font-family: var(--font-mono);
  font-weight: 600;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.node-produced-yield {
  font-size: 11.5px;
  color: var(--text-muted);
  white-space: nowrap;
}

.node-meta-right {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-left: 8px;
}

.owned-badge {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-secondary);
  background-color: var(--bg-surface-3);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
}

.owned-badge.key {
  color: var(--danger);
  background-color: var(--danger-soft);
}

.energy-badge {
  font-size: 11px;
  font-family: var(--font-mono);
  font-weight: 500;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.recipe-tabs-inline {
  display: inline-flex;
  gap: 3px;
  margin-left: 4px;
  flex-shrink: 0;
}

.recipe-tab-button-inline {
  padding: 2px 7px;
  font-size: 11px;
  font-weight: 500;
  background-color: var(--bg-surface-2);
  color: var(--text-secondary);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
  white-space: nowrap;
}

.recipe-tab-button-inline:hover {
  background-color: var(--bg-surface-3);
  color: var(--text-primary);
}

.recipe-tab-button-inline.active {
  background-color: var(--accent);
  color: #0b0d11 !important;
  border-color: var(--accent);
  font-weight: 600;
}

.cycle-tab-indicator {
  color: var(--danger);
  font-weight: 700;
  margin-left: 3px;
}

.node-children {
  margin-top: 2px;
  margin-left: 18px;
  padding-left: 14px;
  border-left: 1px solid var(--border-default);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
</style>