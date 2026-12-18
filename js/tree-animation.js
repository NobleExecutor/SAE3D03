// Animation de l'arbre : il pousse du tronc vers les feuilles, puis les branches faibles se flétrissent.
// Point d'entrée : animateTree(), avec ce que renvoie drawTree (tree-svg.js), qui a déjà dessiné l'état final.

const TREE_ANIMATION = {
    growDuration: 3000,   // pousse complète (ms)
    witherDuration: 1600, // flétrissement (ms)
    sideDelay: 0.6,       // retard d'un embranchement sur la branche principale (en niveaux)
    thickenLevels: 4,     // une branche atteint son épaisseur finale quand la pousse est 4 niveaux plus haut
    startWidth: 0.3,      // part de l'épaisseur finale au début de la pousse
    maxFrame: 50          // si la page se fige (chargement du modèle 3D), l'animation attend au lieu de sauter
};

// Image demandée au navigateur : permet d'arrêter l'animation quand on change de héros
let treeFrame = null;

// Passe directement à l'état final ; sans effet si aucune animation n'est en cours
let finishTreeAnimation = () => {};

function clamp01(t) {
    return Math.min(1, Math.max(0, t));
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

// Départ et arrivée en douceur
function easeInOut(t) {
    return (1 - Math.cos(Math.PI * t)) / 2;
}

// Dépasse un peu la taille finale avant d'y revenir : les icônes « éclosent »
function easeOutBack(t) {
    const back = 1.7;
    return 1 + (back + 1) * (t - 1) ** 3 + back * (t - 1) ** 2;
}

// Moment où chaque branche commence à pousser, en niveaux : après son parent, un peu plus tard si c'est un embranchement
function computeStarts(items) {
    const starts = new Map();

    // Les items sont triés par niveau : le parent est toujours calculé avant ses enfants
    for (const item of items) {
        const { parent } = item;
        const isSide = parent && parent.children[0] !== item;
        starts.set(item, parent ? starts.get(parent) + 1 + (isSide ? TREE_ANIMATION.sideDelay : 0) : 0);
    }

    return starts;
}

// Trace une part (0 à 1) du chemin, grâce à un tiret aussi long que lui (pathLength="1")
function setGrowth(path, growth) {
    path.setAttribute("visibility", growth > 0 ? "visible" : "hidden"); // sinon le bout arrondi laisse un point
    path.setAttribute("pathLength", 1);
    path.setAttribute("stroke-dasharray", "1 1");
    path.setAttribute("stroke-dashoffset", 1 - growth);
}

function clearGrowth(path) {
    ["visibility", "pathLength", "stroke-dasharray", "stroke-dashoffset"].forEach(name => path.removeAttribute(name));
}

function animateTree({ items, trunk, rootBadge }) {
    cancelAnimationFrame(treeFrame);
    finishTreeAnimation = () => {};

    // Sans données, ou si l'utilisateur a demandé moins d'animations : l'arbre reste dans son état final
    if (items.length === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const { growDuration, witherDuration, thickenLevels, startWidth, maxFrame } = TREE_ANIMATION;
    const root = items[0];
    const branches = items.slice(1);
    const starts = computeStarts(items);
    const lastStart = Math.max(...starts.values());

    // Même arbre, mais en pleine santé : les branches faibles partent de là et tombent vers leur position finale
    const healthy = layoutTree(items.map(item => item.node), 0);
    const poses = new Map(healthy.map((pose, i) => [items[i], pose]));

    // head = hauteur atteinte par la pousse, en niveaux
    function drawGrowth(head) {
        setGrowth(trunk, clamp01(head));
        placeBadge(rootBadge, root, easeOutBack(clamp01(head - 0.3)));

        for (const item of branches) {
            const age = head - starts.get(item);
            const width = item.node.width * lerp(startWidth, 1, clamp01(age / thickenLevels));
            setGrowth(item.path, clamp01(age));
            item.path.setAttribute("stroke-width", width.toFixed(2));
            placeBadge(item.badge, poses.get(item), easeOutBack(clamp01(age - 0.7)));
        }
    }

    // progress = 0 (arbre sain) à 1 (état final). Le flétrissement gagne les branches de la base vers le bout
    function drawWither(progress) {
        for (const item of branches) {
            const delay = 0.4 * item.node.level / TREE_CONFIG.maxLevel;
            const wither = easeInOut(clamp01((progress - delay) / 0.6));
            const pose = poses.get(item);

            pose.x = lerp(pose.healthyX, item.x, wither);
            pose.y = lerp(pose.healthyY, item.y, wither);
            pose.tangent = {
                x: lerp(pose.healthyTangent.x, item.tangent.x, wither),
                y: lerp(pose.healthyTangent.y, item.tangent.y, wither)
            };

            const color = branchColor(item.node, wither);
            item.path.setAttribute("d", branchPath(pose)); // le parent est déjà à sa place : items triés par niveau
            item.path.setAttribute("stroke", color);
            item.badge.setAttribute("stroke", color);
            placeBadge(item.badge, pose, 1);
        }
    }

    for (const pose of healthy) {
        pose.healthyX = pose.x;
        pose.healthyY = pose.y;
        pose.healthyTangent = pose.tangent;
    }

    let elapsed = 0;
    let previous = null;
    let grown = false;

    function nextFrame(now) {
        elapsed += Math.min(now - (previous ?? now), maxFrame);
        previous = now;

        if (elapsed < growDuration) {
            drawGrowth(easeInOut(elapsed / growDuration) * (lastStart + thickenLevels));
        } else {
            if (!grown) {
                drawGrowth(lastStart + thickenLevels);
                [trunk, ...branches.map(item => item.path)].forEach(clearGrowth);
                grown = true;
            }

            const progress = Math.min(1, (elapsed - growDuration) / witherDuration);
            drawWither(progress);
            if (progress === 1) {
                finishTreeAnimation = () => {};
                return;
            }
        }

        treeFrame = requestAnimationFrame(nextFrame);
    }

    finishTreeAnimation = () => {
        cancelAnimationFrame(treeFrame);
        elapsed = Infinity;
        nextFrame(previous ?? 0);
    };

    // État de départ posé tout de suite : l'arbre fini n'apparaît pas avant la première image
    drawWither(0);
    drawGrowth(0);
    treeFrame = requestAnimationFrame(nextFrame);
}
