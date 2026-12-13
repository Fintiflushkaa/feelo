import { IDBKeyRange, indexedDB } from 'fake-indexeddb';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { DatabaseSessionService } from '@core/storage/database-session.service';
import { ProfileRepository } from '@data/profile/profile.repository';
import { onboardingGuard } from '@core/onboarding/onboarding.guard';
import { userDbName } from '@core/storage/db';
import Dexie from 'dexie';
import { API_URL } from '../../core/api/api-url';
import { authInterceptor } from '../../core/api/auth.interceptor';
import { TokenStorageService } from '../../core/auth/token-storage.service';
import { ProfilePage } from './profile.page';

describe('ProfilePage', () => {
  let fixture: ComponentFixture<ProfilePage>;
  let http: HttpTestingController;
  const url = API_URL + '/profile';
  const profile = { id: 'alice', name: 'Мария', onboardingCompletedAt: '2026-01-01' };
  const token = 'a.' + btoa(JSON.stringify({ exp: 4102444800 })) + '.c';
  let repo: ProfileRepository;

  beforeAll(() => {
    Dexie.dependencies = { indexedDB, IDBKeyRange };
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        provideRouter([{ path: 'auth', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenStorageService).setToken(token);
    repo = TestBed.inject(ProfileRepository);
    fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    TestBed.inject(DatabaseSessionService).close();
    TestBed.inject(TokenStorageService).clear();
    await Dexie.delete(userDbName(profile.id));
    http.verify();
  });

  async function settled() {
    await vi.waitFor(() => expect(fixture.componentInstance.busy()).toBe(false));
    fixture.detectChanges();
  }

  it('loads and displays the authenticated profile instead of mock data', async () => {
    expect(fixture.nativeElement.textContent).toContain('Загрузка профиля');
    const request = http.expectOne(`${API_URL}/profile`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.has('ngsw-bypass')).toBe(true);
    expect(request.request.headers.get('Authorization')).toBe('Bearer ' + token);
    request.flush(profile);
    await settled();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Мария');
    expect(fixture.nativeElement.textContent).toContain('Описание профиля');
    expect(fixture.nativeElement.textContent).not.toContain('Антон');
    expect(fixture.nativeElement.textContent).not.toContain('Загрузка профиля');
  });

  it('reserves synchronization for Google Calendar and opens support in a new tab', async () => {
    http.expectOne(url).flush(profile);
    await settled();
    const root: HTMLElement = fixture.nativeElement;
    const calendar = Array.from(root.querySelectorAll('button')).find((button) =>
      button.textContent.includes('Google Календарём'),
    );
    expect(calendar?.disabled).toBe(true);
    expect(root.textContent).not.toContain('Синхронизировать профиль');
    const support = root.querySelector<HTMLAnchorElement>('a[target="_blank"]');
    expect(support?.textContent).toContain('Поддержка');
    expect(support?.href).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(support?.relList.contains('noopener')).toBe(true);
  });

  it('keeps the placeholder description when the API does not supply one', async () => {
    http.expectOne(url).flush(profile);
    await settled();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Мария');
    expect(fixture.nativeElement.querySelector('.profile__description').textContent).toBe(
      'Описание профиля',
    );
  });

  it('allows retrying after a failed request', async () => {
    http.expectOne(`${API_URL}/profile`).flush(null, { status: 500, statusText: 'Server error' });
    await settled();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Не удалось загрузить профиль',
    );
    fixture.nativeElement.querySelector('.profile__retry').click();
    http.expectOne(url).flush(profile);
    await settled();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Мария');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  async function put() {
    return vi.waitFor(() => http.expectOne({ method: 'PUT', url }));
  }

  it('preserves existing tasks and rhythm data when adding the profile store', async () => {
    const previous = new Dexie(userDbName(profile.id));
    previous.version(2).stores({
      tasks: 'id, syncState',
      outbox: '++sequence, [entityType+entityId], state, [entityType+entityId+state]',
      rhythm: 'id',
    });
    await previous.table('tasks').put({ id: 'local-task' });
    await previous.table('rhythm').put({ id: 'latest' });
    previous.close();
    http.expectOne(url).flush(profile);
    await settled();
    const db = TestBed.inject(DatabaseSessionService).requireDb();
    expect(await db.tasks.get('local-task')).toBeDefined();
    expect(await db.table('rhythm').get('latest')).toBeDefined();
    expect((await db.profiles.get(profile.id))?.profile).toEqual(profile);
  });

  it('uses the user database offline without sending a rename or scheduling deletion', async () => {
    http.expectOne(url).flush(profile);
    await settled();
    const offline = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await repo.rename('Лена');
    expect(repo.queued()).toBe(true);
    await repo.deleteAccount();
    expect(repo.error()).toContain('интернет');
    http.expectNone(url);
    TestBed.inject(DatabaseSessionService).close();
    const restored = TestBed.runInInjectionContext(() => new ProfileRepository());
    expect((await restored.load())?.name).toBe('Лена');
    expect(restored.cached()).toBe(true);
    expect(restored.queued()).toBe(true);
    offline.mockRestore();
  });

  it('edits the name and handles a response without a body', async () => {
    http.expectOne(url).flush(profile);
    await settled();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.profile__link')!.click();
    fixture.detectChanges();
    const input = root.querySelector<HTMLInputElement>('#profile-name')!;
    input.value = '  Анна  ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    const request = await put();
    expect(request.request.body).toEqual({ name: 'Анна' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settled();
    expect(root.querySelector('h1')?.textContent).toBe('Анна');
    expect(repo.queued()).toBe(false);
  });

  it('restores the latest offline edit after reopening and syncs on reconnect', async () => {
    http.expectOne(url).flush(profile);
    await settled();
    for (const name of ['Анна', 'Аня']) {
      const saving = repo.rename(name);
      (await put()).error(new ProgressEvent('error'));
      await saving;
    }
    repo.logout();
    TestBed.inject(TokenStorageService).setToken(token);
    const opening = repo.load();
    http.expectOne(url).flush(profile);
    await opening;
    (await put()).error(new ProgressEvent('error'));
    await settled();
    expect(repo.profile()?.name).toBe('Аня');
    const state = TestBed.inject(Router).routerState.snapshot;
    const guard = TestBed.runInInjectionContext(() => onboardingGuard(state.root, state));
    http.expectOne(url).error(new ProgressEvent('error'));
    expect(await guard).toBe(true);
    expect(repo.cached()).toBe(true);
    window.dispatchEvent(new Event('online'));
    http.expectOne(url).flush(profile);
    const retry = await put();
    expect(retry.request.body).toEqual({ name: 'Аня' });
    retry.flush(null);
    await settled();
    expect(repo.queued()).toBe(false);
    const db = TestBed.inject(DatabaseSessionService).requireDb();
    expect((await db.profiles.get(profile.id))?.profile.name).toBe('Аня');
  });

  it('rolls back a rejected name without retrying it', async () => {
    http.expectOne(url).flush(profile);
    await settled();
    const saving = repo.rename('Анна');
    (await put()).flush(null, { status: 400, statusText: 'Bad Request' });
    await saving;
    expect(repo.queued()).toBe(false);
    expect(repo.profile()?.name).toBe(profile.name);
    expect(repo.error()).toBeTruthy();
  });

  it('does not send an offline edit or display cached data for another account', async () => {
    http.expectOne(url).flush(profile);
    await settled();
    const saving = repo.rename('Анна');
    (await put()).error(new ProgressEvent('error'));
    await saving;
    TestBed.inject(TokenStorageService).setToken(token + '2');
    window.dispatchEvent(new Event('online'));
    http.expectNone(url);
    const loading = repo.load();
    http.expectOne(url).error(new ProgressEvent('error'));
    expect(await loading).toBeNull();
    expect(repo.profile()).toBeNull();
    expect(repo.queued()).toBe(false);
  });

  it('requires confirmation, keeps the account on failure and clears it on success', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http.expectOne(url).flush(profile);
    await settled();
    fixture.nativeElement.querySelector('.profile__link--danger').click();
    fixture.detectChanges();
    http.expectNone(url);
    fixture.nativeElement.querySelector('.profile__confirm').click();
    http.expectOne({ method: 'DELETE', url }).error(new ProgressEvent('error'));
    await settled();
    expect(TestBed.inject(TokenStorageService).getToken()).toBe(token);
    window.dispatchEvent(new Event('online'));
    http.expectNone(url);
    fixture.nativeElement.querySelector('.profile__confirm').click();
    http.expectOne({ method: 'DELETE', url }).flush(null);
    await settled();
    expect(TestBed.inject(TokenStorageService).getToken()).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/auth', { replaceUrl: true });
    expect(await Dexie.exists(userDbName(profile.id))).toBe(false);
  });
});
