// filterDesc permet de filtrer la description d'une abilité, pour ne garder que la partie qui nous intéresse
function filterDesc(description) {
    return [description?.desc, description?.active, description?.passive]
        .filter(Boolean)
        .join("<br>");
}

// Arbres déjà calculés, par id de héros
const treeCache = new Map();

async function loadHero(id) {
    // Promise.all permet d'attendre la réponse des 3 requêtes avant de procéder
    const [hero, items, stats] = await Promise.all([
        getHero(id),
        getItemsByHero(id),
        getAbilityStats(id)
    ]);

    // On se débarasse du premier item du tableau, pas besoin
    const abilityItems = items.slice(1);

    // On range les abilités dans l'ordre
    const signatures = [1, 2, 3, 4].map(n => hero.items[`signature${n}`]);

    const abilities = signatures
        .map((signature, index) => {
            const item = abilityItems.find(i => i.class_name === signature);

            if (!item) {
                console.warn(`Capacité introuvable pour signature${index + 1} : ${signature}`);
                return null;
            }

            return {
                id: item.id,
                slot: index + 1,
                name: item.name,
                image: item.image,
                description: filterDesc(item.description)
            };
            
            // Un objet JS ne garde pas l'ordre dans lequel ses clés sont ajoutés, mais les tries (ici numériquement) Alternative : new Map() ?
            /* abilities[item.id] = {
                slot: index + 1,
                name: item.name,
                image: item.image,
                description: item.description
            }; */


    })
    .filter(Boolean);

    // Pour plus tard : utiliser une Map pour la création de l'arbre (les noeuds se reconnaîtront par ID d'abilité)
    // const abilitiesById = new Map(abilities.map(a => [a.id, a]));

    // L'ultime est la 4e capacité ; on la cherche par slot, car une capacité introuvable décale le tableau
    if (!treeCache.has(id)) {
        const ultimate = abilities.find(ability => ability.slot === 4);
        treeCache.set(id, computeTree(stats, ultimate?.id));
    }

    return { hero, abilities, stats, tree: treeCache.get(id) };
}