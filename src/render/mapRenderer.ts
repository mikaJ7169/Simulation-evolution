import { BUILDING_BY_ID } from '../simulation/data';
import type { SimulationEngine } from '../simulation/engine';
import type { Building, Selection, TaskType } from '../simulation/types';

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

const BIOME_COLORS = {
  forest: '#294c3b',
  plain: '#626d47',
  desert: '#9a774e',
  mountain: '#596265',
  coast: '#2d5d68',
  tundra: '#687b79',
} as const;

const TASK_COLORS: Record<TaskType, string> = {
  idle: '#a7b5b0',
  eat: '#e8b86d',
  drink: '#69b7d0',
  gather: '#8fc47d',
  hunt: '#d99a6c',
  fish: '#69c5d0',
  explore: '#d6cf72',
  flee: '#e8e2cf',
  cooperate: '#75c9b7',
  trade: '#75c9b7',
  construct: '#e8a75d',
  teach: '#b39ddb',
  research: '#b39ddb',
  produce: '#e0c35b',
  fight: '#ef6a67',
  rest: '#69b7d0',
  deposit: '#c49a78',
  reproduce: '#d98595',
  migrate: '#d6cf72',
  raid: '#ef6a67',
};

export function screenToWorld(camera: Camera, width: number, height: number, x: number, y: number): { x: number; y: number } {
  return {
    x: camera.x + (x - width / 2) / camera.zoom,
    y: camera.y + (y - height / 2) / camera.zoom,
  };
}

