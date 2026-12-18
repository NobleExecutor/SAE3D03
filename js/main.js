const landing = document.querySelector(".landing");
const heroView = document.querySelector("#heroView");

// Numéro de la navigation en cours : évite qu'une réponse tardive écrase une navigation plus récente
let currentRoute = 0;

// Fonction de routing pour récupérer l'ID héro dans l'URL sans avoir à changer de page
async function route() {
    const routeId = ++currentRoute;
    const match = location.hash.match(/^#hero-(\d+)$/); // -> https://regex101.com

    if (!match) {
        landing.hidden = false;
        heroView.hidden = true;
        document.title = "SAE3D03";
        return;
    }

    // La landing reste affichée derrière le loader (géré par getJSON) le temps des requêtes
    heroView.hidden = true;

    try {
        const heroInfo = await loadHero(match[1]);
        if (routeId !== currentRoute) return; // une autre navigation a pris le relais

        renderHeroView(heroView, heroInfo.hero, heroInfo.abilities, heroInfo.tree);
        landing.hidden = true;
        heroView.hidden = false;
        window.scrollTo(0, 0);
    } catch (error) {
        console.error(error);
        if (routeId !== currentRoute) return;
        location.hash = ""; // en cas d'échec, retour à la landing
    }
}

window.addEventListener("hashchange", route);
route();
