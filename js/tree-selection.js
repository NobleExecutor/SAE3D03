// Sélection d'une branche : surbrillance dans l'arbre et carte de statistiques.
// setupSelection() est appelée à chaque changement de héros ; les clics et le clavier sont écoutés une seule fois.

const branchCard = document.querySelector(".branch-card");

// Ce qu'il faut pour la sélection du héros affiché : { svg, tree, abilitiesById, items (par clé) }
let selectionContext = null;

function setupSelection(svg, abilities, tree, items) {
    selectionContext = {
        svg,
        tree,
        abilitiesById: new Map(abilities.map(ability => [ability.id, ability])),
        items: new Map(items.map(item => [item.node.key, item]))
    };
    clearSelection();

    // Les rameaux sont fins : un tracé invisible plus large, sous chaque branche, les rend faciles à viser
    const hitAreas = svgEl("g", { class: "tree-hit-areas" });
    for (const { node, path } of items.slice(1)) {
        hitAreas.append(svgEl("path", {
            "data-key": node.key,
            d: path.getAttribute("d"),
            "stroke-width": Math.max(node.width, 26)
        }));
    }
    svg.querySelector(".tree-branches")?.before(hitAreas);

    // Au clavier, on s'arrête une seule fois par branche : sur sa feuille
    for (const { node, badge } of items.slice(1)) {
        if (getBranchLeaf(tree, node.key) !== node.key) continue;

        badge.setAttribute("tabindex", 0);
        badge.setAttribute("role", "button");
        badge.setAttribute("aria-label", `${branchTitle(node)}, ${formatNumber(node.winrate * 100, 1)} % de victoires`);
    }
}

function branchTitle(node) {
    return node.kind === "build" ? `Build complet n° ${node.builds[0]}` : `Variante de ${node.level} points`;
}

// Secondes → « 24:05 »
function formatTime(seconds) {
    const total = Math.round(seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/* ---------- Surbrillance ---------- */

// Sélectionne toute la branche qui passe par le nœud key, de la racine à la feuille
function selectBranch(key) {
    const { svg, tree, items } = selectionContext;

    finishTreeAnimation(); // le halo se cale sur les positions finales
    clearSelection();

    const leaf = items.get(getBranchLeaf(tree, key));
    const halo = svgEl("g", { class: "tree-halo" });

    for (let item = leaf; item.parent; item = item.parent) {
        item.path.classList.add("is-selected");
        item.badge.classList.add("is-selected");

        const badgeRadius = item.node.kind === "build" ? TREE_VIEW.buildRadius : TREE_VIEW.twigRadius;
        halo.append(
            svgEl("path", { d: item.path.getAttribute("d"), "stroke-width": item.node.width + 12 }),
            svgEl("circle", { cx: item.x, cy: item.y, r: badgeRadius + 7 })
        );
    }

    svg.querySelector(".tree-branches").before(halo);
    svg.classList.add("has-selection");
    renderBranchCard(leaf.node);
}

function clearSelection() {
    const { svg } = selectionContext;

    svg.classList.remove("has-selection");
    svg.querySelector(".tree-halo")?.remove();
    svg.querySelectorAll(".is-selected").forEach(element => element.classList.remove("is-selected"));
    branchCard.hidden = true;
}

/* ---------- Carte de statistiques ---------- */

// node = feuille de la branche
function renderBranchCard(node) {
    const { tree, abilitiesById } = selectionContext;
    const stats = getPathStats(tree, node.key);
    const isBuild = node.kind === "build";
    const isComplete = stats.level === TREE_CONFIG.maxLevel;

    branchCard.querySelector(".branch-title").textContent = branchTitle(node);

    branchCard.querySelector(".branch-sequence").innerHTML = stats.sequence
        .map((id, i) => {
            const ability = abilitiesById.get(id);
            const name = ability?.name ?? "Capacité inconnue";
            return `<li title="Point ${i + 1} : ${name}">${ability ? `<img src="${ability.image}" alt="${name}">` : "?"}</li>`;
        })
        .join("");

    // Même couleur que la branche, sans la part terne, pour rester lisible sur la carte
    branchCard.style.setProperty("--winrate", branchColor(node, 0));

    const values = {
        winrate: `${formatNumber(stats.winrate * 100, 1)} %`,
        delta: `${formatDelta(stats.delta)} vs moyenne du niveau ${stats.level}`,
        matches: formatNumber(stats.matches),
        // Un joueur peut figurer dans plusieurs séquences : le total d'une variante n'est qu'un maximum
        players: `${isBuild ? "" : "≤ "}${formatNumber(stats.players)}`,
        kda: formatNumber(stats.kda, 2),
        fullTimeLabel: isComplete ? "Build complet" : `Point ${stats.level}`,
        fullTime: formatTime(stats.fullTime),
        ultimateTime: stats.ultimateTime === null ? "—" : formatTime(stats.ultimateTime)
    };

    for (const [name, value] of Object.entries(values)) {
        branchCard.querySelector(`[data-branch="${name}"]`).textContent = value;
    }

    branchCard.hidden = false;
}

/* ---------- Clics et clavier ---------- */

// Clic sur une branche : sélection. Clic ailleurs (sauf sur la carte) : désélection
document.addEventListener("click", event => {
    if (!selectionContext) return;

    const target = event.target.closest(".tree-svg [data-key]");
    if (target) {
        selectBranch(target.dataset.key);
    } else if (!event.target.closest(".branch-card") || event.target.closest(".branch-close")) {
        clearSelection();
    }
});

document.addEventListener("keydown", event => {
    if (!selectionContext) return;
    if (event.key === "Escape") clearSelection();

    const target = event.target.closest(".tree-node[tabindex]");
    if (target && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault(); // la barre d'espace ferait défiler la page
        selectBranch(target.dataset.key);
    }
});
