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
  background-color: rgba(24, 28, 38, 0.96);
  backdrop-filter: blur(8px);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-md);
  padding: 10px 14px;
  box-shadow: var(--shadow-md);
  z-index: 100;
  transform: translate(14px, 14px);
  transition: opacity var(--transition-fast);
  white-space: nowrap;
}

.tooltip-content p {
  margin: 0;
  padding: 2px 0;
  font-size: 12px;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.tooltip-content p strong {
  color: var(--text-secondary);
  font-weight: 500;
}

.tooltip-date {
  font-size: 11px !important;
  font-family: var(--font-mono);
  color: var(--text-muted) !important;
  margin-top: 6px;
  border-top: 1px solid var(--border-subtle);
  padding-top: 6px;
}
</style>