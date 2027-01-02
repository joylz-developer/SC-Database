<template>
  <section :class="['module-sales-card', { 'is-valuation-mode': mode === 'valuation' }]">
    <div class="module-sales-header">
      <div class="module-sales-title-group">
        <h3>{{ mode === 'valuation' ? 'Оценка модуля' : 'Аналитика продаж модулей' }}</h3>
        <span class="module-sales-subtitle">
          {{ mode === 'valuation'
            ? 'Выберите параметры модуля по 3 слотам — оценка считается по продажам и текущим лотам'
            : `Привязана к выбранным фильтрам (${activeFilterSummary}) · время покупки не учитывается` }}
        </span>
      </div>
      <div class="module-sales-actions">
        <span v-if="totalAvailable > 0" class="module-sales-meta">
          Загружено {{ entries.length }} из {{ formatNumber(totalAvailable) }}
          <span v-if="cacheStatusText" class="cache-status-pill">{{ cacheStatusText }}</span>
        </span>
        <div v-if="canLoadMore" class="load-slider-control">
          <input
            v-model.number="loadBatchSize"
            type="range"
            class="load-slider"
            min="200"
            max="10000"
            step="200"
            aria-label="Сколько сделок загрузить"
          />
          <button
            type="button"
            class="module-sales-btn accent"
            :disabled="isLoading"
            @click="loadMorePages(Math.ceil(loadBatchSize / HISTORY_PAGE_SIZE))"
          >
            <span v-if="isLoading" class="btn-spinner"></span>
            {{ isLoading ? (loadProgressText || 'Загрузка...') : `+${loadBatchSize} сделок` }}
          </button>
        </div>
        <div class="settings-wrap" ref="resetMenuRef">
          <button
            type="button"
            class="module-sales-icon-btn"
            title="Управление кэшем истории"
            aria-label="Управление кэшем истории"
            @click.stop="isResetMenuOpen = !isResetMenuOpen"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3"></circle>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
            </svg>
          </button>
          <div v-if="isResetMenuOpen" class="reset-popover">
            <div class="cache-file-info">
              <span class="cache-file-label">Локальный файл кэша:</span>
              <code class="cache-file-path">backend/cache/{{ region || 'ru' }}-{{ itemId }}.json</code>
            </div>
            <button
              type="button"
              class="module-sales-btn sync-btn"
              :disabled="isLoading || isSyncing"
              @click="syncNewEntries(true)"
            >
              <span v-if="isSyncing" class="btn-spinner"></span>
              {{ isSyncing ? 'Синхронизация...' : 'Догрузить только новые' }}
            </button>
            <div class="reset-divider"></div>
            <p class="reset-warning">
              Сброс удалит всю сохранённую историю продаж из файла — данные придётся загружать заново.
            </p>
            <button
              type="button"
              class="module-sales-btn danger-fill"
              :disabled="isLoading || isSyncing"
              @click="confirmClearAndRefresh"
            >
              Сбросить и обновить
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="entries.length > 0" class="date-range-bar">
      <span class="date-range-label">Диапазон цен:</span>
      <div class="date-presets">
        <button
          v-for="preset in datePresets"
          :key="`dp-${preset.key}`"
          type="button"
          :class="['date-preset-btn', { active: activeDatePreset === preset.key }]"
          @click="applyDatePreset(preset.key)"
        >
          {{ preset.label }}
        </button>
      </div>
      <div class="date-from-input-wrap">
        <span class="date-from-prefix">ОТ</span>
        <input
          v-model="dateFromInput"
          type="datetime-local"
          class="date-from-input"
          aria-label="Учитывать продажи с даты"
          @input="activeDatePreset = dateFromInput ? 'custom' : 'all'"
        />
        <span class="date-now-suffix">→ сейчас</span>
      </div>
      <span v-if="loadedDateSpanText" class="date-loaded-span">
        {{ loadedDateSpanText }}
      </span>
    </div>

    <div v-if="isLoading && entries.length === 0" class="inline-loader">
      <div class="inline-loader-row">
        <span class="inline-spinner"></span>
        <span>Загрузка истории продаж...</span>
      </div>
      <div class="skeleton-stack">
        <div class="skeleton-bar" style="width: 92%"></div>
        <div class="skeleton-bar" style="width: 74%"></div>
        <div class="skeleton-bar" style="width: 58%"></div>
      </div>
    </div>
    <div v-else-if="error" class="module-sales-state error">
      {{ error }}
    </div>
    <div v-else-if="mode !== 'valuation' && filteredEntries.length === 0" class="module-sales-state">
      По текущим фильтрам в загруженной истории нет продаж. Попробуйте загрузить больше сделок или сбросить фильтр.
    </div>
    <template v-else>
      <div v-if="mode !== 'valuation'" class="module-sales-kpis">
        <div class="sales-kpi">
          <span class="sales-kpi-label">Продано</span>
          <span class="sales-kpi-value">{{ formatNumber(summaryStats.count) }} шт.</span>
        </div>
        <div class="sales-kpi">
          <span class="sales-kpi-label">Оборот</span>
          <span class="sales-kpi-value accent">{{ formatPrice(summaryStats.totalVolume) }} ₽</span>
        </div>
        <div class="sales-kpi">
          <span class="sales-kpi-label">Средняя</span>
          <span class="sales-kpi-value">{{ formatPrice(summaryStats.avg) }} ₽</span>
        </div>
        <div class="sales-kpi">
          <span class="sales-kpi-label">Медиана</span>
          <span class="sales-kpi-value">{{ formatPrice(summaryStats.median) }} ₽</span>
        </div>
        <div class="sales-kpi">
          <span class="sales-kpi-label">Мин / Макс</span>
          <span class="sales-kpi-value">{{ formatPrice(summaryStats.min) }} — {{ formatPrice(summaryStats.max) }} ₽</span>
        </div>
      </div>

      <div v-if="mode === 'valuation'" class="valuation-card standalone-valuation">
        <div class="valuation-head">
          <div class="valuation-title-wrap">
            <h4>Оценка стоимости</h4>
            <span
              v-if="valuation"
              :class="['valuation-confidence', `conf-${valuation.confidenceLevel}`]"
              :title="valuation.confidenceTooltip"
            >
              Точность: {{ valuation.confidencePct }}%
            </span>
            <span v-if="valuation?.flipOpportunity" class="valuation-flip-badge">
              Флип: лот ниже медианы на {{ valuation.flipDiscountPct }}%
            </span>
          </div>
          <div class="valuation-head-actions">
            <button
              v-if="builderFullName"
              type="button"
              :class="['val-copy-btn', { copied: copiedBuilderName }]"
              :title="`Скопировать: ${builderFullName}`"
              @click="copyBuilderName"
            >
              {{ copiedBuilderName ? '✓ Скопировано' : `Копир. «${builderFullName}»` }}
            </button>
            <button
              v-if="hasBuilderSelection"
              type="button"
              class="val-reset-btn"
              @click="resetBuilder"
            >
              Сбросить модуль
            </button>
          </div>
        </div>

        <div class="mod-valuation-workspace">
          <div class="mod-builder-grid mod-builder-vertical" ref="builderGridRef">
            <div
              v-for="slot in builderSlots"
              :key="slot.key"
              :class="['mod-builder-card', `slot-${slot.key}`]"
            >
              <div class="mod-builder-card-head">
                <span class="mod-builder-title">{{ slot.title }}</span>
                <span
                  v-if="slot.tierInfo"
                  class="mod-builder-tier-tag"
                  :style="{ color: slot.tierInfo.color }"
                >
                  {{ slot.tierInfo.name }}
                </span>
              </div>
              <div class="mod-builder-inputs">
                <div class="mod-builder-dropdown">
                  <button
                    type="button"
                    :class="['mod-builder-trigger', { open: openBuilderDropdown === slot.key }]"
                    @click.stop="openBuilderDropdown = openBuilderDropdown === slot.key ? null : slot.key"
                  >
                    <span :class="['mod-trigger-text', { placeholder: !slot.selectedId }]">
                      {{ slot.selectedLabel || slot.placeholder }}
                    </span>
                    <span class="mod-trigger-actions">
                      <span
                        v-if="slot.selectedId"
                        class="mod-trigger-clear"
                        title="Очистить"
                        @click.stop="clearBuilderSlot(slot.key)"
                      >&times;</span>
                      <svg class="mod-trigger-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                    </span>
                  </button>
                  <div v-if="openBuilderDropdown === slot.key" class="mod-builder-menu">
                    <button
                      v-for="opt in slot.options"
                      :key="`${slot.key}-${opt.id}`"
                      type="button"
                      :class="['mod-builder-option', { active: slot.selectedId === opt.id }]"
                      @click="selectBuilderSlot(slot.key, opt.id)"
                    >
                      <span class="mbo-name">{{ opt.label }}</span>
                      <span v-if="opt.statLabel" class="mbo-stat">{{ opt.statLabel }}</span>
                    </button>
                  </div>
                </div>
                <div class="mod-builder-pct-wrap">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="154.43"
                    class="mod-builder-pct-input"
                    :value="slot.pct"
                    placeholder="0"
                    :aria-label="`Качество ${slot.title} в %`"
                    @input="onBuilderPctInput(slot.key, $event)"
                  />
                  <span class="mod-builder-pct-unit">%</span>
                </div>
              </div>
              <div class="mod-builder-presets">
                <button
                  v-for="preset in builderTierPresets"
                  :key="`${slot.key}-p-${preset.q}`"
                  type="button"
                  :class="['mod-tier-preset', `preset-q-${preset.q}`, { active: slot.tierInfo?.q === preset.q && slot.pct !== '' }]"
                  :title="`${preset.name}: ${preset.rangeLabel}`"
                  @click="setBuilderPct(slot.key, preset.value)"
                >
                  {{ preset.value }}
                </button>
              </div>
              <div v-if="slot.previewStats.length > 0" class="mod-builder-stats">
                <span
                  v-for="(st, sIdx) in slot.previewStats"
                  :key="`${slot.key}-ps-${sIdx}`"
                  :class="['mbs-chip', st.isGood ? 'stat-good' : 'stat-bad']"
                >
                  {{ st.label }} <strong>{{ st.formatted }}</strong>
                </span>
              </div>
            </div>
          </div>

          <aside
            :class="['mod-ss-panel', { 'is-dragover': isScreenshotDragOver, 'has-image': Boolean(savedScreenshot) }]"
            @dragover.prevent="isScreenshotDragOver = true"
            @dragleave.prevent="isScreenshotDragOver = false"
            @drop.prevent="onScreenshotDrop"
          >
            <input
              ref="fileInputRef"
              type="file"
              accept="image/*"
              class="mod-ss-file-input"
              @change="onScreenshotFileChange"
            />

            <template v-if="savedScreenshot">
              <div class="mod-ss-image-frame" @click="isScreenshotZoomed = true" title="Нажмите, чтобы увеличить">
                <img
                  :src="savedScreenshot"
                  alt="Скриншот модуля"
                  class="mod-ss-panel-img"
                />
              </div>
              <div v-if="isOcrRunning" class="mod-ocr-progress">
                <span class="inline-spinner sm"></span>
                <span>{{ ocrStatusText }} ({{ ocrProgress }}%)</span>
                <div class="mod-ocr-track">
                  <div class="mod-ocr-fill" :style="{ width: `${ocrProgress}%` }"></div>
                </div>
              </div>
              <div v-else-if="ocrMessage" :class="['mod-ocr-msg', ocrMessageType]">
                {{ ocrMessage }}
              </div>
              <div class="mod-ss-panel-actions">
                <button
                  type="button"
                  class="mod-ss-btn primary"
                  :disabled="isOcrRunning"
                  @click="pasteScreenshotFromClipboard"
                >
                  Вставить новый
                </button>
                <button
                  type="button"
                  class="mod-ss-btn"
                  :disabled="isOcrRunning"
                  @click="runOcrOnScreenshot(savedScreenshot)"
                >
                  Перечитать
                </button>
                <button
                  type="button"
                  class="mod-ss-btn"
                  :disabled="isOcrRunning"
                  @click="fileInputRef?.click()"
                >
                  Файл
                </button>
                <button
                  type="button"
                  class="mod-ss-btn danger"
                  :disabled="isOcrRunning"
                  @click="removeScreenshot"
                >
                  Удалить
                </button>
              </div>
            </template>

            <div v-else class="mod-ss-dropzone">
              <div class="mod-ss-drop-icon">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <circle cx="8.5" cy="8.5" r="1.5"></circle>
                  <polyline points="21 15 16 10 5 21"></polyline>
                </svg>
              </div>
              <span class="mod-ss-drop-title">Скриншот модуля</span>
              <span class="mod-ss-drop-sub">
                Вставьте карточку из игры — свойства и проценты перенесутся автоматически
              </span>
              <span class="mod-ss-hint">Нажмите <kbd>Ctrl+V</kbd> или перетащите картинку сюда</span>
              <div class="mod-ss-drop-btns">
                <button
                  type="button"
                  class="mod-ss-btn primary"
                  :disabled="isOcrRunning"
                  @click="pasteScreenshotFromClipboard"
                >
                  <span v-if="isOcrRunning" class="btn-spinner"></span>
                  Вставить скриншот
                </button>
                <button
                  type="button"
                  class="mod-ss-btn"
                  :disabled="isOcrRunning"
                  @click="fileInputRef?.click()"
                >
                  Выбрать файл
                </button>
              </div>
              <div v-if="isOcrRunning" class="mod-ocr-progress">
                <span class="inline-spinner sm"></span>
                <span>{{ ocrStatusText }} ({{ ocrProgress }}%)</span>
                <div class="mod-ocr-track">
                  <div class="mod-ocr-fill" :style="{ width: `${ocrProgress}%` }"></div>
                </div>
              </div>
              <div v-else-if="ocrMessage" :class="['mod-ocr-msg', ocrMessageType]">
                {{ ocrMessage }}
              </div>
            </div>
          </aside>
        </div>

        <template v-if="valuation">
          <div class="valuation-submeta">
            <span>База оценки: <strong>{{ valuation.basisLabel }}</strong></span>
            <span>{{ valuation.salesCount }} сд.{{ valuation.outliersRemoved > 0 ? ` (без ${valuation.outliersRemoved} выбр.)` : '' }} · {{ valuation.lotsCount }} конкурентов</span>
          </div>

          <div v-if="valuation.mixedQualitiesWarning" class="valuation-warning">
            Сейчас не указано качество модуля — выберите параметры в конструкторе выше (или фильтр <strong>Качество</strong>) для точной оценки.
          </div>

          <div class="valuation-tiers">
            <div class="val-tier">
              <span class="val-tier-label">Быстрая продажа</span>
              <strong class="val-tier-price">{{ formatPrice(valuation.fastPrice) }} ₽</strong>
              <span class="val-tier-sub">{{ valuation.fastHint }}</span>
            </div>
            <div class="val-tier val-tier-recommended">
              <span class="val-tier-label">Рекомендуемая цена</span>
              <strong class="val-tier-price accent">{{ formatPrice(valuation.optimalPrice) }} ₽</strong>
              <span class="val-tier-sub">{{ valuation.optimalHint }}</span>
            </div>
            <div class="val-tier">
              <span class="val-tier-label">На терпение / топ-ролл</span>
              <strong class="val-tier-price">{{ formatPrice(valuation.patientPrice) }} ₽</strong>
              <span class="val-tier-sub">{{ valuation.patientHint }}</span>
            </div>
          </div>

          <div class="val-split-grid">
            <div class="val-split-card">
              <div class="val-split-head">
                <span class="val-split-title">Ориентир по истории</span>
                <span class="val-split-tag tag-history">Спрос</span>
              </div>
              <div v-if="valuation.salesCount > 0" class="val-split-body">
                <strong class="val-split-main">{{ formatPrice(valuation.salesMedian) }} ₽</strong>
                <span class="val-split-meta">
                  медиана · P25–P75: <strong>{{ formatCompactPrice(valuation.salesP25) }} — {{ formatCompactPrice(valuation.salesP75) }} ₽</strong> · {{ valuation.salesCount }} сд.
                </span>
              </div>
              <div v-else class="val-split-body">
                <strong class="val-split-main muted">Нет продаж</strong>
                <span class="val-split-meta">в загруженной истории сделок пока 0</span>
              </div>
            </div>

            <div class="val-split-card">
              <div class="val-split-head">
                <span class="val-split-title">Текущий аукцион</span>
                <span class="val-split-tag tag-auction">Конкуренция</span>
              </div>
              <div v-if="valuation.minAsk !== null" class="val-split-body">
                <strong class="val-split-main">{{ formatPrice(valuation.minAsk) }} ₽</strong>
                <span class="val-split-meta">
                  мин. лот<template v-if="valuation.lotMedian"> · медиана: <strong>{{ formatCompactPrice(valuation.lotMedian) }} ₽</strong></template> · {{ valuation.lotsCount }} лот.
                </span>
              </div>
              <div v-else class="val-split-body">
                <strong class="val-split-main muted">Нет лотов</strong>
                <span class="val-split-meta">прямых и смежных конкурентов сейчас 0</span>
              </div>
            </div>
          </div>

          <div v-if="valuationSpread" :class="['val-spread-bar', `spread-${valuationSpread.tone}`]">
            <span class="val-spread-badge">{{ valuationSpread.badge }}</span>
            <span class="val-spread-text">{{ valuationSpread.text }}</span>
          </div>

          <ul class="valuation-reasons">
            <li v-for="(reason, rIdx) in valuation.reasons" :key="`vr-${rIdx}`">
              {{ reason }}
            </li>
          </ul>

          <div class="val-evidence-grid">
            <div class="val-evidence-panel">
              <div class="sales-panel-head">
                <h4>Активные лоты в расчёте ({{ evidenceLotsTotal }})</h4>
                <span class="sales-panel-hint">{{ valuation.lotsScopeLabel || 'от дешёвых к дорогим' }}</span>
              </div>
              <div v-if="evidenceLotsTotal > 0" class="val-evidence-table-wrap">
                <table class="val-evidence-table">
                  <thead>
                    <tr>
                      <th class="col-left">Модуль (свойства и %)</th>
                      <th>Цена выкупа</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(lot, lIdx) in visibleEvidenceLots" :key="`ev-l-${lIdx}`">
                      <td class="col-left">
                        <div class="ev-mod-head">
                          <span class="ev-q-dot" :style="{ backgroundColor: qualityNames[lot.q]?.color || '#94a3b8' }"></span>
                          <span class="ev-mod-name">{{ lot.fullName }}</span>
                          <span class="ev-q-label" :style="{ color: qualityNames[lot.q]?.color || '#94a3b8' }">
                            {{ qualityNames[lot.q]?.name || '' }}
                          </span>
                          <span
                            v-if="lot.matchTier"
                            :class="['ev-tier-badge', `tier-${lot.matchTier}`]"
                          >
                            {{ lot.matchTier === 'exact' ? 'Точное' : lot.matchTier === 'pair' ? 'Пара' : 'База' }}
                          </span>
                        </div>
                        <div class="ev-slots-list">
                          <div
                            v-for="(s, sIdx) in lot.slotDetails"
                            :key="`ev-ls-${sIdx}`"
                            class="ev-slot-line"
                          >
                            <span
                              class="ev-slot-badge"
                              :style="s.badgeStyle"
                            >
                              {{ s.name }}
                              <strong v-if="s.pctText">{{ s.pctText }}</strong>
                            </span>
                            <span class="ev-slot-stats">
                              <span
                                v-for="(st, stIdx) in s.stats"
                                :key="`ev-ls-st-${stIdx}`"
                                :class="['ev-stat-inline', st.isGood ? 'stat-good' : 'stat-bad']"
                              >
                                {{ st.label }} <strong>{{ st.formatted }}</strong>
                              </span>
                            </span>
                          </div>
                        </div>
                      </td>
                      <td class="ev-price">{{ formatPrice(lot.price) }} ₽</td>
                    </tr>
                  </tbody>
                </table>
                <button
                  v-if="evidenceLotsTotal > evidenceLotLimit"
                  type="button"
                  class="val-show-more-btn"
                  @click="evidenceLotLimit += 50"
                >
                  Показать ещё {{ Math.min(50, evidenceLotsTotal - evidenceLotLimit) }} (осталось {{ evidenceLotsTotal - evidenceLotLimit }})
                </button>
              </div>
              <div v-else class="val-evidence-empty">Активных лотов по этим параметрам сейчас нет.</div>
            </div>

            <div class="val-evidence-panel">
              <div class="sales-panel-head">
                <h4>Проданные модули в расчёте ({{ evidenceSalesTotal }})</h4>
                <span class="sales-panel-hint">{{ valuation.salesScopeLabel || 'от новых к старым' }}</span>
              </div>
              <div v-if="evidenceSalesTotal > 0" class="val-evidence-table-wrap">
                <table class="val-evidence-table">
                  <thead>
                    <tr>
                      <th class="col-left">Модуль (свойства и %)</th>
                      <th>Дата</th>
                      <th>Цена</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(sale, sIdx) in visibleEvidenceSales"
                      :key="`ev-s-${sIdx}`"
                      :class="{ 'is-outlier': sale.isOutlier }"
                    >
                      <td class="col-left">
                        <div class="ev-mod-head">
                          <span class="ev-q-dot" :style="{ backgroundColor: qualityNames[sale.q]?.color || '#94a3b8' }"></span>
                          <span class="ev-mod-name">{{ sale.fullName }}</span>
                          <span
                            v-if="sale.matchTier"
                            :class="['ev-tier-badge', `tier-${sale.matchTier}`]"
                          >
                            {{ sale.matchTier === 'exact' ? 'Точное' : sale.matchTier === 'pair' ? 'Пара' : 'База' }}
                          </span>
                          <span v-if="sale.isOutlier" class="ev-outlier-badge" title="Исключена из расчёта как выброс (2×IQR)">Выброс</span>
                        </div>
                        <div class="ev-slots-list">
                          <div
                            v-for="(s, stIdx) in sale.slotDetails"
                            :key="`ev-ss-${stIdx}`"
                            class="ev-slot-line"
                          >
                            <span
                              class="ev-slot-badge"
                              :style="s.badgeStyle"
                            >
                              {{ s.name }}
                              <strong v-if="s.pctText">{{ s.pctText }}</strong>
                            </span>
                            <span class="ev-slot-stats">
                              <span
                                v-for="(st, st2Idx) in s.stats"
                                :key="`ev-ss-st-${st2Idx}`"
                                :class="['ev-stat-inline', st.isGood ? 'stat-good' : 'stat-bad']"
                              >
                                {{ st.label }} <strong>{{ st.formatted }}</strong>
                              </span>
                            </span>
                          </div>
                        </div>
                      </td>
                      <td class="ev-date">{{ sale.dateText }}</td>
                      <td class="ev-price">{{ formatPrice(sale.price) }} ₽</td>
                    </tr>
                  </tbody>
                </table>
                <button
                  v-if="evidenceSalesTotal > evidenceSaleLimit"
                  type="button"
                  class="val-show-more-btn"
                  @click="evidenceSaleLimit += 50"
                >
                  Показать ещё {{ Math.min(50, evidenceSalesTotal - evidenceSaleLimit) }} (осталось {{ evidenceSalesTotal - evidenceSaleLimit }})
                </button>
              </div>
              <div v-else class="val-evidence-empty">В загруженной истории продаж по этим параметрам нет.</div>
            </div>
          </div>
          <div v-if="comboInsights" class="val-combo-insights">
            <div class="val-combo-head">
              <div>
                <h4>Какие префиксы и суффиксы дешевле / хуже уходят</h4>
                <span class="sales-panel-hint">{{ comboInsights.scopeLabel }} · база: медиана {{ formatCompactPrice(comboInsights.baseMedian) }} ₽ ({{ comboInsights.totalSales }} сд., {{ comboInsights.totalLots }} лот.)</span>
              </div>
            </div>
            <div class="val-combo-grid">
              <div class="val-combo-col">
                <div class="val-combo-col-title title-neg">Суффиксы (−) с этим эффектом</div>
                <table v-if="comboInsights.suffixes.length > 0" class="val-combo-table">
                  <thead>
                    <tr>
                      <th class="col-left">Суффикс</th>
                      <th>Сд.</th>
                      <th>Лоты</th>
                      <th>Медиана</th>
                      <th>К рынку</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="row in comboInsights.suffixes"
                      :key="`ci-s-${row.id}`"
                      :class="[`ci-${row.status}`, { 'ci-selected': row.isSelected }]"
                    >
                      <td class="col-left">
                        <span class="ci-name">{{ row.label }}</span>
                        <span v-if="row.isSelected" class="ci-tag ci-tag-sel">ваш</span>
                        <span v-if="row.status === 'illiquid'" class="ci-tag ci-tag-illiquid" title="На аукционе висит намного больше лотов, чем продано">плохо уходит</span>
                        <span v-else-if="row.status === 'cheap'" class="ci-tag ci-tag-cheap">дешевле</span>
                        <span v-else-if="row.status === 'expensive'" class="ci-tag ci-tag-exp">дороже</span>
                      </td>
                      <td class="ci-num">{{ row.salesCount }}</td>
                      <td class="ci-num">{{ row.lotsCount }}</td>
                      <td class="ci-num">{{ row.medianPrice > 0 ? `${formatCompactPrice(row.medianPrice)} ₽` : '—' }}</td>
                      <td :class="['ci-num', 'ci-diff', row.diffClass]">{{ row.diffText }}</td>
                    </tr>
                  </tbody>
                </table>
                <div v-else class="val-evidence-empty">Недостаточно данных по суффиксам (нужно ≥ 2 продаж или ≥ 3 лотов).</div>
              </div>

              <div class="val-combo-col">
                <div class="val-combo-col-title title-pos">Префиксы (+) с этим эффектом</div>
                <table v-if="comboInsights.prefixes.length > 0" class="val-combo-table">
                  <thead>
                    <tr>
                      <th class="col-left">Префикс</th>
                      <th>Сд.</th>
                      <th>Лоты</th>
                      <th>Медиана</th>
                      <th>К рынку</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="row in comboInsights.prefixes"
                      :key="`ci-p-${row.id}`"
                      :class="[`ci-${row.status}`, { 'ci-selected': row.isSelected }]"
                    >
                      <td class="col-left">
                        <span class="ci-name">{{ row.label }}</span>
                        <span v-if="row.isSelected" class="ci-tag ci-tag-sel">ваш</span>
                        <span v-if="row.status === 'illiquid'" class="ci-tag ci-tag-illiquid" title="На аукционе висит намного больше лотов, чем продано">плохо уходит</span>
                        <span v-else-if="row.status === 'cheap'" class="ci-tag ci-tag-cheap">дешевле</span>
                        <span v-else-if="row.status === 'expensive'" class="ci-tag ci-tag-exp">дороже</span>
                      </td>
                      <td class="ci-num">{{ row.salesCount }}</td>
                      <td class="ci-num">{{ row.lotsCount }}</td>
                      <td class="ci-num">{{ row.medianPrice > 0 ? `${formatCompactPrice(row.medianPrice)} ₽` : '—' }}</td>
                      <td :class="['ci-num', 'ci-diff', row.diffClass]">{{ row.diffText }}</td>
                    </tr>
                  </tbody>
                </table>
                <div v-else class="val-evidence-empty">Недостаточно данных по префиксам (нужно ≥ 2 продаж или ≥ 3 лотов).</div>
              </div>
            </div>
          </div>
        </template>
        <div v-else class="valuation-empty">
          В загруженной истории ещё нет продаж для выбранного модуля. Нажмите <strong>«+1000 сделок»</strong> выше, чтобы подтянуть больше данных.
        </div>
      </div>

      <div v-if="mode !== 'valuation'" class="module-sales-grid">
        <div class="sales-panel">
          <div class="sales-panel-head">
            <h4>Основные эффекты</h4>
            <div class="sales-sort-toggle">
              <button
                type="button"
                :class="['sort-mini-btn', { active: mainSortMode === 'count' }]"
                @click="mainSortMode = 'count'"
              >
                По кол-ву
              </button>
              <button
                type="button"
                :class="['sort-mini-btn', { active: mainSortMode === 'price' }]"
                @click="mainSortMode = 'price'"
              >
                По цене
              </button>
            </div>
          </div>
          <div class="sales-bars">
            <button
              v-for="row in mainEffectBars"
              :key="`main-bar-${row.id}`"
              type="button"
              :class="['sales-bar-row', { active: selectedAttrs.has(row.id) }]"
              @mouseenter="showBarTooltip($event, row, 'main')"
              @mousemove="moveBarTooltip($event)"
              @mouseleave="hideBarTooltip"
              @click="emit('toggleAttr', row.id, 'main')"
            >
              <div class="sales-bar-top">
                <span class="sales-bar-label">{{ row.label }}</span>
                <span class="sales-bar-metrics">
                  <strong>{{ row.count }}</strong>
                  <span class="sales-bar-share">({{ row.share }}%)</span>
                  <span class="sales-bar-price">ср. {{ formatCompactPrice(row.avg) }} ₽</span>
                </span>
              </div>
              <div class="sales-bar-track">
                <div
                  class="sales-bar-fill fill-main"
                  :style="{ width: `${row.barPct}%` }"
                ></div>
              </div>
            </button>
          </div>
        </div>

        <div class="sales-panel">
          <div class="sales-panel-head">
            <h4 class="title-pos">Префиксы (+) в покупках</h4>
            <span class="sales-panel-hint">с чем покупают</span>
          </div>
          <div class="sales-bars">
            <button
              v-for="row in prefixBars"
              :key="`pre-bar-${row.id}`"
              type="button"
              :class="['sales-bar-row', { active: selectedAttrs.has(row.id) }]"
              @mouseenter="showBarTooltip($event, row, 'pre')"
              @mousemove="moveBarTooltip($event)"
              @mouseleave="hideBarTooltip"
              @click="emit('toggleAttr', row.id, 'pre')"
            >
              <div class="sales-bar-top">
                <span class="sales-bar-label">
                  {{ row.label }}
                  <span v-if="row.statLabel" class="sales-bar-sub">{{ row.statLabel }}</span>
                </span>
                <span class="sales-bar-metrics">
                  <strong>{{ row.count }}</strong>
                  <span class="sales-bar-share">({{ row.share }}%)</span>
                  <span class="sales-bar-price">ср. {{ formatCompactPrice(row.avg) }} ₽</span>
                </span>
              </div>
              <div class="sales-bar-track">
                <div
                  class="sales-bar-fill fill-pos"
                  :style="{ width: `${row.barPct}%` }"
                ></div>
              </div>
            </button>
          </div>
        </div>

        <div class="sales-panel">
          <div class="sales-panel-head">
            <h4 class="title-neg">Суффиксы (−) в покупках</h4>
            <span class="sales-panel-hint">с чем покупают</span>
          </div>
          <div class="sales-bars">
            <button
              v-for="row in suffixBars"
              :key="`suf-bar-${row.id}`"
              type="button"
              :class="['sales-bar-row', { active: selectedAttrs.has(row.id) }]"
              @mouseenter="showBarTooltip($event, row, 'suf')"
              @mousemove="moveBarTooltip($event)"
              @mouseleave="hideBarTooltip"
              @click="emit('toggleAttr', row.id, 'suf')"
            >
              <div class="sales-bar-top">
                <span class="sales-bar-label">
                  {{ row.label }}
                  <span v-if="row.statLabel" class="sales-bar-sub">{{ row.statLabel }}</span>
                </span>
                <span class="sales-bar-metrics">
                  <strong>{{ row.count }}</strong>
                  <span class="sales-bar-share">({{ row.share }}%)</span>
                  <span class="sales-bar-price">ср. {{ formatCompactPrice(row.avg) }} ₽</span>
                </span>
              </div>
              <div class="sales-bar-track">
                <div
                  class="sales-bar-fill fill-neg"
                  :style="{ width: `${row.barPct}%` }"
                ></div>
              </div>
            </button>
          </div>
        </div>
      </div>

      <div v-if="mode !== 'valuation' && comboRows.length > 0" class="sales-combos-panel">
        <div class="sales-panel-head">
          <h4>Топ купленных сочетаний</h4>
          <span class="sales-panel-hint">показаны первые {{ comboRows.length }} по числу сделок</span>
        </div>
        <div class="sales-combos-table-wrap">
          <table class="sales-combos-table">
            <thead>
              <tr>
                <th class="col-left">Сочетание (Префикс + Суффикс + Эффект)</th>
                <th>Продано</th>
                <th>Средняя цена</th>
                <th>Медиана</th>
                <th>Мин — Макс</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="combo in comboRows" :key="combo.key">
                <td class="col-left">
                  <div class="combo-cell-stack">
                    <div class="combo-name-cell">
                      <span class="combo-name">{{ combo.fullName }}</span>
                      <button
                        type="button"
                        :class="['combo-copy-btn', { copied: copiedComboKey === combo.key }]"
                        :title="`Скопировать: ${combo.fullName}`"
                        @click="copyComboName(combo.key, combo.fullName)"
                      >
                        {{ copiedComboKey === combo.key ? '✓' : 'Копир.' }}
                      </button>
                    </div>
                    <div v-if="combo.avgStats.length > 0" class="combo-stats-line">
                      <span
                        v-for="(st, sIdx) in combo.avgStats"
                        :key="`${combo.key}-st-${sIdx}`"
                        :class="['combo-stat-chip', st.isGood ? 'stat-good' : 'stat-bad']"
                        :title="st.tooltip"
                      >
                        <span class="combo-stat-label">{{ st.label }}</span>
                        <strong class="combo-stat-val">{{ st.formatted }}</strong>
                      </span>
                    </div>
                  </div>
                </td>
                <td>{{ combo.count }}</td>
                <td class="combo-price-accent">{{ formatPrice(combo.avg) }} ₽</td>
                <td>{{ formatPrice(combo.median) }} ₽</td>
                <td class="combo-range">{{ formatCompactPrice(combo.min) }} — {{ formatCompactPrice(combo.max) }} ₽</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <Teleport to="body">
      <div
        v-if="isScreenshotZoomed && savedScreenshot"
        class="mod-ss-lightbox"
        @click="isScreenshotZoomed = false"
      >
        <img :src="savedScreenshot" alt="Скриншот модуля (увеличено)" class="mod-ss-lightbox-img" @click.stop />
        <button type="button" class="mod-ss-lightbox-close" @click="isScreenshotZoomed = false" aria-label="Закрыть">&times;</button>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="barTooltip.visible && barTooltip.row"
        class="module-sales-tooltip"
        :style="{ left: `${barTooltip.x}px`, top: `${barTooltip.y}px` }"
      >
        <div class="mst-header">
          <span :class="['mst-dot', `dot-${barTooltip.slot}`]"></span>
          <div class="mst-title-wrap">
            <span class="mst-title">{{ barTooltip.row.label }}</span>
            <span v-if="barTooltip.row.statLabel" class="mst-stat">{{ barTooltip.row.statLabel }}</span>
          </div>
        </div>
        <div class="mst-rows">
          <div class="mst-row">
            <span>Сделок</span>
            <strong>{{ barTooltip.row.count }} <span class="mst-muted">({{ barTooltip.row.share }}%)</span></strong>
          </div>
          <div class="mst-row">
            <span>Средняя</span>
            <strong class="mst-accent">{{ formatPrice(barTooltip.row.avg) }} ₽</strong>
          </div>
          <div class="mst-row">
            <span>Медиана</span>
            <strong>{{ formatPrice(barTooltip.row.median) }} ₽</strong>
          </div>
          <div class="mst-row">
            <span>Диапазон</span>
            <span class="mst-range">{{ formatCompactPrice(barTooltip.row.min) }} — {{ formatCompactPrice(barTooltip.row.max) }} ₽</span>
          </div>
        </div>
        <div class="mst-hint">
          {{ selectedAttrs.has(barTooltip.row.id) ? 'Клик — убрать фильтр' : 'Клик — добавить в фильтр' }}
        </div>
      </div>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { fetchPriceHistory, fetchCachedPriceHistory, syncNewPriceHistory, API_BASE_URL } from '../services/dataService';
