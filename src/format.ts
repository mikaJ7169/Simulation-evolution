export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value);
}

export function formatTick(tick: number): string {
  return `An ${Math.floor(tick / 360) + 1} · jour ${(tick % 360) + 1}`;
}

export function formatAge(ageDays: number): string {
  const years = ageDays / 360;
  return years < 1 ? `${Math.floor(ageDays)} jours` : `${formatNumber(years, 1)} ans`;
}

export function formatCompact(value: number): string {
  return new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}
