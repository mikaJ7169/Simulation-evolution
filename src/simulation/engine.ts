import { BUILDINGS, BUILDING_BY_ID, ENVIRONMENTS, TECHS, TECH_BY_ID, emptyInventory } from './data';
import { DeterministicRandom, clamp, distance } from './random';
import { SpatialHash } from './spatial';
import type {
  Agent,
  Building,
  BuildingType,
  HistoryPoint,
  MaterialId,
  Population,
  PopulationSetup,
  ResourceCell,
  ResourceId,
  SerializedSimulation,
  SimulationEvent,
  SimulationState,
  TaskType,
  TechId,
  Traits,
  TraitId,
  WorldConfig,
} from './types';
import {
  addToInventory,
  canAfford,
  cellIndexAt,
  cloneConfig,
  consumeInventory,
  createAgent,
  createPopulation,
  generateCells,
  inheritTraits,
  inventoryTotal,
} from './world';

const RESOURCE_IDS: ResourceId[] = ['food', 'water', 'wood', 'stone', 'ore'];
const TRAIT_IDS: TraitId[] = ['intelligence', 'curiosity', 'cooperation', 'aggression', 'strength', 'fertility'];
const PRODUCTION_BUILDINGS: BuildingType[] = ['farm', 'workshop', 'forge', 'school', 'factory', 'powerPlant', 'laboratory'];
const RENEWAL_RATES: Record<ResourceId, number> = { food: 0.012, water: 0.02, wood: 0.006, stone: 0, ore: 0 };

export class SimulationEngine {
  state: SimulationState;
  private rng: DeterministicRandom;
  private readonly agentIndex = new SpatialHash<Agent>(80);
  private readonly buildingIndex = new SpatialHash<Building>(100);
  private readonly memberCounts = new Map<number, number>();
  private readonly projectsByPopulation = new Map<number, Building[]>();
  private readonly productionByPopulation = new Map<number, Building[]>();
  private readonly buildingsById = new Map<number, Building>();
  private readonly warehouseCounts = new Map<number, number>();
  private readonly housingCapacities = new Map<number, number>();

  constructor(config: WorldConfig) {
    const world = cloneConfig(config);
    this.rng = new DeterministicRandom(world.seed);
    this.state = {
      version: 1,
      tick: 0,
      config: world,
      nextAgentId: 1,
      nextPopulationId: 1,
      nextBuildingId: 1,
      nextEventId: 1,
      agents: [],
      populations: [],
      cells: generateCells(world, this.rng),
      buildings: [],
      events: [],
      timeline: [],
      history: [],
      historyInterval: 15,
      lastConflictLogTick: -1000,
      stats: { births: 0, deaths: 0, conflicts: 0, trades: 0, constructions: 0, technologies: 0, peakPopulation: 0 },
    };
    for (const setup of world.initialPopulations) this.addPopulation(setup, false);
    this.logEvent('environnement', `Le monde ${(world.seed >>> 0).toString(16)} apparaît : ${ENVIRONMENTS[world.environment].name.toLowerCase()}.`, undefined, undefined, undefined, true);
    this.recordHistory(true);
    this.rebuildIndex();
  }

  snapshot(): SimulationState {
    return {
      ...this.state,
      agents: [...this.state.agents],
      populations: [...this.state.populations],
      buildings: [...this.state.buildings],
      events: [...this.state.events],
      timeline: [...this.state.timeline],
      history: [...this.state.history],
    };
  }

  step(): void {
    this.state.tick += 1;
    this.rebuildIndex();
    this.regenerateResources();
    for (const building of this.state.buildings) building.workers = 0;
    const agents = [...this.state.agents];
    for (const agent of agents) if (agent.alive) this.updateAgent(agent);
    this.updateBuildings();
    this.updatePopulations();
    this.removeDead();
    if (this.state.tick % this.state.historyInterval === 0) this.recordHistory();
  }

  serialize(): string {
    const saved: SerializedSimulation = { version: 1, rngState: this.rng.state, state: this.state };
    return JSON.stringify(saved);
  }

  static deserialize(json: string): SimulationEngine {
    let saved: SerializedSimulation;
    try {
      saved = JSON.parse(json) as SerializedSimulation;
    } catch {
      throw new Error('Le fichier JSON est illisible.');
    }
    if (
      !saved || saved.version !== 1 || saved.state?.version !== 1 || !Number.isFinite(saved.rngState) ||
      !saved.state.config?.resources || !Array.isArray(saved.state.config.initialPopulations) ||
      !Array.isArray(saved.state.agents) || !Array.isArray(saved.state.populations) ||
      !Array.isArray(saved.state.cells) || !Array.isArray(saved.state.buildings) ||
      !Array.isArray(saved.state.events) || !Array.isArray(saved.state.timeline) || !Array.isArray(saved.state.history)
    ) {
      throw new Error('Ce fichier ne contient pas une sauvegarde Æon valide.');
    }
    const engine = new SimulationEngine(saved.state.config);
    engine.state = saved.state;
    engine.rng.state = saved.rngState;
    engine.rebuildIndex();
    return engine;
  }

  addAgent(populationId: number, overrides: Partial<Agent> = {}): Agent | null {
    const population = this.getPopulation(populationId);
    if (!population) return null;
    const agent = createAgent(this.state.nextAgentId, population, this.state.config, this.rng, true);
    this.state.nextAgentId += 1;
    Object.assign(agent, overrides);
    agent.populationId = populationId;
    agent.alive = true;
    population.extinct = false;
    this.state.agents.push(agent);
    this.agentIndex.insert(agent, agent.x, agent.y);
    this.memberCounts.set(populationId, (this.memberCounts.get(populationId) ?? 0) + 1);
    this.state.stats.peakPopulation = Math.max(this.state.stats.peakPopulation, this.state.agents.length);
    this.logEvent('population', `${agent.name} rejoint ${population.name}.`, populationId, agent.id);
    return agent;
  }

  removeAgent(agentId: number): boolean {
    const agent = this.getAgent(agentId);
    if (!agent) return false;
    const population = this.getPopulation(agent.populationId);
    agent.alive = false;
    this.state.agents = this.state.agents.filter((item) => item.id !== agentId);
    for (const other of this.state.agents) {
      if (other.targetAgentId === agentId) other.targetAgentId = null;
      if (other.provokedBy === agentId) other.provokedBy = null;
    }
    this.logEvent('population', `${agent.name} a été retiré${population ? ` de ${population.name}` : ''}.`, agent.populationId);
    this.rebuildIndex();
    return true;
  }

  addPopulation(setup: PopulationSetup, announce = true): Population {
    const population = createPopulation(this.state.nextPopulationId, setup, this.state.tick);
    this.state.nextPopulationId += 1;
    this.state.populations.push(population);
    for (const other of this.state.populations) {
      if (other.id === population.id) continue;
      population.relations[String(other.id)] = 0;
      other.relations[String(population.id)] = 0;
    }
    const size = Math.max(0, Math.floor(setup.size));
    for (let index = 0; index < size; index += 1) {
      const agent = createAgent(this.state.nextAgentId, population, this.state.config, this.rng);
      this.state.nextAgentId += 1;
      this.state.agents.push(agent);
    }
    this.state.stats.peakPopulation = Math.max(this.state.stats.peakPopulation, this.state.agents.length);
    if (announce) this.logEvent('population', `${population.name} s’installe sur le territoire avec ${size} membres.`, population.id, undefined, undefined, true);
    this.rebuildIndex();
    return population;
  }

  setPopulationSize(populationId: number, size: number): boolean {
    const population = this.getPopulation(populationId);
    if (!population) return false;
    const target = Math.max(0, Math.floor(size));
    const members = this.getPopulationMembers(populationId);
    if (target > members.length) {
      for (let index = members.length; index < target; index += 1) {
        const agent = createAgent(this.state.nextAgentId, population, this.state.config, this.rng, true);
        this.state.nextAgentId += 1;
        this.state.agents.push(agent);
      }
      population.extinct = false;
    } else if (target < members.length) {
      const removed = new Set(members.slice(target).map((agent) => agent.id));
      for (const agent of members) if (removed.has(agent.id)) agent.alive = false;
      this.state.agents = this.state.agents.filter((agent) => !removed.has(agent.id));
      for (const agent of this.state.agents) {
        if (agent.targetAgentId !== null && removed.has(agent.targetAgentId)) agent.targetAgentId = null;
        if (agent.provokedBy !== null && removed.has(agent.provokedBy)) agent.provokedBy = null;
      }
    }
    this.state.stats.peakPopulation = Math.max(this.state.stats.peakPopulation, this.state.agents.length);
    this.logEvent('population', `${population.name} compte maintenant ${target} membres après modification directe.`, populationId);
    this.rebuildIndex();
    return true;
  }

