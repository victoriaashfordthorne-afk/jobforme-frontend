/**
 * Production build (Render Static Site): the app calls the Render backend directly.
 * The backend allows this origin through CORS (FRONTEND_URL, default
 * https://jobforme-frontend.onrender.com). Not a secret: it is the public API address.
 */
export const environment = {
  backendOrigin: 'https://jobforme-bh3z.onrender.com',
};
