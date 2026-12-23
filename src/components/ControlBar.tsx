import { useRef } from 'react';
import type { SimulationState } from '../simulation/types';
import { formatNumber, formatTick } from '../format';
import { Icon } from './Icon';

const SPEEDS = [0.5, 1, 2, 5, 20, 100, 200];

export function ControlBar({
  snapshot,
  running,
  speed,
  leftOpen,
  rightOpen,
  onToggleRunning,
  onStep,
  onSpeed,
  onReset,
  onSave,
  onLoad,
  onToggleLeft,
  onToggleRight,
}: {
  snapshot: SimulationState;
  running: boolean;
  speed: number;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleRunning: () => void;
  onStep: () => void;
  onSpeed: (speed: number) => void;
  onReset: () => void;
  onSave: () => void;
  onLoad: (file: File) => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <header className="control-bar">
      <div className="brand">
        <div className="brand-mark"><Icon name="bolt" size={22} /></div>
        <div><strong>ÆON</strong><span>Simulation Évolution</span></div>
      </div>
      <div className="time-readout">
        <strong>{formatTick(snapshot.tick)}</strong>
        <span className={running ? 'run-status running' : 'run-status'}>{running ? 'Simulation en cours' : 'Simulation en pause'}</span>
      </div>
      <div className="playback-controls" aria-label="Commande temporelle">
        <button type="button" className="play-button" onClick={onToggleRunning} title={running ? 'Pause (Espace)' : 'Reprendre (Espace)'} aria-label={running ? 'Mettre en pause' : 'Reprendre'}>
          <Icon name={running ? 'pause' : 'play'} size={19} />
        </button>
        <button type="button" className="icon-button" onClick={onStep} title="Avancer d’un jour (flèche droite)" aria-label="Avancer d’un pas"><Icon name="step" /></button>
        <button type="button" className="icon-button" onClick={onReset} title="Réinitialiser avec les mêmes paramètres" aria-label="Réinitialiser"><Icon name="reset" /></button>
      </div>
      <div className="speed-controls" aria-label="Vitesse de simulation">
        {SPEEDS.map((value) => (
          <button key={value} type="button" className={speed === value ? 'speed-button active' : 'speed-button'} aria-pressed={speed === value} onClick={() => onSpeed(value)} title={`Vitesse ×${value}`}>
            ×{String(value).replace('.', ',')}
          </button>
        ))}
      </div>
      <div className="header-stats">
        <span><strong>{formatNumber(snapshot.agents.length)}</strong> vies</span>
        <span><strong>{formatNumber(snapshot.stats.births)}</strong> naissances</span>
        <span><strong>{formatNumber(snapshot.stats.conflicts)}</strong> conflits</span>
      </div>
      <div className="header-actions">
        <button type="button" className="header-action" onClick={onSave} title="Télécharger la partie en JSON"><Icon name="save" size={17} /><span>Sauver</span></button>
        <button type="button" className="header-action" onClick={() => fileRef.current?.click()} title="Charger une partie JSON"><Icon name="upload" size={17} /><span>Charger</span></button>
        <input ref={fileRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onLoad(file);
          event.target.value = '';
        }} />
        <span className="header-divider" />
        <button type="button" className={leftOpen ? 'icon-button active' : 'icon-button'} onClick={onToggleLeft} title="Afficher ou masquer les populations et le monde" aria-label="Basculer le panneau gauche"><Icon name="left" /></button>
        <button type="button" className={rightOpen ? 'icon-button active' : 'icon-button'} onClick={onToggleRight} title="Afficher ou masquer l’inspection et les graphiques" aria-label="Basculer le panneau droit"><Icon name="right" /></button>
      </div>
    </header>
  );
}
