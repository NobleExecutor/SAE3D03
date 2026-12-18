// Dessin de l'arbre en SVG, à partir du résultat de computeTree (tree.js).
// Point d'entrée : drawTree(). Aucune statistique n'est calculée ici, seulement des positions et des couleurs.

const SVG_NS = "http://www.w3.org/2000/svg";

// Géométrie de l'arbre (unités du viewBox 880 × 1060)
const TREE_VIEW = {
    left: 60,        // début des lignes de niveau
    right: 860,      // fin des lignes de niveau
    top: 60,         // niveau 16
    bottom: 930,     // niveau 1
    rootY: 1000,     // nœud racine (icône du héros)
    groundY: 1060,   // pied du tronc
    margin: 24,      // espace entre les nœuds extrêmes et le bout des lignes
    nodeGap: 46,     // écart minimal entre deux nœuds voisins, avant mise à l'échelle
    maxStretch: 2.4, // un arbre étroit est élargi, mais pas plus que ça
    buildRadius: 15, // icône d'un nœud de branche complète
    twigRadius: 12,  // icône d'un nœud de rameau
    rootRadius: 24,
    lateralSpan: 160, // écart horizontal à partir duquel une branche passe à mi-hauteur entre deux niveaux
    sway: 11,        // amplitude de l'ondulation des branches
    weakDrop: 10,    // chute (en unités) d'un nœud totalement flétri…
    tipDrop: 24,     // …et du dernier nœud d'un rameau
    tipLean: 14      // ce dernier nœud penche aussi vers l'extérieur
};

// Rouge → jaune → vert, comme la légende (.legend-gradient), et teinte terne des branches flétries
const WINRATE_COLORS = [[217, 84, 79], [232, 196, 71], [92, 184, 92]];
const WITHERED_COLOR = [84, 78, 72];

// Crée un élément SVG avec ses attributs
function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
        el.setAttribute(key, value);
    }
    return el;
}

// Ordonnée d'un niveau (1 en bas, 16 en haut)
function levelY(level) {
    const step = (TREE_VIEW.bottom - TREE_VIEW.top) / (TREE_CONFIG.maxLevel - 1);
    return TREE_VIEW.bottom - (level - 1) * step;
}

/* ---------- Couleur ---------- */

function mixColors(a, b, t) {
    return a.map((channel, i) => Math.round(channel + (b[i] - channel) * t));
}

// Couleur selon l'écart au niveau (−3 à +3 points), ternie par la fragilité.
// wither = part du flétrissement appliquée : 0 = branche encore saine, 1 = état final
function branchColor(node, wither = 1) {
    const { deltaScale } = TREE_CONFIG;
    const t = Math.min(1, Math.max(-1, node.delta / deltaScale));
    const [red, yellow, green] = WINRATE_COLORS;
    const color = t < 0 ? mixColors(yellow, red, -t) : mixColors(yellow, green, t);

    return `rgb(${mixColors(color, WITHERED_COLOR, node.weakness * wither * 0.55).join(" ")})`;
}

/* ---------- Positions ---------- */

// Décale un sous-arbre entier, et ses bords avec lui
function shiftSubtree(item, dx) {
    item.x += dx;
    item.edges.forEach(edge => {
        edge.min += dx;
        edge.max += dx;
    });
    item.children.forEach(child => shiftSubtree(child, dx));
}

// Place un nœud et ses descendants (abscisses relatives).
// item.edges = Map niveau → abscisses extrêmes du sous-arbre : deux sous-arbres voisins se touchent
// à un niveau au plus, donc un rameau court se glisse sous une branche au lieu de prendre une colonne entière
function placeSubtree(item) {
    const { nodeGap } = TREE_VIEW;
    const level = item.node.level;
    item.children.forEach(placeSubtree);

    // L'enfant le plus joué prolonge la branche, les autres se rangent de part et d'autre
    const [main, ...others] = item.children;
    const edges = new Map();
    const addEdges = child => child.edges.forEach((edge, l) => {
        const known = edges.get(l);
        edges.set(l, known
            ? { min: Math.min(known.min, edge.min), max: Math.max(known.max, edge.max) }
            : { ...edge });
    });

    if (main) addEdges(main);

    others.forEach((child, i) => {
        // Décalage nécessaire pour passer à droite, ou à gauche, de ce qui est déjà placé
        let right = -Infinity;
        let left = Infinity;
        child.edges.forEach((edge, l) => {
            const known = edges.get(l);
            if (!known) return;
            right = Math.max(right, known.max - edge.min + nodeGap);
            left = Math.min(left, known.min - edge.max - nodeGap);
        });

        // Côté le plus proche ; à égalité, on alterne d'un niveau à l'autre pour équilibrer l'arbre
        const goRight = right === -left ? (level + i) % 2 === 0 : right < -left;
        shiftSubtree(child, goRight ? right : left);
        addEdges(child);
    });

    // Le nœud se place au milieu de ses enfants, pondéré par les parties : la branche principale reste droite
    const matches = item.children.reduce((sum, child) => sum + child.node.matches, 0);
    item.x = matches > 0
        ? item.children.reduce((sum, child) => sum + child.x * child.node.matches, 0) / matches
        : 0;

    edges.set(level, { min: item.x, max: item.x });
    item.edges = edges;
}

