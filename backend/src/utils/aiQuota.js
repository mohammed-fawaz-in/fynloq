/**
 * Shared AI pool with fair borrowing (pure function, unit-tested).
 *  - pool:  total user messages per day for the whole app (sized below the free provider quota)
 *  - base:  every user can always send this many (while the pool is not empty)
 *  - max:   hard per-user cap
 *  - Beyond `base`, a user may "borrow" only while total use is below pool * borrowFraction.
 *    The remaining slice is reserved for users who have not yet used their guaranteed share,
 *    so a heavy user can never starve others, and unused capacity is not wasted.
 */
export function aiQuotaDecision({ userUsed, poolUsed, pool, base, max, borrowFraction }) {
  if (poolUsed >= pool) return { allowed: false, reason: 'POOL_EMPTY' };
  if (userUsed >= max) return { allowed: false, reason: 'USER_MAX' };
  if (userUsed < base) return { allowed: true, guaranteed: true };
  if (poolUsed < pool * borrowFraction) return { allowed: true, guaranteed: false };
  return { allowed: false, reason: 'RESERVED' };
}

export const AI_QUOTA_MESSAGES = {
  POOL_EMPTY: 'Fynloq AI is free and shared, and today’s capacity has been used up. It resets at 5:30 AM IST. Your dashboard insights still work.',
  USER_MAX: 'You have used your AI messages for today. They reset at 5:30 AM IST.',
  RESERVED: 'The remaining AI capacity today is reserved so every user gets their share. Try again tomorrow (resets 5:30 AM IST).',
};
