import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SentEmailRow } from "@/lib/sent-emails";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 1000;

export function isUuid(value: string | null): value is string {
  return !!value && UUID_RE.test(value);
}

/** Returns a service-role client if the current user is an administrator, otherwise null. */
export async function getAdminSupabase(): Promise<SupabaseClient | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "administrator") return null;

  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

/** All successfully sent mails of one student, newest first (without body_html). */
export async function fetchSentEmails(admin: SupabaseClient, userId: string): Promise<SentEmailRow[]> {
  const rows: SentEmailRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("email_send_log")
      .select("id, sent_at, recipient_email, recipient_name, company_name, subject, status, error_message")
      .eq("user_id", userId)
      .eq("status", "sent")
      .order("sent_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data || []) as SentEmailRow[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}
