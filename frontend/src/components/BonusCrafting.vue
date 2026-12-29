<template>
  <div class="bonus-crafting-container">
    <div class="bonus-controls">
      <button @click="handleSave" class="save-button" :class="saveButtonClass" :disabled="saveStatus === 'saving'">
        {{ saveButtonText }}
      </button>
    </div>

    <div class="table-container">
      <table class="bonus-crafting-table">
        <thead>
          <tr>
            <th>Предмет</th>
            <th>Уровень</th>
            <th>Ингредиенты</th>
            <th>Правило бонуса</th>
          </tr>
        </thead>
        <template v-for="(craftsInCategory, categoryName) in groupedCrafts" :key="categoryName">
          <tbody class="category-group">
            <tr class="category-header-row" @click="toggleCategory(categoryName)">
              <th colspan="4">
                <div class="category-header-content">
                  <div>
                    <span class="collapse-icon"
                      :style="{ transform: collapsedCategories[categoryName] ? 'rotate(-90deg)' : 'rotate(0deg)' }">▼</span>
                    <span>{{ categoryName }}</span>
                  </div>
                  <span class="category-counter">
                    ({{ getSetBonusCountForCategory(categoryName) }} / {{ craftsInCategory.length }})
                  </span>
                </div>
              </th>
            </tr>
            <template v-if="!collapsedCategories[categoryName]">
              <tr v-for="craft in craftsInCategory" :key="craft.itemId" :class="[`level-highlight-${craft.level}`]">
                <td>
                  <div class="craft-item-cell">
                    <img :src="craft.itemIcon" :alt="craft.itemName">
                    <span :class="craft.itemColorClass">
                      {{ craft.itemName }}
                      <span class="item-id-tag" @click.stop="copyId($event, craft.itemId)">#{{ craft.itemId }}</span>
                    </span>
                  </div>
                </td>
                <td class="level-cell">{{ craft.level }}</td>
                <td>
                  <div class="recipe-variant-selector" v-if="craft.recipes.length > 1">
                    <div class="recipe-variant-tabs">
                      <button v-for="(recipe, index) in craft.recipes" :key="index"
                        @click="selectedVariants[craft.itemId] = index"
                        :class="{ active: selectedVariants[craft.itemId] === index }" class="variant-tab-button">
                        Вариант {{ index + 1 }}
                      </button>
                    </div>
                  </div>
                  <ul class="ingredients-list">
                    <li v-for="ing in craft.recipes[selectedVariants[craft.itemId] || 0].ingredients" :key="ing.id">
                      <img :src="ing.icon" :alt="ing.name">
                      <span :class="ing.colorClass">
                        {{ ing.name }}
                        <span class="item-id-tag" @click.stop="copyId($event, ing.id)">#{{ ing.id }}</span>
                      </span>
                      <span>x{{ ing.amount }}</span>
                    </li>
                  </ul>
                </td>
                <td class="bonus-rule-cell">
                  <div class="bonus-rule-options" v-if="craft.bonus">
                    <label>
                      <input type="radio" :name="`bonus-rule-${craft.itemId}`" :value="null" v-model="craft.bonus.type"
                        @change="updateBonusType(craft.itemId)">
                      <span class="radio-custom"></span>
                      Не задано (по умолч.)
                    </label>
                    <label>
                      <input type="radio" :name="`bonus-rule-${craft.itemId}`" value="none" v-model="craft.bonus.type"
                        @change="updateBonusType(craft.itemId)">
                      <span class="radio-custom"></span>
                      Нет бонуса
                    </label>
                    <label>
                      <input type="radio" :name="`bonus-rule-${craft.itemId}`" value="percentage"
                        v-model="craft.bonus.type" @change="updateBonusType(craft.itemId)">
                      <span class="radio-custom"></span>
                      Процентный
                      <input v-if="craft.bonus.type === 'percentage'" type="number" class="bonus-value-input"
                        v-model.number="craft.bonus.value">
                      <span v-if="craft.bonus.type === 'percentage'">%</span>
                    </label>
                    <label>
                      <input type="radio" :name="`bonus-rule-${craft.itemId}`" value="fixed" v-model="craft.bonus.type"
                        @change="updateBonusType(craft.itemId)">
                      <span class="radio-custom"></span>
                      Фиксированный
                      <input v-if="craft.bonus.type === 'fixed'" type="number" class="bonus-value-input"
                        v-model.number="craft.bonus.value">
                    </label>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </template>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, defineProps, reactive, watch, onMounted } from 'vue';
