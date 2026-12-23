import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlBar } from './components/ControlBar';
import { ChartsPanel } from './components/ChartsPanel';
import { EventLog } from './components/EventLog';
import { Icon } from './components/Icon';
import { InspectorPanel } from './components/InspectorPanel';
import { MapCanvas } from './components/MapCanvas';
import type { FocusRequest } from './components/MapCanvas';
import { Panel, Tabs } from './components/Primitives';
import { PopulationsPanel } from './components/PopulationsPanel';
import { Timeline } from './components/Timeline';
import { WorldSettings } from './components/WorldSettings';
import { createDefaultWorldConfig } from './simulation/data';
import { SimulationEngine } from './simulation/engine';
import type { PopulationSetup, Selection, SimulationEvent, SimulationState, Traits, WorldConfig } from './simulation/types';

export default function App() {
  const [engine, setEngine] = useState(() => new SimulationEngine(createDefaultWorldConfig()));
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const [snapshot, setSnapshot] = useState<SimulationState>(() => engine.snapshot());
  const [worldConfig, setWorldConfig] = useState<WorldConfig>(() => structuredClone(engine.state.config));
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [selection, setSelection] = useState<Selection | null>({ type: 'population', id: 1 });
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftTab, setLeftTab] = useState('populations');
  const [rightTab, setRightTab] = useState('inspection');
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'success' | 'error' } | null>(null);
  const focusNonce = useRef(0);

  const refresh = useCallback(() => setSnapshot(engineRef.current.snapshot()), []);

  const installEngine = useCallback((next: SimulationEngine) => {
    engineRef.current = next;
    setEngine(next);
    setSnapshot(next.snapshot());
    setWorldConfig(structuredClone(next.state.config));
    setSelection(next.state.populations[0] ? { type: 'population', id: next.state.populations[0].id } : null);
    setFocusRequest(null);
    setRunning(false);
  }, []);

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let previous = performance.now();
    let accumulator = 0;
    const loop = (now: number) => {
      const delta = Math.min(0.5, Math.max(0, (now - previous) / 1000));
      previous = now;
      accumulator += delta * speed;
      let steps = 0;
      while (accumulator >= 1 && steps < 300) {
        engine.step();
        accumulator -= 1;
        steps += 1;
      }
      if (steps >= 300) accumulator = 0;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [engine, running, speed]);

  useEffect(() => {
    const interval = window.setInterval(() => setSnapshot(engine.snapshot()), 200);
    return () => window.clearInterval(interval);
  }, [engine]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, [contenteditable="true"]')) return;
      if (event.code === 'Space') {
        event.preventDefault();
        setRunning((value) => !value);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setRunning(false);
        engine.step();
        setSnapshot(engine.snapshot());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine]);

  const handleSelect = useCallback((next: Selection | null) => {
    setSelection(next);
    if (next) {
      setRightTab('inspection');
      setRightOpen(true);
    }
  }, []);

  const handleFocus = useCallback((x: number, y: number, zoom?: number) => {
    focusNonce.current += 1;
    setFocusRequest({ x, y, zoom, nonce: focusNonce.current });
  }, []);

  const handleEvent = (event: SimulationEvent) => {
    const current = engineRef.current;
    if (event.agentId && current.getAgent(event.agentId)) {
      handleSelect({ type: 'agent', id: event.agentId });
      const agent = current.getAgent(event.agentId);
      if (agent) handleFocus(agent.x, agent.y, 1.4);
      return;
    }
    if (event.buildingId && current.state.buildings.some((building) => building.id === event.buildingId)) {
      handleSelect({ type: 'building', id: event.buildingId });
      return;
    }
    if (event.populationId && current.getPopulation(event.populationId)) {
      handleSelect({ type: 'population', id: event.populationId });
      return;
    }
    setNotice({ text: 'L’entité associée à cet événement n’existe plus.', tone: 'info' });
  };

  const reset = () => {
    if (!window.confirm('Réinitialiser la partie avec la même graine et les mêmes paramètres ?')) return;
    installEngine(new SimulationEngine(engineRef.current.state.config));
    setNotice({ text: 'La simulation a été réinitialisée.', tone: 'success' });
  };

  const save = () => {
    const current = engineRef.current;
    const blob = new Blob([current.serialize()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aeon-monde-${current.state.config.seed}-jour-${current.state.tick}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice({ text: 'Sauvegarde JSON téléchargée.', tone: 'success' });
  };

  const load = async (file: File) => {
    if (file.size > 50_000_000) {
      setNotice({ text: 'Le fichier dépasse la limite de 50 Mo.', tone: 'error' });
      return;
    }
    try {
      const next = SimulationEngine.deserialize(await file.text());
      installEngine(next);
      setNotice({ text: `Partie chargée : ${next.state.agents.length} individus au jour ${next.state.tick}.`, tone: 'success' });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Chargement impossible.', tone: 'error' });
    }
  };

  const applyWorld = (config: WorldConfig) => {
    if (!window.confirm('Générer une nouvelle carte et remplacer la partie actuelle ?')) return;
    installEngine(new SimulationEngine(config));
    setNotice({ text: 'Le nouveau monde a été généré.', tone: 'success' });
  };

  const addPopulation = (setup: PopulationSetup) => {
    const population = engineRef.current.addPopulation(setup);
    refresh();
    handleSelect({ type: 'population', id: population.id });
    setNotice({ text: `${population.name} rejoint le monde.`, tone: 'success' });
  };

  const addAgent = (populationId: number) => {
    const agent = engineRef.current.addAgent(populationId);
    refresh();
    if (agent) handleSelect({ type: 'agent', id: agent.id });
  };

  const selectedPopulationId = selection?.type === 'population' ? selection.id : null;
  const selectedPopulation = selectedPopulationId !== null ? engine.getPopulation(selectedPopulationId) : null;

  return (
    <div className="app">
      <ControlBar
        snapshot={snapshot}
        running={running}
        speed={speed}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleRunning={() => setRunning((value) => !value)}
        onStep={() => { setRunning(false); engine.step(); refresh(); }}
        onSpeed={setSpeed}
        onReset={reset}
        onSave={save}
        onLoad={load}
        onToggleLeft={() => setLeftOpen((value) => !value)}
        onToggleRight={() => setRightOpen((value) => !value)}
      />
      <div className="workspace" style={{ gridTemplateColumns: `${leftOpen ? 'var(--left-width)' : '0px'} minmax(0, 1fr) ${rightOpen ? 'var(--right-width)' : '0px'}` }}>
        {leftOpen && (
          <aside className="sidebar left-sidebar" aria-label="Populations et paramètres du monde">
            <Tabs label="Panneau gauche" value={leftTab} onChange={setLeftTab} items={[{ id: 'populations', label: 'Populations', icon: 'users' }, { id: 'world', label: 'Monde', icon: 'settings' }]} />
            <div className="sidebar-scroll">
              {leftTab === 'populations' ? (
                <PopulationsPanel
                  snapshot={snapshot}
                  selection={selection}
                  selectedCapacity={selectedPopulation ? engine.getPopulationCapacity(selectedPopulation.id) : 0}
                  selectedStockCapacity={selectedPopulation ? engine.getStockpileCapacity(selectedPopulation.id) : 0}
                  onSelect={handleSelect}
                  onAddPopulation={addPopulation}
                  onUpdatePopulation={(id, updates) => { engine.updatePopulation(id, updates); refresh(); }}
                  onUpdateTraits={(id, traits) => { engine.updatePopulationTraits(id, traits); refresh(); }}
                  onSetSize={(id, size) => {
                    engine.setPopulationSize(id, size);
                    if (selection?.type === 'agent' && !engine.getAgent(selection.id)) setSelection({ type: 'population', id });
                    refresh();
                  }}
                  onAddAgent={addAgent}
                  onRemovePopulation={(id) => {
                    engine.removePopulation(id);
                    const next = engine.state.populations[0];
                    setSelection(next ? { type: 'population', id: next.id } : null);
                    refresh();
                  }}
                />
              ) : <WorldSettings config={worldConfig} onApply={applyWorld} />}
            </div>
          </aside>
        )}
        <main className="center-stage">
          <MapCanvas engine={engine} selection={selection} onSelect={handleSelect} focusRequest={focusRequest} agentCount={snapshot.agents.length} />
          <Panel title="Frise historique" icon="scroll" className="timeline-panel" actions={<span className="panel-value">{snapshot.timeline.length} repères</span>}>
            <Timeline snapshot={snapshot} onEvent={handleEvent} />
          </Panel>
        </main>
        {rightOpen && (
          <aside className="sidebar right-sidebar" aria-label="Inspection, graphiques et journal">
            <Tabs label="Panneau droit" value={rightTab} onChange={setRightTab} items={[{ id: 'inspection', label: 'Inspection', icon: 'search' }, { id: 'charts', label: 'Graphiques', icon: 'chart' }, { id: 'events', label: 'Journal', icon: 'scroll' }]} />
            <div className="sidebar-scroll">
              {rightTab === 'inspection' && <InspectorPanel snapshot={snapshot} selection={selection} onSelect={handleSelect} onUpdateName={(id, name) => { engine.updateAgentName(id, name); refresh(); }} onUpdateTraits={(id, traits: Partial<Traits>) => { engine.updateAgentTraits(id, traits); refresh(); }} onRemoveAgent={(id) => { engine.removeAgent(id); setSelection(null); refresh(); }} onRemoveBuilding={(id) => { engine.removeBuilding(id); setSelection(null); refresh(); }} onAddAgent={addAgent} onFocus={handleFocus} />}
              {rightTab === 'charts' && <ChartsPanel snapshot={snapshot} />}
              {rightTab === 'events' && <EventLog snapshot={snapshot} onEvent={handleEvent} />}
            </div>
          </aside>
        )}
      </div>
      {notice && <div className={`toast ${notice.tone}`} role="status"><Icon name={notice.tone === 'error' ? 'info' : 'check'} size={17} /><span>{notice.text}</span><button type="button" className="icon-button" onClick={() => setNotice(null)} aria-label="Fermer la notification"><Icon name="close" size={15} /></button></div>}
    </div>
  );
}
