import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ProfileRepository } from '@data/profile/profile.repository';

export const onboardingGuard: CanActivateFn = async (_, state) => {
  const router = inject(Router);
  const profile = await inject(ProfileRepository).load();
  if (!profile) {
    return router.createUrlTree(['/profile-error'], { queryParams: { returnUrl: state.url } });
  }
  return typeof profile.onboardingCompletedAt === 'string' || router.createUrlTree(['/onboarding']);
};
