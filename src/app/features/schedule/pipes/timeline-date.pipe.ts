import { Pipe, type PipeTransform } from '@angular/core';

const russianDay = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/**
 * Подпись календарного дня
 */
@Pipe({ name: 'timelineDate', standalone: true, pure: false })
export class TimelineDatePipe implements PipeTransform {
  transform(value: string | null | undefined, today: Date = new Date()): string {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return '—';
    const day = new Date(`${value}T00:00:00Z`);
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) return '—';
    const label = russianDay.format(day);
    if (!Number.isFinite(today.getTime())) return label;

    const reference = new Date(0);
    reference.setUTCFullYear(today.getFullYear(), today.getMonth(), today.getDate());
    const difference = (day.getTime() - reference.getTime()) / 86_400_000;
    switch (difference) {
      case 0:
        return `Сегодня, ${label}`;
      case 1:
        return `Завтра, ${label}`;
      case 2:
        return `Послезавтра, ${label}`;
      default:
        return label;
    }
  }
}
