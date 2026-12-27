<template>
  <div v-if="visible" class="modal-overlay" @click="$emit('close')">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h2>{{ title }}</h2>
        <div class="modal-controls">
          <label class="group-toggle">
            <input type="checkbox" v-model="isGrouped">
            <span class="custom-checkbox"></span>
            Группировать по цене
          </label>
        </div>
        <button @click="$emit('close')" class="close-button" aria-label="Закрыть модальное окно">&times;</button>
      </div>
      <div class="modal-body">
        <table class="transaction-table">
          <thead>
            <tr>
              <th @click="setSort('pricePerUnit')" class="sortable">
                Цена за ед. <span v-if="sortKey === 'pricePerUnit'">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
              </th>
              <th @click="setSort('amount')" class="sortable">
                Кол-во <span v-if="sortKey === 'amount'">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
              </th>
              <th @click="setSort('price')" class="sortable">
                Общая цена <span v-if="sortKey === 'price'">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
              </th>
              <th @click="setSort('time')" class="sortable">
                Время <span v-if="sortKey === 'time'">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-for="item in processedTransactions" :key="item.key">
              <tr :class="{ 'group-row': item.isGroup, 'expandable': item.isGroup }" @click="item.isGroup && toggleGroup(item.pricePerUnit)">
                <td>
                  <span v-if="item.isGroup" class="expand-icon">{{ expandedGroups.has(item.pricePerUnit) ? '▼' : '▶' }}</span>
                  {{ formatPrice(item.pricePerUnit) }}
                </td>
                <td>{{ formatAmount(item.amount) }} <span v-if="item.isGroup" class="group-count">({{ item.count }} шт.)</span></td>
                <td>{{ formatPrice(item.price) }}</td>
                <td>{{ item.isGroup ? '—' : formatTime(item.time) }}</td>
              </tr>
              <template v-if="item.isGroup && expandedGroups.has(item.pricePerUnit)">
                <tr v-for="tx in item.transactions" :key="tx.time" class="sub-row">
                  <td></td>
                  <td>{{ formatAmount(tx.amount) }}</td>
                  <td>{{ formatPrice(tx.price) }}</td>
                  <td>{{ formatTime(tx.time) }}</td>
                </tr>
              </template>
            </template>
            <tr v-if="processedTransactions.length === 0">
                <td colspan="4" class="no-data">Нет данных для отображения.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, defineProps, defineEmits, watch } from 'vue';
import type { PriceHistoryEntry } from '../types/stalcraft';

const props = defineProps<{
  visible: boolean;
  transactions: PriceHistoryEntry[];
  title: string;
}>();

defineEmits(['close']);

const sortKey = ref<'pricePerUnit' | 'amount' | 'price' | 'time'>('time');
const sortOrder = ref<'asc' | 'desc'>('desc');
const isGrouped = ref(false);
const expandedGroups = ref(new Set<number>());

// When the modal becomes visible, reset the state
watch(() => props.visible, (isVisible) => {
  if (isVisible) {
    sortKey.value = 'time';
    sortOrder.value = 'desc';
    isGrouped.value = false;
    expandedGroups.value.clear();
  }
});

interface ProcessedTransaction extends PriceHistoryEntry {
    pricePerUnit: number;
    isGroup?: false;
    key: string;
}

interface GroupedTransaction {
    isGroup: true;
    pricePerUnit: number;
    amount: number;
    price: number;
    count: number;
    transactions: PriceHistoryEntry[];
    key: string;
    // Add a 'time' property for sorting purposes, using the latest transaction time
    time: string;
}

const processedTransactions = computed<(ProcessedTransaction | GroupedTransaction)[]>(() => {
    let items: (ProcessedTransaction | GroupedTransaction)[] = props.transactions.map(tx => ({
        ...tx,
        pricePerUnit: tx.price / tx.amount,
        key: tx.time + tx.price + tx.amount, // a more unique key
    }));

    if (isGrouped.value) {
        const groups = new Map<number, { transactions: PriceHistoryEntry[], totalAmount: number, totalPrice: number }>();
        
        props.transactions.forEach(tx => {
            const pricePerUnit = tx.price / tx.amount;
            if (!groups.has(pricePerUnit)) {
                groups.set(pricePerUnit, { transactions: [], totalAmount: 0, totalPrice: 0 });
            }
            const group = groups.get(pricePerUnit)!;
            group.transactions.push(tx);
            group.totalAmount += tx.amount;
            group.totalPrice += tx.price;
        });

        items = Array.from(groups.entries()).map(([pricePerUnit, groupData]) => ({
            isGroup: true,
            pricePerUnit,
            amount: groupData.totalAmount,
            price: groupData.totalPrice,
            count: groupData.transactions.length,
            transactions: groupData.transactions.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()),
            key: `group-${pricePerUnit}`,
            // for sorting, we can use the latest time in the group
            time: groupData.transactions[0].time 
        }));
    }

    return items.sort((a, b) => {
        let valA, valB;

        switch (sortKey.value) {
            case 'pricePerUnit':
                valA = a.pricePerUnit;
                valB = b.pricePerUnit;
                break;
            case 'amount':
                valA = a.amount;
                valB = b.amount;
                break;
            case 'price':
                valA = a.price;
                valB = b.price;
                break;
            case 'time':
                valA = new Date(a.time).getTime();
                valB = new Date(b.time).getTime();
                break;
            default:
                return 0;
        }

        if (valA < valB) return sortOrder.value === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder.value === 'asc' ? 1 : -1;
        return 0;
    });
});


