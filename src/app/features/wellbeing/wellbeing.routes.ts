import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router, Routes } from '@angular/router';
import { map } from 'rxjs';
import { RhythmRepository, RhythmStart } from '@data/rhythm/rhythm.repository';
import { WellbeingPage } from './wellbeing.page';

const rhythmResolver: ResolveFn<RhythmStart> = () => {
  const router = inject(Router);
  return inject(RhythmRepository)
    .start()
    .pipe(
      map((result) =>
        typeof result.profile.onboardingCompletedAt === 'string'
          ? result
          : new RedirectCommand(router.createUrlTree(['/onboarding'])),
      ),
    );
};

export default [
  { path: '', component: WellbeingPage, resolve: { rhythm: rhythmResolver } },
] satisfies Routes;
