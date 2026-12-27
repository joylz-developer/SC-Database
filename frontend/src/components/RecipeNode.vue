<template>
  <div class="recipe-node" :class="{
    'is-owned': isVisuallyTreatedAsOwned
  }">
    <div class="node-main-line">
      <label :for="`owned-checkbox-${itemId}-${depth}-${nodePath}`" class="custom-checkbox-label" @click.stop>
        <input type="checkbox" v-model="localIsOwnedToggle" :id="`owned-checkbox-${itemId}-${depth}-${nodePath}`"
          class="owned-checkbox-hidden" :aria-label="`Отметить ${nodeItemName} как имеющийся`"
          :disabled="isEssentialDueToCycle" />
        <span class="custom-checkbox-styled"></span>
      </label>
      <div class="node-info" @click.stop="toggleExpand" :class="{ 'clickable': isCraftable }">
        <span class="bom-checkmark" v-if="!isVisuallyTreatedAsOwned" title="Учитывается в расчете">&#x2714;</span>
        <span class="bom-checkmark-placeholder" v-else>&nbsp;</span>

        <span class="expand-toggle" v-if="isCraftable" role="button" :aria-expanded="isExpanded.toString()"
          :aria-label="isExpanded ? 'Свернуть рецепт' : 'Развернуть рецепт'">
          {{ isExpanded ? '▼' : '▶' }}
        </span>
        <span v-else class="expand-placeholder"></span>

        <img :src="nodeIconUrl" :alt="nodeItemName" class="node-icon" @click.stop="emitViewItem" role="button"
          :aria-label="`Посмотреть детали для ${nodeItemName}`" tabindex="0" @keydown.enter.space="emitViewItem" />
        <span class="node-name" @click.stop="emitViewItem" role="link" tabindex="0" @keydown.enter.space="emitViewItem">
          <span :class="getItemColorClass(props.itemId)">{{ nodeItemName }}</span>
          <span class="item-id-tag" @click.stop="copyId($event, props.itemId)">#{{ props.itemId }}</span>
          <span v-if="isEssentialDueToCycle" class="essential-indicator" :title="essentialIndicatorTitle">* (ключевой)</span>
        </span>
        <span class="node-quantity">× {{ targetAmountDisplay }}</span>

        <!-- Inline Recipe Tabs -->
        <div v-if="isCraftable && hasMultipleRecipes" class="recipe-tabs-inline">
          <button v-for="(recipe, index) in availableRecipes" :key="`tab-inline-${itemId}-${index}`"
            :class="['recipe-tab-button-inline', { active: selectedRecipeIndex === index }]"
            @click.stop="selectRecipe(index)" role="tab" :aria-selected="selectedRecipeIndex === index"
            :title="`Вариант ${index + 1}. Энергия: ${calculateTotalEnergyForRecipeOption(recipe)} для ${targetAmountDisplay}шт. Выход за цикл: ${getRecipeSingleCraftYield(recipe)}`">
            (№{{ index + 1 }})
            <span v-if="isRecipeCyclic(recipe)" class="cycle-tab-indicator">(цикл!)</span>
          </button>
        </div>

        <span v-if="isCraftable && !isVisuallyTreatedAsOwned && nodeTotalYield !== targetAmountDisplay"
          class="node-produced-yield">
          (произв.: {{ nodeTotalYield }})
        </span>
        <span
          v-else-if="isCraftable && isVisuallyTreatedAsOwned && !isEssentialDueToCycle && nodeTotalYield !== targetAmountDisplay"
          class="node-produced-yield">
          (потенц. произв.: {{ nodeTotalYield }})
        </span>

        <span class="node-energy">
          <span v-if="localIsOwnedToggle && !isEssentialDueToCycle">(Имеется)</span>
          <span v-else-if="localIsOwnedToggle && isEssentialDueToCycle">(Ключевой, имеется)</span>

          <template
            v-if="isCraftable && currentRecipeToDisplay && totalEnergyForNode > 0 && !isEssentialDueToCycle">
            | <span v-if="isVisuallyTreatedAsOwned">(потенц. Э: <span class="energy-value">{{ totalEnergyForNode
                }}</span>)</span>
            <span v-else>(Всего Э: <span class="energy-value">{{ totalEnergyForNode }}</span>)</span>
          </template>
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
        :expand-collapse-trigger-key="expandCollapseTriggerKey" @view-item="handleViewItemBubble"
        @recipe-selection-changed="handleChildRecipeSelection" @material-state-changed="handleChildMaterialState" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, defineProps, defineEmits, watch, onMounted } from 'vue';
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
}>();

const emit = defineEmits<{
  (e: 'viewItem', path: string): void;
  (e: 'recipeSelectionChanged', nodePath: string, itemId: string, recipeIndex: number): void;
  (e: 'materialStateChanged', itemId: string, isOwned: boolean): void; // itemId is fine for global owned state
}>();

const isExpanded = ref(false);
const selectedRecipeIndex = ref<number>(0);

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


watch(selectedRecipeIndex, (newIndex) => {
  if (isCraftable.value) {
    emit('recipeSelectionChanged', props.nodePath, props.itemId, newIndex);
  }
});

