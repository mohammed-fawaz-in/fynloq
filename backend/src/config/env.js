import 'dotenv/config';

const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes'].includes(String(v).toLowerCase()));
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

// Getters so tests (and serverless cold starts) read the live process.env.
export const env = {
  get nodeEnv() { return process.env.NODE_ENV || 'development'; },
  get isProd() { return this.nodeEnv === 'production' || process.env.VERCEL_ENV === 'production'; },
  get port() { return int(process.env.PORT, 4000); },
  get clientOrigin() { return (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/$/, ''); },

  get dbHost() { return process.env.DB_HOST || 'localhost'; },
  get dbPort() { return int(process.env.DB_PORT, 3306); },
  get dbUser() { return process.env.DB_USER || 'root'; },
  get dbPassword() { return process.env.DB_PASSWORD || ''; },
  get dbName() { return process.env.DB_NAME || 'fynloq'; },
  get dbSsl() { return bool(process.env.DB_SSL, false); },
  get dbSslCa() { return (process.env.DB_SSL_CA || '').replace(/\\n/g, '\n'); },
  get dbPoolSize() { return int(process.env.DB_POOL_SIZE, 5); },

  get jwtSecret() { return process.env.JWT_SECRET || ''; },
  get jwtDays() { return int(process.env.JWT_DAYS, 7); },
  get bcryptRounds() { return int(process.env.BCRYPT_ROUNDS, 12); },
  // Optional separate key for encrypting 2FA secrets. Falls back to a key derived from JWT_SECRET.
  get encryptionKey() { return process.env.ENCRYPTION_KEY || ''; },

  // Sign-up abuse limits
  get signupPerHourPerIp() { return int(process.env.SIGNUP_PER_HOUR_PER_IP, 5); },
  get signupPerDayPerIp() { return int(process.env.SIGNUP_PER_DAY_PER_IP, 20); },
  get signupDailyGlobal() { return int(process.env.SIGNUP_DAILY_GLOBAL, 300); },

  // Email (free tiers: Brevo or Resend)
  get mailProvider() { return (process.env.MAIL_PROVIDER || '').toLowerCase(); }, // smtp | brevo | resend
  get smtpHost() { return process.env.SMTP_HOST || 'smtp.gmail.com'; },
  get smtpPort() { return Number(process.env.SMTP_PORT) || 465; },
  get smtpUser() { return process.env.SMTP_USER || process.env.MAIL_FROM || ''; },
  get mailApiKey() { return process.env.MAIL_API_KEY || ''; },
  get mailFrom() { return process.env.MAIL_FROM || ''; },
  get mailFromName() { return process.env.MAIL_FROM_NAME || 'Fynloq'; },

  // AI: primary provider (default Groq) and automatic fallback (default Gemini). Both OpenAI-compatible.
  get aiProvider() { return (process.env.AI_PROVIDER || 'openai').toLowerCase(); },       // openai-compatible | anthropic
  get aiApiKey() { return process.env.AI_API_KEY || ''; },
  get aiModel() { return process.env.AI_MODEL || 'openai/gpt-oss-20b'; },
  get aiBaseUrl() { return (process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''); },
  get ai2Provider() { return (process.env.AI2_PROVIDER || 'openai').toLowerCase(); },
  get ai2ApiKey() { return process.env.AI2_API_KEY || ''; },
  get ai2Model() { return process.env.AI2_MODEL || 'gemini-2.5-flash'; },
  get ai2BaseUrl() { return (process.env.AI2_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai').replace(/\/$/, ''); },
  get aiMaxTokens() { return int(process.env.AI_MAX_TOKENS, 800); },

  // Shared AI pool (keeps you inside the free quotas)
  get aiPoolDaily() { return int(process.env.AI_POOL_DAILY, 100); },            // total user messages per UTC day, whole app
  get aiBasePerUser() { return int(process.env.AI_BASE_PER_USER, 3); },         // always available to every user
  get aiMaxPerUser() { return int(process.env.AI_MAX_PER_USER, 10); },          // hard cap per user per day
  get aiBorrowFraction() { return num(process.env.AI_BORROW_FRACTION, 0.6); },  // extras allowed only while pool use is below this
  get aiGlobalPerMin() { return int(process.env.AI_GLOBAL_PER_MIN, 3); },       // whole-app messages per minute
};

export function assertEnv() {
  const problems = [];
  if (env.jwtSecret.length < 32) problems.push('JWT_SECRET must be set and at least 32 characters (use: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))")');
  if (env.isProd && !env.dbPassword) problems.push('DB_PASSWORD is empty in production');
  if (problems.length) {
    throw new Error('Invalid environment configuration:\n - ' + problems.join('\n - '));
  }
}
