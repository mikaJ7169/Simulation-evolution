import { DEFAULT_TRAITS, ENVIRONMENTS, emptyInventory } from './data';
import { DeterministicRandom, clamp, distance, hashNoise, smoothNoise } from './random';
import type {
  Agent,
  Biome,
  Inventory,
  MaterialId,
  Population,
  PopulationSetup,
  ResourceCell,
  ResourceId,
  Traits,
  TraitId,
  WorldConfig,
} from './types';

const RESOURCE_OFFSETS: Record<ResourceId, number> = {
  food: 11,
  water: 29,
  wood: 47,
  stone: 71,
  ore: 97,
};

const RESOURCE_IDS: ResourceId[] = ['food', 'water', 'wood', 'stone', 'ore'];
const TRAIT_IDS: TraitId[] = ['intelligence', 'curiosity', 'cooperation', 'aggression', 'strength', 'fertility'];

export function cloneConfig(config: WorldConfig): WorldConfig {
  return structuredClone(config);
}

export function generateCells(config: WorldConfig, rng: DeterministicRandom): ResourceCell[] {
  const cols = Math.ceil(config.width / config.cellSize);
  const rows = Math.ceil(config.height / config.cellSize);
  const cells: ResourceCell[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = (col + 0.5) * config.cellSize;
      const y = (row + 0.5) * config.cellSize;
      const elevation = smoothNoise(col / 7, row / 7, config.seed + 101);
      const moisture = smoothNoise(col / 6 + 31, row / 6 - 17, config.seed + 211);
      const coast = smoothNoise(col / 9 - 13, row / 9 + 43, config.seed + 307);
      const latitude = Math.abs(y / config.height - 0.5) * 2;
      let biome: Biome;
      if (config.environment !== 'procedural') {
        biome = config.environment;
      } else if (latitude > 0.82 && elevation < 0.7) {
        biome = 'tundra';
      } else if (elevation > 0.72) {
        biome = 'mountain';
      } else if (coast < 0.27) {
        biome = 'coast';
      } else if (moisture < 0.35) {
        biome = 'desert';
      } else if (moisture > 0.61) {
        biome = 'forest';
      } else {
        biome = 'plain';
      }
      const environment = ENVIRONMENTS[biome];
      const cellResources = {} as Record<ResourceId, number>;
      const cellCapacity = {} as Record<ResourceId, number>;
      for (const resource of RESOURCE_IDS) {
        const settings = config.resources[resource];
        const distribution = settings.distribution / 100;
        const noise = smoothNoise(
          col / (5.5 - distribution * 2.5) + RESOURCE_OFFSETS[resource],
          row / (5.5 - distribution * 2.5) - RESOURCE_OFFSETS[resource],
          config.seed + RESOURCE_OFFSETS[resource] * 13,
        );
        const uniform = 0.8 + noise * 0.4;
        const clustered = Math.pow(noise, 1.2 + distribution * 2.4) * 2.2;
        const distributionFactor = uniform * (1 - distribution) + clustered * distribution;
        const patch = hashNoise(col, row, config.seed + RESOURCE_OFFSETS[resource] * 31);
        const patchFactor = patch < (settings.rarity / 100) * 0.55 ? 0.12 : 1.25;
        const rarityFactor = 1.15 - settings.rarity / 160;
        const resourceMultiplier = resource === 'water' ? 1.45 : resource === 'food' ? 1.15 : 1;
        const base = settings.initial <= 0
          ? 0
          : (18 + settings.initial * 1.4)
            * environment.modifiers[resource]
            * distributionFactor
            * patchFactor
            * rarityFactor
            * resourceMultiplier;
        const cap = Math.max(0, base);
        cellCapacity[resource] = cap;
        cellResources[resource] = cap * rng.range(0.68, 1);
      }
      cells.push({
        index: cells.length,
        col,
        row,
        x,
        y,
        biome,
        movement: environment.movement * rng.range(0.92, 1.08),
        hazard: clamp(environment.hazard * rng.range(0.75, 1.25), 0, 1),
        resources: cellResources,
        capacity: cellCapacity,
      });
    }
  }
  for (const setup of config.initialPopulations) {
    for (const cell of cells) {
      if (distance(cell.x, cell.y, setup.territory.x, setup.territory.y) > setup.territory.radius) continue;
      const minima: Partial<Record<ResourceId, number>> = { food: 55, water: 65, wood: 30 };
      for (const resource of RESOURCE_IDS) {
        const minimum = minima[resource];
        if (minimum === undefined || config.resources[resource].initial <= 15) continue;
        cell.capacity[resource] = Math.max(cell.capacity[resource], minimum);
        cell.resources[resource] = Math.max(cell.resources[resource], minimum);
      }
    }
  }
  return cells;
}

