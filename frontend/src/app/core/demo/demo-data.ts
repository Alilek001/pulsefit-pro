import { User } from '../models';
import { ActivityItem, AttentionItem, CheckinItem, TodayData } from '../../features/today/today.models';
import { ClientRow } from '../../features/clients/clients.models';

/**
 * Datos ficticios de la demo sin servidor.
 * Imita lo que hacen en Laravel DemoTrainerSeeder (generar datos) y TrainerInsights (calcular las pantallas Hoy y Clientes),
 * con fechas relativas a hoy para que la demo siempre parezca reciente.
 */

export const DEMO_PASSWORD = 'demo1234';

interface DemoClient { id: number; name: string; slug: string; fee: number; days: number[]; email?: string; plan?: string }
export interface DemoTrainer { user: User; clients: DemoClient[] }
interface Log { clientId: number; date: Date; title: string; minutes: number; volume: number | null }
interface CheckIn { id: number; clientId: number; at: Date; weight: number; sleep: number; energy: number; soreness: number; note: string | null; reviewed: boolean; reviewedAt: Date | null }
interface Payment { id: number; clientId: number; amount: number; due: Date; paid: Date | null }

const trainer = (id: number, name: string, email: string): User =>
  ({ id, name, email, role: 'trainer', trainer_id: null, weight: null, height: null, goal: null });

export const DEMO_TRAINERS: DemoTrainer[] = [
  { user: trainer(1, 'Marta Ruiz', 'marta@pulsefit.app'), clients: [
    { id: 11, name: 'Lucía Martín', slug: 'lucia', fee: 12000, days: [0, 2, 4] },
    { id: 12, name: 'Pablo Sanz', slug: 'pablo', fee: 7900, days: [1, 3] },
    { id: 13, name: 'Iván Torres', slug: 'ivan', fee: 9900, days: [0, 3, 5] },
    { id: 14, name: 'Carmen Ortega', slug: 'carmen', fee: 12000, days: [1, 3] },
    { id: 15, name: 'Nerea Gil', slug: 'nerea', fee: 7900, days: [0, 2, 4] },
    { id: 16, name: 'Daniel Ferrer', slug: 'daniel', fee: 5900, days: [1, 3, 5] },
    { id: 17, name: 'Sara Llopis', slug: 'sara', fee: 9900, days: [0, 2, 4] },
    { id: 18, name: 'Jorge Navarro', slug: 'jorge', fee: 12000, days: [1, 4] },
  ] },
  { user: trainer(2, 'Javier Soler', 'javier@pulsefit.app'), clients: [
    { id: 21, name: 'Andrea Vidal', slug: 'andrea', fee: 6900, days: [0, 2, 4] },
    { id: 22, name: 'Marcos Peña', slug: 'marcos', fee: 6900, days: [1, 3, 5] },
    { id: 23, name: 'Elena Castro', slug: 'elena', fee: 6900, days: [0, 3] },
    { id: 24, name: 'Rubén Molina', slug: 'ruben', fee: 6900, days: [1, 4] },
  ] },
  { user: trainer(3, 'Laura Pérez', 'laura@pulsefit.app'), clients: [] },
];

// ---------- utilidades de fechas ----------
const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayIndex = (d: Date) => (d.getDay() + 6) % 7; // 0 = lunes

