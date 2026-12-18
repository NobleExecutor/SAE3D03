// Calcul de l'arbre : passe des séquences renvoyées par l'API aux quelques dizaines de nœuds à dessiner.
// Ce fichier ne touche jamais au DOM. Point d'entrée : computeTree(), puis getPathStats() pour une branche.

const TREE_CONFIG = {
    maxLevel: 16,          // points d'amélioration pris en compte
    completeBuilds: 4,     // branches complètes
    twigMinShare: 0.03,    // un rameau pèse au moins 3 % des parties de son niveau
    twigKeepRatio: 0.45,   // il continue tant qu'il garde 45 % des parties du nœud précédent
    twigMaxLevels: 4,      // longueur maximale d'un rameau
    deltaScale: 3,         // écart (en points) pour lequel la couleur est saturée (utilisé au dessin)
    weakStart: -1,         // fragilité nulle à partir de −1 point…
    weakFull: -2,          // …et totale à −2 points et en dessous
    weakThreshold: -1.5,   // repère de « branche faible »
    widthBase: 2.5,
    widthRange: 22
};

// Ordre commun : le plus joué d'abord. À égalité, id puis clé, pour que l'arbre soit toujours le même
function byMatches(a, b) {
    return b.matches - a.matches || a.id - b.id || (a.key < b.key ? -1 : 1);
}

function createNode(id, parent) {
    return {
        key: parent ? `${parent.key}>${id}` : "root",
        id,
        level: parent ? parent.level + 1 : 0,
        parent,
        matches: 0,
        wins: 0,
        players: 0, // un joueur peut être dans plusieurs séquences : exact pour une seule séquence, sinon un maximum
        kills: 0,
        deaths: 0,
        assists: 0,
        timeSum: 0, // temps moyen du point × parties : on divise par matches pour la moyenne pondérée
        children: []
    };
}

// Appelle visit(node) sur le nœud puis sur tous ses descendants
function walkTree(node, visit) {
    visit(node);
    node.children.forEach(child => walkTree(child, visit));
}

// Étape 1 : range toutes les séquences dans un trie (les débuts communs partagent leurs nœuds)
function buildTree(sequences, maxLevel = TREE_CONFIG.maxLevel) {
    // Point de départ : racine de l'arbre
    const root = createNode(null, null);

    for (const seq of sequences) {
        let node = root;

        // Une séquence vide ne crée aucun nœud : elle est donc ignorée dans tous les totaux
        seq.abilities.slice(0, maxLevel).forEach((abilityId, i) => {
            let child = node.children.find(c => c.id === abilityId);
            if (!child) {
                child = createNode(abilityId, node);
                node.children.push(child);
            }
            child.matches += seq.matches;
            child.wins += seq.wins;
            child.players += seq.players;
            child.kills += seq.total_kills;
            child.deaths += seq.total_deaths;
            child.assists += seq.total_assists;
            child.timeSum += seq.avg_upgrade_times_s[i] * seq.matches;
            node = child;
        });
    }

    walkTree(root, node => node.children.sort(byMatches));

    // Total de la racine = somme du niveau 1
    for (const child of root.children) {
        root.matches += child.matches;
        root.wins += child.wins;
    }

    return root;
}

// Étape 2 : totaux et taux de victoire moyen de chaque niveau. L'index du tableau est le niveau (0 = racine)
function computeLevelStats(root, maxLevel = TREE_CONFIG.maxLevel) {
    const levels = Array.from({ length: maxLevel + 1 }, (_, level) => (
        { level, matches: 0, wins: 0, winrate: null, nodeCount: 0 }
    ));

    walkTree(root, node => {
        const level = levels[node.level];
        level.matches += node.matches;
        level.wins += node.wins;
        level.nodeCount++;
    });

    // Un niveau jamais atteint garde un taux de victoire à null
    for (const level of levels) {
        if (level.matches > 0) level.winrate = level.wins / level.matches;
    }

    return levels;
}

// Étape 3 : choisit les nœuds à dessiner et les marque (kind, builds, twigOf).
// La liste renvoyée est triée par niveau puis par parties, la racine en premier
function selectBranches(root, levels, config = TREE_CONFIG) {
    // Niveau des feuilles : 16, ou le plus profond atteint si aucune séquence ne va jusque-là
    const leafLevel = levels.findLast(level => level.nodeCount > 0).level;
    const leaves = [];
    walkTree(root, node => {
        if (node.level === leafLevel) leaves.push(node);
    });

    const kept = new Set();

    // Branches complètes : les feuilles les plus jouées, en remontant jusqu'à la racine
    leaves.sort(byMatches).slice(0, config.completeBuilds).forEach((leaf, i) => {
        for (let node = leaf; node; node = node.parent) {
            if (!kept.has(node)) {
                kept.add(node);
                node.kind = "build";
                node.builds = [];
                node.twigOf = null;
            }
            node.builds.push(i + 1);
        }
    });

    // Rameaux : le meilleur embranchement abandonné de chaque nœud de branche complète (racine comprise)
    for (const start of [...kept]) {
        // Les enfants sont déjà triés : le premier non gardé est le plus joué
        let node = start.children.find(child => !kept.has(child));
        if (!node || node.matches < config.twigMinShare * levels[node.level].matches) continue;

        for (let length = 1; ; length++) {
            kept.add(node);
            node.kind = "twig";
            node.builds = [];
            node.twigOf = start.key;

            const next = node.children[0];
            if (!next || length >= config.twigMaxLevels) break;
            if (next.matches < config.twigKeepRatio * node.matches) break;
            node = next;
        }
    }

    return [...kept].sort((a, b) => a.level - b.level || byMatches(a, b));
}

