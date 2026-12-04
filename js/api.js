const loader = document.querySelector("#loader");
let pendingRequests = 0; // le loader reste affiché tant qu'au moins une requête est en cours

const API_URL = "https://api.deadlock-api.com";
const getHeroes = () => getJSON("v1/assets/heroes", { only_active: true, language: "french" });
const getHero = (id) => getJSON(`v1/assets/heroes/${id}`, { language: "french" });
const getItem = (n) => getJSON(`v1/assets/items/${n}`, { language: "french" });
const getItemsByHero = (id) => getJSON(`v1/assets/items/by-hero-id/${id}`, { language: "french" });
const getAbilityStats = (id) => getJSON("v1/analytics/ability-order-stats", { hero_id: id, game_mode: "normal", min_matches: 100, language: "french" });

async function getJSON(endpoint, params = {}) {
    // On transforme les paramètres stockés dans un objet en un string
    const query = Object.entries(params)
        .map(([key, value]) => `${key}=${value}`)
        .join("&");

    const url = query ? `${API_URL}/${endpoint}?${query}` : `${API_URL}/${endpoint}`;

    pendingRequests++;
    loader.hidden = false;

    try {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status} on ${endpoint}`);
        }

        const data = await response.json();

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