import { recognizeModuleScreenshot } from '../services/moduleOcr';
import type { PriceHistoryEntry, AuctionLot } from '../types/stalcraft';

interface StatBarRow {
  id: string;
  label: string;
  statLabel: string;
  count: number;
  share: number;
  avg: number;
  median: number;
  min: number;
  max: number;
  barPct: number;
}

const HISTORY_PAGE_SIZE = 200;

const props = defineProps<{
  itemId: string;
  region?: string;
  mode?: 'analytics' | 'valuation';
  selectedQualities: number[];
  selectedAttrs: Set<string>;
  searchQuery: string;
  qualityNames: Record<number, { name: string; color: string }>;
  getAttrLabel: (definitionId?: string) => string;
  getStatLabel: (definitionId?: string) => string;
  getAttrStats: (attr: any) => { label: string; value: number; isGood: boolean; unit: '%' | '' }[];
  getQualityPct: (quality?: number, statsRandom?: number) => number | null;
  getStatsFromPct: (definitionId: string, attrType: number, pct: number) => { label: string; formatted: string; isGood: boolean }[];
  prefixOptions: { id: string; label: string; statLabel: string }[];
  suffixOptions: { id: string; label: string; statLabel: string }[];
  mainOptions: { id: string; label: string; statLabel: string }[];
  qualityRanges: Record<number, [number, number]>;
  filteredAuctionLots: AuctionLot[];
  allAuctionLots: AuctionLot[];
}>();

const emit = defineEmits<{
  (e: 'toggleAttr', definitionId: string, slot?: 'pre' | 'suf' | 'main'): void;
}>();

const barTooltip = ref<{
  visible: boolean;
  x: number;
  y: number;
  slot: 'pre' | 'suf' | 'main';
  row: StatBarRow | null;
}>({
  visible: false,
  x: 0,
  y: 0,
  slot: 'main',
  row: null,
});

const positionTooltip = (event: MouseEvent) => {
  const pad = 16;
  const estW = 248;
  const estH = 175;
  let x = event.clientX + pad;
  let y = event.clientY + pad;
  if (x + estW > window.innerWidth - 10) x = event.clientX - estW - pad;
  if (y + estH > window.innerHeight - 10) y = event.clientY - estH - pad;
  barTooltip.value.x = Math.max(8, x);
  barTooltip.value.y = Math.max(8, y);
};

const showBarTooltip = (event: MouseEvent, row: StatBarRow, slot: 'pre' | 'suf' | 'main') => {
  barTooltip.value.row = row;
  barTooltip.value.slot = slot;
  barTooltip.value.visible = true;
  positionTooltip(event);
};

const moveBarTooltip = (event: MouseEvent) => {
  if (!barTooltip.value.visible) return;
  positionTooltip(event);
};

const hideBarTooltip = () => {
  barTooltip.value.visible = false;
};

const entries = ref<PriceHistoryEntry[]>([]);
const totalAvailable = ref(0);
const offset = ref(0);
const isLoading = ref(false);
const isSyncing = ref(false);
const cacheStatusText = ref('');
const error = ref<string | null>(null);
const mainSortMode = ref<'count' | 'price'>('count');
const copiedComboKey = ref<string | null>(null);
const loadBatchSize = ref(1000);
const loadProgressText = ref('');
const isResetMenuOpen = ref(false);
const resetMenuRef = ref<HTMLElement | null>(null);
const activeDatePreset = ref<'all' | '1h' | '6h' | '24h' | '3d' | '7d' | '14d' | 'custom'>('all');
const dateFromInput = ref('');
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const datePresets: { key: 'all' | '1h' | '6h' | '24h' | '3d' | '7d' | '14d'; label: string; ms: number | null }[] = [
  { key: 'all', label: 'Всё', ms: null },
  { key: '1h', label: '1ч', ms: 3600 * 1000 },
  { key: '6h', label: '6ч', ms: 6 * 3600 * 1000 },
  { key: '24h', label: '24ч', ms: 24 * 3600 * 1000 },
  { key: '3d', label: '3д', ms: 3 * 24 * 3600 * 1000 },
  { key: '7d', label: '7д', ms: 7 * 24 * 3600 * 1000 },
  { key: '14d', label: '14д', ms: 14 * 24 * 3600 * 1000 },
];

