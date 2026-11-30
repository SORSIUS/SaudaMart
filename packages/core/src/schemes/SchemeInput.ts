import { z } from 'zod';

export const SchemeInput = z.object({
  name: z.string().trim().min(1, 'Enter a scheme name.').max(100),
  displayName: z.string().trim().min(1, 'Enter your name.').max(80),
  amount: z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Enter a valid PKR amount.')
    .refine(value => Number(value) > 0, 'Enter an amount greater than zero.')
});
