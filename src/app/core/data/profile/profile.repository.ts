import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { firstValueFrom, fromEvent, timer } from 'rxjs';
import { ProfileService } from '@api/services/profile.service';
import type { ProfileDto } from '@api/models/profile-dto';
import { TokenStorageService } from '@core/auth/token-storage.service';
import { DatabaseSessionService } from '@core/storage/database-session.service';
import { ProfileRecord, ProfileStore } from '@core/storage/profile.storage';
import { userDbName } from '@core/storage/db';
import Dexie from 'dexie';

function isTemporary(error: unknown) {
  return (
    error instanceof HttpErrorResponse &&
    (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500)
  );
}

@Injectable({ providedIn: 'root' })
export class ProfileRepository {
  private readonly api = inject(ProfileService);
  private readonly tokens = inject(TokenStorageService);
  private readonly session = inject(DatabaseSessionService);
  private readonly router = inject(Router);
  private readonly record = signal<ProfileRecord | null>(null);
  private owner: string | null = null;
  private store?: ProfileStore;

  readonly profile = computed(() => {
    const row = this.record();
    return row ? { ...row.profile, name: row.pendingName ?? row.profile.name } : null;
  });
  readonly queued = computed(() => !!this.record()?.pendingName);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly cached = signal(false);
  readonly error = signal('');

  constructor() {
    fromEvent(window, 'online')
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.current() && (this.cached() || this.queued())) void this.load();
      });
    timer(60_000, 60_000)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.current() && this.queued() && !this.loading() && navigator.onLine)
          void this.sync();
      });
    fromEvent<StorageEvent>(window, 'storage')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if ((event.key === 'token' || event.key === null) && !this.current()) this.reset();
      });
  }

  private current(token = this.owner) {
    return !!token && token === this.owner && token === this.tokens.getToken();
  }

  private reset() {
    this.owner = null;
    this.record.set(null);
    this.session.close();
    this.store = undefined;
    this.cached.set(false);
    this.error.set('');
    this.loading.set(false);
    this.saving.set(false);
    this.deleting.set(false);
  }

  async load() {
    const token = this.tokens.getToken();
    if (this.owner && this.owner !== token) this.reset();
    if (!token || this.loading() || this.saving() || this.deleting()) return this.profile();
    this.owner = token;
    this.loading.set(true);
    this.error.set('');
    try {
      let remote: ProfileDto | undefined;
      try {
        if (navigator.onLine || !this.tokens.getProfileId()) {
          remote = await firstValueFrom(this.api.get());
        }
      } catch (error) {
        if (!isTemporary(error)) throw error;
      }
      if (!this.current(token)) return null;
      const id = remote ? remote.id : this.tokens.getProfileId();
      if (!id) throw new Error('Missing profile');
      if (remote) this.tokens.rememberProfileId(id);
      const row = await this.readOrCache(id, token, remote);
      if (!this.current(token)) return null;
      if (!row) throw new Error('No cached profile');
      this.record.set(row);
      this.cached.set(!remote);
      if (remote && row.pendingName) void this.sync();
      return this.profile();
    } catch {
      if (this.current(token)) this.error.set('Не удалось загрузить профиль. Попробуйте ещё раз.');
      return null;
    } finally {
      if (this.owner === token) this.loading.set(false);
    }
  }

  private async readOrCache(id: string, token: string, remote?: ProfileDto) {
    const previous = this.record();
    const memory = previous?.id === id ? previous : null;
    try {
      await this.session.open(id);
      if (!this.current(token)) return null;
      this.store = new ProfileStore(this.session.requireDb());
      if (!remote) return (await this.store.read()) ?? memory;
      return await this.store.change((old) => ({
        id,
        profile: remote,
        pendingName: old?.pendingName,
      }));
    } catch {
      if (this.current(token)) this.store = undefined;
      return remote ? { id, profile: remote, pendingName: memory?.pendingName } : memory;
    }
  }

  async rename(value: string) {
    const name = value.trim();
    const row = this.record();
    const token = this.owner;
    if (!row || !name || !this.current() || this.saving() || this.deleting() || this.loading())
      return;
    this.error.set('');
    this.saving.set(true);
    try {
      const saved = this.store
        ? await this.store.change((old) => ({ ...(old ?? row), pendingName: name }))
        : { ...row, pendingName: name };
      if (!this.current(token)) return;
      this.record.set(saved);
    } catch {
      if (this.current(token))
        this.error.set('Не удалось сохранить имя на устройстве. Проверьте свободное место.');
      return;
    } finally {
      if (this.owner === token) this.saving.set(false);
    }
    await this.sync();
  }

  private async sync() {
    const row = this.record();
    const name = row?.pendingName;
    const token = this.owner;
    if (!row || !name || !this.current() || this.saving() || this.deleting()) return;
    if (!navigator.onLine && this.store) return;
    this.saving.set(true);
    this.error.set('');
    try {
      // Another tab may already have sent or replaced the queued edit.
      if (this.store) {
        const latest = await this.store.read();
        if (!this.current(token)) return;
        if (!latest || latest.pendingName !== name) {
          this.record.set(latest ?? null);
          return;
        }
      }
      let profile = row.profile;
      try {
        const result = await firstValueFrom(this.api.update(name));
        if (!this.current(token)) return;
        profile = { ...profile, name: result?.name ?? name };
        this.cached.set(false);
      } catch (error) {
        if (!this.current(token)) return;
        if (isTemporary(error) && this.store) return;
        this.error.set(
          isTemporary(error)
            ? 'Нет связи и локальное хранилище недоступно. Попробуйте ещё раз.'
            : 'Сервер отклонил изменение имени. Проверьте имя и повторите попытку.',
        );
      }
      if (!this.current(token)) return;
      const confirmed = { id: row.id, profile };
      const saved = this.store
        ? await this.store.change((old) => (old && old.pendingName !== name ? old : confirmed))
        : confirmed;
      if (this.current(token)) this.record.set(saved);
    } catch {
      if (this.current(token)) this.error.set('Не удалось обновить кеш профиля.');
    } finally {
      if (this.owner === token) this.saving.set(false);
    }
  }

  async deleteAccount() {
    const token = this.owner;
    const id = this.record()?.id;
    if (!id || !this.current() || this.deleting() || this.saving() || this.loading()) return;
    if (!navigator.onLine) {
      this.error.set('Для удаления аккаунта подключитесь к интернету.');
      return;
    }
    this.deleting.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.delete());
      if (!this.current(token)) return;
      this.logout();
      await Dexie.delete(userDbName(id)).catch(() =>
        console.warn('Не удалось очистить кеш аккаунта'),
      );
    } catch {
      if (this.current(token))
        this.error.set('Не удалось удалить аккаунт. Проверьте соединение и повторите попытку.');
    } finally {
      if (this.owner === token) this.deleting.set(false);
    }
  }

  logout() {
    this.reset();
    this.tokens.clear();
    void this.router.navigateByUrl('/auth', { replaceUrl: true });
  }
}
