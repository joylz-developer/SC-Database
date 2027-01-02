import type {
  ItemSummary,
  RecipeData,
  FullItemData,
  BonusData,
  AuctionLot,
  PriceHistoryResponse,
  MaterialsMarketData,
} from "../types/stalcraft"; // Импорт типов данных

// Базовый URL для доступа к данным (проксируется через backend на GitHub)
export const GITHUB_BASE_URL = "/api/stalcraft-db";

export const API_BASE_URL = "";

/**
 * Асинхронно загружает список всех предметов.
 * @returns Promise, который разрешается массивом ItemSummary.
 */
export async function fetchItems(): Promise<ItemSummary[]> {
  try {
    const response = await fetch("/items.json"); // Загрузка из папки public
    if (!response.ok) {
      throw new Error(
        `HTTP error! status: ${response.status} while fetching items.json`
      );
    }
    return await response.json();
  } catch (error) {
    console.error("Failed to fetch items:", error);
    throw error; // Перебрасываем ошибку, чтобы ее обработал компонент
  }
}

/**
 * Асинхронно загружает данные о рецептах.
 * @returns Promise, который разрешается объектом RecipeData.
 */
export async function fetchRecipes(): Promise<RecipeData> {
  try {
    const response = await fetch("/recipes.json"); // Загрузка из папки public
    if (!response.ok) {
      throw new Error(
        `HTTP error! status: ${response.status} while fetching recipes.json`
      );
    }
    const data = await response.json();
    if (data && Array.isArray(data.recipes)) {
      return data as RecipeData;
    }
    console.warn("Unexpected recipes.json format, attempting to adapt.");
    return { recipes: [], perks: [] };
  } catch (error) {
    console.error("Failed to fetch recipes:", error);
    throw error;
  }
}

/**
 * Асинхронно загружает данные о бонусах крафта.
 * @returns Promise, который разрешается объектом BonusData.
 */
export async function fetchBonusData(): Promise<BonusData> {
  try {
    const response = await fetch("/bonus-craft-data.json");
    if (!response.ok) {
      if (response.status === 404) {
        console.warn(
          "bonus-craft-data.json not found, returning empty object."
        );
        return {};
      }
      throw new Error(
        `HTTP error! status: ${response.status} while fetching bonus-craft-data.json`
      );
    }
    const data = await response.json();
    return data || {};
  } catch (error) {
    console.error("Failed to fetch bonus craft data:", error);
    return {}; // Возвращаем пустой объект при ошибке, чтобы предотвратить сбой приложения
  }
}

/**
 * Асинхронно сохраняет данные о бонусах крафта через сервер разработки.
 * @param data - Объект BonusData для сохранения.
 */
export async function saveBonusData(data: BonusData): Promise<void> {
  try {
    const response = await fetch(`${API_BASE_URL}/save-bonus-data`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      throw new Error(
        `HTTP error! status: ${response.status} while saving bonus-craft-data.json`
      );
    }
    console.log("Bonus data saved successfully.");
  } catch (error) {
    console.error("Failed to save bonus data:", error);
    throw error;
  }
}

/**
 * Асинхронно загружает детальную информацию о конкретном предмете.
 * @param path - Относительный путь к JSON-файлу предмета.
 * @returns Promise, который разрешается объектом FullItemData.
 */
export async function fetchItemDetails(path: string): Promise<FullItemData> {
  try {
    const response = await fetch(GITHUB_BASE_URL + path); // Запрос к GitHub API
    if (!response.ok) {
      throw new Error(
        `HTTP error! status: ${response.status} while fetching ${path}`
      );
    }
    return await response.json();
  } catch (error) {
    console.error(`Failed to fetch item details for ${path}:`, error);
    throw error; // Перебрасываем ошибку
  }
}

const AUCTION_LOTS_CACHE_TTL_MS = 60_000;
const auctionLotsCache = new Map<string, { data: AuctionLot[]; fetchedAt: number }>();
const auctionLotsInFlight = new Map<string, Promise<AuctionLot[]>>();

/**
 * Fetches auction lots for a specific item with a short in-memory cache.
 * @param itemId The ID of the item.
 * @param forceRefresh Bypass cache and request fresh lots from the backend.
 * @returns A promise that resolves to an array of auction lots.
 */