const toLocalDatetimeInput = (ms: number): string => {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const applyDatePreset = (key: 'all' | '1h' | '6h' | '24h' | '3d' | '7d' | '14d') => {
  activeDatePreset.value = key;
  const preset = datePresets.find(p => p.key === key);
  if (!preset || preset.ms === null) {
    dateFromInput.value = '';
  } else {
    dateFromInput.value = toLocalDatetimeInput(Date.now() - preset.ms);
  }
};

const dateFromMs = computed<number | null>(() => {
  if (!dateFromInput.value) return null;
  const t = new Date(dateFromInput.value).getTime();
  return Number.isFinite(t) ? t : null;
});

const timeFilteredEntries = computed(() => {
  const minMs = dateFromMs.value;
  if (minMs === null) return entries.value;
  return entries.value.filter(e => new Date(e.time).getTime() >= minMs);
});

const loadedDateSpanText = computed(() => {
  if (entries.value.length === 0) return '';
  const times = entries.value.map(e => new Date(e.time).getTime()).filter(Number.isFinite);
  if (times.length === 0) return '';
  const oldest = new Date(Math.min(...times));
  const fmt = oldest.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const shownCount = timeFilteredEntries.value.length;
  return `В кэше с ${fmt} · в диапазоне: ${shownCount} из ${entries.value.length}`;
});

const remainingCount = computed(() => Math.max(0, totalAvailable.value - entries.value.length));
const canLoadMore = computed(() => remainingCount.value > 0);

const activeFilterSummary = computed(() => {
  const parts: string[] = [];
  if (props.selectedQualities.length > 0) {
    const names = props.selectedQualities.map(q => props.qualityNames[q]?.name || String(q));
    parts.push(`качество: ${names.join(', ')}`);
  }
  if (props.selectedAttrs.size > 0) {
    const names = Array.from(props.selectedAttrs).map(id => props.getAttrLabel(id));
    parts.push(`свойства: ${names.join(', ')}`);
  }
  if (props.searchQuery.trim()) {
    parts.push(`поиск: «${props.searchQuery.trim()}»`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'все качества и эффекты';
});

const CACHE_AUTO_SYNC_INTERVAL_MS = 2 * 60 * 1000;

const syncNewEntries = async (manual = false) => {
  if (!props.itemId || isSyncing.value) return;
  if (manual) isResetMenuOpen.value = false;
  isSyncing.value = true;
  if (entries.value.length > 0) {
    cacheStatusText.value = 'проверка новых...';
  }
  error.value = null;
  try {
    const syncRes = await syncNewPriceHistory(props.itemId, props.region || 'ru');
    totalAvailable.value = syncRes.total || totalAvailable.value;

    const incoming = syncRes.newPrices || [];
    if (incoming.length > 0) {
      const seen = new Set(entries.value.map(makeEntryKey));
      const added: PriceHistoryEntry[] = [];
      for (const item of incoming) {
        const key = makeEntryKey(item);
        if (!seen.has(key)) {
          seen.add(key);
          added.push(item);
        }
      }
      if (added.length > 0) {
        entries.value = [...added, ...entries.value].sort(
          (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()
        );
      }
      offset.value = entries.value.length;
      cacheStatusText.value = `+${syncRes.addedCount} новых`;
    } else {
      cacheStatusText.value = 'актуально';
    }
  } catch (err) {
    console.error('Failed to sync new module sales:', err);
    if (entries.value.length === 0) {
      error.value = 'Не удалось загрузить историю продаж модулей.';
    } else if (manual) {
      error.value = 'Не удалось догрузить новые сделки (API временно не ответил). Локальный кэш сохранён.';
    } else {
      cacheStatusText.value = 'оффлайн (из файла)';
    }
  } finally {
    isSyncing.value = false;
  }
};

const loadInitial = async () => {
  if (!props.itemId) return;
  isLoading.value = true;
  error.value = null;
  cacheStatusText.value = '';
  entries.value = [];
  offset.value = 0;
  totalAvailable.value = 0;

  let hasLocalCache = false;
  let needsAutoSync = true;

  try {
    // 1. Instant load from local file backend/cache/{region}-{itemId}.json (0 API calls)
    const cached = await fetchCachedPriceHistory(props.itemId, props.region || 'ru');
    if (cached.prices && cached.prices.length > 0) {
      entries.value = cached.prices;
      totalAvailable.value = cached.total || cached.prices.length;
      offset.value = cached.prices.length;
      hasLocalCache = true;
      cacheStatusText.value = 'из файла';

      if (cached.updatedAt) {
        const ageMs = Date.now() - new Date(cached.updatedAt).getTime();
        if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < CACHE_AUTO_SYNC_INTERVAL_MS) {
          needsAutoSync = false;
        }
      }
    }
  } catch (err) {
    console.warn('Could not read local history cache, falling back to sync:', err);
  } finally {
    if (hasLocalCache) {
      isLoading.value = false;
    }
  }

  // 2. If cache is empty OR older than 2 min, fetch ONLY new deals since the newest cached record
  if (!hasLocalCache) {
    try {
      await syncNewEntries(false);
    } finally {
      isLoading.value = false;
    }
  } else if (needsAutoSync) {
    void syncNewEntries(false);
  }
};

const confirmClearAndRefresh = async () => {
  isResetMenuOpen.value = false;
  try {
    const resp = await fetch(`${API_BASE_URL}/api/auction/${props.region || 'ru'}/${props.itemId}/history/cache`, {
      method: 'DELETE',
    });
    if (!resp.ok) {
      throw new Error('Failed to clear cache');
    }
    await loadInitial();
  } catch (err) {
    console.error('Failed to clear history cache:', err);
    error.value = 'Не удалось очистить кэш истории.';
  }
};

const makeEntryKey = (item: PriceHistoryEntry): string => {
  const attrs = Array.isArray(item.additional?.attributes)
    ? item.additional.attributes.map((a: any) => `${a.definitionId || ''}:${a.statsRandom ?? ''}`).join(',')
    : '';
  return `${item.time}|${item.price}|${item.amount}|${item.additional?.qlt ?? ''}|${attrs}`;
};

const loadMorePages = async (pages: number) => {
  if (isLoading.value || !canLoadMore.value) return;
  isLoading.value = true;
  error.value = null;
  try {
    const seen = new Set(entries.value.map(makeEntryKey));
    for (let i = 0; i < pages; i++) {
      if (entries.value.length >= totalAvailable.value) break;
      loadProgressText.value = `${i + 1}/${pages}...`;
      let res: { total: number; prices: PriceHistoryEntry[] } | null = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          res = await fetchPriceHistory(props.itemId, props.region || 'ru', HISTORY_PAGE_SIZE, offset.value);
          break;
        } catch (err) {
          if (attempt === 3) throw err;
          await new Promise(r => setTimeout(r, 500 * attempt));
        }
      }
      if (!res) break;
      const batch = res.prices || [];
      totalAvailable.value = res.total || totalAvailable.value;
      if (batch.length === 0) break;
      offset.value += batch.length;
      for (const item of batch) {
        const key = makeEntryKey(item);
        if (!seen.has(key)) {
          seen.add(key);
          entries.value.push(item);
        }
      }
    }
  } catch (err) {
    console.error('Failed to load more module sales:', err);
    error.value = 'Не удалось догрузить часть истории (API временно не ответил). Попробуйте ещё раз — уже загруженные данные сохранены.';
  } finally {
    isLoading.value = false;
    loadProgressText.value = '';
  }
};

const openBuilderDropdown = ref<'pre' | 'suf' | 'main' | null>(null);
const builderGridRef = ref<HTMLElement | null>(null);
const copiedBuilderName = ref(false);
const evidenceLotLimit = ref(15);
const evidenceSaleLimit = ref(15);
let copiedBuilderTimer: ReturnType<typeof setTimeout> | undefined;

const SCREENSHOT_STORAGE_KEY = 'sc-module-valuation-screenshot';
const fileInputRef = ref<HTMLInputElement | null>(null);
const savedScreenshot = ref<string | null>(null);
const isScreenshotZoomed = ref(false);
const isScreenshotDragOver = ref(false);
const isOcrRunning = ref(false);
const ocrProgress = ref(0);
const ocrStatusText = ref('');
const ocrMessage = ref('');
const ocrMessageType = ref<'success' | 'warn' | 'error'>('success');

const loadSavedScreenshot = () => {
  try {
    const raw = localStorage.getItem(SCREENSHOT_STORAGE_KEY);
    if (raw && raw.startsWith('data:image/')) {
      savedScreenshot.value = raw;
    }
  } catch (err) {
    console.warn('Failed to load saved screenshot:', err);
  }
};

const persistScreenshot = (dataUrl: string | null) => {
  savedScreenshot.value = dataUrl;
  try {
    if (dataUrl) localStorage.setItem(SCREENSHOT_STORAGE_KEY, dataUrl);
    else localStorage.removeItem(SCREENSHOT_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to persist screenshot in localStorage:', err);
  }
};

const removeScreenshot = () => {
  persistScreenshot(null);
  ocrMessage.value = '';
  isScreenshotZoomed.value = false;
};

const runOcrOnScreenshot = async (dataUrl: string) => {
  if (isOcrRunning.value) return;
  isOcrRunning.value = true;
  ocrProgress.value = 0;
  ocrStatusText.value = 'Запуск распознавания...';
  ocrMessage.value = '';

  try {
    const res = await recognizeModuleScreenshot(
      dataUrl,
      props.prefixOptions,
      props.suffixOptions,
      props.mainOptions,
      (pct, status) => {
        ocrProgress.value = pct;
        ocrStatusText.value = status;
      }
    );

    const foundParts: string[] = [];
    const missingParts: string[] = [];

    if (res.preId) {
      builderState.preId = res.preId;
      if (res.prePct) builderState.prePct = res.prePct;
      foundParts.push(`${props.getAttrLabel(res.preId)}${res.prePct ? ` ${res.prePct.replace('.', ',')}%` : ''}`);
    } else {
      missingParts.push('префикс');
    }

    if (res.sufId) {
      builderState.sufId = res.sufId;
      if (res.sufPct) builderState.sufPct = res.sufPct;
      foundParts.push(`${props.getAttrLabel(res.sufId)}${res.sufPct ? ` ${res.sufPct.replace('.', ',')}%` : ''}`);
    } else {
      missingParts.push('суффикс');
    }

    if (res.mainId) {
      builderState.mainId = res.mainId;
      if (res.mainPct) builderState.mainPct = res.mainPct;
      foundParts.push(`${props.getAttrLabel(res.mainId)}${res.mainPct ? ` ${res.mainPct.replace('.', ',')}%` : ''}`);
    } else {
      missingParts.push('основной эффект');
    }

    if (foundParts.length === 3 && res.prePct && res.sufPct && res.mainPct) {
      ocrMessageType.value = 'success';
      ocrMessage.value = `Распознано: ${foundParts.join(' · ')}`;
    } else if (foundParts.length > 0) {
      ocrMessageType.value = 'warn';
      ocrMessage.value = `Частично распознано: ${foundParts.join(' · ')}.${missingParts.length > 0 ? ` Не найдено: ${missingParts.join(', ')}.` : ''} Проверьте значения ниже.`;
    } else {
      ocrMessageType.value = 'error';
      ocrMessage.value = 'Не удалось распознать свойства на скриншоте. Попробуйте более чёткую обрезку карточки модуля.';
    }
  } catch (err) {
    console.error('OCR failed:', err);
    ocrMessageType.value = 'error';
    ocrMessage.value = 'Ошибка распознавания скриншота.';
  } finally {
    isOcrRunning.value = false;
  }
};

const handleScreenshotBlob = (blob: Blob) => {
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = typeof reader.result === 'string' ? reader.result : '';
    if (!dataUrl.startsWith('data:image/')) return;
    persistScreenshot(dataUrl);
    runOcrOnScreenshot(dataUrl);
  };
  reader.readAsDataURL(blob);
};

const pasteScreenshotFromClipboard = async () => {
  if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
    ocrMessageType.value = 'warn';
    ocrMessage.value = 'Браузер не поддерживает чтение картинок кнопкой — нажмите Ctrl+V прямо на этой вкладке или выберите файл.';
    return;
  }
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imgType = item.types.find(t => t.startsWith('image/'));
      if (imgType) {
        const blob = await item.getType(imgType);
        handleScreenshotBlob(blob);
        return;
      }
    }
    ocrMessageType.value = 'warn';
    ocrMessage.value = 'В буфере обмена нет изображения. Скопируйте скриншот (Win+Shift+S) и попробуйте снова.';
  } catch {
    ocrMessageType.value = 'warn';
    ocrMessage.value = 'Нет доступа к буферу обмена — нажмите Ctrl+V прямо на этой вкладке или используйте «Выбрать файл».';
  }
};

const onScreenshotFileChange = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    handleScreenshotBlob(file);
  }
  input.value = '';
};

const onScreenshotDrop = (event: DragEvent) => {
  isScreenshotDragOver.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file && file.type.startsWith('image/')) {
    handleScreenshotBlob(file);
  }
};

const handleWindowPaste = (event: ClipboardEvent) => {
  if (props.mode !== 'valuation') return;
  const target = event.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
  const items = event.clipboardData?.items;
  if (!items) return;
  for (const item of Array.from(items)) {
    if (item.type.startsWith('image/')) {
      const blob = item.getAsFile();
      if (blob) {
        event.preventDefault();
        handleScreenshotBlob(blob);
        return;
      }
    }
  }
};

const handleLightboxEsc = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && isScreenshotZoomed.value) {
    isScreenshotZoomed.value = false;
  }
};

const builderState = reactive({
  preId: '' as string,
  prePct: '' as string,
  sufId: '' as string,
  sufPct: '' as string,
  mainId: '' as string,
  mainPct: '' as string,
});

const builderTierPresets = [
  { q: 0, value: 10, name: 'Обычное', rangeLabel: '0–18,7%' },
  { q: 1, value: 30, name: 'Необычное', rangeLabel: '18,7–40,2%' },
  { q: 2, value: 52, name: 'Особое', rangeLabel: '40,2–64,6%' },
  { q: 3, value: 78, name: 'Редкое', rangeLabel: '64,6–91,7%' },
  { q: 4, value: 107, name: 'Исключительное', rangeLabel: '91,7–121,7%' },
  { q: 5, value: 138, name: 'Легендарное', rangeLabel: '121,7–154,4%' },
];

const getTierByPct = (pctRaw: string): { q: number; name: string; color: string; luckPct: number } | null => {
  const num = parseFloat(pctRaw.replace(',', '.'));
  if (!Number.isFinite(num) || pctRaw === '') return null;
  for (let q = 0; q <= 5; q++) {
    const range = props.qualityRanges[q];
    if (!range) continue;
    const [min, max] = range;
    if (num <= max || q === 5) {
      const luckPct = Math.max(0, Math.min(100, Math.round(((num - min) / (max - min)) * 100)));
      const info = props.qualityNames[q] || { name: `Q${q}`, color: '#94a3b8' };
      return { q, name: info.name, color: info.color, luckPct };
    }
  }
  return null;
};

const hasBuilderSelection = computed(() =>
  Boolean(builderState.preId || builderState.sufId || builderState.mainId || builderState.prePct !== '' || builderState.sufPct !== '' || builderState.mainPct !== '')
);

const builderFullName = computed(() => {
  if (!builderState.preId && !builderState.sufId && !builderState.mainId) return '';
  return [
    builderState.preId ? props.getAttrLabel(builderState.preId) : '',
    builderState.sufId ? props.getAttrLabel(builderState.sufId) : '',
    builderState.mainId ? props.getAttrLabel(builderState.mainId) : '',
  ].filter(Boolean).join(' ');
});

const selectBuilderSlot = (slot: 'pre' | 'suf' | 'main', id: string) => {
  if (slot === 'pre') builderState.preId = id;
  else if (slot === 'suf') builderState.sufId = id;
  else builderState.mainId = id;
  openBuilderDropdown.value = null;
};

const clearBuilderSlot = (slot: 'pre' | 'suf' | 'main') => {
  if (slot === 'pre') { builderState.preId = ''; builderState.prePct = ''; }
  else if (slot === 'suf') { builderState.sufId = ''; builderState.sufPct = ''; }
  else { builderState.mainId = ''; builderState.mainPct = ''; }
};

const setBuilderPct = (slot: 'pre' | 'suf' | 'main', val: number) => {
  const s = String(val);
  if (slot === 'pre') builderState.prePct = s;
  else if (slot === 'suf') builderState.sufPct = s;
  else builderState.mainPct = s;
};

const onBuilderPctInput = (slot: 'pre' | 'suf' | 'main', e: Event) => {
  const v = (e.target as HTMLInputElement).value;
  if (slot === 'pre') builderState.prePct = v;
  else if (slot === 'suf') builderState.sufPct = v;
  else builderState.mainPct = v;
};

const resetBuilder = () => {
  builderState.preId = '';
  builderState.prePct = '';
  builderState.sufId = '';
  builderState.sufPct = '';
  builderState.mainId = '';
  builderState.mainPct = '';
  openBuilderDropdown.value = null;
};

const copyBuilderName = async () => {
  if (!builderFullName.value) return;
  try {
    await navigator.clipboard.writeText(builderFullName.value);
    copiedBuilderName.value = true;
    if (copiedBuilderTimer) clearTimeout(copiedBuilderTimer);
    copiedBuilderTimer = setTimeout(() => { copiedBuilderName.value = false; }, 1500);
  } catch (err) {
    console.warn('Failed to copy builder name:', err);
  }
};

const builderSlots = computed(() => {
  const makeSlot = (
    key: 'pre' | 'suf' | 'main',
    title: string,
    placeholder: string,
    attrType: number,
    selectedId: string,
    pct: string,
    options: { id: string; label: string; statLabel: string }[]
  ) => {
    const tierInfo = getTierByPct(pct);
    const numPct = parseFloat(pct.replace(',', '.'));
    const previewStats = selectedId && Number.isFinite(numPct) && pct !== ''
      ? props.getStatsFromPct(selectedId, attrType, numPct)
      : [];
    return {
      key,
      title,
      placeholder,
      selectedId,
      selectedLabel: selectedId ? props.getAttrLabel(selectedId) : '',
      pct,
      tierInfo,
      options,
      previewStats,
    };
  };
  return [
    makeSlot('pre', 'Префикс (+) · Надстройка', 'Выберите префикс...', 0, builderState.preId, builderState.prePct, props.prefixOptions),
    makeSlot('suf', 'Суффикс (−) · Отклонение', 'Выберите суффикс...', 1, builderState.sufId, builderState.sufPct, props.suffixOptions),
    makeSlot('main', 'Основной · Концепт', 'Выберите эффект...', 2, builderState.mainId, builderState.mainPct, props.mainOptions),
  ];
});

const handleBuilderOutsideClick = (event: MouseEvent) => {
  const target = event.target as Node;
  if (openBuilderDropdown.value && builderGridRef.value && !builderGridRef.value.contains(target)) {
    openBuilderDropdown.value = null;
  }
  if (isResetMenuOpen.value && resetMenuRef.value && !resetMenuRef.value.contains(target)) {
    isResetMenuOpen.value = false;
  }
};

onMounted(() => {
  loadInitial();
  loadSavedScreenshot();
  document.addEventListener('click', handleBuilderOutsideClick);
  window.addEventListener('paste', handleWindowPaste);
  document.addEventListener('keydown', handleLightboxEsc);
});
onBeforeUnmount(() => {
  document.removeEventListener('click', handleBuilderOutsideClick);
  window.removeEventListener('paste', handleWindowPaste);
  document.removeEventListener('keydown', handleLightboxEsc);
});
watch(() => props.itemId, loadInitial);

