// Configuración para desarrollo (ng serve). La de producción está en environment.production.ts
export const environment = {
  production: false,
  /** true solo en la demo sin servidor (la API se simula en el navegador). */
  demo: false,
  apiUrl: 'http://localhost:8000/api',
};
