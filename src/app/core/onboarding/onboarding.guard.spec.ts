import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { API_URL } from '@api/api-url';
import { authInterceptor } from '@api/auth.interceptor';
import { routes } from '@app/app.routes';
import { TokenStorageService } from '@core/auth/token-storage.service';

describe('onboardingGuard', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const token = 'a.' + btoa(JSON.stringify({ exp: 4102444800 })) + '.c';
    TestBed.inject(TokenStorageService).setToken(token);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    TestBed.inject(TokenStorageService).clear();
    http.verify();
  });

  function profileRequest() {
    return vi.waitFor(() => http.expectOne({ method: 'GET', url: API_URL + '/profile' }));
  }

  it('shows an error and retries the original URL until the profile loads', async () => {
    const target = '/settings?from=home#account';
    const opening = harness.navigateByUrl(target);
    (await profileRequest()).flush(null, { status: 500, statusText: 'Server error' });
    await opening;
    const page = harness.routeNativeElement!;
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('Не удалось загрузить');
    const retry = page.querySelector('button')!;
    retry.click();
    const request = await profileRequest();
    harness.detectChanges();
    expect(retry.disabled).toBe(true);
    request.error(new ProgressEvent('error'));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(retry.disabled).toBe(false);
    retry.click();
    (await profileRequest()).flush({
      id: 'alice',
      name: 'Мария',
      onboardingCompletedAt: '2026-01-01',
    });
    await harness.fixture.whenStable();
    expect(router.url).toBe(target);
    expect(harness.routeNativeElement?.textContent).toContain('Мария');
  });

  it('still requires onboarding when a retry returns an incomplete profile', async () => {
    const opening = harness.navigateByUrl('/home');
    (await profileRequest()).error(new ProgressEvent('error'));
    await opening;
    harness.routeNativeElement!.querySelector('button')!.click();
    (await profileRequest()).flush({ id: 'alice', name: 'Мария', onboardingCompletedAt: null });
    await harness.fixture.whenStable();
    expect(router.url).toBe('/onboarding');
  });

  it('returns to login when the session expires during the profile request', async () => {
    const opening = router.navigateByUrl('/profile');
    (await profileRequest()).flush(null, { status: 401, statusText: 'Unauthorized' });
    await opening;
    await harness.fixture.whenStable();
    expect(router.url).toBe('/auth');
  });
});
