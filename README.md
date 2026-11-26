# PulseFit Pro

![CI](https://github.com/Alilek001/pulsefit-pro/actions/workflows/ci.yml/badge.svg)

Plataforma para entrenadores personales: gestionan a sus clientes, les asignan programas de entrenamiento, revisan sus check-ins semanales y cobran sus cuotas. Cada cliente tiene su propia app en el móvil para ver el entreno del día y registrar su progreso.

> **Estado:** en desarrollo. Es la evolución profesional de [PulseFit](https://github.com/Alilek001/pulsefit), mi proyecto de fin de ciclo de DAW.

## Stack

| Parte | Tecnología |
|---|---|
| Backend | PHP 8.4, Laravel 13, Sanctum (tokens), PostgreSQL |
| Frontend | Angular 22 (componentes standalone, signals, carga diferida), TypeScript estricto |
| Gráficas y animación | ECharts, GSAP |
| Despliegue | Docker (Render) · Vercel |

## Estructura

```
backend/    API REST en Laravel
frontend/   Aplicación Angular (panel del entrenador y app del cliente)
```

## Arrancar el backend en local

```bash
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve
```

Cuenta de demo de entrenadora: **marta@pulsefit.app / demo1234** (8 clientes con datos de las últimas semanas).

La cuenta de administrador de la demo no tiene contraseña pública: defínela con la variable `ADMIN_PASSWORD` antes de ejecutar el seeder.

## Arrancar el frontend en local

```bash
cd frontend
npm install
npm start   # http://localhost:4200
```

Cómo está organizado y qué hace cada pieza: [docs/GUIA-ANGULAR.md](docs/GUIA-ANGULAR.md).

## Hoja de ruta

- [x] Revisión de seguridad de la API heredada (permisos de admin, recetas por usuario, control del nivel Élite)
- [x] Base del frontend en Angular: login con Sanctum, interceptor, guards y diseño nuevo
- [x] Roles de entrenador y cliente: cada cliente pertenece a un entrenador y este solo ve a los suyos
- [x] Panel del entrenador «Hoy» conectado a la API (`GET /api/v1/trainer/today`)
- [x] Tests del backend (PHPUnit) y del frontend (Vitest) e integración continua con GitHub Actions
- [ ] Ficha del cliente
- [ ] App del cliente (móvil)
- [ ] Programas asignables y check-ins semanales
- [ ] Chat entrenador–cliente
- [ ] Cobros con Stripe
