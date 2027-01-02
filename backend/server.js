const express = require('express');
const cors = require('cors');
const axios = require('axios');
const fs = require('fs/promises');
const path = require('path');

const app = express();
const port = 3001;

const CACHE_DIR = path.join(__dirname, 'cache');
// Асинхронное создание директории кэша при старте
fs.mkdir(CACHE_DIR, { recursive: true }).catch(console.error);

app.use(cors());
app.use(express.json());

// Ручки для сохранения данных, перенесенные из плагина Vite
app.post('/save-bonus-data', async (req, res) => {
    const filePath = path.resolve(__dirname, '..', 'frontend', 'public', 'bonus-craft-data.json');
    try {
        const dataToSave = JSON.stringify(req.body, null, 2);
        await fs.writeFile(filePath, dataToSave, 'utf8');
        res.status(200).json({ message: 'Data saved successfully' });
    } catch (error) {
        console.error('Error saving bonus data:', error);
        res.status(500).json({ message: 'Failed to save bonus data' });
    }
});

app.post('/save-materials-market-data', async (req, res) => {
    const filePath = path.resolve(__dirname, '..', 'frontend', 'public', 'materials-market-data.json');
    try {
        const dataToSave = JSON.stringify(req.body, null, 2);
        await fs.writeFile(filePath, dataToSave, 'utf8');
        res.status(200).json({ message: 'Data saved successfully' });
    } catch (error) {
        console.error('Error saving materials market data:', error);
        res.status(500).json({ message: 'Failed to save materials market data' });
    }
});


const CLIENT_ID = '42';
const CLIENT_SECRET = 'EXPdWXDOfW0jbpqkIjLgboegeajmjNGqjTgiHckg';
const STALCRAFT_API_URL = 'https://eapi.stalcraft.net';
const OAUTH_URL = 'https://exbo.net/oauth/token';

let accessToken = null;
let tokenExpiresAt = null;

async function getAccessToken() {
    if (accessToken && tokenExpiresAt && new Date() < tokenExpiresAt) {
        return accessToken;
    }

    try {
        const params = new URLSearchParams();
        params.append('client_id', CLIENT_ID);
        params.append('client_secret', CLIENT_SECRET);
        params.append('grant_type', 'client_credentials');
        params.append('scope', '');

        const response = await axios.post(OAUTH_URL, params, {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            }
        });

        const { access_token, expires_in } = response.data;
        accessToken = access_token;
        // Set expiry to 1 minute before actual expiry to be safe
        tokenExpiresAt = new Date(new Date().getTime() + (expires_in - 60) * 1000);
        console.log('New access token obtained.');
        return accessToken;
    } catch (error) {
        console.error('Error getting access token:', error.response ? error.response.data : error.message);
        accessToken = null;
        tokenExpiresAt = null;
        throw new Error('Could not retrieve access token');
    }
}

app.get('/api/auction/:region/:itemId/lots', async (req, res) => {
    try {
        const { region, itemId } = req.params;
        const token = await getAccessToken();

        const apiUrl = `${STALCRAFT_API_URL}/${region}/auction/${itemId}/lots`;
        const limit = 200;

        const makeRequest = (offset) => axios.get(apiUrl, {
            headers: { 'Authorization': `Bearer ${token}` },
            params: {
                limit,
                offset,
                sort: 'buyout_price',
                order: 'asc', // Sort ascending by buyout price
                additional: 'true',
            }
        });

        const initialResponse = await makeRequest(0);
        const { lots, total } = initialResponse.data;
        let allLots = lots;

        if (total > limit) {
            const requestPromises = [];
            for (let offset = limit; offset < total; offset += limit) {
                requestPromises.push(makeRequest(offset));
            }
            
            if (requestPromises.length > 0) {
              const responses = await Promise.all(requestPromises);
              responses.forEach(response => {
                  allLots.push(...response.data.lots);
              });
            }
        }
        
        res.json({ lots: allLots, total: allLots.length });

    } catch (error) {
        const status = error.response?.status || 500;
        const message = error.response?.data?.message || 'Failed to fetch auction data';
        console.error(`Error proxying to Stalcraft API for item ${req.params.itemId}:`, status, message);
        res.status(status).json({ message });
    }
});

const makePriceKey = (p) => {
    const attrs = Array.isArray(p.additional?.attributes)
        ? p.additional.attributes.map(a => `${a.definitionId || ''}:${a.statsRandom ?? ''}`).join(',')
        : '';
    return `${p.time}|${p.price}|${p.amount}|${p.additional?.qlt ?? ''}|${p.additional?.ptn ?? ''}|${attrs}`;
};

