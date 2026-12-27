<template>
  <div v-if="visible" class="chart-tooltip" :style="{ top: `${top}px`, left: `${left}px` }">
    <div class="tooltip-content">
      <p v-if="data.totalPrice && data.originalCount && data.originalCount > 1">
        <strong>Общая стоимость:</strong> {{ formatPrice(data.totalPrice) }}
      </p>
      <p>
        <strong>{{ data.originalCount && data.originalCount > 1 ? 'Сред. цена за ед.:' : 'Цена за ед.:' }}</strong> {{ formatPrice(data.price) }}
      </p>
      <p v-if="data.amount !== undefined">
        <strong>Объём:</strong> {{ formatAmount(data.amount) }}
      </p>
      <p v-if="data.originalCount && data.originalCount > 1">
        <strong>Сделок:</strong> {{ data.originalCount }}
      </p>
       <p v-if="data.qualityName">
        <strong>Качество:</strong> <span :class="data.qualityClassName">{{ data.qualityName }}</span>
      </p>
      <p v-if="data.ptn !== undefined && data.ptn !== null">
        <strong>Улучшение:</strong> +{{ data.ptn }}
      </p>
      <p class="tooltip-date"><strong>Дата:</strong> {{ data.date }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { defineProps } from 'vue';

const props = defineProps<{
  visible: boolean;
  top: number;
  left: number;
  data: {
    price: number;
    totalPrice?: number;
    date: string;
    amount?: number;
    originalCount?: number;
    qualityName?: string;
    qualityClassName?: string;
    ptn?: number | null;
  }
}>();

function formatPrice(value: number) {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatAmount(value: number) {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ru-RU').format(value);
}
</script>

<style scoped>
.chart-tooltip {
  position: fixed;
  pointer-events: none;
  /* Allows mouse events to pass through to the chart */
  background-color: #252525;
  border: 1px solid #f2c200;
  border-radius: 6px;
  padding: 10px 15px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
  z-index: 100;
  transform: translate(15px, 15px);
  /* Position it away from the cursor */
  transition: opacity 0.1s ease;
  white-space: nowrap;
}

.tooltip-content p {
  margin: 0;
  padding: 3px 0;
  font-size: 13px;
  color: #e0e0e0;
}

.tooltip-content p strong {
  color: #ccc;
}

.tooltip-date {
  font-size: 12px !important;
  color: #aaa !important;
  margin-top: 5px;
  border-top: 1px solid #444;
  padding-top: 5px;
}
</style>