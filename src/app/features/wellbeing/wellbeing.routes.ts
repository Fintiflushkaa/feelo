import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { onboardingGuard } from '@core/onboarding/onboarding.guard';
import { RhythmRepository } from '@data/rhythm/rhythm.repository';
import { WellbeingPage } from './wellbeing.page';

export default [
  {
    path: '',
    component: WellbeingPage,
    canActivate: [onboardingGuard],
    resolve: { rhythm: () => inject(RhythmRepository).read() },
  },
] satisfies Routes;
