import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  MATERIAL_LABELS,
  POPULATION_COLORS,
  TECHS,
  TECH_BY_ID,
  TRAIT_LABELS,
  DEFAULT_TRAITS,
} from '../simulation/data';
import type {
  MaterialId,
  PopulationSetup,
  Selection,
  SimulationState,
  Traits,
  TraitId,
} from '../simulation/types';
import { formatNumber } from '../format';
import { Icon } from './Icon';
import { Badge, EmptyState, Meter, Panel, Slider } from './Primitives';

const TRAIT_IDS = Object.keys(TRAIT_LABELS) as TraitId[];
const MATERIAL_IDS = Object.keys(MATERIAL_LABELS) as MaterialId[];

export function PopulationsPanel({
  snapshot,
  selection,
  selectedCapacity,
  selectedStockCapacity,
  onSelect,
  onAddPopulation,
  onUpdatePopulation,
  onUpdateTraits,
  onSetSize,
  onAddAgent,
  onRemovePopulation,
}: {
  snapshot: SimulationState;
  selection: Selection | null;
  selectedCapacity: number;
  selectedStockCapacity: number;
  onSelect: (selection: Selection) => void;
  onAddPopulation: (setup: PopulationSetup) => void;
  onUpdatePopulation: (id: number, updates: { name?: string; color?: string; territory?: { x: number; y: number; radius: number } }) => void;
  onUpdateTraits: (id: number, traits: Partial<Traits>) => void;
  onSetSize: (id: number, size: number) => void;
  onAddAgent: (id: number) => void;
  onRemovePopulation: (id: number) => void;
}) {
  const selected = selection?.type === 'population' ? snapshot.populations.find((population) => population.id === selection.id) : null;
  const members = selected ? snapshot.agents.filter((agent) => agent.populationId === selected.id) : [];
  const [showForm, setShowForm] = useState(false);
  const [sizeDraft, setSizeDraft] = useState(0);
  const [form, setForm] = useState<PopulationSetup>(() => ({
    name: 'Nouvelle communauté',
    color: POPULATION_COLORS[snapshot.populations.length % POPULATION_COLORS.length],
    size: 12,
    territory: { x: snapshot.config.width / 2, y: snapshot.config.height / 2, radius: 150 },
    traits: { ...DEFAULT_TRAITS },
  }));

  useEffect(() => setSizeDraft(members.length), [selected?.id]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || form.size < 0) return;
    onAddPopulation({ ...form, name: form.name.trim(), size: Math.floor(form.size) });
    setShowForm(false);
  };

  return (
    <div className="stack-panel">
      <div className="section-toolbar">
        <span>{snapshot.populations.length} population{snapshot.populations.length > 1 ? 's' : ''}</span>
        <button type="button" className="small-button accent" onClick={() => setShowForm((value) => !value)}><Icon name={showForm ? 'close' : 'plus'} size={15} />{showForm ? 'Fermer' : 'Nouvelle'}</button>
      </div>
      {showForm && (
        <form className="population-form card" onSubmit={submit}>
          <h3>Créer une population</h3>
          <label className="text-field"><span>Nom</span><input value={form.name} maxLength={60} required onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <div className="form-row">
            <label className="text-field"><span>Taille initiale</span><input type="number" min={0} max={500} value={form.size} onChange={(event) => setForm({ ...form, size: Number(event.target.value) })} /></label>
            <label className="text-field color-field"><span>Couleur</span><input type="color" value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })} /></label>
          </div>
          <div className="color-presets" aria-label="Couleurs prédéfinies">
            {POPULATION_COLORS.map((color) => <button key={color} type="button" aria-label={`Choisir ${color}`} className={form.color === color ? 'color-preset active' : 'color-preset'} style={{ background: color }} onClick={() => setForm({ ...form, color })} />)}
          </div>
          <fieldset className="territory-fields">
            <legend>Territoire initial</legend>
            <label><span>X</span><input type="number" min={0} max={snapshot.config.width} value={Math.round(form.territory.x)} onChange={(event) => setForm({ ...form, territory: { ...form.territory, x: Number(event.target.value) } })} /></label>
            <label><span>Y</span><input type="number" min={0} max={snapshot.config.height} value={Math.round(form.territory.y)} onChange={(event) => setForm({ ...form, territory: { ...form.territory, y: Number(event.target.value) } })} /></label>
            <label><span>Rayon</span><input type="number" min={30} max={450} value={form.territory.radius} onChange={(event) => setForm({ ...form, territory: { ...form.territory, radius: Number(event.target.value) } })} /></label>
          </fieldset>
          <details className="form-traits">
            <summary>Caractères initiaux</summary>
            <div className="traits-grid">
              {TRAIT_IDS.map((trait) => <Slider key={trait} label={TRAIT_LABELS[trait]} value={form.traits[trait]} onChange={(value) => setForm({ ...form, traits: { ...form.traits, [trait]: value } })} />)}
            </div>
          </details>
          <button type="submit" className="primary-button full-width"><Icon name="plus" size={16} />Ajouter à la simulation</button>
        </form>
      )}
      <div className="population-list">
        {snapshot.populations.map((population) => {
          const count = snapshot.agents.filter((agent) => agent.populationId === population.id).length;
          const active = selected?.id === population.id;
          return (
            <button key={population.id} type="button" className={active ? 'population-card active' : 'population-card'} style={{ '--population': population.color } as React.CSSProperties} onClick={() => onSelect({ type: 'population', id: population.id })}>
              <span className="population-color" />
              <span className="population-card-main"><strong>{population.name}</strong><span>{count} membres · {population.unlockedTech.length} technologies</span></span>
              {population.extinct ? <Badge>Éteinte</Badge> : <Icon name="right" size={15} />}
            </button>
          );
        })}
      </div>
      {!selected && <EmptyState icon="users" title="Aucune population sélectionnée">Sélectionnez une population sur la carte ou dans cette liste pour modifier ses paramètres.</EmptyState>}
      {selected && (
        <>
          <Panel title="Identité et territoire" icon="map">
            <div className="stack-form">
              <label className="text-field"><span>Nom de la population</span><input value={selected.name} maxLength={60} onChange={(event) => onUpdatePopulation(selected.id, { name: event.target.value })} /></label>
              <label className="text-field color-field"><span>Couleur sur la carte</span><input type="color" value={selected.color} onChange={(event) => onUpdatePopulation(selected.id, { color: event.target.value })} /></label>
              <div className="territory-fields compact">
                <label><span>X</span><input type="number" value={Math.round(selected.territory.x)} onChange={(event) => onUpdatePopulation(selected.id, { territory: { ...selected.territory, x: Number(event.target.value) } })} /></label>
                <label><span>Y</span><input type="number" value={Math.round(selected.territory.y)} onChange={(event) => onUpdatePopulation(selected.id, { territory: { ...selected.territory, y: Number(event.target.value) } })} /></label>
                <label><span>Rayon</span><input type="number" min={30} max={450} value={Math.round(selected.territory.radius)} onChange={(event) => onUpdatePopulation(selected.id, { territory: { ...selected.territory, radius: Number(event.target.value) } })} /></label>
              </div>
              <div className="size-editor">
                <label className="text-field"><span>Taille de la population</span><input type="number" min={0} max={5000} value={sizeDraft} onChange={(event) => setSizeDraft(Number(event.target.value))} /></label>
                <button type="button" className="small-button" disabled={sizeDraft === members.length || sizeDraft < 0} onClick={() => onSetSize(selected.id, Math.floor(sizeDraft))}>Appliquer</button>
              </div>
              <p className="field-hint">La capacité actuelle est de {formatNumber(selectedCapacity)} habitants. Les naissances en dépendent, ainsi que du logement et des surplus.</p>
            </div>
          </Panel>
          <Panel title="Caractères de tous les membres" icon="users">
            <p className="field-hint">Toute modification est appliquée immédiatement aux {members.length} individus et servira de base aux futurs ajouts.</p>
            <div className="traits-grid">
              {TRAIT_IDS.map((trait) => <Slider key={trait} label={TRAIT_LABELS[trait]} value={selected.traits[trait]} onChange={(value) => onUpdateTraits(selected.id, { [trait]: value })} hint={trait === 'aggression' ? '0 : évitement et partage; 100 : conquête et pillage' : undefined} />)}
            </div>
          </Panel>
          <Panel title="Stock collectif" icon="building" actions={<span className="panel-value">{formatNumber(Object.values(selected.stockpile).reduce((sum, value) => sum + value, 0))} / {formatNumber(selectedStockCapacity)}</span>}>
            <div className="inventory-grid">
              {MATERIAL_IDS.map((material) => <div key={material} className="inventory-item"><span>{MATERIAL_LABELS[material]}</span><strong>{formatNumber(selected.stockpile[material], 1)}</strong></div>)}
            </div>
            <Meter label="Énergie disponible" value={selected.energy} text={`${Math.round(selected.energy)} %`} color="#e0c35b" />
          </Panel>
          <Panel title="Savoir et technologies" icon="bolt">
            <ResearchSummary snapshot={snapshot} populationId={selected.id} />
            <div className="tech-list">
              {selected.unlockedTech.length === 0 && <p className="field-hint">Aucune technologie maîtrisée. La recherche nécessite du temps et un surplus.</p>}
              {selected.unlockedTech.map((techId) => <Badge key={techId} color="#b39ddb">{TECH_BY_ID[techId].name}</Badge>)}
            </div>
          </Panel>
          <Panel title="Relations diplomatiques" icon="users" defaultOpen={false}>
            <div className="relation-list">
              {snapshot.populations.filter((population) => population.id !== selected.id).map((population) => {
                const value = selected.relations[String(population.id)] ?? 0;
                return <div key={population.id} className="relation-row"><span className="population-dot" style={{ background: population.color }} /><span>{population.name}</span><strong className={value < 0 ? 'negative' : 'positive'}>{value > 0 ? '+' : ''}{Math.round(value)}</strong></div>;
              })}
            </div>
          </Panel>
          <div className="danger-zone">
            <button type="button" className="secondary-button" onClick={() => onAddAgent(selected.id)}><Icon name="plus" size={15} />Ajouter un individu</button>
            <button type="button" className="danger-button" onClick={() => { if (window.confirm(`Supprimer ${selected.name} et tous ses membres ?`)) onRemovePopulation(selected.id); }}><Icon name="trash" size={15} />Supprimer</button>
          </div>
        </>
      )}
    </div>
  );
}

function ResearchSummary({ snapshot, populationId }: { snapshot: SimulationState; populationId: number }) {
  const population = snapshot.populations.find((item) => item.id === populationId);
  if (!population) return null;
  const target = TECHS.find((tech) => !population.unlockedTech.includes(tech.id) && tech.prerequisites.every((id) => population.unlockedTech.includes(id)));
  if (!target) return <p className="field-hint">Toutes les technologies disponibles sont maîtrisées.</p>;
  const progress = population.research[target.id] ?? 0;
  return (
    <div className="research-summary">
      <div><span>Recherche en cours</span><strong>{target.name}</strong></div>
      <Meter label="Connaissances accumulées" value={progress} max={target.requiredKnowledge} text={`${formatNumber(progress, 1)} / ${formatNumber(target.requiredKnowledge)}`} color="#b39ddb" />
      <p className="field-hint">{target.description}</p>
    </div>
  );
}
