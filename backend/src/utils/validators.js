import { z } from 'zod';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, OVERALL_BUDGET } from './constants.js';
import { isIsoDate } from './finance.js';

export const emailSchema = z.string().trim().toLowerCase().email().max(190);

export const passwordSchema = z.string().min(10, 'Use at least 10 characters').max(72, 'Max 72 characters')
  .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p), 'Use upper-case, lower-case and a number');

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(72) });

const amount = z.coerce.number().positive().max(99999999999).refine((n) => Math.round(n * 100) / 100 === n, 'Max 2 decimals');

export const transactionSchema = z.object({
  type: z.enum(['income', 'expense']),
  category: z.string().trim(),
  amount,
  description: z.string().trim().max(255).default(''),
  transaction_date: z.string().refine(isIsoDate, 'Use YYYY-MM-DD'),
  payment_method: z.enum(PAYMENT_METHODS).default('other'),
}).superRefine((t, ctx) => {
  const list = t.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  if (!list.includes(t.category)) ctx.addIssue({ code: 'custom', path: ['category'], message: `Invalid ${t.type} category` });
});

export const budgetCreateSchema = z.object({
  category: z.string().refine((c) => c === OVERALL_BUDGET || EXPENSE_CATEGORIES.includes(c), 'Invalid category'),
  amount,
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
});
export const budgetUpdateSchema = z.object({ amount });

export const aiChatSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  conversationId: z.coerce.number().int().positive().optional(),
});

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(['income', 'expense']).optional(),
  category: z.string().trim().max(40).optional(),
  from: z.string().refine(isIsoDate).optional(),
  to: z.string().refine(isIsoDate).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const idParam = z.coerce.number().int().positive();

export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    const e = new Error('Validation failed');
    e.status = 422;
    e.code = 'VALIDATION';
    e.details = r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw e;
  }
  return r.data;
}

export const tokenSchema = z.object({ token: z.string().min(20).max(200) });
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password: passwordSchema });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(72), newPassword: passwordSchema });
export const codeSchema = z.object({ code: z.string().trim().min(6).max(20) });
export const mfaLoginSchema = z.object({ mfaToken: z.string().min(20).max(1200), code: z.string().trim().min(6).max(20) });
export const disable2faSchema = z.object({ password: z.string().min(1).max(72), code: z.string().trim().min(6).max(20) });
export const deleteAccountSchema = z.object({ password: z.string().min(1).max(72), code: z.string().trim().max(20).optional() });
export const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export const adminDeleteSchema = z.object({ confirmEmail: z.string().trim().toLowerCase().max(190) });
