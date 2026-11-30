import { ZodError } from 'zod';

export function errorMessage(error: unknown) {
  if (error instanceof ZodError) return error.issues[0]?.message ?? 'Check your input.';
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}
