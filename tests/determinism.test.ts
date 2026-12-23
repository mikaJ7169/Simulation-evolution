import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine';
import { makeConfig, makePopulation, runSteps } from './helpers';

describe('déterminisme et sauvegarde', () => {
  it('produit exactement le même état avec la même graine et le même nombre de pas', () => {
    const config = makeConfig([makePopulation('A', 250, 8), makePopulation('B', 550, 8)]);
    const first = new SimulationEngine(config);
    const second = new SimulationEngine(config);
    runSteps(first, 120);
    runSteps(second, 120);
    expect(first.serialize()).toBe(second.serialize());
  });

  it('produit un monde différent avec une autre graine', () => {
    const first = new SimulationEngine(makeConfig([makePopulation('A', 250, 4)], 1));
    const second = new SimulationEngine(makeConfig([makePopulation('A', 250, 4)], 2));
    expect(first.serialize()).not.toBe(second.serialize());
  });

  it('poursuit une sauvegarde chargée sans divergence', () => {
    const engine = new SimulationEngine(makeConfig([makePopulation('A', 250, 7), makePopulation('B', 550, 7)]));
    runSteps(engine, 70);
    const restored = SimulationEngine.deserialize(engine.serialize());
    runSteps(engine, 100);
    runSteps(restored, 100);
    expect(restored.serialize()).toBe(engine.serialize());
  });

  it('refuse un JSON qui n’est pas une sauvegarde valide', () => {
    expect(() => SimulationEngine.deserialize('{"version":1}')).toThrow('sauvegarde Æon valide');
  });
});
