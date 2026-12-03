/**
 * Development (ng serve, tests): the API is reached through the dev proxy on the same origin
 * (proxy.conf.mjs forwards /api, /oauth2 and /login/oauth2 to http://127.0.0.1:8080).
 */
export const environment = {
  /** Origin of the Spring Boot backend; empty = same origin as the app. */
  backendOrigin: '',
};
