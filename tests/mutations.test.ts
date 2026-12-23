import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine';
import { makeConfig, makePopulation, runSteps } from './helpers';

describe('modification de la simulation en cours', () => {
  it('ajoute et supprime des agents sans redémarrer ni identifiant dupliqué', () => {
    const engine = new SimulationEngine(makeConfig([makePopulation('A', 400, 2)]));
    runSteps(engine, 5);
    const added = engine.addAgent(1);
    expect(added).not.toBeNull();
    const identifier = added?.id;
    runSteps(engine, 2);
    expect(engine.getAgent(identifier ?? -1)).toBeDefined();
    expect(engine.removeAgent(identifier ?? -1)).toBe(true);
    expect(engine.removeAgent(identifier ?? -1)).toBe(false);
    const second = engine.addAgent(1);
    expect(second?.id).not.toBe(identifier);
    runSteps(engine, 3);
    expect(engine.state.tick).toBe(10);
  });

  it('ajoute et supprime une population et ses bâtiments sans erreur', () => {
    const engine = new SimulationEngine(makeConfig([makePopulation('A', 250, 2)]));
    const population = engine.addPopulation(makePopulation('B', 550, 3));
    runSteps(engine, 3);
    expect(engine.getPopulationMembers(population.id)).toHaveLength(3);
    expect(engine.removePopulation(population.id)).toBe(true);
    expect(engine.getPopulation(population.id)).toBeUndefined();
    expect(engine.getPopulationMembers(population.id)).toHaveLength(0);
    expect(() => runSteps(engine, 3)).not.toThrow();
  });
});
