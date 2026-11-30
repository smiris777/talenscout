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

/** A row as shown in the list: `mailsToCompany` = how many mails went to that company in total. */
export type SentEmailListRow = SentEmailRow & { mailsToCompany: number };

export interface SentEmailFilters {
  /** Search over company name and recipient e-mail. */
  q?: string;
  /** Only the first mail per company. */
  unique?: boolean;
  /** Inclusive day range, "YYYY-MM-DD" in Berlin time. */
  from?: string;
  to?: string;
}

export interface SentEmailStats {
  total: number;
  uniqueRecipients: number;
  uniqueCompanies: number;
  firstSentAt: string | null;
  lastSentAt: string | null;
}

/** Normalised company name used to detect "same company" (case, spaces, punctuation ignored). */
export function normalizeCompany(name: string | null | undefined): string {
  return (name || "").toLowerCase().replace(/[^a-z0-9äöüß]+/g, "");
}

function companyKey(r: Pick<SentEmailRow, "id" | "company_name" | "recipient_email">): string {
  return normalizeCompany(r.company_name) || (r.recipient_email || "").trim().toLowerCase() || r.id;
}

const berlinDayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
});

/** "YYYY-MM-DD" of a timestamp in Berlin time. */
export function berlinDay(iso: string): string {
  return berlinDayFmt.format(new Date(iso));
}

function byTimeAsc(a: SentEmailRow, b: SentEmailRow) {
  const ta = a.sent_at ? Date.parse(a.sent_at) : Infinity;
  const tb = b.sent_at ? Date.parse(b.sent_at) : Infinity;
  return ta - tb;
}

/**
 * Applies the tab's filters. Rows come back newest first.
 * "unique" keeps only the very first mail ever sent to each company (decided
 * before search/date filters, so later mails never show up).
 */
export function applySentEmailFilters(rows: SentEmailRow[], f: SentEmailFilters): SentEmailListRow[] {
  const asc = [...rows].sort(byTimeAsc);

  const perCompany = new Map<string, number>();
  for (const r of asc) {
    const k = companyKey(r);
    perCompany.set(k, (perCompany.get(k) || 0) + 1);
  }

  let list: SentEmailListRow[];
  if (f.unique) {
    const seen = new Set<string>();
    list = [];
    for (const r of asc) {
      const k = companyKey(r);
      if (seen.has(k)) continue;
      seen.add(k);
      list.push({ ...r, mailsToCompany: perCompany.get(k) || 1 });
    }
  } else {
    list = asc.map((r) => ({ ...r, mailsToCompany: perCompany.get(companyKey(r)) || 1 }));
  }

  const q = (f.q || "").trim().toLowerCase();
  if (q) {
    list = list.filter(
      (r) =>
        (r.company_name || "").toLowerCase().includes(q) ||
        (r.recipient_email || "").toLowerCase().includes(q)
    );
  }

  if (f.from || f.to) {
    list = list.filter((r) => {
      if (!r.sent_at) return false;
      const day = berlinDay(r.sent_at);
      if (f.from && day < f.from) return false;
      if (f.to && day > f.to) return false;
      return true;
    });
  }

  return list.reverse();
}

export function computeSentEmailStats(rows: SentEmailRow[]): SentEmailStats {
  const recipients = new Set<string>();
  const companies = new Set<string>();
  let first: number | null = null;
  let last: number | null = null;
  for (const r of rows) {
    if (r.recipient_email) recipients.add(r.recipient_email.trim().toLowerCase());
    companies.add(companyKey(r));
    if (r.sent_at) {
      const t = Date.parse(r.sent_at);
      if (first === null || t < first) first = t;
      if (last === null || t > last) last = t;
    }
  }
  return {
    total: rows.length,
    uniqueRecipients: recipients.size,
    uniqueCompanies: companies.size,
    firstSentAt: first === null ? null : new Date(first).toISOString(),
    lastSentAt: last === null ? null : new Date(last).toISOString(),
  };
}