const filteredEntries = computed(() => {
  const qualSet = new Set(props.selectedQualities);
  const attrList = Array.from(props.selectedAttrs);
  const tokens = props.searchQuery
    .trim()
    .toLowerCase()
    .replace(/[«»"'.,;:()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  return timeFilteredEntries.value.filter(entry => {
    const q = typeof entry.additional?.qlt === 'number' ? entry.additional.qlt : 0;
    if (qualSet.size > 0 && !qualSet.has(q)) return false;

    const attrs: any[] = Array.isArray(entry.additional?.attributes) ? entry.additional.attributes : [];
    if (attrList.length > 0) {
      const hasAll = attrList.every(id => attrs.some(a => a.definitionId === id));
      if (!hasAll) return false;
    }
    if (tokens.length > 0) {
      const qName = (props.qualityNames[q]?.name || '').toLowerCase();
      const haystack = [
        qName,
        ...attrs.flatMap(a => [
          (a.definitionId || '').toLowerCase(),
          props.getAttrLabel(a.definitionId).toLowerCase().replace(/[«»"']/g, ''),
          props.getStatLabel(a.definitionId).toLowerCase(),
        ]),
      ].join(' ');
      if (!tokens.every(tok => haystack.includes(tok))) return false;
    }
    return true;
  });
});

const calcMedian = (sorted: number[]): number => {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};

const calcQuantile = (sorted: number[], q: number): number => {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1];
  return next !== undefined ? sorted[base] + rest * (next - sorted[base]) : sorted[base];
};

const calcWeightedQuantile = (items: { price: number; weight: number }[], q: number): number => {
  if (items.length === 0) return 0;
  const sorted = [...items].sort((a, b) => a.price - b.price);
  const totalWeight = sorted.reduce((s, it) => s + it.weight, 0);
  if (totalWeight <= 0) return 0;
  const target = totalWeight * q;
  let acc = 0;
  for (const it of sorted) {
    acc += it.weight;
    if (acc >= target) return it.price;
  }
  return sorted[sorted.length - 1].price;
};

const roundSellerPrice = (val: number): number => {
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (val >= 50_000_000) return Math.round(val / 500_000) * 500_000;
  if (val >= 10_000_000) return Math.round(val / 100_000) * 100_000;
  if (val >= 1_000_000) return Math.round(val / 50_000) * 50_000;
  if (val >= 100_000) return Math.round(val / 10_000) * 10_000;
  return Math.round(val / 1_000) * 1_000;
};

const valuation = computed(() => {
  const useBuilder = hasBuilderSelection.value;
  let basisLabel = 'текущие фильтры страницы';
  let mixedQualitiesWarning = false;
  let matchedSalesEntries: PriceHistoryEntry[] = [];
  let matchedLots: AuctionLot[] = [];
  const reasons: string[] = [];
  const matchInfo = { exact: false, matchedPre: false, matchedSuf: false };
  let lotsScope: 'exact' | 'pair' | 'mainQ' | 'none' = 'exact';
  let lotsScopeLabel = '';
  let salesScopeLabel = '';
  let isBlendedMode = false;
  let exactLotsCount = 0;
  let salesScopeMainName = '';
  let salesScopeQName = '';
  const salesWeightMap = new Map<PriceHistoryEntry, number>();
  const salesTierMap = new Map<PriceHistoryEntry, 'exact' | 'pair' | 'base'>();
  const lotTierMap = new Map<AuctionLot, 'exact' | 'pair' | 'base'>();
  const slotGroupAdjustments: { slot: 'pre' | 'suf'; slotLabel: string; attrName: string; ratioPct: number; adjPct: number; count: number; poolLabel: string }[] = [];

  let rollAdjPct = 0;
  let avgLuckForReason: number | null = null;

  if (useBuilder) {
    const preTier = getTierByPct(builderState.prePct);
    const sufTier = getTierByPct(builderState.sufPct);
    const mainTier = getTierByPct(builderState.mainPct);
    const tiers = [preTier, sufTier, mainTier].filter((t): t is NonNullable<typeof t> => t !== null);
    const targetQuality = tiers.length > 0 ? Math.max(...tiers.map(t => t.q)) : null;
    // Buyers price modules primarily by the rarity/roll of the MAIN effect, not a trash suffix bumping overall qlt.
    const targetMainQuality = mainTier ? mainTier.q : null;
    const effectiveQuality = targetMainQuality !== null ? targetMainQuality : targetQuality;

    if (tiers.length > 0) {
      const avgLuck = Math.round(tiers.reduce((s, t) => s + t.luckPct, 0) / tiers.length);
      avgLuckForReason = avgLuck;
      if (avgLuck >= 85) rollAdjPct = 10;
      else if (avgLuck >= 65) rollAdjPct = 4;
      else if (avgLuck <= 20) rollAdjPct = -10;
      else if (avgLuck <= 35) rollAdjPct = -5;
    }

    const getAttrQ = (attrs: any[], slot: 'pre' | 'suf' | 'main'): number => {
      const a = slot === 'main'
        ? attrs.find(x => x.type === 2)
        : slot === 'suf'
          ? attrs.find(x => x.type === 1)
          : attrs.find(x => x.type === undefined || x.type === 0);
      return typeof a?.quality === 'number' ? a.quality : 0;
    };

    const matchByCriteria = (
      attrs: any[],
      q: number,
      requirePre: boolean,
      requireSuf: boolean,
      requireMain: boolean,
      requireQ: boolean,
      useMainQ = false
    ) => {
      if (requireQ) {
        if (useMainQ && targetMainQuality !== null) {
          if (getAttrQ(attrs, 'main') !== targetMainQuality) return false;
        } else if (targetQuality !== null && q !== targetQuality) {
          return false;
        }
      }
      if (requirePre && builderState.preId && !attrs.some(a => a.definitionId === builderState.preId)) return false;
      if (requireSuf && builderState.sufId && !attrs.some(a => a.definitionId === builderState.sufId)) return false;
      if (requireMain && builderState.mainId && !attrs.some(a => a.definitionId === builderState.mainId)) return false;
      return true;
    };

    const filterSales = (rPre: boolean, rSuf: boolean, rMain: boolean, rQ: boolean, useMainQ = false) =>
      timeFilteredEntries.value.filter(e => {
        const q = typeof e.additional?.qlt === 'number' ? e.additional.qlt : 0;
        const attrs: any[] = Array.isArray(e.additional?.attributes) ? e.additional.attributes : [];
        return matchByCriteria(attrs, q, rPre, rSuf, rMain, rQ, useMainQ);
      });

    const filterLots = (rPre: boolean, rSuf: boolean, rMain: boolean, rQ: boolean, useMainQ = false) =>
      (props.allAuctionLots || []).filter(l => {
        if (l.buyoutPrice == null || l.buyoutPrice > 0 === false) return false;
        const q = typeof l.additional?.qlt === 'number' ? l.additional.qlt : 0;
        const attrs: any[] = Array.isArray(l.additional?.attributes) ? l.additional.attributes : [];
        return matchByCriteria(attrs, q, rPre, rSuf, rMain, rQ, useMainQ);
      });

    // Try exact match first, then relax attributes while ALWAYS matching the main effect's rarity when known!
    const useMainQMatching = Boolean(builderState.mainId && targetMainQuality !== null);
    const exactSales = filterSales(true, true, true, true, useMainQMatching);
    const exactLots = filterLots(true, true, true, true, useMainQMatching);
    const qName = effectiveQuality !== null ? (props.qualityNames[effectiveQuality]?.name || '') : '';

    const matchKind = {
      exact: false,
      mainQ: false,
      auctionOnly: false,
      roughQ: false,
    };

    const formatEvidenceItem = (attrs: any[], q: number, price: number, timeStr?: string, isOutlier = false) => {
      const pre = attrs.find(a => a.type === undefined || a.type === 0);
      const suf = attrs.find(a => a.type === 1);
      const main = attrs.find(a => a.type === 2);
      const fullName = [
        pre?.definitionId ? props.getAttrLabel(pre.definitionId) : '',
        suf?.definitionId ? props.getAttrLabel(suf.definitionId) : '',
        main?.definitionId ? props.getAttrLabel(main.definitionId) : '',
      ].filter(Boolean).join(' ') || '—';
      const slotDetails: { name: string; pctText: string; badgeStyle: Record<string, string>; stats: { label: string; formatted: string; isGood: boolean }[] }[] = [];
      for (const a of [pre, suf, main]) {
        if (!a?.definitionId) continue;
        const aq = typeof a.quality === 'number' ? a.quality : 0;
        const color = props.qualityNames[aq]?.color || '#94a3b8';
        const hex = color.replace('#', '');
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        const pct = props.getQualityPct(aq, a.statsRandom);
        const pctText = pct !== null ? `${pct.toFixed(1).replace('.', ',')}%` : '';
        const stats = pct !== null
          ? props.getStatsFromPct(a.definitionId, a.type ?? 0, pct)
          : [];
        slotDetails.push({
          name: props.getAttrLabel(a.definitionId),
          pctText,
          badgeStyle: {
            color,
            backgroundColor: `rgba(${r}, ${g}, ${b}, 0.14)`,
            borderColor: `rgba(${r}, ${g}, ${b}, 0.42)`,
          },
          stats,
        });
      }
      const dateText = timeStr
        ? new Date(timeStr).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        : '';
      return { q, fullName, slotDetails, price, dateText, isOutlier };
    };

    const preMainLots = builderState.preId ? filterLots(true, false, true, true, useMainQMatching) : [];
    const sufMainLots = builderState.sufId ? filterLots(false, true, true, true, useMainQMatching) : [];
    const mainQLotsAll = builderState.mainId && effectiveQuality !== null
      ? filterLots(false, false, true, true, useMainQMatching)
      : [];
    const exactLotSet = new Set(exactLots);
    const pairLotSet = new Set([...preMainLots, ...sufMainLots]);
    for (const l of mainQLotsAll) {
      if (exactLotSet.has(l)) lotTierMap.set(l, 'exact');
      else if (pairLotSet.has(l)) lotTierMap.set(l, 'pair');
      else lotTierMap.set(l, 'base');
    }
    const pairLotsMap = new Map<string | number, AuctionLot>();
    for (const l of [...preMainLots, ...sufMainLots]) {
      const key = l.itemId + '|' + (l.buyoutPrice ?? '') + '|' + (l.startTime ?? '') + '|' + JSON.stringify(l.additional?.attributes ?? []);
      if (!pairLotsMap.has(key)) pairLotsMap.set(key, l);
    }
    const pairLots = Array.from(pairLotsMap.values());
    exactLotsCount = exactLots.length;
    salesScopeMainName = builderState.mainId ? props.getAttrLabel(builderState.mainId) : '';
    salesScopeQName = qName;

    const preMainSalesAll = builderState.preId && builderState.mainId ? filterSales(true, false, true, true, useMainQMatching) : [];
    const sufMainSalesAll = builderState.sufId && builderState.mainId ? filterSales(false, true, true, true, useMainQMatching) : [];
    const mainQSalesAll = builderState.mainId && effectiveQuality !== null
      ? filterSales(false, false, true, true, useMainQMatching)
      : [];

    if (exactSales.length >= 10) {
      matchKind.exact = true;
      matchInfo.exact = true;
      matchInfo.matchedPre = true;
      matchInfo.matchedSuf = true;
      matchedSalesEntries = exactSales;
      exactSales.forEach(e => {
        salesWeightMap.set(e, 3);
        salesTierMap.set(e, 'exact');
      });
      if (exactLots.length >= 3) {
        matchedLots = exactLots;
        lotsScope = 'exact';
        lotsScopeLabel = 'точные совпадения · от дешёвых к дорогим';
      } else if (mainQLotsAll.length > 0) {
        matchedLots = mainQLotsAll;
        lotsScope = 'mainQ';
        lotsScopeLabel = `весь рынок «${salesScopeMainName}» · ${qName} (точных: ${exactLots.length})`;
      } else {
        matchedLots = [];
        lotsScope = 'none';
        lotsScopeLabel = 'от дешёвых к дорогим';
      }
      salesScopeLabel = 'точные · от новых к старым';
      basisLabel = `точное совпадение (${exactSales.length} сд.)${qName ? ` · ${qName}` : ''}`;
    } else if (builderState.mainId && effectiveQuality !== null && mainQSalesAll.length > 0) {
      // Combine exact + pair (same prefix or suffix) + broader base (same concept & main rarity) with weights!
      isBlendedMode = true;
      const exactSet = new Set(exactSales);
      const pairSet = new Set([...preMainSalesAll, ...sufMainSalesAll].filter(e => !exactSet.has(e)));
      const baseList = mainQSalesAll.filter(e => !exactSet.has(e) && !pairSet.has(e));
      const pairList = Array.from(pairSet);

      const exactW = 3.0;
      const pairW = 1.5;
      const rawBaseW = 0.6;
      const primaryTotalW = exactSales.length * exactW + pairList.length * pairW;
      const maxBaseTotalW = primaryTotalW > 0 ? primaryTotalW * 1.15 : baseList.length * rawBaseW;
      const baseW = baseList.length > 0 && baseList.length * rawBaseW > maxBaseTotalW
        ? maxBaseTotalW / baseList.length
        : rawBaseW;

      exactSales.forEach(e => {
        salesWeightMap.set(e, exactW);
        salesTierMap.set(e, 'exact');
      });
      pairList.forEach(e => {
        salesWeightMap.set(e, pairW);
        salesTierMap.set(e, 'pair');
      });
      baseList.forEach(e => {
        salesWeightMap.set(e, baseW);
        salesTierMap.set(e, 'base');
      });

      matchedSalesEntries = [...exactSales, ...pairList, ...baseList];
      matchKind.exact = exactSales.length > 0;
      matchKind.mainQ = true;
      // Keep matchedPre/matchedSuf false so slotGroupAdjustments & rarity-tier checks stay active transparently
      matchInfo.exact = false;
      matchInfo.matchedPre = false;
      matchInfo.matchedSuf = false;

      if (exactLots.length >= 3) {
        matchedLots = exactLots;
        lotsScope = 'exact';
        lotsScopeLabel = 'точные совпадения · от дешёвых к дорогим';
      } else if (mainQLotsAll.length > 0) {
        matchedLots = mainQLotsAll;
        lotsScope = 'mainQ';
        lotsScopeLabel = `вся база «${salesScopeMainName}» · ${qName} (точн.: ${exactLots.length}, парн.: ${pairLots.length})`;
      } else {
        matchedLots = [];
        lotsScope = 'none';
        lotsScopeLabel = 'от дешёвых к дорогим';
      }

      const parts: string[] = [];
      if (exactSales.length > 0) parts.push(`${exactSales.length} точн.`);
      if (pairList.length > 0) parts.push(`${pairList.length} парн.`);
      if (baseList.length > 0) parts.push(`${baseList.length} баз.`);
      basisLabel = `смешанная оценка (${parts.join(' · ')}) · ${qName}`;
      salesScopeLabel = 'точные → парные → база';
      reasons.push(`Вместо опоры только на ${exactSales.length} точных продаж учтён весь рынок «${salesScopeMainName}» · «${qName}»: ${exactSales.length} точных (вес ×3), ${pairList.length} парных (тот же префикс/суффикс, вес ×1.5) и ${baseList.length} базовых (вес ×${baseW.toFixed(2).replace('.', ',')}).`);
      if (matchedLots.length > 0 && exactLots.length === 0) {
        const altPrices = matchedLots.map(l => l.buyoutPrice!).sort((a, b) => a - b);
        reasons.push(`Активные лоты на аукционе: точных 0, парных ${pairLots.length}, всего по «${salesScopeMainName}» · «${qName}» — ${matchedLots.length} (от ${formatPrice(altPrices[0])} до ${formatPrice(altPrices[altPrices.length - 1])} ₽).`);
      }
    } else if (builderState.mainId && effectiveQuality !== null) {
      const mainQLots = exactLots.length > 0 ? exactLots : mainQLotsAll;

      if (mainQLots.length > 0) {
        // No sales yet for this exact quality, so price directly from live auction lots of the same quality!
        const asks = mainQLots.map(l => l.buyoutPrice!).sort((a, b) => a - b);
        const minAsk = asks[0];
        const lotMedian = calcQuantile(asks, 0.5);
        const lotP75 = calcQuantile(asks, 0.75);
        let fastPrice = minAsk * 0.94;
        let optimalPrice = minAsk * 0.98;
        let patientPrice = Math.max(lotMedian, lotP75);

        const auctionReasons: string[] = [
          `В загруженных ${entries.value.length} сделках пока нет продаж «${props.getAttrLabel(builderState.mainId)}» в качестве «${qName}», поэтому оценка построена по ${asks.length} активным лотам на аукционе (без смешивания с другими качествами).`,
          `Самый дешёвый конкурент: ${formatPrice(minAsk)} ₽ · медиана выставленных лотов: ${formatPrice(lotMedian)} ₽.`,
          'Ставим чуть ниже минимального лота (≈ −2%), чтобы забрать первую позицию в выдаче. Нажмите «+1000 сделок», чтобы добавить реальные продажи.',
        ];
        if (avgLuckForReason !== null && rollAdjPct !== 0) {
          const mult = 1 + rollAdjPct / 100;
          optimalPrice *= mult;
          patientPrice *= mult;
          auctionReasons.push(`Поправка за удачу ролла (${avgLuckForReason}% внутри тира): ${rollAdjPct > 0 ? '+' : ''}${rollAdjPct}% к рекомендуемой и терпеливой цене.`);
        }
        const evidenceLots = [...mainQLots]
          .sort((a, b) => (a.buyoutPrice || 0) - (b.buyoutPrice || 0))
          .map(l => formatEvidenceItem(Array.isArray(l.additional?.attributes) ? l.additional.attributes : [], typeof l.additional?.qlt === 'number' ? l.additional.qlt : 0, l.buyoutPrice!));
        const confPct = Math.min(42, 18 + Math.min(20, asks.length * 2));
        return {
          basisLabel: `${props.getAttrLabel(builderState.mainId)} · ${qName} (по аукциону)`,
          mixedQualitiesWarning: false,
          salesCount: 0,
          outliersRemoved: 0,
          lotsCount: asks.length,
          minAsk,
          salesP25: asks[0],
          salesMedian: lotMedian,
          salesP75: lotP75,
          fastPrice: roundSellerPrice(fastPrice),
          optimalPrice: roundSellerPrice(optimalPrice),
          patientPrice: roundSellerPrice(patientPrice),
          fastHint: 'уверенное подрезание мин. лота',
          optimalHint: 'подрезаем нижний лот того же качества',
          patientHint: 'по медиане / P75 текущих лотов',
          flipOpportunity: false,
          flipDiscountPct: 0,
          confidenceLevel: 'low',
          confidencePct: confPct,
          confidenceTooltip: `Точность ${confPct}%: реальных продаж пока 0, оценка опирается только на ${asks.length} активных лотов этого качества.`,
          reasons: auctionReasons,
          evidenceLots,
          evidenceSales: [],
        };
      } else {
        // Neither sales nor lots exist for (main, quality) — provide a rough orientation from same-quality auction lots!
        const qualityLots = filterLots(false, false, false, true);
        if (qualityLots.length > 0) {
          const asks = qualityLots.map(l => l.buyoutPrice!).sort((a, b) => a - b);
          const minAsk = asks[0];
          const lotP25 = calcQuantile(asks, 0.25);
          const lotMedian = calcQuantile(asks, 0.5);
          const lotP75 = calcQuantile(asks, 0.75);
          let fastPrice = lotP25;
          let optimalPrice = lotMedian;
          let patientPrice = lotP75;
          const roughReasons: string[] = [
            `Для «${props.getAttrLabel(builderState.mainId)}» в качестве «${qName}» сейчас нет ни продаж (в ${entries.value.length} сд.), ни активных лотов на аукционе.`,
            `Ориентир построен очень приблизительно по ${asks.length} активным лотам качества «${qName}» с другими эффектами (коридор P25–P75: ${formatCompactPrice(lotP25)} — ${formatCompactPrice(lotP75)} ₽).`,
            'Цена конкретного эффекта может сильно отличаться — нажмите «+1000 сделок», чтобы найти реальные продажи.',
          ];
          if (avgLuckForReason !== null && rollAdjPct !== 0) {
            const mult = 1 + rollAdjPct / 100;
            optimalPrice *= mult;
            patientPrice *= mult;
            roughReasons.push(`Поправка за удачу ролла (${avgLuckForReason}% внутри тира): ${rollAdjPct > 0 ? '+' : ''}${rollAdjPct}%.`);
          }
          const evidenceLots = [...qualityLots]
            .sort((a, b) => (a.buyoutPrice || 0) - (b.buyoutPrice || 0))
            .map(l => formatEvidenceItem(Array.isArray(l.additional?.attributes) ? l.additional.attributes : [], typeof l.additional?.qlt === 'number' ? l.additional.qlt : 0, l.buyoutPrice!));
          return {
            basisLabel: `ориентир по аукциону · ${qName} (другие эффекты)`,
            mixedQualitiesWarning: false,
            salesCount: 0,
            outliersRemoved: 0,
            lotsCount: asks.length,
            minAsk,
            salesP25: lotP25,
            salesMedian: lotMedian,
            salesP75: lotP75,
            fastPrice: roundSellerPrice(fastPrice),
            optimalPrice: roundSellerPrice(optimalPrice),
            patientPrice: roundSellerPrice(patientPrice),
            fastHint: 'нижняя четверть тира (P25)',
            optimalHint: 'медиана аукциона этого качества',
            patientHint: 'верхняя четверть тира (P75)',
            flipOpportunity: false,
            flipDiscountPct: 0,
            confidenceLevel: 'low',
            confidencePct: 12,
            confidenceTooltip: 'Точность 12%: нет ни продаж, ни лотов именно этого эффекта — использованы другие эффекты того же качества.',
            reasons: roughReasons,
            evidenceLots,
            evidenceSales: [],
          };
        }
        return null;
      }
    } else if (targetQuality !== null) {
      const partialSales = filterSales(Boolean(builderState.preId), Boolean(builderState.sufId), false, true);
      const partialLots = filterLots(Boolean(builderState.preId), Boolean(builderState.sufId), false, true);
      if (partialSales.length > 0) {
        matchedSalesEntries = partialSales;
        matchedLots = partialLots;
        basisLabel = [
          builderState.preId ? props.getAttrLabel(builderState.preId) : '',
          builderState.sufId ? props.getAttrLabel(builderState.sufId) : '',
          `качество «${qName}»`,
        ].filter(Boolean).join(' · ');
      } else {
        matchedSalesEntries = filterSales(false, false, false, true);
        matchedLots = partialLots.length > 0 ? partialLots : filterLots(false, false, false, true);
        basisLabel = `качество «${qName}»`;
      }
    } else {
      matchedSalesEntries = exactSales;
      matchedLots = exactLots;
      mixedQualitiesWarning = true;
      basisLabel = builderFullName.value || 'конструктор модуля';
    }
  } else {
    matchedSalesEntries = filteredEntries.value;
    matchedLots = props.filteredAuctionLots || [];
    mixedQualitiesWarning = props.selectedQualities.length === 0;
  }

  const rawPrices = matchedSalesEntries.map(e => e.price).filter(p => p > 0).sort((a, b) => a - b);
  if (rawPrices.length === 0) return null;

  let cleanPrices = rawPrices;
  let outliersRemoved = 0;
  let outlierLow = -Infinity;
  let outlierHigh = Infinity;
  if (rawPrices.length >= 8) {
    const q1 = calcQuantile(rawPrices, 0.25);
    const q3 = calcQuantile(rawPrices, 0.75);
    const iqr = q3 - q1;
    if (iqr > 0) {
      const low = Math.max(0, q1 - 2.0 * iqr);
      const high = q3 + 2.0 * iqr;
      const trimmed = rawPrices.filter(p => p >= low && p <= high);
      if (trimmed.length >= 4) {
        outliersRemoved = rawPrices.length - trimmed.length;
        cleanPrices = trimmed;
        outlierLow = low;
        outlierHigh = high;
      }
    }
  }

  const buildEvidenceRow = (attrs: any[], q: number, price: number, timeStr?: string, isOutlier = false) => {
    const pre = attrs.find(a => a.type === undefined || a.type === 0);
    const suf = attrs.find(a => a.type === 1);
    const main = attrs.find(a => a.type === 2);
    const fullName = [
      pre?.definitionId ? props.getAttrLabel(pre.definitionId) : '',
      suf?.definitionId ? props.getAttrLabel(suf.definitionId) : '',
      main?.definitionId ? props.getAttrLabel(main.definitionId) : '',
    ].filter(Boolean).join(' ') || '—';
    const slotDetails: { name: string; pctText: string; badgeStyle: Record<string, string>; stats: { label: string; formatted: string; isGood: boolean }[] }[] = [];
    for (const a of [pre, suf, main]) {
      if (!a?.definitionId) continue;
      const aq = typeof a.quality === 'number' ? a.quality : 0;
      const color = props.qualityNames[aq]?.color || '#94a3b8';
      const hex = color.replace('#', '');
      const r = parseInt(hex.substring(0, 2), 16);
      const g = parseInt(hex.substring(2, 4), 16);
      const b = parseInt(hex.substring(4, 6), 16);
      const pct = props.getQualityPct(aq, a.statsRandom);
      const pctText = pct !== null ? `${pct.toFixed(1).replace('.', ',')}%` : '';
      const stats = pct !== null
        ? props.getStatsFromPct(a.definitionId, a.type ?? 0, pct)
        : [];
      slotDetails.push({
        name: props.getAttrLabel(a.definitionId),
        pctText,
        badgeStyle: {
          color,
          backgroundColor: `rgba(${r}, ${g}, ${b}, 0.14)`,
          borderColor: `rgba(${r}, ${g}, ${b}, 0.42)`,
        },
        stats,
      });
    }
    const dateText = timeStr
      ? new Date(timeStr).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : '';
    return { q, fullName, slotDetails, price, dateText, isOutlier };
  };

  // Analyze whether the selected prefix/suffix actually shifts price within the SAME rarity tier (and concept if enough data exists).
  if (useBuilder && (builderState.preId || builderState.sufId) && timeFilteredEntries.value.length >= 25) {
    const preTierObj = getTierByPct(builderState.prePct);
    const sufTierObj = getTierByPct(builderState.sufPct);
    const mainTierObj = getTierByPct(builderState.mainPct);
    const tq = [preTierObj, sufTierObj, mainTierObj].filter((t): t is NonNullable<typeof t> => t !== null);
    const filterQ = mainTierObj ? mainTierObj.q : (tq.length > 0 ? Math.max(...tq.map(t => t.q)) : null);
    const sameQEntries = filterQ !== null
      ? timeFilteredEntries.value.filter(e => {
          const attrs: any[] = Array.isArray(e.additional?.attributes) ? e.additional.attributes : [];
          const m = attrs.find(x => x.type === 2);
          const mq = typeof m?.quality === 'number' ? m.quality : (typeof e.additional?.qlt === 'number' ? e.additional.qlt : 0);
          return mq === filterQ;
        })
      : timeFilteredEntries.value;
    const sameMainQEntries = builderState.mainId
      ? sameQEntries.filter(e => {
          const attrs: any[] = Array.isArray(e.additional?.attributes) ? e.additional.attributes : [];
          return attrs.some(x => x.definitionId === builderState.mainId);
        })
      : [];
    const poolEntries = sameMainQEntries.length >= 18
      ? sameMainQEntries
      : (sameQEntries.length >= 20 ? sameQEntries : timeFilteredEntries.value);
    const poolLabel = sameMainQEntries.length >= 18
      ? `для «${props.getAttrLabel(builderState.mainId)}»${filterQ !== null ? ` · «${props.qualityNames[filterQ]?.name || ''}»` : ''}`
      : sameQEntries.length >= 20 && filterQ !== null
        ? `в редкости «${props.qualityNames[filterQ]?.name || ''}»`
        : 'по общей истории (все качества)';

    const analyzeSlotEffect = (
      slotKey: 'pre' | 'suf',
      slotId: string,
      slotMatcher: (a: any) => boolean,
      slotLabel: string,
      alreadyMatched: boolean
    ) => {
      if (!slotId) return;
      const byAttr = new Map<string, number[]>();
      for (const e of poolEntries) {
        if (e.price <= 0) continue;
        const attrs: any[] = Array.isArray(e.additional?.attributes) ? e.additional.attributes : [];
        const matched = attrs.find(slotMatcher);
        if (!matched?.definitionId) continue;
        const arr = byAttr.get(matched.definitionId);
        if (arr) arr.push(e.price);
        else byAttr.set(matched.definitionId, [e.price]);
      }
      const selectedArr = byAttr.get(slotId);
      if (!selectedArr || selectedArr.length < 4) return;
      const allSorted = Array.from(byAttr.values()).flat().sort((a, b) => a - b);
      const baseMedian = calcQuantile(allSorted, 0.5);
      if (baseMedian <= 0) return;
      const selMed = calcQuantile([...selectedArr].sort((a, b) => a - b), 0.5);
      const ratioPct = Math.round(((selMed - baseMedian) / baseMedian) * 100);
      const peers: string[] = [];
      for (const [id, prices] of byAttr.entries()) {
        if (id === slotId || prices.length < 4) continue;
        const m = calcQuantile([...prices].sort((a, b) => a - b), 0.5);
        if (Math.abs((m - selMed) / baseMedian) <= 0.15) {
          peers.push(props.getAttrLabel(id));
        }
      }
      const isCheap = ratioPct <= -15;
      const isExpensive = ratioPct >= 18;
      const tierText = isExpensive
        ? `дороже рынка на ~+${ratioPct}%`
        : isCheap
          ? `дешевле рынка на ~${ratioPct}%`
          : 'нейтральный (почти не влияет на цену)';
      reasons.push(`${slotLabel} «${props.getAttrLabel(slotId)}» (${poolLabel}): ${tierText}${peers.length > 0 ? ` — в одной ценовой группе с: ${peers.slice(0, 4).join(', ')}` : ''}.`);

      if (!matchInfo.exact && !alreadyMatched && selectedArr.length >= 6 && (isCheap || isExpensive)) {
        // Apply a damped coefficient (50% of measured group delta, clamped) when fallback didn't already filter by this slot.
        const adjPct = Math.max(-25, Math.min(30, Math.round(ratioPct * 0.5)));
        if (adjPct !== 0) {
          slotGroupAdjustments.push({
            slot: slotKey,
            slotLabel,
            attrName: props.getAttrLabel(slotId),
            ratioPct,
            adjPct,
            count: selectedArr.length,
            poolLabel,
          });
        }
      }
    };
    analyzeSlotEffect('pre', builderState.preId, a => a.type === undefined || a.type === 0, 'Префикс', matchInfo.matchedPre);
    analyzeSlotEffect('suf', builderState.sufId, a => a.type === 1, 'Суффикс', matchInfo.matchedSuf);
  }

  const salesCount = cleanPrices.length;
  const weightedCleanItems = isBlendedMode
    ? matchedSalesEntries
        .filter(e => e.price > 0 && (outliersRemoved === 0 || (e.price >= outlierLow && e.price <= outlierHigh)))
        .map(e => ({ price: e.price, weight: salesWeightMap.get(e) ?? 1 }))
    : [];
  const salesP25 = weightedCleanItems.length > 0
    ? calcWeightedQuantile(weightedCleanItems, 0.25)
    : calcQuantile(cleanPrices, 0.25);
  const salesMedian = weightedCleanItems.length > 0
    ? calcWeightedQuantile(weightedCleanItems, 0.5)
    : calcQuantile(cleanPrices, 0.5);
  const salesP75 = weightedCleanItems.length > 0
    ? calcWeightedQuantile(weightedCleanItems, 0.75)
    : calcQuantile(cleanPrices, 0.75);

  const validAsks = matchedLots
    .filter(l => l.buyoutPrice != null && l.buyoutPrice > 0)
    .map(l => l.buyoutPrice!)
    .sort((a, b) => a - b);
  const lotsCount = validAsks.length;
  const minAsk = lotsCount > 0 ? validAsks[0] : null;
  const secondAsk = lotsCount > 1 ? validAsks[1] : null;
  const lotMedianVal = lotsCount > 0 ? calcQuantile(validAsks, 0.5) : null;

  let optimalPrice = salesMedian;
  let fastPrice = salesP25;
  let patientPrice = Math.max(salesP75, salesMedian * 1.15);
  let optimalHint = 'опора на медиану продаж';
  let fastHint = 'нижняя четверть (P25)';
  let patientHint = 'верхняя четверть (P75)';
  let flipOpportunity = false;
  let flipDiscountPct = 0;

  if (outliersRemoved > 0) {
    reasons.push(`Из расчёта убрано ${outliersRemoved} аномальных сделок (выбросы за 2×IQR), чтобы случайный слив или переплата не искажали цену.`);
  }

  if (lotsCount === 0) {
    optimalPrice = Math.max(salesP75, salesMedian * 1.15);
    fastPrice = salesMedian * 0.98;
    patientPrice = optimalPrice * 1.18;
    optimalHint = 'нет конкурентов — премия к рынку';
    fastHint = 'около медианы продаж';
    patientHint = 'макс. премия за дефицит';
    reasons.push('На аукционе сейчас 0 конкурентов даже среди смежных лотов этого эффекта и качества — можно выставлять выше медианы (в район P75 и выше).');
  } else if (minAsk !== null && matchInfo.exact && lotsScope !== 'exact') {
    // Exact sales exist, exact triple is absent from auction, BUT adjacent substitute lots DO compete for the buyer!
    const lotMedian = calcQuantile(validAsks, 0.5);
    if (minAsk >= salesMedian) {
      optimalPrice = Math.min(minAsk * 0.97, Math.max(salesMedian * 1.08, salesP75));
      fastPrice = salesMedian;
      patientPrice = Math.min(minAsk * 0.99, Math.max(salesP75 * 1.1, salesMedian * 1.2));
      optimalHint = 'точных лотов 0, смежные дороже медианы';
      fastHint = 'около медианы продаж тройки';
      patientHint = 'с учётом смежных конкурентов';
      reasons.push(`Смежные конкуренты на аукционе начинаются от ${formatPrice(minAsk)} ₽ (медиана лотов: ${formatPrice(lotMedian)} ₽) — дороже медианы продаж вашей тройки (${formatPrice(salesMedian)} ₽), поэтому можно держать верхнюю границу без жёсткого демпинга.`);
    } else {
      const floorRef = Math.max(minAsk, salesP25 * 0.9);
      optimalPrice = salesMedian * 0.55 + floorRef * 0.45;
      if (optimalPrice > salesMedian * 1.02) optimalPrice = salesMedian * 1.02;
      fastPrice = minAsk <= salesP25 ? Math.max(minAsk * 0.97, salesP25 * 0.85) : Math.min(optimalPrice * 0.94, salesMedian * 0.95);
      patientPrice = Math.max(salesP75, salesMedian * 1.08);
      optimalHint = 'баланс продаж тройки и смежных лотов';
      fastHint = 'с оглядкой на дешёвые замены';
      patientHint = 'по продажам вашей тройки (P75)';
      reasons.push(`Покупатель может выбрать замену среди смежных лотов (от ${formatPrice(minAsk)} ₽, медиана лотов: ${formatPrice(lotMedian)} ₽), поэтому цена сбалансирована между продажами вашей тройки (${formatPrice(salesMedian)} ₽) и текущим рынком. Плашка «Флип» к неточным заменам не применяется.`);
    }
  } else if (minAsk !== null) {
    const minVsMedian = ((minAsk - salesMedian) / salesMedian) * 100;

    if (minAsk < salesMedian * 0.72 && salesCount >= 3) {
      // Verify the cheapest lot actually has comparable main roll AND prefix/suffix rarity before calling it dumping!
      const sortedLots = [...matchedLots].filter(l => l.buyoutPrice != null && l.buyoutPrice > 0).sort((a, b) => (a.buyoutPrice || 0) - (b.buyoutPrice || 0));
      const cheapestLot = sortedLots[0];
      const cheapestAttrs: any[] = Array.isArray(cheapestLot?.additional?.attributes) ? cheapestLot.additional.attributes : [];
      const getMainPct = (attrs: any[]): number | null => {
        const m = attrs.find(x => x.type === 2);
        return m ? props.getQualityPct(typeof m.quality === 'number' ? m.quality : 0, m.statsRandom) : null;
      };
      const getSlotTier = (attrs: any[], slot: 'pre' | 'suf'): number | null => {
        const a = slot === 'pre'
          ? attrs.find(x => x.type === undefined || x.type === 0)
          : attrs.find(x => x.type === 1);
        if (!a) return null;
        return typeof a.quality === 'number' ? a.quality : 0;
      };
      const cheapestMainPct = cheapestLot ? getMainPct(cheapestAttrs) : null;
      const cheapestPreQ = cheapestLot ? getSlotTier(cheapestAttrs, 'pre') : null;
      const cheapestSufQ = cheapestLot ? getSlotTier(cheapestAttrs, 'suf') : null;
      const soldMainPcts = matchedSalesEntries
        .map(e => getMainPct(Array.isArray(e.additional?.attributes) ? e.additional.attributes : []))
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);
      const soldPreQs = matchedSalesEntries
        .map(e => getSlotTier(Array.isArray(e.additional?.attributes) ? e.additional.attributes : [], 'pre'))
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);
      const soldSufQs = matchedSalesEntries
        .map(e => getSlotTier(Array.isArray(e.additional?.attributes) ? e.additional.attributes : [], 'suf'))
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);
      const soldMainMedianPct = soldMainPcts.length > 0 ? calcQuantile(soldMainPcts, 0.5) : null;
      const soldPreMedQ = soldPreQs.length > 0 ? calcQuantile(soldPreQs, 0.5) : null;
      const soldSufMedQ = soldSufQs.length > 0 ? calcQuantile(soldSufQs, 0.5) : null;

      const weakerReasons: string[] = [];
      if (cheapestMainPct !== null && soldMainMedianPct !== null && (soldMainMedianPct - cheapestMainPct) >= 15) {
        weakerReasons.push(`основной эффект слабее (${cheapestMainPct.toFixed(1).replace('.', ',')}% против медианы проданных ${soldMainMedianPct.toFixed(1).replace('.', ',')}%)`);
      }
      if (cheapestPreQ !== null && soldPreMedQ !== null && (soldPreMedQ - cheapestPreQ) >= 1) {
        const cq = props.qualityNames[cheapestPreQ]?.name || '';
        const sq = props.qualityNames[Math.round(soldPreMedQ)]?.name || '';
        weakerReasons.push(`префикс ниже по редкости («${cq}» против «${sq}»)`);
      }
      if (cheapestSufQ !== null && soldSufMedQ !== null && (soldSufMedQ - cheapestSufQ) >= 1) {
        const cq = props.qualityNames[cheapestSufQ]?.name || '';
        const sq = props.qualityNames[Math.round(soldSufMedQ)]?.name || '';
        weakerReasons.push(`суффикс хуже по редкости — сильнее штраф («${cq}» против «${sq}»)`);
      }
      const isWeakerLot = weakerReasons.length > 0;

      const discount = Math.round(((salesMedian - minAsk) / salesMedian) * 100);
      // Set a truly competitive price against the nearest comparable competitor (not dumping to a weaker lot).
      if (isWeakerLot && secondAsk !== null && secondAsk >= salesMedian * 0.75 && secondAsk <= salesMedian * 1.15) {
        optimalPrice = Math.max(secondAsk * 0.98, salesMedian * 0.93);
        optimalHint = 'чуть ниже ближайшего равного конкурента';
      } else {
        optimalPrice = salesMedian * 0.97;
        optimalHint = isWeakerLot ? 'держим рынок (мин. лот хуже по тирам)' : 'держим рынок, не льём в демпинг';
      }
      const fastAnchor = secondAsk && secondAsk > minAsk * 1.15 ? secondAsk * 0.92 : salesP25;
      fastPrice = Math.max(optimalPrice * 0.78, Math.min(fastAnchor, optimalPrice * 0.89));
      patientPrice = Math.max(optimalPrice * 1.15, Math.min(salesP75, optimalPrice * (isBlendedMode ? 1.32 : 1.5)));
      fastHint = 'уверенный дисконт для быстрой продажи';
      patientHint = isBlendedMode ? 'реалистичный верх рынка для этой связки' : 'под высокий ролл / терпение';

      if (isWeakerLot) {
        flipOpportunity = false;
        flipDiscountPct = 0;
        reasons.push(`Самый дешёвый лот (${formatPrice(minAsk)} ₽) стоит на ${discount}% ниже медианы (${formatPrice(salesMedian)} ₽), но это НЕ демпинг: ${weakerReasons.join('; ')}.`);
      } else {
        flipOpportunity = true;
        flipDiscountPct = discount;
        reasons.push(`Самый дешёвый лот (${formatPrice(minAsk)} ₽) стоит на ${flipDiscountPct}% ниже медианы продаж (${formatPrice(salesMedian)} ₽) при сопоставимой редкости эффекта, префикса и суффикса — похоже на демпинг или срочный слив.`);
        reasons.push(`Не демпингуй ниже него — либо выкупи его под перепродажу (потенциал до ~${formatCompactPrice(salesMedian - minAsk)} ₽ до комиссии), либо держи цену ближе к медиане.`);
      }
    } else if (minAsk > salesP75 * 1.1) {
      optimalPrice = Math.min(minAsk * 0.97, salesP75 * 1.12);
      fastPrice = salesMedian;
      patientPrice = minAsk * 0.98;
      optimalHint = 'дешевле завышенного лота, но в рынке';
      fastHint = 'по медиане реальных сделок';
      patientHint = 'чуть ниже мин. конкурента';
      reasons.push(`Минимальный лот на аукционе (${formatPrice(minAsk)} ₽) заметно выше реальных продаж (P75 = ${formatPrice(salesP75)} ₽).`);
      reasons.push('Ставить вровень с завышенным лотом рискованно — лучше забрать покупателя ценой чуть выше P75, но заметно выгоднее конкурента.');
    } else {
      // Smoothly blend live undercut (minAsk * 0.98) with real demand (salesMedian * 0.95)
      // when minAsk sits below the median, avoiding brittle step jumps around P25.
      const gapBelowMedian = Math.max(0, Math.min(0.3, (salesMedian - minAsk) / salesMedian));
      const medianWeight = (gapBelowMedian / 0.3) * 0.65;
      const undercutPrice = minAsk * 0.98;
      const demandAnchor = salesMedian * 0.95;

      optimalPrice = undercutPrice * (1 - medianWeight) + demandAnchor * medianWeight;
      if (optimalPrice > salesMedian * 1.05) optimalPrice = salesMedian * 1.05;
      fastPrice = Math.min(minAsk * 0.95, salesMedian * 0.98);
      patientPrice = Math.max(salesP75, optimalPrice * 1.12);

      const rel = minVsMedian >= 0 ? `на ${Math.round(minVsMedian)}% выше` : `на ${Math.abs(Math.round(minVsMedian))}% ниже`;
      reasons.push(`Рынок сбалансирован: мин. лот (${formatPrice(minAsk)} ₽) стоит ${rel} медианы продаж (${formatPrice(salesMedian)} ₽), всего конкурентов — ${lotsCount}.`);

      if (medianWeight >= 0.2) {
        optimalHint = 'плавный баланс между мин. лотом и медианой';
        fastHint = 'подрезание нижнего лота для быстрой продажи';
        patientHint = 'под хороший ролл / верх рынка (P75)';
        reasons.push(`Так как мин. лот заметно ниже медианы (${formatPrice(minAsk)} vs ${formatPrice(salesMedian)} ₽), цена плавно смещена к спросу (вес медианы ${Math.round(medianWeight * 100)}%) вместо слепого слива до ${formatPrice(roundSellerPrice(undercutPrice))} ₽. Если нужно продать быстро — берите «Быструю продажу».`);
      } else {
        optimalHint = 'слегка подрезаем мин. лот в коридоре рынка';
        fastHint = 'уверенное подрезание для быстрой продажи';
        patientHint = 'для хорошего/топ-ролла внутри тира';
        reasons.push('Оптимальная тактика: слегка подрезать нижний лот (≈ −2%), чтобы стоять первым в выдаче и не терять лишнюю маржу.');
      }
    }

    if (lotsCount >= 20 && salesCount < lotsCount) {
      reasons.push(`Высокая конкуренция (${lotsCount} лотов против ${salesCount} учтённых продаж) — продаваться будет медленнее, имеет смысл ориентироваться ближе к «Быстрой продаже».`);
    } else if (lotsCount <= 5 && salesCount >= 5) {
      reasons.push(`Хорошая ликвидность: конкурентов мало (${lotsCount}), а продаж достаточно (${salesCount}) — можно смело держать верхнюю границу рекомендуемой цены.`);
    }
  }

  // Apply damped price-group adjustments for prefix/suffix when estimation fell back and didn't filter by that slot.
  if (slotGroupAdjustments.length > 0) {
    for (const adj of slotGroupAdjustments) {
      const mult = 1 + adj.adjPct / 100;
      fastPrice *= mult;
      optimalPrice *= mult;
      patientPrice *= mult;
      reasons.push(`Поправка по ценовой группе — ${adj.slotLabel.toLowerCase()} «${adj.attrName}» (${adj.adjPct > 0 ? '+' : ''}${adj.adjPct}% к цене; по ${adj.count} сд. отклонение ${adj.ratioPct > 0 ? '+' : ''}${adj.ratioPct}% ${adj.poolLabel}).`);
    }
  }

  // Compute symmetric rarity-tier adjustment for BOTH prefix and suffix vs sold analogs
  // (e.g. Purple 82% prefix vs Green 22–35% prefixes, or Green 26% harsh-debuff suffix vs Purple suffix!)
  if (useBuilder && (builderState.preId || builderState.sufId) && matchedSalesEntries.length > 0) {
    const getSlotQ = (attrs: any[], slot: 'pre' | 'suf'): number | null => {
      const a = slot === 'pre'
        ? attrs.find(x => x.type === undefined || x.type === 0)
        : attrs.find(x => x.type === 1);
      if (!a) return null;
      return typeof a.quality === 'number' ? a.quality : 0;
    };

    if (builderState.preId) {
      const preTierObj = getTierByPct(builderState.prePct);
      const userPreQ = preTierObj ? preTierObj.q : null;
      if (userPreQ !== null) {
        const soldPreQs = matchedSalesEntries
          .map(e => getSlotQ(Array.isArray(e.additional?.attributes) ? e.additional.attributes : [], 'pre'))
          .filter((v): v is number => v !== null)
          .sort((a, b) => a - b);

        if (soldPreQs.length > 0) {
          const soldPreMedQ = calcQuantile(soldPreQs, 0.5);
          const tierDiff = userPreQ - soldPreMedQ;
          const userQName = props.qualityNames[userPreQ]?.name || '';
          const soldQName = props.qualityNames[Math.round(soldPreMedQ)]?.name || '';
          if (tierDiff >= 0.75) {
            const preTierBonusPct = Math.min(55, Math.round(tierDiff * 15));
            const mult = 1 + preTierBonusPct / 100;
            optimalPrice *= mult;
            patientPrice *= mult;
            reasons.push(`У вашего модуля префикс «${props.getAttrLabel(builderState.preId)}» выше по редкости («${userQName}», ${builderState.prePct.replace('.', ',')}%) против аналогов («${soldQName}») — добавлена премия +${preTierBonusPct}% к рекомендуемой и терпеливой цене.`);

            // Also highlight the closest competitor with the SAME prefix rarity tier if one exists!
            const samePreQLots = matchedLots
              .filter(l => l.buyoutPrice != null && l.buyoutPrice > 0)
              .filter(l => {
                const lq = getSlotQ(Array.isArray(l.additional?.attributes) ? l.additional.attributes : [], 'pre');
                return lq !== null && lq >= userPreQ;
              })
              .sort((a, b) => (a.buyoutPrice || 0) - (b.buyoutPrice || 0));
            if (samePreQLots.length > 0) {
              const peerAsk = samePreQLots[0].buyoutPrice!;
              reasons.push(`Ближайший конкурент с таким же редким префиксом («${userQName}» и выше): ${formatPrice(peerAsk)} ₽ (всего таких лотов: ${samePreQLots.length}).`);
              if (optimalPrice < peerAsk * 0.92 && peerAsk <= optimalPrice * 1.45) {
                optimalPrice = Math.max(optimalPrice, peerAsk * 0.92);
                patientPrice = Math.max(patientPrice, peerAsk * 0.98);
                optimalHint = 'с премией за редкость префикса и без слива ниже аналога';
              }
            } else {
              reasons.push(`Прямых конкурентов с префиксом «${props.getAttrLabel(builderState.preId)}» качества «${userQName}» и выше сейчас 0 — это дефицитная связка, не ориентируйтесь на дешёвые зелёные аналоги.`);
            }
          } else if (tierDiff <= -0.75) {
            const preTierPenaltyPct = Math.min(35, Math.round(Math.abs(tierDiff) * 12));
            const mult = 1 - preTierPenaltyPct / 100;
            fastPrice *= mult;
            optimalPrice *= mult;
            patientPrice *= mult;
            reasons.push(`У вашего модуля префикс «${props.getAttrLabel(builderState.preId)}» ниже по редкости («${userQName}», ${builderState.prePct.replace('.', ',')}%) против аналогов («${soldQName}») — учтена скидка −${preTierPenaltyPct}%.`);
          }
        }
      }
    }

    if (builderState.sufId) {
      const sufTierObj = getTierByPct(builderState.sufPct);
      const userSufQ = sufTierObj ? sufTierObj.q : null;
      if (userSufQ !== null) {
        const soldSufQs = matchedSalesEntries
          .map(e => getSlotQ(Array.isArray(e.additional?.attributes) ? e.additional.attributes : [], 'suf'))
          .filter((v): v is number => v !== null)
          .sort((a, b) => a - b);

        if (soldSufQs.length > 0) {
          const soldSufMedQ = calcQuantile(soldSufQs, 0.5);
          const tierDiff = userSufQ - soldSufMedQ;
          const userQName = props.qualityNames[userSufQ]?.name || '';
          const soldQName = props.qualityNames[Math.round(soldSufMedQ)]?.name || '';
          if (tierDiff >= 0.75) {
            const sufBonusPct = Math.min(24, Math.round(tierDiff * 8));
            const mult = 1 + sufBonusPct / 100;
            optimalPrice *= mult;
            patientPrice *= mult;
            reasons.push(`Суффикс «${props.getAttrLabel(builderState.sufId)}» выше по редкости («${userQName}», ${builderState.sufPct.replace('.', ',')}%) — слабее штраф против аналогов («${soldQName}»), добавлено +${sufBonusPct}%.`);
          } else if (tierDiff <= -0.75) {
            const sufPenaltyPct = Math.min(28, Math.round(Math.abs(tierDiff) * 9));
            const mult = 1 - sufPenaltyPct / 100;
            fastPrice *= mult;
            optimalPrice *= mult;
            patientPrice *= mult;
            reasons.push(`Суффикс «${props.getAttrLabel(builderState.sufId)}» ниже по редкости («${userQName}», ${builderState.sufPct.replace('.', ',')}%) — сильнее штраф к оружию против аналогов («${soldQName}»), учтена скидка −${sufPenaltyPct}%.`);
          }
        }
      }
    }
  }

  if (avgLuckForReason !== null && rollAdjPct !== 0) {
    const mult = 1 + rollAdjPct / 100;
    optimalPrice *= mult;
    patientPrice *= mult;
    reasons.push(`Поправка за удачу ролла (${avgLuckForReason}% внутри тира): ${rollAdjPct > 0 ? '+' : ''}${rollAdjPct}% к рекомендуемой и терпеливой цене.`);
  }

  // Keep the 3 price tiers balanced as a realistic competitive ladder (no near-duplicate fast price, no inflated blended ceiling).
  if (fastPrice > optimalPrice * 0.91) fastPrice = optimalPrice * 0.88;
  if (fastPrice < optimalPrice * 0.72) fastPrice = optimalPrice * 0.75;
  if (patientPrice < optimalPrice * 1.14) patientPrice = optimalPrice * 1.18;
  const maxPatientMult = isBlendedMode ? 1.35 : 1.55;
  if (patientPrice > optimalPrice * maxPatientMult) patientPrice = optimalPrice * maxPatientMult;

  if (salesCount < 5) {
    reasons.push('Данных мало (< 5 продаж) — нажмите «+1000 сделок» выше, чтобы сделать оценку надёжнее.');
  }

  // Compute transparent accuracy percentage (sample size + match exactness + price tightness)
  const sampleScore = Math.min(55, Math.round(55 * (1 - Math.exp(-salesCount / 7))));
  const matchScore = useBuilder && exactSalesCheck(basisLabel) ? 25 : mixedQualitiesWarning ? 5 : 15;
  const spreadRatio = salesMedian > 0 ? (salesP75 - salesP25) / salesMedian : 1;
  const spreadScore = Math.max(0, Math.min(18, Math.round(18 * (1 - Math.min(1, spreadRatio)))));
  const confidencePct = Math.max(10, Math.min(98, sampleScore + matchScore + spreadScore));
  const confidenceLevel = confidencePct >= 72 ? 'high' : confidencePct >= 45 ? 'mid' : 'low';
  const confidenceTooltip = [
    `Точность оценки: ${confidencePct}%`,
    `• Объём продаж (${salesCount} сд.): +${sampleScore}/55%`,
    `• Совпадение параметров: +${matchScore}/25%`,
    `• Стабильность цен (разброс P25–P75): +${spreadScore}/18%`,
  ].join('\n');

  const tierOrder: Record<'exact' | 'pair' | 'base', number> = { exact: 0, pair: 1, base: 2 };
  // Keep raw sorted arrays so we only format the visible slice (huge speedup when 10k+ deals are loaded!)
  const rawEvidenceLots = [...matchedLots]
    .filter(l => l.buyoutPrice != null && l.buyoutPrice > 0)
    .sort((a, b) => (a.buyoutPrice || 0) - (b.buyoutPrice || 0))
    .map(l => ({
      attrs: Array.isArray(l.additional?.attributes) ? l.additional.attributes : [],
      q: typeof l.additional?.qlt === 'number' ? l.additional.qlt : 0,
      price: l.buyoutPrice!,
      matchTier: lotTierMap.get(l) || null,
    }));

  const rawEvidenceSales = [...matchedSalesEntries]
    .filter(e => e.price > 0)
    .sort((a, b) => {
      const ta = salesTierMap.get(a);
      const tb = salesTierMap.get(b);
      if (ta && tb && ta !== tb) return tierOrder[ta] - tierOrder[tb];
      // ISO-8601 UTC timestamps compare accurately as strings (50x faster than new Date() in sort!)
      return b.time > a.time ? 1 : b.time < a.time ? -1 : 0;
    })
    .map(e => ({
      attrs: Array.isArray(e.additional?.attributes) ? e.additional.attributes : [],
      q: typeof e.additional?.qlt === 'number' ? e.additional.qlt : 0,
      price: e.price,
      timeStr: e.time,
      isOutlier: outliersRemoved > 0 && (e.price < outlierLow || e.price > outlierHigh),
      matchTier: salesTierMap.get(e) || null,
    }));

  return {
    basisLabel,
    lotsScopeLabel,
    salesScopeLabel,
    mixedQualitiesWarning,
    salesCount,
    outliersRemoved,
    lotsCount,
    minAsk,
    lotMedian: lotMedianVal,
    salesP25,
    salesMedian,
    salesP75,
    fastPrice: roundSellerPrice(fastPrice),
    optimalPrice: roundSellerPrice(optimalPrice),
    patientPrice: roundSellerPrice(patientPrice),
    fastHint,
    optimalHint,
    patientHint,
    flipOpportunity,
    flipDiscountPct,
    confidenceLevel,
    confidencePct,
    confidenceTooltip,
    reasons,
    evidenceLots: [] as any[],
    evidenceSales: [] as any[],
    rawEvidenceLots,
    rawEvidenceSales,
  };
});