import type { Recipe, Perk, ItemsByIdMap, BonusData, BonusRule } from '../types/stalcraft';
import { GITHUB_BASE_URL, saveBonusData } from '../services/dataService';

const props = defineProps<{
  recipes: Recipe[];
  perks: Perk[];
  itemsByIdMap: ItemsByIdMap;
  initialBonusData: BonusData;
}>();

type SaveStatus = 'idle' | 'saving' | 'success' | 'error';

const getPerkNameById = (perkId: string): string => {
  const perk = props.perks.find(p => p.id === perkId);
  return perk?.name.lines.ru || perkId;
}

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

const bonusData = reactive<BonusData>({});
const collapsedCategories = reactive<Record<string, boolean>>({});
const selectedVariants = reactive<Record<string, number>>({});
const saveStatus = ref<SaveStatus>('idle');


const saveButtonText = computed(() => {
  switch (saveStatus.value) {
    case 'saving': return 'Сохранение...';
    case 'success': return 'Сохранено!';
    case 'error': return 'Ошибка сохранения';
    default: return 'Сохранить в файл';
  }
});

const saveButtonClass = computed(() => {
  return {
    'save-button': true,
    'status-saving': saveStatus.value === 'saving',
    'status-success': saveStatus.value === 'success',
    'status-error': saveStatus.value === 'error',
  };
});

const updateBonusType = (itemId: string) => {
  const bonus = bonusData[itemId];
  if (bonus.type === 'percentage' && (bonus.value === null || bonus.value === undefined)) {
    bonus.value = 100;
  }
  if (bonus.type === 'fixed' && (bonus.value === null || bonus.value === undefined)) {
    bonus.value = 1;
  }
  if (bonus.type === 'none' || bonus.type === null) {
    bonus.value = null;
  }
};

onMounted(() => {
  if (props.recipes && props.recipes.length > 0) {
    initializeBonusData();
  }
});

watch(() => props.recipes, (newRecipes) => {
  if (newRecipes && newRecipes.length > 0) {
    initializeBonusData();
  }
}, { deep: true });

function initializeBonusData() {
  const initialFromFile = JSON.parse(JSON.stringify(props.initialBonusData || {}));
  const newBonusData: BonusData = {};
  const craftableItemIds = new Set(props.recipes.map(r => r.result[0]?.item).filter(Boolean));

  for (const key in initialFromFile) {
    const rule = initialFromFile[key];
    let itemId: string | undefined;

    if (props.itemsByIdMap[key]) {
      itemId = key;
    } else if (key.includes('-')) {
      const potentialId = key.split('-')[0];
      if (props.itemsByIdMap[potentialId]) itemId = potentialId;
    } else if (!isNaN(parseInt(key, 10))) {
      const recipe = props.recipes[parseInt(key, 10)];
      if (recipe && recipe.result[0]) {
        itemId = recipe.result[0].item;
      }
    }

    if (itemId && !newBonusData[itemId]) {
      const { name, ...restOfRule } = rule;
      newBonusData[itemId] = reactive(restOfRule);
    }
  }

  craftableItemIds.forEach(itemId => {
    if (!newBonusData[itemId]) {
      const defaultRule = { type: null, value: null };
      newBonusData[itemId] = reactive({ ...defaultRule });
    }
  });

  Object.keys(bonusData).forEach(key => delete bonusData[key]);
  Object.assign(bonusData, newBonusData);

  props.recipes.forEach(recipe => {
    const perkId = Object.keys(recipe.requirements?.perks || {})[0];
    const category = perkId ? getPerkNameById(perkId) : recipe.category.lines.ru;
    if (collapsedCategories[category] === undefined) {
      collapsedCategories[category] = true;
    }
  });
}


const colorStringToClass = (colorString?: string): string => {
  if (!colorString) return 'color-rank-default';
  let processedString = colorString.toLowerCase().replace('rank_', '');
  return 'color-rank-' + processedString;
};

