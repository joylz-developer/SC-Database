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
  inset: 0;
  background-color: rgba(5, 7, 10, 0.72);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
  backdrop-filter: blur(6px);
}

.modal-content {
  background: var(--bg-surface);
  padding: 24px;
  border-radius: var(--radius-lg);
  width: 92%;
  max-width: 820px;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border-default);
  box-shadow: var(--shadow-lg);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid var(--border-subtle);
  padding-bottom: 14px;
  margin-bottom: 16px;
  gap: 14px;
}

.modal-header h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 600;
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
  font-size: 12px;
  color: var(--text-secondary);
  user-select: none;
}

.group-toggle input[type="checkbox"] {
  display: none;
}

.custom-checkbox {
  width: 16px;
  height: 16px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  margin-right: 8px;
  display: inline-block;
  position: relative;
  transition: all var(--transition-fast);
}

.group-toggle input[type="checkbox"]:checked + .custom-checkbox {
  background-color: var(--accent);
  border-color: var(--accent);
}

.custom-checkbox::after {
  content: '';
  position: absolute;
  left: 4.5px;
  top: 1.5px;
  width: 4px;
  height: 8px;
  border: solid #0b0d11;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  opacity: 0;
  transition: opacity var(--transition-fast);
}

.group-toggle input[type="checkbox"]:checked + .custom-checkbox::after {
  opacity: 1;
}

.close-button {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  font-size: 20px;
  color: var(--text-secondary);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all var(--transition-fast);
}

.close-button:hover {
  color: var(--text-primary);
  background-color: var(--bg-surface-3);
  border-color: var(--border-default);
}

.modal-body {
  overflow-y: auto;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.transaction-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.transaction-table th,
.transaction-table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid var(--border-subtle);
}

.transaction-table th {
  background-color: var(--bg-surface-2);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  position: sticky;
  top: 0;
  border-bottom: 1px solid var(--border-default);
}

.transaction-table th.sortable {
  cursor: pointer;
  user-select: none;
}

.transaction-table th.sortable:hover {
  background-color: var(--bg-surface-3);
  color: var(--text-primary);
}

.transaction-table th.sortable span {
  color: var(--accent);
  margin-left: 4px;
}

.transaction-table tbody tr:hover td {
  background-color: var(--bg-surface-2);
}

.group-row.expandable {
  cursor: pointer;
  font-weight: 600;
  background-color: var(--bg-surface-2) !important;
}

.group-row.expandable:hover td {
  background-color: var(--bg-surface-3) !important;
}

.expand-icon {
  display: inline-block;
  width: 1em;
  color: var(--accent);
  transition: transform var(--transition-fast);
}

.sub-row td {
  background-color: rgba(11, 13, 17, 0.55) !important;
}

.sub-row td:first-child {
  padding-left: 28px;
  position: relative;
}

.sub-row td:first-child::before {
  content: '↳';
  position: absolute;
  left: 12px;
  color: var(--text-muted);
}

.group-count {
  font-size: 11px;
  color: var(--text-muted);
  font-weight: 500;
}

.no-data td {
  text-align: center;
  padding: 28px;
  color: var(--text-muted);
}
</style>