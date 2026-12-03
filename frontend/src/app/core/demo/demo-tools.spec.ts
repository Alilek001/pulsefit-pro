import { DEMO_TRAINERS, demoToday } from './demo-data';
import { demoAddClient, demoPayments, demoSend, demoSetPaid, demoThread } from './demo-tools';

/** La demo tiene que ser coherente: lo que se cambia en una pantalla se ve en las demás. */
describe('demo sin servidor', () => {
  const marta = DEMO_TRAINERS[0];
  const month = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

  it('marcar pagada la cuota vencida quita el aviso de pago de Hoy', () => {
    const overdue = demoPayments(marta, month()).data.find((p) => p.status === 'overdue');
    expect(overdue).toBeDefined();
    demoSetPaid(marta, overdue!.id, true);
    expect(demoToday(marta).attention.some((a) => a.kind === 'payment')).toBe(false);
  });

  it('no deja dar de alta dos clientes con el mismo email', () => {
    expect(demoAddClient(marta, { name: 'Ana', email: 'ana@test.com', plan_label: 'Online', monthly_fee_cents: 5000 }).data).toBeDefined();
    expect(demoAddClient(marta, { name: 'Ana 2', email: 'ANA@test.com', plan_label: null, monthly_fee_cents: null }).error).toBeDefined();
  });

  it('un mensaje enviado aparece en el hilo y no se puede escribir a clientes de otro entrenador', () => {
    const lucia = marta.clients.find((c) => c.slug === 'lucia')!;
    demoSend(marta, lucia.id, '  Hola  ');
    expect(demoThread(marta, lucia.id)!.at(-1)!.body).toBe('Hola');
    const ajeno = DEMO_TRAINERS[1].clients[0];
    expect(demoSend(marta, ajeno.id, 'Hola')).toBeNull();
  });
});
