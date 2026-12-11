import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <article className="space-y-8">
      <header>
        <p className="text-sm font-medium text-brand-600">Legal</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--fg)] sm:text-4xl">Terms of Service</h1>
        <p className="mt-3 text-sm text-[var(--fg-muted)]">Last updated: 11 December 2026</p>
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
          This is a draft terms document for a private, single-owner application. It is not legal advice and should be reviewed before public production use.
        </div>
      </header>

      <Section title="1. About Replyora">
        <p>Replyora is a private, single-owner Instagram automation dashboard. It is provided for the owner&apos;s own use to manage Instagram comment/message automations using official Meta APIs. It is not a public SaaS platform, does not offer public sign-up, and does not sell subscriptions.</p>
      </Section>

      <Section title="2. Eligibility and account responsibility">
        <p>You must have the authority to manage the connected Instagram account and Meta app configuration. You are responsible for keeping login credentials, environment secrets, and connected accounts secure.</p>
      </Section>

      <Section title="3. Acceptable use">
        <p>You agree not to use Replyora to:</p>
        <ul>
          <li>Send spam, unsolicited bulk messages, or deceptive messages.</li>
          <li>Harass, threaten, or abuse others.</li>
          <li>Violate Meta/Instagram terms, policies, or applicable laws.</li>
          <li>Collect data through scraping, unofficial APIs, or unauthorized means.</li>
          <li>Misrepresent follow status, verification, or endorsements.</li>
          <li>Distribute malware, illegal content, or infringing material.</li>
          <li>Attempt to bypass platform rate limits, permissions, or security controls.</li>
        </ul>
      </Section>

      <Section title="4. Third-party platforms and limits">
        <p>Replyora depends on third-party services including Meta/Instagram, hosting, and database providers. Features may be unavailable, limited, or changed by those providers. Meta API permissions, App Review, rate limits, messaging windows, and policy enforcement apply.</p>
        <p>Replyora does not guarantee message delivery, availability, or platform approval.</p>
      </Section>

      <Section title="5. Resource links and content">
        <p>You are responsible for the content and links you send through automations (including Google Drive links). You must ensure you have the rights to share the content and that the sharing settings are appropriate. Replyora does not make your files private.</p>
      </Section>

      <Section title="6. No warranties">
        <p>Replyora is provided &quot;as is&quot; and &quot;as available&quot; without warranties of any kind, to the extent permitted by law. We do not warrant uninterrupted operation, error-free delivery, or compatibility with future Meta platform changes.</p>
      </Section>

      <Section title="7. Limitation of liability">
        <p>To the maximum extent permitted by law, the owner/operator of Replyora will not be liable for indirect, incidental, special, consequential, or punitive damages, or for loss of data, profits, goodwill, or business opportunities arising from use of the service.</p>
      </Section>

      <Section title="8. Termination and disconnection">
        <p>You may stop using Replyora at any time by disconnecting the Instagram account and removing the deployment/environment configuration. The owner may suspend or disable the service for maintenance, security, or compliance reasons.</p>
      </Section>

      <Section title="9. Changes">
        <p>These terms may be updated. The &quot;Last updated&quot; date indicates the latest revision.</p>
      </Section>

      <Section title="10. Contact">
        <p>For questions, contact: <a className="text-brand-600 hover:underline" href="mailto:mrtau52@gmail.com">mrtau52@gmail.com</a></p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold tracking-tight text-[var(--fg)]">{title}</h2>
      <div className="space-y-3 text-sm leading-7 text-[var(--fg-muted)] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
