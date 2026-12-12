import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <article className="prose-none space-y-8">
      <header>
        <p className="text-sm font-medium text-brand-600">Legal</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--fg)] sm:text-4xl">Privacy Policy</h1>
        <p className="mt-3 text-sm text-[var(--fg-muted)]">Last updated: 12 December 2026</p>
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
          This is a draft policy for a private, single-owner application. It is provided for transparency and should be reviewed by a qualified legal professional before public production use.
        </div>
      </header>

      <Section title="1. Who we are">
        <p>Replyora is a private, single-owner Instagram automation dashboard operated by the owner of this workspace (&ldquo;Owner&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;). It is not a public SaaS product and is not offered as a multi-tenant subscription service.</p>
        <p><strong>Contact:</strong> <a className="text-brand-600 hover:underline" href="mailto:mrtau52@gmail.com">mrtau52@gmail.com</a></p>
      </Section>

      <Section title="2. What Replyora does">
        <p>Replyora connects to an Instagram Professional account using official Meta/Instagram APIs (with the owner&apos;s authorization) to automate comment replies and direct messages based on rules configured by the owner. It also stores event logs and analytics derived from real webhook/API events.</p>
      </Section>

      <Section title="3. Data we may receive and process">
        <ul>
          <li><strong>Instagram account data:</strong> Instagram user ID, username, account name/type, profile metadata, granted permissions/scopes, and token expiry information.</li>
          <li><strong>Webhook/event data:</strong> comment IDs, media IDs, timestamps, message IDs, postback/quick-reply payloads, and other event metadata sent by Meta webhooks.</li>
          <li><strong>Message content:</strong> comment text and message text that are necessary to evaluate automation rules and respond. Message bodies may be stored in logs only when needed and should be minimized/redacted where possible.</li>
          <li><strong>Contact identifiers:</strong> Instagram-scoped user IDs (IGSID) and usernames when provided by Meta. We do not assume usernames are always available.</li>
          <li><strong>Owner configuration data:</strong> automation rules, message templates, resource links, FAQ rules, and settings.</li>
          <li><strong>Technical data:</strong> server logs, IP addresses in hosting logs (handled by the hosting provider), browser/device information in normal web requests, and security/audit events.</li>
        </ul>
      </Section>

      <Section title="4. Why we process data">
        <ul>
          <li>To connect the owner&apos;s Instagram account and authenticate API requests.</li>
          <li>To receive and verify webhooks, match automation rules, and send configured replies/messages.</li>
          <li>To prevent duplicates, enforce safety limits, and troubleshoot errors.</li>
          <li>To show honest analytics and event logs to the owner.</li>
          <li>To maintain security, audit important actions, and comply with legal obligations.</li>
        </ul>
      </Section>

      <Section title="5. Where data is stored and who processes it">
        <p>Replyora uses third-party infrastructure to operate. Depending on configuration, data may be processed by:</p>
        <ul>
          <li><strong>Meta (Instagram/Graph APIs):</strong> provides the platform APIs and webhooks.</li>
          <li><strong>Supabase:</strong> database and storage (if configured by the owner).</li>
          <li><strong>Vercel (or chosen host):</strong> application hosting and serverless/runtime logs.</li>
          <li><strong>Optional flow action receivers:</strong> a configured HTTPS endpoint may receive an action name and internal job, automation and run IDs. Replyora does not include comment text or recipient IDs in these requests.</li>
          <li><strong>Optional AI provider:</strong> only when enabled and asked by the owner, receives the owner’s questions, automation names, rule metadata, matched keyword labels and aggregated statistics. Replyora does not include message content, raw events or contact identifiers from its database in those requests.</li>
          <li><strong>Google Drive / external link destinations:</strong> only when the owner chooses to share links; those services have their own policies.</li>
        </ul>
        <p>We do not sell personal data. We share data only with service providers necessary to operate the app, or when required by law.</p>
      </Section>

      <Section title="6. Security">
        <ul>
          <li>Owner-only access (no public sign-up).</li>
          <li>Access tokens are intended to be encrypted at rest using a server-side encryption key.</li>
          <li>Secrets are stored in server-side environment variables, not in browser code.</li>
          <li>Webhook signatures are verified using the Meta app secret.</li>
          <li>Database access should be protected by Row Level Security (RLS) and least privilege.</li>
        </ul>
        <p>No system is perfectly secure. If a security issue is discovered, contact <a className="text-brand-600 hover:underline" href="mailto:mrtau52@gmail.com">mrtau52@gmail.com</a>.</p>
      </Section>

      <Section title="7. Retention">
        <p>We keep data only as long as needed for the purposes above, unless a longer period is required by law or for legitimate security/audit reasons. Disconnecting stops unfinished flows and removes access tokens; it does not erase existing webhook receipts, queue records, flow history or logs. The owner can remove those records from the database or request deletion (see Data Deletion page).</p>
      </Section>

      <Section title="8. Your rights and requests">
        <p>Depending on your location, you may have rights to access, correct, or delete personal data. To make a request related to data processed by this Replyora installation, contact <a className="text-brand-600 hover:underline" href="mailto:mrtau52@gmail.com">mrtau52@gmail.com</a>. We may need to verify the request.</p>
      </Section>

      <Section title="9. Cookies and sessions">
        <p>Replyora uses essential cookies/session storage for owner authentication and OAuth state protection. These are security-related cookies (HttpOnly/Secure where applicable) and are not used for advertising.</p>
      </Section>

      <Section title="10. Children">
        <p>Replyora is not intended for children and should not be used to knowingly collect personal data from children. If you believe a child has provided personal data through this service, contact us for deletion.</p>
      </Section>

      <Section title="11. Meta platform data">
        <p>Replyora uses Meta/Instagram platform data in accordance with applicable Meta terms and policies. Data received from Meta is used only to provide the automation and analytics features configured by the owner.</p>
      </Section>

      <Section title="12. Changes">
        <p>We may update this policy. The “Last updated” date at the top indicates the latest revision.</p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold tracking-tight text-[var(--fg)]">{title}</h2>
      <div className="space-y-3 text-sm leading-7 text-[var(--fg-muted)] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_strong]:text-[var(--fg)]">
        {children}
      </div>
    </section>
  );
}
