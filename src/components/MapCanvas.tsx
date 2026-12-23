import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, WheelEvent } from 'react';
import type { SimulationEngine } from '../simulation/engine';
import type { Selection } from '../simulation/types';
import { BIOME_LABELS } from '../simulation/data';
import { renderMap, screenToWorld } from '../render/mapRenderer';
import type { Camera } from '../render/mapRenderer';
import { Icon } from './Icon';

export interface FocusRequest {
  x: number;
  y: number;
  zoom?: number;
  nonce: number;
}

export function MapCanvas({ engine, selection, onSelect, focusRequest, agentCount }: { engine: SimulationEngine; selection: Selection | null; onSelect: (selection: Selection | null) => void; focusRequest: FocusRequest | null; agentCount: number }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef<Camera>({ x: engine.state.config.width / 2, y: engine.state.config.height / 2, zoom: 0.6 });
  const selectionRef = useRef(selection);
  const sizeRef = useRef({ width: 800, height: 600, initialized: false });
  const dragRef = useRef<{ x: number; y: number; cameraX: number; cameraY: number; moved: boolean } | null>(null);
  const [zoomLabel, setZoomLabel] = useState(60);
  const [dragging, setDragging] = useState(false);
  const [hoverLabel, setHoverLabel] = useState('Survolez la carte');
  selectionRef.current = selection;

  const updateZoomLabel = () => setZoomLabel(Math.round(cameraRef.current.zoom * 100));

  const resetCamera = () => {
    const { width, height } = sizeRef.current;
    const config = engine.state.config;
    const zoom = Math.max(0.25, Math.min(1.5, Math.min(width / config.width, height / config.height) * 0.94));
    cameraRef.current = { x: config.width / 2, y: config.height / 2, zoom };
    updateZoomLabel();
  };

  const zoomAt = (factor: number, screenX?: number, screenY?: number) => {
    const { width, height } = sizeRef.current;
    const camera = cameraRef.current;
    const px = screenX ?? width / 2;
    const py = screenY ?? height / 2;
    const before = screenToWorld(camera, width, height, px, py);
    const zoom = Math.max(0.25, Math.min(4.5, camera.zoom * factor));
    cameraRef.current = {
      x: before.x - (px - width / 2) / zoom,
      y: before.y - (py - height / 2) / zoom,
      zoom,
    };
    updateZoomLabel();
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let frame = 0;
    let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = (event: MediaQueryListEvent) => { reducedMotion = event.matches; };
    motionQuery.addEventListener('change', onMotionChange);
    const resize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      sizeRef.current.width = width;
      sizeRef.current.height = height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      if (!sizeRef.current.initialized) {
        sizeRef.current.initialized = true;
        resetCamera();
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    const render = (time: number) => {
      const { width, height } = sizeRef.current;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      renderMap(ctx, engine, cameraRef.current, width, height, selectionRef.current, time, reducedMotion);
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, [engine]);

  useEffect(() => {
    sizeRef.current.initialized = false;
    resetCamera();
  }, [engine]);

  useEffect(() => {
    if (!focusRequest) return;
    cameraRef.current.x = focusRequest.x;
    cameraRef.current.y = focusRequest.y;
    if (focusRequest.zoom) cameraRef.current.zoom = Math.max(0.25, Math.min(4.5, focusRequest.zoom));
    updateZoomLabel();
  }, [focusRequest]);

  const pointerPosition = (event: PointerEvent<HTMLCanvasElement> | WheelEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = pointerPosition(event);
    dragRef.current = { x: point.x, y: point.y, cameraX: cameraRef.current.x, cameraY: cameraRef.current.y, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = pointerPosition(event);
    const drag = dragRef.current;
    if (drag) {
      const dx = point.x - drag.x;
      const dy = point.y - drag.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.moved) {
        cameraRef.current.x = drag.cameraX - dx / cameraRef.current.zoom;
        cameraRef.current.y = drag.cameraY - dy / cameraRef.current.zoom;
      }
    }
    const world = screenToWorld(cameraRef.current, sizeRef.current.width, sizeRef.current.height, point.x, point.y);
    const config = engine.state.config;
    const col = Math.max(0, Math.min(Math.ceil(config.width / config.cellSize) - 1, Math.floor(world.x / config.cellSize)));
    const row = Math.max(0, Math.min(Math.ceil(config.height / config.cellSize) - 1, Math.floor(world.y / config.cellSize)));
    const cell = engine.state.cells[row * Math.ceil(config.width / config.cellSize) + col];
    setHoverLabel(cell ? `${BIOME_LABELS[cell.biome]} · ${Math.round(world.x)}, ${Math.round(world.y)}` : 'Hors du monde');
  };

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (!drag?.moved) {
      const point = pointerPosition(event);
      const world = screenToWorld(cameraRef.current, sizeRef.current.width, sizeRef.current.height, point.x, point.y);
      const agent = engine.findNearestAgent(world.x, world.y, 13 / cameraRef.current.zoom);
      if (agent) {
        onSelect({ type: 'agent', id: agent.id });
        return;
      }
      const building = engine.findNearestBuilding(world.x, world.y, 18 / cameraRef.current.zoom);
      if (building) {
        onSelect({ type: 'building', id: building.id });
        return;
      }
      const population = engine.state.populations
        .filter((item) => Math.hypot(world.x - item.territory.x, world.y - item.territory.y) <= item.territory.radius)
        .sort((a, b) => Math.hypot(world.x - a.territory.x, world.y - a.territory.y) - Math.hypot(world.x - b.territory.x, world.y - b.territory.y))[0];
      onSelect(population ? { type: 'population', id: population.id } : null);
    }
  };

  const onWheel = (event: WheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const point = pointerPosition(event);
    zoomAt(Math.exp(-event.deltaY * 0.0012), point.x, point.y);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const camera = cameraRef.current;
    const movement = 70 / camera.zoom;
    if (event.key === '+' || event.key === '=') zoomAt(1.2);
    else if (event.key === '-') zoomAt(1 / 1.2);
    else if (event.key === 'ArrowLeft') camera.x -= movement;
    else if (event.key === 'ArrowRight') camera.x += movement;
    else if (event.key === 'ArrowUp') camera.y -= movement;
    else if (event.key === 'ArrowDown') camera.y += movement;
    else return;
    event.preventDefault();
  };

  return (
    <div ref={containerRef} className="map-container">
      <canvas
        ref={canvasRef}
        className={dragging ? 'map-canvas dragging' : 'map-canvas'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { dragRef.current = null; setDragging(false); }}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="img"
        aria-label="Carte interactive de la simulation. Utilisez la molette pour zoomer, glisser pour déplacer et cliquer pour sélectionner."
      />
      <div className="map-status glass">
        <span className="live-dot" />
        <strong>{agentCount}</strong>
        <span>individus</span>
        <span className="map-separator" />
        <span>{hoverLabel}</span>
      </div>
      <div className="map-tools glass">
        <button type="button" className="icon-button" onClick={() => zoomAt(1.25)} title="Zoom avant" aria-label="Zoom avant"><Icon name="zoomIn" /></button>
        <button type="button" className="icon-button" onClick={() => zoomAt(0.8)} title="Zoom arrière" aria-label="Zoom arrière"><Icon name="zoomOut" /></button>
        <button type="button" className="icon-button" onClick={resetCamera} title="Ajuster la carte" aria-label="Ajuster la carte"><Icon name="locate" /></button>
        <span className="zoom-label">{zoomLabel} %</span>
      </div>
      <div className="map-help glass">Molette : zoom · Glisser : caméra · Cliquer : inspecter</div>
      <details className="map-legend glass">
        <summary>Légende</summary>
        <div className="legend-grid">
          <span><i className="legend-dot" style={{ background: '#8fc47d' }} />Récolte</span>
          <span><i className="legend-ring" style={{ borderColor: '#b39ddb' }} />Recherche</span>
          <span><i className="legend-ring" style={{ borderColor: '#ef6a67' }} />Conflit</span>
          <span><i className="legend-square" style={{ borderColor: '#e8a75d' }} />Construction</span>
          <span><i className="legend-dot" style={{ background: '#69b7d0' }} />Eau</span>
          <span><i className="legend-dot" style={{ background: '#e09b5b' }} />Minerai</span>
        </div>
      </details>
    </div>
  );
}
