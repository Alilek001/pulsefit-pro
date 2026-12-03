import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';

/**
 * Cada pantalla se carga solo cuando se visita (`loadComponent`): el usuario
 * descarga menos código al entrar y ECharts solo llega cuando hace falta.
 */
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Entrar · PulseFit Pro',
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      {
        path: 'hoy',
        title: 'Hoy · PulseFit Pro',
        loadComponent: () => import('./features/today/today').then((m) => m.Today),
      },
      {
        path: 'clientes',
        title: 'Clientes · PulseFit Pro',
        loadComponent: () => import('./features/clients/clients').then((m) => m.Clients),
      },
      {
        path: 'programas',
        title: 'Programas · PulseFit Pro',
        loadComponent: () => import('./features/programs/programs').then((m) => m.Programs),
      },
      {
        path: 'check-ins',
        title: 'Check-ins · PulseFit Pro',
        loadComponent: () => import('./features/checkins/checkins').then((m) => m.CheckIns),
      },
      {
        path: 'mensajes',
        title: 'Mensajes · PulseFit Pro',
        loadComponent: () => import('./features/messages/messages').then((m) => m.Messages),
      },
      {
        path: 'cobros',
        title: 'Cobros · PulseFit Pro',
        loadComponent: () => import('./features/payments/payments').then((m) => m.Payments),
      },
      {
        path: 'ajustes',
        title: 'Ajustes · PulseFit Pro',
        loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
      },
      { path: '', pathMatch: 'full', redirectTo: 'hoy' },
    ],
  },
  { path: '**', redirectTo: '' },
];