/** Aleatorio con semilla: los mismos datos en cada visita del mismo día. */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- generación (como DemoTrainerSeeder) ----------
function generate(t: DemoTrainer, now: Date) {
  const today = startOfDay(now);
  const logs: Log[] = [];
  const checkIns: CheckIn[] = [];
  const payments: Payment[] = [];
  let checkInId = t.user.id * 1000;
  let paymentId = t.user.id * 10000;

  for (const c of t.clients) {
    const rnd = seeded(c.slug + isoDay(today));
    const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

    for (let d = 28; d >= 1; d--) {
      const date = addDays(today, -d);
      // Los clientes que ilustran un aviso concreto no faltan al azar, para que cada aviso salga siempre
      const steady = ['ivan', 'carmen', 'nerea', 'lucia'].includes(c.slug);
      const skip = (c.slug === 'pablo' && d < 7) || (!steady && int(1, 100) <= 12);
      if (c.days.includes(dayIndex(date)) && !skip) {
        const title = ['Pierna · Fuerza', 'Torso · Hipertrofia', 'Rodaje suave', 'Full body'][int(0, 3)];
        logs.push({ clientId: c.id, date, title, minutes: int(40, 65), volume: title === 'Rodaje suave' ? null : int(55, 120) * 100 });
      }
    }

    let weight = 58 + rnd() * 30;
    const trend = ['ivan', 'sara'].includes(c.slug) ? 0.25 : -0.2;
    for (let w = 3; w >= 0; w--) {
      weight += trend + (int(-2, 2) / 10);
      checkIns.push({ id: ++checkInId, clientId: c.id, at: addDays(now, -(w * 7 + 1)), weight: Math.round(weight * 10) / 10,
        sleep: 7, energy: 7, soreness: 3, note: null, reviewed: w > 0, reviewedAt: w > 0 ? addDays(now, -(w * 7 - 1)) : null });
    }
    const last = checkIns[checkIns.length - 1];
    if (c.slug === 'carmen') Object.assign(last, { soreness: 8, note: 'Me molesta la rodilla derecha al bajar en sentadilla.' });
    if (c.slug === 'nerea') Object.assign(last, { sleep: 4, energy: 4, soreness: 5, at: new Date(now.getTime() - 3 * 3_600_000), note: 'Semana de turnos de noche, he dormido 5 horas.' });
    if (c.slug === 'lucia') Object.assign(last, { sleep: 9, energy: 9, soreness: 2, note: 'Me noto más fuerte en pierna.' });
    if (c.slug === 'sara') Object.assign(last, { note: 'Feliz con el torso, el remo me sigue costando.' });

    const months = ({ daniel: 3, sara: 2, jorge: 1, ruben: 0 } as Record<string, number>)[c.slug] ?? 5;
    for (let i = months; i >= 0; i--) {
      const due = new Date(today.getFullYear(), today.getMonth() - i, 1); // se cobran el día 1
      const paid = addDays(due, int(0, 3));
      const unpaid = i === 0 && c.slug === 'ivan';
      payments.push({ id: ++paymentId, clientId: c.id, amount: c.fee, due, paid: unpaid ? null : (paid > now ? new Date(now.getTime() - 3_600_000) : paid) });
    }
  }
  return { today, logs, checkIns, payments };
}

// ---------- cálculo de "Hoy" (como App\Services\TrainerInsights::today) ----------
const readiness = (c: CheckIn) => Math.round((c.sleep * 0.4 + c.energy * 0.35 + (10 - c.soreness) * 0.25) * 10);

export type Data = ReturnType<typeof generate>;

/** El aviso más urgente de un cliente (mismas reglas que App\\Services\\TrainerInsights::alertFor). */
function alertFor(c: DemoClient, { today, logs, checkIns, payments }: Data): (AttentionItem & { p: number }) | null {
  const latest = checkIns.find((x) => x.clientId === c.id);
  const ready = latest && latest.at >= addDays(today, -2) ? readiness(latest) : null;
  const base = { clientId: c.id, name: c.name, readiness: ready };
  const lastLog = logs.find((l) => l.clientId === c.id);
  const daysInactive = lastLog ? Math.round((today.getTime() - lastLog.date.getTime()) / DAY) : null;
  const late = payments.find((p) => p.clientId === c.id && p.paid === null && p.due < today);
  if (c.days.length && (daysInactive === null || daysInactive >= 5)) return { ...base, state: 'risk', kind: 'inactive', daysInactive, p: 0 };
  if (late) return { ...base, state: 'risk', kind: 'payment', amountCents: late.amount, dueOn: isoDay(late.due), p: 1 };
  if (latest && latest.at >= addDays(today, -7) && latest.soreness >= 7) {
    return { ...base, state: 'warn', kind: 'injury', soreness: latest.soreness, note: latest.note, p: 2 };
  }
  if (ready !== null && ready < 50) return { ...base, state: 'warn', kind: 'readiness', p: 3 };
  return null;
}

/**
 * Los datos de cada entrenador se generan una vez por visita y se guardan en memoria:
 * así lo que se hace en la demo (marcar un check-in, un cobro, añadir un cliente…)
 * se ve en todas las pantallas hasta que se recarga la página.
 */
const CACHE = new Map<number, Data>();
export function analyze(t: DemoTrainer, now: Date = new Date()): Data {
  let data = CACHE.get(t.user.id);
  if (!data) {
    data = generate(t, now);
    const byDate = <T extends { date?: Date; at?: Date }>(a: T, b: T) =>
      ((b.date ?? b.at)!.getTime()) - ((a.date ?? a.at)!.getTime());
    data.logs.sort(byDate);
    data.checkIns.sort(byDate);
    CACHE.set(t.user.id, data);
  }
  return data;
}

