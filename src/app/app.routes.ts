import { Routes } from '@angular/router';

import { AppShellComponent } from '@shared/layout/app-shell/app-shell.component';
import { AuthPage } from './features/auth/auth.page';
import { authGuard } from './core/auth/auth.guard';
import { onboardingGuard } from './core/onboarding/onboarding.guard';

export const routes: Routes = [
  {
    //TODO: смотрим лейауты по актуальному дизайну
    path: '',
    component: AppShellComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'home',
      },
      {
        path: 'home',
        canActivate: [authGuard, onboardingGuard],
        loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
        title: 'Feelo · Главная',
      },
      {
        path: 'schedule',
        canActivate: [authGuard, onboardingGuard],
        loadComponent: () =>
          import('./features/schedule/schedule.page').then((m) => m.SchedulePage),
        title: 'Feelo · Расписание',
      },
      {
        path: 'wellbeing',
        canActivate: [authGuard, onboardingGuard],
        loadComponent: () =>
          import('./features/wellbeing/wellbeing.page').then((m) => m.WellbeingPage),
        title: 'Feelo · Состояние',
      },
      {
        path: 'statistics',
        canActivate: [authGuard, onboardingGuard],
        loadComponent: () =>
          import('./features/statistics/statistics.page').then((m) => m.StatisticsPage),
        title: 'Feelo · Статистика',
      },
      {
        path: 'profile',
        canActivate: [authGuard, onboardingGuard],
        loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
        title: 'Feelo · Профиль',
      },
      {
        path: 'settings',
        canActivate: [authGuard, onboardingGuard],
        loadComponent: () =>
          import('./features/settings/settings.page').then((m) => m.SettingsPage),
        title: 'Feelo · Настройки',
      },
    ],
  },
  {
    path: 'auth',
    component: AuthPage,
    title: 'Feelo · Вход',
  },
  {
    path: 'profile-error',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/profile/profile-error.page').then((m) => m.ProfileErrorPage),
    title: 'Feelo · Ошибка загрузки профиля',
  },
  {
    path: 'onboarding',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/onboarding/onboarding.page').then((m) => m.OnboardingPage),
    title: 'Feelo · Онбординг',
  },
  {
    path: '**',
    redirectTo: 'home',
  },
];
