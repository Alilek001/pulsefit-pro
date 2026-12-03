import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CheckIn, Conversation, Exercise, Message, NewClient, Payment, PaymentsMonth, Program, ProgramInput,
} from './trainer.models';

/**
 * Todas las llamadas a /api/v1/trainer en un solo sitio.
 * Los componentes no saben de URLs: piden datos a este servicio.
 */
@Injectable({ providedIn: 'root' })
export class TrainerApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/v1/trainer`;

  private data<T>(obs: Observable<{ data: T }>): Observable<T> {
    return obs.pipe(map((res) => res.data));
  }

  // Clientes
  addClient(client: NewClient) {
    return this.data(this.http.post<{ data: { id: number; name: string } }>(`${this.base}/clients`, client));
  }
  clientOptions() {
    return this.data(this.http.get<{ data: { id: number; name: string }[] }>(`${this.base}/clients`));
  }

  // Check-ins
  checkIns(status: 'pending' | 'reviewed' | 'all') {
    return this.data(this.http.get<{ data: CheckIn[] }>(`${this.base}/check-ins`, { params: { status } }));
  }
  reviewCheckIn(id: number) {
    return this.http.post(`${this.base}/check-ins/${id}/review`, {});
  }

  // Programas
  exercises() {
    return this.data(this.http.get<{ data: Exercise[] }>(`${this.base}/exercises`));
  }
  programs() {
    return this.data(this.http.get<{ data: Program[] }>(`${this.base}/programs`));
  }
  saveProgram(input: ProgramInput, id?: number) {
    return this.data(id
      ? this.http.put<{ data: Program }>(`${this.base}/programs/${id}`, input)
      : this.http.post<{ data: Program }>(`${this.base}/programs`, input));
  }
  deleteProgram(id: number) {
    return this.http.delete(`${this.base}/programs/${id}`);
  }
  assignProgram(id: number, clientId: number, days: number[]) {
    return this.data(this.http.put<{ data: Program }>(`${this.base}/programs/${id}/assignment`, { client_id: clientId, days }));
  }

  // Mensajes
  conversations() {
    return this.data(this.http.get<{ data: Conversation[] }>(`${this.base}/conversations`));
  }
  messages(clientId: number) {
    return this.data(this.http.get<{ data: Message[] }>(`${this.base}/conversations/${clientId}`));
  }
  send(clientId: number, body: string) {
    return this.data(this.http.post<{ data: Message }>(`${this.base}/conversations/${clientId}`, { body }));
  }

  // Cobros
  payments(month: string) {
    return this.http.get<PaymentsMonth>(`${this.base}/payments`, { params: new HttpParams().set('month', month) });
  }
  generatePayments(month: string) {
    return this.data(this.http.post<{ data: { created: number } }>(`${this.base}/payments/generate`, { month }));
  }
  setPaid(id: number, paid: boolean) {
    const url = `${this.base}/payments/${id}/paid`;
    return this.data(paid ? this.http.post<{ data: Payment }>(url, {}) : this.http.delete<{ data: Payment }>(url));
  }

  // Ajustes
  updateProfile(name: string) {
    return this.data(this.http.put<{ data: { id: number; name: string; email: string } }>(`${this.base}/settings/profile`, { name }));
  }
  updatePassword(current: string, password: string, confirmation: string) {
    return this.http.put(`${this.base}/settings/password`, {
      current_password: current, password, password_confirmation: confirmation,
    });
  }
}
