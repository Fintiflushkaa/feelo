import Dexie, { type Table } from 'dexie';
import type { OutboxRecord, RhythmRecord, TaskRecord } from './storage.models';
import type { ProfileRecord } from './profile.storage';

const dbSchema = {
  tasks: 'id, syncState',
  outbox: '++sequence, [entityType+entityId], state, [entityType+entityId+state]',
};

export function userDbName(userId: string): string {
  if (!userId || userId.trim().length === 0) {
    throw new Error('Для открытия IndexedDB нужен userId с сервера');
  }

  return `feelo-${userId}`;
}

export class FeeloDb extends Dexie {
  readonly rhythm: Table<RhythmRecord, string>;
  readonly tasks: Table<TaskRecord, string>;
  readonly profiles: Table<ProfileRecord, string>;
  readonly outbox: Table<OutboxRecord, number>;

  constructor(readonly userId: string) {
    super(userDbName(userId), { autoOpen: false });

    this.version(1).stores(dbSchema);
    this.version(2).stores({ rhythm: 'id' });
    this.version(3).stores({ profiles: 'id' });
    this.version(4).upgrade(async (tx) => {
      const rhythm = tx.table<RhythmRecord & { profile?: ProfileRecord['profile'] }>('rhythm');
      const record = await rhythm.get('latest');
      if (!record?.profile) return;
      if (record.profile.id !== userId) {
        await rhythm.delete('latest');
        return;
      }

      // Older versions could have the only offline copy of the profile in the rhythm cache.
      const profiles = tx.table<ProfileRecord>('profiles');
      if (!(await profiles.get(userId))) {
        await profiles.add({ id: userId, profile: record.profile });
      }
      await rhythm.put({ id: 'latest', date: record.date, curves: record.curves });
    });

    this.rhythm = this.table('rhythm');
    this.tasks = this.table('tasks');
    this.profiles = this.table('profiles');
    this.outbox = this.table('outbox');

    this.on('versionchange', () => {
      this.close({ disableAutoOpen: true });
    });

    this.on('blocked', () => {
      console.warn('Открытие или обновление пользовательской БД заблокировано другой вкладкой');
    });
  }
}

export async function openUserDb(userId: string): Promise<FeeloDb> {
  const db = new FeeloDb(userId);

  try {
    await db.open();
    return db;
  } catch (error) {
    db.close({ disableAutoOpen: true });
    throw error;
  }
}
