<template>
  <div class="item-card" role="button" :aria-label="`Открыть детали для ${itemName}`" tabindex="0">
    <div class="item-icon-wrap">
      <img :src="imageUrl" :alt="itemName" :title="itemName" loading="lazy" />
    </div>
    <div class="item-card-body">
      <div class="item-name" :class="itemColorClass">{{ itemName }}</div>
      <span class="item-id-tag" @click.stop="copyId" title="Нажмите, чтобы скопировать ID">{{ itemIdFormatted }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineProps } from 'vue';
import type { ItemSummary } from '../types/stalcraft';
import { GITHUB_BASE_URL } from '../services/dataService';

const props = defineProps<{
  item: ItemSummary;
}>();

const imageUrl = computed(() => GITHUB_BASE_URL + props.item.icon);
const itemName = computed(() => props.item.name?.lines?.ru || 'Н/Д');
const itemId = computed(() => props.item.data.split('/').pop()?.replace('.json', '') || '');
const itemIdFormatted = computed(() => `#${itemId.value}`);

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

const itemColorClass = computed(() => colorStringToClass(props.item.color));

const copyId = async (event: MouseEvent) => {
  const el = event.target as HTMLElement;
  const originalText = el.textContent;
  try {
    await navigator.clipboard.writeText(itemId.value);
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
</script>

<style scoped>
.item-card {
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 14px 12px 12px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  transition: transform var(--transition-fast), box-shadow var(--transition-fast),
    border-color var(--transition-fast), background-color var(--transition-fast);
  cursor: pointer;
}

.item-card:hover,
.item-card:focus-visible {
  transform: translateY(-3px);
  background-color: var(--bg-surface-2);
  border-color: var(--accent-border);
  box-shadow: var(--shadow-md);
  outline: none;
}

.item-icon-wrap {
  width: 100%;
  height: 86px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-md);
  background: radial-gradient(circle, rgba(255, 255, 255, 0.04) 0%, transparent 72%);
}

.item-icon-wrap img {
  width: 68px;
  height: 68px;
  object-fit: contain;
  transition: transform var(--transition-fast);
}

.item-card:hover .item-icon-wrap img {
  transform: scale(1.07);
}

.item-card-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-grow: 1;
  width: 100%;
}

.item-name {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  word-break: break-word;
}
</style>