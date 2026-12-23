import type {
  BuildingDefinition,
  BuildingType,
  EnvironmentDefinition,
  EnvironmentId,
  EventType,
  MaterialId,
  ResourceId,
  TaskType,
  TechDefinition,
  TechId,
  Traits,
  TraitId,
  WorldConfig,
} from './types';

export const RESOURCE_LABELS: Record<ResourceId, string> = {
  food: 'Nourriture',
  water: 'Eau',
  wood: 'Bois',
  stone: 'Pierre',
  ore: 'Minerai',
};

export const MATERIAL_LABELS: Record<MaterialId, string> = {
  ...RESOURCE_LABELS,
  tools: 'Outils',
  metal: 'Métal',
  goods: 'Biens',
};

export const TRAIT_LABELS: Record<TraitId, string> = {
  intelligence: 'Intelligence',
  curiosity: 'Curiosité',
  cooperation: 'Coopération',
  aggression: 'Agressivité',
  strength: 'Force',
  fertility: 'Fertilité',
};

export const NEED_LABELS = {
  food: 'Nourriture',
  water: 'Hydratation',
  security: 'Sécurité',
  rest: 'Repos',
  reproduction: 'Reproduction',
} as const;

export const TASK_LABELS: Record<TaskType, string> = {
  idle: 'Observer',
  eat: 'Se nourrir',
  drink: 'Boire',
  gather: 'Récolter',
  hunt: 'Chasser',
  fish: 'Pêcher',
  explore: 'Explorer',
  flee: 'Fuir',
  cooperate: 'Coopérer',
  trade: 'Échanger',
  construct: 'Construire',
  teach: 'Enseigner',
  research: 'Rechercher',
  produce: 'Produire',
  fight: 'Combattre',
  rest: 'Se reposer',
  deposit: 'Déposer',
  reproduce: 'Fonder une famille',
  migrate: 'Migrer',
  raid: 'Piller',
};

export const EVENT_LABELS: Record<EventType, string> = {
  naissance: 'Naissance',
  mort: 'Mort',
  conflit: 'Conflit',
  technologie: 'Technologie',
  construction: 'Construction',
  migration: 'Migration',
  échange: 'Échange',
  population: 'Population',
  environnement: 'Environnement',
};

export const ENVIRONMENTS: Record<EnvironmentId, EnvironmentDefinition> = {
  forest: {
    id: 'forest',
    name: 'Forêt',
    description: 'Biomasse et bois abondants, déplacements plus lents.',
    modifiers: { food: 1.35, water: 1, wood: 1.65, stone: 0.65, ore: 0.55 },
    movement: 0.86,
    hazard: 0.12,
    colors: { forest: '#294f3d', plain: '#526344', desert: '#75684a', mountain: '#4c5650', coast: '#356355', tundra: '#53665d' },
  },
  plain: {
    id: 'plain',
    name: 'Plaine',
    description: 'Grands espaces favorables à la chasse et aux migrations.',
    modifiers: { food: 1.4, water: 0.9, wood: 0.65, stone: 0.9, ore: 0.7 },
    movement: 1.12,
    hazard: 0.16,
    colors: { forest: '#4d6742', plain: '#7b8150', desert: '#8a7952', mountain: '#66705a', coast: '#5d7c68', tundra: '#68745d' },
  },
  desert: {
    id: 'desert',
    name: 'Désert',
    description: 'Eau rare, forte exposition et gisements accessibles.',
    modifiers: { food: 0.32, water: 0.22, wood: 0.2, stone: 1.15, ore: 1.25 },
    movement: 0.94,
    hazard: 0.52,
    colors: { forest: '#6f6848', plain: '#9a8354', desert: '#b08a58', mountain: '#7c6b55', coast: '#8c7b5b', tundra: '#8b7c60' },
  },
  mountain: {
    id: 'mountain',
    name: 'Montagne',
    description: 'Pierres et minerais riches, terrain difficile et danger élevé.',
    modifiers: { food: 0.62, water: 0.85, wood: 0.55, stone: 1.8, ore: 1.75 },
    movement: 0.66,
    hazard: 0.42,
    colors: { forest: '#405448', plain: '#596252', desert: '#6f6756', mountain: '#646b6c', coast: '#4f6258', tundra: '#596568' },
  },
  coast: {
    id: 'coast',
    name: 'Littoral',
    description: 'Eau et ressources aquatiques propices à la pêche et aux échanges.',
    modifiers: { food: 1.35, water: 1.55, wood: 0.95, stone: 0.8, ore: 0.65 },
    movement: 1.02,
    hazard: 0.24,
    colors: { forest: '#396252', plain: '#64806a', desert: '#8b8063', mountain: '#5c6d68', coast: '#2f6f78', tundra: '#5c7473' },
  },
  tundra: {
    id: 'tundra',
    name: 'Toundra',
    description: 'Froid, ressources lentes à régénérer et faibles rendements.',
    modifiers: { food: 0.55, water: 0.65, wood: 0.42, stone: 1.05, ore: 0.9 },
    movement: 0.76,
    hazard: 0.58,
    colors: { forest: '#465d58', plain: '#68766e', desert: '#77776d', mountain: '#606c70', coast: '#4c6b70', tundra: '#71817f' },
  },
  procedural: {
    id: 'procedural',
    name: 'Biomes mélangés',
    description: 'Carte procédurale reproductible avec relief, sécheresse et littoraux.',
    modifiers: { food: 1, water: 1, wood: 1, stone: 1, ore: 1 },
    movement: 1,
    hazard: 0.2,
    colors: { forest: '#294f3d', plain: '#68754b', desert: '#a17e52', mountain: '#626b6c', coast: '#2f6470', tundra: '#71817f' },
  },
};

