import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TaskRepositoryService } from '@core/data/tasks/task.repository';
import type { Task } from '@core/data/tasks/task.model';
import { TaskCategoryPipe } from '../../pipes/task-category.pipe';
import { taskErrorMessage } from '../../task-error-message';
import { calendarMonth, localDateValue, taskCreateInput } from './task-create-form';

let nextModalId = 0;
const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });

/**
 * Модальное создание задачи
 */
@Component({
  selector: 'app-task-create-modal',
  standalone: true,
  imports: [TaskCategoryPipe],
  templateUrl: 'task-create-modal.component.html',
  styleUrl: 'task-create-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskCreateModalComponent {
  readonly open = model(false);
  readonly created = output<Task>();
  readonly id = `task-create-${++nextModalId}`;
  readonly saving = signal(false);
  readonly error = signal('');
  readonly attempted = signal(false);

  readonly name = signal('');
  readonly description = signal('');
  readonly priority = signal<Task['priority'] | null>(null);
  readonly type = signal<Task['type'] | null>(null);
  readonly date = signal(localDateValue(new Date()));
  readonly time = signal('');
  readonly duration = signal('');
  readonly deadline = signal('');
  readonly requiredErrors = computed(() => {
    const show = this.attempted();
    return {
      name: show && !this.name().trim(),
      priority: show && this.priority() === null,
      type: show && this.type() === null,
      date: show && !this.date(),
      duration: show && !this.duration().trim(),
    };
  });
  readonly month = signal(new Date());
  readonly monthLabel = computed(() => monthFormat.format(this.month()));
  readonly days = computed(() => calendarMonth(this.month()));

  readonly priorities = [
    { value: 'High', label: 'Высокий' },
    { value: 'Normal', label: 'Обычный' },
    { value: 'Low', label: 'Низкий' },
  ] as const satisfies ReadonlyArray<{ value: Task['priority']; label: string }>;
  readonly categories = [
    'Physical',
    'Social',
    'Routine',
    'Mental',
  ] as const satisfies readonly Task['type'][];
  readonly weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

  private readonly repository = inject(TaskRepositoryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private backdropPress = false;

  constructor() {
    // После render dialog уже есть в DOM. Не используем [open]: он не делает окно модальным.
    afterRenderEffect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.open() && !dialog.open) {
        untracked(() => {
          if (!this.saving()) this.reset();
        });
        dialog.showModal();
      } else if (!this.open() && dialog.open) {
        dialog.close();
      }
    });
    this.destroyRef.onDestroy(() => {
      const dialog = this.dialog().nativeElement;
      if (dialog.open) dialog.close();
    });
  }

  /** Меняет только видимый месяц; выбранная дата сохраняется, пока пользователь не выберет другую. */
  moveMonth(direction: -1 | 1): void {
    const month = this.month();
    this.month.set(new Date(month.getFullYear(), month.getMonth() + direction, 1, 12));
  }

  /** Во время локальной транзакции пользовательское закрытие блокируется: это не отмена записи. */
  close(): void {
    if (!this.saving()) this.open.set(false);
  }

  onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  onNativeClose(): void {
    // Запоздалый close от предыдущего показа не должен закрыть уже заново открытый dialog.
    if (!this.dialog().nativeElement.open) this.open.set(false);
  }

  onPointerDown(event: PointerEvent): void {
    this.backdropPress = this.isBackdrop(event);
  }

  onClick(event: MouseEvent): void {
    if (this.backdropPress && this.isBackdrop(event)) this.close();
    this.backdropPress = false;
  }

  /**
   * Браузер не вызывает submit невалидной формы, поэтому попытку учитываем и в invalid.
   * Незаполненный список раскрывается синхронно, чтобы браузер мог сфокусировать его radio.
   */
  onInvalid(picker?: HTMLDetailsElement): void {
    if (this.saving() || !this.open()) return;
    this.attempted.set(true);
    this.error.set('');
    if (picker) picker.open = true;
  }

  /**
   * Проверяет ввод и ждёт только атомарного локального сохранения. Повторный submit блокируется.
   * После успеха закрывает окно и отдаёт Task родителю; repository.tasks$ обновит список сам.
   */
  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving() || !this.open()) return;
    this.attempted.set(true);
    this.error.set('');
    let task: Task;
    try {
      const input = taskCreateInput({
        name: this.name(),
        description: this.description(),
        priority: this.priority(),
        type: this.type(),
        date: this.date(),
        time: this.time(),
        duration: this.duration(),
        deadline: this.deadline(),
      });
      this.saving.set(true);
      task = await this.repository.create(input);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.error.set(taskErrorMessage(error));
      return;
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
    if (this.destroyRef.destroyed) return;
    this.open.set(false);
    this.created.emit(task);
  }

  private reset(): void {
    const today = new Date();
    this.name.set('');
    this.description.set('');
    this.priority.set(null);
    this.type.set(null);
    this.date.set(localDateValue(today));
    this.month.set(today);
    this.time.set('');
    this.duration.set('');
    this.deadline.set('');
    this.attempted.set(false);
    this.error.set('');
    this.dialog()
      .nativeElement.querySelectorAll<HTMLDetailsElement>('details.picker')
      .forEach((picker) => {
        picker.open = false;
      });
  }

  private isBackdrop(event: MouseEvent): boolean {
    const dialog = this.dialog().nativeElement;
    if (event.target !== dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  }
}