// Écart (en points) entre le taux de victoire d'un nœud et la moyenne de son niveau
function levelDelta(node, levels) {
    return (node.wins / node.matches - levels[node.level].winrate) * 100;
}

// Étape 4 : épaisseur, écart au niveau et fragilité. width et delta décrivent l'arête qui arrive au nœud
function styleNodes(nodes, levels, config = TREE_CONFIG) {
    const span = config.weakStart - config.weakFull;

    for (const node of nodes) {
        node.winrate = node.wins / node.matches;
        node.share = node.matches / levels[node.level].matches;
        node.delta = levelDelta(node, levels);
        node.width = config.widthBase + config.widthRange * Math.sqrt(node.share);

        // Fragilité : 0 (sain) à −1 point, 1 (flétri) à −2 points. Si les deux seuils sont égaux, passage net de 0 à 1
        const t = span > 0
            ? (config.weakStart - node.delta) / span
            : Number(node.delta < config.weakStart);
        node.weakness = Math.min(1, Math.max(0, t));
        node.weak = node.delta < config.weakThreshold;
    }
}

// Temps moyen (en secondes) auquel le point de ce nœud est dépensé
function averageTime(node) {
    return node.timeSum / node.matches;
}

// Copie d'un nœud gardé, sans les références parent/children du trie
function flattenNode(node) {
    const { key, level, matches, wins, winrate, share, width, delta, weak, weakness, builds, kind, twigOf } = node;
    return {
        key,
        parentKey: node.parent ? node.parent.key : null,
        level,
        abilityId: node.id,
        matches, wins, winrate, share, width, delta, weak, weakness,
        builds, kind, twigOf,
        avgTime: averageTime(node)
    };
}

// Étape 5 : enchaîne tout le calcul. Renvoie null s'il n'y a aucune séquence exploitable
function computeTree(sequences, ultimateId, config = TREE_CONFIG) {
    const root = buildTree(sequences, config.maxLevel);
    if (root.children.length === 0) return null;

    const levels = computeLevelStats(root, config.maxLevel);
    const kept = selectBranches(root, levels, config);
    styleNodes(kept, levels, config);

    // Accès au trie complet par clé, pour getPathStats
    const trie = new Map();
    walkTree(root, node => trie.set(node.key, node));

    // Feuille d'un build : son nœud le plus profond (kept est trié par niveau)
    const buildCount = kept[0].builds.length;
    const builds = Array.from({ length: buildCount }, (_, i) => (
        { index: i + 1, leafKey: kept.findLast(node => node.builds.includes(i + 1)).key }
    ));

    // Stats globales du héros : toutes les séquences, pas seulement les branches dessinées
    const totals = {
        winrate: root.wins / root.matches,
        matches: root.matches,
        sequences: sequences.filter(seq => seq.abilities.length > 0).length
    };

    return { levels, builds, nodes: kept.map(flattenNode), trie, ultimateId, totals };
}

// Feuille de la branche qui passe par un nœud : le bout du rameau, ou le build le plus joué parmi ceux qui se partagent le nœud
function getBranchLeaf(tree, key) {
    const node = tree.nodes.find(node => node.key === key);

    return node.kind === "twig"
        ? tree.nodes.findLast(other => other.twigOf === node.twigOf).key // un seul rameau par nœud de départ
        : tree.builds.find(build => build.index === node.builds[0]).leafKey;
}

// Statistiques d'une branche, de la racine au nœud key (carte « Branche sélectionnée »)
function getPathStats(tree, key) {
    const end = tree.trie.get(key);
    if (!end || end.level === 0) return null;

    const path = [];
    for (let node = end; node.parent; node = node.parent) path.unshift(node);

    const ultimate = path.find(node => node.id === tree.ultimateId);

    return {
        sequence: path.map(node => node.id),
        level: end.level,
        matches: end.matches,
        wins: end.wins,
        winrate: end.wins / end.matches,
        delta: levelDelta(end, tree.levels),
        players: end.players, // exact pour une branche complète, à présenter comme un maximum pour un rameau
        kda: (end.kills + end.assists) / Math.max(end.deaths, 1),
        fullTime: averageTime(end), // pour une branche complète : temps du 16e point
        ultimateTime: ultimate ? averageTime(ultimate) : null
    };
}
