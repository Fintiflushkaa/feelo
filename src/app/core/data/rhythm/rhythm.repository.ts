import { inject, Injectable } from '@angular/core';
import { catchError, defer, filter, forkJoin, of, switchMap, tap, throwError } from 'rxjs';
import { ProfileDto } from '@api/models/profile-dto';
import { CircadianService } from '@api/services/circadian.service';
import { ProfileService } from '@api/services/profile.service';
import { TokenStorageService } from '@core/auth/token-storage.service';
import { DatabaseSessionService } from '@core/storage/database-session.service';
import { RhythmRecord } from '@core/storage/storage.models';

export interface RhythmStart {
  profile: ProfileDto;
  cached?: RhythmRecord;
  offline: boolean;
}

@Injectable({ providedIn: 'root' })
export class RhythmRepository {
  private readonly profiles = inject(ProfileService);
  private readonly circadian = inject(CircadianService);
  private readonly session = inject(DatabaseSessionService);
  private readonly tokens = inject(TokenStorageService);

  private async database(id: string) {
    await this.session.open(id);
    return this.session.requireDb();
  }

  private async read(id: string) {
    try {
      const db = await this.database(id);
      const record = await db.rhythm.get('latest');
      if (this.session.isCurrent(db) && record?.profile.id === id) return record;
    } catch {
      // IndexedDB may be unavailable in private browsing.
    }
    return undefined;
  }

  start() {
    const token = this.tokens.getToken();
    return this.profiles.get().pipe(
      switchMap(async (profile): Promise<RhythmStart> => {
        if (token !== this.tokens.getToken()) throw new Error('Session changed');
        this.tokens.rememberProfileId(profile.id);
        return { profile, cached: await this.read(profile.id), offline: false };
      }),
      catchError((error) => {
        const id = this.tokens.getProfileId();
        if (
          !id ||
          token !== this.tokens.getToken() ||
          !(error.status === 0 || error.status >= 500)
        ) {
          return throwError(() => error);
        }
        return defer(async (): Promise<RhythmStart> => {
          const cached = await this.read(id);
          if (!cached) throw error;
          return { profile: cached.profile, cached, offline: true };
        });
      }),
      filter(() => token === this.tokens.getToken()),
    );
  }

  refresh(date: string, initial?: RhythmStart) {
    const token = this.tokens.getToken();
    return forkJoin({
      curves: this.circadian.get({ date }).pipe(catchError(() => of(null))),
      profile: initial ? of(initial.profile) : this.profiles.get().pipe(catchError(() => of(null))),
    }).pipe(
      filter(() => token === this.tokens.getToken()),
      tap(({ profile, curves }) => {
        if (token && profile && curves) void this.save({ id: 'latest', date, profile, curves });
      }),
    );
  }

  private async save(record: RhythmRecord) {
    try {
      const db = await this.database(record.profile.id);
      if (this.session.isCurrent(db) && db.userId === record.profile.id) {
        await db.rhythm.put(record);
      }
    } catch {
      // A failed cache write must not hide a successful API response.
    }
  }
}
