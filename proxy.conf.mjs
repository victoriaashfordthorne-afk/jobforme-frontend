// Dev-server proxy: the Angular app and the Spring Boot API share one origin in development,
// as they will in production behind a reverse proxy, so no CORS configuration is needed.
// Override the target with JFM_API (for example JFM_API=http://127.0.0.1:8081 for e2e tests).
// 127.0.0.1 is used instead of "localhost" because Node may resolve localhost to IPv6 first.
const target = process.env.JFM_API ?? 'http://127.0.0.1:8080';

export default {
  '/api': { target, secure: false, changeOrigin: true, logLevel: 'warn' },
  '/oauth2': { target, secure: false, changeOrigin: false },
  '/login/oauth2': { target, secure: false, changeOrigin: false },
};
