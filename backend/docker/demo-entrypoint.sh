#!/bin/sh
# Arranque de la DEMO local (docker compose up).
# Cada vez que arranca deja la base de datos limpia y con los datos de ejemplo de hoy.
set -e

# Clave de cifrado de Laravel: si no se ha definido, se genera una para esta demo
if [ -z "$APP_KEY" ]; then
  APP_KEY="$(php artisan key:generate --show)"
  export APP_KEY
fi

echo "Esperando a la base de datos..."
until php -r 'new PDO("pgsql:host=".getenv("DB_HOST").";port=".(getenv("DB_PORT") ?: 5432).";dbname=".getenv("DB_DATABASE"), getenv("DB_USERNAME"), getenv("DB_PASSWORD"));' > /dev/null 2>&1; do
  sleep 1
done

php artisan migrate:fresh --seed --force

echo ""
echo "  PulseFit Pro está listo en http://localhost:8080"
echo "  Entrenadores de demo (contraseña: ${DEMO_TRAINER_PASSWORD:-demo1234}):"
echo "    marta@pulsefit.app   · 8 clientes, con avisos"
echo "    javier@pulsefit.app  · 4 clientes online"
echo "    laura@pulsefit.app   · recién registrada, sin clientes"
echo ""

exec php artisan serve --host=0.0.0.0 --port=8000