/** Pantalla "Clientes" (como TrainerInsights::clients). */
export function demoClients(t: DemoTrainer, search: string, now = new Date()): ClientRow[] {
  const data = analyze(t, now);
  const needle = search.trim().toLowerCase();
  const from = addDays(data.today, -28);
  return [...t.clients]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((c) => !needle || c.name.toLowerCase().includes(needle) || (c.email ?? `${c.slug}@demo.pulsefit.app`).includes(needle))
    .map((c) => {
      const alert = alertFor(c, data);
      const recent = data.logs.filter((l) => l.clientId === c.id && l.date >= from);
      const planned = c.days.length * 4;
      const weights = data.checkIns.filter((x) => x.clientId === c.id);
      const mine = data.payments.filter((p) => p.clientId === c.id);
      const latest = weights[0];
      return {
        id: c.id, name: c.name, email: c.email ?? `${c.slug}@demo.pulsefit.app`,
        planLabel: c.plan ?? PLAN[c.slug] ?? 'Online', monthlyFeeCents: c.fee,
        state: alert?.state ?? 'ok', alert: alert?.kind ?? null,
        readiness: alert?.readiness ?? (latest && latest.at >= addDays(data.today, -2) ? readiness(latest) : null),
        lastWorkoutOn: data.logs.find((l) => l.clientId === c.id) ? isoDay(data.logs.find((l) => l.clientId === c.id)!.date) : null,
        sessionsLast4Weeks: recent.length,
        compliance: planned > 0 ? Math.min(100, Math.round((recent.length / planned) * 100)) : null,
        weightChange: weights.length >= 2 ? Math.round((weights[0].weight - weights[weights.length - 1].weight) * 10) / 10 : null,
        payment: mine.some((p) => p.paid === null && p.due < data.today) ? 'overdue' : mine.some((p) => p.paid === null) ? 'pending' : 'paid',
      };
    });
}

const PLAN: Record<string, string> = { lucia: 'Presencial', ivan: 'Híbrido', carmen: 'Presencial', sara: 'Híbrido', jorge: 'Presencial' };

export function demoToday(t: DemoTrainer, now = new Date()): TodayData {
  const data = analyze(t, now);
  const { today, logs, checkIns, payments } = data;
  const todayIdx = dayIndex(today);
  const monday = addDays(today, -todayIdx);
  const name = (id: number) => t.clients.find((c) => c.id === id)?.name ?? '';
  const overdue = (p: Payment) => p.paid === null && p.due < today;

  // Resumen
  let planned = 0, done = 0;
  for (const c of t.clients) {
    const plannedSoFar = c.days.filter((d) => d <= todayIdx).length;
    const doneWeek = logs.filter((l) => l.clientId === c.id && l.date >= monday).length;
    planned += plannedSoFar;
    done += Math.min(doneWeek, plannedSoFar);
  }
  const pending = checkIns.filter((c) => !c.reviewed && c.at >= addDays(today, -7));

  // Avisos
  const attention = t.clients.map((c) => alertFor(c, data)).filter((a): a is AttentionItem & { p: number } => a !== null);
  attention.sort((a, b) => a.p - b.p || a.name.localeCompare(b.name));

  // Cobros
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const months = Array.from({ length: 6 }, (_, k) => {
    const from = new Date(monthStart.getFullYear(), monthStart.getMonth() - (5 - k), 1);
    const to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
    const amountCents = payments.filter((p) => p.paid && p.paid >= from && p.paid < to).reduce((s, p) => s + p.amount, 0);
    return { month: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}`, amountCents };
  });
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const dueThisMonth = payments.filter((p) => p.due >= monthStart && p.due < nextMonth);

  const checkins: CheckinItem[] = pending.slice(0, 4).map((c) => {
    const prev = checkIns.find((o) => o.clientId === c.clientId && o.id !== c.id && o.at <= c.at);
    return { id: c.id, clientId: c.clientId, name: name(c.clientId), note: c.note, createdAt: c.at.toISOString(),
      weightDelta: prev ? Math.round((c.weight - prev.weight) * 10) / 10 : null };
  });
  const activity: ActivityItem[] = logs.slice(0, 5).map((l, i) => ({
    id: i + 1, clientId: l.clientId, name: name(l.clientId), title: l.title, loggedOn: isoDay(l.date),
    durationMinutes: l.minutes, volumeKg: l.volume,
  }));

  return {
    summary: {
      activeClients: t.clients.length,
      trainingToday: t.clients.filter((c) => c.days.includes(todayIdx)).length,
      pendingCheckins: pending.length,
      weeklyCompliance: planned > 0 ? Math.round((done / planned) * 100) : null,
    },
    attention: attention.slice(0, 6).map(({ p, ...item }) => item as AttentionItem),
    income: {
      collectedCents: months[5].amountCents,
      expectedCents: dueThisMonth.reduce((s, p) => s + p.amount, 0),
      pendingCount: dueThisMonth.filter((p) => p.paid === null && !overdue(p)).length,
      overdueCount: payments.filter(overdue).length,
      months,
    },
    checkins,
    activity,
  };
}