export const BIOME_LABELS = {
  forest: 'Forêt',
  plain: 'Plaine',
  desert: 'Désert',
  mountain: 'Montagne',
  coast: 'Littoral',
  tundra: 'Toundra',
} as const;

export const TECHS: TechDefinition[] = [
  { id: 'fire', name: 'Maîtrise du feu', description: 'Cuisson, chaleur et protection; exige du bois et un surplus minimal.', requiredKnowledge: 40, prerequisites: [], minPopulation: 2, cost: { wood: 15 }, requiredBuildings: {}, surplus: 1 },
  { id: 'tools', name: 'Outils taillés', description: 'Des outils améliorent la récolte et la production sans rendre invulnérable.', requiredKnowledge: 120, prerequisites: ['fire'], minPopulation: 2, cost: { wood: 15, stone: 20 }, requiredBuildings: {}, surplus: 1.5 },
  { id: 'shelters', name: 'Abris', description: 'Des abris collectifs améliorent le repos, la sécurité et la capacité du camp.', requiredKnowledge: 260, prerequisites: ['tools'], minPopulation: 3, cost: { wood: 30 }, requiredBuildings: {}, surplus: 2 },
  { id: 'agriculture', name: 'Agriculture', description: 'Champs et irrigation transforment l’eau et le travail en nourriture renouvelable.', requiredKnowledge: 480, prerequisites: ['tools'], minPopulation: 4, cost: { wood: 20, stone: 10 }, requiredBuildings: {}, surplus: 3 },
  { id: 'domestication', name: 'Domestication', description: 'La gestion de troupeaux stabilise le surplus et favorise les villages.', requiredKnowledge: 800, prerequisites: ['agriculture'], minPopulation: 5, cost: { food: 30, wood: 20 }, requiredBuildings: { farm: 1 }, surplus: 4 },
  { id: 'villages', name: 'Villages', description: 'Maisons, routes et entrepôts structurent un territoire durable.', requiredKnowledge: 1000, prerequisites: ['shelters'], minPopulation: 6, cost: { wood: 40, stone: 20 }, requiredBuildings: { shelter: 2 }, surplus: 4 },
  { id: 'specialization', name: 'Spécialisation', description: 'Les métiers et le stockage permettent de libérer du temps pour la recherche.', requiredKnowledge: 1700, prerequisites: ['villages', 'agriculture'], minPopulation: 10, cost: { food: 40, wood: 40 }, requiredBuildings: { warehouse: 1 }, surplus: 6 },
  { id: 'writing', name: 'Écriture', description: 'Le savoir se transmet avec moins de pertes entre les générations.', requiredKnowledge: 2600, prerequisites: ['specialization'], minPopulation: 12, cost: { wood: 30, stone: 30, goods: 10 }, requiredBuildings: { workshop: 1, house: 2 }, surplus: 8 },
  { id: 'metallurgy', name: 'Métallurgie', description: 'La forge transforme le minerai et le bois en métal.', requiredKnowledge: 2300, prerequisites: ['fire', 'tools', 'villages'], minPopulation: 8, cost: { ore: 30, stone: 30, wood: 30 }, requiredBuildings: { workshop: 1 }, surplus: 6 },
  { id: 'machines', name: 'Machines', description: 'Des machines assistent la production et demandent une forge et une école.', requiredKnowledge: 4200, prerequisites: ['metallurgy', 'writing'], minPopulation: 14, cost: { metal: 35, wood: 60, goods: 20 }, requiredBuildings: { forge: 1, school: 1 }, surplus: 10 },
  { id: 'industry', name: 'Industrie', description: 'La production en usine accroît les biens mais augmente la pression sur les ressources.', requiredKnowledge: 6500, prerequisites: ['machines'], minPopulation: 16, cost: { metal: 40, stone: 80, goods: 30 }, requiredBuildings: { forge: 1, workshop: 1 }, surplus: 12 },
  { id: 'electricity', name: 'Électricité', description: 'Une centrale alimente les usines et les laboratoires.', requiredKnowledge: 9000, prerequisites: ['industry', 'writing'], minPopulation: 18, cost: { metal: 80, goods: 50, stone: 60 }, requiredBuildings: { factory: 1 }, surplus: 15 },
  { id: 'digital', name: 'Numérique', description: 'Laboratoires, énergie et écriture rendent possible une société numérique.', requiredKnowledge: 13000, prerequisites: ['electricity', 'specialization'], minPopulation: 20, cost: { metal: 100, goods: 50 }, requiredBuildings: { powerPlant: 1, school: 1 }, surplus: 20 },
];

