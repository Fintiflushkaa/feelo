import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TaskRepositoryService } from '@data/tasks/task.repository';
import { Task } from '@data/tasks/task.model';
import { map } from 'rxjs';
import { TaskComponent } from '../task/task.component';
import { TimelineDatePipe } from '../../pipes/timeline-date.pipe';
import { TaskCategory } from '@api/models/index';

@Component({
  selector: 'app-timeline',
  templateUrl: 'timeline.component.html',
  styleUrl: 'timeline.component.scss',
  imports: [TaskComponent, TimelineDatePipe],
})
export class TimelineComponent {
  private readonly taskRepositoryService = inject(TaskRepositoryService);
  readonly activeFilter = input.required<TaskCategory | null>();

  //TODO: добавить скрытие прошедших + выполненных
  private readonly timelineTasks = toSignal(
    this.taskRepositoryService.tasks$.pipe(
      map((tasks) => {
        const groups = new Map<string, Task[]>();

        for (const task of tasks) {
          const group = groups.get(task.date) ?? [];
          group.push(task);
          groups.set(task.date, group);
        }

        return [...groups.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, dayTasks]) => ({
            date,
            tasks: dayTasks.sort((a, b) => startTime(a) - startTime(b) || a.id.localeCompare(b.id)),
          }));
      }),
    ),
    { initialValue: [] },
  );

  readonly filteredTimelineTasks = computed(() => {
    const category = this.activeFilter();
    const days = this.timelineTasks();

    if (category === null) {
      return days;
    }

    return days
      .map((day) => ({
        ...day,
        tasks: day.tasks.filter((task) => task.type === category),
      }))
      .filter((day) => day.tasks.length > 0);
  });
}

function startTime(task: Task): number {
  const time = task.from ? Date.parse(task.from) : NaN;
  return Number.isFinite(time) ? time : Infinity;
}
