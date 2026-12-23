import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine';
import { makeConfig, makePopulation, runSteps } from './helpers';

function preparePair(aggression: number): SimulationEngine {
  const engine = new SimulationEngine(makeConfig([
    makePopulation('A', 400, 4, { aggression, cooperation: aggression === 0 ? 90 : 0, fertility: 0 }),
    makePopulation('B', 400, 4, { aggression, cooperation: aggression === 0 ? 90 : 0, fertility: 0 }),
  ]));
  for (const agent of engine.state.agents) {
    agent.x = agent.populationId === 1 ? 385 : 415;
    agent.y = 300;
    agent.ageDays = 25 * 360;
    agent.fertilityCooldown = 10000;
    agent.needs.food = 0;
    agent.needs.water = 0;
    agent.needs.reproduction = 0;
    agent.inventory.food = 100;
    agent.inventory.water = 100;
  }
  for (const population of engine.state.populations) {
    population.stockpile.food = 1000;
    population.stockpile.water = 1000;
  }
  return engine;
}

describe('continuum d’agressivité', () => {
  it('ne déclenche aucun combat entre populations pacifiques avec ressources suffisantes', () => {
    const engine = preparePair(0);
    runSteps(engine, 240);
    expect(engine.state.stats.conflicts).toBe(0);
    expect(engine.state.events.some((event) => event.type === 'conflit')).toBe(false);
  });

  it('laisse émerger des combats autour d’un territoire contesté à agressivité maximale', () => {
    const engine = preparePair(100);
    runSteps(engine, 120);
    expect(engine.state.stats.conflicts).toBeGreaterThan(0);
    expect(engine.state.events.some((event) => event.type === 'conflit')).toBe(true);
  });
});
