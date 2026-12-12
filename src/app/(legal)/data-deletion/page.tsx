import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Data Deletion" };

export default function DataDeletionPage() {
  return (
    <article className="space-y-8">
      <header>
        <p className="text-sm font-medium text-brand-600">Legal</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--fg)] sm:text-4xl">Data Deletion Instructions</h1>
        <p className="mt-3 text-sm text-[var(--fg-muted)]">Last updated: 11 December 2026</p>
      </header>

      <Section title="How to request deletion">
        <p>If you want data associated with this Replyora installation deleted, you can use one of the options below.</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li><strong>Email request:</strong> send an email to <a className="text-brand-600 hover:underline" href="mailto:mrtau52@gmail.com">mrtau52@gmail.com</a> with the subject “Replyora Data Deletion Request”. Include the Instagram username/ID involved and any relevant details so we can locate the data.</li>
          <li><strong>Owner action (for the connected account):</strong> the owner can disconnect the Instagram account in Settings, which deletes stored access tokens and stops automations. The owner can also delete records from the database.</li>
          <li><strong>Meta app removal:</strong> you can remove the app from your Meta/Instagram account settings. If a Meta data deletion callback is configured, Replyora will process the request according to Meta&apos;s callback requirements.</li>
        </ol>
      </Section>

      <Section title="What gets deleted">
        <ul>
          <li>Stored Instagram access tokens (on disconnect/deletion).</li>
          <li>Connected account records (on request).</li>
          <li>Automation/event/contact records associated with the account (on request, unless retention is required for security/legal reasons).</li>
        </ul>
      </Section>

      <Section title="Timeline">
        <p>We aim to acknowledge deletion requests within 7 days and complete deletion within 30 days, unless a longer period is required by law or for legitimate security purposes.</p>
      </Section>

      <Section title="Confirmation">
        <p>After a deletion request is processed, we can confirm deletion by email. For Meta-initiated callback requests, a confirmation code/status URL may be provided.</p>
        <p className="text-sm">Status lookup page: <Link className="text-brand-600 hover:underline" href="/data-deletion/status">/data-deletion/status</Link></p>
      </Section>

      <Section title="Contact">
        <p>Email: <a className="text-brand-600 hover:underline" href="mailto:mrtau52@gmail.com">mrtau52@gmail.com</a></p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold tracking-tight text-[var(--fg)]">{title}</h2>
      <div className="space-y-3 text-sm leading-7 text-[var(--fg-muted)] [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_strong]:text-[var(--fg)]">
        {children}
      </div>
    </section>
  );
}
