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
/* Полупрозрачный фон на весь экран */
.loading-spinner-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.5); /* Черный с прозрачностью */
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 9999; /* Поверх всех остальных элементов */
}

/* Контейнер для самого спиннера и сообщения */
.loading-spinner {
  display: flex;
  flex-direction: column;
  align-items: center;
  color: #f2c200; /* Цвет текста сообщения */
  background-color: #2c2c2c; /* Фон контейнера спиннера */
  padding: 20px 30px;
  border-radius: 8px;
  box-shadow: 0 0 15px rgba(0,0,0,0.5);
}

/* Анимированный элемент спиннера */
.spinner {
  border: 4px solid rgba(255, 255, 255, 0.3); /* Светлый ободок */
  border-left-color: #f2c200; /* Активный сегмент спиннера */
  border-radius: 50%; /* Круглая форма */
  width: 40px;
  height: 40px;
  animation: spin 1s linear infinite; /* Анимация вращения */
  margin-bottom: 15px;
}

/* Текст сообщения под спиннером */
p {
  margin: 0;
  font-size: 1em;
}

/* Анимация вращения */
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
