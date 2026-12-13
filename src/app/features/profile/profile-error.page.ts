import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ProfileRepository } from '@data/profile/profile.repository';

@Component({
  selector: 'app-profile-error-page',
  template: `
    <main>
      @if (loading()) {
        <p role="status">Загрузка профиля…</p>
      } @else {
        <p role="alert">Не удалось загрузить профиль. Попробуйте ещё раз.</p>
      }
      <button type="button" [disabled]="loading()" (click)="retry()">Повторить</button>
    </main>
  `,
  styles: `
    main {
      display: grid;
      place-content: center;
      justify-items: center;
      min-height: 100dvh;
      padding: 24px;
      text-align: center;
    }

    button {
      padding: 9px 18px;
      border: 0;
      border-radius: 18px;
      background: #506656;
      color: white;
      font: inherit;
      cursor: pointer;
    }
  `,
})
export class ProfileErrorPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly loading = inject(ProfileRepository).loading;

  retry() {
    const url = this.route.snapshot.queryParamMap.get('returnUrl') || '/home';
    void this.router.navigateByUrl(url, { replaceUrl: true });
  }
}
