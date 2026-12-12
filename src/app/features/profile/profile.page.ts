import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProfileRepository } from '@data/profile/profile.repository';

@Component({
  selector: 'app-profile-page',
  imports: [RouterLink],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
})
export class ProfilePage {
  readonly profiles = inject(ProfileRepository);
  readonly profile = this.profiles.profile;
  readonly pending = this.profiles.loading;
  readonly error = this.profiles.error;
  readonly busy = computed(
    () => this.pending() || this.profiles.saving() || this.profiles.deleting(),
  );
  readonly panel = signal<'name' | 'delete' | null>(null);
  readonly draft = signal('');

  constructor() {
    if (!this.profile()) void this.profiles.load();
  }

  edit() {
    this.draft.set(this.profile()?.name ?? '');
    this.panel.set('name');
  }

  async save(event: Event) {
    event.preventDefault();
    if (!this.draft().trim() || this.busy()) return;
    await this.profiles.rename(this.draft());
    if (!this.error()) this.panel.set(null);
  }
}
