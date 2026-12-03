import { CheckIn, Conversation, Exercise, Message, Payment, PaymentsMonth, Program, ProgramInput } from '../trainer.models';
import { analyze, DemoTrainer } from './demo-data';

/**
 * Check-ins, programas, mensajes y cobros de la demo sin servidor.
 * Imita los controladores de Laravel (App\Http\Controllers\Api\V1\Trainer\*) con datos en memoria.
 */

export const DEMO_EXERCISES: Exercise[] = [
  ['Press de Banca', 'Pecho'], ['Aperturas Inclinadas', 'Pecho'], ['Sentadillas', 'Piernas'], ['Prensa de Piernas', 'Piernas'],
  ['Dominadas', 'Espalda'], ['Curl de Bíceps', 'Bíceps'], ['Press Militar', 'Hombros'], ['Elevaciones Laterales', 'Hombros'],
  ['Plancha', 'Core'], ['Crunch Abdominal', 'Core'], ['Carrera Continua', 'Cardio'], ['Cuerda de Saltar', 'Cardio'],
  ['Curl de Martillo', 'Brazos'], ['Fondos en Paralelas', 'Brazos'],
].map(([name, muscleGroup], i) => ({ id: i + 1, name, muscleGroup }))
  .sort((a, b) => a.muscleGroup.localeCompare(b.muscleGroup) || a.name.localeCompare(b.name));

const ex = (name: string) => DEMO_EXERCISES.find((e) => e.name === name)!;

interface StoredProgram { id: number; name: string; goal: string | null; description: string | null;
  exercises: { exerciseId: number; sets: number; reps: number; notes: string | null }[] }
interface PlanItem { clientId: number; programId: number; day: number }
interface StoredMessage { id: number; clientId: number; fromMe: boolean; body: string; at: Date; read: boolean }

interface Tools { programs: StoredProgram[]; plan: PlanItem[]; messages: StoredMessage[]; nextId: number }
const TOOLS = new Map<number, Tools>();

/** Mismos programas y conversaciones que DemoTrainerSeeder. */
const SEED: Record<string, { programs: [string, string, [string, number, number, string | null][], string[]][];
  messages: Record<string, ['c' | 't', string, number][]> }> = {
  'marta@pulsefit.app': {
    programs: [
      ['Fuerza base', 'Fuerza', [['Sentadillas', 5, 5, 'Descanso 3 min'], ['Press de Banca', 5, 5, null], ['Dominadas', 4, 6, 'Con lastre si pasa de 8'], ['Plancha', 3, 40, 'Segundos']], ['lucia', 'carmen', 'jorge']],
      ['Hipertrofia torso-pierna', 'Ganar músculo', [['Press de Banca', 4, 10, null], ['Prensa de Piernas', 4, 12, null], ['Press Militar', 3, 10, null], ['Curl de Bíceps', 3, 12, null], ['Elevaciones Laterales', 3, 15, 'Controlando la bajada']], ['ivan', 'sara']],
      ['Recomposición online', 'Perder grasa', [['Sentadillas', 3, 15, null], ['Dominadas', 3, 8, 'Con goma si hace falta'], ['Cuerda de Saltar', 5, 1, 'Series de 1 minuto'], ['Crunch Abdominal', 3, 20, null]], ['pablo', 'nerea', 'daniel']],
    ],
    messages: {
      carmen: [['c', 'Me molesta la rodilla derecha al bajar en sentadilla, ¿hago la sesión igual?', 20], ['t', 'Hoy cambia la sentadilla por prensa con poco rango y me cuentas cómo va.', 18], ['c', 'Vale, con la prensa no me ha dolido 👍', 2]],
      lucia: [['t', '¡Buen check-in, Lucía! Esta semana subimos 2,5 kg en sentadilla.', 30], ['c', '¡Genial! Gracias Marta', 29]],
      pablo: [['t', 'Hola Pablo, llevo unos días sin verte entrenar. ¿Todo bien?', 50]],
      nerea: [['c', 'Esta semana tengo turnos de noche, igual no llego a las tres sesiones.', 6]],
    },
  },
  'javier@pulsefit.app': {
    programs: [['Online 3 días', 'Salud general', [['Sentadillas', 3, 12, null], ['Press de Banca', 3, 10, null], ['Carrera Continua', 1, 30, 'Minutos a ritmo suave']], ['andrea', 'marcos', 'elena', 'ruben']]],
    messages: {},
  },
};

