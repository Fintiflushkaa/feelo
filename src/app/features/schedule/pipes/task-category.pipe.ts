import { Pipe, PipeTransform } from '@angular/core';
import { Task } from '@data/tasks/task.model';

@Pipe({ name: 'taskCategory' })
export class TaskCategoryPipe implements PipeTransform {
  transform(value: Task['type'] | null | undefined): string {
    switch (value) {
      case 'Physical':
        return 'Физическая';
      case 'Social':
        return 'Социальная';
      case 'Mental':
        return 'Умственная';
      case 'Routine':
        return 'Рутинная';
      case null:
      case undefined:
        return 'Без категории';
      default:
        return 'Неизвестная категория';
    }
  }
}
