import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  LucideClock, LucideMoon, LucidePlus, LucideRotateCw, LucideTriangleAlert, LucideUserPlus, LucideWallet,
} from '@lucide/angular';
import { catchError, map, of, startWith, Subject, switchMap } from 'rxjs';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AddClientDialog } from '../../shared/add-client-dialog';
import { Chart, ChartOption } from '../../shared/chart';
import { CountUp } from '../../shared/count-up';
import { formatEuros, formatNumber } from '../../shared/motion';
import { Ring } from '../../shared/ring';
import { KudosButton } from './kudos-button';
import { ActivityItem, AttentionItem, Income, TodayData } from './today.models';
import { TodayService } from './today.service';

type ViewState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: TodayData };

const AVATAR_TONES = [
  ['#ECE9FF', '#4F35E8'], ['#DDF3E5', '#157A43'], ['#FCEFD6', '#9A5B00'],
  ['#FBE3E0', '#BE3A31'], ['#E2EEF8', '#215C8C'], ['#F1E6F6', '#7A3A93'],
] as const;

const AXIS = { axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false },
  axisLabel: { color: '#575D66', fontFamily: 'Archivo Variable', fontSize: 11 } };

const monthShort = new Intl.DateTimeFormat('es-ES', { month: 'short' });
const dayMonth = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' });

@Component({
  selector: 'pf-today',
  imports: [
    Ring, Chart, CountUp, KudosButton, RouterLink, AddClientDialog,
    LucidePlus, LucideUserPlus, LucideClock, LucideWallet, LucideTriangleAlert, LucideMoon, LucideRotateCw,
  ],
  templateUrl: './today.html',
  styleUrl: './today.css',
})
export class Today {
  private readonly auth = inject(AuthService);
  private readonly service = inject(TodayService);

  /** Cada vez que se emite aquí, se vuelve a pedir la pantalla (botón "Reintentar"). */
  private readonly reload$ = new Subject<void>();

  /**
   * Estado de la pantalla: cargando → listo | error.
   * switchMap cancela la petición anterior si se pulsa "Reintentar" varias veces seguidas.
   */
  protected readonly view = toSignal(
    this.reload$.pipe(
      startWith(undefined),
      switchMap(() =>
        this.service.getToday().pipe(
          map((data): ViewState => ({ status: 'ready', data })),
          catchError(() => of<ViewState>({ status: 'error' })),
          startWith<ViewState>({ status: 'loading' }),
        ),
      ),
    ),
    { initialValue: { status: 'loading' } as ViewState },
  );

  protected readonly data = computed(() => {
    const v = this.view();
    return v.status === 'ready' ? v.data : null;
  });

  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? '');
  protected readonly today = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date())
    .replace(/^./, (c) => c.toUpperCase());
  protected readonly greeting = greetingFor(new Date().getHours());

  protected readonly incomeChart = computed(() => {
    const income = this.data()?.income;
    return income ? incomeOption(income) : null;
  });

  protected readonly euros = (cents: number) => formatEuros(cents / 100);

  reload(): void {
    this.reload$.next();
  }

  protected incomePercent(i: Income): number {
    return i.expectedCents > 0 ? Math.min(100, Math.round((i.collectedCents / i.expectedCents) * 100)) : 0;
  }

  protected pendingNote(i: Income): string {
    if (i.pendingCount === 0 && i.overdueCount === 0) return 'Todo cobrado este mes';
    const parts = [];
    if (i.pendingCount > 0) parts.push(`${i.pendingCount} ${i.pendingCount === 1 ? 'cuota pendiente' : 'cuotas pendientes'}`);
    if (i.overdueCount > 0) parts.push(`${i.overdueCount} ${i.overdueCount === 1 ? 'vencida' : 'vencidas'}`);
    return parts.join(', ');
  }

  /** Texto principal de cada aviso. El backend manda datos; el texto se decide aquí. */
  protected reason(a: AttentionItem): string {
    switch (a.kind) {
      case 'inactive':
        return a.daysInactive === null ? 'Todavía no ha registrado ningún entreno' : `Sin entrenar desde hace ${a.daysInactive} días`;
      case 'payment':
        return `Cuota vencida el ${dayMonth.format(new Date(a.dueOn))}`;
      case 'injury':
        return a.note ?? `Molestias de ${a.soreness} sobre 10 en su check-in`;
      case 'readiness':
        return 'Preparación baja en su último check-in';
    }
  }

  protected tag(a: AttentionItem): string {
    switch (a.kind) {
      case 'inactive': return a.daysInactive === null ? 'Sin actividad' : `${a.daysInactive} días sin actividad`;
      case 'payment': return `Pago pendiente · ${this.euros(a.amountCents)}`;
      case 'injury': return 'Revisar ejercicio';
      case 'readiness': return `Preparación ${a.readiness}`;
    }
  }

  protected action(a: AttentionItem): string {
    return { inactive: 'Escribir', payment: 'Ver cobro', injury: 'Ver check-in', readiness: 'Ajustar sesión' }[a.kind];
  }

  /** Adónde lleva el botón de cada aviso. */
  protected actionLink(a: AttentionItem): string {
    return { inactive: '/mensajes', payment: '/cobros', injury: '/check-ins', readiness: '/programas' }[a.kind];
  }

  protected actionParams(a: AttentionItem): Record<string, number> | null {
    return a.kind === 'inactive' ? { cliente: a.clientId } : null;
  }

  protected tone(clientId: number): readonly [string, string] {
    return AVATAR_TONES[clientId % AVATAR_TONES.length];
  }

  protected initials(name: string): string {
    return name.split(' ').map((p) => p[0]).join('').slice(0, 2);
  }

  protected formatDelta(kg: number | null): string {
    if (kg === null) return '';
    if (kg === 0) return '= 0 kg';
    const abs = Math.abs(kg).toLocaleString('es-ES', { minimumFractionDigits: 1 });
    return `${kg > 0 ? '+' : '−'}${abs} kg`;
  }

  protected when(isoDate: string): string {
    const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(isoDate))) / 86_400_000);
    if (days <= 0) return 'Hoy';
    if (days === 1) return 'Ayer';
    return `Hace ${days} días`;
  }

  protected stats(a: ActivityItem): { label: string; value: string }[] {
    const stats = [{ label: 'Duración', value: `${a.durationMinutes} min` }];
    if (a.volumeKg !== null) stats.push({ label: 'Volumen', value: `${formatNumber(a.volumeKg)} kg` });
    return stats;
  }
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function greetingFor(hour: number): string {
  if (hour < 14) return 'Buenos días';
  if (hour < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

function incomeOption(i: Income): ChartOption {
  const last = i.months.length - 1;
  return {
    grid: { left: 0, right: 0, top: 10, bottom: 22 },
    tooltip: { trigger: 'axis', valueFormatter: (v: unknown) => formatEuros(Number(v)) },
    xAxis: { type: 'category', data: i.months.map((m) => monthShort.format(new Date(`${m.month}-01T12:00:00`))), ...AXIS },
    yAxis: { type: 'value', show: false },
    series: [{
      type: 'bar', barWidth: '52%',
      data: i.months.map((m, idx) => ({
        value: m.amountCents / 100,
        itemStyle: { color: idx === last ? '#4F35E8' : '#D9D3FF', borderRadius: 6 },
      })),
    }],
  };
}
