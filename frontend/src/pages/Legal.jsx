import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Logo } from '../components/ui.jsx';

// DRAFT for a free, non-commercial service operated from India. It is not legal advice and was not written by a lawyer.
// Fill in the bracketed values, then have a lawyer review it, especially before you grow, add ads or charge money.
const OPERATOR = 'Fynloq';
const OPERATOR_NAME = '[Your full name / business name]';
const OPERATOR_ADDRESS = '[City, State, India]';
const CONTACT = 'support@your-domain.com'; // <- a mailbox you actually monitor
const GRIEVANCE_OFFICER = '[Name], grievance@your-domain.com';
const UPDATED = 'November 2026';

function Section({ id, title, children }) {
  return (
    <section id={id} className="neu-card scroll-mt-6 p-6 md:p-8">
      <h2 className="text-2xl font-bold">{title}</h2>
      <div className="mt-4 space-y-3 text-[15px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function Legal() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [hash]);

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5">
        <Link to="/" aria-label="Fynloq home"><Logo /></Link>
        <Link to="/" className="btn-ghost">Back</Link>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 pb-16">
        <p className="text-sm text-muted">Last updated: {UPDATED}. Operated by {OPERATOR_NAME}, {OPERATOR_ADDRESS}. Contact: {CONTACT}</p>

        <Section id="terms" title="Terms of Service">
          <p>{OPERATOR} is a free personal budgeting web app. By creating an account or using the service you agree to these terms. If you do not agree, please do not use it.</p>
          <p><b className="text-ink">Eligibility.</b> You must be at least 18 years old and able to enter a binding contract under Indian law.</p>
          <p><b className="text-ink">Free service.</b> {OPERATOR} is provided free of charge. We may change, limit or stop features at any time, including the daily capacity of the AI assistant, which is shared between all users and is not guaranteed.</p>
          <p><b className="text-ink">Not financial advice.</b> {OPERATOR} and its AI assistant provide budgeting and spending insights from the records you enter. They are not professional financial, tax, legal or investment advice and do not replace a qualified adviser. AI answers can be wrong or incomplete; verify important figures yourself. The assistant cannot move money or change your records.</p>
          <p><b className="text-ink">Your account.</b> Provide a real email address, keep your password private and turn on two-factor login if you can. You are responsible for activity under your account.</p>
          <p><b className="text-ink">Acceptable use.</b> Do not attack, probe or overload the service; bypass rate limits or access controls; create accounts in bulk or by automated means; access anyone else’s data; or use the service for unlawful activity. We may disable accounts that break these rules, without notice where needed to protect the service or other users.</p>
          <p><b className="text-ink">Your data.</b> You own the financial records you enter. You can export them as CSV and delete your account and data at any time from Settings.</p>
          <p><b className="text-ink">No warranty; limited liability.</b> The service is provided “as is” and “as available”, without warranties of any kind. It is free, so, to the maximum extent allowed by law, we are not liable for indirect or consequential loss or for decisions you make based on the app’s figures or AI answers. Nothing here limits liability that cannot be limited by law.</p>
          <p><b className="text-ink">Changes and governing law.</b> We may update these terms and will change the date above; continued use means you accept the update. These terms are governed by the laws of India, and the courts at [your city], India have jurisdiction, subject to any mandatory consumer rights you have.</p>
        </Section>

        <Section id="privacy" title="Privacy Policy">
          <p>This policy explains how {OPERATOR_NAME} (“we”) handles your personal data under India’s Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000.</p>
          <p><b className="text-ink">What we collect.</b> Your name and email address, a salted bcrypt hash of your password (never the password itself), your two-factor settings (the authenticator secret is stored encrypted), and the transactions, budgets and AI chat messages you create. We also keep technical data needed for security: IP address (for rate limiting and abuse prevention), sign-in times, and admin audit logs.</p>
          <p><b className="text-ink">Why we use it (purposes).</b> To create and secure your account, show your dashboard and analytics, answer your questions with the AI assistant, send verification and password-reset emails, and prevent abuse. We do not sell your data, show ads or build marketing profiles.</p>
          <p><b className="text-ink">AI assistant.</b> When you chat with the assistant, we send the AI provider a summary of your figures (totals, category amounts, budget status) and your question. We do not send your password, session token, email address or transaction descriptions. Our AI providers are Groq and Google (Gemini API) or another provider we may configure. Free tiers of AI services may use prompts to improve their models, so do not type sensitive details into the chat.</p>
          <p><b className="text-ink">Who processes data for us.</b> Vercel (hosting), TiDB Cloud (database), Brevo or Resend (emails) and the AI providers above. Some of these process data outside India. Access to the admin panel is limited to the operator, requires two-factor authentication, and shows account details and usage counts only, never your transactions, budgets or chats.</p>
          <p><b className="text-ink">Cookies.</b> One essential, httpOnly cookie keeps you signed in. We use no advertising or analytics cookies.</p>
          <p><b className="text-ink">Retention.</b> We keep your data until you delete your account. Deleting the account removes your profile, transactions, budgets and chats from our database; short-lived security records (such as rate-limit counters) expire automatically, and encrypted provider backups may take a short time to roll off.</p>
          <p><b className="text-ink">Your rights.</b> You can access and export your data (Settings → Export), correct it in the app, erase it (Settings → Delete account), withdraw consent by deleting your account, and nominate another person to exercise your rights in case of death or incapacity by emailing us. You may also complain to the Data Protection Board of India after contacting us.</p>
          <p><b className="text-ink">Security.</b> Passwords are hashed, connections use HTTPS, 2FA secrets are encrypted, access is limited by authentication and rate limits, and every database query is scoped to the signed-in user. No system is perfectly secure. If a breach affecting your data occurs we will notify affected users and the authorities as the law requires.</p>
          <p><b className="text-ink">Children.</b> {OPERATOR} is for people aged 18 and over. We do not knowingly collect data from children; contact us and we will delete it.</p>
          <p><b className="text-ink">Grievance officer.</b> {GRIEVANCE_OFFICER}. We aim to acknowledge complaints within 48 hours and resolve them within 30 days.</p>
        </Section>
      </main>
    </div>
  );
}
