/** The shared API layer: the only way the app talks to the backend over HTTP. */
export { ApiClient, type ApiClientOptions, type RequestOptions } from './ApiClient.ts';
export { apiClient } from './instance.ts';
export { ApiError, isSessionRejected, parseRetryAfter } from './ApiError.ts';
export { createQueryClient, shouldRetry } from './queryClient.ts';
export {
  isSignedInElsewhere,
  onSessionRejected,
  reportSessionRejected,
  SIGNED_IN_ELSEWHERE_CLOSE_REASON,
} from './sessionEvents.ts';
export { apiUrl, socketUrl } from './urls.ts';
