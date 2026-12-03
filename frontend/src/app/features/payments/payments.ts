import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { LucideChevronLeft, LucideChevronRight, LucideFilePlus, LucideRotateCw } from '@lucide/angular';
import { catchError, firstValueFrom, map, merge, of, startWith, Subject, switchMap } from 'rxjs';
import { TrainerApi } from '../../core/trainer-api';
import { Payment, PaymentsMonth } from '../../core/trainer.models';
import { Avatar } from '../../shared/avatar';
import { formatEuros } from '../../shared/motion';

type View = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: PaymentsMonth };

const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });

const toKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/**
 * Cobros del mes. PulseFit Pro no mueve dinero: el entrenador cobra como siempre
 * (Bizum, transferencia, efectivo) y aquí marca qué cuotas están pagadas.
 */
@Component({
  selector: 'pf-payments',
  imports: [Avatar, LucideChevronLeft, LucideChevronRight, LucideFilePlus, LucideRotateCw],
  templateUrl: './payments.html',
  styleUrl: './payments.css',
})
export class Payments {
  private readonly api = inject(TrainerApi);
  protected readonly month = signal(toKey(new Date()));
  private readonly reload$ = new Subject<void>();
  protected readonly busy = signal<number | 'generate' | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly view = toSignal(
    merge(toObservable(this.month), this.reload$.pipe(map(() => this.month()))).pipe(
      switchMap((m) => this.api.payments(m).pipe(
        map((data): View => ({ status: 'ready', data })),
        catchError(() => of<View>({ status: 'error' })),
        startWith<View>({ status: 'loading' }),
      )),
    ),
    { initialValue: { status: 'loading' } as View },
  );

  protected readonly label = computed(() => {
    const [y, m] = this.month().split('-').map(Number);
    const text = monthName.format(new Date(y, m - 1, 1));
    return text.charAt(0).toUpperCase() + text.slice(1);
  });
  protected readonly isCurrent = computed(() => this.month() === toKey(new Date()));

  protected shift(delta: number): void {
    const [y, m] = this.month().split('-').map(Number);
    this.month.set(toKey(new Date(y, m - 1 + delta, 1)));
    this.error.set(null);
  }

  protected async toggle(p: Payment): Promise<void> {
    this.busy.set(p.id);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.setPaid(p.id, p.status !== 'paid'));
      this.reload$.next();
    } catch {
      this.error.set('No se ha podido actualizar el cobro.');
    } finally {
      this.busy.set(null);
    }
  }

  protected async generate(): Promise<void> {
    this.busy.set('generate');
    this.error.set(null);
    try {
      await firstValueFrom(this.api.generatePayments(this.month()));
      this.reload$.next();
    } catch {
      this.error.set('No se han podido crear los recibos.');
    } finally {
      this.busy.set(null);
    }
  }

  protected reload(): void {
    this.reload$.next();
  }

  protected euros(cents: number): string {
    return formatEuros(cents / 100);
  }

  protected percent(d: PaymentsMonth): number {
    return d.meta.expectedCents > 0 ? Math.round((d.meta.collectedCents / d.meta.expectedCents) * 100) : 0;
  }

  protected date(iso: string): string {
    return shortDate.format(new Date(iso.length === 10 ? `${iso}T12:00:00` : iso));
  }

  protected statusText(p: Payment): string {
    return { paid: 'Pagada', pending: 'Pendiente', overdue: 'Vencida' }[p.status];
  }
}