// In-memory cache + per-item mutex to prevent concurrent read/write races and file truncation
const historyMemoryCache = new Map();
const historyLocks = new Map();

function withHistoryLock(cacheKey, fn) {
    const prev = historyLocks.get(cacheKey) || Promise.resolve();
    const run = prev.catch(() => {}).then(fn);
    const tracked = run.finally(() => {
        if (historyLocks.get(cacheKey) === tracked) {
            historyLocks.delete(cacheKey);
        }
    });
    historyLocks.set(cacheKey, tracked);
    return run;
}

function getCacheFilePath(region, itemId) {
    const safeRegion = String(region).replace(/[^a-zA-Z0-9_-]/g, '');
    const safeItemId = String(itemId).replace(/[^a-zA-Z0-9_-]/g, '');
    return path.join(CACHE_DIR, `${safeRegion}-${safeItemId}.json`);
}

function buildHistoryMeta(cachedData) {
    const prices = cachedData.prices || [];
    return {
        total: cachedData.total || prices.length,
        cachedCount: prices.length,
        newestTime: prices.length > 0 ? prices[0].time : null,
        oldestTime: prices.length > 0 ? prices[prices.length - 1].time : null,
        updatedAt: cachedData.updatedAt || null,
    };
}

async function loadHistoryData(region, itemId) {
    const cacheKey = `${region}-${itemId}`;
    if (historyMemoryCache.has(cacheKey)) {
        return historyMemoryCache.get(cacheKey);
    }

    const cacheFilePath = getCacheFilePath(region, itemId);
    let cachedData = { total: 0, prices: [], updatedAt: null };
    try {
        const fileContent = await fs.readFile(cacheFilePath, 'utf-8');
        const parsed = JSON.parse(fileContent);
        if (parsed && Array.isArray(parsed.prices)) {
            parsed.prices.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
            cachedData = {
                total: typeof parsed.total === 'number' ? parsed.total : parsed.prices.length,
                prices: parsed.prices,
                updatedAt: parsed.updatedAt || null,
            };
        }
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.warn(`Could not read or parse cache for ${cacheKey}:`, error.message);
            // Backup corrupted file instead of silently overwriting it
            try {
                const backupPath = `${cacheFilePath}.corrupt-${Date.now()}`;
                await fs.rename(cacheFilePath, backupPath);
                console.warn(`Moved corrupt cache file to ${backupPath}`);
            } catch (backupErr) {
                console.error(`Failed to back up corrupt cache for ${cacheKey}:`, backupErr.message);
            }
        }
    }

    historyMemoryCache.set(cacheKey, cachedData);
    return cachedData;
}

async function saveHistoryFileAtomic(region, itemId, cachedData) {
    const cacheFilePath = getCacheFilePath(region, itemId);
    const tmpPath = `${cacheFilePath}.tmp.${process.pid}.${Date.now()}`;
    await fs.mkdir(CACHE_DIR, { recursive: true });
    // Compact JSON is ~2-3x smaller and much faster to read/write than pretty-printed JSON
    await fs.writeFile(tmpPath, JSON.stringify(cachedData), 'utf8');
    await fs.rename(tmpPath, cacheFilePath);
}

async function axiosGetWithRetry(url, config, maxRetries = 3) {
    let lastError;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await axios.get(url, { timeout: 25000, ...config });
        } catch (err) {
            lastError = err;
            const status = err.response?.status;
            // Don't retry client errors except 429 rate limit
            if (status && status >= 400 && status < 500 && status !== 429) {
                throw err;
            }
            if (attempt < maxRetries) {
                const delayMs = 600 * attempt;
                console.warn(`Retry ${attempt}/${maxRetries - 1} for ${url} after ${err.message} (status: ${status || 'network'})`);
                await new Promise(resolve => setTimeout(resolve, delayMs));
            }
        }
    }
    throw lastError;
}

