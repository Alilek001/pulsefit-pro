import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { environment } from '../environments/environment';
import { authInterceptor } from './core/auth/auth.interceptor';
import { demoBackend } from './core/demo/demo-backend';
import { routes } from './app.routes';

/**
 * En la demo sin servidor:
 * - demoBackend responde a la API dentro del navegador (va DESPUÉS de authInterceptor,
 *   así recibe la petición ya con el token, igual que la recibiría Laravel).
 * - Las rutas van con # (/#/hoy) para funcionar en cualquier alojamiento estático.
 */
const routerFeatures = environment.demo
  ? [withComponentInputBinding(), withHashLocation()]
  : [withComponentInputBinding()];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, ...routerFeatures),
    provideHttpClient(withInterceptors(environment.demo ? [authInterceptor, demoBackend] : [authInterceptor])),
  ],
};
