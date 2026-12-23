import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine';
import { makeConfig, makePopulation, runSteps } from './helpers';

describe('naissances et morts', () => {
  it('crée un enfant avec deux parents, une génération et des caractères hérités', () => {
    const engine = new SimulationEngine(makeConfig([
      makePopulation('A', 400, 2, { fertility: 100, intelligence: 20, curiosity: 0, cooperation: 0, aggression: 0 }),
    ]));
    const parents = engine.state.agents;
    for (const parent of parents) {
      parent.ageDays = 25 * 360;
      parent.x = 400;
      parent.y = 300;
      parent.health = 100;
      parent.fertilityCooldown = 0;
      parent.needs = { food: 0, water: 0, security: 0, rest: 0, reproduction: 90 };
      parent.inventory.food = 100;
      parent.inventory.water = 100;
    }
    engine.state.populations[0].stockpile.food = 1000;
    engine.state.populations[0].stockpile.water = 1000;
    runSteps(engine, 80);
    expect(engine.state.stats.births).toBeGreaterThan(0);
    const child = engine.state.agents.find((agent) => agent.parentIds.length === 2);
    expect(child).toBeDefined();
    expect(child?.generation).toBe(1);
    expect(child?.ageDays).toBeLessThan(80);
    expect(Object.keys(child?.traits ?? {})).toHaveLength(6);
  });

  it('provoque une mort naturelle lorsque les besoins critiques ne peuvent plus être satisfaits', () => {
    const engine = new SimulationEngine(makeConfig([makePopulation('A', 400, 1)]));
    const agent = engine.state.agents[0];
    agent.health = 0.5;
    agent.needs.food = 100;
    agent.needs.water = 100;
    agent.inventory.food = 0;
    agent.inventory.water = 0;
    engine.state.populations[0].stockpile.food = 0;
    engine.state.populations[0].stockpile.water = 0;
    for (const cell of engine.state.cells) {
      cell.resources.food = 0;
      cell.resources.water = 0;
    }
    engine.step();
    expect(engine.state.agents).toHaveLength(0);
    expect(engine.state.stats.deaths).toBe(1);
    expect(engine.state.events.some((event) => event.type === 'mort')).toBe(true);
  });
});
