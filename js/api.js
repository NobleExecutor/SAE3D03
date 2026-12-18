const loader = document.querySelector("#loader");
let pendingRequests = 0; // le loader reste affiché tant qu'au moins une requête est en cours

const API_URL = "https://api.deadlock-api.com";
const getHeroes = () => getJSON("v1/assets/heroes", { only_active: true, language: "french" });
const getHero = (id) => getJSON(`v1/assets/heroes/${id}`, { language: "french" });
const getItem = (n) => getJSON(`v1/assets/items/${n}`, { language: "french" });
const getItemsByHero = (id) => getJSON(`v1/assets/items/by-hero-id/${id}`, { language: "french" });
const getAbilityStats = (id) => getJSON("v1/analytics/ability-order-stats", { hero_id: id, game_mode: "normal", min_matches: 100, language: "french" });

// Cache des réponses : clé = URL complète (paramètres compris).
// La Map garde les promesses, donc deux appels simultanés à la même URL partagent la même requête.
const memoryCache = new Map();
const MAX_STORED_LENGTH = 1_200_000; // en caractères : sessionStorage est limité à environ 5 millions par site

// Attente (ms) avant chaque nouvel essai après une erreur 429
const RETRY_DELAYS = [2000, 4000];

function getJSON(endpoint, params = {}) {
    // On transforme les paramètres stockés dans un objet en un string
    const query = Object.entries(params)
        .map(([key, value]) => `${key}=${value}`)
        .join("&");

    const url = query ? `${API_URL}/${endpoint}?${query}` : `${API_URL}/${endpoint}`;

    if (!memoryCache.has(url)) {
        const stored = readStored(url);
        const request = stored ? Promise.resolve(stored) : requestJSON(url);

        memoryCache.set(url, request);
        request.catch(() => memoryCache.delete(url)); // un échec ne doit pas rester en cache
    }

    return memoryCache.get(url);
}

// Lit une réponse gardée dans sessionStorage (null si absente ou illisible)
function readStored(url) {
    try {
        return JSON.parse(sessionStorage.getItem(url));
    } catch {
        return null;
    }
}

// Garde une réponse dans sessionStorage ; si elle est trop grosse ou s'il n'y a plus de place, elle reste en mémoire seulement
function writeStored(url, text) {
    if (text.length > MAX_STORED_LENGTH) return;

    try {
        sessionStorage.setItem(url, text);
    } catch (error) {
        console.warn(`Réponse gardée en mémoire seulement : ${error.name}`);
    }
}

// Durée d'attente après un 429 : celle demandée par l'API (en-tête Retry-After, en secondes), sinon le délai fixe
function retryDelay(response, attempt) {
    const seconds = parseInt(response.headers.get("Retry-After"), 10);
    return Number.isNaN(seconds) ? RETRY_DELAYS[attempt] : seconds * 1000;
}

async function requestJSON(url) {
    pendingRequests++;
    loader.hidden = false;

    try {
        let response = await fetch(url);

        for (let attempt = 0; response.status === 429 && attempt < RETRY_DELAYS.length; attempt++) {
            const delay = retryDelay(response, attempt);
            await new Promise(resolve => setTimeout(resolve, delay));
            response = await fetch(url);
        }

        if (!response.ok) {
            throw new Error(`HTTP ${response.status} on ${url}`);
        }

        const text = await response.text();
        const data = JSON.parse(text);
        writeStored(url, text);

        return data;
    }

    catch (error) {
        console.error(`Error fetching data: ${error}`);
        throw error;
    }

    // Enlève le loader quand plus aucune requête n'est en cours (réussies ou non)
    finally {
        pendingRequests--;
        if (pendingRequests === 0) loader.hidden = true;
    }
}
