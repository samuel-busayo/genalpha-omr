/**
 * Normalised API error class.
 * All API errors are converted to ApiError before reaching components.
 */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly isNetworkError: boolean;
  public readonly isAuthError: boolean;
  public readonly isServerError: boolean;
  public readonly retryable: boolean;

  constructor({
    message,
    statusCode = 0,
    errorCode = 'UNKNOWN_ERROR',
  }: {
    message: string;
    statusCode?: number;
    errorCode?: string;
  }) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.isNetworkError = statusCode === 0;
    this.isAuthError = statusCode === 401 || statusCode === 403;
    this.isServerError = statusCode >= 500;
    this.retryable =
      this.isNetworkError || this.isServerError || statusCode === 429;
  }
}

/** Map HTTP status codes to friendly messages */
export function getFriendlyErrorMessage(error: ApiError): string {
  if (error.isNetworkError) {
    return 'No internet connection. Please check your network and try again.';
  }
  if (error.statusCode === 401) {
    return 'Your session has expired. Please sign in again.';
  }
  if (error.statusCode === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (error.statusCode === 404) {
    return 'The requested resource was not found.';
  }
  if (error.statusCode === 409) {
    return 'A conflict occurred. Please refresh and try again.';
  }
  if (error.statusCode === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (error.isServerError) {
    return 'Server error. Our team has been notified. Please try again later.';
  }
  return error.message || 'An unexpected error occurred.';
}

/** Convert any unknown error to an ApiError */
export function normaliseError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;

  // Axios error
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const axiosErr = err as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    const status = axiosErr.response?.status ?? 0;
    const message =
      axiosErr.response?.data?.message ||
      axiosErr.response?.data?.error ||
      axiosErr.message ||
      'Request failed';
    const errorCode = axiosErr.response?.data?.code || `HTTP_${status}`;
    return new ApiError({ message, statusCode: status, errorCode });
  }

  if (err instanceof Error) {
    return new ApiError({ message: err.message, statusCode: 0, errorCode: 'NETWORK_ERROR' });
  }

  return new ApiError({ message: String(err), statusCode: 0 });
}
