import { useEffect, useState } from 'react';
import { ENVIRONMENTS, RESOURCE_LABELS, createDefaultWorldConfig } from '../simulation/data';
import type { EnvironmentId, ResourceId, ResourceSettings, WorldConfig } from '../simulation/types';
import { Icon } from './Icon';
import { Panel, Slider } from './Primitives';

const RESOURCE_IDS = Object.keys(RESOURCE_LABELS) as ResourceId[];
const ENVIRONMENT_IDS = Object.keys(ENVIRONMENTS) as EnvironmentId[];
const SETTING_LABELS: { id: keyof ResourceSettings; label: string; hint: string }[] = [
  { id: 'initial', label: 'Quantité initiale', hint: 'Quantité disponible à la génération de la carte' },
  { id: 'renewal', label: 'Renouvellement', hint: 'Vitesse de régénération pour les ressources renouvelables' },
  { id: 'rarity', label: 'Rareté', hint: 'Réduit les capacités et fragmente les gisements' },
  { id: 'distribution', label: 'Répartition', hint: '0 : uniforme; 100 : fortes concentrations locales' },
];

export function WorldSettings({ config, onApply }: { config: WorldConfig; onApply: (config: WorldConfig) => void }) {
  const [draft, setDraft] = useState<WorldConfig>(() => structuredClone(config));
  useEffect(() => setDraft(structuredClone(config)), [config]);
  const environment = ENVIRONMENTS[draft.environment];
  const updateResource = (resource: ResourceId, setting: keyof ResourceSettings, value: number) => {
    setDraft((current) => ({
      ...current,
      resources: {
        ...current.resources,
        [resource]: { ...current.resources[resource], [setting]: Math.max(0, Math.min(100, value)) },
      },
    }));
  };
  const randomizeSeed = () => {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    setDraft({ ...draft, seed: values[0] });
  };
  return (
    <div className="stack-panel world-settings">
      <Panel title="Environnement" icon="map">
        <div className="environment-grid">
          {ENVIRONMENT_IDS.map((id) => <button key={id} type="button" className={draft.environment === id ? 'environment-button active' : 'environment-button'} onClick={() => setDraft({ ...draft, environment: id })}>{ENVIRONMENTS[id].name}</button>)}
        </div>
        <p className="environment-description">{environment.description}</p>
        <div className="environment-modifiers">
          {RESOURCE_IDS.map((resource) => <span key={resource}>{RESOURCE_LABELS[resource]} <strong>×{environment.modifiers[resource].toFixed(2)}</strong></span>)}
          <span>Déplacement <strong>×{environment.movement.toFixed(2)}</strong></span>
          <span>Danger <strong>{Math.round(environment.hazard * 100)} %</strong></span>
        </div>
      </Panel>
      <Panel title="Graine aléatoire" icon="reset">
        <div className="seed-editor">
          <label className="text-field"><span>Graine du monde</span><input type="number" min={0} max={4294967295} value={draft.seed} onChange={(event) => setDraft({ ...draft, seed: Number(event.target.value) >>> 0 })} /></label>
          <button type="button" className="small-button" onClick={randomizeSeed}><Icon name="reset" size={14} />Aléatoire</button>
        </div>
        <p className="field-hint">À paramètres identiques, la même graine produit exactement le même monde et la même suite de décisions.</p>
      </Panel>
      <div className="settings-section-title"><span>Ressources</span><small>0 à 100</small></div>
      {RESOURCE_IDS.map((resource) => {
        const finite = resource === 'stone' || resource === 'ore';
        return (
          <Panel key={resource} title={RESOURCE_LABELS[resource]} icon={resource === 'water' ? 'heart' : resource === 'ore' ? 'bolt' : 'map'} defaultOpen={resource === 'food' || resource === 'water'}>
            {finite && <p className="field-hint">Gisement non renouvelable : son stock fini peut être épuisé définitivement.</p>}
            <div className="traits-grid">
              {SETTING_LABELS.map((setting) => <Slider key={setting.id} label={setting.label} hint={setting.hint} value={draft.resources[resource][setting.id]} disabled={finite && setting.id === 'renewal'} onChange={(value) => updateResource(resource, setting.id, value)} />)}
            </div>
          </Panel>
        );
      })}
      <Panel title="Populations au départ" icon="users" defaultOpen={false}>
        <div className="relation-list">
          {draft.initialPopulations.map((population, index) => <div key={`${population.name}-${index}`} className="relation-row"><span className="population-dot" style={{ background: population.color }} /><span>{population.name}</span><strong>{population.size}</strong></div>)}
        </div>
        <p className="field-hint">Les populations ajoutées pendant une partie ne modifient pas ce scénario initial. Elles peuvent être recréées après la génération.</p>
      </Panel>
      <div className="settings-apply card">
        <strong>Nouvelle génération</strong>
        <p>Les quantités initiales et la répartition nécessitent une nouvelle carte. La partie actuelle sera remplacée.</p>
        <button type="button" className="primary-button full-width" onClick={() => onApply(structuredClone(draft))}><Icon name="map" size={16} />Générer et réinitialiser</button>
        <button type="button" className="text-button" onClick={() => setDraft(createDefaultWorldConfig(draft.seed))}>Rétablir les valeurs par défaut</button>
      </div>
    </div>
  );
}
