import { useState } from 'react';
import { EVENT_LABELS } from '../simulation/data';
import type { EventType, SimulationEvent, SimulationState } from '../simulation/types';
import { formatTick } from '../format';
import { Icon } from './Icon';
import { EmptyState } from './Primitives';

export function EventLog({ snapshot, onEvent }: { snapshot: SimulationState; onEvent: (event: SimulationEvent) => void }) {
  const [filter, setFilter] = useState<'tous' | EventType>('tous');
  const [query, setQuery] = useState('');
  const eventTypes = Object.keys(EVENT_LABELS) as EventType[];
  const events = [...snapshot.events].reverse().filter((event) => {
    if (filter !== 'tous' && event.type !== filter) return false;
    return event.message.toLowerCase().includes(query.toLowerCase());
  });
  return (
    <div className="event-log">
      <div className="event-filters">
        <label className="search-field"><Icon name="search" size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Rechercher dans le journal" /></label>
        <select value={filter} onChange={(event) => setFilter(event.target.value as 'tous' | EventType)} aria-label="Filtrer par type d’événement">
          <option value="tous">Tous les événements</option>
          {eventTypes.map((type) => <option key={type} value={type}>{EVENT_LABELS[type]}</option>)}
        </select>
      </div>
      <div className="event-count">{events.length} événement{events.length > 1 ? 's' : ''} · les plus récents d’abord</div>
      <div className="event-list">
        {events.map((event) => (
          <button key={event.id} type="button" className="event-row" data-type={event.type} onClick={() => onEvent(event)} title="Sélectionner l’entité associée">
            <span className="event-marker" />
            <span className="event-content"><span className="event-meta"><strong>{EVENT_LABELS[event.type]}</strong><time>{formatTick(event.tick)}</time></span><span>{event.message}</span></span>
            <Icon name="right" size={14} />
          </button>
        ))}
      </div>
      {events.length === 0 && <EmptyState icon="scroll" title="Aucun événement">Modifiez le filtre ou avancez dans le temps pour enrichir le journal.</EmptyState>}
    </div>
  );
}