onMounted(() => {
  if (isCraftable.value && availableRecipes.value.length > 0) {
    // Find the first non-cyclic recipe to select by default
    const firstNonCyclicIndex = availableRecipes.value.findIndex(r => !isRecipeCyclic(r));
    selectedRecipeIndex.value = firstNonCyclicIndex >= 0 ? firstNonCyclicIndex : 0;
    emit('recipeSelectionChanged', props.nodePath, props.itemId, selectedRecipeIndex.value);
  }
});

watch(availableRecipes, (newRecipes) => {
  if (newRecipes.length > 0 && selectedRecipeIndex.value >= newRecipes.length) {
    selectedRecipeIndex.value = 0;
  } else if (newRecipes.length === 0) {
    selectedRecipeIndex.value = 0;
  }
  if (isCraftable.value && newRecipes.length > 0) {
    emit('recipeSelectionChanged', props.nodePath, props.itemId, selectedRecipeIndex.value);
  }
}, { immediate: true });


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
  if (selectedRecipeIndex.value !== index) {
    selectedRecipeIndex.value = index;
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
  if (props.expandCollapseTriggerKey > 0) { // Check if it's a valid trigger (not initial 0)
    if (isCraftable.value) {
      isExpanded.value = props.expandAllSignal;
    }
  }
});

</script>

<style scoped>
/* Scoped styles are inherited from global.css */
.recipe-node.is-owned {
  background-color: rgba(70, 70, 70, 0.2);
}

.recipe-node.is-owned .node-name span,
/* Target inner span specifically for owned state color */
.recipe-node.is-owned .node-quantity,
.recipe-node.is-owned .node-energy:not(:empty) .energy-value {
  text-decoration-color: #aaa !important;
  color: #999 !important;
}

.recipe-node.is-owned .node-icon {
  opacity: 0.6;
}

.bom-checkmark {
  color: #66bb6a;
  /* Green color for the checkmark */
  font-weight: bold;
  display: inline-block;
  width: 1.1em;
  text-align: center;
  user-select: none;
}

.bom-checkmark-placeholder {
  display: inline-block;
  width: 1.1em;
}


.node-main-line {
  display: flex;
  align-items: center;
  gap: 5px;
  /* Gap between checkbox and node-info */
}

.node-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9em;
  padding: 4px 0;
  flex-grow: 1;
  flex-wrap: wrap;
  /* Allow items to wrap if line is too long */
}

.node-info.clickable {
  cursor: pointer;
}

.recipe-node:not(.is-owned) .node-info.clickable:hover,
.recipe-node .node-info.clickable:hover {
  background-color: rgba(255, 255, 255, 0.07);
}

.expand-toggle {
  display: inline-block;
  width: 16px;
  text-align: center;
  cursor: pointer;
  color: #f2c200;
  user-select: none;
}

.expand-placeholder {
  display: inline-block;
  width: 16px;
}

.node-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
  vertical-align: middle;
  border-radius: 3px;
  cursor: pointer;
}

.recipe-node:not(.is-owned) .node-icon:hover,
.recipe-node:not(.is-owned) .node-icon:focus-visible {
  outline: 1px solid #f2c200;
}

.node-name {
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: transparent;
  transition: text-decoration-color 0.2s, color 0.2s;
}

.node-name>span {
  /* Inner span that gets the rank color */
  /* Base color is inherited or set by rank class */
}

.recipe-node:not(.is-owned) .node-name:hover>span,
.recipe-node:not(.is-owned) .node-name:focus-visible>span {
  color: #f2c200 !important;
  /* Override rank color on hover */
  text-decoration-color: #f2c200 !important;
  outline: none;
}

.essential-indicator {
  color: #ff8a80; /* A noticeable color for the indicator */
  font-weight: bold;
  margin-left: 4px;
  font-style: italic;
  cursor: help;
}

.node-quantity {
  color: #f2c200;
  font-weight: bold;
}

.node-produced-yield {
  font-size: 0.85em;
  color: #b0b0b0;
  margin-left: 4px;
  white-space: nowrap;
}

.node-energy {
  color: #aaa;
  font-size: 0.85em;
  margin-left: auto;
  /* Push to the right if space allows */
  padding-left: 8px;
  /* Space from previous element (tabs or yield) */
  white-space: nowrap;
  align-self: center;
  /* Vertically align with other items in node-info */
}

.node-energy .energy-prefix {
  color: #ccc;
}

.recipe-tabs-inline {
  display: flex;
  gap: 5px;
  margin-left: 8px;
  /* Space after produced-yield */
  flex-shrink: 0;
  /* Prevent tabs from shrinking too much if node-info wraps */
}

.recipe-tab-button-inline {
  padding: 3px 6px;
  font-size: 0.8em;
  /* Adjusted for better fit */
  background-color: #333;
  color: #ccc;
  border: 1px solid #444;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
  white-space: nowrap;
}

.recipe-tab-button-inline:hover {
  background-color: #454545;
  color: #fff;
}

.recipe-tab-button-inline.active {
  background-color: #f2c200;
  color: #1a1a1a !important;
  /* Ensure text is dark */
  border-color: #f2c200;
  font-weight: bold;
}

.cycle-tab-indicator {
  color: #ff6b6b;
  font-weight: bold;
  margin-left: 4px;
}

.node-children {
  margin-top: 5px;
  padding-left: 20px;
  border-left: 1px dashed #555;
}
</style>