# API de PulseFit Pro (Laravel 13 · PHP 8.4)
FROM php:8.4-cli

RUN apt-get update && apt-get install -y --no-install-recommends \
        git unzip libpq-dev libonig-dev libzip-dev \
    && docker-php-ext-install pdo pdo_pgsql mbstring bcmath pcntl zip \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www

# Primero solo las dependencias: si no cambian, Docker reutiliza esta capa y el build es rápido
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --prefer-dist

COPY . .
RUN composer dump-autoload --optimize --no-dev \
    && chmod +x docker/*.sh \
    && mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs \
    && chown -R www-data:www-data storage bootstrap/cache

# No se ejecuta como root
USER www-data

ENV PHP_CLI_SERVER_WORKERS=4
EXPOSE 8000

# Producción (Render): migra, siembra la demo y arranca.
# La demo local con docker compose usa docker/demo-entrypoint.sh en su lugar.
CMD ["sh", "docker/start.sh"]
