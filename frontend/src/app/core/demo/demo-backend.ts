import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { delay, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ProgramInput } from '../trainer.models';
import { DEMO_PASSWORD, DEMO_TRAINERS, demoClients, demoToday } from './demo-data';
import {
  DEMO_EXERCISES, demoAddClient, demoAssign, demoCheckIns, demoConversations, demoDeleteProgram, demoGenerate,
  demoPayments, demoPrograms, demoReview, demoSaveProgram, demoSend, demoSetPaid, demoThread,
} from './demo-tools';

/**
 * "Servidor" de la demo: responde dentro del navegador a las mismas rutas que Laravel.
 * Solo se activa con la configuración de build `demo`. En la app real no se usa.
 */
export const demoBackend: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);
  const path = req.url.slice(environment.apiUrl.length);
  const latency = 300; // para que se vea el estado "cargando", como con un servidor real

  const respond = (body: unknown, status = 200) => of(new HttpResponse({ status, body })).pipe(delay(latency));
  const fail = (status: number, message: string, errors?: Record<string, string[]>) =>
    throwError(() => new HttpErrorResponse({ status, url: req.url, error: { message, errors } })).pipe(delay(latency));
  const notFound = () => fail(404, 'No encontrado');

  if (req.method === 'POST' && path === '/login') {
    const { email, password } = req.body as { email: string; password: string };
    const trainer = DEMO_TRAINERS.find((t) => t.user.email === email.trim().toLowerCase());
    if (!trainer || password !== DEMO_PASSWORD) return fail(422, 'Credenciales incorrectas');
    return respond({ user: trainer.user, token: `demo-${trainer.user.id}` });
  }

  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  const t = DEMO_TRAINERS.find((x) => `demo-${x.user.id}` === token);
  if (!t) return fail(401, 'Sin sesión');

  const m = req.method;
  const body = req.body as Record<string, unknown>;
  const id = (re: RegExp) => Number(path.match(re)?.[1]);

  if (m === 'POST' && path === '/logout') return respond(null, 204);
  if (m === 'GET' && path === '/v1/trainer/today') return respond(demoToday(t));

  // Clientes
  if (m === 'GET' && path === '/v1/trainer/clients') return respond({ data: demoClients(t, req.params.get('search') ?? '') });
  if (m === 'POST' && path === '/v1/trainer/clients') {
    const res = demoAddClient(t, body as never);
    return res.error ? fail(422, res.error.message, res.error.errors) : respond(res, 201);
  }

  // Check-ins
  if (m === 'GET' && path === '/v1/trainer/check-ins') return respond({ data: demoCheckIns(t, req.params.get('status') ?? 'pending') });
  if (m === 'POST' && /^\/v1\/trainer\/check-ins\/\d+\/review$/.test(path)) {
    return demoReview(t, id(/check-ins\/(\d+)/)) ? respond({ data: { reviewedAt: new Date().toISOString() } }) : notFound();
  }

  // Programas
  if (m === 'GET' && path === '/v1/trainer/exercises') return respond({ data: DEMO_EXERCISES });
  if (m === 'GET' && path === '/v1/trainer/programs') return respond({ data: demoPrograms(t) });
  if (m === 'POST' && path === '/v1/trainer/programs') {
    const p = demoSaveProgram(t, body as unknown as ProgramInput);
    return p ? respond({ data: p }, 201) : fail(422, 'Datos no válidos');
  }
  if (/^\/v1\/trainer\/programs\/\d+$/.test(path)) {
    const pid = id(/programs\/(\d+)/);
    if (m === 'PUT') {
      const p = demoSaveProgram(t, body as unknown as ProgramInput, pid);
      return p ? respond({ data: p }) : fail(422, 'Datos no válidos');
    }
    if (m === 'DELETE') return demoDeleteProgram(t, pid) ? respond(null, 204) : notFound();
  }
  if (m === 'PUT' && /^\/v1\/trainer\/programs\/\d+\/assignment$/.test(path)) {
    const p = demoAssign(t, id(/programs\/(\d+)/), Number(body['client_id']), (body['days'] as number[]) ?? []);
    return p ? respond({ data: p }) : notFound();
  }

  // Mensajes
  if (m === 'GET' && path === '/v1/trainer/conversations') return respond({ data: demoConversations(t) });
  if (/^\/v1\/trainer\/conversations\/\d+$/.test(path)) {
    const cid = id(/conversations\/(\d+)/);
    if (m === 'GET') {
      const thread = demoThread(t, cid);
      return thread ? respond({ data: thread }) : notFound();
    }
    if (m === 'POST') {
      const msg = demoSend(t, cid, String(body['body'] ?? ''));
      return msg ? respond({ data: msg }, 201) : fail(422, 'El mensaje está vacío');
    }
  }

  // Cobros
  const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  if (m === 'GET' && path === '/v1/trainer/payments') return respond(demoPayments(t, req.params.get('month') ?? thisMonth()));
  if (m === 'POST' && path === '/v1/trainer/payments/generate') {
    const created = demoGenerate(t, String(body['month'] ?? thisMonth()));
    return respond({ data: { created } }, created > 0 ? 201 : 200);
  }
  if (/^\/v1\/trainer\/payments\/\d+\/paid$/.test(path) && (m === 'POST' || m === 'DELETE')) {
    const p = demoSetPaid(t, id(/payments\/(\d+)/), m === 'POST');
    return p ? respond({ data: p }) : notFound();
  }

  // Ajustes
  if (m === 'PUT' && path === '/v1/trainer/settings/profile') {
    const name = String(body['name'] ?? '').trim();
    if (!name) return fail(422, 'El nombre es obligatorio');
    t.user = { ...t.user, name };
    return respond({ data: { id: t.user.id, name, email: t.user.email, role: t.user.role } });
  }
  if (m === 'PUT' && path === '/v1/trainer/settings/password') return fail(403, 'En la demo no se puede cambiar la contraseña');

  return fail(404, 'Esta parte aún no está en la demo');
};
