# Web de PulseFit Pro (Angular) servida con Nginx

# 1) Compilar la app
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG NG_CONFIGURATION=docker
RUN npx ng build --configuration "$NG_CONFIGURATION"

# 2) Servir solo los archivos compilados (la imagen final no lleva Node ni el código fuente)
FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
