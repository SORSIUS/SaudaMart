import { ZodError } from 'zod';

export function errorMessage(error: unknown) {
  if (error instanceof ZodError) return error.issues[0]?.message ?? 'Check your input.';
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Something went wrong. Try again.';
}