// Renvoie la liste des nœuds avec leur position : { node, parent, children, x, y, tangent }.
// wither = 0 donne l'arbre avant le flétrissement (point de départ de l'animation)
function layoutTree(nodes, wither = 1) {
    const items = new Map(nodes.map(node => [node.key, { node, parent: null, children: [], x: 0, y: 0 }]));

    // nodes est trié par niveau puis par parties : les enfants arrivent du plus joué au moins joué
    for (const item of items.values()) {
        item.parent = items.get(item.node.parentKey) ?? null;
        item.parent?.children.push(item);
    }

    const root = items.get("root");
    placeSubtree(root);

    // Mise à l'échelle et centrage dans la largeur disponible
    const list = [...items.values()];
    const min = Math.min(...list.map(item => item.x));
    const max = Math.max(...list.map(item => item.x));
    const available = TREE_VIEW.right - TREE_VIEW.left - 2 * TREE_VIEW.margin;
    const scale = Math.min(TREE_VIEW.maxStretch, available / Math.max(max - min, 1));
    const center = (TREE_VIEW.left + TREE_VIEW.right) / 2;

    for (const item of list) {
        item.x = center + (item.x - (min + max) / 2) * scale;
        item.y = item === root ? TREE_VIEW.rootY : levelY(item.node.level);
    }

    list.forEach(item => {
        if (item !== root) bendNode(item, wither);
    });
    list.forEach(item => computeTangent(item, wither));

    return list;
}

// Ondulation, puis chute et inclinaison des branches flétries.
// La phase varie peu d'une abscisse à l'autre : les branches voisines ondulent ensemble sans se croiser
function bendNode(item, wither) {
    const { level, kind } = item.node;
    const weakness = item.node.weakness * wither;
    const isTip = kind === "twig" && item.children.length === 0;
    const growth = Math.min(1, level / 4); // le bas de l'arbre bouge moins
    const sway = Math.sin(level * 0.75 + item.x * 0.005) * TREE_VIEW.sway * growth;

    item.side = Math.sign(item.x - item.parent.x) || 1;
    item.x += sway + (isTip ? item.side * weakness * TREE_VIEW.tipLean : 0);
    item.y += weakness * (isTip ? TREE_VIEW.tipDrop : TREE_VIEW.weakDrop);
}

// Direction (vecteur unitaire) de la branche au passage du nœud : elle relie le parent à l'enfant principal,
// donc deux courbes qui se suivent se raccordent sans angle
function computeTangent(item, wither) {
    let dx = 0;
    let dy = -1;

    if (item.parent) {
        const next = item.children[0] ?? item;
        dx = (next.x - item.parent.x) * 0.7;
        dy = next.y - item.parent.y;

        // Le bout d'une branche flétrie pointe vers le bas
        if (item.children.length === 0) {
            const weakness = item.node.weakness * wither;
            dx += item.side * weakness * 30;
            dy += weakness * 110;
        }
    }

    const length = Math.hypot(dx, dy) || 1;
    item.tangent = { x: dx / length, y: dy / length };
}

/* ---------- Dessin ---------- */

// Courbe du parent vers le nœud, qui suit la direction de la branche à chaque bout.
// Plus le nœud est loin sur le côté, plus la courbe passe à mi-hauteur entre les deux niveaux,
// pour éviter les icônes des nœuds voisins
function branchPath({ parent, tangent, x, y }) {
    const dx = x - parent.x;
    const rise = parent.y - y;
    const reach = Math.hypot(dx, rise) * 0.4;
    const lateral = Math.min(1, Math.abs(dx) / TREE_VIEW.lateralSpan);
    const blend = (along, between) => along + (between - along) * lateral;

    const points = [
        [parent.x, parent.y],
        [blend(parent.x + parent.tangent.x * reach, parent.x + dx * 0.15), blend(parent.y + parent.tangent.y * reach, parent.y - rise * 0.55)],
        [blend(x - tangent.x * reach, x - dx * 0.15), blend(y - tangent.y * reach, y + rise * 0.55)],
        [x, y]
    ].map(point => point.map(value => value.toFixed(1)).join(" "));

    return `M ${points[0]} C ${points.slice(1).join(", ")}`;
}