const setSort = (key: 'pricePerUnit' | 'amount' | 'price' | 'time') => {
  if (sortKey.value === key) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc';
  } else {
    sortKey.value = key;
    sortOrder.value = 'asc';
  }
};

const toggleGroup = (pricePerUnit: number) => {
  if (expandedGroups.value.has(pricePerUnit)) {
    expandedGroups.value.delete(pricePerUnit);
  } else {
    expandedGroups.value.add(pricePerUnit);
  }
};

const formatPrice = (value: number) => {
  if (value === null || value === undefined || isNaN(value)) return '—';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value);
};

const formatAmount = (value: number) => {
  if (value === null || value === undefined || isNaN(value)) return '—';
  return new Intl.NumberFormat('ru-RU').format(value);
};

const formatTime = (dateString: string) => {
  return new Date(dateString).toLocaleString('ru-RU', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit'
  });
};
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.7);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
  backdrop-filter: blur(5px);
}

.modal-content {
  background: #2c2c2c;
  padding: 25px;
  border-radius: 8px;
  width: 90%;
  max-width: 800px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  border: 1px solid #444;
  box-shadow: 0 5px 20px rgba(0, 0, 0, 0.5);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #444;
  padding-bottom: 15px;
  margin-bottom: 15px;
  gap: 15px;
}

.modal-header h2 {
  margin: 0;
  color: #f2c200;
  font-size: 1.4em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.modal-controls {
  margin-left: auto;
  flex-shrink: 0;
}

.group-toggle {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
  font-size: 0.9em;
  color: #ccc;
  user-select: none;
}

.group-toggle input[type="checkbox"] {
  display: none;
}

.custom-checkbox {
  width: 18px;
  height: 18px;
  background-color: #3f3f3f;
  border: 1px solid #555;
  border-radius: 3px;
  margin-right: 8px;
  display: inline-block;
  position: relative;
}

.group-toggle input[type="checkbox"]:checked + .custom-checkbox {
  background-color: #f2c200;
}

.custom-checkbox::after {
  content: '';
  position: absolute;
  left: 6px;
  top: 2px;
  width: 5px;
  height: 10px;
  border: solid #1a1a1a;
  border-width: 0 3px 3px 0;
  transform: rotate(45deg);
  opacity: 0;
  transition: opacity 0.2s;
}

.group-toggle input[type="checkbox"]:checked + .custom-checkbox::after {
  opacity: 1;
}

.close-button {
  font-size: 2.5rem;
  font-weight: bold;
  color: #aaa;
  background: none;
  border: none;
  cursor: pointer;
  line-height: 1;
  padding: 0 10px;
}
.close-button:hover {
  color: #fff;
}

.modal-body {
  overflow-y: auto;
}

.transaction-table {
  width: 100%;
  border-collapse: collapse;
}

.transaction-table th,
.transaction-table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid #3c3c3c;
}

.transaction-table th {
  background-color: #383838;
  color: #ddd;
  position: sticky;
  top: 0;
}

.transaction-table th.sortable {
  cursor: pointer;
  user-select: none;
}
.transaction-table th.sortable:hover {
  background-color: #4a4a4a;
}
.transaction-table th.sortable span {
  color: #f2c200;
  margin-left: 5px;
}

.transaction-table tbody tr:nth-child(even) {
  background-color: #252525;
}
.transaction-table tbody tr:hover {
  background-color: #3a3a3a;
}

.group-row.expandable {
  cursor: pointer;
  font-weight: bold;
  background-color: #333 !important;
}
.group-row.expandable:hover {
    background-color: #404040 !important;
}

.expand-icon {
  display: inline-block;
  width: 1em;
  transition: transform 0.2s;
}
.sub-row {
  background-color: #202020 !important;
}
.sub-row td:first-child {
  padding-left: 30px;
  position: relative;
}
.sub-row td:first-child::before {
  content: '↳';
  position: absolute;
  left: 12px;
  color: #888;
}

.group-count {
  font-size: 0.85em;
  color: #aaa;
  font-weight: normal;
}

.no-data td {
  text-align: center;
  padding: 20px;
  color: #888;
}
</style>