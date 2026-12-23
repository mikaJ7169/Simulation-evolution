export type EnvironmentId = 'forest' | 'plain' | 'desert' | 'mountain' | 'coast' | 'tundra' | 'procedural';
export type Biome = Exclude<EnvironmentId, 'procedural'>;
export type ResourceId = 'food' | 'water' | 'wood' | 'stone' | 'ore';
export type MaterialId = ResourceId | 'tools' | 'metal' | 'goods';
export type TraitId = 'intelligence' | 'curiosity' | 'cooperation' | 'aggression' | 'strength' | 'fertility';
export type NeedId = 'food' | 'water' | 'security' | 'rest' | 'reproduction';
export type TechId = 'fire' | 'tools' | 'shelters' | 'agriculture' | 'domestication' | 'villages' | 'specialization' | 'writing' | 'metallurgy' | 'machines' | 'industry' | 'electricity' | 'digital';
export type BuildingType = 'hearth' | 'shelter' | 'well' | 'farm' | 'irrigation' | 'workshop' | 'road' | 'house' | 'warehouse' | 'forge' | 'school' | 'factory' | 'powerPlant' | 'laboratory';
export type TaskType = 'idle' | 'eat' | 'drink' | 'gather' | 'hunt' | 'fish' | 'explore' | 'flee' | 'cooperate' | 'trade' | 'construct' | 'teach' | 'research' | 'produce' | 'fight' | 'rest' | 'deposit' | 'reproduce' | 'migrate' | 'raid';
export type EventType = 'naissance' | 'mort' | 'conflit' | 'technologie' | 'construction' | 'migration' | 'échange' | 'population' | 'environnement';

export interface Traits {
  intelligence: number;
  curiosity: number;
  cooperation: number;
  aggression: number;
  strength: number;
  fertility: number;
}

export interface Needs {
  food: number;
  water: number;
  security: number;
  rest: number;
  reproduction: number;
}

export type Inventory = Record<MaterialId, number>;

export interface Territory {
  x: number;
  y: number;
  radius: number;
}

export interface ResourceSettings {
  initial: number;
  renewal: number;
  rarity: number;
  distribution: number;
}

export interface PopulationSetup {
  name: string;
  color: string;
  size: number;
  territory: Territory;
  traits: Traits;
}

export interface WorldConfig {
  seed: number;
  environment: EnvironmentId;
  width: number;
  height: number;
  cellSize: number;
  resources: Record<ResourceId, ResourceSettings>;
  initialPopulations: PopulationSetup[];
}

export interface Agent {
  id: number;
  populationId: number;
  name: string;
  x: number;
  y: number;
  ageDays: number;
  health: number;
  needs: Needs;
  traits: Traits;
  inventory: Inventory;
  knowledge: number;
  task: TaskType;
  targetAgentId: number | null;
  targetBuildingId: number | null;
  targetCell: number | null;
  targetX: number;
  targetY: number;
  homeBuildingId: number | null;
  relationships: Record<string, number>;
  generation: number;
  parentIds: number[];
  fertilityCooldown: number;
  attackCooldown: number;
  tradeCooldown: number;
  provokedBy: number | null;
  alive: boolean;
}

export interface Population {
  id: number;
  name: string;
  color: string;
  territory: Territory;
  traits: Traits;
  stockpile: Inventory;
  unlockedTech: TechId[];
  research: Record<string, number>;
  relations: Record<string, number>;
  energy: number;
  crisisDays: number;
  createdTick: number;
  extinct: boolean;
}

export interface ResourceCell {
  index: number;
  col: number;
  row: number;
  x: number;
  y: number;
  biome: Biome;
  movement: number;
  hazard: number;
  resources: Record<ResourceId, number>;
  capacity: Record<ResourceId, number>;
}

export interface Building {
  id: number;
  populationId: number;
  type: BuildingType;
  x: number;
  y: number;
  progress: number;
  laborRequired: number;
  status: 'building' | 'active';
  health: number;
  workers: number;
  createdTick: number;
  completedTick: number | null;
}

export interface SimulationEvent {
  id: number;
  tick: number;
  type: EventType;
  message: string;
  populationId?: number;
  agentId?: number;
  buildingId?: number;
  important: boolean;
}

export interface HistoryPoint {
  tick: number;
  population: number;
  births: number;
  deaths: number;
  conflicts: number;
  food: number;
  water: number;
  wood: number;
  stone: number;
  ore: number;
  techLevel: number;
}

export interface SimulationStats {
  births: number;
  deaths: number;
  conflicts: number;
  trades: number;
  constructions: number;
  technologies: number;
  peakPopulation: number;
}

export interface SimulationState {
  version: 1;
  tick: number;
  config: WorldConfig;
  nextAgentId: number;
  nextPopulationId: number;
  nextBuildingId: number;
  nextEventId: number;
  agents: Agent[];
  populations: Population[];
  cells: ResourceCell[];
  buildings: Building[];
  events: SimulationEvent[];
  timeline: SimulationEvent[];
  history: HistoryPoint[];
  historyInterval: number;
  lastConflictLogTick: number;
  stats: SimulationStats;
}

export interface SerializedSimulation {
  version: 1;
  rngState: number;
  state: SimulationState;
}

export interface Selection {
  type: 'agent' | 'population' | 'building';
  id: number;
}

export interface TechDefinition {
  id: TechId;
  name: string;
  description: string;
  requiredKnowledge: number;
  prerequisites: TechId[];
  minPopulation: number;
  cost: Partial<Record<MaterialId, number>>;
  requiredBuildings: Partial<Record<BuildingType, number>>;
  surplus: number;
}

export interface BuildingDefinition {
  id: BuildingType;
  name: string;
  description: string;
  tech: TechId;
  cost: Partial<Record<MaterialId, number>>;
  labor: number;
  color: string;
  perPopulation: number;
  maxCount: number;
  priority: number;
}

export interface EnvironmentDefinition {
  id: EnvironmentId;
  name: string;
  description: string;
  modifiers: Record<ResourceId, number>;
  movement: number;
  hazard: number;
  colors: Record<Biome, string>;
}
