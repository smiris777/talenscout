// Shared helpers for the admin "Gesendete Mails" tab (client + server safe).

export interface SentEmailRow {
  id: string;
  sent_at: string | null;
  recipient_email: string | null;
  recipient_name: string | null;
  company_name: string | null;
  subject: string | null;
  status: string;
  error_message: string | null;
}

export interface SentEmailStats {
  total: number;
  uniqueRecipients: number;
  firstSentAt: string | null;
  lastSentAt: string | null;
}

/** Case-insensitive search over company name and recipient e-mail. */
export function filterSentEmails<T extends Pick<SentEmailRow, "company_name" | "recipient_email">>(
  rows: T[],
  query: string
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(
    (r) =>
      (r.company_name || "").toLowerCase().includes(q) ||
      (r.recipient_email || "").toLowerCase().includes(q)
  );
}

export function computeSentEmailStats(rows: Pick<SentEmailRow, "sent_at" | "recipient_email">[]): SentEmailStats {
  const recipients = new Set<string>();
  let first: string | null = null;
  let last: string | null = null;
  for (const r of rows) {
    if (r.recipient_email) recipients.add(r.recipient_email.trim().toLowerCase());
    if (r.sent_at) {
      if (!first || r.sent_at < first) first = r.sent_at;
      if (!last || r.sent_at > last) last = r.sent_at;
    }
  }
  return { total: rows.length, uniqueRecipients: recipients.size, firstSentAt: first, lastSentAt: last };
}
