import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { delay, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DEMO_PASSWORD, DEMO_TRAINERS, demoClients, demoToday } from './demo-data';

/**
 * "Servidor" de la demo: responde dentro del navegador a las mismas rutas que Laravel.
 * Solo se activa con la configuración de build `demo`. En la app real no se usa.
 */
export const demoBackend: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);
  const path = req.url.slice(environment.apiUrl.length);
  const latency = 350; // para que se vea el estado "cargando", como con un servidor real

  const respond = (body: unknown, status = 200) => of(new HttpResponse({ status, body })).pipe(delay(latency));
  const fail = (status: number, message: string) =>
    throwError(() => new HttpErrorResponse({ status, url: req.url, error: { message } })).pipe(delay(latency));

  if (req.method === 'POST' && path === '/login') {
    const { email, password } = req.body as { email: string; password: string };
    const trainer = DEMO_TRAINERS.find((t) => t.user.email === email.trim().toLowerCase());
    if (!trainer || password !== DEMO_PASSWORD) return fail(422, 'Credenciales incorrectas');
    return respond({ user: trainer.user, token: `demo-${trainer.user.id}` });
  }

  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  const trainer = DEMO_TRAINERS.find((t) => `demo-${t.user.id}` === token);
  if (!trainer) return fail(401, 'Sin sesión');

  if (req.method === 'POST' && path === '/logout') return respond(null, 204);
  if (req.method === 'GET' && path === '/v1/trainer/today') return respond(demoToday(trainer));
  if (req.method === 'GET' && path === '/v1/trainer/clients') {
    return respond({ data: demoClients(trainer, req.params.get('search') ?? '') });
  }

  return fail(404, 'Esta parte aún no está en la demo');
};
