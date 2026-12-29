<template>
  <div class="loading-spinner-overlay" v-if="visible">
    <div class="loading-spinner">
      <div class="spinner"></div>
      <p v-if="message">{{ message }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { defineProps } from 'vue';

// Определение входных свойств компонента
defineProps<{
  visible?: boolean; // Флаг видимости спиннера
  message?: string;  // Сообщение, отображаемое под спиннером
}>();
</script>

<style scoped>
.loading-spinner-overlay {
  position: fixed;
  inset: 0;
  background-color: rgba(5, 7, 10, 0.62);
  backdrop-filter: blur(4px);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 9999;
}

.loading-spinner {
  display: flex;
  flex-direction: column;
  align-items: center;
  color: var(--text-primary);
  background-color: var(--bg-surface);
  border: 1px solid var(--border-default);
  padding: 24px 32px;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.spinner {
  border: 3px solid rgba(255, 255, 255, 0.12);
  border-left-color: var(--accent);
  border-radius: 50%;
  width: 34px;
  height: 34px;
  animation: spin 0.8s linear infinite;
  margin-bottom: 14px;
}

p {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
