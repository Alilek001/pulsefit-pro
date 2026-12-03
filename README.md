# PulseFit Pro

![CI](https://github.com/Alilek001/pulsefit-pro/actions/workflows/ci.yml/badge.svg)

Plataforma para entrenadores personales: gestionan a sus clientes, les asignan programas de entrenamiento, revisan sus check-ins semanales y cobran sus cuotas. Cada cliente tiene su propia app en el móvil para ver el entreno del día y registrar su progreso.

> **Estado:** el panel del entrenador está completo (Hoy, Clientes, Programas, Check-ins, Mensajes, Cobros y Ajustes). Siguiente paso: la app del cliente. Es la evolución profesional de [PulseFit](https://github.com/Alilek001/pulsefit), mi proyecto de fin de ciclo de DAW.

## Probar la demo sin instalar nada

**👉 [alilek001.github.io/pulsefit-pro](https://alilek001.github.io/pulsefit-pro/)**

Es la misma aplicación Angular, pero la API se simula dentro del navegador con datos ficticios (así no hace falta servidor). Se puede usar todo: revisar check-ins, crear programas y asignarlos por días, escribir a los clientes, marcar cobros y dar de alta clientes. Los cambios duran hasta que recargas la página. Se publica sola con GitHub Actions en cada cambio del frontend (`.github/workflows/demo.yml`).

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
| Despliegue | Docker Compose (Nginx + PHP + PostgreSQL) · GitHub Pages (demo) |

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
- [x] Alta de clientes desde el panel
- [x] Programas de entrenamiento con ejercicios, series y repeticiones, asignables a cada cliente por días
- [x] Check-ins semanales: revisión con preparación, molestias y evolución del peso
- [x] Mensajes entrenador–cliente
- [x] Cobros: cuotas del mes, recibos automáticos y control de pagadas y vencidas
- [x] Ajustes: perfil y cambio de contraseña (cierra las demás sesiones)
- [x] Demo pública en GitHub Pages
- [ ] Ficha del cliente
- [ ] Invitación por email al cliente
- [ ] App del cliente (móvil)
- [ ] Cobros con Stripe

## API del entrenador

Todas las rutas van bajo `/api/v1/trainer`, necesitan token (Sanctum) y rol `trainer`, y solo trabajan con los clientes de ese entrenador: si se pide algo de otro entrenador, la respuesta es 404.

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/today` | Datos de la pantalla Hoy |
| GET · POST | `/clients` | Lista con estado y búsqueda · alta de cliente |
| GET | `/check-ins?status=pending\|reviewed\|all` | Check-ins de los últimos 60 días |
| POST | `/check-ins/{id}/review` | Marcar como revisado |
| GET | `/exercises` | Catálogo de ejercicios |
| GET · POST · PUT · DELETE | `/programs` | Programas del entrenador |
| PUT | `/programs/{id}/assignment` | Días en que un cliente hace ese programa |
| GET | `/conversations` · `/conversations/{cliente}` | Conversaciones y mensajes (al abrir se marcan como leídos) |
| POST | `/conversations/{cliente}` | Enviar mensaje (límite de 30 por minuto) |
| GET | `/payments?month=2026-12` | Cuotas del mes y resumen |
| POST | `/payments/generate` | Crear los recibos que falten del mes |
| POST · DELETE | `/payments/{id}/paid` | Marcar o desmarcar como pagada |
| PUT | `/settings/profile` · `/settings/password` | Perfil y contraseña (límite de 6 intentos por minuto) |
