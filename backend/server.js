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

app.get('/api/auction/:region/:itemId/history', async (req, res) => {
    const { region, itemId } = req.params;
    const limit = parseInt(req.query.limit, 10) || 200;
    const offset = parseInt(req.query.offset, 10) || 0;

    const cacheFilePath = path.join(CACHE_DIR, `${region}-${itemId}.json`);
    let cachedData = { total: 0, prices: [] };

    try {
        const fileContent = await fs.readFile(cacheFilePath, 'utf-8');
        cachedData = JSON.parse(fileContent);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.warn(`Could not read or parse cache for ${itemId}:`, error.message);
        }
    }

    const isRefresh = offset === 0;

    try {
        const token = await getAccessToken();
        const apiUrl = `${STALCRAFT_API_URL}/${region}/auction/${itemId}/history`;

        if (isRefresh) {
            console.log(`Refreshing history for ${itemId}. Fetching latest data to merge.`);

            if (cachedData.prices.length === 0) {
                console.log(`Cache for ${itemId} is empty. Performing initial fetch.`);
                const response = await axios.get(apiUrl, {
                    headers: { 'Authorization': `Bearer ${token}` },
                    params: { limit: 200, offset: 0, additional: 'true' }
                });
                cachedData.prices = response.data.prices;
                cachedData.total = response.data.total;
            } else {
                // Cache exists, fetch new data until we find an overlap with the cached data.
                const allNewPrices = [];
                let page = 0;
                const MAX_PAGES_TO_FILL_GAP = 50; // Safeguard: Fetch up to 10,000 items to find the overlap.
                let latestApiTotal = 0;
                
                // Cache is sorted descending by time, so first item is the latest.
                const latestCachedTimestamp = new Date(cachedData.prices[0].time).getTime();

                while (page < MAX_PAGES_TO_FILL_GAP) {
                    const apiOffset = page * 200;
                    console.log(`Fetching page ${page + 1} for ${itemId} to find overlap.`);
                    
                    const response = await axios.get(apiUrl, {
                        headers: { 'Authorization': `Bearer ${token}` },
                        params: { limit: 200, offset: apiOffset, additional: 'true' }
                    });

                    const fetchedPrices = response.data.prices;
                    if (page === 0) {
                        latestApiTotal = response.data.total;
                    }

                    if (fetchedPrices.length === 0) {
                        break; // No more new data from API.
                    }

                    allNewPrices.push(...fetchedPrices);

                    // The API returns prices sorted from newest to oldest.
                    // If the last item in the fetched page is older than or equal to our newest cached item,
                    // we have found the overlap and can stop fetching.
                    const lastFetchedTimestamp = new Date(fetchedPrices[fetchedPrices.length - 1].time).getTime();
                    if (lastFetchedTimestamp <= latestCachedTimestamp) {
                        console.log(`Overlap found for ${itemId} on page ${page + 1}. Stopping fetch.`);
                        break;
                    }
                    
                    page++;
                    if (page >= MAX_PAGES_TO_FILL_GAP) {
                        console.warn(`Max pages reached for ${itemId} without finding an overlap. The cache might have a significant gap.`);
                    }
                }

                // Merge new data with cached data, ensuring no duplicates.
                const priceMap = new Map(cachedData.prices.map(p => [p.time, p]));
                allNewPrices.forEach(p => priceMap.set(p.time, p));
                
                cachedData.prices = Array.from(priceMap.values());
                // Update total count if the API reports a higher number than what we had cached.
                cachedData.total = latestApiTotal > cachedData.total ? latestApiTotal : cachedData.total;
            }
        } else {
            // "Load more" request (scrolling down)
            const hasAllDataInCache = cachedData.total > 0 && cachedData.prices.length >= cachedData.total;
            const cacheCanSatisfyRequest = cachedData.prices.length >= offset + limit;

            if (!hasAllDataInCache && !cacheCanSatisfyRequest) {
                const apiOffset = cachedData.prices.length;
                console.log(`Fetching older history for ${itemId} from API. apiOffset: ${apiOffset}`);
                
                const response = await axios.get(apiUrl, {
                    headers: { 'Authorization': `Bearer ${token}` },
                    params: { limit: 200, offset: apiOffset, additional: 'true' }
                });

                const olderPrices = response.data.prices;
                const priceMap = new Map(cachedData.prices.map(p => [p.time, p]));
                olderPrices.forEach(p => priceMap.set(p.time, p));
                cachedData.prices = Array.from(priceMap.values());
                // Total is updated on refresh, no need to update it here.
            }
        }
        
        // Always re-sort to maintain descending time order after any modification
        cachedData.prices.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

        fs.writeFile(cacheFilePath, JSON.stringify(cachedData, null, 2)).catch(err => {
            console.error(`Failed to write cache for ${itemId}:`, err);
        });

        res.json({
            total: cachedData.total,
            prices: cachedData.prices.slice(offset, offset + limit)
        });

    } catch (error) {
        const status = error.response?.status || 500;
        const message = error.response?.data?.message || 'Failed to fetch price history';
        console.error(`Error proxying to Stalcraft API for item history ${itemId}:`, status, message);
        
        if (cachedData.prices.length > 0 && !isRefresh) {
            console.warn(`API call failed for ${itemId}, serving stale data from cache.`);
            res.json({
                total: cachedData.total,
                prices: cachedData.prices.slice(offset, offset + limit)
            });
        } else {
            res.status(status).json({ message });
        }
    }
});

app.delete('/api/auction/:region/:itemId/history/cache', async (req, res) => {
    const { region, itemId } = req.params;
    const cacheFilePath = path.join(CACHE_DIR, `${region}-${itemId}.json`);

    try {
        await fs.unlink(cacheFilePath);
        console.log(`Cache deleted for item ${itemId} in region ${region}.`);
        res.status(200).json({ message: 'Cache cleared successfully.' });
    } catch (error) {
        if (error.code === 'ENOENT') {
            console.log(`Cache file not found for item ${itemId} in region ${region}. Considered cleared.`);
            res.status(200).json({ message: 'Cache was already empty.' });
        } else {
            console.error(`Error deleting cache file for item ${itemId}:`, error);
            res.status(500).json({ message: 'Failed to clear cache.' });
        }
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