async function syncLatestHistory(region, itemId, cachedData) {
    const token = await getAccessToken();
    const apiUrl = `${STALCRAFT_API_URL}/${region}/auction/${itemId}/history`;
    const addedPrices = [];

    if (cachedData.prices.length === 0) {
        console.log(`Cache for ${itemId} is empty. Performing initial fetch.`);
        const response = await axiosGetWithRetry(apiUrl, {
            headers: { 'Authorization': `Bearer ${token}` },
            params: { limit: 200, offset: 0, additional: 'true' }
        });
        const initialPrices = response.data.prices || [];
        cachedData.prices = initialPrices;
        cachedData.total = response.data.total || initialPrices.length;
        addedPrices.push(...initialPrices);
    } else {
        // Fetch ONLY newer deals until we overlap with our newest cached timestamp
        const allNewPrices = [];
        let page = 0;
        const MAX_PAGES_TO_FILL_GAP = 50;
        let latestApiTotal = 0;
        const latestCachedTimestamp = new Date(cachedData.prices[0].time).getTime();

        while (page < MAX_PAGES_TO_FILL_GAP) {
            const apiOffset = page * 200;
            console.log(`Syncing new deals for ${itemId}, page ${page + 1} (offset ${apiOffset}).`);
            const response = await axiosGetWithRetry(apiUrl, {
                headers: { 'Authorization': `Bearer ${token}` },
                params: { limit: 200, offset: apiOffset, additional: 'true' }
            });
            const fetchedPrices = response.data.prices || [];
            if (page === 0) {
                latestApiTotal = response.data.total || 0;
            }
            if (fetchedPrices.length === 0) break;

            allNewPrices.push(...fetchedPrices);
            const lastFetchedTimestamp = new Date(fetchedPrices[fetchedPrices.length - 1].time).getTime();
            if (lastFetchedTimestamp <= latestCachedTimestamp) {
                console.log(`Overlap found for ${itemId} on page ${page + 1}. Stopping sync.`);
                break;
            }
            page++;
            if (page >= MAX_PAGES_TO_FILL_GAP) {
                console.warn(`Max sync pages reached for ${itemId} without overlap.`);
            }
        }

        const priceMap = new Map(cachedData.prices.map(p => [makePriceKey(p), p]));
        for (const p of allNewPrices) {
            const key = makePriceKey(p);
            if (!priceMap.has(key)) {
                priceMap.set(key, p);
                addedPrices.push(p);
            }
        }
        cachedData.prices = Array.from(priceMap.values());
        cachedData.total = latestApiTotal > cachedData.total ? latestApiTotal : cachedData.total;
    }

    cachedData.prices.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
    cachedData.updatedAt = new Date().toISOString();
    await saveHistoryFileAtomic(region, itemId, cachedData);
    return addedPrices;
}

// Instant read of everything currently stored in backend/cache/{region}-{itemId}.json (0 API calls)
app.get('/api/auction/:region/:itemId/history/cache', async (req, res) => {
    const { region, itemId } = req.params;
    const cacheKey = `${region}-${itemId}`;
    try {
        const result = await withHistoryLock(cacheKey, async () => {
            const cachedData = await loadHistoryData(region, itemId);
            return {
                ...buildHistoryMeta(cachedData),
                prices: cachedData.prices,
            };
        });
        res.json(result);
    } catch (error) {
        console.error(`Failed to read history cache for ${cacheKey}:`, error.message);
        res.status(500).json({ message: 'Failed to read cached history' });
    }
});

// Smart incremental sync: fetches ONLY new deals since the newest record in the file
app.post('/api/auction/:region/:itemId/history/sync', async (req, res) => {
    const { region, itemId } = req.params;
    const cacheKey = `${region}-${itemId}`;
    try {
        const result = await withHistoryLock(cacheKey, async () => {
            const cachedData = await loadHistoryData(region, itemId);
            const addedPrices = await syncLatestHistory(region, itemId, cachedData);
            return {
                ...buildHistoryMeta(cachedData),
                addedCount: addedPrices.length,
                newPrices: addedPrices,
            };
        });
        res.json(result);
    } catch (error) {
        const status = error.response?.status || 500;
        const message = error.response?.data?.message || 'Failed to sync price history';
        console.error(`Error syncing history for ${cacheKey}:`, status, message);
        res.status(status).json({ message });
    }
});