function tools(t: DemoTrainer): Tools {
  let s = TOOLS.get(t.user.id);
  if (s) return s;
  const now = Date.now();
  s = { programs: [], plan: [], messages: [], nextId: t.user.id * 100_000 };
  const seed = SEED[t.user.email] ?? { programs: [], messages: {} };
  for (const [name, goal, exercises, slugs] of seed.programs) {
    const program: StoredProgram = { id: ++s.nextId, name, goal, description: null,
      exercises: exercises.map(([n, sets, reps, notes]) => ({ exerciseId: ex(n).id, sets, reps, notes })) };
    s.programs.push(program);
    for (const slug of slugs) {
      const c = t.clients.find((x) => x.slug === slug);
      if (c) c.days.forEach((day) => s!.plan.push({ clientId: c.id, programId: program.id, day }));
    }
  }
  for (const [slug, thread] of Object.entries(seed.messages)) {
    const c = t.clients.find((x) => x.slug === slug);
    if (!c) continue;
    for (const [who, body, hours] of thread) {
      s.messages.push({ id: ++s.nextId, clientId: c.id, fromMe: who === 't', body, at: new Date(now - hours * 3_600_000), read: who === 't' || hours > 24 });
    }
  }
  TOOLS.set(t.user.id, s);
  return s;
}

const iso = (d: Date) => d.toISOString();
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const startToday = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };

// ---------- Clientes ----------
export function demoAddClient(t: DemoTrainer, body: { name: string; email: string; plan_label: string | null; monthly_fee_cents: number | null }) {
  const email = body.email.trim().toLowerCase();
  const taken = t.clients.some((c) => (c.email ?? `${c.slug}@demo.pulsefit.app`) === email) || email.endsWith('@pulsefit.app');
  if (taken) return { error: { message: 'El email ya existe', errors: { email: ['Ya hay una cuenta con ese email.'] } } };
  const s = tools(t);
  const client = { id: ++s.nextId, name: body.name.trim(), slug: `nuevo-${s.nextId}`, email, plan: body.plan_label ?? undefined,
    fee: body.monthly_fee_cents ?? 0, days: [] as number[] };
  t.clients.push(client);
  return { data: { id: client.id, name: client.name, email, planLabel: client.plan ?? null, monthlyFeeCents: body.monthly_fee_cents } };
}

// ---------- Check-ins ----------
export function demoCheckIns(t: DemoTrainer, status: string): CheckIn[] {
  const { checkIns } = analyze(t);
  const name = (id: number) => t.clients.find((c) => c.id === id)?.name ?? '';
  return checkIns
    .filter((c) => status === 'all' || (status === 'reviewed' ? c.reviewed : !c.reviewed))
    .map((c) => {
      const prev = checkIns.find((o) => o.clientId === c.clientId && o.at < c.at);
      return {
        id: c.id, clientId: c.clientId, name: name(c.clientId), createdAt: iso(c.at), weight: c.weight,
        weightDelta: prev ? Math.round((c.weight - prev.weight) * 10) / 10 : null,
        sleep: c.sleep, energy: c.energy, soreness: c.soreness,
        readiness: Math.round((c.sleep * 0.4 + c.energy * 0.35 + (10 - c.soreness) * 0.25) * 10),
        note: c.note, reviewedAt: c.reviewedAt ? iso(c.reviewedAt) : null,
      };
    });
}

export function demoReview(t: DemoTrainer, id: number): boolean {
  const c = analyze(t).checkIns.find((x) => x.id === id);
  if (!c) return false;
  c.reviewed = true;
  c.reviewedAt ??= new Date();
  return true;
}