const formatEvidenceLazy = (attrs: any[], q: number, price: number, timeStr?: string, isOutlier = false) => {
  const pre = attrs.find(a => a.type === undefined || a.type === 0);
  const suf = attrs.find(a => a.type === 1);
  const main = attrs.find(a => a.type === 2);
  const fullName = [
    pre?.definitionId ? props.getAttrLabel(pre.definitionId) : '',
    suf?.definitionId ? props.getAttrLabel(suf.definitionId) : '',
    main?.definitionId ? props.getAttrLabel(main.definitionId) : '',
  ].filter(Boolean).join(' ') || '—';
  const slotDetails: { name: string; pctText: string; badgeStyle: Record<string, string>; stats: { label: string; formatted: string; isGood: boolean }[] }[] = [];
  for (const a of [pre, suf, main]) {
    if (!a?.definitionId) continue;
    const aq = typeof a.quality === 'number' ? a.quality : 0;
    const color = props.qualityNames[aq]?.color || '#94a3b8';
    const hex = color.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const pct = props.getQualityPct(aq, a.statsRandom);
    const pctText = pct !== null ? `${pct.toFixed(1).replace('.', ',')}%` : '';
    const stats = pct !== null
      ? props.getStatsFromPct(a.definitionId, a.type ?? 0, pct)
      : [];
    slotDetails.push({
      name: props.getAttrLabel(a.definitionId),
      pctText,
      badgeStyle: {
        color,
        backgroundColor: `rgba(${r}, ${g}, ${b}, 0.14)`,
        borderColor: `rgba(${r}, ${g}, ${b}, 0.42)`,
      },
      stats,
    });
  }
  const dateText = timeStr
    ? new Date(timeStr).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '';
  return { q, fullName, slotDetails, price, dateText, isOutlier };
};

