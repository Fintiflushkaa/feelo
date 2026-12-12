import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { ProfileRepository } from '@data/profile/profile.repository';

export const onboardingGuard = async () => {
  const router = inject(Router);
  const profile = await inject(ProfileRepository).load();
  if (!profile) return false;
  return typeof profile.onboardingCompletedAt === 'string' || router.createUrlTree(['/onboarding']);
};
