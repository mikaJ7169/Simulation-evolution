import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine';
import { makeConfig, makePopulation, runSteps } from './helpers';

describe('simulation longue', () => {
  it('fait émerger recherche et constructions sans technologie préremplie', () => {
    const engine = new SimulationEngine(makeConfig([
      makePopulation('A', 400, 10, { intelligence: 90, curiosity: 85, cooperation: 75, strength: 60, fertility: 20, aggression: 0 }),
    ]));
    const population = engine.state.populations[0];
    population.stockpile.food = 5000;
    population.stockpile.water = 5000;
    population.stockpile.wood = 1000;
    population.stockpile.stone = 1000;
    population.stockpile.ore = 500;
    for (const agent of engine.state.agents) {
      agent.inventory.food = 100;
      agent.inventory.water = 100;
      agent.fertilityCooldown = 10000;
      agent.needs = { food: 0, water: 0, security: 0, rest: 0, reproduction: 0 };
    }
    runSteps(engine, 2500);
    expect(population.unlockedTech.length).toBeGreaterThanOrEqual(3);
    expect(population.unlockedTech).toContain('fire');
    expect(population.unlockedTech).toContain('tools');
    expect(engine.state.buildings.some((building) => building.status === 'active')).toBe(true);
    expect(engine.state.history.length).toBeGreaterThan(100);
  });

  it('reste fonctionnel avec mille cinq cents agents indexés', () => {
    const engine = new SimulationEngine(makeConfig([makePopulation('A', 400, 2)]));
    engine.setPopulationSize(1, 1500);
    runSteps(engine, 12);
    expect(engine.state.agents.length).toBe(1500);
    const agent = engine.state.agents[0];
    expect(engine.findNearestAgent(agent.x, agent.y, 5)?.id).toBe(agent.id);
    engine.setPopulationSize(1, 1200);
    expect(engine.state.agents).toHaveLength(1200);
  });
});