const evidenceLotsTotal = computed(() => {
  const v: any = valuation.value;
  if (!v) return 0;
  return v.rawEvidenceLots ? v.rawEvidenceLots.length : (v.evidenceLots?.length || 0);
});

const evidenceSalesTotal = computed(() => {
  const v: any = valuation.value;
  if (!v) return 0;
  return v.rawEvidenceSales ? v.rawEvidenceSales.length : (v.evidenceSales?.length || 0);
});

const visibleEvidenceLots = computed(() => {
  const v: any = valuation.value;
  if (!v) return [];
  if (v.rawEvidenceLots) {
    return v.rawEvidenceLots.slice(0, evidenceLotLimit.value).map((l: any) => ({
      ...formatEvidenceLazy(l.attrs, l.q, l.price),
      matchTier: l.matchTier,
    }));
  }
  return (v.evidenceLots || []).slice(0, evidenceLotLimit.value);
});

const visibleEvidenceSales = computed(() => {
  const v: any = valuation.value;
  if (!v) return [];
  if (v.rawEvidenceSales) {
    return v.rawEvidenceSales.slice(0, evidenceSaleLimit.value).map((e: any) => ({
      ...formatEvidenceLazy(e.attrs, e.q, e.price, e.timeStr, e.isOutlier),
      matchTier: e.matchTier,
    }));
  }
  return (v.evidenceSales || []).slice(0, evidenceSaleLimit.value);
});

const exactSalesCheck = (label: string) => label.startsWith('точное совпадение');

const valuationSpread = computed(() => {
  const v = valuation.value;
  if (!v || v.salesCount <= 0 || v.minAsk === null || v.salesMedian <= 0) return null;
  const pct = Math.round(((v.minAsk - v.salesMedian) / v.salesMedian) * 100);
  const abs = Math.abs(pct);
  const lotMedPart = v.lotMedian && v.lotMedian > 0
    ? ` (медиана лотов ${formatCompactPrice(v.lotMedian)} ₽ vs продаж ${formatCompactPrice(v.salesMedian)} ₽)`
    : '';
  if (abs < 10) {
    return {
      tone: 'aligned',
      badge: 'В рынке',
      text: `Мин. лот совпадает с историей (${pct > 0 ? '+' : ''}${pct}%)${lotMedPart} — надёжный сигнал для цены.`,
    };
  }
  if (pct >= 10) {
    return {
      tone: 'high',
      badge: `Аукцион выше +${pct}%`,
      text: `Выставленные лоты дороже реальных сделок на +${pct}%${lotMedPart} — дефицит или перегрев.`,
    };
  }
  return {
    tone: 'low',
    badge: `Аукцион ниже ${pct}%`,
    text: `Мин. лот дешевле реальных сделок на ${pct}%${lotMedPart} — переизбыток, демпинг или более слабый тир.`,
  };
});

