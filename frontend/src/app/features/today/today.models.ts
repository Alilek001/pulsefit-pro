import { ClientState } from '../../shared/ring';

/** Respuesta de GET /api/v1/trainer/today (ver backend/app/Services/TrainerInsights.php). */
export interface TodayData {
  summary: TodaySummary;
  attention: AttentionItem[];
  income: Income;
  checkins: CheckinItem[];
  activity: ActivityItem[];
}

export interface TodaySummary {
  activeClients: number;
  trainingToday: number;
  pendingCheckins: number;
  /** % de sesiones planificadas esta semana que se han hecho. null si no había ninguna planificada. */
  weeklyCompliance: number | null;
}

interface AttentionBase {
  clientId: number;
  name: string;
  state: ClientState;
  /** Preparación de 0 a 100 según su último check-in (null si no tiene uno reciente). */
  readiness: number | null;
}

/**
 * Unión discriminada: según `kind`, el aviso trae unos datos u otros.
 * TypeScript sabe qué campos existen dentro de cada `@case`/`if (a.kind === ...)`.
 */
export type AttentionItem =
  | (AttentionBase & { kind: 'inactive'; daysInactive: number | null })
  | (AttentionBase & { kind: 'payment'; amountCents: number; dueOn: string })
  | (AttentionBase & { kind: 'injury'; soreness: number; note: string | null })
  | (AttentionBase & { kind: 'readiness' });

export interface Income {
  collectedCents: number;
  expectedCents: number;
  pendingCount: number;
  overdueCount: number;
  months: { month: string; amountCents: number }[]; // month = "2026-11"
}

export interface CheckinItem {
  id: number;
  clientId: number;
  name: string;
  weightDelta: number | null;
  note: string | null;
  createdAt: string;
}

export interface ActivityItem {
  id: number;
  clientId: number;
  name: string;
  title: string;
  loggedOn: string; // "2026-11-25"
  durationMinutes: number;
  volumeKg: number | null;
}
