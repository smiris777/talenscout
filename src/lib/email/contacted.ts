import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeCompany } from "@/lib/sent-emails";

const PAGE_SIZE = 1000;

export interface ContactedCompanies {
  emails: Set<string>;
  companies: Set<string>;
  /** True if the company (by e-mail or normalised name) was already contacted. */
  has(email: string | null | undefined, companyName: string | null | undefined): boolean;
  /** Remember a target picked in this run so the same company isn't picked twice. */
  add(email: string | null | undefined, companyName: string | null | undefined): void;
}

/**
 * Everything a student has ever sent to (all statuses, like before).
 * Pages through email_send_log — a plain select is capped at 1000 rows by
 * Supabase, which made students with >1000 mails re-contact old companies.
 */
export async function getContactedCompanies(
  supabase: SupabaseClient,
  userId: string
): Promise<ContactedCompanies> {
  const emails = new Set<string>();
  const companies = new Set<string>();

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("email_send_log")
      .select("id, recipient_email, company_name")
      .eq("user_id", userId)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    // Fail closed: without the full history we must not send.
    if (error) throw new Error("email_send_log lesen fehlgeschlagen: " + error.message);
    for (const r of data || []) {
      if (r.recipient_email) emails.add(String(r.recipient_email).trim().toLowerCase());
      const c = normalizeCompany(r.company_name);
      if (c) companies.add(c);
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  return {
    emails,
    companies,
    has(email, companyName) {
      const e = (email || "").trim().toLowerCase();
      const c = normalizeCompany(companyName);
      return (!!e && emails.has(e)) || (!!c && companies.has(c));
    },
    add(email, companyName) {
      const e = (email || "").trim().toLowerCase();
      const c = normalizeCompany(companyName);
      if (e) emails.add(e);
      if (c) companies.add(c);
    },
  };
}
