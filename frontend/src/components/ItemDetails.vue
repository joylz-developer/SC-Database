<template>
  <div id="detailsContainer">
    <button id="backButton" @click="goBack" class="back-button" aria-label="Назад">← Назад</button>
    <LoadingSpinner v-if="isLoadingDetails && !itemDetails" :visible="true" :message="loadingMessage" />
    <div v-else-if="error" class="error-message">{{ error }}</div>
    <div v-else-if="itemDetails" class="details-content">
      <div class="details-header">
        <img
          :src="iconUrl"
          :alt="itemName"
          :class="{ 'header-item-link': viewMode === 'recipeOnly' }"
          :role="viewMode === 'recipeOnly' ? 'link' : undefined"
          :tabindex="viewMode === 'recipeOnly' ? 0 : undefined"
          :title="viewMode === 'recipeOnly' ? `Открыть страницу «${itemName}»` : undefined"
          @click="viewMode === 'recipeOnly' && navigateToAnotherItem(props.itemPath, 'full')"
          @keydown.enter.space.prevent="viewMode === 'recipeOnly' && navigateToAnotherItem(props.itemPath, 'full')"
        />
        <h2 :class="getItemColorClassById(currentItemId)">
          <span
            :class="{ 'header-item-link': viewMode === 'recipeOnly' }"
            :role="viewMode === 'recipeOnly' ? 'link' : undefined"
            :tabindex="viewMode === 'recipeOnly' ? 0 : undefined"
            :title="viewMode === 'recipeOnly' ? `Открыть страницу «${itemName}»` : undefined"
            @click="viewMode === 'recipeOnly' && navigateToAnotherItem(props.itemPath, 'full')"
            @keydown.enter.space.prevent="viewMode === 'recipeOnly' && navigateToAnotherItem(props.itemPath, 'full')"
          >{{ itemName }}</span>
          <span class="item-id-tag" @click.stop="copyId($event, currentItemId)" title="Нажмите, чтобы скопировать ID">#{{ currentItemId }}</span>
          <button
            v-if="viewMode === 'recipeOnly' && currentItemId"
            type="button"
            class="header-auction-btn"
            title="Быстрый просмотр лотов аукциона"
            @click.stop="openHeaderQuickAuction"
          >
            Аукцион
          </button>
        </h2>
      </div>

      <div v-if="viewMode === 'recipeOnly'" class="quantity-input-section">
        <label :for="`quantity-input-${currentItemId}`">Необходимое количество:</label>
        <div class="quantity-controls">
          <button @click="changeQuantityByStacks(-5)" class="quantity-btn">-5</button>
          <button @click="changeQuantityByStacks(-1)" class="quantity-btn">-1</button>
          <input type="number" :id="`quantity-input-${currentItemId}`" v-model.number="desiredOutputQuantity" min="1"
            class="desired-quantity-input" @input="handleQuantityInput" />
          <button @click="changeQuantityByStacks(1)" class="quantity-btn">+1</button>
          <button @click="changeQuantityByStacks(5)" class="quantity-btn">+5</button>
        </div>
      </div>

      <div v-if="viewMode === 'full' && isWeaponModule" class="module-tabs-bar">
        <button
          type="button"
          :class="['module-tab-btn', { active: weaponModuleTab === 'auction' }]"
          @click="weaponModuleTab = 'auction'"
        >
          Аукцион (RU)
          <span v-if="!isAuctionLoading && auctionLots.length > 0" class="module-tab-count">{{ processedAndSortedAuctionData.length }}</span>
        </button>
        <button
          type="button"
          :class="['module-tab-btn', { active: weaponModuleTab === 'valuation' }]"
          @click="weaponModuleTab = 'valuation'"
        >
          Оценка модуля
        </button>
        <button
          type="button"
          :class="['module-tab-btn', { active: weaponModuleTab === 'info' }]"
          @click="weaponModuleTab = 'info'"
        >
          Описание
        </button>
      </div>

      <div v-if="viewMode === 'full'" v-show="!isWeaponModule || weaponModuleTab !== 'valuation'" :class="['details-grid', { 'single-column': isWeaponModule }]">
        <div v-show="!isWeaponModule || weaponModuleTab === 'info'" class="item-properties-column">
          <div v-if="craftingInfo" class="item-category-info">
            <p><strong>Категория крафта:</strong> {{ craftingInfo.category }} <span
                v-if="craftingInfo.level !== null">(Уровень {{ craftingInfo.level }})</span></p>
            <p v-if="craftingInfo.subcategory"><strong>Подкатегория:</strong> {{ craftingInfo.subcategory }}</p>
          </div>
          <hr v-if="craftingInfo" class="details-separator" />
          <template v-if="itemDetails.infoBlocks && itemDetails.infoBlocks.length > 0">
            <template v-for="(block, index) in itemDetails.infoBlocks" :key="index">
              <table class="details-table"
                v-if="block.elements && block.elements.length > 0 && block.elements.some(el => el.type !== 'usage')">
                <tbody>
                  <template v-for="(element, elIndex) in block.elements" :key="elIndex">
                    <tr v-if="element.type === 'key-value'">
                      <td class="key-cell">{{ element.key?.lines?.ru }}</td>
                      <td class="value-cell">{{ formatInfoBlockValue(element) }}</td>
                    </tr>
                    <tr v-else-if="element.type === 'numeric' || element.type === 'range'">
                       <td class="key-cell" :style="{ color: element.formatted?.nameColor ? '#' + element.formatted.nameColor : 'inherit' }">
                        {{ element.name?.lines?.ru }}
                      </td>
                      <td class="value-cell" :style="{ color: element.formatted?.valueColor ? '#' + element.formatted.valueColor : 'inherit' }">
                        {{ formatInfoBlockValue(element) }}
                      </td>
                    </tr>
                    <tr v-else-if="element.type === 'text' && element.text?.lines?.ru">
                      <td colspan="2" class="full-width-cell">{{ element.text.lines.ru }}</td>
                    </tr>
                  </template>
                </tbody>
              </table>
              <hr
                v-if="index < itemDetails.infoBlocks.length - 1 && block.elements && block.elements.length > 0 && block.elements.some(el => el.type !== 'usage')"
                class="details-separator" />
            </template>
          </template>
        </div>
        <div v-show="!isWeaponModule || weaponModuleTab === 'auction'" class="auction-column">
          <div class="auction-header">
            <h3>Аукцион (RU)</h3>
            <div class="auction-toggles">
              <label class="show-price-toggle">
                <input type="checkbox" v-model="showNoBuyout" />
                <span class="custom-checkmark"></span>
                Показать без выкупа
              </label>
              <label class="show-price-toggle">
                <input type="checkbox" v-model="showCurrentPrice" />
                <span class="custom-checkmark"></span>
                Показать текущую цену
              </label>
            </div>
          </div>

          <div v-if="isArtifact && !isAuctionLoading && auctionLots.length > 0" class="artifact-filters">
            <div class="artifact-filter-row">
              <span class="artifact-filter-label">Тир</span>
              <div class="artifact-quality-pills">
                <button
                  v-for="(qInfo, qKey) in artifactQualityMap"
                  :key="`q-lot-${qKey}`"
                  type="button"
                  :class="['artifact-pill', { active: selectedQualities.has(Number(qKey)), empty: !qualityCounts[Number(qKey)] }]"
                  :style="selectedQualities.has(Number(qKey))
                    ? { backgroundColor: qInfo.color, borderColor: qInfo.color, color: '#0b0d11' }
                    : { '--pill-color': qInfo.color }"
                  @click="toggleLotQuality(Number(qKey))"
                >
                  <span class="artifact-pill-dot" :style="{ backgroundColor: selectedQualities.has(Number(qKey)) ? '#0b0d11' : qInfo.color }"></span>
                  {{ qInfo.name }}
                  <span class="artifact-pill-count">{{ qualityCounts[Number(qKey)] || 0 }}</span>
                </button>
                <button
                  v-if="selectedQualities.size > 0"
                  type="button"
                  class="artifact-pill reset"
                  @click="selectedQualities.clear()"
                >
                  Сбросить
                </button>
              </div>
            </div>
            <div class="artifact-filter-row">
              <span class="artifact-filter-label">Заточка</span>
              <div class="artifact-ptn-controls" ref="ptnDropdownsRef">
                <div class="artifact-dropdown">
                  <button
                    type="button"
                    class="artifact-dropdown-trigger"
                    :class="{ open: openPtnDropdown === 'min' }"
                    aria-label="Минимальная заточка"
                    @click.stop="openPtnDropdown = openPtnDropdown === 'min' ? null : 'min'"
                  >
                    <span>{{ formatPtn(ptnMin) }}</span>
                    <svg class="artifact-dropdown-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                  </button>
                  <div v-if="openPtnDropdown === 'min'" class="artifact-dropdown-menu" role="listbox">
                    <button
                      v-for="lvl in 16"
                      :key="`ptn-min-${lvl - 1}`"
                      type="button"
                      role="option"
                      :aria-selected="ptnMin === lvl - 1"
                      :class="['artifact-dropdown-option', { active: ptnMin === lvl - 1 }]"
                      @click="ptnMin = lvl - 1; openPtnDropdown = null"
                    >
                      {{ lvl - 1 === 0 ? '0' : `+${lvl - 1}` }}
                    </button>
                  </div>
                </div>
                <span class="artifact-ptn-sep">—</span>
                <div class="artifact-dropdown">
                  <button
                    type="button"
                    class="artifact-dropdown-trigger"
                    :class="{ open: openPtnDropdown === 'max' }"
                    aria-label="Максимальная заточка"
                    @click.stop="openPtnDropdown = openPtnDropdown === 'max' ? null : 'max'"
                  >
                    <span>{{ formatPtn(ptnMax) }}</span>
                    <svg class="artifact-dropdown-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                  </button>
                  <div v-if="openPtnDropdown === 'max'" class="artifact-dropdown-menu" role="listbox">
                    <button
                      v-for="lvl in 16"
                      :key="`ptn-max-${lvl - 1}`"
                      type="button"
                      role="option"
                      :aria-selected="ptnMax === lvl - 1"
                      :class="['artifact-dropdown-option', { active: ptnMax === lvl - 1 }]"
                      @click="ptnMax = lvl - 1; openPtnDropdown = null"
                    >
                      {{ lvl - 1 === 0 ? '0' : `+${lvl - 1}` }}
                    </button>
                  </div>
                </div>
                <div class="artifact-ptn-presets">
                  <button
                    v-for="preset in ptnPresets"
                    :key="preset.label"
                    type="button"
                    :class="['artifact-preset-btn', { active: ptnMin === preset.min && ptnMax === preset.max }]"
                    @click="setPtnRange(preset.min, preset.max); openPtnDropdown = null"
                  >
                    {{ preset.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-if="isWeaponModule && !isAuctionLoading && auctionLots.length > 0" class="artifact-filters module-filters">
            <div v-if="selectedModuleQualities.size > 0 || selectedModuleAttrs.size > 0 || moduleAttrSearch.trim()" class="module-active-filters-bar">
              <span class="artifact-filter-label">Активно</span>
              <div class="artifact-quality-pills">
                <button
                  v-for="q in Array.from(selectedModuleQualities)"
                  :key="`act-q-${q}`"
                  type="button"
                  class="active-filter-chip"
                  :style="getQualityBadgeStyle(q)"
                  @click="toggleModuleQuality(q)"
                >
                  {{ getQualityInfo(q).name }}
                  <span class="chip-close">&times;</span>
                </button>
                <button
                  v-for="chip in activeModuleAttrChips"
                  :key="`act-a-${chip.id}`"
                  type="button"
                  :class="['active-filter-chip', `chip-${chip.slot}`]"
                  @click="toggleModuleAttr(chip.id)"
                >
                  <span class="chip-slot-tag">{{ chip.slotLabel }}</span>
                  {{ chip.label }}
                  <span class="chip-close">&times;</span>
                </button>
                <button
                  v-if="moduleAttrSearch.trim()"
                  type="button"
                  class="active-filter-chip chip-search"
                  @click="moduleAttrSearch = ''"
                >
                  Поиск: «{{ moduleAttrSearch.trim() }}»
                  <span class="chip-close">&times;</span>
                </button>
                <button
                  type="button"
                  class="artifact-pill reset"
                  @click="resetAllModuleFilters"
                >
                  Сбросить всё
                </button>
              </div>
            </div>
            <div class="artifact-filter-row">
              <span class="artifact-filter-label">Поиск</span>
              <div class="module-attr-filter-bar">
                <div class="module-attr-search-wrap">
                  <input
                    v-model="moduleAttrSearch"
                    type="text"
                    class="module-attr-search"
                    placeholder="Поиск свойства (напр. снайпер подв · Enter — выбрать)..."
                    aria-label="Поиск по свойствам модуля"
                    @keydown.enter.prevent="commitModuleSearchOnEnter"
                  />
                  <button
                    v-if="moduleAttrSearch"
                    type="button"
                    class="module-attr-clear"
                    @click="moduleAttrSearch = ''"
                    aria-label="Очистить"
                  >&times;</button>
                </div>
                <button
                  v-if="selectedModuleAttrs.size > 0"
                  type="button"
                  class="artifact-pill reset"
                  @click="selectedModuleAttrs.clear()"
                >
                  Сбросить свойства ({{ selectedModuleAttrs.size }})
                </button>
              </div>
            </div>
            <div class="artifact-filter-row">
              <span class="artifact-filter-label">Качество</span>
              <div class="artifact-quality-pills">
                <button
                  v-for="(qInfo, qKey) in artifactQualityMap"
                  :key="`qm-lot-${qKey}`"
                  type="button"
                  :class="['artifact-pill', { active: selectedModuleQualities.has(Number(qKey)), empty: !moduleQualityCounts[Number(qKey)] }]"
                  :style="selectedModuleQualities.has(Number(qKey))
                    ? { backgroundColor: qInfo.color, borderColor: qInfo.color, color: '#0b0d11' }
                    : { '--pill-color': qInfo.color }"
                  @click="toggleModuleQuality(Number(qKey))"
                >
                  <span class="artifact-pill-dot" :style="{ backgroundColor: selectedModuleQualities.has(Number(qKey)) ? '#0b0d11' : qInfo.color }"></span>
                  {{ qInfo.name }}
                  <span class="artifact-pill-count">{{ moduleQualityCounts[Number(qKey)] || 0 }}</span>
                </button>
                <button
                  v-if="selectedModuleQualities.size > 0"
                  type="button"
                  class="artifact-pill reset"
                  @click="selectedModuleQualities.clear()"
                >
                  Сбросить
                </button>
              </div>
            </div>
            <div v-if="allModuleMainAffixes.length > 0" class="artifact-filter-row">
              <span class="artifact-filter-label">Эффект ({{ allModuleMainAffixes.length }})</span>
              <div class="artifact-quality-pills">
                <button
                  v-for="aff in allModuleMainAffixes"
                  :key="`mod-aff-${aff.id}`"
                  type="button"
                  :class="['module-affix-pill', { active: selectedModuleAttrs.has(aff.id), 'search-hit': isAffixSearchHit(aff.id, aff.label), 'search-dim': moduleSearchTokens.length > 0 && !isAffixSearchHit(aff.id, aff.label) }]"
                  :title="aff.id"
                  @click="toggleModuleAttr(aff.id)"
                >
                  {{ aff.label }}
                  <span class="artifact-pill-count">{{ aff.count }}</span>
                </button>
              </div>
            </div>
            <div v-if="allModulePrefixes.length > 0" class="artifact-filter-row">
              <span class="artifact-filter-label">
                <button
                  type="button"
                  class="module-expand-btn module-expand-pos"
                  @click="showModulePrefixes = !showModulePrefixes"
                >
                  Префикс (+) {{ allModulePrefixes.length }}
                  <span v-if="prefixSearchHitCount > 0" class="module-expand-hit">· {{ prefixSearchHitCount }}</span>
                  {{ showModulePrefixes ? '▾' : '▸' }}
                </button>
              </span>
              <div v-if="showModulePrefixes" class="artifact-quality-pills">
                <button
                  v-for="aff in allModulePrefixes"
                  :key="`mod-pre-${aff.id}`"
                  type="button"
                  :class="['module-affix-pill', 'is-prefix', { active: selectedModuleAttrs.has(aff.id), 'search-hit': isAffixSearchHit(aff.id, aff.label, aff.statLabel), 'search-dim': moduleSearchTokens.length > 0 && !isAffixSearchHit(aff.id, aff.label, aff.statLabel) }]"
                  :title="`${aff.statLabel ? aff.statLabel + ' · ' : ''}${aff.id}`"
                  @click="toggleModuleAttr(aff.id)"
                >
                  {{ aff.label }}
                  <span v-if="aff.statLabel" class="module-pill-stat">{{ aff.statLabel }}</span>
                  <span class="artifact-pill-count">{{ aff.count }}</span>
                </button>
              </div>
            </div>
            <div v-if="allModuleSuffixes.length > 0" class="artifact-filter-row">
              <span class="artifact-filter-label">
                <button
                  type="button"
                  class="module-expand-btn module-expand-neg"
                  @click="showModuleSuffixes = !showModuleSuffixes"
                >
                  Суффикс (−) {{ allModuleSuffixes.length }}
                  <span v-if="suffixSearchHitCount > 0" class="module-expand-hit">· {{ suffixSearchHitCount }}</span>
                  {{ showModuleSuffixes ? '▾' : '▸' }}
                </button>
              </span>
              <div v-if="showModuleSuffixes" class="artifact-quality-pills">
                <button
                  v-for="aff in allModuleSuffixes"
                  :key="`mod-suf-${aff.id}`"
                  type="button"
                  :class="['module-affix-pill', 'is-suffix', { active: selectedModuleAttrs.has(aff.id), 'search-hit': isAffixSearchHit(aff.id, aff.label, aff.statLabel), 'search-dim': moduleSearchTokens.length > 0 && !isAffixSearchHit(aff.id, aff.label, aff.statLabel) }]"
                  :title="`${aff.statLabel ? aff.statLabel + ' · ' : ''}${aff.id}`"
                  @click="toggleModuleAttr(aff.id)"
                >
                  {{ aff.label }}
                  <span v-if="aff.statLabel" class="module-pill-stat">{{ aff.statLabel }}</span>
                  <span class="artifact-pill-count">{{ aff.count }}</span>
                </button>
              </div>
            </div>
          </div>

          <div v-if="isAuctionLoading" class="inline-loader auction-loading">
            <div class="inline-loader-row">
              <span class="inline-spinner"></span>
              <span>Загрузка лотов...</span>
            </div>
            <div class="skeleton-stack">
              <div class="skeleton-bar" style="width: 88%"></div>
              <div class="skeleton-bar" style="width: 68%"></div>
              <div class="skeleton-bar" style="width: 52%"></div>
            </div>
          </div>
          <div v-else-if="processedAndSortedAuctionData.length > 0" :class="['auction-table-container', { 'module-table-container': isWeaponModule }]">
            <table v-if="isWeaponModule" class="auction-table module-auction-table">
              <thead>
                <tr>
                  <th @click="sortBy('position')" class="sortable">
                    #
                    <span v-if="sortKey === 'position'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('quality')" class="sortable col-left">
                    Качество
                    <span v-if="sortKey === 'quality'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th class="col-left">Префикс (+)</th>
                  <th class="col-left">Суффикс (−)</th>
                  <th class="col-left">Основной эффект</th>
                  <th v-if="showCurrentPrice" @click="sortBy('currentPrice')" class="sortable">
                    Текущая цена
                    <span v-if="sortKey === 'currentPrice'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('buyoutPrice')" class="sortable">
                    Цена выкупа
                    <span v-if="sortKey === 'buyoutPrice'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in visibleModuleDisplayRows"
                  :key="item.key"
                >
                  <td>{{ item.position }}</td>
                  <td class="col-left module-quality-cell">
                    <div class="module-quality-head">
                      <span
                        class="artifact-tier-badge"
                        :style="item.qualityStyle"
                      >
                        {{ item.qualityName }}
                      </span>
                      <button
                        v-if="item.fullName"
                        type="button"
                        :class="['module-copy-btn', { copied: copiedLotKey === item.key }]"
                        :title="`Скопировать название для поиска: ${item.fullName}`"
                        @click.stop="copyModuleName(item.key, item.fullName)"
                      >
                        <svg v-if="copiedLotKey !== item.key" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                        <svg v-else width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                      </button>
                    </div>
                    <div
                      v-if="item.luck"
                      class="module-luck-meter"
                      :title="item.luck.tooltip"
                    >
                      <div class="module-luck-track">
                        <div
                          class="module-luck-fill"
                          :style="{ width: `${item.luck.pct}%`, backgroundColor: item.luck.color }"
                        ></div>
                      </div>
                      <span class="module-luck-label" :style="{ color: item.luck.color }">
                        {{ item.luck.pct }}% · {{ item.luck.label }}
                      </span>
                    </div>
                    <div class="module-time-under" title="Оставшееся время">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                      </svg>
                      <span>{{ formatRemainingTime(item.endTime, nowTick) }}</span>
                    </div>
                  </td>
                  <td
                    v-for="slot in item.slots"
                    :key="slot.key"
                    class="col-left module-slot-cell"
                  >
                    <div
                      v-if="slot.data"
                      class="module-slot-block"
                      :title="slot.data.tooltip"
                    >
                      <div class="module-slot-head">
                        <span
                          :class="['module-attr-chip', { 'is-main': slot.isMain, 'is-search-hit': slot.data.isSearchHit }]"
                          :style="slot.data.badgeStyle"
                        >
                          {{ slot.data.name }}
                        </span>
                        <span
                          v-if="slot.data.pctText"
                          class="module-roll-val"
                          :style="{ color: slot.data.color }"
                        >
                          {{ slot.data.pctText }}
                        </span>
                      </div>
                      <div
                        v-if="slot.data.luckPct !== null"
                        class="module-slot-luck-track"
                        :title="`Ролл внутри тира: ${slot.data.luckPct}%`"
                      >
                        <div
                          class="module-slot-luck-fill"
                          :style="{ width: `${slot.data.luckPct}%`, backgroundColor: slot.data.color }"
                        ></div>
                      </div>
                      <div
                        v-for="(st, sIdx) in slot.data.stats"
                        :key="`${slot.key}-st-${sIdx}`"
                        :class="['module-stat-line', st.isGood ? 'stat-good' : 'stat-bad']"
                      >
                        <span>{{ st.label }}</span>
                        <span class="module-stat-val">{{ st.formatted }}</span>
                      </div>
                    </div>
                    <span v-else class="module-attrs-empty">—</span>
                  </td>
                  <td v-if="showCurrentPrice">{{ formatPrice(item.currentPrice) }}</td>
                  <td class="module-price-cell">{{ formatPrice(item.buyoutPrice) }}</td>
                </tr>
              </tbody>
            </table>
            <table v-else-if="isArtifact" class="auction-table artifact-auction-table">
              <thead>
                <tr>
                  <th @click="sortBy('position')" class="sortable">
                    #
                    <span v-if="sortKey === 'position'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('quality')" class="sortable col-left">
                    Тир
                    <span v-if="sortKey === 'quality'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('ptn')" class="sortable col-center">
                    Заточка
                    <span v-if="sortKey === 'ptn'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th v-if="showCurrentPrice" @click="sortBy('currentPrice')" class="sortable">
                    Текущая цена
                    <span v-if="sortKey === 'currentPrice'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('buyoutPrice')" class="sortable">
                    Цена выкупа
                    <span v-if="sortKey === 'buyoutPrice'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('remainingTime')" class="sortable">
                    Оставшееся время
                    <span v-if="sortKey === 'remainingTime'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(row, idx) in processedAndSortedAuctionData"
                  :key="getLotRowKey(row, idx)"
                  :class="getPriceTierClass(row.pricePerUnit)"
                >
                  <td>{{ row.position }}</td>
                  <td class="col-left">
                    <span
                      v-if="!row.isGroup"
                      class="artifact-tier-badge"
                      :style="getQualityBadgeStyle(row.additional?.qlt)"
                    >
                      {{ getQualityInfo(row.additional?.qlt).name }}
                    </span>
                  </td>
                  <td class="col-center">
                    <span
                      v-if="!row.isGroup"
                      :class="['artifact-ptn-badge', getPtnClass(row.additional?.ptn)]"
                    >
                      {{ formatPtn(row.additional?.ptn) }}
                    </span>
                  </td>
                  <td v-if="showCurrentPrice">{{ !row.isGroup ? formatPrice(row.currentPrice ?? row.startPrice) : '—' }}</td>
                  <td>{{ formatPrice(row.buyoutPrice) }}</td>
                  <td>{{ row.remainingTime }}</td>
                </tr>
              </tbody>
            </table>
            <table v-else class="auction-table">
              <thead>
                <tr>
                  <th @click="sortBy('position')" class="sortable">
                    #
                    <span v-if="sortKey === 'position'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('amount')" class="sortable">
                    Кол-во
                    <span v-if="sortKey === 'amount'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('pricePerUnit')" class="sortable">
                    Цена за 1 шт.
                    <span v-if="sortKey === 'pricePerUnit'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th v-if="showCurrentPrice" @click="sortBy('currentPrice')" class="sortable">
                    Текущая цена
                    <span v-if="sortKey === 'currentPrice'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('buyoutPrice')" class="sortable">
                    Цена выкупа
                    <span v-if="sortKey === 'buyoutPrice'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                  <th @click="sortBy('remainingTime')" class="sortable">
                    Оставшееся время
                    <span v-if="sortKey === 'remainingTime'">{{ sortDirection === 'asc' ? '▲' : '▼' }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <template v-for="(row, idx) in processedAndSortedAuctionData" :key="getLotRowKey(row, idx)">
                   <tr v-if="row.isGroup" class="group-header" @click="toggleGroup(row.groupId)" :class="getPriceTierClass(row.pricePerUnit)">
                      <td>{{ row.position }}</td>
                      <td>{{ row.amount }} ({{ row.count }} лотов)</td>
                      <td>{{ formatPricePerUnit(row.buyoutPrice, row.amount) }}</td>
                      <td v-if="showCurrentPrice">—</td>
                      <td>{{ formatPrice(row.buyoutPrice) }}</td>
                      <td>{{ row.remainingTime }}</td>
                    </tr>
                    <tr v-else :class="getPriceTierClass(row.pricePerUnit)">
                      <td>{{ row.position }}</td>
                      <td>{{ row.amount }}</td>
                      <td>{{ formatPricePerUnit(row.buyoutPrice, row.amount) }}</td>
                      <td v-if="showCurrentPrice">{{ formatPrice(row.currentPrice ?? row.startPrice) }}</td>
                      <td>{{ formatPrice(row.buyoutPrice) }}</td>
                      <td>{{ row.remainingTime }}</td>
                    </tr>
                  <template v-if="row.isGroup && expandedGroupIds.has(row.groupId)">
                     <tr v-for="(lot, lotIdx) in row.lots" :key="getLotRowKey(lot, lotIdx)" class="grouped-lot" :class="getPriceTierClass(lot.pricePerUnit)">
                      <td></td>
                      <td>{{ lot.amount }}</td>
                      <td>{{ formatPricePerUnit(lot.buyoutPrice, lot.amount) }}</td>
                      <td v-if="showCurrentPrice">{{ formatPrice(lot.currentPrice ?? lot.startPrice) }}</td>
                      <td>{{ formatPrice(lot.buyoutPrice) }}</td>
                      <td>{{ lot.remainingTime }}</td>
                    </tr>
                  </template>
                </template>
              </tbody>
            </table>
          </div>
          <div v-else class="auction-empty">
            {{ (isArtifact || isWeaponModule) && auctionLots.length > 0 ? 'Нет лотов по выбранным фильтрам.' : 'Нет лотов на аукционе.' }}
          </div>
          <div
            v-if="isWeaponModule && !isAuctionLoading && processedAndSortedAuctionData.length > visibleModuleLimit"
            class="module-pagination-bar"
          >
            <span class="module-pagination-info">
              Показано {{ visibleModuleDisplayRows.length }} из {{ processedAndSortedAuctionData.length }} лотов
            </span>
            <div class="module-pagination-actions">
              <button
                type="button"
                class="module-page-btn"
                @click="visibleModuleLimit += 100"
              >
                Показать ещё 100
              </button>
              <button
                type="button"
                class="module-page-btn secondary"
                @click="visibleModuleLimit = processedAndSortedAuctionData.length"
              >
                Показать все ({{ processedAndSortedAuctionData.length }})
              </button>
            </div>
          </div>
        </div>
      </div>

      <ModuleSalesStats
        v-if="viewMode === 'full' && currentItemId && isWeaponModule"
        v-show="weaponModuleTab === 'auction' || weaponModuleTab === 'valuation'"
        :mode="weaponModuleTab === 'valuation' ? 'valuation' : 'analytics'"
        :item-id="currentItemId"
        region="ru"
        :selected-qualities="Array.from(selectedModuleQualities)"
        :selected-attrs="selectedModuleAttrs"
        :search-query="debouncedModuleSearch"
        :quality-names="artifactQualityMap"
        :get-attr-label="formatModuleAttrLabel"
        :get-stat-label="getModuleAttrStatLabel"
        :get-attr-stats="getModuleNumericStats"
        :get-quality-pct="estimateModuleQualityPct"
        :get-stats-from-pct="getModuleStatsFromPct"
        :prefix-options="modulePrefixOptions"
        :suffix-options="moduleSuffixOptions"
        :main-options="moduleMainOptions"
        :quality-ranges="MODULE_QUALITY_PCT_RANGES"
        :filtered-auction-lots="filteredBaseLots"
        :all-auction-lots="auctionLots"
        @toggle-attr="toggleModuleAttr"
      />

      <div v-if="viewMode === 'full' && currentItemId && !isWeaponModule" class="analytics-stack">
        <PriceChart ref="priceChartRef" :item-id="currentItemId" region="ru" :category="itemCategory" :is-artifact="isArtifact"
          @history-updated="handleHistoryUpdated" />
        <SalesHeatmap
          :entries="salesHistoryEntries"
          :can-load-more="salesHistoryMeta.canLoadMore"
          :is-loading="salesHistoryMeta.isLoading"
          @load-more="priceChartRef?.loadMoreHistory()"
        />
        <LotSizeRating
          :entries="salesHistoryEntries"
          :can-load-more="salesHistoryMeta.canLoadMore"
          :is-loading="salesHistoryMeta.isLoading"
          @load-more="priceChartRef?.loadMoreHistory()"
        />
      </div>

      <div class="recipes-and-usage-section">
        <div v-if="recipesProducingCurrentItem.length > 0" class="recipe-section-block">
          <h3>{{ recipesProducingCurrentItem.length > 1 ? 'Рецепты создания' : 'Рецепт создания' }}</h3>
          <div v-if="recipesProducingCurrentItem.length > 1" class="recipe-variant-tabs">
            <button v-for="(recipe, index) in recipesProducingCurrentItem" :key="`tab-${index}`"
              @click="selectedRecipeTabIndex = index"
              :class="['tab-button', { active: selectedRecipeTabIndex === index }]">
              Вариант {{ index + 1 }}
            </button>
          </div>
          <div v-for="(recipe, recipeIdx) in recipesProducingCurrentItem" :key="`recipe-instance-${recipeIdx}`">
            <RecipeTree v-show="selectedRecipeTabIndex === recipeIdx || recipesProducingCurrentItem.length === 1"
              :root-item-id="currentItemId" :recipe="recipe" :target-output-quantity="desiredOutputQuantity"
              :items-by-id-map="itemsByIdMap" :all-recipes="allRecipes" :view-mode="viewMode"
              :owned-items-set="userManuallyOwnedItemsSet" :recipe-selections="userRecipeSelections"
              :total-energy="calculateTotalEnergyForRecipeHeader(recipe)"
              :total-yield="calculateTotalYieldForRecipe(recipe)" @view-item="navigateToAnotherItem"
              @recipe-selection-changed="handleRecipeSelectionUpdate"
              @material-state-changed="handleMaterialStateUpdate" @navigate-to-recipe-view="emitNavigateToRecipeView" />
          </div>
          <BillOfMaterials v-if="viewMode === 'recipeOnly' && currentItemId" :is-loading="isAnyBoMCalculating"
            :bom-result="actualBomResults.get(selectedRecipeTabIndex) || null"
            :owned-items-set="userManuallyOwnedItemsSet" :materials-market-data="materialsMarketData"
            :updating-prices="updatingPrices" @item-owned-toggle="handleBomItemOwnedToggle"
            @update-market-item="handleMarketItemUpdate" @view-item="navigateToAnotherItem"
            @auto-price-request="handleAutoPriceRequest" />

        </div>
        <div v-else-if="viewMode === 'recipeOnly'">
          <p>Для этого предмета нет известных рецептов крафта.</p>
        </div>

        <div v-if="usageInRecipes.length > 0 && viewMode === 'full'" class="usage-section-wrapper">
          <hr class="details-separator" />
          <div class="usage-section">
            <h3>Используется для крафтов:</h3>
            <div class="usage-list">
              <div v-for="usageItem in usageInRecipes" :key="usageItem.data" class="usage-item"
                @click="navigateToAnotherItem(usageItem.data, 'full')" role="button"
                :aria-label="`Открыть детали для ${usageItem.name.lines.ru}`" tabindex="0">
                <img :src="GITHUB_BASE_URL + usageItem.icon" :alt="usageItem.name.lines.ru" />
                <div :class="['usage-item-name', getItemColorClassById(extractIdFromPath(usageItem.data))]">
                  {{ usageItem.name.lines.ru }}
                  <span class="item-id-tag" @click.stop="copyId($event, extractIdFromPath(usageItem.data))">#{{
      extractIdFromPath(usageItem.data) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <QuickAuctionModal
      :visible="headerQuickAuctionVisible"
      :item-id="currentItemId"
      :item-summary="itemsByIdMap[currentItemId]"
      :desired-quantity="desiredOutputQuantity > 0 ? desiredOutputQuantity : 1"
      :read-only="true"
      @close="headerQuickAuctionVisible = false"
      @apply-price="handleHeaderApplyPrice"
      @view-item="navigateToAnotherItem($event, 'full')"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, defineProps, defineEmits, reactive, onMounted, onBeforeUnmount } from 'vue';
import { fetchItemDetails, fetchAuctionLots, GITHUB_BASE_URL } from '../services/dataService';
import type { FullItemData, ItemSummary, Recipe, ItemsByIdMap, ViewMode, BillOfMaterialsResult, Perk, AuctionLot, AuctionDataRow, MaterialsMarketData, MarketItem, InfoElement, AuctionLotGroup } from '../types/stalcraft';
import LoadingSpinner from './LoadingSpinner.vue';
import PriceChart from './PriceChart.vue';
import SalesHeatmap from './SalesHeatmap.vue';
import LotSizeRating from './LotSizeRating.vue';
import ModuleSalesStats from './ModuleSalesStats.vue';
import RecipeTree from './RecipeTree.vue';
import BillOfMaterials from './BillOfMaterials.vue';
import QuickAuctionModal from './QuickAuctionModal.vue';

const props = defineProps<{
  itemPath: string;
  itemsByIdMap: ItemsByIdMap;
  allRecipes: Recipe[];
  allPerks: Perk[];
  viewMode: ViewMode;
  initialQuantity: number;
  materialsMarketData: MaterialsMarketData;
}>();

const emit = defineEmits<{
  (e: 'viewItem', path: string, mode?: ViewMode, quantity?: number): void;
  (e: 'navigateToRecipeView', path: string, quantity: number): void;
  (e: 'updateMarketItem', itemId: string, data: Partial<MarketItem>): void;
}>();

const itemDetails = ref<FullItemData | null>(null);
const isLoadingDetails = ref<boolean>(true);
const auctionLots = ref<AuctionLot[]>([]);
const isAuctionLoading = ref(true);
const error = ref<string | null>(null);
const loadingMessage = ref<string>("Загрузка деталей предмета...");
const desiredOutputQuantity = ref<number>(1);
const timerId = ref<number | undefined>(undefined);

const userRecipeSelections = reactive(new Map<string, number>());
const userManuallyOwnedItemsSet = reactive(new Set<string>());
const actualBomResults = reactive(new Map<number, BillOfMaterialsResult>());
const isAnyBoMCalculating = ref(false);
const selectedRecipeTabIndex = ref(0);

const showCurrentPrice = ref(false);
const showNoBuyout = ref(false);
const sortKey = ref<string | null>('pricePerUnit');
const sortDirection = ref<'asc' | 'desc'>('asc');
const updatingPrices = ref(new Set<string>());
const expandedGroupIds = ref(new Set<string>());
const salesHistoryEntries = ref<import('../types/stalcraft').PriceHistoryEntry[]>([]);
const salesHistoryMeta = reactive({ canLoadMore: false, isLoading: false });
const priceChartRef = ref<{ loadMoreHistory: () => void } | null>(null);

const handleHistoryUpdated = (
  entries: import('../types/stalcraft').PriceHistoryEntry[],
  meta: { canLoadMore: boolean; isLoading: boolean }
) => {
  salesHistoryEntries.value = entries;
  salesHistoryMeta.canLoadMore = meta.canLoadMore;
  salesHistoryMeta.isLoading = meta.isLoading;
};

const currentItemId = computed(() => props.itemPath?.split('/').pop()?.replace('.json', '') || '');
const itemCategory = computed(() => {
  if (!props.itemPath) return null;
  const parts = props.itemPath.split('/');
  return parts.length > 2 ? parts[2] : null;
});
const isArtifact = computed(() => itemCategory.value === 'artefact');
const isWeaponModule = computed(() => currentItemId.value === '1pyq');

const MODULE_ATTR_NAMES: Record<string, string> = {
  // Prefixes (Add-ons)
  aim_switch_time_pre: 'Бдительный',
  hip_spread_pre: 'Устойчивый',
  spread_pre: 'Суммирующий',
  recoil_pre: 'Вертикальный',
  horizontal_recoil_pre: 'Горизонтальный',
  recoil_gain_pre: 'Плавный',
  draw_time_pre: 'Мгновенный',
  aiming_speed_modifier_pre: 'Фокусный',
  equipped_speed_modifier_pre: 'Подвижный',
  ergonomics_pre: 'Комфортный',
  shoot_factor_decrement_pre: 'Стабильный',
  wiggle_pre: 'Гармоничный',
  // Suffixes (Deviations)
  aim_switch_time_suf: 'Дрожащий',
  hip_spread_suf: 'Неустойчивый',
  spread_suf: 'Отрицающий',
  recoil_suf: 'Уходящий',
  horizontal_recoil_suf: 'Сдвигающий',
  recoil_gain_suf: 'Резкий',
  draw_time_suf: 'Инертный',
  aiming_speed_modifier_suf: 'Медлительный',
  equipped_speed_modifier_suf: 'Заторможенный',
  ergonomics_suf: 'Дискомфортный',
  shoot_factor_decrement_suf: 'Нестабильный',
  wiggle_suf: 'Люфтящий',
  // Single-stat concepts
  aim_switch_time_aff: 'Стрелок',
  hip_spread_aff: 'Проектор',
  spread_aff: 'Контролер',
  recoil_aff: 'Держатель',
  horizontal_recoil_aff: 'Фиксатор',
  recoil_gain_aff: 'Седатор',
  draw_time_aff: 'Экстрактор',
  aiming_speed_modifier_aff: 'Оператор',
  equipped_speed_modifier_aff: 'Слайдер',
  ergonomics_aff: 'Биостабилизатор',
  shoot_factor_decrement_aff: 'Гаситель',
  wiggle_aff: 'Вариатор',
  // Unique concepts (marksman/gyroscope/sledgehammer/berserk/inside/inside2/concentration/acceleration verified against live lots & game screenshots)
  marksman: '«Снайпер»',
  gyroscope: '«Регулятор»',
  sledgehammer: '«Перфоратор»',
  berserk: '«Агрессор»',
  inside: '«Компрессор»',
  inside2: '«Декомпрессор»',
  finish: '«Завершитель»',
  acceleration: '«Термос»',
  sadist: '«Палач»',
  concentration: '«Охотник»',
  equalizer_op: '«Губитель»',
  surge: '«Пробойник»',
};

const MODULE_STAT_LABELS: Record<string, string> = {
  aim_switch_time: 'Скорость прицеливания',
  aiming_speed_modifier: 'Скорость в прицеливании',
  draw_time: 'Скорость доставания',
  equipped_speed_modifier: 'Скорость',
  ergonomics: 'Эргономика оружия',
  hip_spread: 'Разброс от бедра',
  horizontal_recoil: 'Гориз. отдача',
  recoil_gain: 'Нарастание отдачи',
  recoil: 'Верт. отдача',
  shoot_factor_decrement: 'Стабилизация',
  spread: 'Разброс',
  wiggle: 'Покачивание',
};

// Exact quality % bounds fitted against 63 matched live API lots (max error <= 0.0054%).
const MODULE_QUALITY_PCT_RANGES: Record<number, [number, number]> = {
  0: [0.000, 18.722],
  1: [18.722, 40.248],
  2: [40.248, 64.585],
  3: [64.585, 91.725],
  4: [91.725, 121.678],
  5: [121.678, 154.432],
};

const estimateModuleQualityPct = (quality?: number, statsRandom?: number): number | null => {
  if (typeof statsRandom !== 'number') return null;
  const q = typeof quality === 'number' && MODULE_QUALITY_PCT_RANGES[quality] ? quality : 0;
  const [minPct, maxPct] = MODULE_QUALITY_PCT_RANGES[q];
  const clamped = Math.max(-2, Math.min(2, statsRandom));
  const t = (clamped + 2) / 4;
  return minPct + t * (maxPct - minPct);
};

const formatModuleAttrLabel = (definitionId?: string): string => {
  if (!definitionId) return '—';
  if (MODULE_ATTR_NAMES[definitionId]) return MODULE_ATTR_NAMES[definitionId];
  const baseId = definitionId.replace(/_(pre|suf|aff)$/, '');
  if (MODULE_STAT_LABELS[baseId]) return MODULE_STAT_LABELS[baseId];
  return baseId.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
};

const getModuleAttrStatLabel = (definitionId?: string): string => {
  if (!definitionId) return '';
  const baseId = definitionId.replace(/_(pre|suf|aff)$/, '');
  return MODULE_STAT_LABELS[baseId] || '';
};

const getModuleAttrSlotName = (attrType?: number): string => {
  if (attrType === 2) return 'Концепт (основной)';
  if (attrType === 1) return 'Отклонение (суффикс)';
  return 'Надстройка (префикс)';
};

const getModuleAttrTooltip = (attr: any): string => {
  const q = typeof attr.quality === 'number' ? attr.quality : 0;
  const est = estimateModuleQualityPct(q, attr.statsRandom);
  const statLabel = getModuleAttrStatLabel(attr.definitionId);
  const parts = [
    `${formatModuleAttrLabel(attr.definitionId)}${statLabel ? ` — ${statLabel}` : ''}`,
    `ID: ${attr.definitionId}`,
    `Слот: ${getModuleAttrSlotName(attr.type)}`,
    `Качество: ${getQualityInfo(q).name}`,
  ];
  if (est !== null) {
    parts.push(`Эффективность: ${est.toFixed(2).replace('.', ',')}% (statsRandom: ${attr.statsRandom.toFixed(4)})`);
  }
  return parts.join('\n');
};

const getModuleAttrBySlot = (attrs: any[] | undefined, slot: 'pre' | 'suf' | 'main'): any | null => {
  if (!Array.isArray(attrs)) return null;
  if (slot === 'main') return attrs.find(a => a.type === 2) || null;
  if (slot === 'suf') return attrs.find(a => a.type === 1) || null;
  return attrs.find(a => a.type === undefined || a.type === 0) || null;
};

const formatModuleRoll = (attr: any): string => {
  const est = estimateModuleQualityPct(attr?.quality, attr?.statsRandom);
  if (est === null) return '';
  return `${est.toFixed(2).replace('.', ',').replace(/,00$/, '')}%`;
};

interface ModuleStatDef {
  label: string;
  v0: number; // Value at 0% quality
  isGood: boolean;
  unit?: '%' | ''; // Default '%'
}

const MODULE_K_POS = 3.0 / 190.0; // Exact scaling per 1% quality for add-ons & concepts (79/19 at 200%)
const MODULE_K_NEG = 3.0 / 760.0; // Exact scaling per 1% quality for deviations (4/19 at 200%)

// Exact unrounded base values at 0% quality (multiples of 1/11).
const MODULE_STAT_DEFS: Record<string, ModuleStatDef[]> = {
  // Prefixes (Add-ons, positive)
  aim_switch_time_pre: [{ label: 'Ск. прицеливания', v0: 40 / 11, isGood: true }],
  hip_spread_pre: [{ label: 'Разброс от бедра', v0: -30 / 11, isGood: true }],
  spread_pre: [{ label: 'Разброс', v0: -30 / 11, isGood: true }],
  recoil_pre: [{ label: 'Верт. отдача', v0: -36 / 11, isGood: true }],
  horizontal_recoil_pre: [{ label: 'Гориз. отдача', v0: -36 / 11, isGood: true }],
  recoil_gain_pre: [{ label: 'Нараст. отдачи', v0: -48 / 11, isGood: true }],
  draw_time_pre: [{ label: 'Ск. доставания', v0: 40 / 11, isGood: true }],
  aiming_speed_modifier_pre: [{ label: 'Ск. в прицеле', v0: 16 / 11, isGood: true }],
  equipped_speed_modifier_pre: [{ label: 'Скорость', v0: 32 / 55, isGood: true }],
  ergonomics_pre: [{ label: 'Эргономика', v0: 48 / 11, isGood: true }],
  shoot_factor_decrement_pre: [{ label: 'Стабилизация', v0: 64 / 11, isGood: true }],
  wiggle_pre: [{ label: 'Покачивание', v0: -60 / 11, isGood: true }],
  // Suffixes (Deviations, negative)
  aim_switch_time_suf: [{ label: 'Ск. прицеливания', v0: -160 / 11, isGood: false }],
  hip_spread_suf: [{ label: 'Разброс от бедра', v0: 120 / 11, isGood: false }],
  spread_suf: [{ label: 'Разброс', v0: 120 / 11, isGood: false }],
  recoil_suf: [{ label: 'Верт. отдача', v0: 144 / 11, isGood: false }],
  horizontal_recoil_suf: [{ label: 'Гориз. отдача', v0: 144 / 11, isGood: false }],
  recoil_gain_suf: [{ label: 'Нараст. отдачи', v0: 192 / 11, isGood: false }],
  draw_time_suf: [{ label: 'Ск. доставания', v0: -160 / 11, isGood: false }],
  aiming_speed_modifier_suf: [{ label: 'Ск. в прицеле', v0: -64 / 11, isGood: false }],
  equipped_speed_modifier_suf: [{ label: 'Скорость', v0: -128 / 55, isGood: false }],
  ergonomics_suf: [{ label: 'Эргономика', v0: -192 / 11, isGood: false }],
  shoot_factor_decrement_suf: [{ label: 'Стабилизация', v0: -256 / 11, isGood: false }],
  wiggle_suf: [{ label: 'Покачивание', v0: 480 / 11, isGood: false }],
  // Single-stat concepts
  aim_switch_time_aff: [{ label: 'Ск. прицеливания', v0: 40 / 11, isGood: true }],
  hip_spread_aff: [{ label: 'Разброс от бедра', v0: -30 / 11, isGood: true }],
  spread_aff: [{ label: 'Разброс', v0: -30 / 11, isGood: true }],
  recoil_aff: [{ label: 'Верт. отдача', v0: -36 / 11, isGood: true }],
  horizontal_recoil_aff: [{ label: 'Гориз. отдача', v0: -36 / 11, isGood: true }],
  recoil_gain_aff: [{ label: 'Нараст. отдачи', v0: -48 / 11, isGood: true }],
  draw_time_aff: [{ label: 'Ск. доставания', v0: 40 / 11, isGood: true }],
  aiming_speed_modifier_aff: [{ label: 'Ск. в прицеле', v0: 16 / 11, isGood: true }],
  equipped_speed_modifier_aff: [{ label: 'Скорость', v0: 32 / 55, isGood: true }],
  ergonomics_aff: [{ label: 'Эргономика', v0: 48 / 11, isGood: true }],
  shoot_factor_decrement_aff: [{ label: 'Стабилизация', v0: 64 / 11, isGood: true }],
  wiggle_aff: [{ label: 'Покачивание', v0: -60 / 11, isGood: true }],
  // Unique concepts
  marksman: [
    { label: 'Урон по пластинам', v0: -200 / 11, isGood: false },
    { label: 'Урон в голову', v0: 27 / 22, isGood: true },
    { label: 'Урон по конечн.', v0: 51 / 11, isGood: true },
  ],
  gyroscope: [
    { label: 'Нараст. отдачи', v0: -200 / 11, isGood: true },
  ],
  sledgehammer: [
    { label: 'Урон по пластинам', v0: 200 / 11, isGood: true },
    { label: 'Лимит перегрева', v0: 9.0, isGood: true, unit: '' },
  ],
  berserk: [
    { label: 'Остан. действие', v0: 6.0, isGood: true },
    { label: 'Реген (15с / килл)', v0: 45 / 11, isGood: true },
  ],
  inside: [
    { label: 'Урон', v0: 27 / 22, isGood: true },
    { label: 'Урон вдали', v0: -27 / 22, isGood: false },
  ],
  inside2: [
    { label: 'Урон вдали', v0: 27 / 22, isGood: true },
    { label: 'Разброс от бедра', v0: 30 / 11, isGood: false },
  ],
  finish: [
    { label: 'Урон посл. 5 патр.', v0: 18 / 11, isGood: true },
  ],
  acceleration: [
    { label: 'Урон перв. 5 патр.', v0: 18 / 11, isGood: true },
  ],
  sadist: [
    { label: 'Урон по конечн.', v0: 85 / 11, isGood: true },
  ],
  concentration: [
    { label: 'Верт. отдача', v0: 30 / 11, isGood: false },
    { label: 'Гориз. отдача', v0: 30 / 11, isGood: false },
    { label: 'Урон за −1% HP', v0: 0.03, isGood: true },
  ],
  equalizer_op: [
    { label: 'Перезарядка (15с)', v0: -40 / 11, isGood: true },
    { label: 'Отдача (15с)', v0: -135 / 11, isGood: true },
    { label: 'Стойкость (15с)', v0: 100 / 11, isGood: true },
  ],
  surge: [
    { label: 'Скорость (15с / килл)', v0: 33.5 / 11, isGood: true },
  ],
};

const getModuleNumericStats = (attr: any): { label: string; value: number; isGood: boolean; unit: '%' | '' }[] => {
  if (!attr?.definitionId) return [];
  const defs = MODULE_STAT_DEFS[attr.definitionId];
  if (!defs) return [];
  const pct = estimateModuleQualityPct(attr.quality, attr.statsRandom);
  if (pct === null) return [];
  const isDeviation = attr.type === 1;
  const mult = isDeviation ? (1 - MODULE_K_NEG * pct) : (1 + MODULE_K_POS * pct);
  return defs.map(def => ({
    label: def.label,
    value: def.v0 * mult,
    isGood: def.isGood,
    unit: def.unit === '' ? '' : '%',
  }));
};

const getModuleStatsFromPct = (definitionId: string, attrType: number, pct: number): { label: string; formatted: string; isGood: boolean }[] => {
  const defs = MODULE_STAT_DEFS[definitionId];
  if (!defs) return [];
  const isDeviation = attrType === 1;
  const mult = isDeviation ? (1 - MODULE_K_NEG * pct) : (1 + MODULE_K_POS * pct);
  return defs.map(def => {
    const val = def.v0 * mult;
    const sign = val > 0 ? '+' : '';
    const unit = def.unit === '' ? '' : '%';
    const numStr = val.toFixed(2).replace('.', ',').replace(/,00$/, '').replace(/,(\d)0$/, ',$1');
    return {
      label: def.label,
      formatted: `${sign}${numStr}${unit}`,
      isGood: def.isGood,
    };
  });
};

const modulePrefixOptions = computed(() =>
  Object.keys(MODULE_STAT_DEFS)
    .filter(id => id.endsWith('_pre'))
    .map(id => ({ id, label: formatModuleAttrLabel(id), statLabel: getModuleAttrStatLabel(id) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ru'))
);

const moduleSuffixOptions = computed(() =>
  Object.keys(MODULE_STAT_DEFS)
    .filter(id => id.endsWith('_suf'))
    .map(id => ({ id, label: formatModuleAttrLabel(id), statLabel: getModuleAttrStatLabel(id) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ru'))
);

const moduleMainOptions = computed(() =>
  Object.keys(MODULE_STAT_DEFS)
    .filter(id => !id.endsWith('_pre') && !id.endsWith('_suf'))
    .map(id => ({ id, label: formatModuleAttrLabel(id), statLabel: getModuleAttrStatLabel(id) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ru'))
);

const getModuleActualStats = (attr: any): { label: string; formatted: string; isGood: boolean }[] => {
  return getModuleNumericStats(attr).map(st => {
    const sign = st.value > 0 ? '+' : '';
    const unit = st.unit === '' ? '' : '%';
    const numStr = st.value.toFixed(2).replace('.', ',').replace(/,00$/, '').replace(/,(\d)0$/, ',$1');
    return {
      label: st.label,
      formatted: `${sign}${numStr}${unit}`,
      isGood: st.isGood,
    };
  });
};

const weaponModuleTab = ref<'auction' | 'valuation' | 'info'>('auction');
const showModulePrefixes = ref(false);
const showModuleSuffixes = ref(false);
const selectedModuleQualities = reactive(new Set<number>());
const selectedModuleAttrs = reactive(new Set<string>());
const moduleAttrSearch = ref('');
const debouncedModuleSearch = ref('');
let moduleSearchDebounceTimer: ReturnType<typeof setTimeout> | undefined;
const visibleModuleLimit = ref(100);
const nowTick = ref(Date.now());
const copiedLotKey = ref<string | null>(null);
let copiedLotTimer: ReturnType<typeof setTimeout> | undefined;

const copyModuleName = async (key: string, fullName: string) => {
  if (!fullName) return;
  let copied = false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(fullName);
      copied = true;
    } catch {
      copied = fallbackCopyText(fullName);
    }
  } else {
    copied = fallbackCopyText(fullName);
  }
  if (copied) {
    copiedLotKey.value = key;
    if (copiedLotTimer) clearTimeout(copiedLotTimer);
    copiedLotTimer = setTimeout(() => {
      if (copiedLotKey.value === key) copiedLotKey.value = null;
    }, 1500);
  }
};

const getAttrLuckPct = (statsRandom?: number): number | null => {
  if (typeof statsRandom !== 'number') return null;
  const clamped = Math.max(-2, Math.min(2, statsRandom));
  return Math.round(((clamped + 2) / 4) * 100);
};

const getLuckMeta = (pct: number): { label: string; color: string } => {
  if (pct >= 85) return { label: 'Топ', color: '#f5c518' };
  if (pct >= 65) return { label: 'Хороший', color: '#4ade80' };
  if (pct >= 35) return { label: 'Средний', color: '#94a3b8' };
  return { label: 'Слабый', color: '#f87171' };
};

const buildModuleSlotData = (attr: any) => {
  if (!attr) return null;
  const q = typeof attr.quality === 'number' ? attr.quality : 0;
  const qInfo = getQualityInfo(q);
  const luckPct = getAttrLuckPct(attr.statsRandom);
  const id = attr.definitionId || '';
  const name = formatModuleAttrLabel(id);
  const statLabel = getModuleAttrStatLabel(id);
  return {
    id,
    name,
    statLabel,
    isSearchHit: isAffixSearchHitWithTokens(debouncedModuleSearchTokens.value, id, name, statLabel),
    pctText: typeof attr.statsRandom === 'number' ? formatModuleRoll(attr) : '',
    color: qInfo.color,
    badgeStyle: getQualityBadgeStyle(q),
    tooltip: getModuleAttrTooltip(attr),
    luckPct,
    stats: getModuleActualStats(attr),
  };
};

const visibleModuleDisplayRows = computed(() => {
  if (!isWeaponModule.value) return [];
  const slice = processedAndSortedAuctionData.value.slice(0, visibleModuleLimit.value);
  return slice.map((row, idx) => {
    if (row.isGroup) {
      return {
        key: getLotRowKey(row, idx),
        position: row.position,
        qualityName: '',
        qualityStyle: {},
        fullName: '',
        luck: null,
        slots: [],
        currentPrice: null,
        buyoutPrice: row.buyoutPrice,
        endTime: row.endTime,
      };
    }
    const q = typeof row.additional?.qlt === 'number' ? row.additional.qlt : 0;
    const pre = getModuleAttrBySlot(row.additional?.attributes, 'pre');
    const suf = getModuleAttrBySlot(row.additional?.attributes, 'suf');
    const main = getModuleAttrBySlot(row.additional?.attributes, 'main');
    const preData = buildModuleSlotData(pre);
    const sufData = buildModuleSlotData(suf);
    const mainData = buildModuleSlotData(main);
    const fullName = [preData?.name, sufData?.name, mainData?.name].filter(Boolean).join(' ');
    const luckVals = [preData?.luckPct, sufData?.luckPct, mainData?.luckPct].filter((v): v is number => v !== null);
    let luck: { pct: number; label: string; color: string; tooltip: string } | null = null;
    if (luckVals.length > 0) {
      const avg = Math.round(luckVals.reduce((s, v) => s + v, 0) / luckVals.length);
      const meta = getLuckMeta(avg);
      luck = {
        pct: avg,
        label: meta.label,
        color: meta.color,
        tooltip: `Средняя удача ролла внутри тиров: ${avg}% (${meta.label})\nПрефикс: ${preData?.luckPct ?? '—'}% · Суффикс: ${sufData?.luckPct ?? '—'}% · Основной: ${mainData?.luckPct ?? '—'}%`,
      };
    }
    return {
      key: getLotRowKey(row, idx),
      position: row.position,
      qualityName: getQualityInfo(q).name,
      qualityStyle: getQualityBadgeStyle(q),
      fullName,
      luck,
      slots: [
        { key: 'pre', isMain: false, data: preData },
        { key: 'suf', isMain: false, data: sufData },
        { key: 'main', isMain: true, data: mainData },
      ],
      currentPrice: row.currentPrice ?? row.startPrice,
      buyoutPrice: row.buyoutPrice,
      endTime: row.endTime,
    };
  });
});

watch(
  [() => selectedModuleQualities.size, () => selectedModuleAttrs.size, debouncedModuleSearch, showNoBuyout, sortKey, sortDirection],
  () => {
    visibleModuleLimit.value = 100;
  }
);

watch(moduleAttrSearch, (val) => {
  if (moduleSearchDebounceTimer) clearTimeout(moduleSearchDebounceTimer);
  if (!val.trim()) {
    debouncedModuleSearch.value = '';
    return;
  }
  moduleSearchDebounceTimer = setTimeout(() => {
    debouncedModuleSearch.value = val;
  }, 160);
});

const commitModuleSearchOnEnter = () => {
  const tokens = moduleSearchTokens.value;
  if (tokens.length === 0) return;

  const allAffixes: { id: string; label: string; statLabel: string; count: number; slot: 'main' | 'pre' | 'suf' }[] = [
    ...allModuleMainAffixes.value.map(a => ({ id: a.id, label: a.label, statLabel: '', count: a.count, slot: 'main' as const })),
    ...allModulePrefixes.value.map(a => ({ id: a.id, label: a.label, statLabel: a.statLabel, count: a.count, slot: 'pre' as const })),
    ...allModuleSuffixes.value.map(a => ({ id: a.id, label: a.label, statLabel: a.statLabel, count: a.count, slot: 'suf' as const })),
  ];

  let activatedAny = false;
  for (const tok of tokens) {
    const hits = allAffixes.filter(a => {
      const lbl = a.label.toLowerCase().replace(/[«»"']/g, '');
      const st = a.statLabel.toLowerCase();
      return lbl.includes(tok) || st.includes(tok) || a.id.toLowerCase().includes(tok);
    });
    if (hits.length === 0) continue;

    // Prefer exact label match, then label prefix match, then highest lot count
    const exact = hits.find(a => a.label.toLowerCase().replace(/[«»"']/g, '') === tok);
    const chosen = exact
      || hits.filter(a => a.label.toLowerCase().replace(/[«»"']/g, '').startsWith(tok)).sort((a, b) => b.count - a.count)[0]
      || hits.sort((a, b) => b.count - a.count)[0];

    if (chosen) {
      selectedModuleAttrs.add(chosen.id);
      if (chosen.slot === 'pre') showModulePrefixes.value = true;
      if (chosen.slot === 'suf') showModuleSuffixes.value = true;
      activatedAny = true;
    }
  }

  if (activatedAny) {
    if (moduleSearchDebounceTimer) clearTimeout(moduleSearchDebounceTimer);
    moduleAttrSearch.value = '';
    debouncedModuleSearch.value = '';
    visibleModuleLimit.value = 100;
  }
};

const toggleModuleQuality = (q: number) => {
  if (selectedModuleQualities.has(q)) selectedModuleQualities.delete(q);
  else selectedModuleQualities.add(q);
};

const toggleModuleAttr = (id: string, slot?: 'pre' | 'suf' | 'main') => {
  if (selectedModuleAttrs.has(id)) {
    selectedModuleAttrs.delete(id);
  } else {
    selectedModuleAttrs.add(id);
    if (slot === 'pre') showModulePrefixes.value = true;
    else if (slot === 'suf') showModuleSuffixes.value = true;
    else if (id.endsWith('_pre')) showModulePrefixes.value = true;
    else if (id.endsWith('_suf')) showModuleSuffixes.value = true;
  }
};

const resetAllModuleFilters = () => {
  selectedModuleQualities.clear();
  selectedModuleAttrs.clear();
  if (moduleSearchDebounceTimer) clearTimeout(moduleSearchDebounceTimer);
  moduleAttrSearch.value = '';
  debouncedModuleSearch.value = '';
};

const activeModuleAttrChips = computed(() => {
  return Array.from(selectedModuleAttrs).map(id => {
    const slot = id.endsWith('_pre') ? 'pre' : id.endsWith('_suf') ? 'suf' : 'main';
    const slotLabel = slot === 'pre' ? 'Преф+' : slot === 'suf' ? 'Суфф−' : 'Эффект';
    return { id, label: formatModuleAttrLabel(id), slot, slotLabel };
  });
});

const tokenizeModuleSearch = (rawQuery: string): string[] => {
  const cleaned = rawQuery.trim().toLowerCase().replace(/[«»"'.,;:()]/g, ' ');
  return cleaned.split(/\s+/).filter(Boolean);
};

const moduleSearchTokens = computed(() => tokenizeModuleSearch(moduleAttrSearch.value));
const debouncedModuleSearchTokens = computed(() => tokenizeModuleSearch(debouncedModuleSearch.value));

const isAffixSearchHitWithTokens = (tokens: string[], id?: string, label?: string, statLabel?: string): boolean => {
  if (tokens.length === 0) return false;
  const hay = [
    (id || '').toLowerCase(),
    (label || '').toLowerCase().replace(/[«»"']/g, ''),
    (statLabel || '').toLowerCase(),
  ].join(' ');
  return tokens.some(tok => hay.includes(tok));
};

const isAffixSearchHit = (id?: string, label?: string, statLabel?: string): boolean =>
  isAffixSearchHitWithTokens(moduleSearchTokens.value, id, label, statLabel);

const prefixSearchHitCount = computed(() =>
  moduleSearchTokens.value.length === 0
    ? 0
    : allModulePrefixes.value.filter(a => isAffixSearchHit(a.id, a.label, a.statLabel)).length
);

const suffixSearchHitCount = computed(() =>
  moduleSearchTokens.value.length === 0
    ? 0
    : allModuleSuffixes.value.filter(a => isAffixSearchHit(a.id, a.label, a.statLabel)).length
);

watch(moduleSearchTokens, (tokens) => {
  if (tokens.length === 0) return;
  if (allModulePrefixes.value.some(a => isAffixSearchHit(a.id, a.label, a.statLabel))) {
    showModulePrefixes.value = true;
  }
  if (allModuleSuffixes.value.some(a => isAffixSearchHit(a.id, a.label, a.statLabel))) {
    showModuleSuffixes.value = true;
  }
});

const matchesModuleSearch = (attrs: any[], q: number, rawQuery: string): boolean => {
  const tokens = tokenizeModuleSearch(rawQuery);
  if (tokens.length === 0) return true;
  const qName = (artifactQualityMap[q]?.name || '').toLowerCase();
  const haystackParts = [qName];
  for (const a of attrs) {
    if (!a?.definitionId) continue;
    haystackParts.push(
      a.definitionId.toLowerCase(),
      formatModuleAttrLabel(a.definitionId).toLowerCase().replace(/[«»"']/g, ''),
      getModuleAttrStatLabel(a.definitionId).toLowerCase()
    );
  }
  const haystack = haystackParts.join(' ');
  return tokens.every(tok => haystack.includes(tok));
};

const moduleQualityCounts = computed<Record<number, number>>(() => {
  const counts: Record<number, number> = {};
  if (!isWeaponModule.value) return counts;
  const search = debouncedModuleSearch.value;
  for (const lot of auctionLots.value) {
    if (!showNoBuyout.value && (lot.buyoutPrice == null || lot.buyoutPrice <= 0)) continue;
    const attrs: any[] = Array.isArray(lot.additional?.attributes) ? lot.additional.attributes : [];
    if (selectedModuleAttrs.size > 0) {
      const hasAll = Array.from(selectedModuleAttrs).every(id => attrs.some(a => a.definitionId === id));
      if (!hasAll) continue;
    }
    const q = typeof lot.additional?.qlt === 'number' ? lot.additional.qlt : 0;
    if (search.trim() && !matchesModuleSearch(attrs, q, search)) continue;
    counts[q] = (counts[q] || 0) + 1;
  }
  return counts;
});

const allModuleMainAffixes = computed(() => {
  if (!isWeaponModule.value) return [];
  const counts = new Map<string, number>();
  for (const lot of auctionLots.value) {
    if (!showNoBuyout.value && (lot.buyoutPrice == null || lot.buyoutPrice <= 0)) continue;
    const q = typeof lot.additional?.qlt === 'number' ? lot.additional.qlt : 0;
    if (selectedModuleQualities.size > 0 && !selectedModuleQualities.has(q)) continue;
    const attrs: any[] = Array.isArray(lot.additional?.attributes) ? lot.additional.attributes : [];
    for (const a of attrs) {
      if (a.type === 2 && a.definitionId) {
        counts.set(a.definitionId, (counts.get(a.definitionId) || 0) + 1);
      }
    }
  }
  return Array.from(counts.entries())
    .map(([id, count]) => ({ id, label: formatModuleAttrLabel(id), count }))
    .sort((a, b) => b.count - a.count);
});

const allModulePrefixes = computed(() => {
  if (!isWeaponModule.value) return [];
  const map = new Map<string, { id: string; label: string; statLabel: string; count: number }>();
  for (const lot of auctionLots.value) {
    if (!showNoBuyout.value && (lot.buyoutPrice == null || lot.buyoutPrice <= 0)) continue;
    const q = typeof lot.additional?.qlt === 'number' ? lot.additional.qlt : 0;
    if (selectedModuleQualities.size > 0 && !selectedModuleQualities.has(q)) continue;
    const attrs: any[] = Array.isArray(lot.additional?.attributes) ? lot.additional.attributes : [];
    for (const a of attrs) {
      if ((a.type === undefined || a.type === 0) && a.definitionId) {
        const existing = map.get(a.definitionId);
        if (existing) existing.count++;
        else {
          map.set(a.definitionId, {
            id: a.definitionId,
            label: formatModuleAttrLabel(a.definitionId),
            statLabel: getModuleAttrStatLabel(a.definitionId),
            count: 1,
          });
        }
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
});

const allModuleSuffixes = computed(() => {
  if (!isWeaponModule.value) return [];
  const map = new Map<string, { id: string; label: string; statLabel: string; count: number }>();
  for (const lot of auctionLots.value) {
    if (!showNoBuyout.value && (lot.buyoutPrice == null || lot.buyoutPrice <= 0)) continue;
    const q = typeof lot.additional?.qlt === 'number' ? lot.additional.qlt : 0;
    if (selectedModuleQualities.size > 0 && !selectedModuleQualities.has(q)) continue;
    const attrs: any[] = Array.isArray(lot.additional?.attributes) ? lot.additional.attributes : [];
    for (const a of attrs) {
      if (a.type === 1 && a.definitionId) {
        const existing = map.get(a.definitionId);
        if (existing) existing.count++;
        else {
          map.set(a.definitionId, {
            id: a.definitionId,
            label: formatModuleAttrLabel(a.definitionId),
            statLabel: getModuleAttrStatLabel(a.definitionId),
            count: 1,
          });
        }
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
});

const artifactQualityMap: Record<number, { name: string; color: string; className: string }> = {
  0: { name: 'Обычное', color: '#9e9e9e', className: 'color-quality-0' },
  1: { name: 'Необычное', color: '#66bb6a', className: 'color-quality-1' },
  2: { name: 'Особое', color: '#42a5f5', className: 'color-quality-2' },
  3: { name: 'Редкое', color: '#ab47bc', className: 'color-quality-3' },
  4: { name: 'Исключительное', color: '#ef5350', className: 'color-quality-4' },
  5: { name: 'Легендарное', color: '#ffa726', className: 'color-quality-5' },
};

const selectedQualities = reactive(new Set<number>());
const ptnMin = ref<number>(0);
const ptnMax = ref<number>(15);
const openPtnDropdown = ref<'min' | 'max' | null>(null);
const ptnDropdownsRef = ref<HTMLElement | null>(null);

const handlePtnOutsideClick = (event: MouseEvent) => {
  if (!openPtnDropdown.value) return;
  const target = event.target as Node;
  if (ptnDropdownsRef.value && !ptnDropdownsRef.value.contains(target)) {
    openPtnDropdown.value = null;
  }
};

const handlePtnEscape = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && openPtnDropdown.value) {
    openPtnDropdown.value = null;
  }
};

onMounted(() => {
  document.addEventListener('click', handlePtnOutsideClick);
  document.addEventListener('keydown', handlePtnEscape);
});

const ptnPresets = [
  { label: 'Все', min: 0, max: 15 },
  { label: '0', min: 0, max: 0 },
  { label: '+1–4', min: 1, max: 4 },
  { label: '+5–9', min: 5, max: 9 },
  { label: '+10–14', min: 10, max: 14 },
  { label: '+15', min: 15, max: 15 },
];

const setPtnRange = (min: number, max: number) => {
  ptnMin.value = min;
  ptnMax.value = max;
};

watch(ptnMin, (val) => {
  if (val > ptnMax.value) ptnMax.value = val;
});

watch(ptnMax, (val) => {
  if (val < ptnMin.value) ptnMin.value = val;
});

const toggleLotQuality = (quality: number) => {
  if (selectedQualities.has(quality)) {
    selectedQualities.delete(quality);
  } else {
    selectedQualities.add(quality);
  }
};

const getQualityInfo = (qlt?: number) => {
  const q = typeof qlt === 'number' ? qlt : 0;
  return artifactQualityMap[q] || artifactQualityMap[0];
};

const getQualityBadgeStyle = (qlt?: number) => {
  const color = getQualityInfo(qlt).color;
  const hex = color.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  return {
    color,
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.14)`,
    borderColor: `rgba(${r}, ${g}, ${b}, 0.42)`,
  };
};

const formatPtn = (ptn?: number): string => {
  const val = typeof ptn === 'number' ? ptn : 0;
  return val > 0 ? `+${val}` : '0';
};

const getPtnClass = (ptn?: number): string => {
  const val = typeof ptn === 'number' ? ptn : 0;
  if (val >= 15) return 'ptn-max';
  if (val >= 10) return 'ptn-high';
  if (val >= 5) return 'ptn-mid';
  if (val >= 1) return 'ptn-low';
  return 'ptn-zero';
};

const qualityCounts = computed<Record<number, number>>(() => {
  const counts: Record<number, number> = {};
  for (const lot of auctionLots.value) {
    if (!showNoBuyout.value && (lot.buyoutPrice == null || lot.buyoutPrice <= 0)) continue;
    const ptn = typeof lot.additional?.ptn === 'number' ? lot.additional.ptn : 0;
    if (ptn < ptnMin.value || ptn > ptnMax.value) continue;
    const q = typeof lot.additional?.qlt === 'number' ? lot.additional.qlt : 0;
    counts[q] = (counts[q] || 0) + 1;
  }
  return counts;
});

const getLotRowKey = (row: AuctionDataRow, idx: number): string => {
  if (row.isGroup) return row.groupId;
  return row.lotId || `${row.startTime}-${row.endTime}-${row.buyoutPrice}-${row.startPrice}-${row.additional?.spawn_time ?? ''}-${idx}`;
};

const headerQuickAuctionVisible = ref(false);

const openHeaderQuickAuction = () => {
  if (!currentItemId.value) return;
  headerQuickAuctionVisible.value = true;
};

const handleHeaderApplyPrice = (itemId: string, data: Partial<MarketItem>) => {
  emit('updateMarketItem', itemId, data);
};

const fallbackCopyText = (text: string): boolean => {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

const copyId = async (event: MouseEvent, text: string) => {
  const el = event.target as HTMLElement;
  const originalText = el.textContent;
  if (!text) return;

  let copied = false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = fallbackCopyText(text);
    }
  } else {
    copied = fallbackCopyText(text);
  }

  if (copied) {
    el.textContent = 'Скопировано!';
    el.style.color = '#66bb6a';
  } else {
    el.textContent = 'Ошибка!';
    el.style.color = '#ef5350';
  }
  setTimeout(() => {
    el.textContent = originalText;
    el.style.color = '';
  }, 1500);
};


const sortBy = (key: string) => {
  if (sortKey.value === key) {
    sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
  } else {
    sortKey.value = key;
    sortDirection.value = 'asc';
  }
};

const getPricePerUnit = (lot: AuctionLot): number => {
  if (lot.buyoutPrice === null || lot.buyoutPrice === undefined || !lot.amount) return Infinity;
  return lot.buyoutPrice / lot.amount;
};

const filteredBaseLots = computed(() => {
  let lots = auctionLots.value;
  if (!showNoBuyout.value) {
    lots = lots.filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0);
  }
  if (isArtifact.value) {
    lots = lots.filter(lot => {
      const q = typeof lot.additional?.qlt === 'number' ? lot.additional.qlt : 0;
      const ptn = typeof lot.additional?.ptn === 'number' ? lot.additional.ptn : 0;
      if (selectedQualities.size > 0 && !selectedQualities.has(q)) return false;
      if (ptn < ptnMin.value || ptn > ptnMax.value) return false;
      return true;
    });
  } else if (isWeaponModule.value) {
    const search = debouncedModuleSearch.value;
    lots = lots.filter(lot => {
      const q = typeof lot.additional?.qlt === 'number' ? lot.additional.qlt : 0;
      if (selectedModuleQualities.size > 0 && !selectedModuleQualities.has(q)) return false;
      const attrs: any[] = Array.isArray(lot.additional?.attributes) ? lot.additional.attributes : [];
      if (selectedModuleAttrs.size > 0) {
        const hasAll = Array.from(selectedModuleAttrs).every(id => attrs.some(a => a.definitionId === id));
        if (!hasAll) return false;
      }
      if (search.trim() && !matchesModuleSearch(attrs, q, search)) return false;
      return true;
    });
  }
  return lots;
});

const priceThresholds = computed(() => {
  const sourceLots = (isArtifact.value || isWeaponModule.value) ? filteredBaseLots.value : auctionLots.value;
  const validLots = sourceLots.filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0 && lot.amount > 0);
  if (validLots.length < 10) return null;

  const prices = validLots.map(lot => lot.buyoutPrice! / lot.amount).sort((a, b) => a - b);

  const p15_index = Math.floor(prices.length * 0.15);
  const p35_index = Math.floor(prices.length * 0.35);

  return {
    p15: prices[p15_index],
    p35: prices[p35_index],
  };
});

const getPriceTierClass = (pricePerUnit: number | null | undefined): string => {
  if (!priceThresholds.value) return '';
  const tier = getPriceTier(pricePerUnit);
  switch (tier) {
    case 0: return 'price-tier-cheap';
    case 1: return 'price-tier-average';
    case 2: return 'price-tier-expensive';
    default: return '';
  }
}

const getPriceTier = (pricePerUnit: number | null | undefined): number => {
  if (pricePerUnit == null || !priceThresholds.value) return 3; // default/last tier
  if (pricePerUnit <= priceThresholds.value.p15) return 0; // cheap (green)
  if (pricePerUnit <= priceThresholds.value.p35) return 1; // average (yellow)
  return 2; // expensive (red)
};

const toggleGroup = (groupId: string) => {
    if (expandedGroupIds.value.has(groupId)) {
        expandedGroupIds.value.delete(groupId);
    } else {
        expandedGroupIds.value.add(groupId);
    }
};

const processedAndSortedAuctionData = computed<AuctionDataRow[]>(() => {
    if (!auctionLots.value) return [];

    let lotsToProcess = filteredBaseLots.value.map(lot => ({
        ...lot,
        pricePerUnit: getPricePerUnit(lot),
    }));

    let dataRows: AuctionDataRow[];

    if (isArtifact.value || isWeaponModule.value) {
        dataRows = [...lotsToProcess];
    } else {
        const groups = new Map<string, AuctionLot[]>();
        const singleLots: AuctionLot[] = [];

        for (const lot of lotsToProcess) {
            if (lot.buyoutPrice == null) {
                singleLots.push(lot);
                continue;
            }
            const key = `${lot.amount}-${lot.buyoutPrice}`;
            if (!groups.has(key)) {
                groups.set(key, []);
            }
            groups.get(key)!.push(lot);
        }

        dataRows = [...singleLots];

        for (const groupLots of groups.values()) {
            if (groupLots.length === 1) {
                dataRows.push(groupLots[0]);
            } else {
                groupLots.sort((a, b) => new Date(a.endTime).getTime() - new Date(b.endTime).getTime());
                const firstLot = groupLots[0];
                dataRows.push({
                    isGroup: true,
                    groupId: `${firstLot.amount}-${firstLot.buyoutPrice}`,
                    lots: groupLots,
                    amount: firstLot.amount,
                    buyoutPrice: firstLot.buyoutPrice!,
                    pricePerUnit: getPricePerUnit(firstLot),
                    count: groupLots.length,
                    endTime: firstLot.endTime,
                    remainingTime: firstLot.remainingTime,
                });
            }
        }
    }

    if (sortKey.value) {
        dataRows.sort((a, b) => {
            let valA: any, valB: any;
            const key = sortKey.value!;

            const getValue = (item: any, sortKey: string) => {
                if (sortKey === 'remainingTime') return new Date(item.endTime).getTime();
                if (sortKey === 'currentPrice' && !item.isGroup) return item.currentPrice ?? item.startPrice;
                if (sortKey === 'quality' && !item.isGroup) return typeof item.additional?.qlt === 'number' ? item.additional.qlt : 0;
                if (sortKey === 'ptn' && !item.isGroup) return typeof item.additional?.ptn === 'number' ? item.additional.ptn : 0;
                return item[sortKey];
            };

            valA = getValue(a, key);
            valB = getValue(b, key);

            const isANull = valA === null || valA === undefined || valA === Infinity;
            const isBNull = valB === null || valB === undefined || valB === Infinity;

            if (isANull && isBNull) return 0;
            if (isANull) return 1;
            if (isBNull) return -1;
            
            if (sortDirection.value === 'asc') {
                return valA > valB ? 1 : valA < valB ? -1 : 0;
            } else {
                return valB > valA ? 1 : valB < valA ? -1 : 0;
            }
        });
    }

    return dataRows.map((row, index) => ({ ...row, position: index + 1 }));
});


const recipesProducingCurrentItem = computed(() => {
  if (!currentItemId.value || !props.allRecipes) return [];
  return props.allRecipes
    .filter(recipe => recipe.result.some(res => res.item === currentItemId.value))
    .map(recipe => {
      const resultEntry = recipe.result.find(res => res.item === currentItemId.value);
      return { ...recipe, resultAmount: resultEntry ? resultEntry.amount : 1 };
    });
});

const currentRecipeToDisplay = computed<Recipe | undefined>(() => {
  if (recipesProducingCurrentItem.value.length === 0) return undefined;
  const validIndex = Math.max(0, Math.min(selectedRecipeTabIndex.value, recipesProducingCurrentItem.value.length - 1));
  return recipesProducingCurrentItem.value[validIndex];
});

const craftingInfo = computed(() => {
  if (!currentRecipeToDisplay.value) return null;
  const recipe = currentRecipeToDisplay.value;
  const categoryName = recipe.category?.lines?.ru;
  const subcategoryName = recipe.subcategory?.lines?.ru;
  let skillLevel = null;
  let skillName = categoryName;

  if (recipe.requirements?.perks) {
    const perkId = Object.keys(recipe.requirements.perks)[0];
    if (perkId) {
      skillLevel = recipe.requirements.perks[perkId];
      const perkDetails = props.allPerks.find(p => p.id === perkId);
      if (perkDetails) skillName = perkDetails.name.lines.ru;
    }
  }
  if (!categoryName) return null;
  return { category: skillName, subcategory: subcategoryName, level: skillLevel };
});

function debounce<T extends (...args: any[]) => void>(fn: T, delay: number) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  return function (this: any, ...args: Parameters<T>) {
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => { fn.apply(this, args); }, delay);
  };
}

const extractIdFromPath = (path: string): string => path?.split('/').pop()?.replace('.json', '') || '';

const colorStringToClass = (colorString?: string): string => {
  if (!colorString) return 'color-rank-default';
  let processedString = colorString.toLowerCase().replace('rank_', '');
  return 'color-rank-' + processedString;
};

const getItemColorClassById = (itemId?: string): string => {
  if (!itemId) return 'color-rank-default';
  const item = props.itemsByIdMap[itemId];
  return colorStringToClass(item?.color);
};

const formatPrice = (price: number | null | undefined): string => {
  if (price === null || price === undefined) return '—';
  const numericPrice = Number(price);
  if (isNaN(numericPrice)) return '—';
  return new Intl.NumberFormat('ru-RU').format(numericPrice);
};

const formatPricePerUnit = (buyoutPrice: number | null | undefined, amount: number): string => {
  if (buyoutPrice === null || buyoutPrice === undefined || !amount) {
    return '—';
  }
  const numericPrice = Number(buyoutPrice);
  const numericAmount = Number(amount);
  if (isNaN(numericPrice) || isNaN(numericAmount) || numericAmount === 0) {
    return '—';
  }
  const pricePerUnit = numericPrice / numericAmount;

  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(pricePerUnit);
};


const formatRemainingTime = (endTimeString?: string, nowMs: number = nowTick.value): string => {
  if (!endTimeString) return "—";
  const endTime = new Date(endTimeString).getTime();
  if (isNaN(endTime)) return "Неверная дата";

  let totalSeconds = Math.floor((endTime - nowMs) / 1000);

  if (totalSeconds <= 0) {
    return "Завершен";
  }

  const days = Math.floor(totalSeconds / 86400);
  totalSeconds %= 86400;
  const hours = Math.floor(totalSeconds / 3600);
  totalSeconds %= 3600;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  const hoursStr = hours.toString().padStart(2, '0');
  const minutesStr = minutes.toString().padStart(2, '0');
  const secondsStr = seconds.toString().padStart(2, '0');

  if (days > 0) {
    return `${days}д ${hoursStr}:${minutesStr}:${secondsStr}`;
  }
  return `${hoursStr}:${minutesStr}:${secondsStr}`;
};

const updateRemainingTimes = () => {
  // Update a single reactive clock tick instead of cloning thousands of lots every second.
  nowTick.value = Date.now();
  if (!isWeaponModule.value) {
    auctionLots.value = auctionLots.value.map(lot => ({
      ...lot,
      remainingTime: formatRemainingTime(lot.endTime, nowTick.value)
    }));
  }
};

const startTimer = () => {
  stopTimer();
  updateRemainingTimes();
  timerId.value = window.setInterval(updateRemainingTimes, 1000);
};

const stopTimer = () => {
  if (timerId.value) {
    clearInterval(timerId.value);
    timerId.value = undefined;
  }
};

let loadRequestId = 0;

const loadDetailsAndAuction = (path: string) => {
  const currentRequestId = ++loadRequestId;
  isLoadingDetails.value = true;
  isAuctionLoading.value = true;
  itemDetails.value = null;
  auctionLots.value = [];
  const itemId = extractIdFromPath(path);

  loadingMessage.value = `Загрузка: ${props.itemsByIdMap[itemId]?.name?.lines?.ru || itemId}...`;
  error.value = null;

  fetchItemDetails(path)
    .then(fetchedDetails => {
      if (currentRequestId !== loadRequestId) return;
      itemDetails.value = fetchedDetails;
    })
    .catch(err => {
      if (currentRequestId !== loadRequestId) return;
      console.error(`Ошибка загрузки деталей для (${path}):`, err);
      error.value = 'Не удалось загрузить данные предмета.';
      itemDetails.value = null;
    })
    .finally(() => {
      if (currentRequestId !== loadRequestId) return;
      isLoadingDetails.value = false;
    });

  fetchAuctionLots(itemId)
    .then(fetchedLots => {
      if (currentRequestId !== loadRequestId) return;
      auctionLots.value = fetchedLots.map((lot, index) => ({
        ...lot,
        remainingTime: formatRemainingTime(lot.endTime),
        position: index + 1
      }));

      if (auctionLots.value.length > 0) {
        startTimer();
      }
    })
    .catch(err => {
      if (currentRequestId !== loadRequestId) return;
      console.error(`Ошибка загрузки аукциона для (${itemId}):`, err);
      auctionLots.value = [];
    })
    .finally(() => {
      if (currentRequestId !== loadRequestId) return;
      isAuctionLoading.value = false;
    });
};

watch(() => props.itemPath, (newItemPath, oldItemPath) => {
  stopTimer();
  selectedRecipeTabIndex.value = 0;
  selectedQualities.clear();
  ptnMin.value = 0;
  ptnMax.value = 15;
  weaponModuleTab.value = 'auction';
  showModulePrefixes.value = false;
  showModuleSuffixes.value = false;
  selectedModuleQualities.clear();
  selectedModuleAttrs.clear();
  if (moduleSearchDebounceTimer) clearTimeout(moduleSearchDebounceTimer);
  moduleAttrSearch.value = '';
  debouncedModuleSearch.value = '';
  visibleModuleLimit.value = 100;
  if (newItemPath) {
    if (newItemPath !== oldItemPath || !itemDetails.value || itemDetails.value.id !== currentItemId.value) {
      loadDetailsAndAuction(newItemPath);
      userRecipeSelections.clear();
    }
  } else {
    itemDetails.value = null;
    error.value = null;
    userRecipeSelections.clear();
  }
}, { immediate: true });


onBeforeUnmount(() => {
  stopTimer();
  document.removeEventListener('click', handlePtnOutsideClick);
  document.removeEventListener('keydown', handlePtnEscape);
});

watch(() => props.viewMode, (newViewMode, oldViewMode) => {
  if (newViewMode !== oldViewMode) {
    stopTimer();
    if (auctionLots.value.length > 0) {
      startTimer();
    }
  }
});

watch([() => props.initialQuantity, recipesProducingCurrentItem], ([newInitialQuantity, recipes]) => {
  if (props.viewMode === 'recipeOnly') {
    const quantityFromProp = Number(newInitialQuantity);
    const firstRecipe = recipes[0];
    const defaultStackSize = firstRecipe ? firstRecipe.resultAmount : 1;

    // If the initial quantity is the default of 1 (e.g., from a URL without a ?qty= param)
    // and the recipe produces more than 1 item per craft, default to one full stack.
    // Otherwise, respect the quantity passed in props.
    if (quantityFromProp === 1 && defaultStackSize > 1) {
      desiredOutputQuantity.value = defaultStackSize;
    } else {
      desiredOutputQuantity.value = quantityFromProp > 0 ? quantityFromProp : 1;
    }
  }
}, { immediate: true });

const iconUrl = computed(() => {
  const itemSummary = props.itemsByIdMap[currentItemId.value || ''];
  if (itemSummary?.icon) return GITHUB_BASE_URL + itemSummary.icon;
  if (props.itemPath) return GITHUB_BASE_URL + props.itemPath.replace('/items/', '/icons/').replace('.json', '.png');
  return '/vite.svg';
});

const itemName = computed(() => {
  const summary = props.itemsByIdMap[currentItemId.value || ''];
  if (summary) return summary.name?.lines?.ru || 'Н/Д';
  return itemDetails.value?.name?.lines?.ru || 'Н/Д';
});

const changeQuantityByStacks = (stacks: number) => {
  const stackSize = currentRecipeToDisplay.value?.resultAmount || 1;
  if (stackSize <= 0) return;

  const currentCrafts = Math.ceil(desiredOutputQuantity.value / stackSize);
  let newCrafts = currentCrafts + stacks;

  newCrafts = Math.max(1, newCrafts);

  desiredOutputQuantity.value = newCrafts * stackSize;
};

const handleQuantityInput = (event: Event) => {
  const input = event.target as HTMLInputElement;
  let numValue = parseInt(input.value, 10);
  if (isNaN(numValue) || numValue < 1) {
    if (desiredOutputQuantity.value < 1 || isNaN(desiredOutputQuantity.value)) {
      desiredOutputQuantity.value = 1;
    }
  }
};

const calculateTotalYieldForRecipe = (recipe: { resultAmount: number }): number => {
  const currentDesiredQuantity = desiredOutputQuantity.value > 0 ? desiredOutputQuantity.value : 1;
  if (recipe.resultAmount <= 0) return 0;
  const craftsNeeded = Math.ceil(currentDesiredQuantity / recipe.resultAmount);
  return craftsNeeded * recipe.resultAmount;
};

const calculateTotalEnergyForRecipeHeader = (recipe: { resultAmount: number; energy: number }): number => {
  if (props.viewMode === 'recipeOnly') {
    const qty = desiredOutputQuantity.value > 0 ? desiredOutputQuantity.value : 1;
    if (recipe.resultAmount <= 0) return recipe.energy;
    const craftsNeeded = Math.ceil(qty / recipe.resultAmount);
    return craftsNeeded * recipe.energy;
  } else {
    return recipe.energy;
  }
};

const usageInRecipes = computed(() => {
  if (!currentItemId.value || !props.allRecipes) return [];
  const usedIn: ItemSummary[] = [];
  const seenResultItems = new Set<string>();
  props.allRecipes.forEach(recipe => {
    if (recipe.ingredients.some(ing => ing.item === currentItemId.value)) {
      recipe.result.forEach(res => {
        if (!seenResultItems.has(res.item)) {
          const resultItemData = props.itemsByIdMap[res.item];
          if (resultItemData) {
            usedIn.push(resultItemData);
            seenResultItems.add(res.item);
          }
        }
      });
    }
  });
  return usedIn.sort((a, b) => a.name.lines.ru.localeCompare(b.name.lines.ru));
});

const goBack = () => { window.history.back(); };
const navigateToAnotherItem = (path?: string, mode: ViewMode = 'full') => { if (path) { emit('viewItem', path, mode); } };
const emitNavigateToRecipeView = (path: string, quantity: number) => { emit('navigateToRecipeView', path, quantity > 0 ? quantity : 1); };

function generateBillOfMaterials(
  bomRootItemId: string,
  desiredRootOutput: number,
  rootRecipeForBoM: Recipe,
  allRecipes: Recipe[],
  itemsByIdMap: ItemsByIdMap,
  pathBasedRecipeSelections: Map<string, number>,
  manuallyOwnedItems: Set<string>
): BillOfMaterialsResult {

  const rawMaterialsMap = new Map<string, number>();
  const ownedSkippedMap = new Map<string, number>();
  const producedItemsMap = new Map<string, number>();
  const consumedAsIngredientMap = new Map<string, number>();
  const availablePool = new Map<string, number>();
  const cyclicMaterialsSet = new Set<string>();
  const cyclicReasonsMap = new Map<string, Set<string>>();
  const resolvedGlobalRecipeIndex = new Map<string, number>(pathBasedRecipeSelections);
  let currentTotalEnergy = 0;

  // Determine a consistent global recipe per itemId when none is explicitly selected:
  // if any branch makes recipe #0 cyclic, prefer the first non-cyclic recipe across all branches.
  function resolveDefaultRecipes(currentNodeId: string, processingStack: Set<string>): void {
    if (manuallyOwnedItems.has(currentNodeId)) return;
    const isRoot = processingStack.size === 0;
    if (isRoot) {
      const nextStack = new Set(processingStack).add(currentNodeId);
      for (const ing of rootRecipeForBoM.ingredients) {
        resolveDefaultRecipes(ing.item, nextStack);
      }
      return;
    }

    const availableRecipes = allRecipes.filter(r => r.result.some(res => res.item === currentNodeId));
    if (availableRecipes.length === 0) return;

    const firstNonCyclicIndex = availableRecipes.findIndex(
      r => !r.ingredients.some(ing => processingStack.has(ing.item))
    );

    if (!pathBasedRecipeSelections.has(currentNodeId)) {
      const existingDefault = resolvedGlobalRecipeIndex.get(currentNodeId);
      if (existingDefault === undefined) {
        if (firstNonCyclicIndex >= 0) {
          resolvedGlobalRecipeIndex.set(currentNodeId, firstNonCyclicIndex);
        }
      } else if (
        firstNonCyclicIndex >= 0 &&
        availableRecipes[existingDefault]?.ingredients.some(ing => processingStack.has(ing.item))
      ) {
        resolvedGlobalRecipeIndex.set(currentNodeId, firstNonCyclicIndex);
      }
    }

    const chosenIdx = resolvedGlobalRecipeIndex.get(currentNodeId) ?? (firstNonCyclicIndex >= 0 ? firstNonCyclicIndex : 0);
    const chosenRecipe = availableRecipes[chosenIdx] || availableRecipes[0];
    if (!chosenRecipe || chosenRecipe.ingredients.some(ing => processingStack.has(ing.item))) return;

    const nextStack = new Set(processingStack).add(currentNodeId);
    for (const ing of chosenRecipe.ingredients) {
      resolveDefaultRecipes(ing.item, nextStack);
    }
  }

  resolveDefaultRecipes(bomRootItemId, new Set());

  function processNode(currentNodeId: string, amountNeeded: number, currentPath: string, processingStack: Set<string>): void {
    if (manuallyOwnedItems.has(currentNodeId)) {
      ownedSkippedMap.set(currentNodeId, (ownedSkippedMap.get(currentNodeId) || 0) + amountNeeded);
      return;
    }

    const isRoot = processingStack.size === 0;
    const availableRecipes = allRecipes.filter(r => r.result.some(res => res.item === currentNodeId));
    if (!isRoot && availableRecipes.length === 0) {
      rawMaterialsMap.set(currentNodeId, (rawMaterialsMap.get(currentNodeId) || 0) + amountNeeded);
      return;
    }

    // Reuse excess intermediate items produced by earlier branches before crafting more.
    let remainingToCraft = amountNeeded;
    if (!isRoot) {
      const available = availablePool.get(currentNodeId) || 0;
      if (available > 0) {
        const usedFromPool = Math.min(available, remainingToCraft);
        availablePool.set(currentNodeId, available - usedFromPool);
        remainingToCraft -= usedFromPool;
      }
      if (remainingToCraft <= 0) {
        return;
      }
    }

    let chosenRecipe: Recipe | undefined;
    if (isRoot) {
      chosenRecipe = rootRecipeForBoM;
    } else {
      const firstNonCyclicIndex = availableRecipes.findIndex(
        r => !r.ingredients.some(ing => processingStack.has(ing.item))
      );
      let selectedRecipeIndex = resolvedGlobalRecipeIndex.get(currentNodeId);
      if (selectedRecipeIndex === undefined) {
        selectedRecipeIndex = firstNonCyclicIndex >= 0 ? firstNonCyclicIndex : 0;
      } else if (
        firstNonCyclicIndex >= 0 &&
        availableRecipes[selectedRecipeIndex]?.ingredients.some(ing => processingStack.has(ing.item))
      ) {
        selectedRecipeIndex = firstNonCyclicIndex;
      }
      chosenRecipe = availableRecipes[selectedRecipeIndex] || availableRecipes[0];
    }

    if (!chosenRecipe) {
      rawMaterialsMap.set(currentNodeId, (rawMaterialsMap.get(currentNodeId) || 0) + remainingToCraft);
      return;
    }

    const isNodeCyclic = chosenRecipe.ingredients.some(ing => processingStack.has(ing.item));
    if (isNodeCyclic) {
      rawMaterialsMap.set(currentNodeId, (rawMaterialsMap.get(currentNodeId) || 0) + remainingToCraft);
      cyclicMaterialsSet.add(currentNodeId);
      const reasons = cyclicReasonsMap.get(currentNodeId) || new Set<string>();
      for (const ing of chosenRecipe.ingredients) {
        if (processingStack.has(ing.item)) {
          reasons.add(itemsByIdMap[ing.item]?.name?.lines?.ru || ing.item);
        }
      }
      cyclicReasonsMap.set(currentNodeId, reasons);
      return;
    }

    const resultEntry = chosenRecipe.result.find(r => r.item === currentNodeId);
    const resultAmountPerCraft = resultEntry ? Math.max(1, resultEntry.amount) : 1;
    const craftsNeeded = Math.ceil(remainingToCraft / resultAmountPerCraft);
    const totalYield = craftsNeeded * resultAmountPerCraft;

    if (!isRoot && totalYield > remainingToCraft) {
      availablePool.set(currentNodeId, (availablePool.get(currentNodeId) || 0) + (totalYield - remainingToCraft));
    }

    producedItemsMap.set(currentNodeId, (producedItemsMap.get(currentNodeId) || 0) + totalYield);
    currentTotalEnergy += craftsNeeded * chosenRecipe.energy;

    const newProcessingStack = new Set(processingStack).add(currentNodeId);

    for (const [index, ingredient] of chosenRecipe.ingredients.entries()) {
      const ingredientAmountNeeded = craftsNeeded * ingredient.amount;
      const childPath = `${currentPath}/${ingredient.item}_${index}`;

      consumedAsIngredientMap.set(ingredient.item, (consumedAsIngredientMap.get(ingredient.item) || 0) + ingredientAmountNeeded);

      processNode(ingredient.item, ingredientAmountNeeded, childPath, newProcessingStack);
    }
  }

  processNode(bomRootItemId, desiredRootOutput, bomRootItemId, new Set());

  const surplusMaterialsMap = new Map<string, number>();
  for (const [itemId, produced] of producedItemsMap.entries()) {
    const consumed = consumedAsIngredientMap.get(itemId) || 0;
    if (produced > consumed) {
      surplusMaterialsMap.set(itemId, produced - consumed);
    }
  }

  // The root item is not a "surplus" material, only its overproduction is.
  // So, we remove it from the general surplus calculation first.
  surplusMaterialsMap.delete(bomRootItemId);

  // Then, add back any overproduction of the root item.
  const rootRecipeYield = rootRecipeForBoM.result.find(r => r.item === bomRootItemId)?.amount ?? 1;
  const rootCraftsNeeded = Math.ceil(desiredRootOutput / rootRecipeYield);
  const rootTotalYield = rootCraftsNeeded * rootRecipeYield;
  if (rootTotalYield > desiredRootOutput) {
    surplusMaterialsMap.set(bomRootItemId, rootTotalYield - desiredRootOutput);
  }

  const finalBom: BillOfMaterialsResult = {
    rawMaterials: new Map(),
    surplusMaterials: new Map(),
    ownedSkippedMaterials: new Map(),
    totalEnergy: currentTotalEnergy,
    cyclicMaterials: cyclicMaterialsSet,
    cyclicReasons: new Map(),
  };

  rawMaterialsMap.forEach((amount, id) => finalBom.rawMaterials.set(id, { amount, summary: itemsByIdMap[id] }));
  surplusMaterialsMap.forEach((amount, id) => finalBom.surplusMaterials.set(id, { amount, summary: itemsByIdMap[id] }));
  ownedSkippedMap.forEach((amount, id) => finalBom.ownedSkippedMaterials.set(id, { amount, summary: itemsByIdMap[id] }));
  cyclicReasonsMap.forEach((reasons, id) => finalBom.cyclicReasons!.set(id, Array.from(reasons)));

  return finalBom;
}

const debouncedRecalculateBoM = debounce(() => {
  if (props.viewMode !== 'recipeOnly' || !currentItemId.value || !currentRecipeToDisplay.value) {
    actualBomResults.clear();
    isAnyBoMCalculating.value = false;
    return;
  }
  isAnyBoMCalculating.value = true;

  const currentRecipe = currentRecipeToDisplay.value;
  const bom = generateBillOfMaterials(
    currentItemId.value,
    desiredOutputQuantity.value,
    currentRecipe,
    props.allRecipes,
    props.itemsByIdMap,
    userRecipeSelections,
    userManuallyOwnedItemsSet
  );
  actualBomResults.set(selectedRecipeTabIndex.value, bom);

  setTimeout(() => {
    isAnyBoMCalculating.value = false;
  }, 100);

}, 200);

watch([
  () => props.viewMode,
  desiredOutputQuantity,
  selectedRecipeTabIndex,
  () => Array.from(userRecipeSelections.entries()),
  () => Array.from(userManuallyOwnedItemsSet.values())
],
  debouncedRecalculateBoM,
  { deep: true, immediate: true }
);

const handleRecipeSelectionUpdate = (_nodePath: string, itemId: string, recipeIndex: number) => {
  userRecipeSelections.set(itemId, recipeIndex);
};

const handleMaterialStateUpdate = (itemId: string, isOwned: boolean) => {
  if (isOwned) {
    userManuallyOwnedItemsSet.add(itemId);
  } else {
    userManuallyOwnedItemsSet.delete(itemId);
  }
};

const handleBomItemOwnedToggle = (itemId: string, isOwned: boolean) => {
  handleMaterialStateUpdate(itemId, isOwned);
};

const handleMarketItemUpdate = (itemId: string, data: Partial<MarketItem>) => {
  emit('updateMarketItem', itemId, data);
};

const handleAutoPriceRequest = async (itemId: string, desiredQuantity: number) => {
  updatingPrices.value.add(itemId);
  try {
    const lots = await fetchAuctionLots(itemId, true);
    const buyoutLots = lots
      .filter(lot => lot.buyoutPrice != null && lot.buyoutPrice > 0 && lot.amount > 0)
      .map(lot => ({ ...lot, pricePerUnit: lot.buyoutPrice! / lot.amount }))
      .sort((a, b) => a.pricePerUnit - b.pricePerUnit);

    let avgPrice: number | null = null;
    const availableQty = buyoutLots.reduce((sum, lot) => sum + lot.amount, 0);

    if (buyoutLots.length > 0) {
      let needed = desiredQuantity;
      let totalCost = 0;

      for (const lot of buyoutLots) {
        if (needed <= 0) break;
        const takeAmount = Math.min(needed, lot.amount);
        totalCost += takeAmount * lot.pricePerUnit;
        needed -= takeAmount;
      }

      const purchasedAmount = desiredQuantity - needed;

      if (purchasedAmount > 0) {
        avgPrice = totalCost / purchasedAmount;
      } else {
        const totalAvailable = buyoutLots.reduce((sum, lot) => sum + lot.amount, 0);
        if (totalAvailable > 0) {
            const totalAvailableCost = buyoutLots.reduce((sum, lot) => sum + (lot.buyoutPrice || 0), 0);
            avgPrice = totalAvailableCost / totalAvailable;
        } else {
            avgPrice = null;
        }
      }
    }

    const data: Partial<MarketItem> = {
      auctionPrice: avgPrice !== null ? Math.round(avgPrice) : null,
      auctionQuantity: availableQty,
      lastFetched: new Date().toISOString(),
      useMyPrice: false,
    };
    emit('updateMarketItem', itemId, data);

  } catch (e) {
    console.error(`Failed to fetch auto price for ${itemId}`, e);
  } finally {
    updatingPrices.value.delete(itemId);
  }
};

const formatInfoBlockValue = (element: InfoElement) => {
  const key = (element.key || element.name)?.lines?.ru;
  
  if (key === 'Эко-качество' && typeof element.value === 'number' && artifactQualityMap[element.value]) {
    return artifactQualityMap[element.value].name;
  }
  
  if (element.type === 'key-value') {
    return element.value?.lines?.ru || '';
  }
  
  if (element.type === 'numeric' || element.type === 'range') {
    // The JSON response for formatted.value is not a Translation object, but an object with language keys.
    const formattedValueObject = element.formatted?.value as any;
    if (formattedValueObject && typeof formattedValueObject === 'object' && 'ru' in formattedValueObject) {
      return formattedValueObject.ru;
    }
    return ''; 
  }
  
  return (element.value as any)?.lines?.ru || '';
};
</script>

<style>
/* Styles are defined in src/assets/styles/global.css */
</style>

<style scoped>
.header-item-link {
  cursor: pointer;
  transition: opacity var(--transition-fast), color var(--transition-fast);
  text-decoration: underline;
  text-decoration-color: transparent;
  text-underline-offset: 4px;
}

.header-item-link:hover,
.header-item-link:focus-visible {
  text-decoration-color: currentColor;
  opacity: 0.9;
  outline: none;
}

.header-auction-btn {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.01em;
  color: var(--accent);
  background-color: var(--accent-soft);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-sm);
  cursor: pointer;
  vertical-align: middle;
  transition: background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);
}

.header-auction-btn:hover,
.header-auction-btn:focus-visible {
  background-color: var(--accent);
  color: #0b0d11;
  border-color: var(--accent);
  outline: none;
}

.artifact-filters {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
  padding: 10px 12px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.artifact-filter-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.artifact-filter-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  min-width: 56px;
}

.artifact-quality-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.artifact-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  color: var(--text-secondary);
  background-color: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-default);
  border-radius: 999px;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.artifact-pill:hover {
  border-color: var(--pill-color, var(--border-strong));
  color: var(--text-primary);
}

.artifact-pill.active {
  font-weight: 600;
}

.artifact-pill.empty:not(.active) {
  opacity: 0.45;
}

.artifact-pill.reset {
  border-style: dashed;
  color: var(--text-muted);
}

.artifact-pill.reset:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.artifact-pill-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.artifact-pill-count {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 11px;
  opacity: 0.78;
}

.artifact-ptn-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.artifact-dropdown {
  position: relative;
}

.artifact-dropdown-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 58px;
  padding: 4px 8px;
  font-size: 12px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  color: var(--text-primary);
  background-color: var(--bg-surface-1);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: border-color var(--transition-fast), background-color var(--transition-fast);
}

.artifact-dropdown-trigger:hover,
.artifact-dropdown-trigger.open {
  border-color: var(--accent-border);
  background-color: var(--bg-surface-3, #1e2430);
}

.artifact-dropdown-chevron {
  color: var(--text-muted);
  transition: transform var(--transition-fast), color var(--transition-fast);
}

.artifact-dropdown-trigger.open .artifact-dropdown-chevron {
  transform: rotate(180deg);
  color: var(--accent);
}

.artifact-dropdown-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 30;
  min-width: 68px;
  max-height: 220px;
  overflow-y: auto;
  padding: 4px;
  background-color: var(--bg-surface-1, #12151c);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.artifact-dropdown-option {
  width: 100%;
  padding: 5px 8px;
  text-align: left;
  font-size: 12px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  color: var(--text-secondary);
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.artifact-dropdown-option:hover {
  background-color: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
}

.artifact-dropdown-option.active {
  background-color: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}

.artifact-ptn-sep {
  color: var(--text-muted);
  font-size: 12px;
}

.artifact-ptn-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.artifact-preset-btn {
  padding: 3px 8px;
  font-size: 11px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  color: var(--text-secondary);
  background-color: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.artifact-preset-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.artifact-preset-btn.active {
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
  font-weight: 600;
}

.artifact-auction-table .col-left {
  text-align: left;
}

.artifact-auction-table .col-center {
  text-align: center;
}

.artifact-tier-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid transparent;
  border-radius: 999px;
  line-height: 1.3;
}

.artifact-ptn-badge {
  display: inline-block;
  min-width: 34px;
  padding: 2px 7px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 12px;
  font-weight: 600;
  border-radius: var(--radius-sm);
  text-align: center;
}

.artifact-ptn-badge.ptn-zero {
  color: var(--text-muted);
  font-weight: 400;
}

.artifact-ptn-badge.ptn-low {
  color: #cbd5e1;
  background-color: rgba(148, 163, 184, 0.14);
}

.artifact-ptn-badge.ptn-mid {
  color: #60a5fa;
  background-color: rgba(96, 165, 250, 0.15);
}

.artifact-ptn-badge.ptn-high {
  color: #c084fc;
  background-color: rgba(192, 132, 252, 0.16);
}

.artifact-ptn-badge.ptn-max {
  color: var(--accent);
  background-color: var(--accent-soft);
  border: 1px solid var(--accent-border);
}

.module-attr-filter-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex: 1;
}

.module-attr-search-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex: 1;
  min-width: 220px;
  max-width: 360px;
}

.module-attr-search {
  width: 100%;
  padding: 5px 26px 5px 10px;
  font-size: 12px;
  color: var(--text-primary);
  background-color: var(--bg-surface-1, #12151c);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  transition: border-color var(--transition-fast);
}

.module-attr-search::placeholder {
  color: var(--text-muted);
}

.module-attr-search:focus {
  outline: none;
  border-color: var(--accent);
}

.module-attr-clear {
  position: absolute;
  right: 6px;
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  color: var(--text-muted);
  font-size: 15px;
  cursor: pointer;
}

.module-attr-clear:hover {
  color: var(--text-primary);
}

.module-affix-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-secondary);
  background-color: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-default);
  border-radius: 999px;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.module-affix-pill:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.module-affix-pill.active {
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
  font-weight: 600;
}

.module-tabs-bar {
  display: inline-flex;
  gap: 6px;
  margin-bottom: 14px;
  padding: 4px;
  background-color: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.module-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-secondary);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.module-tab-btn:hover {
  color: var(--text-primary);
  background-color: rgba(255, 255, 255, 0.04);
}

.module-tab-btn.active {
  color: var(--accent);
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  font-weight: 600;
}

.module-tab-count {
  font-family: var(--font-mono);
  font-size: 11px;
  opacity: 0.85;
}

.details-grid.single-column {
  grid-template-columns: 1fr !important;
}

.module-table-container {
  max-height: 580px;
  contain: content;
  will-change: scroll-position;
}

.module-table-container tbody tr {
  contain: layout style;
}

.module-expand-btn {
  background: transparent;
  border: none;
  padding: 0;
  font: inherit;
  text-transform: inherit;
  letter-spacing: inherit;
  color: var(--text-secondary);
  cursor: pointer;
  transition: color var(--transition-fast);
}

.module-expand-btn:hover {
  color: var(--accent);
}

.module-expand-pos {
  color: #4ade80;
}

.module-expand-neg {
  color: #f87171;
}

.module-pill-stat {
  font-size: 10.5px;
  color: var(--text-muted);
}

.module-affix-pill.is-prefix.active {
  background-color: rgba(74, 222, 128, 0.14);
  border-color: rgba(74, 222, 128, 0.45);
  color: #4ade80;
}

.module-affix-pill.is-suffix.active {
  background-color: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.45);
  color: #f87171;
}

.module-affix-pill.search-hit {
  border-color: rgba(245, 158, 11, 0.85);
  background-color: rgba(245, 158, 11, 0.18);
  color: #fef3c7;
  font-weight: 600;
}

.module-affix-pill.search-dim:not(.active) {
  opacity: 0.4;
}

.module-affix-pill.search-dim:not(.active):hover {
  opacity: 0.9;
}

.module-expand-hit {
  color: #fbbf24;
  font-weight: 700;
  font-family: var(--font-mono);
}

.module-attr-chip.is-search-hit {
  outline: 1px solid rgba(245, 158, 11, 0.9);
  outline-offset: 0;
}

.module-slot-cell {
  white-space: nowrap;
  vertical-align: top;
}

.module-quality-cell {
  vertical-align: top;
  min-width: 148px;
}

.module-quality-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.module-copy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 22px;
  padding: 0;
  color: var(--text-muted);
  background-color: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  cursor: pointer;
  flex-shrink: 0;
  transition: color var(--transition-fast), border-color var(--transition-fast), background-color var(--transition-fast);
}

.module-copy-btn:hover {
  color: var(--accent);
  border-color: var(--accent-border);
  background-color: var(--accent-soft);
}

.module-copy-btn.copied {
  color: #4ade80;
  border-color: rgba(74, 222, 128, 0.45);
  background-color: rgba(74, 222, 128, 0.14);
}

.module-time-under {
  margin-top: 5px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-family: var(--font-mono);
  color: var(--text-muted);
  line-height: 1.2;
}

.module-luck-meter {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.module-luck-track {
  width: 100%;
  height: 4px;
  background-color: rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  overflow: hidden;
}

.module-luck-fill {
  height: 100%;
  border-radius: 999px;
  transition: width var(--transition-fast);
}

.module-luck-label {
  font-size: 10.5px;
  font-family: var(--font-mono);
  font-weight: 600;
  line-height: 1.2;
}

.module-slot-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 168px;
}

.module-slot-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.module-slot-luck-track {
  width: 100%;
  height: 3px;
  background-color: rgba(255, 255, 255, 0.07);
  border-radius: 999px;
  overflow: hidden;
}

.module-slot-luck-fill {
  height: 100%;
  border-radius: 999px;
}

.module-stat-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11px;
  line-height: 1.25;
}

.module-stat-line.stat-good {
  color: #4ade80;
}

.module-stat-line.stat-bad {
  color: #f87171;
}

.module-stat-val {
  font-family: var(--font-mono);
  font-weight: 600;
}

.module-roll-val {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 700;
  margin-left: auto;
}

.module-pagination-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
  padding: 10px 12px;
  background-color: var(--bg-surface-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.module-pagination-info {
  font-size: 12px;
  font-family: var(--font-mono);
  color: var(--text-muted);
}

.module-pagination-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.module-page-btn {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  color: #0b0d11;
  background-color: var(--accent);
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: opacity var(--transition-fast), background-color var(--transition-fast);
}

.module-page-btn:hover {
  opacity: 0.9;
}

.module-page-btn.secondary {
  color: var(--text-secondary);
  background-color: transparent;
  border-color: var(--border-default);
}

.module-page-btn.secondary:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.module-price-cell {
  font-family: var(--font-mono);
  font-weight: 600;
  color: var(--text-primary);
}

.module-auction-table .col-left {
  text-align: left;
}

.module-attrs-empty {
  color: var(--text-muted);
}

.module-active-filters-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-bottom: 8px;
  margin-bottom: 2px;
  border-bottom: 1px dashed var(--border-subtle);
}

.active-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid var(--border-default);
  border-radius: 999px;
  cursor: pointer;
  background-color: var(--bg-surface-1, #12151c);
  color: var(--text-primary);
  transition: opacity var(--transition-fast);
}

.active-filter-chip:hover {
  opacity: 0.85;
}

.active-filter-chip.chip-main {
  background-color: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
}

.active-filter-chip.chip-pre {
  background-color: rgba(74, 222, 128, 0.14);
  border-color: rgba(74, 222, 128, 0.45);
  color: #4ade80;
}

.active-filter-chip.chip-suf {
  background-color: rgba(248, 113, 113, 0.14);
  border-color: rgba(248, 113, 113, 0.45);
  color: #f87171;
}

.active-filter-chip.chip-search {
  background-color: rgba(96, 165, 250, 0.14);
  border-color: rgba(96, 165, 250, 0.45);
  color: #60a5fa;
}

.chip-slot-tag {
  font-size: 10px;
  opacity: 0.72;
  font-weight: 500;
}

.chip-close {
  font-size: 13px;
  line-height: 1;
  opacity: 0.75;
}
</style>