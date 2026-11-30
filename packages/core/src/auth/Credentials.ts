import { z } from 'zod';

export const Credentials = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1, 'Enter your password.').max(128)
});

export const Registration = Credentials.extend({
  password: z.string().min(8, 'Use at least eight characters.').max(128)
});
