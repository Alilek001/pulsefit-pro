import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { LucideRotateCw, LucideSearch, LucideUserPlus } from '@lucide/angular';
import { catchError, debounceTime, distinctUntilChanged, map, of, startWith, Subject, switchMap, merge } from 'rxjs';
import { AddClientDialog } from '../../shared/add-client-dialog';
import { Avatar } from '../../shared/avatar';
import { formatEuros } from '../../shared/motion';
import { ClientState } from '../../shared/ring';
import { ClientRow } from './clients.models';
import { ClientsService } from './clients.service';

type Filter = 'all' | ClientState;
type ViewState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: ClientRow[] };

const ALERT_TEXT: Record<NonNullable<ClientRow['alert']>, string> = {
  inactive: 'Sin entrenar',
  payment: 'Cuota vencida',
  injury: 'Posible lesión',
  readiness: 'Preparación baja',
};

@Component({
  selector: 'pf-clients',
  imports: [Avatar, AddClientDialog, LucideSearch, LucideUserPlus, LucideRotateCw],
  templateUrl: './clients.html',
  styleUrl: './clients.css',
})
export class Clients {
  private readonly service = inject(ClientsService);

  protected readonly search = signal('');
  protected readonly filter = signal<Filter>('all');
  private readonly retry$ = new Subject<void>();

  /**
   * La búsqueda se pide al servidor 300 ms después de dejar de escribir (debounceTime),
   * y solo si el texto ha cambiado (distinctUntilChanged). switchMap descarta la respuesta
   * de una búsqueda vieja si llega una nueva.
   */
  protected readonly view = toSignal(
    merge(
      toObservable(this.search).pipe(debounceTime(300), map((s) => s.trim()), distinctUntilChanged()),
      this.retry$.pipe(map(() => this.search().trim())),
    ).pipe(
      switchMap((term) =>
        this.service.list(term).pipe(
          map((rows): ViewState => ({ status: 'ready', rows })),
          catchError(() => of<ViewState>({ status: 'error' })),
          startWith<ViewState>({ status: 'loading' }),
        ),
      ),
    ),
    { initialValue: { status: 'loading' } as ViewState },
  );

  private readonly rows = computed(() => {
    const v = this.view();
    return v.status === 'ready' ? v.rows : [];
  });

  /** El filtro por estado se hace en el navegador: no hace falta volver a pedir los datos. */
  protected readonly visible = computed(() => {
    const f = this.filter();
    return f === 'all' ? this.rows() : this.rows().filter((r) => r.state === f);
  });

  protected readonly counts = computed(() => {
    const rows = this.rows();
    return {
      all: rows.length,
      risk: rows.filter((r) => r.state === 'risk').length,
      warn: rows.filter((r) => r.state === 'warn').length,
      ok: rows.filter((r) => r.state === 'ok').length,
    };
  });

  protected readonly filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'risk', label: 'Urgente' },
    { value: 'warn', label: 'Vigilar' },
    { value: 'ok', label: 'Al día' },
  ];

  retry(): void {
    this.retry$.next();
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  protected stateText(r: ClientRow): string {
    return r.alert ? ALERT_TEXT[r.alert] : 'Al día';
  }

  protected lastWorkout(r: ClientRow): string {
    if (!r.lastWorkoutOn) return 'Sin entrenos';
    const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(`${r.lastWorkoutOn}T12:00:00`))) / 86_400_000);
    if (days <= 0) return 'Hoy';
    if (days === 1) return 'Ayer';
    return `Hace ${days} días`;
  }

  protected weight(kg: number | null): string {
    if (kg === null) return '—';
    if (kg === 0) return '0 kg';
    return `${kg > 0 ? '+' : '−'}${Math.abs(kg).toLocaleString('es-ES', { minimumFractionDigits: 1 })} kg`;
  }

  protected fee(r: ClientRow): string {
    return r.monthlyFeeCents === null ? '—' : `${formatEuros(r.monthlyFeeCents / 100)}/mes`;
  }

  protected paymentText(r: ClientRow): string {
    return { paid: 'Pagada', pending: 'Pendiente', overdue: 'Vencida' }[r.payment];
  }
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