// ---------- Programas ----------
function present(t: DemoTrainer, p: StoredProgram): Program {
  const s = tools(t);
  const byClient = new Map<number, number[]>();
  for (const i of s.plan.filter((x) => x.programId === p.id)) byClient.set(i.clientId, [...(byClient.get(i.clientId) ?? []), i.day]);
  return {
    id: p.id, name: p.name, goal: p.goal, description: p.description,
    exercises: p.exercises.map((e) => { const x = DEMO_EXERCISES.find((d) => d.id === e.exerciseId)!; return { ...e, name: x.name, muscleGroup: x.muscleGroup }; }),
    assignments: [...byClient.entries()]
      .map(([clientId, days]) => ({ clientId, name: t.clients.find((c) => c.id === clientId)?.name ?? '', days: days.sort() }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export const demoPrograms = (t: DemoTrainer): Program[] =>
  [...tools(t).programs].sort((a, b) => a.name.localeCompare(b.name)).map((p) => present(t, p));

export function demoSaveProgram(t: DemoTrainer, input: ProgramInput, id?: number): Program | null {
  const s = tools(t);
  if (!input.name?.trim() || !input.exercises?.length) return null;
  const exercises = input.exercises.map((e) => ({ exerciseId: e.exercise_id, sets: e.sets, reps: e.reps, notes: e.notes }));
  if (id) {
    const p = s.programs.find((x) => x.id === id);
    if (!p) return null;
    Object.assign(p, { name: input.name.trim(), goal: input.goal, description: input.description, exercises });
    return present(t, p);
  }
  const p: StoredProgram = { id: ++s.nextId, name: input.name.trim(), goal: input.goal, description: input.description, exercises };
  s.programs.push(p);
  return present(t, p);
}

/** Los días planificados de cada cliente salen de su plan: así Hoy y Clientes cuadran con Programas. */
function syncDays(t: DemoTrainer, clientId: number) {
  const c = t.clients.find((x) => x.id === clientId);
  if (c) c.days = tools(t).plan.filter((i) => i.clientId === clientId).map((i) => i.day).sort();
}

export function demoDeleteProgram(t: DemoTrainer, id: number): boolean {
  const s = tools(t);
  if (!s.programs.some((p) => p.id === id)) return false;
  const affected = new Set(s.plan.filter((i) => i.programId === id).map((i) => i.clientId));
  s.programs = s.programs.filter((p) => p.id !== id);
  s.plan = s.plan.filter((i) => i.programId !== id);
  affected.forEach((c) => syncDays(t, c));
  return true;
}

export function demoAssign(t: DemoTrainer, id: number, clientId: number, days: number[]): Program | null {
  const s = tools(t);
  const p = s.programs.find((x) => x.id === id);
  if (!p || !t.clients.some((c) => c.id === clientId)) return null;
  s.plan = s.plan.filter((i) => !(i.clientId === clientId && (i.programId === id || days.includes(i.day))));
  days.forEach((day) => s.plan.push({ clientId, programId: id, day }));
  syncDays(t, clientId);
  return present(t, p);
}

// ---------- Mensajes ----------
export function demoConversations(t: DemoTrainer): Conversation[] {
  const s = tools(t);
  return [...t.clients]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => {
      const mine = s.messages.filter((m) => m.clientId === c.id).sort((a, b) => b.at.getTime() - a.at.getTime());
      const last = mine[0];
      return { clientId: c.id, name: c.name, lastMessage: last?.body ?? null, lastFromMe: last ? last.fromMe : null,
        lastAt: last ? iso(last.at) : null, unread: mine.filter((m) => !m.fromMe && !m.read).length };
    })
    .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
}

export function demoThread(t: DemoTrainer, clientId: number): Message[] | null {
  if (!t.clients.some((c) => c.id === clientId)) return null;
  const mine = tools(t).messages.filter((m) => m.clientId === clientId).sort((a, b) => a.at.getTime() - b.at.getTime());
  mine.forEach((m) => { if (!m.fromMe) m.read = true; });
  return mine.map((m) => ({ id: m.id, body: m.body, fromMe: m.fromMe, createdAt: iso(m.at) }));
}

export function demoSend(t: DemoTrainer, clientId: number, body: string): Message | null {
  const text = (body ?? '').trim();
  if (!text || !t.clients.some((c) => c.id === clientId)) return null;
  const s = tools(t);
  const m: StoredMessage = { id: ++s.nextId, clientId, fromMe: true, body: text.slice(0, 2000), at: new Date(), read: true };
  s.messages.push(m);
  return { id: m.id, body: m.body, fromMe: true, createdAt: iso(m.at) };
}

// ---------- Cobros ----------
export function demoPayments(t: DemoTrainer, month: string): PaymentsMonth {
  const { payments } = analyze(t);
  const [y, m] = month.split('-').map(Number);
  const from = new Date(y, m - 1, 1);
  const to = new Date(y, m, 1);
  const today = startToday();
  const rows = payments.filter((p) => p.due >= from && p.due < to).sort((a, b) => a.due.getTime() - b.due.getTime() || a.id - b.id);
  const toRow = (p: typeof rows[number]): Payment => ({
    id: p.id, clientId: p.clientId, name: t.clients.find((c) => c.id === p.clientId)?.name ?? '',
    amountCents: p.amount, dueOn: isoDay(p.due), paidAt: p.paid ? iso(p.paid) : null,
    status: p.paid ? 'paid' : p.due < today ? 'overdue' : 'pending',
  });
  const data = rows.map(toRow);
  const billed = new Set(rows.map((p) => p.clientId));
  return {
    data,
    meta: {
      month,
      expectedCents: data.reduce((sum, p) => sum + p.amountCents, 0),
      collectedCents: data.filter((p) => p.paidAt).reduce((sum, p) => sum + p.amountCents, 0),
      overdueCount: data.filter((p) => p.status === 'overdue').length,
      missingCount: t.clients.filter((c) => c.fee > 0 && !billed.has(c.id)).length,
    },
  };
}

export function demoGenerate(t: DemoTrainer, month: string): number {
  const { payments } = analyze(t);
  const [y, m] = month.split('-').map(Number);
  const due = new Date(y, m - 1, 5);
  const billed = new Set(payments.filter((p) => p.due.getFullYear() === y && p.due.getMonth() === m - 1).map((p) => p.clientId));
  const s = tools(t);
  let created = 0;
  for (const c of t.clients.filter((x) => x.fee > 0 && !billed.has(x.id))) {
    payments.push({ id: ++s.nextId, clientId: c.id, amount: c.fee, due, paid: null });
    created++;
  }
  return created;
}

export function demoSetPaid(t: DemoTrainer, id: number, paid: boolean): Payment | null {
  const p = analyze(t).payments.find((x) => x.id === id);
  if (!p) return null;
  p.paid = paid ? (p.paid ?? new Date()) : null;
  const month = `${p.due.getFullYear()}-${String(p.due.getMonth() + 1).padStart(2, '0')}`;
  return demoPayments(t, month).data.find((x) => x.id === id) ?? null;
}
