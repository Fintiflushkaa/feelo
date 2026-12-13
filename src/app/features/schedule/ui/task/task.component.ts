import { Component, inject, input } from '@angular/core';
import { Task } from '@data/tasks/task.model';
import { TaskCategoryPipe } from '../../pipes/task-category.pipe';
import { parseTime, clockTime } from './time-parser';
import { TaskRepositoryService } from '@app/core/data/tasks/task.repository';

@Component({
  selector: 'app-task',
  templateUrl: './task.component.html',
  styleUrl: './task.component.scss',
  imports: [TaskCategoryPipe],
})
export class TaskComponent {
  readonly task = input.required<Task>();

  private readonly taskRepositoryService = inject(TaskRepositoryService);

  async changeCompeteStatus() {
    const isCompleted = !this.task().isCompleted;

    await this.taskRepositoryService.update(this.task().id, {
      isCompleted,
      completedAt: isCompleted ? new Date().toISOString() : null,
    });
  }

  formatTimeRange(from: string | null | undefined, to: string | null | undefined): string {
    const start = parseTime(from);
    const end = parseTime(to);
    if (!start && !end) return 'Время не назначено';
    return `${start ? clockTime(start) : '…'} - ${end ? clockTime(end) : '…'}`;
  }
}
