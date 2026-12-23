import { createDefaultWorldConfig, DEFAULT_TRAITS } from '../src/simulation/data';
import type { PopulationSetup, Traits, WorldConfig } from '../src/simulation/types';

export function makeTraits(overrides: Partial<Traits> = {}): Traits {
  return { ...DEFAULT_TRAITS, ...overrides };
}

export function makePopulation(name: string, x: number, size: number, traits: Partial<Traits> = {}): PopulationSetup {
  return {
    name,
    color: name === 'A' ? '#e8b86d' : '#69b7d0',
    size,
    territory: { x, y: 300, radius: 170 },
    traits: makeTraits(traits),
  };
}

export function makeConfig(populations: PopulationSetup[], seed = 123456): WorldConfig {
  const config = createDefaultWorldConfig(seed);
  config.width = 800;
  config.height = 600;
  config.cellSize = 40;
  config.environment = 'plain';
  config.initialPopulations = populations;
  for (const resource of Object.values(config.resources)) {
    resource.initial = 90;
    resource.renewal = 80;
    resource.rarity = 10;
    resource.distribution = 25;
  }
  config.resources.stone.renewal = 0;
  config.resources.ore.renewal = 0;
  return config;
}

export function runSteps(engine: { step: () => void }, steps: number): void {
  for (let index = 0; index < steps; index += 1) engine.step();
}
