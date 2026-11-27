import { Router } from 'express';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { asyncHandler, notFound, HttpError } from '../utils/errors.js';
import { parse, aiChatSchema, idParam } from '../utils/validators.js';
import { rateLimit } from '../middleware/security.js';
import { buildContext, askModel } from '../services/ai.js';
import { aiQuotaDecision, AI_QUOTA_MESSAGES } from '../utils/aiQuota.js';

const router = Router();
const perUser = (r) => `u${r.user.id}`;

const usage = async (userId) => {
  const [pool] = await query("SELECT COUNT(*) AS n FROM ai_messages WHERE role = 'user' AND created_at >= UTC_DATE()");
  const [mine] = await query("SELECT COUNT(*) AS n FROM ai_messages WHERE role = 'user' AND user_id = ? AND created_at >= UTC_DATE()", [userId]);
  return { poolUsed: Number(pool.n), userUsed: Number(mine.n) };
};
const quotaView = ({ poolUsed, userUsed }) => ({
  usedToday: userUsed,
  guaranteedLeft: Math.max(0, env.aiBasePerUser - userUsed),
  maxLeft: Math.max(0, env.aiMaxPerUser - userUsed),
  poolLeft: Math.max(0, env.aiPoolDaily - poolUsed),
  base: env.aiBasePerUser, max: env.aiMaxPerUser,
});

router.get('/quota', asyncHandler(async (req, res) => {
  res.json({ ok: true, data: quotaView(await usage(req.user.id)) });
}));

router.post('/chat',
  rateLimit('ai-min', { windowMs: 60_000, max: 6, keyFn: perUser, message: 'You are sending messages too fast. Wait a few seconds.' }),
  rateLimit('ai-all', { windowMs: 60_000, max: env.aiGlobalPerMin, keyFn: () => 'all', message: 'The assistant is busy right now. Please try again in a minute.' }),
  asyncHandler(async (req, res) => {
    const { message, conversationId } = parse(aiChatSchema, req.body);

    // Shared free pool with fair borrowing (see utils/aiQuota.js): keeps the whole app inside the free provider quota.
    const u = await usage(req.user.id);
    const d = aiQuotaDecision({ ...u, pool: env.aiPoolDaily, base: env.aiBasePerUser, max: env.aiMaxPerUser, borrowFraction: env.aiBorrowFraction });
    if (!d.allowed) throw new HttpError(429, AI_QUOTA_MESSAGES[d.reason], `AI_${d.reason}`);

    let convId = conversationId;
    if (convId) {
      const c = await query('SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?', [convId, req.user.id]);
      if (!c[0]) throw notFound('Conversation not found');
    }
    const history = convId
      ? (await query('SELECT role, content FROM (SELECT id, role, content FROM ai_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 10) t ORDER BY id', [convId]))
      : [];

    const context = await buildContext(req.user.id, req.user.name.split(' ')[0]);
    const reply = await askModel(context, [...history, { role: 'user', content: message }]); // throws before anything is saved on failure

    if (!convId) {
      const r = await query('INSERT INTO ai_conversations (user_id, title) VALUES (?, ?)', [req.user.id, message.slice(0, 80)]);
      convId = r.insertId;
    } else {
      await query('UPDATE ai_conversations SET updated_at = UTC_TIMESTAMP() WHERE id = ? AND user_id = ?', [convId, req.user.id]);
    }
    await query('INSERT INTO ai_messages (conversation_id, user_id, role, content) VALUES (?,?,?,?), (?,?,?,?)',
      [convId, req.user.id, 'user', message, convId, req.user.id, 'assistant', reply]);
    res.json({ ok: true, data: { conversationId: convId, reply, quota: quotaView({ poolUsed: u.poolUsed + 1, userUsed: u.userUsed + 1 }) } });
  }));

router.get('/conversations', asyncHandler(async (req, res) => {
  const rows = await query('SELECT id, title, updated_at FROM ai_conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 30', [req.user.id]);
  res.json({ ok: true, data: rows });
}));

router.get('/conversations/:id/messages', asyncHandler(async (req, res) => {
  const id = parse(idParam, req.params.id);
  const c = await query('SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!c[0]) throw notFound('Conversation not found');
  const rows = await query('SELECT id, role, content, created_at FROM ai_messages WHERE conversation_id = ? AND user_id = ? ORDER BY id', [id, req.user.id]);
  res.json({ ok: true, data: rows });
}));

export default router;
