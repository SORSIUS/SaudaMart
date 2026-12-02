import { z } from 'zod';

export const Credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1, 'Enter your password.').max(128)
});

export const Registration = Credentials.extend({
  password: z.string().min(8, 'Use at least eight characters.').max(128)
});

export const SignUpDetails = Registration.extend({
  displayName: z.string().trim().min(1, 'Enter your display name.').max(80),
  confirmPassword: z.string()
}).refine(input => input.password === input.confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords must match.'
});