  removePopulation(populationId: number): boolean {
    const population = this.getPopulation(populationId);
    if (!population) return false;
    this.state.agents = this.state.agents.filter((agent) => agent.populationId !== populationId);
    this.state.buildings = this.state.buildings.filter((building) => building.populationId !== populationId);
    this.state.populations = this.state.populations.filter((item) => item.id !== populationId);
    for (const other of this.state.populations) delete other.relations[String(populationId)];
    this.logEvent('population', `${population.name} a été retiré de la simulation.`, undefined, undefined, undefined, true);
    this.rebuildIndex();
    return true;
  }

  updateAgentTraits(agentId: number, traits: Partial<Traits>): boolean {
    const agent = this.getAgent(agentId);
    if (!agent) return false;
    for (const trait of TRAIT_IDS) {
      const value = traits[trait];
      if (value !== undefined) agent.traits[trait] = clamp(value);
    }
    return true;
  }

  updatePopulationTraits(populationId: number, traits: Partial<Traits>): boolean {
    const population = this.getPopulation(populationId);
    if (!population) return false;
    for (const trait of TRAIT_IDS) {
      const value = traits[trait];
      if (value !== undefined) population.traits[trait] = clamp(value);
    }
    for (const agent of this.state.agents) if (agent.populationId === populationId) agent.traits = { ...population.traits };
    return true;
  }