type ComboInsightRow = {
  id: string;
  label: string;
  salesCount: number;
  lotsCount: number;
  medianPrice: number;
  diffPct: number | null;
  diffText: string;
  diffClass: string;
  status: 'illiquid' | 'cheap' | 'expensive' | 'normal';
  isSelected: boolean;
};

const comboInsights = computed(() => {
  if (!builderState.mainId) return null;
  const mainTier = getTierByPct(builderState.mainPct);
  const targetMainQ = mainTier ? mainTier.q : null;
  const mainName = props.getAttrLabel(builderState.mainId);

  const hasMain = (attrs: any[]) => attrs.some(a => a?.definitionId === builderState.mainId);
  const getMainQ = (attrs: any[]) => {
    const m = attrs.find(a => a?.type === 2);
    return typeof m?.quality === 'number' ? m.quality : 0;
  };

  const salesAllMain = timeFilteredEntries.value.filter(e => {
    if (e.price <= 0) return false;
    const attrs: any[] = Array.isArray(e.additional?.attributes) ? e.additional.attributes : [];
    return hasMain(attrs);
  });
  const salesSameQ = targetMainQ !== null
    ? salesAllMain.filter(e => getMainQ(Array.isArray(e.additional?.attributes) ? e.additional.attributes : []) === targetMainQ)
    : salesAllMain;

  const useSameQ = targetMainQ !== null && salesSameQ.length >= 6;
  const poolSales = useSameQ ? salesSameQ : salesAllMain;

  const lotsAllMain = (props.allAuctionLots || []).filter(l => {
    if (l.buyoutPrice == null || l.buyoutPrice <= 0) return false;
    const attrs: any[] = Array.isArray(l.additional?.attributes) ? l.additional.attributes : [];
    return hasMain(attrs);
  });
  const poolLots = useSameQ
    ? lotsAllMain.filter(l => getMainQ(Array.isArray(l.additional?.attributes) ? l.additional.attributes : []) === targetMainQ)
    : lotsAllMain;

  if (poolSales.length === 0 && poolLots.length === 0) return null;

  const basePrices = poolSales.map(e => e.price).sort((a, b) => a - b);
  const baseMedian = basePrices.length > 0 ? calcQuantile(basePrices, 0.5) : 0;

  const buildRows = (slot: 'suf' | 'pre'): ComboInsightRow[] => {
    const selectedId = slot === 'suf' ? builderState.sufId : builderState.preId;
    const matcher = slot === 'suf'
      ? (a: any) => a.type === 1
      : (a: any) => a.type === undefined || a.type === 0;

    const salesMap = new Map<string, number[]>();
    const lotsMap = new Map<string, number>();

    for (const e of poolSales) {
      const attrs: any[] = Array.isArray(e.additional?.attributes) ? e.additional.attributes : [];
      const attr = attrs.find(matcher);
      if (!attr?.definitionId) continue;
      const arr = salesMap.get(attr.definitionId);
      if (arr) arr.push(e.price);
      else salesMap.set(attr.definitionId, [e.price]);
    }
    for (const l of poolLots) {
      const attrs: any[] = Array.isArray(l.additional?.attributes) ? l.additional.attributes : [];
      const attr = attrs.find(matcher);
      if (!attr?.definitionId) continue;
      lotsMap.set(attr.definitionId, (lotsMap.get(attr.definitionId) || 0) + 1);
    }

    const ids = new Set<string>([...salesMap.keys(), ...lotsMap.keys()]);
    const rows: ComboInsightRow[] = [];
    for (const id of ids) {
      const sPrices = (salesMap.get(id) || []).sort((a, b) => a - b);
      const salesCount = sPrices.length;
      const lotsCount = lotsMap.get(id) || 0;
      const isSelected = id === selectedId;
      if (!isSelected && salesCount < 2 && lotsCount < 3) continue;

      const medianPrice = salesCount > 0 ? calcQuantile(sPrices, 0.5) : 0;
      const diffPct = salesCount >= 2 && baseMedian > 0
        ? Math.round(((medianPrice - baseMedian) / baseMedian) * 100)
        : null;
      const isIlliquid = lotsCount >= 3 && (salesCount === 0 || lotsCount >= salesCount * 2);
      const status: ComboInsightRow['status'] = isIlliquid
        ? 'illiquid'
        : diffPct !== null && diffPct <= -15
          ? 'cheap'
          : diffPct !== null && diffPct >= 18
            ? 'expensive'
            : 'normal';

      const diffText = diffPct === null ? '—' : `${diffPct > 0 ? '+' : ''}${diffPct}%`;
      const diffClass = diffPct === null
        ? ''
        : diffPct <= -15
          ? 'diff-neg'
          : diffPct >= 18
            ? 'diff-pos'
            : 'diff-mid';

      rows.push({
        id,
        label: props.getAttrLabel(id),
        salesCount,
        lotsCount,
        medianPrice,
        diffPct,
        diffText,
        diffClass,
        status,
        isSelected,
      });
    }

    // Surface illiquid & cheapest combos first so weak combinations stand out immediately
    rows.sort((a, b) => {
      const aNoSales = a.salesCount === 0 && a.lotsCount >= 3 ? 0 : 1;
      const bNoSales = b.salesCount === 0 && b.lotsCount >= 3 ? 0 : 1;
      if (aNoSales !== bNoSales) return aNoSales - bNoSales;
      const aDiff = a.diffPct ?? 999;
      const bDiff = b.diffPct ?? 999;
      if (aDiff !== bDiff) return aDiff - bDiff;
      return b.lotsCount - a.lotsCount;
    });
    return rows.slice(0, 12);
  };

  const qLabel = useSameQ && targetMainQ !== null ? (props.qualityNames[targetMainQ]?.name || '') : 'все качества';
  return {
    scopeLabel: `«${mainName}» · ${qLabel}`,
    baseMedian,
    totalSales: poolSales.length,
    totalLots: poolLots.length,
    suffixes: buildRows('suf'),
    prefixes: buildRows('pre'),
  };
});

const summaryStats = computed(() => {
  const list = filteredEntries.value;
  if (list.length === 0) {
    return { count: 0, totalVolume: 0, avg: 0, median: 0, min: 0, max: 0 };
  }
  const prices = list.map(e => e.price).sort((a, b) => a - b);
  const totalVolume = prices.reduce((s, p) => s + p, 0);
  return {
    count: list.length,
    totalVolume,
    avg: totalVolume / list.length,
    median: calcMedian(prices),
    min: prices[0],
    max: prices[prices.length - 1],
  };
});

const buildBars = (
  slotMatcher: (a: any) => boolean,
  sortMode: 'count' | 'price' = 'count'
): StatBarRow[] => {
  const map = new Map<string, number[]>();
  const totalDeals = filteredEntries.value.length;
  if (totalDeals === 0) return [];

  for (const entry of filteredEntries.value) {
    const attrs: any[] = Array.isArray(entry.additional?.attributes) ? entry.additional.attributes : [];
    const matched = attrs.find(slotMatcher);
    if (!matched?.definitionId) continue;
    const arr = map.get(matched.definitionId);
    if (arr) arr.push(entry.price);
    else map.set(matched.definitionId, [entry.price]);
  }

  const rows = Array.from(map.entries()).map(([id, prices]) => {
    const sorted = [...prices].sort((a, b) => a - b);
    const sum = sorted.reduce((s, p) => s + p, 0);
    return {
      id,
      label: props.getAttrLabel(id),
      statLabel: props.getStatLabel(id),
      count: sorted.length,
      share: Math.round((sorted.length / totalDeals) * 100),
      avg: sum / sorted.length,
      median: calcMedian(sorted),
      min: sorted[0],
      max: sorted[sorted.length - 1],
      barPct: 0,
    };
  });

  rows.sort((a, b) => (sortMode === 'price' ? b.avg - a.avg : b.count - a.count || b.avg - a.avg));
  const maxVal = Math.max(1, ...rows.map(r => (sortMode === 'price' ? r.avg : r.count)));
  for (const r of rows) {
    r.barPct = Math.max(4, Math.round(((sortMode === 'price' ? r.avg : r.count) / maxVal) * 100));
  }
  return rows;
};

const mainEffectBars = computed(() => buildBars(a => a.type === 2, mainSortMode.value));
const prefixBars = computed(() => buildBars(a => a.type === undefined || a.type === 0, 'count'));
const suffixBars = computed(() => buildBars(a => a.type === 1, 'count'));

const comboRows = computed(() => {
  const map = new Map<string, {
    fullName: string;
    prices: number[];
    statsAcc: Map<string, { label: string; isGood: boolean; unit: '%' | ''; sum: number; count: number; pctSum: number; pctCount: number; slotName: string }>;
  }>();

  const accumulateAttrStats = (
    statsAcc: Map<string, { label: string; isGood: boolean; unit: '%' | ''; sum: number; count: number; pctSum: number; pctCount: number; slotName: string }>,
    attr: any,
    slotKey: string,
    slotName: string
  ) => {
    if (!attr?.definitionId) return;
    const stats = props.getAttrStats(attr);
    const pct = props.getQualityPct(attr.quality, attr.statsRandom);
    stats.forEach((st, idx) => {
      const sKey = `${slotKey}|${idx}|${st.label}`;
      const existing = statsAcc.get(sKey);
      if (existing) {
        existing.sum += st.value;
        existing.count++;
        if (pct !== null) {
          existing.pctSum += pct;
          existing.pctCount++;
        }
      } else {
        statsAcc.set(sKey, {
          label: st.label,
          isGood: st.isGood,
          unit: st.unit,
          sum: st.value,
          count: 1,
          pctSum: pct ?? 0,
          pctCount: pct !== null ? 1 : 0,
          slotName,
        });
      }
    });
  };

  for (const entry of filteredEntries.value) {
    const attrs: any[] = Array.isArray(entry.additional?.attributes) ? entry.additional.attributes : [];
    const pre = attrs.find(a => a.type === undefined || a.type === 0);
    const suf = attrs.find(a => a.type === 1);
    const main = attrs.find(a => a.type === 2);
    const key = `${pre?.definitionId || '-'}|${suf?.definitionId || '-'}|${main?.definitionId || '-'}`;
    let existing = map.get(key);
    if (!existing) {
      const fullName = [
        pre?.definitionId ? props.getAttrLabel(pre.definitionId) : '',
        suf?.definitionId ? props.getAttrLabel(suf.definitionId) : '',
        main?.definitionId ? props.getAttrLabel(main.definitionId) : '',
      ].filter(Boolean).join(' ');
      existing = { fullName: fullName || '—', prices: [], statsAcc: new Map() };
      map.set(key, existing);
    }
    existing.prices.push(entry.price);
    accumulateAttrStats(existing.statsAcc, pre, 'pre', 'Префикс (+)');
    accumulateAttrStats(existing.statsAcc, suf, 'suf', 'Суффикс (−)');
    accumulateAttrStats(existing.statsAcc, main, 'main', 'Основной эффект');
  }

  return Array.from(map.entries())
    .map(([key, data]) => {
      const sorted = [...data.prices].sort((a, b) => a - b);
      const sum = sorted.reduce((s, p) => s + p, 0);
      const avgStats = Array.from(data.statsAcc.values()).map(s => {
        const avgVal = s.sum / s.count;
        const sign = avgVal > 0 ? '+' : '';
        const unit = s.unit === '' ? '' : '%';
        const formatted = `${sign}${avgVal.toFixed(2).replace('.', ',').replace(/,00$/, '').replace(/,(\d)0$/, ',$1')}${unit}`;
        const avgPct = s.pctCount > 0 ? (s.pctSum / s.pctCount).toFixed(1).replace('.', ',') : null;
        return {
          label: s.label,
          formatted,
          isGood: s.isGood,
          tooltip: `${s.slotName}: среднее значение по ${s.count} сд.${avgPct ? ` (ср. качество ${avgPct}%)` : ''}`,
        };
      });
      return {
        key,
        fullName: data.fullName,
        count: sorted.length,
        avg: sum / sorted.length,
        median: calcMedian(sorted),
        min: sorted[0],
        max: sorted[sorted.length - 1],
        avgStats,
      };
    })
    .sort((a, b) => b.count - a.count || b.avg - a.avg)
    .slice(0, 15);
});

const copyComboName = async (key: string, text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    copiedComboKey.value = key;
    if (copiedTimer) clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      if (copiedComboKey.value === key) copiedComboKey.value = null;
    }, 1500);
  } catch (err) {
    console.warn('Failed to copy combo name:', err);
  }
};

const formatNumber = (val: number): string => new Intl.NumberFormat('ru-RU').format(Math.round(val));
const formatPrice = (val: number): string => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(val));
const formatCompactPrice = (val: number): string => {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2).replace('.', ',').replace(/,00$/, '')}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  return String(Math.round(val));
};
</script>

<style scoped>
.module-sales-card {
  margin-top: 20px;
  padding: 20px 22px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.module-sales-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}

.module-sales-title-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.module-sales-title-group h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.module-sales-subtitle {
  font-size: 12px;
  color: var(--text-muted);
}

.module-sales-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.module-sales-meta {
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: var(--text-muted);
  margin-right: 4px;
}

.module-sales-btn {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.module-sales-btn:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.module-sales-btn.accent {
  color: var(--accent);
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  font-weight: 600;
}

.module-sales-btn.accent:hover:not(:disabled) {
  background-color: var(--accent);
  color: #0b0d11;
}

.module-sales-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.load-slider-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px 4px 10px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.load-slider {
  width: 110px;
  accent-color: var(--accent);
  cursor: pointer;
}

.settings-wrap {
  position: relative;
}

.module-sales-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  color: var(--text-muted);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}

.module-sales-icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.reset-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 40;
  width: 268px;
  padding: 12px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.cache-status-pill {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 6px;
  font-size: 10.5px;
  font-weight: 500;
  color: #86efac;
  background-color: rgba(34, 197, 94, 0.1);
  border: 1px solid rgba(34, 197, 94, 0.28);
  border-radius: 999px;
  vertical-align: middle;
}

.cache-file-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.cache-file-label {
  font-size: 10.5px;
  color: var(--text-muted);
}

.cache-file-path {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 3px 6px;
  word-break: break-all;
}

.module-sales-btn.sync-btn {
  width: 100%;
  color: var(--accent);
  background-color: rgba(245, 158, 11, 0.1);
  border-color: rgba(245, 158, 11, 0.35);
  font-weight: 600;
}

.module-sales-btn.sync-btn:hover:not(:disabled) {
  background-color: rgba(245, 158, 11, 0.18);
}

.reset-divider {
  height: 1px;
  background-color: var(--border-subtle);
}

.reset-warning {
  margin: 0;
  font-size: 11px;
  line-height: 1.4;
  color: #fca5a5;
}

.module-sales-btn.danger-fill {
  width: 100%;
  color: #fff;
  background-color: #dc2626;
  border-color: #dc2626;
  font-weight: 600;
}

.module-sales-btn.danger-fill:hover:not(:disabled) {
  background-color: #ef4444;
  border-color: #ef4444;
}

.date-range-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
  padding: 8px 12px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.date-range-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.date-presets {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}

.date-preset-btn {
  padding: 3px 8px;
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: var(--text-secondary);
  background-color: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.date-preset-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.date-preset-btn.active {
  color: var(--accent);
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  font-weight: 600;
}

.date-from-input-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.date-from-prefix,
.date-now-suffix {
  font-size: 11px;
  color: var(--text-muted);
  font-weight: 500;
}

.date-from-input {
  padding: 3px 8px;
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: var(--text-primary);
  background-color: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  color-scheme: dark;
}

.date-from-input:focus {
  outline: none;
  border-color: var(--accent);
}

.date-loaded-span {
  margin-left: auto;
  font-size: 11px;
  font-family: var(--font-mono);
  color: var(--text-muted);
}

.module-sales-state {
  padding: 36px 20px;
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
}

.module-sales-state.error {
  color: var(--danger);
}

.module-sales-kpis {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.valuation-card.standalone-valuation {
  margin-bottom: 0;
}

.valuation-card {
  margin-bottom: 16px;
  padding: 16px 18px;
  background: linear-gradient(135deg, rgba(245, 197, 24, 0.06), rgba(18, 21, 28, 0.85));
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.valuation-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.valuation-title-wrap {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.valuation-title-wrap h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.valuation-confidence {
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
  border-radius: 999px;
  border: 1px solid transparent;
}

.valuation-confidence.conf-high {
  color: #4ade80;
  background-color: rgba(74, 222, 128, 0.14);
  border-color: rgba(74, 222, 128, 0.4);
}

.valuation-confidence.conf-mid {
  color: var(--accent);
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
}

.valuation-confidence.conf-low {
  color: #f87171;
  background-color: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.4);
}

.valuation-flip-badge {
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
  color: #0b0d11;
  background-color: #4ade80;
  border-radius: 999px;
}

.valuation-scope {
  font-size: 11.5px;
  font-family: var(--font-mono);
  color: var(--text-muted);
}

.valuation-warning {
  padding: 8px 12px;
  font-size: 12px;
  color: #fde68a;
  background-color: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
  border-radius: var(--radius-sm);
}

.valuation-tiers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 820px) {
  .valuation-tiers {
    grid-template-columns: 1fr;
  }
}

.val-tier {
  padding: 12px 14px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.val-tier.val-tier-recommended {
  border-color: var(--accent-border);
  background-color: rgba(245, 197, 24, 0.08);
}

.val-tier-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  font-weight: 600;
}

.val-tier-price {
  font-family: var(--font-mono);
  font-size: 19px;
  font-weight: 700;
  color: var(--text-primary);
}

.val-tier-price.accent {
  color: var(--accent);
}

.val-tier-sub {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.val-split-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 720px) {
  .val-split-grid {
    grid-template-columns: 1fr;
  }
}

.val-split-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  background-color: rgba(15, 20, 30, 0.55);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
}

.val-split-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.val-split-title {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.val-split-tag {
  padding: 1px 6px;
  font-size: 10px;
  font-weight: 600;
  border-radius: 999px;
}

.val-split-tag.tag-history {
  color: #93c5fd;
  background-color: rgba(59, 130, 246, 0.14);
  border: 1px solid rgba(96, 165, 250, 0.3);
}

.val-split-tag.tag-auction {
  color: #fcd34d;
  background-color: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(251, 191, 36, 0.3);
}

.val-split-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.val-split-main {
  font-family: var(--font-mono);
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}

.val-split-main.muted {
  color: var(--text-muted);
  font-size: 14px;
}

.val-split-meta {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.val-split-meta strong {
  font-family: var(--font-mono);
  color: var(--text-primary);
}

.val-spread-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  font-size: 11.5px;
  border: 1px solid var(--border-subtle);
  background-color: rgba(255, 255, 255, 0.02);
}

.val-spread-badge {
  padding: 1px 7px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
  border-radius: 999px;
  white-space: nowrap;
}

.val-spread-bar.spread-aligned .val-spread-badge {
  color: #4ade80;
  background-color: rgba(34, 197, 94, 0.14);
  border: 1px solid rgba(74, 222, 128, 0.35);
}

.val-spread-bar.spread-high .val-spread-badge {
  color: #fbbf24;
  background-color: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(251, 191, 36, 0.35);
}

.val-spread-bar.spread-low .val-spread-badge {
  color: #f87171;
  background-color: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(248, 113, 113, 0.35);
}

.val-spread-text {
  color: var(--text-secondary);
}

.valuation-market-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12px;
  color: var(--text-secondary);
  padding-top: 8px;
  border-top: 1px dashed var(--border-subtle);
}

.valuation-market-bar strong {
  font-family: var(--font-mono);
  color: var(--text-primary);
}

.valuation-reasons {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-secondary);
}

