import { NextResponse } from "next/server";
import { fetchSentEmails, getAdminSupabase, isUuid } from "@/lib/sent-emails-server";

export const runtime = "nodejs";

// GET ?userId=<uuid>  → list of sent mails for a student (no body)
// GET ?id=<uuid>      → a single sent mail including body_html
export async function GET(request: Request) {
  const admin = await getAdminSupabase();
  if (!admin) return NextResponse.json({ error: "Nicht autorisiert" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const userId = searchParams.get("userId");

  try {
    if (id) {
      if (!isUuid(id)) return NextResponse.json({ error: "Ungueltige ID" }, { status: 400 });
      const { data, error } = await admin
        .from("email_send_log")
        .select("id, sent_at, recipient_email, recipient_name, company_name, subject, status, body_html")
        .eq("id", id)
        .eq("status", "sent")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "Mail nicht gefunden" }, { status: 404 });
      return NextResponse.json({ email: data });
    }

    if (!isUuid(userId)) return NextResponse.json({ error: "userId fehlt" }, { status: 400 });
    const emails = await fetchSentEmails(admin, userId);
    return NextResponse.json({ emails });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Fehler" }, { status: 500 });
  }
}
