import { ClientState } from '../../shared/ring';

/** Respuesta de GET /api/v1/trainer/clients → { data: ClientRow[] } */
export interface ClientRow {
  id: number;
  name: string;
  email: string;
  planLabel: string | null;       // Online, Presencial, Híbrido
  monthlyFeeCents: number | null;
  state: ClientState;             // ok · warn · risk
  alert: 'inactive' | 'payment' | 'injury' | 'readiness' | null;
  readiness: number | null;
  lastWorkoutOn: string | null;   // "2026-11-25"
  sessionsLast4Weeks: number;
  compliance: number | null;      // % de sesiones planificadas hechas en 4 semanas
  weightChange: number | null;    // kg en el último mes
  payment: 'paid' | 'pending' | 'overdue';
}
