// Vue héros : remplit la fiche, dessine l'arbre (tree-svg.js), lance son animation (tree-animation.js)
// et prépare la sélection des branches (tree-selection.js).

function renderAbilities(list, abilities) {
    let html = abilities
    .map((ability) => 
                    `<li class="ability">
                        <img class="ability-icon" src="${ability.image}" alt="${ability.name}">
                        <div class="ability-text">
                            <h3 class="ability-name">${ability.name}</h3>
                            <p class="ability-desc">${ability.description === "" ? "Aucune description disponible." : ability.description}</p>
                        </div>  
                    </li>`
    ).join("");
    list.innerHTML = html;
}

// Stats globales du héros. totals = undefined si aucune donnée : les tuiles affichent un tiret
function renderGlobalStats(list, totals) {
    const values = {
        winrate: totals && `${formatNumber(totals.winrate * 100, 1)} %`,
        matches: totals && formatNumber(totals.matches),
        sequences: totals && formatNumber(totals.sequences)
    };

    for (const [name, value] of Object.entries(values)) {
        list.querySelector(`[data-stat="${name}"]`).textContent = value ?? "—";
    }
}

// Remplit la vue. tree = résultat de computeTree, null si aucune donnée
function renderHeroView(view, hero, abilities, tree) {
    view.style.setProperty("--hex", hero.colors.style_hex);
    view.style.setProperty("--rgb", hero.colors.style.join(" "));

    view.querySelector(".hero-eyebrow").textContent = `Héros · #${hero.id}`;
    view.querySelector(".hero-name").textContent = hero.name;
    view.querySelector(".hero-tags").innerHTML = hero.tags
        .map(tag => `<span class="char-tag">${tag}</span>`)
        .join("");

    const modelViewer = view.querySelector(".hero-model");
    modelViewer.setAttribute("src", hero.models.hero_select);

    // Le lore de l'API contient des <br> : on garde le premier paragraphe seulement
    const lore = hero.description?.lore ?? "Pas de description disponible.";
    let loreArray = lore.split(/<br\s*\/?>\s*<br\s*\/?>/);
    view.querySelector(".hero-lore").innerHTML = loreArray[0];
    extendBtn.hidden = loreArray.length <= 1;
    view.querySelector(".hero-lore-extended").innerHTML = loreArray
        .slice(1)
        .map(paragraphe => `<p>${paragraphe}</p>`)
        .join("<br>");
    toggleLore(false);

    renderAbilities(view.querySelector(".ability-list"), abilities);
    renderGlobalStats(view.querySelector(".hero-stats"), tree?.totals);

    const svg = view.querySelector(".tree-svg");
    const drawing = drawTree(svg, hero, abilities, tree);
    setupSelection(svg, abilities, tree, drawing.items); // avant l'animation : les zones de clic reprennent les tracés finaux
    animateTree(drawing);

    document.title = `${hero.name} · SAE3D03`;
}

const extendBtn = document.querySelector("#extendBtn");
const extendedLore = document.querySelector(".hero-lore-extended");

// Déplie ou replie la suite du lore (repliée à chaque changement de héros)
function toggleLore(open) {
    extendedLore.classList.toggle("hidden", !open);
    extendBtn.textContent = open ? "Voir moins" : "Voir plus";
}

extendBtn.addEventListener("click", () => toggleLore(extendedLore.classList.contains("hidden")));
