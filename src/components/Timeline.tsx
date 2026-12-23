import type { EventType, SimulationEvent, SimulationState } from '../simulation/types';
import { EVENT_LABELS } from '../simulation/data';
import { formatTick } from '../format';
import { EmptyState } from './Primitives';

const EVENT_COLORS: Record<EventType, string> = {
  naissance: '#8fc47d',
  mort: '#a7b5b0',
  conflit: '#ef6a67',
  technologie: '#b39ddb',
  construction: '#e8b86d',
  migration: '#d6cf72',
  échange: '#75c9b7',
  population: '#69b7d0',
  environnement: '#69b7a5',
};

export function Timeline({ snapshot, onEvent }: { snapshot: SimulationState; onEvent: (event: SimulationEvent) => void }) {
  const events = snapshot.timeline.slice(-48);
  if (events.length === 0) return <EmptyState icon="scroll" title="L’histoire reste à écrire">Les technologies, constructions et événements majeurs apparaîtront ici.</EmptyState>;
  const maxTick = Math.max(1, snapshot.tick);
  return (
    <div className="timeline" role="img" aria-label="Frise des événements historiques majeurs">
      <svg viewBox="0 0 1000 112" preserveAspectRatio="none">
        <line x1="28" y1="83" x2="972" y2="83" className="timeline-axis" />
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const x = 28 + ratio * 944;
          const tick = Math.floor(maxTick * ratio);
          return <g key={ratio}><line x1={x} y1="79" x2={x} y2="88" className="timeline-axis" /><text x={x} y="103" textAnchor={ratio === 0 ? 'start' : ratio === 1 ? 'end' : 'middle'} className="timeline-year">An {Math.floor(tick / 360) + 1}</text></g>;
        })}
        {events.map((event, index) => {
          const x = 28 + (event.tick / maxTick) * 944;
          const y = 67 - (index % 3) * 20;
          const color = EVENT_COLORS[event.type];
          const label = event.message.length > 30 ? `${event.message.slice(0, 29)}…` : event.message;
          return (
            <g key={event.id} className="timeline-event" onClick={() => onEvent(event)} role="button" tabIndex={0} onKeyDown={(keyEvent) => { if (keyEvent.key === 'Enter' || keyEvent.key === ' ') onEvent(event); }} aria-label={`${EVENT_LABELS[event.type]} : ${event.message}`}>
              <title>{formatTick(event.tick)} · {event.message}</title>
              <line x1={x} y1={y + 5} x2={x} y2="83" stroke={color} strokeWidth="1" opacity="0.45" vectorEffect="non-scaling-stroke" />
              <circle cx={x} cy={y} r="5" fill={color} stroke="#152528" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              {(index % 2 === 0 || event.type === 'technologie') && <text x={x + (x > 850 ? -8 : 8)} y={y + 3} textAnchor={x > 850 ? 'end' : 'start'} fill={color} className="timeline-label">{label}</text>}
            </g>
          );
        })}
      </svg>
      <div className="timeline-hint">Cliquez sur un marqueur pour inspecter son entité · {events.length} événements majeurs récents</div>
    </div>
  );
}
