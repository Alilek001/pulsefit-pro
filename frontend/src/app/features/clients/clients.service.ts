import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ClientRow } from './clients.models';

@Injectable({ providedIn: 'root' })
export class ClientsService {
  private readonly http = inject(HttpClient);

  list(search = ''): Observable<ClientRow[]> {
    const params = search.trim() ? new HttpParams().set('search', search.trim()) : undefined;
    return this.http
      .get<{ data: ClientRow[] }>(`${environment.apiUrl}/v1/trainer/clients`, { params })
      .pipe(map((res) => res.data));
  }
}