export function renderMap(
  ctx: CanvasRenderingContext2D,
  engine: SimulationEngine,
  camera: Camera,
  width: number,
  height: number,
  selection: Selection | null,
  time: number,
  reducedMotion: boolean,
): void {
  const state = engine.state;
  const { zoom } = camera;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0c1719';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camera.x, -camera.y);
  const margin = 80 / zoom;
  const left = camera.x - width / (2 * zoom) - margin;
  const right = camera.x + width / (2 * zoom) + margin;
  const top = camera.y - height / (2 * zoom) - margin;
  const bottom = camera.y + height / (2 * zoom) + margin;
  const visible = (x: number, y: number) => x >= left && x <= right && y >= top && y <= bottom;
  const cellSize = state.config.cellSize;

  ctx.fillStyle = '#13262a';
  ctx.fillRect(0, 0, state.config.width, state.config.height);
  for (const cell of state.cells) {
    if (!visible(cell.x, cell.y)) continue;
    const x = cell.col * cellSize;
    const y = cell.row * cellSize;
    ctx.fillStyle = BIOME_COLORS[cell.biome];
    ctx.fillRect(x, y, cellSize + 0.4, cellSize + 0.4);
    const foodRatio = cell.capacity.food > 0 ? cell.resources.food / cell.capacity.food : 0;
    const waterRatio = cell.capacity.water > 0 ? cell.resources.water / cell.capacity.water : 0;
    const depletion = 1 - (foodRatio + waterRatio) / 2;
    if (depletion > 0.35) {
      ctx.fillStyle = `rgba(32, 25, 20, ${Math.min(0.48, depletion * 0.55)})`;
      ctx.fillRect(x, y, cellSize, cellSize);
    }
    ctx.strokeStyle = 'rgba(210, 230, 220, 0.035)';
    ctx.lineWidth = 0.6 / zoom;
    ctx.strokeRect(x, y, cellSize, cellSize);
    if (zoom > 0.72) drawResources(ctx, cell.resources, cell.x, cell.y, zoom);
  }

  for (const population of state.populations) {
    const selected = selection?.type === 'population' && selection.id === population.id;
    ctx.beginPath();
    ctx.arc(population.territory.x, population.territory.y, population.territory.radius, 0, Math.PI * 2);
    ctx.fillStyle = `${population.color}${population.extinct ? '08' : '12'}`;
    ctx.fill();
    ctx.strokeStyle = `${population.color}${selected ? 'ff' : '88'}`;
    ctx.lineWidth = (selected ? 2.2 : 1.1) / zoom;
    ctx.setLineDash([7 / zoom, 5 / zoom]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (zoom > 0.32) {
      ctx.fillStyle = population.color;
      ctx.font = `600 ${12 / zoom}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(population.name, population.territory.x, population.territory.y - population.territory.radius - 8 / zoom);
    }
  }

  for (const building of state.buildings) {
    if (visible(building.x, building.y)) drawBuilding(ctx, building, zoom, selection?.type === 'building' && selection.id === building.id);
  }

  const agentCount = state.agents.length;
  const simplified = agentCount > 1200 || zoom < 0.3;
  const populationColors = new Map(state.populations.map((population) => [population.id, population.color]));
  for (const agent of state.agents) {
    if (!visible(agent.x, agent.y)) continue;
    const color = populationColors.get(agent.populationId) ?? '#d8e0dc';
    const radius = simplified ? 2.1 / zoom : Math.max(1.1, 3.5 / zoom) * (agent.ageDays < 16 * 360 ? 0.75 : 1);
    if (simplified) {
      ctx.fillStyle = color;
      const size = Math.max(1.5, radius * 1.5);
      ctx.fillRect(agent.x - size / 2, agent.y - size / 2, size, size);
    } else {
      ctx.beginPath();
      ctx.arc(agent.x, agent.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(5, 15, 17, 0.85)';
      ctx.lineWidth = 0.8 / zoom;
      ctx.stroke();
      if (agentCount < 850 && zoom > 0.55) drawActivity(ctx, agent.task, agent.x, agent.y, radius, zoom, time, reducedMotion);
    }
    if (selection?.type === 'agent' && selection.id === agent.id) {
      ctx.beginPath();
      ctx.arc(agent.x, agent.y, radius + 5 / zoom, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8 / zoom;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${11 / zoom}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(agent.name, agent.x, agent.y - radius - 8 / zoom);
    }
  }
  ctx.strokeStyle = 'rgba(160, 190, 180, 0.25)';
  ctx.lineWidth = 1 / zoom;
  ctx.strokeRect(0, 0, state.config.width, state.config.height);
  ctx.restore();
}

function drawResources(ctx: CanvasRenderingContext2D, resources: { food: number; water: number; wood: number; stone: number; ore: number }, x: number, y: number, zoom: number): void {
  const radius = 1.5 / zoom;
  if (resources.water > 2) {
    ctx.beginPath();
    ctx.arc(x - 9, y + 9, radius + Math.min(2 / zoom, resources.water / 80), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(105, 183, 208, 0.65)';
    ctx.fill();
  }
  if (resources.food > 2) {
    ctx.fillStyle = 'rgba(174, 199, 112, 0.55)';
    ctx.fillRect(x + 7, y - 10, radius * 1.4, radius * 1.4);
    ctx.fillRect(x + 11, y - 6, radius * 1.4, radius * 1.4);
  }
  if (resources.wood > 2) {
    ctx.strokeStyle = 'rgba(176, 145, 96, 0.55)';
    ctx.lineWidth = 1.2 / zoom;
    ctx.beginPath();
    ctx.moveTo(x - 11, y - 7);
    ctx.lineTo(x - 5, y - 13);
    ctx.moveTo(x - 7, y - 5);
    ctx.lineTo(x - 1, y - 11);
    ctx.stroke();
  }
  if (resources.stone > 2) {
    ctx.fillStyle = 'rgba(190, 196, 190, 0.5)';
    ctx.fillRect(x + 7, y + 7, radius * 1.8, radius * 1.8);
  }
  if (resources.ore > 2) {
    ctx.fillStyle = 'rgba(224, 155, 91, 0.75)';
    ctx.beginPath();
    ctx.arc(x - 8, y + 1, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBuilding(ctx: CanvasRenderingContext2D, building: Building, zoom: number, selected: boolean): void {
  const definition = BUILDING_BY_ID[building.type];
  const size = building.type === 'factory' || building.type === 'powerPlant' ? 18 : building.type === 'road' ? 14 : 12;
  ctx.save();
  ctx.translate(building.x, building.y);
  ctx.globalAlpha = building.status === 'building' ? 0.62 : 1;
  ctx.fillStyle = definition.color;
  ctx.strokeStyle = selected ? '#ffffff' : 'rgba(8, 18, 20, 0.9)';
  ctx.lineWidth = (selected ? 2 : 1) / zoom;
  if (building.type === 'road') {
    ctx.strokeStyle = definition.color;
    ctx.lineWidth = 4 / zoom;
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.lineTo(size, 0);
    ctx.stroke();
  } else if (building.type === 'hearth' || building.type === 'well') {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = building.type === 'well' ? '#b5e2eb' : '#ffe08a';
    ctx.fill();
  } else if (building.type === 'farm' || building.type === 'irrigation') {
    ctx.fillRect(-size, -size * 0.65, size * 2, size * 1.3);
    ctx.strokeRect(-size, -size * 0.65, size * 2, size * 1.3);
    ctx.strokeStyle = '#d4df8a';
    ctx.lineWidth = 1 / zoom;
    for (let index = -2; index <= 2; index += 1) {
      ctx.beginPath();
      ctx.moveTo(index * 5, -size * 0.55);
      ctx.lineTo(index * 5, size * 0.55);
      ctx.stroke();
    }
  } else {
    ctx.fillRect(-size * 0.75, -size * 0.55, size * 1.5, size * 1.1);
    ctx.strokeRect(-size * 0.75, -size * 0.55, size * 1.5, size * 1.1);
    ctx.beginPath();
    ctx.moveTo(-size * 0.9, -size * 0.55);
    ctx.lineTo(0, -size);
    ctx.lineTo(size * 0.9, -size * 0.55);
    ctx.stroke();
  }
  if (building.status === 'building') {
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(5, 15, 17, 0.8)';
    ctx.fillRect(-14, size + 4, 28, 4);
    ctx.fillStyle = '#e8b86d';
    ctx.fillRect(-14, size + 4, 28 * Math.min(1, building.progress / building.laborRequired), 4);
  }
  if (selected) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeRect(-size - 5 / zoom, -size - 5 / zoom, size * 2 + 10 / zoom, size * 2 + 10 / zoom);
  }
  ctx.restore();
}

function drawActivity(ctx: CanvasRenderingContext2D, task: TaskType, x: number, y: number, radius: number, zoom: number, time: number, reducedMotion: boolean): void {
  const color = TASK_COLORS[task];
  const pulse = task === 'fight' || task === 'raid' ? (reducedMotion ? 1 : 1 + Math.sin(time / 130) * 0.18) : 1;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.2 / zoom;
  if (task === 'research' || task === 'teach' || task === 'fight' || task === 'raid') {
    ctx.beginPath();
    ctx.arc(x, y, (radius + 2.8 / zoom) * pulse, 0, Math.PI * 2);
    ctx.stroke();
  } else if (task === 'construct' || task === 'produce') {
    ctx.strokeRect(x - radius - 2 / zoom, y - radius - 2 / zoom, (radius + 2 / zoom) * 2, (radius + 2 / zoom) * 2);
  } else if (task !== 'idle') {
    ctx.beginPath();
    ctx.arc(x + radius * 0.9, y - radius * 0.9, 1.25 / zoom, 0, Math.PI * 2);
    ctx.fill();
  }
}
