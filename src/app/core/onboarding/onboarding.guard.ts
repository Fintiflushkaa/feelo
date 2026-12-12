import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { ProfileService } from '../api/services/profile.service';
import { map } from 'rxjs';

export const onboardingGuard = () => {
  const router = inject(Router);
  return inject(ProfileService)
    .get()
    .pipe(
      map((p) =>
        typeof p.onboardingCompletedAt === 'string' ? true : router.createUrlTree(['/onboarding']),
      ),
    );
};
