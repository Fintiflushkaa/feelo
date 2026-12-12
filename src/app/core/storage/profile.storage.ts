import { ProfileDto } from '@api/models/profile-dto';
import type { FeeloDb } from './db';

export interface ProfileRecord {
  id: string;
  profile: ProfileDto;
  pendingName?: string;
}

export class ProfileStore {
  constructor(private readonly db: FeeloDb) {}

  read() {
    return this.db.profiles.get(this.db.userId);
  }

  // Keep the confirmed name and the latest local edit in one atomic record.
  change(update: (current?: ProfileRecord) => ProfileRecord) {
    return this.db.transaction('rw', this.db.profiles, async () => {
      const next = update(await this.read());
      if (next.id !== this.db.userId) throw new Error('Profile session changed');
      await this.db.profiles.put(next);
      return next;
    });
  }
}
