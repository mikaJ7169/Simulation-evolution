import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine';
import { makeConfig, makePopulation, runSteps } from './helpers';

describe('ressources renouvelables et gisements finis', () => {
  it('régénère une ressource renouvelable surexploitée mais pas un gisement de minerai', () => {
    const engine = new SimulationEngine(makeConfig([makePopulation('A', 400, 0)]));
    const cell = engine.state.cells.find((item) => item.capacity.food > 1 && item.capacity.ore >= 0);
    expect(cell).toBeDefined();
    if (!cell) return;
    cell.resources.food = 0;
    cell.resources.ore = 0;
    const foodCapacity = cell.capacity.food;
    runSteps(engine, 5);
    expect(cell.resources.food).toBeGreaterThan(0);
    expect(cell.resources.food).toBeLessThanOrEqual(foodCapacity);
    expect(cell.resources.ore).toBe(0);
  });

  it('récolte réellement le stock local et le transfère à l’agent ou à la population', () => {
    const engine = new SimulationEngine(makeConfig([makePopulation('A', 400, 1, { aggression: 0 })]));
    const agent = engine.state.agents[0];
    const cell = engine.state.cells.reduce((best, item) => Math.abs(item.x - 400) + Math.abs(item.y - 300) < Math.abs(best.x - 400) + Math.abs(best.y - 300) ? item : best);
    for (const item of engine.state.cells) item.resources.food = 0;
    cell.biome = 'desert';
    cell.resources.food = 10;
    cell.capacity.food = 10;
    agent.x = cell.x;
    agent.y = cell.y;
    agent.targetCell = null;
    agent.needs.food = 90;
    agent.needs.water = 0;
    agent.inventory.food = 0;
    agent.inventory.water = 100;
    engine.state.populations[0].stockpile.food = 0;
    engine.state.populations[0].territory.x = cell.x;
    engine.state.populations[0].territory.y = cell.y;
    const before = agent.inventory.food + engine.state.populations[0].stockpile.food;
    engine.step();
    const after = agent.inventory.food + engine.state.populations[0].stockpile.food;
    expect(cell.resources.food).toBeLessThan(10);
    expect(after).toBeGreaterThan(before);
  });
});
