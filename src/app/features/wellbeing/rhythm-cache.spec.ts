import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { API_URL } from '@api/api-url';
import { TokenStorageService } from '@core/auth/token-storage.service';
import { DatabaseSessionService } from '@core/storage/database-session.service';
import { RhythmRecord } from '@core/storage/storage.models';
import rhythmRoutes from './wellbeing.routes';
import { localDate } from './rhythm-chart';
import { WellbeingPage } from './wellbeing.page';

describe('Rhythm cache', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let record: RhythmRecord | undefined;
  const profile = { id: 'alice', name: 'Alice', onboardingCompletedAt: '2026-01-01' };
  const date = localDate(new Date());
  const offline = { status: 0, statusText: 'Offline' };

  beforeEach(async () => {
    record = undefined;
    const db = {
      userId: profile.id,
      rhythm: {
        get: async () => record,
        put: async (value: RhythmRecord) => {
          record = value;
        },
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'rhythm', children: rhythmRoutes },
          { path: 'away', children: [] },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DatabaseSessionService,
          useValue: {
            open: async () => {},
            requireDb: () => db,
            isCurrent: () => true,
          },
        },
      ],
    });
    TestBed.inject(TokenStorageService).setToken(
      'a.' + btoa(JSON.stringify({ exp: 4102444800 })) + '.c',
    );
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    TestBed.inject(TokenStorageService).clear();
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
    return http.expectOne(API_URL + '/circadian?date=' + date);
  }

  it('restores today on offline navigation and refreshes after retry', async () => {
    (await visit(true)).flush([]);
    await harness.navigateByUrl('/away');
    expect(record?.date).toBe(date);
    const request = await visit(false);
    expect(harness.routeNativeElement?.querySelectorAll('.chart')).toHaveLength(5);
    request.error(new ProgressEvent('error'), offline);
    harness.detectChanges();
    const button = harness.routeNativeElement?.querySelector<HTMLButtonElement>('.hint button');
    expect(button).toBeTruthy();
    button?.click();
    http.expectOne(API_URL + '/profile').flush(profile);
    http.expectOne(API_URL + '/circadian?date=' + date).flush([]);
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('.hint button')).toBeNull();
  });

  it('does not display another day while waiting for the server', async () => {
    record = { id: 'latest', date: '2000-01-01', profile, curves: [] };
    const request = await visit(true);
    expect(harness.routeNativeElement?.querySelector('.chart')).toBeNull();
    request.flush([]);
  });

  it('clears the offline profile reference when a new session starts', async () => {
    (await visit(true)).flush([]);
    await harness.navigateByUrl('/away');
    const tokens = TestBed.inject(TokenStorageService);
    expect(tokens.getProfileId()).toBe(profile.id);
    tokens.setToken('b.' + btoa(JSON.stringify({ exp: 4102444800 })) + '.d');
    expect(tokens.getProfileId()).toBeNull();
  });
});