  updatePopulation(populationId: number, updates: { name?: string; color?: string; territory?: Population['territory'] }): boolean {
    const population = this.getPopulation(populationId);
    if (!population) return false;
    if (updates.name?.trim()) population.name = updates.name.trim().slice(0, 60);
    if (updates.color && /^#[0-9a-fA-F]{6}$/.test(updates.color)) population.color = updates.color;
    if (updates.territory) {
      population.territory = {
        x: clamp(updates.territory.x, 0, this.state.config.width),
        y: clamp(updates.territory.y, 0, this.state.config.height),
        radius: clamp(updates.territory.radius, 30, 450),
      };
    }
    return true;
  }

  updateAgentName(agentId: number, name: string): boolean {
    const agent = this.getAgent(agentId);
    if (!agent || !name.trim()) return false;
    agent.name = name.trim().slice(0, 60);
    return true;
  }

  removeBuilding(buildingId: number): boolean {
    const building = this.state.buildings.find((item) => item.id === buildingId);
    if (!building) return false;
    const population = this.getPopulation(building.populationId);
    const definition = BUILDING_BY_ID[building.type];
    if (population) {
      for (const [material, amount] of Object.entries(definition.cost)) {
        this.depositStockpile(population, material as MaterialId, (amount ?? 0) * 0.25);
      }
    }
    this.state.buildings = this.state.buildings.filter((item) => item.id !== buildingId);
    for (const agent of this.state.agents) {
      if (agent.homeBuildingId === buildingId) agent.homeBuildingId = null;
      if (agent.targetBuildingId === buildingId) agent.targetBuildingId = null;
    }
    this.logEvent('construction', `${definition.name} est démantelé${population ? ` à ${population.name}` : ''}.`, building.populationId, undefined, buildingId);
    this.rebuildIndex();
    return true;
  }

  findNearestAgent(x: number, y: number, radius: number): Agent | null {
    let best: Agent | null = null;
    let bestDistance = radius;
    for (const agent of this.agentIndex.query(x, y, radius)) {
      if (!agent.alive) continue;
      const current = distance(x, y, agent.x, agent.y);
      if (current <= bestDistance) {
        best = agent;
        bestDistance = current;
      }
    }
    return best;
  }

  findNearestBuilding(x: number, y: number, radius: number): Building | null {
    let best: Building | null = null;
    let bestDistance = radius;
    for (const building of this.buildingIndex.query(x, y, radius)) {
      const current = distance(x, y, building.x, building.y);
      if (current <= bestDistance) {
        best = building;
        bestDistance = current;
      }
    }
    return best;
  }

  getAgent(agentId: number): Agent | undefined {
    return this.state.agents.find((agent) => agent.id === agentId);
  }

  getPopulation(populationId: number): Population | undefined {
    return this.state.populations.find((population) => population.id === populationId);
  }

  getPopulationMembers(populationId: number): Agent[] {
    return this.state.agents.filter((agent) => agent.populationId === populationId && agent.alive);
  }

  getResearchTarget(populationId: number): TechId | null {
    const population = this.getPopulation(populationId);
    return population ? this.currentResearch(population) : null;
  }

  getPopulationCapacity(populationId: number): number {
    const population = this.getPopulation(populationId);
    return population ? this.populationCapacity(population) : 0;
  }

  getStockpileCapacity(populationId: number): number {
    const population = this.getPopulation(populationId);
    return population ? this.stockpileCapacity(population) : 0;
  }

  private regenerateResources(): void {
    if (this.state.tick % 5 !== 0) return;
    for (const cell of this.state.cells) {
      for (const resource of RESOURCE_IDS) {
        const settings = this.state.config.resources[resource];
        if (settings.renewal <= 0 || RENEWAL_RATES[resource] === 0) continue;
        const regeneration = cell.capacity[resource] * (settings.renewal / 100) * RENEWAL_RATES[resource] * 5;
        cell.resources[resource] = Math.min(cell.capacity[resource], cell.resources[resource] + regeneration);
      }
    }
  }

  private rebuildIndex(): void {
    this.agentIndex.clear();
    this.buildingIndex.clear();
    this.memberCounts.clear();
    this.projectsByPopulation.clear();
    this.productionByPopulation.clear();
    this.buildingsById.clear();
    this.warehouseCounts.clear();
    this.housingCapacities.clear();
    for (const population of this.state.populations) {
      this.memberCounts.set(population.id, 0);
      this.projectsByPopulation.set(population.id, []);
      this.productionByPopulation.set(population.id, []);
      this.warehouseCounts.set(population.id, 0);
      this.housingCapacities.set(population.id, 0);
    }
    for (const agent of this.state.agents) {
      if (!agent.alive) continue;
      this.agentIndex.insert(agent, agent.x, agent.y);
      this.memberCounts.set(agent.populationId, (this.memberCounts.get(agent.populationId) ?? 0) + 1);
    }
    for (const building of this.state.buildings) {
      this.buildingIndex.insert(building, building.x, building.y);
      this.buildingsById.set(building.id, building);
      if (building.status === 'building') this.projectsByPopulation.get(building.populationId)?.push(building);
      else {
        if (PRODUCTION_BUILDINGS.includes(building.type)) this.productionByPopulation.get(building.populationId)?.push(building);
        if (building.type === 'warehouse') this.warehouseCounts.set(building.populationId, (this.warehouseCounts.get(building.populationId) ?? 0) + 1);
        if (building.type === 'shelter' || building.type === 'house') this.housingCapacities.set(building.populationId, (this.housingCapacities.get(building.populationId) ?? 0) + (building.type === 'shelter' ? 6 : 8));
      }
    }
  }

  private updateAgent(agent: Agent): void {
    const population = this.getPopulation(agent.populationId);
    if (!population) {
      agent.alive = false;
      return;
    }
    agent.ageDays += 1;
    agent.fertilityCooldown = Math.max(0, agent.fertilityCooldown - 1);
    agent.attackCooldown = Math.max(0, agent.attackCooldown - 1);
    agent.tradeCooldown = Math.max(0, agent.tradeCooldown - 1);
    const age = agent.ageDays / 360;
    const childFactor = age < 15 ? 0.72 : 1;
    agent.needs.food = clamp(agent.needs.food + 0.55 * childFactor);
    agent.needs.water = clamp(agent.needs.water + 0.82 * childFactor);
    agent.needs.rest = clamp(agent.needs.rest + 0.34);
    agent.needs.security = clamp(agent.needs.security - 0.08 + this.getCell(agent.x, agent.y).hazard * 0.025);
    if (age >= 16 && age <= 48) agent.needs.reproduction = clamp(agent.needs.reproduction + 0.055 + agent.traits.fertility * 0.00045);
    else agent.needs.reproduction = Math.max(0, agent.needs.reproduction - 0.2);
    this.chooseAndAct(agent, population);
    if (agent.alive) this.applyHealthConsequences(agent);
  }

  private applyHealthConsequences(agent: Agent): void {
    const age = agent.ageDays / 360;
    if (agent.needs.food > 80) agent.health -= (agent.needs.food - 70) * 0.025;
    if (agent.needs.water > 80) agent.health -= (agent.needs.water - 70) * 0.037;
    if (agent.needs.rest > 96) agent.health -= 0.08;
    if (age > 55) agent.health -= (age - 55) * 0.0018;
    const cell = this.getCell(agent.x, agent.y);
    const sheltered = this.nearbyActiveBuilding(agent.x, agent.y, 45, ['shelter', 'house', 'hearth']) !== null;
    const protection = sheltered ? 0.45 : 1;
    const intelligenceProtection = 1 - agent.traits.intelligence * 0.0035;
    if (this.rng.chance(cell.hazard * 0.0035 * protection * intelligenceProtection)) {
      agent.health -= this.rng.range(1.5, 5.5);
      agent.needs.security = clamp(agent.needs.security + 12);
    }
    if (agent.needs.food < 45 && agent.needs.water < 45 && agent.needs.rest < 60 && age < 55) agent.health = Math.min(100, agent.health + 0.035);
    agent.health = clamp(agent.health);
    if (agent.health <= 0) this.killAgent(agent, agent.needs.water > 85 ? 'déshydratation' : agent.needs.food > 85 ? 'faim' : age > 55 ? 'vieillesse' : 'exposition');
  }

  private chooseAndAct(agent: Agent, population: Population): void {
    agent.targetAgentId = null;
    agent.targetBuildingId = null;
    const toolReserve = population.unlockedTech.includes('specialization') ? 2 : 0;
    if (agent.inventory.tools < 1 && population.stockpile.tools > toolReserve && this.nearHome(agent, population, 35)) {
      population.stockpile.tools -= 1;
      agent.inventory.tools = 1;
    }
    if ((agent.inventory.food > 1 || (this.nearHome(agent, population, 35) && population.stockpile.food > 0)) && agent.needs.food > 52) {
      this.eat(agent, population);
      return;
    }
    if ((agent.inventory.water > 1 || (this.nearHome(agent, population, 35) && population.stockpile.water > 0)) && agent.needs.water > 52) {
      this.drink(agent, population);
      return;
    }
    if (this.handleSocial(agent, population)) return;
    if (agent.needs.water > 68) {
      agent.task = 'drink';
      this.gather(agent, population, 'water');
      return;
    }
    if (agent.needs.food > 68) {
      agent.task = 'gather';
      this.gather(agent, population, 'food');
      return;
    }
    if (agent.needs.rest > 78) {
      this.rest(agent, population);
      return;
    }
    if (agent.needs.reproduction > 78 && this.reproduce(agent, population)) return;
    const members = this.memberCounts.get(population.id) ?? 0;
    const capacity = this.agentCarryCapacity(agent);
    const options: { task: TaskType; score: number }[] = [
      { task: 'gather', score: 0.48 + agent.needs.food / 250 + agent.needs.water / 300 },
      { task: 'explore', score: 0.12 + agent.traits.curiosity / 150 + agent.traits.intelligence / 350 },
      { task: 'rest', score: agent.needs.rest / 180 },
      { task: 'cooperate', score: 0.08 + agent.traits.cooperation / 180 },
    ];
    if (inventoryTotal(agent.inventory) > capacity * 0.76) options.push({ task: 'deposit', score: 1.25 });
    if (population.crisisDays > 45) options.push({ task: 'migrate', score: 0.55 + population.crisisDays / 300 });
    if ((this.projectsByPopulation.get(population.id)?.length ?? 0) > 0) options.push({ task: 'construct', score: 0.5 + agent.traits.cooperation / 160 + agent.traits.strength / 150 + (100 - agent.traits.intelligence) / 250 });
    if ((this.productionByPopulation.get(population.id)?.length ?? 0) > 0) options.push({ task: 'produce', score: 0.3 + agent.traits.strength / 250 + (population.unlockedTech.includes('specialization') ? 0.25 : 0) });
    if (this.currentResearch(population) && this.hasMinimalSurplus(population, members)) options.push({ task: 'research', score: 0.22 + agent.traits.intelligence / 130 + agent.traits.curiosity / 220 + agent.knowledge / 400 });
    if (members > 1 && agent.knowledge > 18) options.push({ task: 'teach', score: 0.1 + agent.traits.intelligence / 170 + agent.traits.cooperation / 240 });
    if (agent.needs.reproduction > 42 && ageEligible(agent)) options.push({ task: 'reproduce', score: 0.18 + agent.needs.reproduction / 130 + agent.traits.fertility / 180 });
    const jitter = 0.09 * (1 - agent.traits.intelligence / 180);
    const ranked = options
      .map((option, index) => ({ option, index, score: option.score + this.rng.range(0, jitter) }))
      .sort((a, b) => b.score - a.score || a.index - b.index);
    const choice = ranked[0]?.option.task ?? 'idle';
    switch (choice) {
      case 'gather': this.gather(agent, population, this.selectResource(agent, population)); break;
      case 'explore': this.explore(agent); break;
      case 'rest': this.rest(agent, population); break;
      case 'cooperate': if (!this.cooperate(agent, population)) this.gather(agent, population, this.selectResource(agent, population)); break;
      case 'deposit': this.deposit(agent, population); break;
      case 'migrate': this.migrate(agent); break;
      case 'construct': if (!this.construct(agent, population)) this.gather(agent, population, this.selectResource(agent, population)); break;
      case 'produce': if (!this.produce(agent, population)) this.research(agent, population); break;
      case 'research': this.research(agent, population); break;
      case 'teach': if (!this.teach(agent, population)) this.research(agent, population); break;
      case 'reproduce': if (!this.reproduce(agent, population)) this.explore(agent); break;
      default: agent.task = 'idle'; break;
    }
  }

  private handleSocial(agent: Agent, population: Population): boolean {
    const nearby = this.agentIndex.query(agent.x, agent.y, 85, 32)
      .filter((other) => other.alive && other.id !== agent.id)
      .sort((a, b) => distance(agent.x, agent.y, a.x, a.y) - distance(agent.x, agent.y, b.x, b.y) || a.id - b.id);
    for (const other of nearby) {
      const currentDistance = distance(agent.x, agent.y, other.x, other.y);
      if (currentDistance > 85) continue;
      if (other.populationId === population.id) {
        if ((other.needs.food > 72 || other.needs.water > 72) && agent.traits.cooperation > 45 && this.cooperateWith(agent, other)) return true;
        continue;
      }
      const otherPopulation = this.getPopulation(other.populationId);
      if (!otherPopulation) continue;
      const relation = population.relations[String(otherPopulation.id)] ?? 0;
      const foreignTerritory = distance(agent.x, agent.y, otherPopulation.territory.x, otherPopulation.territory.y) < otherPopulation.territory.radius;
      const ownTerritory = distance(other.x, other.y, population.territory.x, population.territory.y) < population.territory.radius;
      const scarcity = this.localScarcity(agent.x, agent.y);
      const pressure = Math.min(1.5, (foreignTerritory || ownTerritory ? 0.65 : 0) + scarcity * 0.75 + (relation < -30 ? 0.45 : 0));
      if (agent.provokedBy === other.id && agent.traits.aggression >= 10) {
        this.fight(agent, other, population, otherPopulation);
        return true;
      }
      if (other.traits.aggression > 65 && agent.traits.aggression < 35 && (other.task === 'fight' || currentDistance < 48)) {
        this.flee(agent, other);
        return true;
      }
      if (agent.traits.aggression > 20 && agent.attackCooldown <= 0 && pressure > 0) {
        const probability = ((agent.traits.aggression - 15) / 85) * 0.12 * pressure;
        if (this.rng.chance(probability)) {
          this.fight(agent, other, population, otherPopulation);
          return true;
        }
      }
      if (agent.traits.aggression <= 20 && foreignTerritory && other.traits.aggression > 45) {
        this.flee(agent, other);
        return true;
      }
      if (agent.traits.aggression < 45 && other.traits.aggression < 45 && agent.traits.cooperation > 45 && other.traits.cooperation > 45 && agent.tradeCooldown <= 0 && other.tradeCooldown <= 0 && relation > -20 && this.rng.chance(0.09)) {
        this.trade(agent, other, population, otherPopulation);
        return true;
      }
    }
    if (agent.traits.aggression > 75 && agent.attackCooldown <= 0) {
      const buildings = this.buildingIndex.query(agent.x, agent.y, 110, 24)
        .filter((building) => building.populationId !== population.id)
        .sort((a, b) => distance(agent.x, agent.y, a.x, a.y) - distance(agent.x, agent.y, b.x, b.y));
      for (const building of buildings) {
        const victim = this.getPopulation(building.populationId);
        if (!victim) continue;
        const currentDistance = distance(agent.x, agent.y, building.x, building.y);
        if (currentDistance > 110) continue;
        const intrusion = distance(agent.x, agent.y, victim.territory.x, victim.territory.y) < victim.territory.radius;
        if ((intrusion || this.localScarcity(agent.x, agent.y) > 0.35) && this.rng.chance(0.08 * agent.traits.aggression / 100)) {
          this.raid(agent, building, population, victim);
          return true;
        }
      }
    }
    return false;
  }

  private fight(agent: Agent, target: Agent, population: Population, targetPopulation: Population): void {
    agent.task = 'fight';
    agent.targetAgentId = target.id;
    const currentDistance = distance(agent.x, agent.y, target.x, target.y);
    if (currentDistance > 13) {
      this.moveToward(agent, target.x, target.y, 1.15);
      return;
    }
    agent.attackCooldown = 2;
    target.provokedBy = agent.id;
    target.needs.security = clamp(target.needs.security + 22);
    const hitChance = clamp(0.76 + agent.traits.intelligence * 0.0018 - target.traits.intelligence * 0.0008, 0.55, 0.94);
    this.state.stats.conflicts += 1;
    population.relations[String(targetPopulation.id)] = clamp((population.relations[String(targetPopulation.id)] ?? 0) - 2, -100, 100);
    targetPopulation.relations[String(population.id)] = clamp((targetPopulation.relations[String(population.id)] ?? 0) - 2, -100, 100);
    agent.relationships[String(target.id)] = clamp((agent.relationships[String(target.id)] ?? 0) - 8, -100, 100);
    target.relationships[String(agent.id)] = clamp((target.relationships[String(agent.id)] ?? 0) - 12, -100, 100);
    if (!this.rng.chance(hitChance)) return;
    const damage = 2.2 + agent.traits.strength * 0.055 + agent.inventory.tools * 0.75 + this.rng.range(0, 3);
    target.health = clamp(target.health - damage);
    if (this.state.tick - this.state.lastConflictLogTick >= 12 || target.health <= 0) {
      this.logEvent('conflit', `${agent.name} (${population.name}) attaque ${target.name} (${targetPopulation.name}).`, population.id, agent.id, undefined, target.health <= 0);
      this.state.lastConflictLogTick = this.state.tick;
    }
    if (target.health <= 0) {
      this.killAgent(target, 'combat', agent);
      for (const resource of RESOURCE_IDS) {
        const loot = Math.min(target.inventory[resource], 8);
        target.inventory[resource] -= loot;
        addToInventory(agent.inventory, resource, loot, this.agentCarryCapacity(agent));
      }
      population.territory.radius = clamp(population.territory.radius + 0.35, 30, 450);
      targetPopulation.territory.radius = clamp(targetPopulation.territory.radius - 0.2, 30, 450);
    }
  }

  private raid(agent: Agent, building: Building, population: Population, victim: Population): void {
    agent.task = 'raid';
    agent.targetBuildingId = building.id;
    if (distance(agent.x, agent.y, building.x, building.y) > 15) {
      this.moveToward(agent, building.x, building.y, 1.1);
      return;
    }
    agent.attackCooldown = 3;
    building.health = clamp(building.health - (4 + agent.traits.strength * 0.045));
    building.workers = 0;
    this.state.stats.conflicts += 1;
    population.relations[String(victim.id)] = clamp((population.relations[String(victim.id)] ?? 0) - 4, -100, 100);
    victim.relations[String(population.id)] = clamp((victim.relations[String(population.id)] ?? 0) - 4, -100, 100);
    for (const resource of RESOURCE_IDS) {
      const loot = Math.min(4, victim.stockpile[resource]);
      victim.stockpile[resource] -= loot;
      addToInventory(agent.inventory, resource, loot, this.agentCarryCapacity(agent));
    }
    population.territory.radius = clamp(population.territory.radius + 0.5, 30, 450);
    victim.territory.radius = clamp(victim.territory.radius - 0.25, 30, 450);
    if (building.health <= 0) {
      this.state.buildings = this.state.buildings.filter((item) => item.id !== building.id);
      this.rebuildIndex();
      this.logEvent('conflit', `${population.name} détruit ${BUILDING_BY_ID[building.type].name.toLowerCase()} de ${victim.name}.`, population.id, agent.id, building.id, true);
    } else if (this.state.tick - this.state.lastConflictLogTick >= 12) {
      this.logEvent('conflit', `${agent.name} pille une infrastructure de ${victim.name}.`, population.id, agent.id, building.id);
      this.state.lastConflictLogTick = this.state.tick;
    }
  }

  private flee(agent: Agent, threat: Agent): void {
    agent.task = 'flee';
    agent.targetAgentId = threat.id;
    const dx = agent.x - threat.x;
    const dy = agent.y - threat.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    this.moveToward(agent, agent.x + (dx / length) * 120, agent.y + (dy / length) * 120, 1.4);
    agent.needs.security = clamp(agent.needs.security + 2);
  }

  private trade(agent: Agent, other: Agent, population: Population, otherPopulation: Population): void {
    agent.task = 'trade';
    agent.targetAgentId = other.id;
    other.task = 'trade';
    other.targetAgentId = agent.id;
    if (distance(agent.x, agent.y, other.x, other.y) > 14) {
      this.moveToward(agent, other.x, other.y);
      return;
    }
    const offered = agent.inventory.food >= agent.inventory.water ? 'food' : 'water';
    const requested = offered === 'food' ? 'water' : 'food';
    const offeredAmount = Math.min(6, agent.inventory[offered]);
    const returnedAmount = Math.min(6, other.inventory[requested]);
    if (offeredAmount <= 0 || returnedAmount <= 0) {
      agent.tradeCooldown = 5;
      return;
    }
    agent.inventory[offered] -= offeredAmount;
    other.inventory[offered] += offeredAmount;
    other.inventory[requested] -= returnedAmount;
    agent.inventory[requested] += returnedAmount;
    agent.needs[requested] = clamp(agent.needs[requested] - returnedAmount * 2);
    other.needs[offered] = clamp(other.needs[offered] - offeredAmount * 2);
    agent.tradeCooldown = 30;
    other.tradeCooldown = 30;
    agent.relationships[String(other.id)] = clamp((agent.relationships[String(other.id)] ?? 0) + 4, -100, 100);
    other.relationships[String(agent.id)] = clamp((other.relationships[String(agent.id)] ?? 0) + 4, -100, 100);
    population.relations[String(otherPopulation.id)] = clamp((population.relations[String(otherPopulation.id)] ?? 0) + 1.5, -100, 100);
    otherPopulation.relations[String(population.id)] = clamp((otherPopulation.relations[String(population.id)] ?? 0) + 1.5, -100, 100);
    agent.knowledge = clamp(agent.knowledge + Math.max(0, other.knowledge - agent.knowledge) * 0.008 * (0.5 + agent.traits.intelligence / 100));
    other.knowledge = clamp(other.knowledge + Math.max(0, agent.knowledge - other.knowledge) * 0.008 * (0.5 + other.traits.intelligence / 100));
    const agentTarget = this.currentResearch(population);
    const otherTarget = this.currentResearch(otherPopulation);
    if (agentTarget && otherPopulation.unlockedTech.includes(agentTarget)) population.research[agentTarget] = Math.min(TECH_BY_ID[agentTarget].requiredKnowledge, (population.research[agentTarget] ?? 0) + 0.35 * (0.5 + agent.traits.intelligence / 100));
    if (otherTarget && population.unlockedTech.includes(otherTarget)) otherPopulation.research[otherTarget] = Math.min(TECH_BY_ID[otherTarget].requiredKnowledge, (otherPopulation.research[otherTarget] ?? 0) + 0.35 * (0.5 + other.traits.intelligence / 100));
    this.state.stats.trades += 1;
    if (this.state.stats.trades % 10 === 1) this.logEvent('échange', `${population.name} et ${otherPopulation.name} échangent des ressources.`, population.id, agent.id);
  }

  private cooperate(agent: Agent, population: Population): boolean {
    const target = this.agentIndex.query(agent.x, agent.y, 65, 24)
      .filter((other) => other.alive && other.populationId === population.id && other.id !== agent.id && (other.needs.food > 65 || other.needs.water > 65))
      .sort((a, b) => Math.max(b.needs.food, b.needs.water) - Math.max(a.needs.food, a.needs.water))[0];
    return target ? this.cooperateWith(agent, target) : false;
  }

  private cooperateWith(agent: Agent, other: Agent): boolean {
    const resource: ResourceId = other.needs.water > other.needs.food && agent.inventory.water > 2 ? 'water' : 'food';
    const amount = Math.min(7, agent.inventory[resource]);
    if (amount <= 0) return false;
    agent.task = 'cooperate';
    agent.targetAgentId = other.id;
    if (distance(agent.x, agent.y, other.x, other.y) > 13) {
      this.moveToward(agent, other.x, other.y);
      return true;
    }
    agent.inventory[resource] -= amount;
    other.inventory[resource] += amount;
    other.needs[resource] = clamp(other.needs[resource] - amount * 2.5);
    agent.relationships[String(other.id)] = clamp((agent.relationships[String(other.id)] ?? 0) + 1.5, -100, 100);
    other.relationships[String(agent.id)] = clamp((other.relationships[String(agent.id)] ?? 0) + 1.5, -100, 100);
    return true;
  }

  private eat(agent: Agent, population: Population): void {
    agent.task = 'eat';
    let amount = Math.min(agent.inventory.food, 14);
    if (amount <= 0 && this.nearHome(agent, population, 35)) {
      amount = Math.min(population.stockpile.food, 14);
      population.stockpile.food -= amount;
    } else {
      agent.inventory.food -= amount;
    }
    agent.needs.food = clamp(agent.needs.food - amount * 4.2);
  }

  private drink(agent: Agent, population: Population): void {
    agent.task = 'drink';
    let amount = Math.min(agent.inventory.water, 16);
    if (amount <= 0 && this.nearHome(agent, population, 35)) {
      amount = Math.min(population.stockpile.water, 16);
      population.stockpile.water -= amount;
    } else {
      agent.inventory.water -= amount;
    }
    agent.needs.water = clamp(agent.needs.water - amount * 4.5);
  }

  private rest(agent: Agent, population: Population): void {
    agent.task = 'rest';
    const home = agent.homeBuildingId ? this.buildingsById.get(agent.homeBuildingId) : null;
    const activeHome = home?.status === 'active' ? home : null;
    const hearth = this.nearbyActiveBuilding(agent.x, agent.y, 55, ['hearth', 'shelter', 'house']);
    const targetX = activeHome?.x ?? population.territory.x;
    const targetY = activeHome?.y ?? population.territory.y;
    agent.targetX = targetX;
    agent.targetY = targetY;
    if (distance(agent.x, agent.y, targetX, targetY) > 24) {
      this.moveToward(agent, targetX, targetY, 0.85);
      return;
    }
    const protectedRest = activeHome || hearth ? 1.35 : 1;
    agent.needs.rest = clamp(agent.needs.rest - 13 * protectedRest);
    agent.needs.security = clamp(agent.needs.security - (activeHome || hearth ? 4 : 0.5));
    if (agent.needs.food < 60 && agent.needs.water < 60) agent.health = Math.min(100, agent.health + 0.08);
  }

  private gather(agent: Agent, population: Population, resource: ResourceId): void {
    if (resource !== 'water') agent.task = 'gather';
    let cell = agent.targetCell !== null ? this.state.cells[agent.targetCell] : null;
    if (!cell || cell.resources[resource] <= 0.5 || (this.state.tick + agent.id) % 7 === 0) {
      cell = this.findBestCell(agent, resource);
      agent.targetCell = cell?.index ?? null;
    }
    if (!cell) {
      this.explore(agent);
      return;
    }
    agent.targetX = cell.x;
    agent.targetY = cell.y;
    if (distance(agent.x, agent.y, cell.x, cell.y) > this.state.config.cellSize * 0.58) {
      this.moveToward(agent, cell.x, cell.y);
      return;
    }
    this.harvest(agent, population, cell, resource);
  }

  private harvest(agent: Agent, population: Population, cell: ResourceCell, resource: ResourceId): void {
    const available = cell.resources[resource];
    if (available <= 0) {
      agent.targetCell = null;
      return;
    }
    const age = agent.ageDays / 360;
    const ageFactor = age < 12 ? 0.55 : age > 70 ? 0.7 : 1;
    const toolBonus = 1 + agent.inventory.tools * 0.12;
    const knowledgeBonus = 1 + agent.knowledge / 180;
    let amount = Math.min(available, (3.2 + agent.traits.strength * 0.035 + agent.traits.intelligence * 0.018) * toolBonus * knowledgeBonus * ageFactor);
    if (resource === 'water') amount = Math.min(amount, 15);
    if (resource === 'food' && cell.biome === 'coast' && cell.resources.water > 15 && (agent.task === 'fish' || this.rng.chance(0.42))) {
      agent.task = 'fish';
      amount = Math.min(16, amount * 1.35 + 1.5);
      cell.resources.food = Math.max(0, cell.resources.food - amount * 0.28);
    } else if (resource === 'food' && ['plain', 'forest', 'tundra'].includes(cell.biome) && cell.resources.food > 12 && (agent.inventory.tools > 0 || this.rng.chance(0.32))) {
      agent.task = 'hunt';
      amount = Math.min(18, amount * 1.25 + agent.traits.strength * 0.025);
      cell.resources.food = Math.max(0, cell.resources.food - amount * 0.82);
      if (this.rng.chance(0.025 * (1 - agent.traits.intelligence / 220))) agent.health = clamp(agent.health - this.rng.range(1, 4));
    } else {
      if (resource === 'food') agent.task = 'gather';
      cell.resources[resource] = Math.max(0, cell.resources[resource] - amount);
    }
    amount = Math.min(amount, available);
    const share = distance(agent.x, agent.y, population.territory.x, population.territory.y) < population.territory.radius * 0.55 ? 0.08 + agent.traits.cooperation / 180 : 0;
    const deposited = this.depositStockpile(population, resource, amount * share);
    const kept = Math.max(0, amount - deposited);
    addToInventory(agent.inventory, resource, kept, this.agentCarryCapacity(agent));
    if ((resource === 'food' || resource === 'water') && agent.needs[resource] > 65) {
      const consumed = Math.min(agent.inventory[resource], resource === 'water' ? 8 : 6);
      agent.inventory[resource] -= consumed;
      agent.needs[resource] = clamp(agent.needs[resource] - consumed * 4);
    }
    agent.knowledge = clamp(agent.knowledge + 0.006 + agent.traits.intelligence * 0.00008);
    if (cell.resources[resource] <= 0) agent.targetCell = null;
  }

  private selectResource(agent: Agent, population: Population): ResourceId {
    if (agent.needs.water > 52 && agent.inventory.water < 8) return 'water';
    if (agent.needs.food > 52 && agent.inventory.food < 8) return 'food';
    if (population.stockpile.wood < 35) return 'wood';
    if (population.stockpile.stone < 25) return 'stone';
    if (population.unlockedTech.includes('metallurgy') && population.stockpile.ore < 45) return 'ore';
    if (agent.needs.food > 32 || population.stockpile.food < (this.memberCounts.get(population.id) ?? 0) * 2) return 'food';
    return agent.traits.curiosity > 65 ? 'ore' : 'wood';
  }

  private findBestCell(agent: Agent, resource: ResourceId): ResourceCell | null {
    const origin = this.getCell(agent.x, agent.y);
    const cols = Math.ceil(this.state.config.width / this.state.config.cellSize);
    const rows = Math.ceil(this.state.config.height / this.state.config.cellSize);
    const radius = 2 + Math.floor(agent.traits.intelligence / 24);
    let best: ResourceCell | null = null;
    let bestScore = -Infinity;
    for (let row = Math.max(0, origin.row - radius); row <= Math.min(rows - 1, origin.row + radius); row += 1) {
      for (let col = Math.max(0, origin.col - radius); col <= Math.min(cols - 1, origin.col + radius); col += 1) {
        const cell = this.state.cells[row * cols + col];
        if (!cell || cell.resources[resource] <= 0.2) continue;
        const currentDistance = distance(agent.x, agent.y, cell.x, cell.y);
        let score = cell.resources[resource] / (25 + currentDistance * 0.32);
        if (resource === 'food' && cell.biome === 'coast') score *= 1.2;
        if (resource === 'wood' && cell.biome === 'forest') score *= 1.25;
        if (resource === 'ore' && cell.biome === 'mountain') score *= 1.3;
        for (const population of this.state.populations) {
          if (population.id === agent.populationId) continue;
          if (distance(cell.x, cell.y, population.territory.x, population.territory.y) < population.territory.radius) score *= 1 - agent.traits.aggression / 130;
        }
        if (score > bestScore) {
          bestScore = score;
          best = cell;
        }
      }
    }
    return best;
  }

  private deposit(agent: Agent, population: Population): void {
    agent.task = 'deposit';
    if (!this.nearHome(agent, population, 32)) {
      this.moveToward(agent, population.territory.x, population.territory.y);
      return;
    }
    for (const material of Object.keys(agent.inventory) as MaterialId[]) {
      const reserve = material === 'food' || material === 'water' ? 10 : material === 'tools' ? 1 : 0;
      const amount = Math.max(0, agent.inventory[material] - reserve);
      const deposited = this.depositStockpile(population, material, amount);
      agent.inventory[material] -= deposited;
    }
  }

  private construct(agent: Agent, population: Population): boolean {
    const project = (this.projectsByPopulation.get(population.id) ?? [])
      .slice()
      .sort((a, b) => distance(agent.x, agent.y, a.x, a.y) - distance(agent.x, agent.y, b.x, b.y))[0];
    if (!project) return false;
    agent.task = 'construct';
    agent.targetBuildingId = project.id;
    if (distance(agent.x, agent.y, project.x, project.y) > 18) {
      this.moveToward(agent, project.x, project.y);
      return true;
    }
    project.workers += 1;
    const labor = 0.55 + agent.traits.strength * 0.005 + agent.traits.intelligence * 0.002 + agent.inventory.tools * 0.08;
    project.progress += labor;
    agent.knowledge = clamp(agent.knowledge + 0.008);
    if (project.progress >= project.laborRequired) this.completeBuilding(project, population);
    return true;
  }

  private produce(agent: Agent, population: Population): boolean {
    const building = (this.productionByPopulation.get(population.id) ?? [])
      .slice()
      .sort((a, b) => distance(agent.x, agent.y, a.x, a.y) - distance(agent.x, agent.y, b.x, b.y))[0];
    if (!building) return false;
    agent.task = 'produce';
    agent.targetBuildingId = building.id;
    if (distance(agent.x, agent.y, building.x, building.y) > 20) {
      this.moveToward(agent, building.x, building.y);
      return true;
    }
    building.workers += 1;
    agent.knowledge = clamp(agent.knowledge + 0.004 + agent.traits.intelligence * 0.00005);
    return true;
  }

  private research(agent: Agent, population: Population): void {
    const techId = this.currentResearch(population);
    const members = Math.max(1, (this.memberCounts.get(population.id) ?? 0));
    if (!techId || !this.hasMinimalSurplus(population, members)) {
      this.gather(agent, population, this.selectResource(agent, population));
      return;
    }
    const school = this.nearbyActiveBuilding(population.territory.x, population.territory.y, population.territory.radius, ['school']);
    const targetX = school?.x ?? population.territory.x;
    const targetY = school?.y ?? population.territory.y;
    agent.task = 'research';
    agent.targetBuildingId = school?.id ?? null;
    if (distance(agent.x, agent.y, targetX, targetY) > 32) {
      this.moveToward(agent, targetX, targetY, 0.9);
      return;
    }
    const tech = TECH_BY_ID[techId];
    const current = population.research[techId] ?? 0;
    if (current >= tech.requiredKnowledge) {
      agent.task = 'idle';
      return;
    }
    const surplusFactor = clamp(population.stockpile.food / Math.max(1, members * 3), 0.35, 1.4);
    const schoolFactor = school ? 1.8 : 1;
    const writingFactor = population.unlockedTech.includes('writing') ? 1.35 : 1;
    const energyFactor = 0.75 + population.energy / 400;
    const scarcityFactor = population.crisisDays > 30 ? 1.2 : 1;
    const rate = 0.018 * (0.4 + agent.traits.intelligence / 80) * (0.5 + agent.knowledge / 100) * (1 + agent.inventory.tools * 0.08) * surplusFactor * schoolFactor * writingFactor * energyFactor * scarcityFactor;
    population.research[techId] = Math.min(tech.requiredKnowledge, current + rate);
    agent.knowledge = clamp(agent.knowledge + 0.012 + agent.traits.intelligence * 0.00015);
  }

  private teach(agent: Agent, population: Population): boolean {
    const student = this.agentIndex.query(agent.x, agent.y, 70, 24)
      .filter((other) => other.alive && other.populationId === population.id && other.id !== agent.id && other.knowledge + 4 < agent.knowledge)
      .sort((a, b) => a.knowledge - b.knowledge)[0];
    if (!student) return false;
    agent.task = 'teach';
    agent.targetAgentId = student.id;
    if (distance(agent.x, agent.y, student.x, student.y) > 13) {
      this.moveToward(agent, student.x, student.y, 0.9);
      return true;
    }
    const school = this.nearbyActiveBuilding(agent.x, agent.y, 45, ['school']);
    const writing = population.unlockedTech.includes('writing') ? 1.8 : 1;
    const transferred = (0.055 + agent.traits.intelligence * 0.0015) * writing * (school ? 1.6 : 1);
    student.knowledge = clamp(student.knowledge + transferred);
    student.relationships[String(agent.id)] = clamp((student.relationships[String(agent.id)] ?? 0) + 0.3, -100, 100);
    agent.relationships[String(student.id)] = clamp((agent.relationships[String(student.id)] ?? 0) + 0.2, -100, 100);
    const techId = this.currentResearch(population);
    if (techId) population.research[techId] = Math.min(TECH_BY_ID[techId].requiredKnowledge, (population.research[techId] ?? 0) + transferred * 0.08);
    return true;
  }

  private explore(agent: Agent): void {
    const continuing = agent.task === 'explore';
    agent.task = 'explore';
    const range = 90 + agent.traits.curiosity * 1.8 + agent.traits.intelligence * 0.8;
    if (!continuing || distance(agent.x, agent.y, agent.targetX, agent.targetY) < 18) {
      const angle = this.rng.range(0, Math.PI * 2);
      agent.targetX = clamp(agent.x + Math.cos(angle) * range, 0, this.state.config.width);
      agent.targetY = clamp(agent.y + Math.sin(angle) * range, 0, this.state.config.height);
    }
    this.moveToward(agent, agent.targetX, agent.targetY, 1.05);
    agent.knowledge = clamp(agent.knowledge + 0.008 + agent.traits.curiosity * 0.00008);
  }

  private migrate(agent: Agent): void {
    agent.task = 'migrate';
    let target = agent.targetCell !== null && agent.targetCell >= 0 ? this.state.cells[agent.targetCell] : null;
    if (!target || (this.state.tick + agent.id) % 20 === 0) {
      target = this.findMigrationCell(agent.x, agent.y);
      agent.targetCell = target?.index ?? null;
    }
    if (!target) {
      this.explore(agent);
      return;
    }
    agent.targetX = target.x;
    agent.targetY = target.y;
    this.moveToward(agent, target.x, target.y, 1.18);
    if (distance(agent.x, agent.y, target.x, target.y) < 25) agent.targetCell = null;
  }

  private findMigrationCell(x: number, y: number): ResourceCell | null {
    let best: ResourceCell | null = null;
    let bestScore = -Infinity;
    const step = Math.max(1, Math.floor(this.state.cells.length / 180));
    for (let index = 0; index < this.state.cells.length; index += step) {
      const cell = this.state.cells[index];
      const score = (cell.resources.food + cell.resources.water * 1.2 + cell.resources.wood * 0.25) / (1 + distance(x, y, cell.x, cell.y) / 250);
      if (score > bestScore) {
        bestScore = score;
        best = cell;
      }
    }
    return best;
  }

  private reproduce(agent: Agent, population: Population): boolean {
    if (!ageEligible(agent) || agent.fertilityCooldown > 0 || agent.needs.food > 48 || agent.needs.water > 48 || agent.needs.rest > 78) return false;
    const members = (this.memberCounts.get(population.id) ?? 0);
    if (members >= this.populationCapacity(population)) return false;
    const partner = this.agentIndex.query(agent.x, agent.y, 75, 24)
      .filter((other) => other.alive && other.id !== agent.id && other.populationId === population.id && ageEligible(other) && other.fertilityCooldown <= 0 && other.needs.food <= 48 && other.needs.water <= 48 && other.needs.rest <= 78 && other.needs.reproduction > 38)
      .sort((a, b) => distance(agent.x, agent.y, a.x, a.y) - distance(agent.x, agent.y, b.x, b.y))[0];
    if (!partner) return false;
    agent.task = 'reproduce';
    agent.targetAgentId = partner.id;
    if (distance(agent.x, agent.y, partner.x, partner.y) > 13) {
      this.moveToward(agent, partner.x, partner.y, 0.9);
      return true;
    }
    const probability = 0.035 + agent.traits.fertility * 0.00075 + partner.traits.fertility * 0.00075;
    if (!this.rng.chance(probability)) return true;
    this.createNewborn(agent, partner, population);
    return true;
  }

  private createNewborn(parentA: Agent, parentB: Agent, population: Population): void {
    const child = createAgent(this.state.nextAgentId, population, this.state.config, this.rng, true);
    this.state.nextAgentId += 1;
    child.x = (parentA.x + parentB.x) / 2;
    child.y = (parentA.y + parentB.y) / 2;
    child.ageDays = 0;
    child.health = 94;
    child.traits = inheritTraits(parentA.traits, parentB.traits, this.rng);
    child.inventory = emptyInventory();
    child.knowledge = 0;
    child.needs = { food: 8, water: 8, security: 4, rest: 8, reproduction: 0 };
    child.generation = Math.max(parentA.generation, parentB.generation) + 1;
    child.parentIds = [parentA.id, parentB.id].sort((a, b) => a - b);
    child.homeBuildingId = parentA.homeBuildingId ?? parentB.homeBuildingId;
    child.relationships[String(parentA.id)] = 85;
    child.relationships[String(parentB.id)] = 85;
    parentA.relationships[String(child.id)] = 90;
    parentB.relationships[String(child.id)] = 90;
    parentA.fertilityCooldown = this.rng.range(240, 420);
    parentB.fertilityCooldown = this.rng.range(240, 420);
    parentA.needs.reproduction = 0;
    parentB.needs.reproduction = 0;
    parentA.needs.rest = clamp(parentA.needs.rest + 12);
    parentB.needs.rest = clamp(parentB.needs.rest + 12);
    parentA.health = clamp(parentA.health - 3);
    parentB.health = clamp(parentB.health - 3);
    this.state.agents.push(child);
    this.agentIndex.insert(child, child.x, child.y);
    this.memberCounts.set(population.id, (this.memberCounts.get(population.id) ?? 0) + 1);
    this.state.stats.births += 1;
    this.state.stats.peakPopulation = Math.max(this.state.stats.peakPopulation, this.state.agents.length);
    this.logEvent('naissance', `${child.name} naît à ${population.name}, génération ${child.generation}.`, population.id, child.id);
  }

  private updateBuildings(): void {
    for (const building of [...this.state.buildings]) {
      if (building.status !== 'active') continue;
      const population = this.getPopulation(building.populationId);
      if (!population) continue;
      const cell = this.getCell(building.x, building.y);
      if (building.type === 'well') {
        cell.capacity.water = Math.max(cell.capacity.water, 60);
        cell.resources.water = Math.min(cell.capacity.water, cell.resources.water + 0.45);
      }
      if (building.workers <= 0 || !PRODUCTION_BUILDINGS.includes(building.type)) continue;
      this.produceBuilding(building, population, cell);
    }
  }

  private produceBuilding(building: Building, population: Population, cell: ResourceCell): void {
    const workers = building.workers;
    const stock = population.stockpile;
    if (building.type === 'farm') {
      const irrigation = this.state.buildings.filter((item) => item.status === 'active' && item.type === 'irrigation' && distance(item.x, item.y, building.x, building.y) < 130).length;
      const waterNeeded = workers * 0.22;
      const usedWater = Math.min(waterNeeded, cell.resources.water);
      cell.resources.water -= usedWater;
      const domestication = population.unlockedTech.includes('domestication') ? 1.2 : 1;
      const produced = workers * 0.62 * (usedWater / Math.max(0.01, waterNeeded)) * (1 + irrigation * 0.22) * domestication;
      this.depositStockpile(population, 'food', produced);
    } else if (building.type === 'workshop') {
      const specialized = population.unlockedTech.includes('specialization');
      if (specialized && stock.tools >= 2) {
        const cost = { wood: workers * 1.4, stone: workers * 0.8 };
        if (consumeInventory(stock, cost)) this.depositStockpile(population, 'goods', workers * 0.42);
      } else if (stock.tools < (this.memberCounts.get(population.id) ?? 0) * 2) {
        const cost = { wood: workers * 0.8, stone: workers * 0.65 };
        if (consumeInventory(stock, cost)) this.depositStockpile(population, 'tools', workers * 0.16);
      }
    } else if (building.type === 'forge') {
      const cost = { ore: workers * 0.7, wood: workers * 0.35 };
      if (consumeInventory(stock, cost)) {
        const machineBonus = population.unlockedTech.includes('machines') ? 1.25 : 1;
        this.depositStockpile(population, 'metal', workers * 0.32 * machineBonus);
      }
    } else if (building.type === 'school') {
      const techId = this.currentResearch(population);
      if (techId) population.research[techId] = Math.min(TECH_BY_ID[techId].requiredKnowledge, (population.research[techId] ?? 0) + workers * 0.018);
    } else if (building.type === 'factory') {
      const energyFactor = population.energy > 5 ? 1 : 0.25;
      const cost = { wood: workers * 0.9, ore: workers * 0.45, metal: workers * 0.045 };
      if (consumeInventory(stock, cost)) {
        this.depositStockpile(population, 'goods', workers * 0.72 * energyFactor);
        population.energy = clamp(population.energy - workers * 0.7);
        cell.resources.wood = Math.max(0, cell.resources.wood - workers * 0.08);
        cell.capacity.wood = Math.max(0, cell.capacity.wood - workers * 0.0015);
      }
    } else if (building.type === 'powerPlant') {
      const cost = { wood: workers * 0.8 };
      if (consumeInventory(stock, cost)) population.energy = clamp(population.energy + workers * 2.2);
    } else if (building.type === 'laboratory') {
      const cost = { metal: workers * 0.045, goods: workers * 0.045 };
      if (population.energy >= workers * 0.45 && consumeInventory(stock, cost)) {
        population.energy = clamp(population.energy - workers * 0.45);
        const techId = this.currentResearch(population);
        if (techId) population.research[techId] = Math.min(TECH_BY_ID[techId].requiredKnowledge, (population.research[techId] ?? 0) + workers * 0.075);
      }
    }
  }

  private completeBuilding(building: Building, population: Population): void {
    if (building.status === 'active') return;
    building.status = 'active';
    building.progress = building.laborRequired;
    building.completedTick = this.state.tick;
    this.state.stats.constructions += 1;
    if (building.type === 'shelter' || building.type === 'house') {
      const capacity = building.type === 'shelter' ? 6 : 8;
      const residents = this.state.agents.filter((agent) => agent.homeBuildingId === building.id).length;
      const homeless = this.state.agents
        .filter((agent) => agent.populationId === population.id && agent.homeBuildingId === null)
        .sort((a, b) => distance(a.x, a.y, building.x, building.y) - distance(b.x, b.y, building.x, building.y));
      for (const agent of homeless.slice(0, Math.max(0, capacity - residents))) agent.homeBuildingId = building.id;
    }
    if (building.type === 'well') {
      const cell = this.getCell(building.x, building.y);
      cell.capacity.water = Math.max(cell.capacity.water, 60);
      cell.resources.water = Math.max(cell.resources.water, 30);
    }
    this.logEvent('construction', `${population.name} achève ${BUILDING_BY_ID[building.type].name.toLowerCase()}.`, population.id, undefined, building.id, true);
    this.rebuildIndex();
  }

  private updatePopulations(): void {
    for (const population of this.state.populations) {
      const members = this.getPopulationMembers(population.id);
      if (members.length === 0) {
        if (!population.extinct) {
          population.extinct = true;
          this.logEvent('population', `${population.name} s’est éteint. Ses constructions restent comme traces.`, population.id, undefined, undefined, true);
        }
        continue;
      }
      population.extinct = false;
      this.checkTechnology(population, members.length);
      const averageFood = members.reduce((sum, agent) => sum + agent.needs.food, 0) / members.length;
      const averageWater = members.reduce((sum, agent) => sum + agent.needs.water, 0) / members.length;
      const crisis = population.stockpile.food < members.length * 0.25 || population.stockpile.water < members.length * 0.2 || averageFood > 86 || averageWater > 86;
      population.crisisDays = crisis ? population.crisisDays + 1 : Math.max(0, population.crisisDays - 2);
      population.energy = Math.max(0, population.energy - 0.08);
      if (population.crisisDays > 120) {
        for (const techId of Object.keys(population.research)) population.research[techId] *= 0.998;
      }
      if (population.crisisDays > 240 && this.state.tick % 120 === 0) this.tryRegress(population, members.length);
      if (this.state.tick % 20 === population.id % 20) this.planConstruction(population, members.length);
      if (population.crisisDays > 45 && this.state.tick % 90 === population.id % 90) this.migrateTerritory(population);
    }
  }

  private checkTechnology(population: Population, members: number): void {
    for (const tech of TECHS) {
      if (population.unlockedTech.includes(tech.id)) continue;
      if ((population.research[tech.id] ?? 0) < tech.requiredKnowledge) continue;
      if (!tech.prerequisites.every((id) => population.unlockedTech.includes(id))) continue;
      if (members < tech.minPopulation) continue;
      if (this.technologyMissingBuildings(population, tech.requiredBuildings)) continue;
      if (!this.hasSurplus(population, members, tech.surplus)) continue;
      if (!canAfford(population.stockpile, tech.cost)) continue;
      consumeInventory(population.stockpile, tech.cost);
      population.unlockedTech.push(tech.id);
      this.state.stats.technologies += 1;
      for (const agent of this.state.agents) {
        if (agent.populationId === population.id) agent.knowledge = clamp(agent.knowledge + 1.5);
      }
      this.logEvent('technologie', `${population.name} maîtrise ${tech.name.toLowerCase()}.`, population.id, undefined, undefined, true);
    }
  }

  private tryRegress(population: Population, members: number): void {
    const techId = population.unlockedTech[population.unlockedTech.length - 1];
    if (!techId || population.unlockedTech.length <= 1) return;
    const tech = TECH_BY_ID[techId];
    if (members >= tech.minPopulation && !this.technologyMissingBuildings(population, tech.requiredBuildings)) return;
    population.unlockedTech.pop();
    population.research[techId] = tech.requiredKnowledge * 0.4;
    this.logEvent('technologie', `Régression à ${population.name} : ${tech.name.toLowerCase()} est perdu faute de conditions suffisantes.`, population.id, undefined, undefined, true);
  }

  private technologyMissingBuildings(population: Population, required: Partial<Record<BuildingType, number>>): boolean {
    return Object.entries(required).some(([type, count]) => {
      const active = this.state.buildings.filter((building) => building.populationId === population.id && building.status === 'active' && building.type === type).length;
      return active < (count ?? 0);
    });
  }

  private hasSurplus(population: Population, members: number, surplus: number): boolean {
    return population.stockpile.food >= members * surplus && population.stockpile.water >= members * Math.max(1, surplus * 0.25);
  }

  private hasMinimalSurplus(population: Population, members: number): boolean {
    return population.stockpile.food >= members * 0.6 && population.stockpile.water >= members * 0.5;
  }

  private currentResearch(population: Population): TechId | null {
    for (const tech of TECHS) {
      if (population.unlockedTech.includes(tech.id)) continue;
      if (tech.prerequisites.every((id) => population.unlockedTech.includes(id))) return tech.id;
    }
    return null;
  }

  private planConstruction(population: Population, members: number): void {
    const projects = this.state.buildings.filter((building) => building.populationId === population.id && building.status === 'building').length;
    if (projects >= 3) return;
    const definitions = [...BUILDINGS].sort((a, b) => a.priority - b.priority);
    for (const definition of definitions) {
      if (!population.unlockedTech.includes(definition.tech)) continue;
      const existing = this.state.buildings.filter((building) => building.populationId === population.id && building.type === definition.id).length;
      const desired = Math.min(definition.maxCount, Math.max(1, Math.ceil(members / definition.perPopulation)));
      if (existing >= desired || !canAfford(population.stockpile, definition.cost)) continue;
      if (population.stockpile.food < members * 0.8 || population.stockpile.water < members * 0.6) continue;
      const site = this.findBuildingSite(population, definition.id);
      consumeInventory(population.stockpile, definition.cost);
      const building: Building = {
        id: this.state.nextBuildingId,
        populationId: population.id,
        type: definition.id,
        x: site.x,
        y: site.y,
        progress: 0,
        laborRequired: definition.labor,
        status: 'building',
        health: 100,
        workers: 0,
        createdTick: this.state.tick,
        completedTick: null,
      };
      this.state.nextBuildingId += 1;
      this.state.buildings.push(building);
      this.buildingIndex.insert(building, building.x, building.y);
      this.buildingsById.set(building.id, building);
      this.projectsByPopulation.get(population.id)?.push(building);
      this.logEvent('construction', `${population.name} prépare ${definition.name.toLowerCase()}.`, population.id, undefined, building.id);
      return;
    }
  }

  private findBuildingSite(population: Population, type: BuildingType): { x: number; y: number } {
    let best = { x: population.territory.x, y: population.territory.y };
    let bestScore = -Infinity;
    for (let index = 0; index < 10; index += 1) {
      const angle = this.rng.range(0, Math.PI * 2);
      const radius = Math.sqrt(this.rng.next()) * population.territory.radius * 0.72;
      const x = clamp(population.territory.x + Math.cos(angle) * radius, 20, this.state.config.width - 20);
      const y = clamp(population.territory.y + Math.sin(angle) * radius, 20, this.state.config.height - 20);
      const cell = this.getCell(x, y);
      let score = this.rng.range(0, 1);
      if (type === 'farm' || type === 'irrigation' || type === 'well') score += cell.resources.water / 30;
      if (type === 'forge' || type === 'factory') score += cell.resources.stone / 50 + cell.resources.ore / 40;
      if (type === 'road') score -= Math.abs(cell.x - population.territory.x) / 500;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    return best;
  }

  private migrateTerritory(population: Population): void {
    const target = this.findMigrationCell(population.territory.x, population.territory.y);
    if (!target) return;
    const oldX = population.territory.x;
    const oldY = population.territory.y;
    population.territory.x = clamp(population.territory.x + (target.x - oldX) * 0.08, 40, this.state.config.width - 40);
    population.territory.y = clamp(population.territory.y + (target.y - oldY) * 0.08, 40, this.state.config.height - 40);
    if (distance(oldX, oldY, population.territory.x, population.territory.y) > 0.5) this.logEvent('migration', `${population.name} déplace son camp vers des ressources plus abondantes.`, population.id, undefined, undefined, true);
  }

  private populationCapacity(population: Population): number {
    const members = (this.memberCounts.get(population.id) ?? 0);
    const housing = this.housingCapacities.get(population.id) ?? 0;
    const surplus = population.stockpile.food > members * 3 ? 10 : 0;
    const agriculture = population.unlockedTech.includes('agriculture') ? 15 : 0;
    const villages = population.unlockedTech.includes('villages') ? 20 : 0;
    return 20 + Math.floor(population.territory.radius / 10) + housing + surplus + agriculture + villages;
  }

  private stockpileCapacity(population: Population): number {
    const warehouses = this.warehouseCounts.get(population.id) ?? 0;
    return 600 + warehouses * 800;
  }

  private depositStockpile(population: Population, material: MaterialId, amount: number): number {
    const accepted = Math.max(0, Math.min(amount, this.stockpileCapacity(population) - inventoryTotal(population.stockpile)));
    population.stockpile[material] += accepted;
    return accepted;
  }

  private agentCarryCapacity(agent: Agent): number {
    return 42 + agent.traits.strength * 0.28 + agent.inventory.tools * 4;
  }

  private nearHome(agent: Agent, population: Population, radius: number): boolean {
    if (distance(agent.x, agent.y, population.territory.x, population.territory.y) <= radius) return true;
    if (agent.homeBuildingId === null) return false;
    const home = this.buildingsById.get(agent.homeBuildingId);
    return home?.status === 'active' && distance(agent.x, agent.y, home.x, home.y) <= radius;
  }

  private nearbyActiveBuilding(x: number, y: number, radius: number, types: BuildingType[]): Building | null {
    let best: Building | null = null;
    let bestDistance = radius;
    for (const building of this.buildingIndex.query(x, y, radius, 64)) {
      if (building.status !== 'active' || !types.includes(building.type)) continue;
      const current = distance(x, y, building.x, building.y);
      if (current <= bestDistance) {
        best = building;
        bestDistance = current;
      }
    }
    return best;
  }

  private localScarcity(x: number, y: number): number {
    const cell = this.getCell(x, y);
    const food = cell.capacity.food > 0 ? cell.resources.food / cell.capacity.food : 0;
    const water = cell.capacity.water > 0 ? cell.resources.water / cell.capacity.water : 0;
    return clamp(1 - (food + water) / 2, 0, 1);
  }

  private getCell(x: number, y: number): ResourceCell {
    return this.state.cells[cellIndexAt(this.state.config, x, y)] ?? this.state.cells[0];
  }

  private moveToward(agent: Agent, x: number, y: number, multiplier = 1): void {
    const dx = x - agent.x;
    const dy = y - agent.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.5) return;
    const cell = this.getCell(agent.x, agent.y);
    const road = this.nearbyActiveBuilding(agent.x, agent.y, 45, ['road']) ? 1.35 : 1;
    const age = agent.ageDays / 360;
    const ageFactor = age < 12 ? 0.72 : age > 68 ? 0.74 : 1;
    const speed = 5.8 * cell.movement * road * ageFactor * multiplier;
    const movement = Math.min(length, speed);
    agent.x = clamp(agent.x + (dx / length) * movement, 0, this.state.config.width);
    agent.y = clamp(agent.y + (dy / length) * movement, 0, this.state.config.height);
  }

  private killAgent(agent: Agent, cause: string, killer?: Agent): void {
    if (!agent.alive) return;
    agent.alive = false;
    agent.health = 0;
    this.memberCounts.set(agent.populationId, Math.max(0, (this.memberCounts.get(agent.populationId) ?? 0) - 1));
    this.state.stats.deaths += 1;
    const population = this.getPopulation(agent.populationId);
    const suffix = killer ? ` par ${killer.name}` : '';
    this.logEvent('mort', `${agent.name}${population ? ` (${population.name})` : ''} meurt : ${cause}${suffix}.`, agent.populationId, agent.id, undefined, Boolean(killer));
    for (const other of this.state.agents) {
      if (other.targetAgentId === agent.id) other.targetAgentId = null;
      if (other.provokedBy === agent.id) other.provokedBy = null;
    }
  }

  private removeDead(): void {
    this.state.agents = this.state.agents.filter((agent) => agent.alive);
  }

  private recordHistory(force = false): void {
    if (!force && this.state.tick % this.state.historyInterval !== 0) return;
    const totals: Record<ResourceId, number> = { food: 0, water: 0, wood: 0, stone: 0, ore: 0 };
    for (const cell of this.state.cells) {
      for (const resource of RESOURCE_IDS) totals[resource] += cell.resources[resource];
    }
    const point: HistoryPoint = {
      tick: this.state.tick,
      population: this.state.agents.length,
      births: this.state.stats.births,
      deaths: this.state.stats.deaths,
      conflicts: this.state.stats.conflicts,
      food: totals.food,
      water: totals.water,
      wood: totals.wood,
      stone: totals.stone,
      ore: totals.ore,
      techLevel: Math.max(0, ...this.state.populations.map((population) => population.unlockedTech.length)),
    };
    this.state.history.push(point);
    if (this.state.history.length > 2400) {
      this.state.history = this.state.history.filter((_, index) => index % 2 === 0);
      this.state.historyInterval *= 2;
    }
  }

  private logEvent(type: SimulationEvent['type'], message: string, populationId?: number, agentId?: number, buildingId?: number, important = false): void {
    const event: SimulationEvent = { id: this.state.nextEventId, tick: this.state.tick, type, message, populationId, agentId, buildingId, important };
    this.state.nextEventId += 1;
    this.state.events.push(event);
    if (this.state.events.length > 300) this.state.events.splice(0, this.state.events.length - 300);
    if (important) {
      this.state.timeline.push(event);
      if (this.state.timeline.length > 600) this.state.timeline.splice(0, this.state.timeline.length - 600);
    }
  }
}

function ageEligible(agent: Agent): boolean {
  const age = agent.ageDays / 360;
  return age >= 16 && age <= 45;
}
