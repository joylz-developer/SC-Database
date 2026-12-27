<template>
  <div ref="containerRef">
    <transition-group name="item-fade" tag="div" id="resultsContainer">
      <ItemCard
        v-for="item in itemsToDisplay"
        :key="item.data"
        :item="item"
        @click="onItemClick(item.data)"
      />
    </transition-group>
    <div ref="sentinel" class="sentinel"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, defineProps, defineEmits } from 'vue';
import ItemCard from './ItemCard.vue';
import type { ItemSummary } from '../types/stalcraft';

const props = defineProps<{
  itemsToDisplay: ItemSummary[];
}>();

const emit = defineEmits<{
  (e: 'showDetails', path: string): void;
  (e: 'loadMore'): void;
}>();

const sentinel = ref<HTMLDivElement | null>(null);
let observer: IntersectionObserver | null = null;

onMounted(() => {
  if (sentinel.value) {
    observer = new IntersectionObserver(([entry]) => {
      if (entry && entry.isIntersecting) {
        emit('loadMore');
      }
    }, {
      root: null,
      threshold: 0.1,
    });
    observer.observe(sentinel.value);
  }
});

onBeforeUnmount(() => {
  if (observer && sentinel.value) {
    observer.unobserve(sentinel.value);
    observer.disconnect();
  }
});

const onItemClick = (path: string) => {
  emit('showDetails', path);
};
</script>

<style scoped>
#resultsContainer {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 20px;
}

.sentinel {
  height: 50px;
  width: 100%;
}
</style>
