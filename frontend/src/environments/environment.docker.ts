// Se usa en la demo con Docker: Nginx sirve la web y reenvía /api al contenedor de Laravel,
// así web y API comparten origen y no hace falta CORS.
export const environment = {
  production: true,
  apiUrl: '/api',
};
