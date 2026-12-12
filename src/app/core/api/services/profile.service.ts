import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_URL } from '../api-url';
import { ProfileDto } from '../models/profile-dto';

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  get() {
    // The service worker's URL cache is shared across sign-ins.
    return this.http.get<ProfileDto>(`${API_URL}/profile`, {
      headers: { 'ngsw-bypass': 'true' },
      cache: 'no-store',
      timeout: 10000,
    });
  }

  update(name: string) {
    return this.http.put<ProfileDto | void>(`${API_URL}/profile`, { name }, { timeout: 10000 });
  }

  delete() {
    return this.http.delete<void>(`${API_URL}/profile`);
  }
}
