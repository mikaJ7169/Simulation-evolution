import { RESOURCE_LABELS, TECHS } from '../simulation/data';
import type { HistoryPoint, ResourceId, SimulationState } from '../simulation/types';
import { formatCompact, formatNumber } from '../format';
import { EmptyState, Meter, Panel } from './Primitives';

type HistoryKey = 'population' | 'births' | 'deaths' | 'conflicts' | 'techLevel';
const RESOURCE_KEYS: ResourceId[] = ['food', 'water', 'wood', 'stone', 'ore'];
const RESOURCE_COLORS: Record<ResourceId, string> = { food: '#8fc47d', water: '#69b7d0', wood: '#c49a78', stone: '#b8c0ba', ore: '#e09b5b' };

export function ChartsPanel({ snapshot }: { snapshot: SimulationState }) {
  const history = snapshot.history;
  const maxTech = Math.max(0, ...snapshot.populations.map((population) => population.unlockedTech.length));
  return (
    <div className="stack-panel charts-panel">
      <div className="stats-grid">
        <div className="stat-card"><span>Population</span><strong>{formatNumber(snapshot.agents.length)}</strong><small>pic : {formatNumber(snapshot.stats.peakPopulation)}</small></div>
        <div className="stat-card"><span>Naissances</span><strong>{formatNumber(snapshot.stats.births)}</strong><small>cumulées</small></div>
        <div className="stat-card"><span>Morts</span><strong>{formatNumber(snapshot.stats.deaths)}</strong><small>cumulées</small></div>
        <div className="stat-card"><span>Technologies</span><strong>{maxTech} / {TECHS.length}</strong><small>maximum</small></div>
      </div>
      {history.length < 2 ? <EmptyState icon="chart" title="Les séries commencent">Avancez la simulation pour enregistrer les premières mesures long terme.</EmptyState> : (
        <>
          <Panel title="Population" icon="users"><LineChart title="Individus vivants" data={history} dataKey="population" color="#75c9b7" /></Panel>
          <Panel title="Naissances et mortalité" icon="heart" defaultOpen={false}>
            <LineChart title="Naissances cumulées" data={history} dataKey="births" color="#8fc47d" />
            <LineChart title="Morts cumulées" data={history} dataKey="deaths" color="#df7b6d" />
          </Panel>
          <Panel title="Ressources du territoire" icon="map">
            <ResourceChart data={history} />
          </Panel>
          <Panel title="Conflits" icon="bolt" defaultOpen={false}>
            <LineChart title="Attaques et pillages cumulés" data={history} dataKey="conflicts" color="#ef6a67" />
            <p className="chart-footnote">{formatNumber(snapshot.stats.trades)} échanges et {formatNumber(snapshot.stats.constructions)} constructions achévées sont également enregistrés.</p>
          </Panel>
          <Panel title="Niveau technologique" icon="chart" defaultOpen={false}>
            <LineChart title="Technologies du peuple le plus avancé" data={history} dataKey="techLevel" color="#b39ddb" />
            <div className="tech-progress-list">
              {snapshot.populations.map((population) => <Meter key={population.id} label={population.name} value={population.unlockedTech.length} max={TECHS.length} text={`${population.unlockedTech.length} / ${TECHS.length}`} color={population.color} />)}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

function LineChart({ title, data, dataKey, color }: { title: string; data: HistoryPoint[]; dataKey: HistoryKey; color: string }) {
  const sampled = sample(data);
  const values = sampled.map((point) => point[dataKey]);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const min = Math.max(0, rawMin - (rawMax - rawMin) * 0.12);
  const max = rawMax === rawMin ? rawMax + 1 : rawMax + (rawMax - rawMin) * 0.12;
  const points = sampled.map((point, index) => ({
    x: 42 + (index / Math.max(1, sampled.length - 1)) * 536,
    y: 12 + (1 - (point[dataKey] - min) / Math.max(0.0001, max - min)) * 92,
  }));
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');
  const area = points.length > 0 ? `${path} L${points[points.length - 1].x},108 L${points[0].x},108 Z` : '';
  const latest = values[values.length - 1] ?? 0;
  return (
    <figure className="line-chart">
      <figcaption><span>{title}</span><strong style={{ color }}>{formatNumber(latest, 1)}</strong></figcaption>
      <svg viewBox="0 0 600 132" role="img" aria-label={`${title} : ${formatNumber(latest, 1)}`}>
        <line x1="42" y1="108" x2="578" y2="108" className="chart-axis" />
        <line x1="42" y1="12" x2="42" y2="108" className="chart-axis" />
        <text x="36" y="16" textAnchor="end" className="chart-label">{formatCompact(rawMax)}</text>
        <text x="36" y="108" textAnchor="end" className="chart-label">{formatCompact(rawMin)}</text>
        {area && <path d={area} fill={color} opacity="0.09" />}
        {path && <path d={path} fill="none" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" />}
        <text x="42" y="126" className="chart-label">An {Math.floor((sampled[0]?.tick ?? 0) / 360) + 1}</text>
        <text x="578" y="126" textAnchor="end" className="chart-label">An {Math.floor((sampled[sampled.length - 1]?.tick ?? 0) / 360) + 1}</text>
      </svg>
    </figure>
  );
}

function ResourceChart({ data }: { data: HistoryPoint[] }) {
  const sampled = sample(data);
  const max = Math.max(1, ...sampled.flatMap((point) => RESOURCE_KEYS.map((key) => point[key])));
  return (
    <figure className="line-chart">
      <figcaption><span>Stocks présents dans les cellules</span></figcaption>
      <svg viewBox="0 0 600 132" role="img" aria-label="Évolution des cinq ressources">
        <line x1="42" y1="108" x2="578" y2="108" className="chart-axis" />
        <line x1="42" y1="12" x2="42" y2="108" className="chart-axis" />
        <text x="36" y="16" textAnchor="end" className="chart-label">{formatCompact(max)}</text>
        <text x="36" y="108" textAnchor="end" className="chart-label">0</text>
        {RESOURCE_KEYS.map((key) => {
          const path = sampled.map((point, index) => {
            const x = 42 + (index / Math.max(1, sampled.length - 1)) * 536;
            const y = 12 + (1 - point[key] / max) * 92;
            return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
          }).join(' ');
          return <path key={key} d={path} fill="none" stroke={RESOURCE_COLORS[key]} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />;
        })}
        <text x="42" y="126" className="chart-label">An {Math.floor((sampled[0]?.tick ?? 0) / 360) + 1}</text>
        <text x="578" y="126" textAnchor="end" className="chart-label">An {Math.floor((sampled[sampled.length - 1]?.tick ?? 0) / 360) + 1}</text>
      </svg>
      <div className="chart-legend">{RESOURCE_KEYS.map((key) => <span key={key}><i style={{ background: RESOURCE_COLORS[key] }} />{RESOURCE_LABELS[key]} <strong>{formatCompact(sampled[sampled.length - 1]?.[key] ?? 0)}</strong></span>)}</div>
    </figure>
  );
}

function sample(data: HistoryPoint[]): HistoryPoint[] {
  if (data.length <= 240) return data;
  const step = Math.ceil(data.length / 240);
  return data.filter((_, index) => index % step === 0 || index === data.length - 1);
}