export function createPopulation(id: number, setup: PopulationSetup, tick: number): Population {
  const stockpile = emptyInventory();
  stockpile.food = setup.size * 1.8;
  stockpile.water = setup.size * 1.8;
  stockpile.wood = 25;
  stockpile.stone = 15;
  return {
    id,
    name: setup.name,
    color: setup.color,
    territory: { ...setup.territory },
    traits: { ...setup.traits },
    stockpile,
    unlockedTech: [],
    research: {},
    relations: {},
    energy: 0,
    crisisDays: 0,
    createdTick: tick,
    extinct: false,
  };
}

export function createAgent(
  id: number,
  population: Population,
  config: WorldConfig,
  rng: DeterministicRandom,
  adultOnly = false,
): Agent {
  const angle = rng.range(0, Math.PI * 2);
  const radius = Math.sqrt(rng.next()) * population.territory.radius * 0.42;
  const ageDays = adultOnly
    ? rng.range(18, 38) * 360
    : rng.chance(0.76)
      ? rng.range(16, 46) * 360
      : rng.range(2, 68) * 360;
  const age = ageDays / 360;
  const traits = varyTraits(population.traits, rng, 9);
  const inventory = emptyInventory();
  inventory.food = rng.range(10, 22);
  inventory.water = rng.range(10, 22);
  return {
    id,
    populationId: population.id,
    name: generateName(rng),
    x: clamp(population.territory.x + Math.cos(angle) * radius, 2, config.width - 2),
    y: clamp(population.territory.y + Math.sin(angle) * radius, 2, config.height - 2),
    ageDays,
    health: rng.range(82, 100),
    needs: {
      food: rng.range(5, 24),
      water: rng.range(5, 24),
      security: rng.range(3, 18),
      rest: rng.range(5, 28),
      reproduction: age >= 16 && age <= 45 ? rng.range(12, 42) : 0,
    },
    traits,
    inventory,
    knowledge: clamp(4 + age * 0.45 + traits.intelligence * 0.12, 0, 70),
    task: 'idle',
    targetAgentId: null,
    targetBuildingId: null,
    targetCell: null,
    targetX: population.territory.x,
    targetY: population.territory.y,
    homeBuildingId: null,
    relationships: {},
    generation: 0,
    parentIds: [],
    fertilityCooldown: rng.range(0, 45),
    attackCooldown: 0,
    tradeCooldown: rng.range(0, 20),
    provokedBy: null,
    alive: true,
  };
}

export function varyTraits(base: Traits, rng: DeterministicRandom, variation: number): Traits {
  const result = { ...base };
  for (const trait of TRAIT_IDS) {
    result[trait] = clamp(base[trait] + rng.gaussian() * variation);
  }
  return result;
}

export function inheritTraits(parentA: Traits, parentB: Traits, rng: DeterministicRandom): Traits {
  const result = { ...DEFAULT_TRAITS };
  for (const trait of TRAIT_IDS) {
    const inheritance = (parentA[trait] + parentB[trait]) / 2 + rng.gaussian() * 4;
    const mutation = rng.chance(0.08) ? rng.gaussian() * 7 : 0;
    result[trait] = clamp(inheritance + mutation);
  }
  return result;
}

export function generateName(rng: DeterministicRandom): string {
  const starts = ['A', 'B', 'D', 'E', 'K', 'L', 'M', 'N', 'O', 'R', 'S', 'T', 'V', 'Y'];
  const middles = ['a', 'e', 'i', 'o', 'u', 'an', 'en', 'or', 'al', 'ir'];
  const ends = ['n', 'ra', 'len', 'mir', 'dor', 'sa', 'tek', 'va', 'ren', 'lis', 'ka', 'an'];
  return `${rng.pick(starts)}${rng.pick(middles)}${rng.pick(ends)}`;
}

export function cellIndexAt(config: WorldConfig, x: number, y: number): number {
  const cols = Math.ceil(config.width / config.cellSize);
  const col = clamp(Math.floor(x / config.cellSize), 0, cols - 1);
  const row = clamp(Math.floor(y / config.cellSize), 0, Math.ceil(config.height / config.cellSize) - 1);
  return row * cols + col;
}

export function inventoryTotal(inventory: Inventory): number {
  return Object.values(inventory).reduce((sum, value) => sum + value, 0);
}

export function canAfford(inventory: Inventory, cost: Partial<Record<MaterialId, number>>): boolean {
  return Object.entries(cost).every(([material, amount]) => inventory[material as MaterialId] >= (amount ?? 0));
}

export function consumeInventory(inventory: Inventory, cost: Partial<Record<MaterialId, number>>): boolean {
  if (!canAfford(inventory, cost)) return false;
  for (const [material, amount] of Object.entries(cost)) {
    inventory[material as MaterialId] -= amount ?? 0;
  }
  return true;
}

export function addToInventory(inventory: Inventory, material: MaterialId, amount: number, capacity = Number.POSITIVE_INFINITY): number {
  const accepted = Math.max(0, Math.min(amount, capacity - inventoryTotal(inventory)));
  inventory[material] += accepted;
  return accepted;
}