export async function fetchAuctionLots(itemId: string, forceRefresh = false): Promise<AuctionLot[]> {
  if (!forceRefresh) {
    const cached = auctionLotsCache.get(itemId);
    if (cached && Date.now() - cached.fetchedAt < AUCTION_LOTS_CACHE_TTL_MS) {
      return cached.data;
    }
    const existingRequest = auctionLotsInFlight.get(itemId);
    if (existingRequest) {
      return existingRequest;
    }
  }

  const requestPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/auction/ru/${itemId}/lots`);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          `Failed to fetch auction lots: ${
            errorData.message || response.statusText
          }`
        );
      }
      const data = await response.json();

      const lots: AuctionLot[] =
        data && Array.isArray(data.lots)
          ? data.lots.map((lot: any, index: number) => ({
              lotId:
                (lot.lot_id ?? lot.lotId) ||
                `${lot.start_time ?? lot.startTime}-${
                  lot.buyout_price ?? lot.buyoutPrice
                }-${index}`,
              itemId: lot.item_id ?? lot.itemId,
              amount: lot.amount,
              startPrice: lot.start_price ?? lot.startPrice,
              currentPrice: lot.current_price ?? lot.currentPrice,
              buyoutPrice: lot.buyout_price ?? lot.buyoutPrice,
              startTime: lot.start_time ?? lot.startTime,
              endTime: lot.end_time ?? lot.endTime,
              additional: lot.additional,
            }))
          : [];

      auctionLotsCache.set(itemId, { data: lots, fetchedAt: Date.now() });
      return lots;
    } catch (error) {
      console.error(`Failed to fetch auction lots for ${itemId}:`, error);
      return [];
    } finally {
      auctionLotsInFlight.delete(itemId);
    }
  })();

  auctionLotsInFlight.set(itemId, requestPromise);
  return requestPromise;
}

export async function fetchPriceHistory(itemId: string, region: string = 'ru', limit: number = 200, offset: number = 0): Promise<PriceHistoryResponse> {
    try {
        const response = await fetch(`${API_BASE_URL}/api/auction/${region}/${itemId}/history?limit=${limit}&offset=${offset}`);
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`API error: ${errorData.message || response.statusText}`);
        }
        const apiData: PriceHistoryResponse = await response.json();
        return apiData;
    } catch (apiError) {
        console.error(`Error fetching price history for ${itemId} from backend:`, apiError);
        throw apiError; 
    }
}

export interface CachedHistoryResponse extends PriceHistoryResponse {
    cachedCount: number;
    newestTime: string | null;
    oldestTime: string | null;
    updatedAt: string | null;
}

export interface SyncHistoryResponse {
    total: number;
    cachedCount: number;
    newestTime: string | null;
    oldestTime: string | null;
    updatedAt: string | null;
    addedCount: number;
    newPrices: PriceHistoryResponse['prices'];
}

export async function fetchCachedPriceHistory(itemId: string, region: string = 'ru'): Promise<CachedHistoryResponse> {
    const response = await fetch(`${API_BASE_URL}/api/auction/${region}/${itemId}/history/cache`);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Cache read error: ${errorData.message || response.statusText}`);
    }
    return response.json();
}

export async function syncNewPriceHistory(itemId: string, region: string = 'ru'): Promise<SyncHistoryResponse> {
    const response = await fetch(`${API_BASE_URL}/api/auction/${region}/${itemId}/history/sync`, {
        method: 'POST',
    });
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Sync error: ${errorData.message || response.statusText}`);
    }
    return response.json();
}


/**
 * Fetches materials market data.
 */
export async function fetchMaterialsMarketData(): Promise<MaterialsMarketData> {
  try {
    const response = await fetch("/materials-market-data.json");
    if (!response.ok) {
      if (response.status === 404) {
        return {};
      }
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    return data || {};
  } catch (error) {
    console.error("Failed to fetch materials market data:", error);
    return {};
  }
}

/**
 * Saves materials market data.
 * @param data The data to save.
 */
export async function saveMaterialsMarketData(data: MaterialsMarketData): Promise<void> {
  try {
    const response = await fetch(`${API_BASE_URL}/save-materials-market-data`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
  } catch (error) {
    console.error("Failed to save materials market data:", error);
    throw error;
  }
}
