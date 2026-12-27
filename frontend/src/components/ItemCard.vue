<template>
  <div class="item-card" role="button" :aria-label="`Открыть детали для ${itemName}`" tabindex="0">
    <img :src="imageUrl" :alt="itemName" :title="itemName" />
    <div class="item-name" :class="itemColorClass">
      {{ itemName }}
      <span class="item-id-tag" @click.stop="copyId">{{ itemIdFormatted }}</span>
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
/* Стили для карточки предмета */
.item-card {
  background-color: #252525;
  /* Цвет фона */
  border: 1px solid #333;
  /* Граница */
  border-radius: 8px;
  /* Скругление углов */
  padding: 15px;
  /* Внутренние отступы */
  text-align: center;
  /* Центрирование текста */
  display: flex;
  /* Flex-контейнер */
  flex-direction: column;
  /* Элементы в столбец */
  align-items: center;
  /* Центрирование по горизонтали */
  justify-content: space-between;
  /* Распределение пространства между элементами */
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  /* Плавные переходы для анимации */
  cursor: pointer;
  /* Курсор в виде руки */
}

/* Стили карточки при наведении или фокусе */
.item-card:hover,
.item-card:focus-visible {
  transform: translateY(-5px);
  /* Сдвиг вверх */
  box-shadow: 0 5px 15px rgba(0, 0, 0, 0.3);
  /* Тень */
  border-color: #555;
  /* Цвет границы */
  outline: 2px solid #f2c200;
  /* Стиль фокуса для доступности */
}

/* Изображение предмета */
.item-card img {
  width: 80px;
  /* Ширина */
  height: 80px;
  /* Высота */
  margin-bottom: 10px;
  /* Отступ снизу */
  object-fit: contain;
  /* Масштабирование с сохранением пропорций */
}

/* Название предмета */
.item-card .item-name {
  font-size: 14px;
  /* Размер шрифта */
  font-weight: bold;
  /* Жирное начертание */
  word-break: break-word;
  /* Перенос длинных слов */
  /* color: #e0e0e0;  Rank color class will override this */
}
</style>