.valuation-head-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.val-copy-btn,
.val-reset-btn {
  padding: 4px 10px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.val-copy-btn:hover {
  color: var(--accent);
  border-color: var(--accent-border);
}

.val-copy-btn.copied {
  color: #4ade80;
  border-color: rgba(74, 222, 128, 0.45);
}

.val-reset-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.mod-valuation-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 14px;
  align-items: stretch;
}

@media (max-width: 960px) {
  .mod-valuation-workspace {
    grid-template-columns: 1fr;
  }
}

.mod-builder-grid.mod-builder-vertical {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mod-ss-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
  padding: 12px;
  background-color: var(--bg-surface);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.mod-ss-panel.has-image {
  border-style: solid;
  border-color: var(--border-default);
  justify-content: flex-start;
}

.mod-ss-panel.is-dragover {
  border-color: var(--accent);
  background-color: var(--accent-soft);
}

.mod-ss-image-frame {
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #0b0d11;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  padding: 6px;
  cursor: zoom-in;
  overflow: hidden;
  flex: 1;
}

.mod-ss-panel-img {
  max-width: 100%;
  max-height: 360px;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 4px;
}

.mod-ss-panel-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mod-ss-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
  padding: 24px 16px;
  flex: 1;
}

.mod-ss-drop-icon {
  width: 52px;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: var(--accent);
  background-color: var(--accent-soft);
  border: 1px solid var(--accent-border);
}

.mod-ss-drop-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.mod-ss-drop-sub {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.4;
  max-width: 240px;
}

.mod-ss-drop-btns {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
}

.mod-builder-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.mod-screenshot-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  background-color: var(--bg-surface);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
}

.mod-screenshot-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.mod-ss-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.mod-ss-btn:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.mod-ss-btn.primary {
  color: #0b0d11;
  background-color: var(--accent);
  border-color: var(--accent);
  font-weight: 600;
}

.mod-ss-btn.primary:hover:not(:disabled) {
  opacity: 0.92;
}

.mod-ss-btn.danger:hover:not(:disabled) {
  color: #f87171;
  border-color: rgba(248, 113, 113, 0.45);
  background-color: rgba(248, 113, 113, 0.12);
}

.mod-ss-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.mod-ss-file-input {
  display: none;
}

.mod-ss-hint {
  font-size: 11.5px;
  color: var(--text-muted);
}

.mod-ss-hint kbd {
  padding: 1px 5px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: 4px;
}

.mod-ocr-progress {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

.mod-ocr-track {
  flex: 1;
  min-width: 120px;
  max-width: 260px;
  height: 5px;
  background-color: rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  overflow: hidden;
}

.mod-ocr-fill {
  height: 100%;
  background-color: var(--accent);
  border-radius: 999px;
  transition: width 0.2s ease;
}

.mod-ocr-msg {
  font-size: 12px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
}

.mod-ocr-msg.success {
  color: #4ade80;
  background-color: rgba(74, 222, 128, 0.1);
  border-color: rgba(74, 222, 128, 0.3);
}

.mod-ocr-msg.warn {
  color: #fde68a;
  background-color: rgba(245, 158, 11, 0.1);
  border-color: rgba(245, 158, 11, 0.32);
}

.mod-ocr-msg.error {
  color: #f87171;
  background-color: rgba(248, 113, 113, 0.1);
  border-color: rgba(248, 113, 113, 0.3);
}

.mod-ss-preview-card {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 10px 12px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  flex-wrap: wrap;
}

.mod-ss-thumb {
  max-height: 240px;
  max-width: 240px;
  width: auto;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  cursor: zoom-in;
  object-fit: contain;
  background-color: #0b0d11;
}

.mod-ss-preview-meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
  min-width: 200px;
}

.mod-ss-preview-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.mod-ss-preview-sub {
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.4;
}

.mod-ss-preview-btns {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.mod-ss-lightbox {
  position: fixed;
  inset: 0;
  z-index: 10000;
  background-color: rgba(5, 7, 10, 0.85);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.mod-ss-lightbox-img {
  max-width: 92vw;
  max-height: 92vh;
  border-radius: var(--radius-md);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.7);
}

.mod-ss-lightbox-close {
  position: fixed;
  top: 18px;
  right: 22px;
  width: 38px;
  height: 38px;
  font-size: 26px;
  line-height: 1;
  color: #f1f5f9;
  background-color: rgba(18, 21, 28, 0.85);
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  cursor: pointer;
}

@media (max-width: 1040px) {
  .mod-builder-grid {
    grid-template-columns: 1fr;
  }
}

.mod-builder-card {
  padding: 12px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mod-builder-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mod-builder-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}

.mod-builder-tier-tag {
  font-size: 11px;
  font-weight: 600;
}

.mod-builder-inputs {
  display: flex;
  align-items: stretch;
  gap: 8px;
}

.mod-builder-dropdown {
  position: relative;
  flex: 1;
  min-width: 0;
}

.mod-builder-trigger {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color var(--transition-fast);
}

.mod-builder-trigger:hover,
.mod-builder-trigger.open {
  border-color: var(--accent-border);
}

.mod-trigger-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mod-trigger-text.placeholder {
  color: var(--text-muted);
}

.mod-trigger-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.mod-trigger-clear {
  width: 16px;
  height: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  color: var(--text-muted);
  border-radius: 50%;
}

.mod-trigger-clear:hover {
  color: var(--text-primary);
  background-color: rgba(255, 255, 255, 0.1);
}

.mod-trigger-chevron {
  color: var(--text-muted);
  transition: transform var(--transition-fast);
}

.mod-builder-trigger.open .mod-trigger-chevron {
  transform: rotate(180deg);
  color: var(--accent);
}

.mod-builder-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  z-index: 40;
  max-height: 240px;
  overflow-y: auto;
  padding: 4px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.mod-builder-option {
  width: 100%;
  padding: 6px 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  color: var(--text-secondary);
}

.mod-builder-option:hover {
  background-color: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
}

.mod-builder-option.active {
  background-color: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}

.mbo-stat {
  font-size: 10.5px;
  color: var(--text-muted);
  white-space: nowrap;
}

.mod-builder-pct-wrap {
  position: relative;
  width: 96px;
  flex-shrink: 0;
}

.mod-builder-pct-input {
  width: 100%;
  height: 34px;
  padding: 0 22px 0 8px;
  font-family: var(--font-mono);
  font-size: 12.5px;
  font-weight: 600;
  text-align: right;
  color: var(--text-primary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  -moz-appearance: textfield;
}

.mod-builder-pct-input:focus {
  outline: none;
  border-color: var(--accent);
}

.mod-builder-pct-input::-webkit-outer-spin-button,
.mod-builder-pct-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.mod-builder-pct-unit {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--text-muted);
  pointer-events: none;
}

.mod-builder-presets {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 4px;
}

.mod-tier-preset {
  height: 24px;
  padding: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  border-radius: 4px;
  border: 1px solid transparent;
  cursor: pointer;
  color: #f1f5f9;
  transition: transform var(--transition-fast), filter var(--transition-fast);
}

.mod-tier-preset:hover {
  filter: brightness(1.18);
}

.mod-tier-preset.active {
  outline: 2px solid #fff;
  outline-offset: 1px;
}

.mod-tier-preset.preset-q-0 { background-color: rgba(148, 163, 184, 0.25); border-color: rgba(148, 163, 184, 0.45); }
.mod-tier-preset.preset-q-1 { background-color: rgba(34, 197, 94, 0.28); border-color: rgba(74, 222, 128, 0.45); }
.mod-tier-preset.preset-q-2 { background-color: rgba(59, 130, 246, 0.28); border-color: rgba(96, 165, 250, 0.45); }
.mod-tier-preset.preset-q-3 { background-color: rgba(168, 85, 247, 0.30); border-color: rgba(192, 132, 252, 0.45); }
.mod-tier-preset.preset-q-4 { background-color: rgba(239, 68, 68, 0.30); border-color: rgba(248, 113, 113, 0.45); }
.mod-tier-preset.preset-q-5 { background-color: rgba(245, 158, 11, 0.32); border-color: rgba(251, 191, 36, 0.5); }

.mod-builder-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.mbs-chip {
  padding: 2px 6px;
  font-size: 10.5px;
  border-radius: 4px;
  border: 1px solid transparent;
}

.mbs-chip strong {
  font-family: var(--font-mono);
}

.mbs-chip.stat-good {
  color: #4ade80;
  background-color: rgba(74, 222, 128, 0.08);
  border-color: rgba(74, 222, 128, 0.22);
}

.mbs-chip.stat-bad {
  color: #f87171;
  background-color: rgba(248, 113, 113, 0.08);
  border-color: rgba(248, 113, 113, 0.22);
}

.valuation-submeta {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11.5px;
  color: var(--text-muted);
}

.valuation-submeta strong {
  color: var(--text-primary);
}

.valuation-empty {
  padding: 18px 14px;
  text-align: center;
  font-size: 12.5px;
  color: var(--text-muted);
  background-color: var(--bg-surface-2);
  border-radius: var(--radius-sm);
}

.val-evidence-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 6px;
}

@media (max-width: 1020px) {
  .val-evidence-grid {
    grid-template-columns: 1fr;
  }
}

.val-evidence-panel {
  padding: 12px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.val-evidence-table-wrap {
  max-height: 360px;
  overflow-y: auto;
  overflow-x: auto;
  contain: content;
  will-change: scroll-position;
}

.val-evidence-table tbody tr {
  contain: layout style;
}

.val-evidence-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.val-evidence-table th,
.val-evidence-table td {
  padding: 7px 8px;
  border-bottom: 1px solid var(--border-subtle);
  text-align: right;
  vertical-align: top;
}

.val-evidence-table th {
  position: sticky;
  top: 0;
  background-color: var(--bg-surface-2);
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.val-evidence-table .col-left {
  text-align: left;
}

.val-evidence-table tr.is-outlier td {
  opacity: 0.5;
}

.ev-mod-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.ev-q-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.ev-mod-name {
  font-weight: 600;
  color: var(--text-primary);
}

.ev-q-label {
  font-size: 10.5px;
  font-weight: 500;
}

.ev-outlier-badge {
  padding: 0 5px;
  font-size: 10px;
  color: #f87171;
  background-color: rgba(248, 113, 113, 0.14);
  border: 1px solid rgba(248, 113, 113, 0.35);
  border-radius: 4px;
}

.ev-tier-badge {
  font-size: 9.5px;
  font-weight: 600;
  border-radius: 999px;
  padding: 0 6px;
  line-height: 15px;
  flex-shrink: 0;
}

.ev-tier-badge.tier-exact {
  color: #4ade80;
  background-color: rgba(34, 197, 94, 0.14);
  border: 1px solid rgba(74, 222, 128, 0.35);
}

.ev-tier-badge.tier-pair {
  color: #fbbf24;
  background-color: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.32);
}

.ev-tier-badge.tier-base {
  color: #94a3b8;
  background-color: rgba(148, 163, 184, 0.12);
  border: 1px solid rgba(148, 163, 184, 0.28);
}

.ev-slots-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 5px;
}

.ev-slot-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.ev-slot-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  font-size: 10.5px;
  font-weight: 500;
  border: 1px solid transparent;
  border-radius: 4px;
  line-height: 1.3;
  white-space: nowrap;
}

.ev-slot-badge strong {
  font-family: var(--font-mono);
  font-weight: 700;
}

.ev-slot-stats {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ev-stat-inline {
  font-size: 10.5px;
  line-height: 1.25;
  white-space: nowrap;
}

.ev-stat-inline strong {
  font-family: var(--font-mono);
  font-weight: 600;
}

.ev-stat-inline.stat-good {
  color: #4ade80;
}

.ev-stat-inline.stat-bad {
  color: #f87171;
}

.ev-date {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}

.ev-price {
  font-family: var(--font-mono);
  font-weight: 600;
  color: var(--accent);
  white-space: nowrap;
}

.val-evidence-empty {
  padding: 20px 10px;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
}

.val-show-more-btn {
  width: 100%;
  margin-top: 8px;
  padding: 6px 10px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-secondary);
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.val-show-more-btn:hover {
  color: var(--accent);
  border-color: var(--accent-border);
}

.sales-kpi {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  font-size: 12px;
}

.sales-kpi-label {
  color: var(--text-muted);
}

.sales-kpi-value {
  font-family: var(--font-mono);
  font-weight: 600;
  color: var(--text-primary);
}

.sales-kpi-value.accent {
  color: var(--accent);
}

.module-sales-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 1120px) {
  .module-sales-grid {
    grid-template-columns: 1fr;
  }
}

.sales-panel {
  padding: 14px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 460px;
}

.sales-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sales-panel-head h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.sales-panel-head h4.title-pos {
  color: #4ade80;
}

.sales-panel-head h4.title-neg {
  color: #f87171;
}

.sales-panel-hint {
  font-size: 11px;
  color: var(--text-muted);
}

.sales-sort-toggle {
  display: inline-flex;
  gap: 3px;
}

.sort-mini-btn {
  padding: 2px 7px;
  font-size: 10.5px;
  color: var(--text-muted);
  background: transparent;
  border: 1px solid var(--border-default);
  border-radius: 4px;
  cursor: pointer;
}

.sort-mini-btn.active {
  color: var(--accent);
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  font-weight: 600;
}

.sales-bars {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  padding-right: 4px;
}

.sales-bar-row {
  width: 100%;
  text-align: left;
  padding: 6px 8px;
  background-color: rgba(255, 255, 255, 0.02);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}

.sales-bar-row:hover {
  background-color: rgba(255, 255, 255, 0.05);
  border-color: var(--border-default);
}

.sales-bar-row.active {
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
}

.sales-bar-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.sales-bar-label {
  color: var(--text-primary);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sales-bar-sub {
  margin-left: 5px;
  font-size: 10.5px;
  color: var(--text-muted);
  font-weight: 400;
}

.sales-bar-metrics {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}

.sales-bar-metrics strong {
  color: var(--text-primary);
}

.sales-bar-share {
  color: var(--text-muted);
  font-size: 10.5px;
}

.sales-bar-price {
  color: var(--accent);
  font-weight: 600;
}

.sales-bar-track {
  width: 100%;
  height: 5px;
  background-color: rgba(255, 255, 255, 0.06);
  border-radius: 999px;
  overflow: hidden;
}

.sales-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.2s ease;
}

.sales-bar-fill.fill-main {
  background-color: var(--accent);
}

.sales-bar-fill.fill-pos {
  background-color: #4ade80;
}

.sales-bar-fill.fill-neg {
  background-color: #f87171;
}

.sales-combos-panel {
  margin-top: 14px;
  padding: 14px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sales-combos-table-wrap {
  overflow-x: auto;
}

.sales-combos-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.sales-combos-table th,
.sales-combos-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-subtle);
  text-align: right;
  white-space: nowrap;
}

.sales-combos-table th {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.sales-combos-table .col-left {
  text-align: left;
}

.combo-cell-stack {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.combo-name-cell {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.combo-stats-line {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  white-space: normal;
}

.combo-stat-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  font-size: 10.5px;
  border-radius: 4px;
  line-height: 1.25;
  border: 1px solid transparent;
}

.combo-stat-chip.stat-good {
  color: #4ade80;
  background-color: rgba(74, 222, 128, 0.08);
  border-color: rgba(74, 222, 128, 0.22);
}

.combo-stat-chip.stat-bad {
  color: #f87171;
  background-color: rgba(248, 113, 113, 0.08);
  border-color: rgba(248, 113, 113, 0.22);
}

.combo-stat-label {
  opacity: 0.9;
}

.combo-stat-val {
  font-family: var(--font-mono);
  font-weight: 600;
}

.combo-name {
  color: var(--text-primary);
  font-weight: 500;
}

.combo-copy-btn {
  padding: 2px 7px;
  font-size: 10.5px;
  color: var(--text-muted);
  background: transparent;
  border: 1px solid var(--border-default);
  border-radius: 4px;
  cursor: pointer;
}

.combo-copy-btn:hover {
  color: var(--accent);
  border-color: var(--accent-border);
}

.combo-copy-btn.copied {
  color: #4ade80;
  border-color: rgba(74, 222, 128, 0.45);
}

.combo-price-accent {
  font-family: var(--font-mono);
  font-weight: 600;
  color: var(--accent);
}

.combo-range {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--text-muted);
}

.module-sales-tooltip {
  position: fixed;
  z-index: 9999;
  width: 244px;
  padding: 10px 12px;
  background-color: rgba(15, 18, 25, 0.96);
  backdrop-filter: blur(8px);
  border: 1px solid var(--border-strong, rgba(255, 255, 255, 0.14));
  border-radius: var(--radius-md);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
  pointer-events: none;
  font-size: 12px;
  color: var(--text-primary);
}

.mst-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--border-subtle);
}

.mst-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.mst-dot.dot-main { background-color: var(--accent); }
.mst-dot.dot-pre { background-color: #4ade80; }
.mst-dot.dot-suf { background-color: #f87171; }

.mst-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.mst-title {
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.2;
}

.mst-stat {
  font-size: 11px;
  color: var(--text-muted);
}

.mst-rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mst-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--text-secondary);
}

.mst-row strong {
  font-family: var(--font-mono);
  color: var(--text-primary);
}

.mst-row strong.mst-accent {
  color: var(--accent);
}

.mst-muted {
  color: var(--text-muted);
  font-weight: 400;
  font-size: 11px;
}

.mst-range {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-secondary);
}

.mst-hint {
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px dashed var(--border-subtle);
  font-size: 10.5px;
  color: var(--text-muted);
  text-align: center;
}

.val-combo-insights {
  margin-top: 14px;
  padding: 12px 14px;
  background-color: rgba(15, 20, 30, 0.55);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.val-combo-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.val-combo-head h4 {
  margin: 0 0 2px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.val-combo-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 900px) {
  .val-combo-grid {
    grid-template-columns: 1fr;
  }
}

.val-combo-col {
  min-width: 0;
  background-color: var(--bg-surface-1);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
}

.val-combo-col-title {
  font-size: 11.5px;
  font-weight: 600;
  margin-bottom: 6px;
  letter-spacing: 0.01em;
}

.val-combo-col-title.title-neg { color: #f87171; }
.val-combo-col-title.title-pos { color: #4ade80; }

.val-combo-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11.5px;
}

.val-combo-table th {
  text-align: right;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  padding: 4px 5px;
  border-bottom: 1px solid var(--border-subtle);
}

.val-combo-table th.col-left,
.val-combo-table td.col-left {
  text-align: left;
}

.val-combo-table td {
  padding: 5px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
  color: var(--text-secondary);
}

.val-combo-table tbody tr:last-child td {
  border-bottom: none;
}

.val-combo-table tbody tr.ci-selected {
  background-color: rgba(245, 158, 11, 0.10);
}

.val-combo-table tbody tr.ci-illiquid td:first-child {
  border-left: 2px solid #f59e0b;
}

.val-combo-table tbody tr.ci-cheap td:first-child {
  border-left: 2px solid #f87171;
}

.val-combo-table tbody tr.ci-expensive td:first-child {
  border-left: 2px solid #4ade80;
}

.ci-name {
  color: var(--text-primary);
  font-weight: 500;
  margin-right: 5px;
}

.ci-tag {
  display: inline-block;
  padding: 1px 5px;
  font-size: 9.5px;
  font-weight: 600;
  border-radius: 999px;
  vertical-align: middle;
  margin-right: 3px;
}

.ci-tag-sel {
  color: #fbbf24;
  background-color: rgba(245, 158, 11, 0.18);
  border: 1px solid rgba(245, 158, 11, 0.4);
}

.ci-tag-illiquid {
  color: #fbbf24;
  background-color: rgba(245, 158, 11, 0.12);
}

.ci-tag-cheap {
  color: #f87171;
  background-color: rgba(239, 68, 68, 0.12);
}

.ci-tag-exp {
  color: #4ade80;
  background-color: rgba(34, 197, 94, 0.12);
}

.ci-num {
  text-align: right;
  font-family: var(--font-mono);
  white-space: nowrap;
}

.ci-diff.diff-neg { color: #f87171; font-weight: 600; }
.ci-diff.diff-pos { color: #4ade80; font-weight: 600; }
.ci-diff.diff-mid { color: var(--text-muted); }
</style>
