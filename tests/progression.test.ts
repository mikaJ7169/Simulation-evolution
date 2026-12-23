import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine';
import { TECHS } from '../src/simulation/data';
import { makeConfig, makePopulation, runSteps } from './helpers';

describe('apprentissage et progression matérielle', () => {
  it('modifie les décisions et la recherche avec l’intelligence', () => {
    const low = new SimulationEngine(makeConfig([makePopulation('A', 400, 1, { intelligence: 5, curiosity: 0, fertility: 0 })]));
    const high = new SimulationEngine(makeConfig([makePopulation('A', 400, 1, { intelligence: 95, curiosity: 0, fertility: 0 })]));
    for (const engine of [low, high]) {
      const agent = engine.state.agents[0];
      agent.x = 400;
      agent.y = 300;
      agent.needs = { food: 0, water: 0, security: 0, rest: 0, reproduction: 0 };
      agent.inventory.food = 0;
      agent.inventory.water = 0;
      engine.state.populations[0].stockpile.food = 1000;
      engine.state.populations[0].stockpile.water = 1000;
    }
    runSteps(low, 40);
    runSteps(high, 40);
    expect(high.state.populations[0].research.fire ?? 0).toBeGreaterThan(low.state.populations[0].research.fire ?? 0);
    expect(high.state.agents[0]?.knowledge ?? 0).toBeGreaterThan(low.state.agents[0]?.knowledge ?? 0);
  });

  it('débloque le feu avec les conditions réunies puis fait construire un foyer', () => {
    const engine = new SimulationEngine(makeConfig([
      makePopulation('A', 400, 4, { intelligence: 10, curiosity: 0, cooperation: 100, strength: 100, fertility: 0, aggression: 0 }),
    ]));
    const population = engine.state.populations[0];
    population.research.fire = 40;
    population.stockpile.food = 5000;
    population.stockpile.water = 5000;
    population.stockpile.wood = 500;
    population.stockpile.stone = 500;
    for (const agent of engine.state.agents) {
      agent.inventory.food = 100;
      agent.inventory.water = 100;
      agent.fertilityCooldown = 10000;
    }
    engine.step();
    expect(population.unlockedTech).toContain('fire');
    runSteps(engine, 140);
    expect(engine.state.buildings.length).toBeGreaterThan(0);
    expect(engine.state.buildings.some((building) => building.type === 'hearth' && building.status === 'active')).toBe(true);
  });

  it('exige les infrastructures et les surplus pour accéder au numérique', () => {
    const engine = new SimulationEngine(makeConfig([makePopulation('A', 400, 20)]));
    const population = engine.state.populations[0];
    population.unlockedTech = TECHS.slice(0, -1).map((tech) => tech.id);
    population.research.digital = 13000;
    population.stockpile.food = 10000;
    population.stockpile.water = 10000;
    population.stockpile.wood = 10000;
    population.stockpile.stone = 10000;
    population.stockpile.ore = 10000;
    population.stockpile.metal = 10000;
    population.stockpile.goods = 10000;
    engine.step();
    expect(population.unlockedTech).not.toContain('digital');
    const base = { populationId: population.id, x: 400, y: 300, progress: 1, laborRequired: 1, status: 'active' as const, health: 100, workers: 0, createdTick: 0, completedTick: 0 };
    engine.state.buildings.push({ ...base, id: 900, type: 'school' }, { ...base, id: 901, type: 'powerPlant' });
    engine.state.nextBuildingId = 902;
    engine.step();
    expect(population.unlockedTech).toContain('digital');
  });
});
