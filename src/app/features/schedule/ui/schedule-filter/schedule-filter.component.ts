import { Component, model } from '@angular/core';
import { TaskCategory } from '@app/core/api/models/task-category';

@Component({
  selector: 'app-schedule-filter',
  templateUrl: 'schedule-filter.component.html',
  styleUrl: 'schedule-filter.component.scss',
})
export class ScheduleFilter {
  activeFilter = model.required<TaskCategory | null>();

  select(category: TaskCategory | null): void {
    this.activeFilter.set(category);
  }
}
