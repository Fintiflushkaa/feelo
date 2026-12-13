import { inject, Injectable } from '@angular/core';
import { catchError, filter, of, tap } from 'rxjs';
import { CircadianService } from '@api/services/circadian.service';
import { TokenStorageService } from '@core/auth/token-storage.service';
import { DatabaseSessionService } from '@core/storage/database-session.service';
import { RhythmRecord } from '@core/storage/storage.models';

@Injectable({ providedIn: 'root' })
export class RhythmRepository {
  private readonly circadian = inject(CircadianService);
  private readonly session = inject(DatabaseSessionService);
  private readonly tokens = inject(TokenStorageService);

  private currentDb() {
    const db = this.session.requireDb();
    return db.userId === this.tokens.getProfileId() ? db : undefined;
  }

  async read() {
    try {
      const db = this.currentDb();
      if (!db) return;
      const record = await db.rhythm.get('latest');
      if (this.session.isCurrent(db) && db.userId === this.tokens.getProfileId()) return record;
    } catch {
      // IndexedDB may be unavailable in private browsing.
    }
    return undefined;
  }

  refresh(date: string) {
    const token = this.tokens.getToken();
    return this.circadian.get({ date }).pipe(
      catchError(() => of(null)),
      filter(() => token === this.tokens.getToken()),
      tap((curves) => {
        if (token && curves) void this.save({ id: 'latest', date, curves });
      }),
    );
  }

  private async save(record: RhythmRecord) {
    try {
      await this.currentDb()?.rhythm.put(record);
    } catch {
      // A failed cache write must not hide a successful API response.
    }
  }
}
