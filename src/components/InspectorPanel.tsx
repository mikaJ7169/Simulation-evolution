import { useState } from 'react';
import {
  BIOME_LABELS,
  BUILDING_BY_ID,
  MATERIAL_LABELS,
  NEED_LABELS,
  TASK_LABELS,
  TECH_BY_ID,
  TRAIT_LABELS,
} from '../simulation/data';
import type { MaterialId, NeedId, Selection, SimulationState, Traits, TraitId } from '../simulation/types';
import { formatAge, formatNumber, formatTick } from '../format';
import { Icon } from './Icon';
import { Badge, EmptyState, Meter, Panel, Slider } from './Primitives';

const TRAIT_IDS = Object.keys(TRAIT_LABELS) as TraitId[];
const NEED_IDS = Object.keys(NEED_LABELS) as NeedId[];
const MATERIAL_IDS = Object.keys(MATERIAL_LABELS) as MaterialId[];

export function InspectorPanel({
  snapshot,
  selection,
  onSelect,
  onUpdateName,
  onUpdateTraits,
  onRemoveAgent,
  onRemoveBuilding,
  onAddAgent,
  onFocus,
}: {
  snapshot: SimulationState;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  onUpdateName: (id: number, name: string) => void;
  onUpdateTraits: (id: number, traits: Partial<Traits>) => void;
  onRemoveAgent: (id: number) => void;
  onRemoveBuilding: (id: number) => void;
  onAddAgent: (populationId: number) => void;
  onFocus: (x: number, y: number, zoom?: number) => void;
}) {
  const [memberFilter, setMemberFilter] = useState('');
  if (!selection) {
    return <EmptyState icon="search" title="Inspecter le monde vivant">Cliquez sur un individu, un territoire ou un bâtiment. Les caractéristiques modifiables ici agissent immédiatement sur le moteur.</EmptyState>;
  }
  if (selection.type === 'agent') {
    const agent = snapshot.agents.find((item) => item.id === selection.id);
    if (!agent) return <MissingEntity onClear={() => onSelect(null)} />;
    const population = snapshot.populations.find((item) => item.id === agent.populationId);
    const cell = cellAt(snapshot, agent.x, agent.y);
    const relations = Object.entries(agent.relationships)
      .map(([id, value]) => ({ agent: snapshot.agents.find((item) => item.id === Number(id)), value }))
      .filter((item) => item.agent)
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      .slice(0, 7);
    return (
      <div className="stack-panel inspector">
        <div className="inspector-header" style={{ '--entity-color': population?.color ?? '#d8e0dc' } as React.CSSProperties}>
          <div className="entity-avatar"><Icon name="users" size={23} /></div>
          <div><span>Individu #{agent.id}</span><strong>{agent.name}</strong><small>{population?.name ?? 'Population supprimée'}</small></div>
          <button type="button" className="icon-button" onClick={() => onFocus(agent.x, agent.y, 1.5)} title="Centrer sur cet individu" aria-label="Centrer sur cet individu"><Icon name="locate" /></button>
        </div>
        <Panel title="État et activité" icon="heart">
          <label className="text-field"><span>Nom</span><input value={agent.name} maxLength={60} onChange={(event) => onUpdateName(agent.id, event.target.value)} /></label>
          <div className="entity-facts">
            <div><span>Âge</span><strong>{formatAge(agent.ageDays)}</strong></div>
            <div><span>Génération</span><strong>{agent.generation}</strong></div>
            <div><span>Savoir</span><strong>{formatNumber(agent.knowledge, 1)}</strong></div>
            <div><span>Territoire</span><strong>{cell ? BIOME_LABELS[cell.biome] : 'Inconnu'}</strong></div>
          </div>
          <Meter label="Santé" value={agent.health} text={`${Math.round(agent.health)} %`} color="#75c9b7" />
          <div className="current-task"><span>Tâche actuelle</span><Badge color="#e8b86d">{TASK_LABELS[agent.task]}</Badge></div>
          {agent.parentIds.length > 0 && <p className="field-hint">Parents : {agent.parentIds.map((id) => snapshot.agents.find((item) => item.id === id)?.name ?? `#${id}`).join(' et ')}</p>}
        </Panel>
        <Panel title="Besoins" icon="info" actions={<span className="panel-value">urgence</span>}>
          <div className="needs-list">
            {NEED_IDS.map((need) => <Meter key={need} label={NEED_LABELS[need]} value={agent.needs[need]} text={`${Math.round(agent.needs[need])} %`} />)}
          </div>
          <p className="field-hint">Une jauge élevée signale un besoin urgent. Zéro correspond à un besoin satisfait.</p>
        </Panel>
        <Panel title="Caractères individuels" icon="edit">
          <div className="traits-grid">
            {TRAIT_IDS.map((trait) => <Slider key={trait} label={TRAIT_LABELS[trait]} value={agent.traits[trait]} onChange={(value) => onUpdateTraits(agent.id, { [trait]: value })} hint={trait === 'intelligence' ? 'Influence les choix, l’apprentissage et la transmission, pas les points de vie' : trait === 'aggression' ? 'Continuum de l’évitement à la conquête' : undefined} />)}
          </div>
        </Panel>
        <Panel title="Inventaire" icon="building">
          <div className="inventory-grid">
            {MATERIAL_IDS.map((material) => <div key={material} className="inventory-item"><span>{MATERIAL_LABELS[material]}</span><strong>{formatNumber(agent.inventory[material], 1)}</strong></div>)}
          </div>
        </Panel>
        <Panel title="Relations principales" icon="users">
          <div className="relation-list">
            {relations.length === 0 && <p className="field-hint">Les relations se construisent par le partage, les échanges, l’enseignement et les conflits.</p>}
            {relations.map(({ agent: other, value }) => other && (
              <button key={other.id} type="button" className="relation-row clickable" onClick={() => onSelect({ type: 'agent', id: other.id })}>
                <span className="population-dot" style={{ background: snapshot.populations.find((item) => item.id === other.populationId)?.color }} />
                <span><strong>{other.name}</strong><small>{value >= 0 ? 'lien positif' : 'méfiance ou hostilité'}</small></span>
                <strong className={value < 0 ? 'negative' : 'positive'}>{value > 0 ? '+' : ''}{Math.round(value)}</strong>
              </button>
            ))}
          </div>
        </Panel>
        <button type="button" className="danger-button full-width" onClick={() => { if (window.confirm(`Retirer ${agent.name} de la simulation ?`)) onRemoveAgent(agent.id); }}><Icon name="trash" size={15} />Retirer cet individu</button>
      </div>
    );
  }
  if (selection.type === 'building') {
    const building = snapshot.buildings.find((item) => item.id === selection.id);
    if (!building) return <MissingEntity onClear={() => onSelect(null)} />;
    const definition = BUILDING_BY_ID[building.type];
    const population = snapshot.populations.find((item) => item.id === building.populationId);
    const cell = cellAt(snapshot, building.x, building.y);
    return (
      <div className="stack-panel inspector">
        <div className="inspector-header" style={{ '--entity-color': population?.color ?? '#d8e0dc' } as React.CSSProperties}>
          <div className="entity-avatar"><Icon name="building" size={23} /></div>
          <div><span>Bâtiment #{building.id}</span><strong>{definition.name}</strong><small>{population?.name ?? 'Population supprimée'}</small></div>
          <button type="button" className="icon-button" onClick={() => onFocus(building.x, building.y, 1.7)} aria-label="Centrer sur ce bâtiment"><Icon name="locate" /></button>
        </div>
        <Panel title="Construction et fonctionnement" icon="building">
          <p>{definition.description}</p>
          <div className="entity-facts">
            <div><span>Statut</span><strong>{building.status === 'active' ? 'Actif' : 'En construction'}</strong></div>
            <div><span>Travailleurs</span><strong>{building.workers}</strong></div>
            <div><span>Biome</span><strong>{cell ? BIOME_LABELS[cell.biome] : 'Inconnu'}</strong></div>
            <div><span>Position</span><strong>{Math.round(building.x)}, {Math.round(building.y)}</strong></div>
          </div>
          <Meter label="Travail accompli" value={building.progress} max={building.laborRequired} text={`${Math.round(building.progress)} / ${building.laborRequired}`} color="#e8b86d" />
          <Meter label="Intégrité" value={building.health} text={`${Math.round(building.health)} %`} color="#75c9b7" />
          <p className="field-hint">Créé : {formatTick(building.createdTick)}{building.completedTick !== null ? ` · Achevé : ${formatTick(building.completedTick)}` : ''}</p>
        </Panel>
        <Panel title="Matériaux investis" icon="map">
          <div className="inventory-grid">
            {(Object.keys(definition.cost) as MaterialId[]).map((material) => <div key={material} className="inventory-item"><span>{MATERIAL_LABELS[material]}</span><strong>{formatNumber(definition.cost[material] ?? 0, 1)}</strong></div>)}
          </div>
          <p className="field-hint">Le démantèlement récupère 25 % des matériaux initiaux dans le stock collectif.</p>
        </Panel>
        <button type="button" className="danger-button full-width" onClick={() => { if (window.confirm(`Démanteler ${definition.name.toLowerCase()} ?`)) onRemoveBuilding(building.id); }}><Icon name="trash" size={15} />Démanteler</button>
      </div>
    );
  }
  const population = snapshot.populations.find((item) => item.id === selection.id);
  if (!population) return <MissingEntity onClear={() => onSelect(null)} />;
  const members = snapshot.agents.filter((agent) => agent.populationId === population.id);
  const filtered = members.filter((agent) => agent.name.toLowerCase().includes(memberFilter.toLowerCase()));
  return (
    <div className="stack-panel inspector">
      <div className="inspector-header" style={{ '--entity-color': population.color } as React.CSSProperties}>
        <div className="entity-avatar"><Icon name="users" size={23} /></div>
        <div><span>Population #{population.id}</span><strong>{population.name}</strong><small>{members.length} membres {population.extinct ? '· éteinte' : ''}</small></div>
        <button type="button" className="icon-button" onClick={() => onFocus(population.territory.x, population.territory.y, 0.85)} aria-label="Centrer sur ce territoire"><Icon name="locate" /></button>
      </div>
      <Panel title="Vue d’ensemble" icon="info">
        <div className="entity-facts">
          <div><span>Technologies</span><strong>{population.unlockedTech.length}</strong></div>
          <div><span>Énergie</span><strong>{Math.round(population.energy)} %</strong></div>
          <div><span>Crise</span><strong>{population.crisisDays} j</strong></div>
          <div><span>Rayon</span><strong>{Math.round(population.territory.radius)}</strong></div>
        </div>
        <div className="tech-list">{population.unlockedTech.map((tech) => <Badge key={tech} color="#b39ddb">{TECH_BY_ID[tech].name}</Badge>)}</div>
        <button type="button" className="secondary-button full-width" onClick={() => onAddAgent(population.id)}><Icon name="plus" size={15} />Ajouter un individu</button>
      </Panel>
      <Panel title={`Membres (${members.length})`} icon="users">
        <label className="search-field"><Icon name="search" size={15} /><input value={memberFilter} onChange={(event) => setMemberFilter(event.target.value)} aria-label="Filtrer les membres" /></label>
        <div className="member-list">
          {filtered.slice(0, 100).map((agent) => (
            <button key={agent.id} type="button" className="member-row" onClick={() => onSelect({ type: 'agent', id: agent.id })}>
              <span><strong>{agent.name}</strong><small>{formatAge(agent.ageDays)} · {TASK_LABELS[agent.task]}</small></span>
              <span className={agent.health < 35 ? 'health low' : 'health'}>{Math.round(agent.health)} %</span>
              <Icon name="right" size={14} />
            </button>
          ))}
          {filtered.length > 100 && <p className="field-hint">100 résultats affichés sur {filtered.length}. Affinez le filtre pour trouver un membre.</p>}
          {filtered.length === 0 && <p className="field-hint">Aucun membre ne correspond à ce filtre.</p>}
        </div>
      </Panel>
    </div>
  );
}

function MissingEntity({ onClear }: { onClear: () => void }) {
  return <EmptyState icon="info" title="Cette entité n’existe plus">Elle a pu mourir, être détruite ou être supprimée. <button type="button" className="text-button" onClick={onClear}>Fermer la sélection</button>.</EmptyState>;
}

function cellAt(snapshot: SimulationState, x: number, y: number) {
  const config = snapshot.config;
  const cols = Math.ceil(config.width / config.cellSize);
  const col = Math.max(0, Math.min(cols - 1, Math.floor(x / config.cellSize)));
  const row = Math.max(0, Math.min(Math.ceil(config.height / config.cellSize) - 1, Math.floor(y / config.cellSize)));
  return snapshot.cells[row * cols + col];
}
