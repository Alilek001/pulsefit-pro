# PulseFit Pro

![CI](https://github.com/Alilek001/pulsefit-pro/actions/workflows/ci.yml/badge.svg)

Plataforma para entrenadores personales: gestionan a sus clientes, les asignan programas de entrenamiento, revisan sus check-ins semanales y cobran sus cuotas. Cada cliente tiene su propia app en el móvil para ver el entreno del día y registrar su progreso.

> **Estado:** en desarrollo. Es la evolución profesional de [PulseFit](https://github.com/Alilek001/pulsefit), mi proyecto de fin de ciclo de DAW.

## Probar la demo sin instalar nada

Hay una versión de demo que funciona entera en el navegador (la API se simula en el propio navegador con datos ficticios). Se compila con `npm run build:demo` dentro de `frontend/`.

## Probar la demo en 1 minuto (con la API real)

Solo necesitas [Docker](https://www.docker.com/products/docker-desktop/):

```bash
git clone https://github.com/Alilek001/pulsefit-pro.git
cd pulsefit-pro
docker compose up --build
```

Abre **http://localhost:8080** y entra con cualquiera de estas cuentas (contraseña `demo1234`):

| Cuenta | Qué vas a ver |
|---|---|
| `marta@pulsefit.app` | Estudio con 8 clientes: un cliente inactivo, una cuota vencida, una posible lesión y una preparación baja |
| `javier@pulsefit.app` | Entrenador online con 4 clientes (y ninguno de los de Marta) |
| `laura@pulsefit.app` | Entrenadora recién registrada, sin clientes |

Cada vez que arranca, la demo se regenera con fechas relativas a hoy. Para pararla: `Ctrl + C`, y para borrarlo todo: `docker compose down -v`.

Qué levanta Docker:

```
navegador → web (Nginx + Angular, :8080) → /api → api (Laravel, PHP 8.4) → db (PostgreSQL 16)
```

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
- [x] Pantalla «Clientes» con buscador y filtros por estado (`GET /api/v1/trainer/clients`)
- [x] Tests del backend (PHPUnit, en SQLite y PostgreSQL) y del frontend (Vitest) e integración continua con GitHub Actions
- [x] Demo completa con Docker Compose y varios entrenadores de ejemplo
- [ ] Ficha del cliente
- [ ] Invitar clientes por email
- [ ] Check-ins, programas, mensajes, cobros y ajustes
- [ ] App del cliente (móvil)
- [ ] Programas asignables y check-ins semanales
- [ ] Chat entrenador–cliente
- [ ] Cobros con Stripe