const allCrafts = computed(() => {
  const craftsByItemId: Record<string, any> = {};

  props.recipes.forEach((recipe, index) => {
    if (recipe.bench !== 'workbench' && recipe.bench !== 'kitchen_table' && recipe.bench !== 'laboratory_table') {
      return;
    }
    const primaryResult = recipe.result[0];
    if (!primaryResult) return;

    const resultItemId = primaryResult.item;
    const resultItemInfo = props.itemsByIdMap[resultItemId];

    if (!craftsByItemId[resultItemId]) {
      selectedVariants[resultItemId] = 0;
      craftsByItemId[resultItemId] = {
        itemId: resultItemId,
        itemName: resultItemInfo?.name.lines.ru || resultItemId,
        itemIcon: GITHUB_BASE_URL + (resultItemInfo?.icon || ''),
        itemColorClass: colorStringToClass(resultItemInfo?.color),
        recipes: [],
        bonus: bonusData[resultItemId],
        level: Infinity,
        category: ''
      };
    }

    const perkId = Object.keys(recipe.requirements?.perks || {})[0];
    const level = perkId ? recipe.requirements.perks[perkId] : 0;
    const category = perkId ? getPerkNameById(perkId) : recipe.category.lines.ru;

    if (level < craftsByItemId[resultItemId].level) {
      craftsByItemId[resultItemId].level = level;
    }
    if (!craftsByItemId[resultItemId].category) {
      craftsByItemId[resultItemId].category = category;
    }

    craftsByItemId[resultItemId].recipes.push({
      recipeIndex: index,
      ingredients: recipe.ingredients.map(ing => {
        const ingInfo = props.itemsByIdMap[ing.item];
        return {
          id: ing.item,
          name: ingInfo?.name.lines.ru || ing.item,
          icon: GITHUB_BASE_URL + (ingInfo?.icon || ''),
          amount: ing.amount,
          colorClass: colorStringToClass(ingInfo?.color)
        };
      }),
      resultAmount: primaryResult.amount
    });
  });

  return Object.values(craftsByItemId).sort((a: any, b: any) => {
    if (a.category < b.category) return -1;
    if (a.category > b.category) return 1;
    if (a.level < b.level) return -1;
    if (a.level > b.level) return 1;
    return a.itemName.localeCompare(b.itemName);
  });
});

const groupedCrafts = computed(() => {
  const groups: Record<string, any[]> = {};
  allCrafts.value.forEach(craft => {
    if (craft) {
      if (!groups[craft.category]) {
        groups[craft.category] = [];
      }
      groups[craft.category].push(craft);
    }
  });
  return Object.keys(groups).sort().reduce(
    (obj, key) => {
      obj[key] = groups[key];
      return obj;
    },
    {} as Record<string, any[]>
  );
});

const toggleCategory = (categoryName: string) => {
  collapsedCategories[categoryName] = !collapsedCategories[categoryName];
};

const getSetBonusCountForCategory = (categoryName: string): number => {
  const craftsInCategory = groupedCrafts.value[categoryName] || [];
  return craftsInCategory.filter(craft => {
    const bonus = bonusData[craft.itemId];
    return bonus && bonus.type !== null;
  }).length;
};

const handleSave = async () => {
  saveStatus.value = 'saving';
  const dataToExport: BonusData = {};

  Object.keys(bonusData).forEach(itemId => {
    const currentRule = bonusData[itemId];

    if (currentRule && currentRule.type !== null) {
      const craft = allCrafts.value.find(c => c && c.itemId === itemId);
      if (craft) {
        dataToExport[itemId] = {
          name: craft.itemName,
          type: currentRule.type,
          value: Number(currentRule.value) || null,
        };
      }
    }
  });

  try {
    await saveBonusData(dataToExport);
    saveStatus.value = 'success';
  } catch (e) {
    console.error("Failed to save bonus data:", e);
    saveStatus.value = 'error';
  } finally {
    setTimeout(() => {
      if (saveStatus.value !== 'saving') {
        saveStatus.value = 'idle';
      }
    }, 2000);
  }
};
</script>

<style scoped>
.save-button:not([disabled]) {
  background-color: var(--info);
  color: #fff;
}

.save-button:not([disabled]):hover {
  background-color: #2563eb;
}

.save-button.status-saving {
  background-color: var(--accent);
  color: #0b0d11;
}

.save-button.status-success {
  background-color: var(--success);
  color: #0b0d11;
}

