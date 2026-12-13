import type { CreateTaskInput, Task } from '@core/data/tasks/task.model';
import { isTaskDate } from '@core/data/tasks/task.mapper';

/** Состояние полей формы: время начала отдельно от DateOnly, длительность вводится текстом. */
export type TaskCreateFormValue = {
  name: string;
  description: string;
  priority: Task['priority'] | null;
  type: Task['type'] | null;
  date: string;
  time: string;
  duration: string;
  deadline: string;
};

/** Местная календарная дата без сдвига через UTC/toISOString(). */
export function localDateValue(value: Date): string {
  return [
    String(value.getFullYear()).padStart(4, '0'),
    String(value.getMonth() + 1).padStart(2, '0'),
    String(value.getDate()).padStart(2, '0'),
  ].join('-');
}

/** Ячейки месяца с понедельника; null занимает пустое место до/после его дней. */
export function calendarMonth(value: Date): ReadonlyArray<{ date: string; day: number } | null> {
  const first = new Date(value.getFullYear(), value.getMonth(), 1, 12);
  const count = new Date(value.getFullYear(), value.getMonth() + 1, 0, 12).getDate();
  const cells: Array<{ date: string; day: number } | null> = Array.from(
    { length: (first.getDay() + 6) % 7 },
    () => null,
  );
  for (let day = 1; day <= count; day++) {
    cells.push({
      day,
      date: localDateValue(new Date(value.getFullYear(), value.getMonth(), day, 12)),
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/**
 * Проверяет локальные поля и готовит ввод repository.create, не HTTP DTO.
 * Пустое время означает from:null и автопланирование. Серверные поля/ID не выдумываются.
 */
export function taskCreateInput(value: TaskCreateFormValue): CreateTaskInput {
  const name = value.name.trim();
  if (!name) throw new Error('Введите название задачи');
  if (value.priority === null) throw new Error('Выберите приоритет задачи');
  if (value.type === null) throw new Error('Выберите тип задачи');
  if (!isTaskDate(value.date)) throw new Error('Выберите корректную дату задачи');

  return {
    name,
    description: value.description.trim() || null,
    priority: value.priority,
    type: value.type,
    date: value.date,
    from: value.time ? localDateTime(`${value.date}T${value.time}`, 'начала') : null,
    duration: taskDuration(value.duration),
    deadline: value.deadline ? localDateTime(value.deadline, 'дедлайна') : null,
  };
}

/**
 * datetime-local → ISO UTC. Не принимает DateOnly, UTC-строки или невозможное местное
 * время (например, пропущенный час при переходе на летнее время).
 */
function localDateTime(value: string, field: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match || !isTaskDate(match[1])) throw new Error(`Укажите корректные дату и время ${field}`);
  const date = new Date(value);
  if (
    !Number.isFinite(date.getTime()) ||
    localDateValue(date) !== match[1] ||
    date.getHours() !== Number(match[2]) ||
    date.getMinutes() !== Number(match[3]) ||
    date.getSeconds() !== Number(match[4] ?? 0)
  ) {
    throw new Error(`Укажите существующее местное время ${field}`);
  }
  return date.toISOString();
}

/** ЧЧ:ММ[:СС] → .NET TimeSpan; 25:00 становится 1.01:00:00, нулевая длительность запрещена. */
function taskDuration(value: string): string {
  const match = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) throw new Error('Укажите длительность в формате ЧЧ:ММ, например 00:30');
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? 0);
  const totalSeconds = hours * 3600 + minutes * 60 + seconds;
  if (!Number.isSafeInteger(totalSeconds) || totalSeconds <= 0) {
    throw new Error('Длительность должна быть больше нуля');
  }
  const days = Math.floor(hours / 24);
  return `${days ? `${days}.` : ''}${String(hours % 24).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
