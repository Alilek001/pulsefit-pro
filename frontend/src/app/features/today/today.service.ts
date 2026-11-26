import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TodayData } from './today.models';

/** Datos de la pantalla "Hoy". El token lo añade el interceptor, aquí no hay que ponerlo. */
@Injectable({ providedIn: 'root' })
export class TodayService {
  private readonly http = inject(HttpClient);

  getToday(): Observable<TodayData> {
    return this.http.get<TodayData>(`${environment.apiUrl}/v1/trainer/today`);
  }
}
