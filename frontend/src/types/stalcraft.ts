// Базовая структура для перевода текста
interface Translation {
  type: "translation";
  key: string; // Ключ для перевода
  args: Record<string, any>; // Аргументы для форматирования строки перевода
  lines: {
    // Тексты на разных языках
    ru: string;
    en: string;
    es?: string;
    fr?: string;
  };
}

// Краткая информация о предмете, как в items.json
export interface ItemSummary {
  data: string; // Путь к полному JSON файлу предмета, например, "/items/medicine/9mmq.json"
  icon: string; // Путь к иконке, например, "/icons/medicine/9mmq.png"
  name: Translation; // Название предмета
  color: string; // Цвет, связанный с предметом, например, "DEFAULT", "RANK_NEWBIE"
  status: {
    state: string; // Статус предмета, например, "NON_DROP" (не выпадает)
  };
}

// Тип для карты предметов, где ключ - ID предмета, значение - ItemSummary
export type ItemsByIdMap = Record<string, ItemSummary>;

// Структура для ингредиента или результата в рецепте
export interface RecipeItem {
  item: string; // ID предмета, например, "9mmq"
  amount: number; // Количество
  name?: string; // Название предмета, добавляется динамически для отображения
  itemData?: ItemSummary; // Данные о предмете, добавляются динамически для отображения
}

// Структура для требований рецепта (перки, особенности верстака)
interface RecipeRequirements {
  perks?: Record<string, number>; // Например, { "ammunition": 1 } (требуется перк "Боеприпасы" 1 уровня)
  features?: string[]; // Например, ["workbench", "precise_tools"] (требуется верстак и точные инструменты)
}

// Структура для одного рецепта
export interface Recipe {
  bench: string; // Тип верстака, например, "workbench"
  category: Translation; // Категория рецепта
  subcategory: Translation; // Подкатегория рецепта
  result: RecipeItem[]; // Список результирующих предметов
  ingredients: RecipeItem[]; // Список ингредиентов
  energy: number; // Затраты энергии на создание
  requirements: RecipeRequirements; // Требования для создания
  resultAmount?: number; // Количество получаемых предметов (если их несколько), добавляется динамически
}

// Информация о перке (специальности) из recipes.json
export interface Perk {
  id: string;
  name: Translation;
  desc: Translation;
}

// Структура для всего содержимого recipes.json
export interface RecipeData {
  perks: Perk[];
  recipes: Recipe[];
}

// Для детальных данных о предмете (загружается из индивидуальных JSON-файлов предметов)

// Элемент информационного блока
export interface InfoElement {
  type: "key-value" | "numeric" | "range" | "text" | "usage" | string; // Тип элемента (string для любых других типов)
  key?: Translation; // Ключ (для типа key-value)
  value?: Translation; // Значение (для типа key-value)
  name?: Translation; // Название (для типа numeric, range)
  formatted?: {
    // Форматированные значения
    value?: Translation;
    nameColor?: string; // Цвет названия
    valueColor?: string; // Цвет значения
  };
  text?: Translation; // Текст (для типа text)
}

// Информационный блок
interface InfoBlock {
  type: string; // Тип блока, например, "list", "generic"
  elements?: InfoElement[]; // Элементы внутри блока
}

// Полные данные о предмете
export interface FullItemData {
  id: string; // ID предмета
  name: Translation; // Название предмета
  infoBlocks?: InfoBlock[]; // Массив информационных блоков
  icon?: string; // Добавлено, так как может использоваться для отображения в recipe-only view
}

// Определяет режим отображения для ItemDetails
export type ViewMode = "full" | "recipeOnly";

export interface BillOfMaterialsResult {
  rawMaterials: Map<
    string,
    { amount: number; summary: ItemSummary | undefined }
  >;
  totalEnergy: number;
  surplusMaterials: Map<
    string,
    { amount: number; summary: ItemSummary | undefined }
  >;
  ownedSkippedMaterials: Map<
    string,
    {
      amount: number;
      summary: ItemSummary | undefined;
    }
  >;
  cyclicMaterials?: Set<string>;
  cyclicReasons?: Map<string, string[]>;
}

// Типы данных для бонусного крафта
export type BonusType = 'none' | 'percentage' | 'fixed' | null;

export interface BonusRule {
  type: BonusType;
  value: number | null;
  name?: string; // Название предмета, добавляется при экспорте
}

// Ключ - это ID предмета (itemId).
// Старые форматы (индекс рецепта, itemId-recipeIndex) поддерживаются при импорте для обратной совместимости.
export type BonusData = Record<string, BonusRule>;

export interface AuctionLot {
  lotId: string;
  itemId: string;
  amount: number;
  startPrice?: number | null;
  currentPrice?: number | null;
  buyoutPrice?: number | null;
  startTime: string;
  endTime: string;
  additional: Record<string, any>;
  remainingTime?: string;
  position?: number;
  pricePerUnit?: number;
}

export interface AuctionLotGroup {
  isGroup: true;
  groupId: string;
  lots: AuctionLot[];
  amount: number;
  buyoutPrice: number;
  pricePerUnit: number;
  count: number;
  endTime: string;
  remainingTime?: string;
  position?: number;
  lotId?: string; // Для v-for key
}

export type AuctionDataRow = (AuctionLot & { isGroup?: false }) | AuctionLotGroup;


export interface PriceHistoryEntry {
  price: number;
  time: string; // ISO date string
  amount: number;
  additional?: {
    q?: number; // Quality для обычных предметов
    qlt?: number; // Эко-качество для артефактов (0-5)
    ptn?: number; // Уровень улучшения (заточки) предмета
    [key: string]: any;
  };
}

export interface PriceHistoryResponse {
  total: number;
  prices: PriceHistoryEntry[];
}

export interface MarketItem {
  myPrice: number | null;
  auctionPrice: number | null;
  auctionQuantity: number | null;
  useMyPrice: boolean;
  lastFetched: string | null;
  desiredQuantity: number | null;
}

export type MaterialsMarketData = Record<string, MarketItem>;