export const BUILDINGS: BuildingDefinition[] = [
  { id: 'hearth', name: 'Foyer', description: 'Chaleur, cuisson et sécurité du camp.', tech: 'fire', cost: { wood: 10, stone: 10 }, labor: 30, color: '#e8a75d', perPopulation: 15, maxCount: 3, priority: 1 },
  { id: 'shelter', name: 'Abri', description: 'Héberge six personnes et améliore le repos.', tech: 'shelters', cost: { wood: 24, stone: 5 }, labor: 50, color: '#b58a62', perPopulation: 6, maxCount: 24, priority: 2 },
  { id: 'workshop', name: 'Atelier', description: 'Transforme bois et pierre en outils avec des travailleurs.', tech: 'tools', cost: { wood: 30, stone: 20 }, labor: 100, color: '#d0a35f', perPopulation: 15, maxCount: 8, priority: 3 },
  { id: 'well', name: 'Puits', description: 'Améliore l’accès à l’eau autour du camp.', tech: 'shelters', cost: { stone: 30, wood: 8 }, labor: 70, color: '#69a9c4', perPopulation: 20, maxCount: 5, priority: 4 },
  { id: 'farm', name: 'Champ', description: 'Produit de la nourriture si des travailleurs et de l’eau sont disponibles.', tech: 'agriculture', cost: { wood: 16, stone: 8 }, labor: 80, color: '#8fa85d', perPopulation: 10, maxCount: 20, priority: 5 },
  { id: 'irrigation', name: 'Irrigation', description: 'Augmente le rendement des champs voisins.', tech: 'agriculture', cost: { wood: 20, stone: 20 }, labor: 90, color: '#5e9ca0', perPopulation: 18, maxCount: 12, priority: 6 },
  { id: 'house', name: 'Maison', description: 'Logement durable pour huit habitants.', tech: 'villages', cost: { wood: 40, stone: 20 }, labor: 120, color: '#c49a78', perPopulation: 8, maxCount: 30, priority: 7 },
  { id: 'warehouse', name: 'Entrepôt', description: 'Augmente le stock collectif et prépare la spécialisation.', tech: 'villages', cost: { wood: 50, stone: 30 }, labor: 140, color: '#a98b68', perPopulation: 25, maxCount: 6, priority: 8 },
  { id: 'road', name: 'Route', description: 'Accélère les déplacements à proximité.', tech: 'villages', cost: { stone: 15, wood: 5 }, labor: 40, color: '#8d8b7d', perPopulation: 12, maxCount: 12, priority: 9 },
  { id: 'forge', name: 'Forge', description: 'Transforme minerai et bois en métal.', tech: 'metallurgy', cost: { stone: 40, wood: 30, ore: 20 }, labor: 180, color: '#d57a55', perPopulation: 20, maxCount: 5, priority: 10 },
  { id: 'school', name: 'École', description: 'Amplifie l’enseignement et la recherche.', tech: 'writing', cost: { wood: 60, stone: 40, goods: 5 }, labor: 220, color: '#9b8ec4', perPopulation: 25, maxCount: 5, priority: 11 },
  { id: 'factory', name: 'Usine', description: 'Produit des biens, consomme des ressources et demande de l’énergie.', tech: 'industry', cost: { wood: 100, stone: 100, metal: 40 }, labor: 350, color: '#b66d62', perPopulation: 30, maxCount: 4, priority: 12 },
  { id: 'powerPlant', name: 'Centrale', description: 'Convertit du bois en énergie pour les infrastructures avancées.', tech: 'electricity', cost: { stone: 150, metal: 100 }, labor: 450, color: '#e0c35b', perPopulation: 40, maxCount: 3, priority: 13 },
  { id: 'laboratory', name: 'Laboratoire', description: 'Produit de la recherche avec du métal, des biens et de l’énergie.', tech: 'digital', cost: { stone: 60, metal: 80, goods: 30 }, labor: 400, color: '#68b7b0', perPopulation: 30, maxCount: 4, priority: 14 },
];

