import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideCheck, LucideMessageCircle, LucideRotateCw } from '@lucide/angular';
import { catchError, map, merge, of, startWith, Subject, switchMap } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { TrainerApi } from '../../core/trainer-api';
import { CheckIn } from '../../core/trainer.models';
import { Avatar } from '../../shared/avatar';
import { Ring } from '../../shared/ring';

type Status = 'pending' | 'reviewed' | 'all';
type View = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: CheckIn[] };

const when = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

/** Check-ins semanales de los clientes: cómo duermen, su energía, molestias y peso. */
@Component({
  selector: 'pf-checkins',
  imports: [Avatar, Ring, RouterLink, LucideCheck, LucideMessageCircle, LucideRotateCw],
  templateUrl: './checkins.html',
  styleUrl: './checkins.css',
})
export class CheckIns {
  private readonly api = inject(TrainerApi);
  protected readonly status = signal<Status>('pending');
  private readonly reload$ = new Subject<void>();
  /** Los que el entrenador acaba de marcar: se ven como revisados sin esperar a recargar la lista. */
  protected readonly justReviewed = signal<ReadonlySet<number>>(new Set());
  protected readonly busy = signal<number | null>(null);

  protected readonly view = toSignal(
    merge(toObservable(this.status), this.reload$.pipe(map(() => this.status()))).pipe(
      switchMap((s) => this.api.checkIns(s).pipe(
        map((rows): View => ({ status: 'ready', rows })),
        catchError(() => of<View>({ status: 'error' })),
        startWith<View>({ status: 'loading' }),
      )),
    ),
    { initialValue: { status: 'loading' } as View },
  );

  protected readonly rows = computed(() => {
    const v = this.view();
    return v.status === 'ready' ? v.rows : [];
  });

  protected readonly tabs: { value: Status; label: string }[] = [
    { value: 'pending', label: 'Por revisar' },
    { value: 'reviewed', label: 'Revisados' },
    { value: 'all', label: 'Todos' },
  ];

  protected reload(): void {
    this.justReviewed.set(new Set());
    this.reload$.next();
  }

  protected isReviewed(c: CheckIn): boolean {
    return c.reviewedAt !== null || this.justReviewed().has(c.id);
  }

  protected async review(c: CheckIn): Promise<void> {
    this.busy.set(c.id);
    try {
      await firstValueFrom(this.api.reviewCheckIn(c.id));
      this.justReviewed.update((s) => new Set(s).add(c.id));
    } finally {
      this.busy.set(null);
    }
  }

  protected state(c: CheckIn): 'ok' | 'warn' | 'risk' {
    if (c.soreness >= 7) return 'risk';
    return c.readiness < 50 ? 'warn' : 'ok';
  }

  protected date(iso: string): string {
    return when.format(new Date(iso));
  }

  protected delta(kg: number | null): string {
    if (kg === null) return '';
    if (kg === 0) return '= peso';
    return `${kg > 0 ? '+' : '−'}${Math.abs(kg).toLocaleString('es-ES', { minimumFractionDigits: 1 })} kg`;
  }
}