app.get('/api/auction/:region/:itemId/history', async (req, res) => {
    const { region, itemId } = req.params;
    const limit = parseInt(req.query.limit, 10) || 200;
    const offset = parseInt(req.query.offset, 10) || 0;
    const cacheKey = `${region}-${itemId}`;
    const isRefresh = offset === 0;

    try {
        const result = await withHistoryLock(cacheKey, async () => {
            const cachedData = await loadHistoryData(region, itemId);
            let modified = false;

            if (isRefresh) {
                console.log(`Refreshing history for ${itemId}. Fetching latest data to merge.`);
                await syncLatestHistory(region, itemId, cachedData);
            } else {
                const hasAllDataInCache = cachedData.total > 0 && cachedData.prices.length >= cachedData.total;
                const cacheCanSatisfyRequest = cachedData.prices.length >= offset + limit;

                if (!hasAllDataInCache && !cacheCanSatisfyRequest) {
                    const token = await getAccessToken();
                    const apiUrl = `${STALCRAFT_API_URL}/${region}/auction/${itemId}/history`;
                    const apiOffset = cachedData.prices.length;
                    console.log(`Fetching older history for ${itemId} from API. apiOffset: ${apiOffset}`);

                    const response = await axiosGetWithRetry(apiUrl, {
                        headers: { 'Authorization': `Bearer ${token}` },
                        params: { limit: 200, offset: apiOffset, additional: 'true' }
                    });

                    const olderPrices = response.data.prices || [];
                    const priceMap = new Map(cachedData.prices.map(p => [makePriceKey(p), p]));
                    olderPrices.forEach(p => priceMap.set(makePriceKey(p), p));
                    cachedData.prices = Array.from(priceMap.values());
                    if (response.data.total && response.data.total > cachedData.total) {
                        cachedData.total = response.data.total;
                    }
                    cachedData.prices.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
                    cachedData.updatedAt = new Date().toISOString();
                    modified = true;
                }
            }

            if (modified) {
                await saveHistoryFileAtomic(region, itemId, cachedData);
            }

            return {
                total: cachedData.total,
                prices: cachedData.prices.slice(offset, offset + limit),
            };
        });

        res.json(result);
    } catch (error) {
        const status = error.response?.status || 500;
        const message = error.response?.data?.message || 'Failed to fetch price history';
        console.error(`Error proxying to Stalcraft API for item history ${itemId}:`, status, message);

        const cachedData = historyMemoryCache.get(cacheKey);
        const fallbackSlice = cachedData ? cachedData.prices.slice(offset, offset + limit) : [];
        if (fallbackSlice.length > 0 && !isRefresh) {
            console.warn(`API call failed for ${itemId}, serving cached slice.`);
            res.json({
                total: cachedData.total,
                prices: fallbackSlice,
            });
        } else {
            res.status(status).json({ message });
        }
    }
});

app.delete('/api/auction/:region/:itemId/history/cache', async (req, res) => {
    const { region, itemId } = req.params;
    const cacheKey = `${region}-${itemId}`;
    const cacheFilePath = getCacheFilePath(region, itemId);

    try {
        await withHistoryLock(cacheKey, async () => {
            historyMemoryCache.delete(cacheKey);
            try {
                await fs.unlink(cacheFilePath);
                console.log(`Cache deleted for item ${itemId} in region ${region}.`);
            } catch (error) {
                if (error.code === 'ENOENT') {
                    console.log(`Cache file not found for item ${itemId} in region ${region}. Considered cleared.`);
                } else {
                    throw error;
                }
            }
        });
        res.status(200).json({ message: 'Cache cleared successfully.' });
    } catch (error) {
        console.error(`Error deleting cache file for item ${itemId}:`, error);
        res.status(500).json({ message: 'Failed to clear cache.' });
    }
});


const STALCRAFT_DB_BASE_URL = 'https://raw.githubusercontent.com/EXBO-Studio/stalcraft-database/main/global';

app.get('/api/stalcraft-db/*', async (req, res) => {
    const rawSubPath = req.params[0] || '';
    const normalizedPath = path.posix.normalize('/' + rawSubPath);

    if (!normalizedPath.startsWith('/icons/') && !normalizedPath.startsWith('/items/')) {
        return res.status(400).json({ message: 'Invalid stalcraft-db path' });
    }

    if (normalizedPath.includes('..')) {
        return res.status(400).json({ message: 'Invalid path' });
    }

    try {
        const response = await axios.get(STALCRAFT_DB_BASE_URL + normalizedPath, {
            responseType: 'arraybuffer',
            timeout: 15000,
        });

        const contentType = response.headers['content-type'] ||
            (normalizedPath.endsWith('.png') ? 'image/png' : 'application/json; charset=utf-8');

        res.set('Content-Type', contentType);
        res.set('Cache-Control', 'public, max-age=86400');
        res.status(200).send(Buffer.from(response.data));
    } catch (error) {
        const status = error.response?.status || 502;
        console.error(`Error proxying stalcraft-db ${normalizedPath}:`, status, error.message);
        res.status(status).json({ message: 'Failed to fetch asset from stalcraft-database' });
    }
});

app.listen(port, () => {
    console.log(`Backend proxy server listening at http://localhost:${port}`);
});