// Nombres au format français
function formatNumber(value, digits = 0) {
    return value.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// Écart signé, en points : « +1,2 pt »
function formatDelta(delta) {
    return `${delta < 0 ? "−" : "+"}${formatNumber(Math.abs(delta), 1)} pt`;
}

// Texte de l'infobulle d'un nœud
function nodeTitle(node, ability) {
    return [
        `${ability?.name ?? "Capacité inconnue"} · point ${node.level}`,
        `${formatNumber(node.matches)} parties (${formatNumber(node.share * 100, 1)} % du niveau)`,
        `${formatNumber(node.winrate * 100, 1)} % de victoires (${formatDelta(node.delta)} vs moyenne du niveau)`
    ].join("\n");
}

// Lignes de niveau, numéros et axe des points
function drawGrid(svg) {
    const grid = svgEl("g", { class: "tree-grid" });

    for (let level = 1; level <= TREE_CONFIG.maxLevel; level++) {
        const y = levelY(level);
        grid.append(svgEl("line", { x1: TREE_VIEW.left, x2: TREE_VIEW.right, y1: y, y2: y }));

        const label = svgEl("text", { x: TREE_VIEW.left - 14, y: y + 4, class: "tree-level" });
        label.textContent = level;
        grid.append(label);
    }

    const axis = svgEl("text", {
        x: 0, y: 0, class: "tree-axis",
        transform: `translate(12 ${(TREE_VIEW.top + TREE_VIEW.bottom) / 2}) rotate(-90)`
    });
    axis.textContent = "POINTS";
    grid.append(axis);
    svg.append(grid);
}

// Déplace une icône, et change sa taille pendant l'animation (scale = 1 : taille normale)
function placeBadge(badge, { x, y }, scale = 1) {
    const resize = scale === 1 ? "" : ` scale(${scale.toFixed(3)})`;
    badge.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})${resize}`);
}

// Icône ronde (capacité ou héros) centrée sur (x, y). Sans image, il reste le disque
function drawBadge(x, y, radius, href, className) {
    const badge = svgEl("g", { class: className });
    placeBadge(badge, { x, y });
    badge.append(svgEl("circle", { r: radius + 2 }));

    if (href) {
        badge.append(svgEl("image", {
            href, x: -radius, y: -radius, width: radius * 2, height: radius * 2,
            "clip-path": "url(#tree-badge-clip)"
        }));
    }

    return badge;
}

// Dessine l'arbre complet. tree = null : grille et racine seulement, avec un message.
// Renvoie ce qu'il faut à animateTree : les nœuds (avec leurs éléments path et badge), le tronc et la racine
function drawTree(svg, hero, abilities, tree) {
    svg.replaceChildren();
    svg.setAttribute("aria-label", `Arbre de montée des capacités de ${hero.name}`);

    // Un seul découpage rond pour toutes les icônes : il s'adapte à la taille de chaque image
    const defs = svgEl("defs");
    const clip = svgEl("clipPath", { id: "tree-badge-clip", clipPathUnits: "objectBoundingBox" });
    clip.append(svgEl("circle", { cx: 0.5, cy: 0.5, r: 0.5 }));
    defs.append(clip);
    svg.append(defs);

    drawGrid(svg);

    const items = tree ? layoutTree(tree.nodes) : [];
    const rootX = items[0]?.x ?? (TREE_VIEW.left + TREE_VIEW.right) / 2;

    const trunk = svgEl("path", {
        class: "tree-trunk",
        d: `M ${rootX} ${TREE_VIEW.groundY} L ${rootX} ${TREE_VIEW.rootY}`
    });
    svg.append(trunk);

    if (tree) {
        const abilitiesById = new Map(abilities.map(ability => [ability.id, ability]));
        const branches = svgEl("g", { class: "tree-branches" });
        const badges = svgEl("g", { class: "tree-nodes" });

        // Des plus fines aux plus épaisses, pour que les branches principales passent au premier plan
        const drawn = items.slice(1).sort((a, b) => a.node.width - b.node.width);

        for (const item of drawn) {
            const { node, x, y } = item;
            const color = branchColor(node);
            const ability = abilitiesById.get(node.abilityId);

            const branch = svgEl("path", {
                class: `tree-branch tree-${node.kind}`,
                d: branchPath(item),
                stroke: color,
                "stroke-width": node.width.toFixed(2),
                "data-key": node.key
            });
            branches.append(branch);

            const radius = node.kind === "build" ? TREE_VIEW.buildRadius : TREE_VIEW.twigRadius;
            const badge = drawBadge(x, y, radius, ability?.image, "tree-node");
            badge.setAttribute("stroke", color);
            badge.setAttribute("data-key", node.key);

            const title = svgEl("title");
            title.textContent = nodeTitle(node, ability);
            badge.prepend(title);
            badges.append(badge);

            item.path = branch;
            item.badge = badge;
        }

        svg.append(branches, badges);
    } else {
        const message = svgEl("text", { x: rootX, y: levelY(9), class: "tree-message" });
        message.textContent = "Pas assez de parties pour dessiner l’arbre de ce héros";
        svg.append(message);
    }

    // Racine : icône ronde du héros
    const rootBadge = drawBadge(rootX, TREE_VIEW.rootY, TREE_VIEW.rootRadius, hero.images.icon_image_small_webp, "tree-root");
    svg.append(rootBadge);

    return { items, trunk, rootBadge };
}
