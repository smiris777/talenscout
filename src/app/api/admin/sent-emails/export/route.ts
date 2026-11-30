import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { fetchSentEmails, getAdminSupabase, isUuid } from "@/lib/sent-emails-server";
import { applySentEmailFilters } from "@/lib/sent-emails";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const runtime = "nodejs";

// GET ?userId=<uuid>&q=<search>&unique=1&from=YYYY-MM-DD&to=YYYY-MM-DD&name=<student name>
// → .xlsx of sent mails, filtered exactly like the admin tab
export async function GET(request: Request) {
  const admin = await getAdminSupabase();
  if (!admin) return NextResponse.json({ error: "Nicht autorisiert" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");
  const q = searchParams.get("q") || "";
  const unique = searchParams.get("unique") === "1";
  const fromParam = searchParams.get("from") || "";
  const toParam = searchParams.get("to") || "";
  const from = DAY_RE.test(fromParam) ? fromParam : undefined;
  const to = DAY_RE.test(toParam) ? toParam : undefined;
  const studentName = searchParams.get("name") || "student";
  if (!isUuid(userId)) return NextResponse.json({ error: "userId fehlt" }, { status: 400 });

  try {
    const rows = applySentEmailFilters(await fetchSentEmails(admin, userId), { q, unique, from, to });

    const wb = new ExcelJS.Workbook();
    wb.created = new Date();
    const ws = wb.addWorksheet("Gesendete Mails", { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = [
      { header: "Gesendet am", key: "sent_at", width: 20, style: { numFmt: "dd.mm.yyyy hh:mm" } },
      { header: "Firma", key: "company_name", width: 36 },
      { header: "Empfaenger", key: "recipient_name", width: 26 },
      { header: "E-Mail", key: "recipient_email", width: 36 },
      { header: "Betreff", key: "subject", width: 60 },
      { header: "Mails an diese Firma", key: "mailsToCompany", width: 20 },
    ];
    ws.getRow(1).font = { bold: true };
    ws.autoFilter = { from: "A1", to: "F1" };

    for (const r of rows) {
      ws.addRow({
        // Excel has no time zones: write Berlin wall-clock time as a "UTC" date
        sent_at: r.sent_at ? toBerlinWallClock(new Date(r.sent_at)) : null,
        company_name: r.company_name || "",
        recipient_name: r.recipient_name || "",
        recipient_email: r.recipient_email || "",
        subject: r.subject || "",
        mailsToCompany: r.mailsToCompany,
      });
    }

    const buffer = await wb.xlsx.writeBuffer();
    const safeName = studentName.replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g, "_").slice(0, 60) || "student";
    const date = new Date().toISOString().slice(0, 10);
    const filename = `gesendete-mails_${safeName}_${date}.xlsx`;

    return new Response(buffer as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export fehlgeschlagen" }, { status: 500 });
  }
}

function toBerlinWallClock(d: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")));
}
