import { env } from '../config/env.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Sends one email through a free-tier provider (Gmail SMTP, Brevo or Resend). Returns true if handed to the provider.
 * Never throws: callers decide what to tell the user. In development without a provider the message is
 * printed to the server console so you can click the link locally.
 */
export async function sendMail({ to, subject, text, html }) {
  const { mailProvider: provider, mailApiKey: key, mailFrom: from, mailFromName: fromName } = env;
  if (!provider || !key || !from) {
    if (!env.isProd) { console.log(`\n[mail:dev] To: ${to}\nSubject: ${subject}\n${text}\n`); return true; }
    console.error('[mail] not configured (MAIL_PROVIDER / MAIL_API_KEY / MAIL_FROM)');
    return false;
  }
  try {
    let res;
    if (provider === 'smtp') {
      // Gmail (or any SMTP) via nodemailer. Sending from a Gmail address through Gmail's own servers passes SPF/DKIM/DMARC.
      const { default: nodemailer } = await import('nodemailer');
      const transport = nodemailer.createTransport({
        host: env.smtpHost, port: env.smtpPort, secure: env.smtpPort === 465,
        auth: { user: env.smtpUser, pass: key }, connectionTimeout: 15000, socketTimeout: 15000,
      });
      await transport.sendMail({
        from: `"${fromName}" <${from}>`, to, subject, text, html,
        headers: { 'X-Auto-Response-Suppress': 'All' },
      });
      return true;
    }
    if (provider === 'brevo') {
      res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { email: from, name: fromName }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
        signal: AbortSignal.timeout(15000),
      });
    } else if (provider === 'resend') {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: `${fromName} <${from}>`, to: [to], subject, html, text }),
        signal: AbortSignal.timeout(15000),
      });
    } else {
      console.error('[mail] unknown MAIL_PROVIDER');
      return false;
    }
    if (!res.ok) { console.error('[mail] provider status', res.status); return false; }
    return true;
  } catch (e) {
    console.error('[mail] send failed:', e.name === 'TimeoutError' ? 'timeout' : e.message);
    return false;
  }
}

const wrap = (title, body, link, cta) => `<!doctype html><html><body style="margin:0;background:#EDF2F9">
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1F2937;background:#ffffff">
<p style="margin:0 0 16px;font-size:18px;font-weight:700;color:#2F63D9">Fynloq</p>
<h2 style="margin:0 0 12px;font-size:20px">${title}</h2>${body}
<p style="margin:24px 0"><a href="${link}" style="background:#2F63D9;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block;font-weight:600">${cta}</a></p>
<p style="font-size:13px;color:#5B6678">Button not working? Copy this link into your browser:<br><a href="${link}" style="color:#2F63D9;word-break:break-all">${link}</a></p>
<hr style="border:none;border-top:1px solid #E3E8F0;margin:24px 0">
<p style="font-size:12px;color:#5B6678">You received this because someone used this email address on Fynloq. This is a one-time account email; we never send promotions.</p>
</div></body></html>`;

export const verifyEmailMail = (name, link) => ({
  subject: 'Confirm your Fynloq account',
  text: `Hi ${name},\n\nWelcome to Fynloq. Please confirm your email address so we know it's really you (link valid for 24 hours):\n\n${link}\n\nIf you didn't create a Fynloq account, you can safely ignore this email.\n\nFynloq`,
  html: wrap('Confirm your email', `<p style="line-height:1.5">Hi ${esc(name)}, welcome to Fynloq. Please confirm your email address to finish creating your account. The link is valid for 24 hours.</p>`, link, 'Confirm email'),
});

export const resetPasswordMail = (name, link) => ({
  subject: 'Reset your Fynloq password',
  text: `Hi ${name},\n\nWe received a request to reset your Fynloq password. Use this link (valid for 30 minutes, works once):\n\n${link}\n\nIf you didn't ask for this, ignore this email; your password stays the same.\n\nFynloq`,
  html: wrap('Reset your password', `<p style="line-height:1.5">Hi ${esc(name)}, we received a request to reset your password. The link works once and expires in 30 minutes. If you didn't request this, you can ignore this email.</p>`, link, 'Reset password'),
});
