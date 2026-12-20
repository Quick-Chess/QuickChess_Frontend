/**
 * The app's one ApiClient, pointed at the backend from the build settings (urls.ts).
 * (Not named apiClient.ts: on Windows and macOS that is the same file as ApiClient.ts.)
 */
import { ApiClient } from './ApiClient.ts';
import { apiUrl } from './urls.ts';

export const apiClient = new ApiClient({ url: apiUrl });
