import { Component, inject, model, OnInit, signal } from '@angular/core';
import { AppDataSessionService } from '@app/core/data/tasks/app-data-session.service';
import { TaskSyncScheduler } from '@app/core/data/tasks/task-sync.scheduler';
import { TaskRepositoryService } from '@app/core/data/tasks/task.repository';
import { taskErrorMessage } from './task-error-message';
import { TimelineComponent } from './ui/timeline/timeline.component';
import { ScheduleFilter } from './ui/schedule-filter/schedule-filter.component';
import { TaskCategory } from '@app/core/api/models/task-category';
import { TaskCreateModalComponent } from './ui/create-task-modal/task-create-modal.component';

@Component({
  selector: 'app-schedule-page',
  templateUrl: 'schedule.page.html',
  styleUrl: 'schedule.page.scss',
  imports: [TimelineComponent, ScheduleFilter, TaskCreateModalComponent],
})
export class SchedulePage implements OnInit {
  private readonly taskRepositoryService = inject(TaskRepositoryService);
  private readonly appDataSession = inject(AppDataSessionService);
  private readonly autoSync = inject(TaskSyncScheduler);
  readonly automaticReport = this.autoSync.lastReport;
  readonly persistence = this.appDataSession.persistence;

  readonly ready = signal(false);
  readonly busy = signal(false);
  readonly status = signal('');

  activeFilter = signal<TaskCategory | null>(null);
  readonly taskModalOpen = signal(false);

  async ngOnInit(): Promise<void> {
    await this.initialize();
  }

  /**
   * Открывает БД => разрешает локальное отображение => делает GET => запускает scheduler.
   * Даже после ошибки начального GET открытая БД остаётся готовой, scheduler запускается
   * в finally. После ошибки профиля/открытия можно повторить вызов.
   */
  async initialize(): Promise<void> {
    if (this.ready()) return;
    await this.run(async () => {
      await this.appDataSession.openCurrentUser();
      this.ready.set(true);
      try {
        await this.taskRepositoryService.refresh();
      } finally {
        this.autoSync.start();
      }
    }, 'БД открыта, GET выполнен');
  }

  private async run<T>(
    action: () => Promise<T>,
    success: string | ((result: T) => string),
  ): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.status.set('Выполняется…');
    try {
      const result = await action();
      this.status.set(typeof success === 'function' ? success(result) : success);
    } catch (error) {
      console.error(error);
      const message = taskErrorMessage(error);
      this.status.set('Ошибка: ' + message);
    } finally {
      this.busy.set(false);
    }
  }
}
