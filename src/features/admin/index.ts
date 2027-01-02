/**
 * The admin area (GitHub issue #153). Loaded on demand (routes.tsx): admins are few, and its
 * charts stay out of the main bundle.
 */
export const loadAdminArea = () => import('./AdminArea.tsx');
