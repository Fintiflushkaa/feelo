import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { API_URL } from '@api/api-url';
import { TokenStorageService } from '@core/auth/token-storage.service';
import { DatabaseSessionService } from '@core/storage/database-session.service';
import { userDbName } from '@core/storage/db';
import { ProfileRepository } from '@data/profile/profile.repository';
import Dexie from 'dexie';
import { IDBKeyRange, indexedDB } from 'fake-indexeddb';
import rhythmRoutes from './wellbeing.routes';
import { localDate } from './rhythm-chart';
import { WellbeingPage } from './wellbeing.page';

describe('Rhythm cache', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let session: DatabaseSessionService;
  const profile = {
    id: 'alice',
    name: 'Alice',
    onboardingCompletedAt: '2026-01-01',
    planningSettings: { requiredWakeTime: '07:30:00' },
  };
  const date = localDate(new Date());
  const curves = [
    { kind: 'General', points: [{ time: date + 'T09:00:00', energy: 1 }], windows: [] },
  ];
  const offline = { status: 0, statusText: 'Offline' };

  beforeAll(() => {
    Dexie.dependencies = { indexedDB, IDBKeyRange };
  });

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'rhythm', children: rhythmRoutes },
          { path: 'away', children: [] },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(TokenStorageService).setToken(
      'a.' + btoa(JSON.stringify({ exp: 4102444800 })) + '.c',
    );
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(DatabaseSessionService);
    harness = await RouterTestingHarness.create();
  });

  afterEach(async () => {
    session.close();
    TestBed.inject(TokenStorageService).clear();
    await Dexie.delete(userDbName(profile.id));
    http.verify();
  });

  async function visit(online: boolean) {
    const navigation = harness.navigateByUrl('/rhythm', WellbeingPage);
    await vi.waitFor(() => {
      const request = http.expectOne(API_URL + '/profile');
      if (online) request.flush(profile);
      else request.error(new ProgressEvent('error'), offline);
    });
    await navigation;
    http.expectNone(API_URL + '/profile');
    return http.expectOne(API_URL + '/circadian?date=' + date);
  }

  it('restores today on offline navigation and refreshes after retry', async () => {
    (await visit(true)).flush(curves);
    await harness.navigateByUrl('/away');
    const db = session.requireDb();
    expect(await db.rhythm.get('latest')).toEqual({ id: 'latest', date, curves });
    expect((await db.profiles.get(profile.id))?.profile).toEqual(profile);
    const request = await visit(false);
    expect(harness.routeNativeElement?.querySelectorAll('.chart-line')).toHaveLength(1);
    expect(harness.routeNativeElement?.querySelector('.wake-time')?.textContent).toBe('07:30');
    expect(TestBed.inject(ProfileRepository).cached()).toBe(true);
    request.error(new ProgressEvent('error'), offline);
    harness.detectChanges();
    const button = harness.routeNativeElement?.querySelector<HTMLButtonElement>('.hint button');
    expect(button).toBeTruthy();
    button?.click();
    http.expectOne(API_URL + '/profile').flush({
      ...profile,
      planningSettings: { requiredWakeTime: '08:00:00' },
    });
    http.expectOne(API_URL + '/circadian?date=' + date).flush([]);
    await vi.waitFor(() => expect(TestBed.inject(ProfileRepository).loading()).toBe(false));
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('.hint button')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('.wake-time')?.textContent).toBe('08:00');
  });

  it('does not display another day while waiting for the server', async () => {
    await session.open(profile.id);
    await session.requireDb().rhythm.put({ id: 'latest', date: '2000-01-01', curves: [] });
    const request = await visit(true);
    expect(harness.routeNativeElement?.querySelector('.chart')).toBeNull();
    request.flush([]);
  });

  it.each([2, 3])(
    'migrates the version %i cache offline without replacing profile edits',
    async (version) => {
      const previous = new Dexie(userDbName(profile.id));
      previous.version(2).stores({
        tasks: 'id, syncState',
        outbox: '++sequence, [entityType+entityId], state, [entityType+entityId+state]',
        rhythm: 'id',
      });
      const existing = {
        id: profile.id,
        profile: { ...profile, planningSettings: { requiredWakeTime: '06:00:00' } },
        pendingName: 'Анна',
      };
      if (version === 3) {
        previous.version(3).stores({ profiles: 'id' });
        await previous.table('profiles').put(existing);
      }
      await previous.table('rhythm').put({ id: 'latest', date, curves, profile });
      previous.close();

      TestBed.inject(TokenStorageService).rememberProfileId(profile.id);
      const request = await visit(false);
      request.error(new ProgressEvent('error'), offline);
      const db = session.requireDb();
      expect(await db.rhythm.get('latest')).toEqual({ id: 'latest', date, curves });
      expect(await db.profiles.get(profile.id)).toEqual(
        version === 3 ? existing : { id: profile.id, profile },
      );
      expect(harness.routeNativeElement?.querySelector('.wake-time')?.textContent).toBe(
        version === 3 ? '06:00' : '07:30',
      );
      expect(harness.routeNativeElement?.querySelectorAll('.chart-line')).toHaveLength(1);
    },
  );

  it('clears the offline profile reference when a new session starts', async () => {
    (await visit(true)).flush([]);
    await harness.navigateByUrl('/away');
    const tokens = TestBed.inject(TokenStorageService);
    expect(tokens.getProfileId()).toBe(profile.id);
    tokens.setToken('b.' + btoa(JSON.stringify({ exp: 4102444800 })) + '.d');
    expect(tokens.getProfileId()).toBeNull();
  });
});
