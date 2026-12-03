/** Respuestas de la API del entrenador (/api/v1/trainer/...). Mismos nombres que devuelve Laravel. */

export interface CheckIn {
  id: number;
  clientId: number;
  name: string;
  createdAt: string;
  weight: number | null;
  weightDelta: number | null;
  sleep: number;
  energy: number;
  soreness: number;
  readiness: number;
  note: string | null;
  reviewedAt: string | null;
}

export interface Exercise {
  id: number;
  name: string;
  muscleGroup: string;
}

export interface ProgramExercise {
  exerciseId: number;
  name: string;
  muscleGroup: string;
  sets: number;
  reps: number;
  notes: string | null;
}

export interface Assignment {
  clientId: number;
  name: string;
  days: number[];
}

export interface Program {
  id: number;
  name: string;
  goal: string | null;
  description: string | null;
  exercises: ProgramExercise[];
  assignments: Assignment[];
}

/** Lo que se envía al crear o editar un programa. */
export interface ProgramInput {
  name: string;
  goal: string | null;
  description: string | null;
  exercises: { exercise_id: number; sets: number; reps: number; notes: string | null }[];
}

export interface Conversation {
  clientId: number;
  name: string;
  lastMessage: string | null;
  lastFromMe: boolean | null;
  lastAt: string | null;
  unread: number;
}

export interface Message {
  id: number;
  body: string;
  fromMe: boolean;
  createdAt: string;
}

export interface Payment {
  id: number;
  clientId: number;
  name: string;
  amountCents: number;
  dueOn: string;
  paidAt: string | null;
  status: 'paid' | 'pending' | 'overdue';
}

export interface PaymentsMonth {
  data: Payment[];
  meta: {
    month: string;
    expectedCents: number;
    collectedCents: number;
    overdueCount: number;
    missingCount: number;
  };
}

export interface NewClient {
  name: string;
  email: string;
  plan_label: 'Online' | 'Presencial' | 'Híbrido' | null;
  monthly_fee_cents: number | null;
}

export const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