export const TECH_BY_ID = Object.fromEntries(TECHS.map((tech) => [tech.id, tech])) as Record<TechId, TechDefinition>;
export const BUILDING_BY_ID = Object.fromEntries(BUILDINGS.map((building) => [building.id, building])) as Record<BuildingType, BuildingDefinition>;

export const DEFAULT_TRAITS: Traits = {
  intelligence: 50,
  curiosity: 50,
  cooperation: 55,
  aggression: 15,
  strength: 50,
  fertility: 55,
};

export function emptyInventory(): Record<MaterialId, number> {
  return { food: 0, water: 0, wood: 0, stone: 0, ore: 0, tools: 0, metal: 0, goods: 0 };
}

export function createDefaultWorldConfig(seed = 184731): WorldConfig {
  return {
    seed,
    environment: 'procedural',
    width: 1600,
    height: 1000,
    cellSize: 40,
    resources: {
      food: { initial: 72, renewal: 58, rarity: 38, distribution: 52 },
      water: { initial: 82, renewal: 68, rarity: 32, distribution: 68 },
      wood: { initial: 68, renewal: 42, rarity: 42, distribution: 58 },
      stone: { initial: 52, renewal: 0, rarity: 52, distribution: 72 },
      ore: { initial: 38, renewal: 0, rarity: 72, distribution: 84 },
    },
    initialPopulations: [
      {
        name: 'Clan de l’Aube',
        color: '#e8b86d',
        size: 26,
        territory: { x: 430, y: 500, radius: 190 },
        traits: { ...DEFAULT_TRAITS, intelligence: 58, curiosity: 62, cooperation: 72, aggression: 4 },
      },
      {
        name: 'Peuple de la Rivière',
        color: '#69b7d0',
        size: 24,
        territory: { x: 1170, y: 510, radius: 190 },
        traits: { ...DEFAULT_TRAITS, intelligence: 52, curiosity: 54, cooperation: 60, aggression: 24 },
      },
    ],
  };
}

export const POPULATION_COLORS = ['#e8b86d', '#69b7d0', '#d98595', '#8fc47d', '#b39ddb', '#e07a5f', '#75c9b7', '#d6cf72'];
