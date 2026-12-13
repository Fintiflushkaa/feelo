export function parseTime(value: string | null | undefined): Date | null {
  if (!value || !value.includes('T') || value.startsWith('0001-01-01')) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function clockTime(value: Date): string {
  return `${value.getHours()}:${String(value.getMinutes()).padStart(2, '0')}`;
}