.save-button.status-error {
  background-color: var(--danger);
  color: #fff;
}

.bonus-crafting-container {
  padding-top: 4px;
}

.table-container {
  max-height: calc(100vh - 180px);
  overflow-y: auto;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.bonus-controls {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 16px;
}

.save-button {
  color: #fff;
  padding: 9px 18px;
  border: none;
  border-radius: var(--radius-md);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.save-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.save-button[disabled] {
  background-color: var(--bg-surface-3);
  color: var(--text-muted);
}

.bonus-crafting-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.bonus-crafting-table thead th {
  background-color: var(--bg-surface-2);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid var(--border-default);
}

.bonus-crafting-table td {
  border-bottom: 1px solid var(--border-subtle);
  padding: 12px 10px;
  vertical-align: middle;
  transition: background-color var(--transition-fast);
}

.bonus-crafting-table tbody tr:not(.category-header-row):nth-child(even) td {
  background-color: rgba(255, 255, 255, 0.015);
}

.bonus-crafting-table tbody tr:not(.category-header-row):hover td {
  background-color: var(--bg-surface-2);
}

.category-header-row th {
  background-color: var(--bg-canvas) !important;
  padding: 12px 14px;
  border-top: 1px solid var(--border-default);
  border-bottom: 1px solid var(--border-default);
  cursor: pointer;
  position: sticky;
  top: 40px;
  z-index: 1;
}

.category-header-row:hover th {
  background-color: var(--bg-surface-2) !important;
}

.category-header-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 14px;
  color: var(--accent);
  font-weight: 600;
}

.category-header-content > div {
  display: flex;
  align-items: center;
  gap: 10px;
}

.collapse-icon {
  font-size: 0.8em;
  transition: transform var(--transition-fast);
  display: inline-block;
}

.category-counter {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 500;
}

tr[class*="level-highlight-"] td:first-child {
  border-left-width: 4px;
  border-left-style: solid;
}

.level-highlight-1 td:first-child { border-left-color: #4ade80; }
.level-highlight-2 td:first-child { border-left-color: #60a5fa; }
.level-highlight-3 td:first-child { border-left-color: #c084fc; }
.level-highlight-4 td:first-child { border-left-color: #f87171; }
.level-highlight-5 td:first-child { border-left-color: #fb923c; }
.level-highlight-0 td:first-child { border-left-color: #94a3b8; }

.level-cell {
  font-weight: 600;
  font-family: var(--font-mono);
  text-align: center;
  font-size: 14px;
}

.craft-item-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 200px;
}

.craft-item-cell img {
  width: 32px;
  height: 32px;
  object-fit: contain;
}

.ingredients-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.ingredients-list li {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}

.ingredients-list img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.bonus-rule-cell {
  min-width: 250px;
}

.bonus-rule-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bonus-rule-options label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
  font-size: 13px;
  color: var(--text-secondary);
}

.bonus-rule-options input[type="radio"] {
  display: none;
}

.radio-custom {
  display: inline-block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid var(--border-strong);
  position: relative;
  transition: border-color var(--transition-fast);
  flex-shrink: 0;
}

.radio-custom::after {
  content: '';
  display: block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: var(--accent);
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) scale(0);
  transition: transform var(--transition-fast);
}

input[type="radio"]:checked + .radio-custom {
  border-color: var(--accent);
}

input[type="radio"]:checked + .radio-custom::after {
  transform: translate(-50%, -50%) scale(1);
}

.bonus-value-input {
  width: 64px;
  padding: 4px 8px;
  margin-left: 8px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  color: var(--text-primary);
  font-family: var(--font-mono);
  border-radius: var(--radius-sm);
  -moz-appearance: textfield;
}

.bonus-value-input:focus {
  outline: none;
  border-color: var(--accent);
}

.bonus-value-input::-webkit-outer-spin-button,
.bonus-value-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.recipe-variant-selector {
  margin-bottom: 8px;
}

.recipe-variant-tabs {
  display: inline-flex;
  gap: 4px;
  flex-wrap: wrap;
}

.variant-tab-button {
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 500;
  background-color: var(--bg-surface-2);
  color: var(--text-secondary);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.variant-tab-button.active {
  background-color: var(--accent);
  color: #0b0d11;
  border-color: var(--accent);
  font-weight: 600;
}
</style>