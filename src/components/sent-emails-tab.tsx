"use client";

import { useEffect, useMemo, useState } from "react";
import {
  applySentEmailFilters,
  computeSentEmailStats,
  type SentEmailRow,
} from "@/lib/sent-emails";

const PAGE = 50;

function fmtDateTime(iso: string | null) {
  if (!iso) return "–";
  return new Date(iso).toLocaleString("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function fmtDate(iso: string | null) {
  if (!iso) return "–";
  return new Date(iso).toLocaleDateString("de-DE", {
    timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric",
  });
}

export function SentEmailsTab({ userId, studentName }: { userId: string; studentName: string }) {
  const [emails, setEmails] = useState<SentEmailRow[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [unique, setUnique] = useState(true);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [bodies, setBodies] = useState<Record<string, string | null>>({});
  const [bodyError, setBodyError] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    setEmails(null);
    setError("");
    fetch(`/api/admin/sent-emails?userId=${encodeURIComponent(userId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || "Fehler beim Laden");
        setEmails(data.emails || []);
      })
      .catch((e) => !cancelled && setError(e.message || "Fehler beim Laden"));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const stats = useMemo(() => computeSentEmailStats(emails || []), [emails]);
  const filters = useMemo(() => ({ q: search, unique, from: from || undefined, to: to || undefined }), [search, unique, from, to]);
  const filtered = useMemo(() => applySentEmailFilters(emails || [], filters), [emails, filters]);
  const filterActive = !!(search.trim() || from || to);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE));
  const pageStart = page * PAGE;
  const pageRows = filtered.slice(pageStart, pageStart + PAGE);

  useEffect(() => setPage(0), [filters]);

  function goToPage(p: number) {
    setPage(p);
    setOpenId(null);
  }

  async function toggleRow(id: string) {
    if (openId === id) {
      setOpenId(null);
      return;
    }
    setOpenId(id);
    if (id in bodies) return;
    try {
      const res = await fetch(`/api/admin/sent-emails?id=${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Fehler beim Laden");
      setBodies((b) => ({ ...b, [id]: data.email?.body_html ?? null }));
    } catch (e) {
      setBodyError((b) => ({ ...b, [id]: e instanceof Error ? e.message : "Fehler beim Laden" }));
    }
  }

  const exportParams = new URLSearchParams({ userId, name: studentName });
  if (search.trim()) exportParams.set("q", search.trim());
  if (unique) exportParams.set("unique", "1");
  if (from) exportParams.set("from", from);
  if (to) exportParams.set("to", to);
  const exportHref = `/api/admin/sent-emails/export?${exportParams.toString()}`;

  function resetFilters() {
    setSearch("");
    setFrom("");
    setTo("");
    setUnique(true);
  }

  if (error) {
    return <div className="p-3 rounded-xl text-sm bg-red-50 text-red-700 border border-red-100">{error}</div>;
  }

  if (!emails) {
    return (
      <div className="py-20 text-center">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-gray-400 mt-3">Gesendete Mails werden geladen...</p>
      </div>
    );
  }

  const inputCls =
    "px-3 py-2 text-sm rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400";

  return (
    <div className="space-y-4">
      {/* ── Kennzahlen ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="text-center p-3 rounded-xl bg-blue-50">
          <div className="text-xl font-bold text-blue-600">{stats.total.toLocaleString("de-DE")}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Gesendet</div>
        </div>
        <div className="text-center p-3 rounded-xl bg-teal-50">
          <div className="text-xl font-bold text-teal-600">{stats.uniqueCompanies.toLocaleString("de-DE")}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Verschiedene Firmen</div>
        </div>
        <div className="text-center p-3 rounded-xl bg-emerald-50">
          <div className="text-xl font-bold text-emerald-600">{stats.uniqueRecipients.toLocaleString("de-DE")}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Verschiedene Empfänger</div>
        </div>
        <div className="text-center p-3 rounded-xl bg-violet-50">
          <div className="text-sm font-bold text-violet-600 py-1">
            {stats.firstSentAt ? `${fmtDate(stats.firstSentAt)} – ${fmtDate(stats.lastSentAt)}` : "–"}
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5">Zeitraum (erste bis letzte Mail)</div>
        </div>
      </div>

      {/* ── Filter ── */}
      <div className="p-3 rounded-xl border border-gray-100 bg-gray-50/60 space-y-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Suche nach Firma oder E-Mail..."
          className={`w-full ${inputCls} bg-white`}
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-gray-500">
            Von
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} bg-white py-1.5`} />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-gray-500">
            Bis
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={`${inputCls} bg-white py-1.5`} />
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none sm:ml-auto">
            <input
              type="checkbox"
              checked={unique}
              onChange={(e) => setUnique(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600"
            />
            Jede Firma nur einmal (erste Mail)
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-gray-500">
            {filtered.length.toLocaleString("de-DE")} Mails angezeigt
            {(filterActive || !unique) && (
              <button onClick={resetFilters} className="ml-2 text-blue-600 hover:underline">
                Filter zurücksetzen
              </button>
            )}
          </p>
          <a
            href={exportHref}
            download
            aria-disabled={filtered.length === 0}
            className={`flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-xl shadow-sm transition-all ${
              filtered.length === 0 ? "bg-gray-300 pointer-events-none" : "bg-green-600 hover:bg-green-700"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
            </svg>
            Als Excel exportieren
          </a>
        </div>
      </div>

      {/* ── Liste ── */}
      {filtered.length === 0 ? (
        <div className="py-12 text-center text-sm text-gray-400">
          {emails.length === 0 ? "Noch keine Mails gesendet." : "Keine Treffer für diese Filter."}
        </div>
      ) : (
        <div className="rounded-xl border border-gray-100 overflow-hidden">
          <table className="w-full text-sm table-fixed">
            <thead className="bg-gray-50 text-[11px] uppercase tracking-wide text-gray-400">
              <tr>
                <th className="text-left font-medium px-3 py-2 w-32">Gesendet</th>
                <th className="text-left font-medium px-3 py-2">Firma / E-Mail</th>
                <th className="text-left font-medium px-3 py-2 hidden sm:table-cell">Betreff</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((m) => (
                <SentEmailRowView
                  key={m.id}
                  mail={m}
                  open={openId === m.id}
                  onToggle={() => toggleRow(m.id)}
                  body={bodies[m.id]}
                  bodyLoaded={m.id in bodies}
                  bodyError={bodyError[m.id]}
                />
              ))}
            </tbody>
          </table>
          {pageCount > 1 && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-gray-100 bg-gray-50/60">
              <button
                onClick={() => goToPage(page - 1)}
                disabled={page === 0}
                className="px-3 py-1.5 text-sm font-medium rounded-lg text-blue-600 hover:bg-blue-50 disabled:text-gray-300 disabled:hover:bg-transparent"
              >
                ← Vorherige 50
              </button>
              <span className="text-xs text-gray-500">
                {(pageStart + 1).toLocaleString("de-DE")}–{(pageStart + pageRows.length).toLocaleString("de-DE")} von{" "}
                {filtered.length.toLocaleString("de-DE")}
              </span>
              <button
                onClick={() => goToPage(page + 1)}
                disabled={page >= pageCount - 1}
                className="px-3 py-1.5 text-sm font-medium rounded-lg text-blue-600 hover:bg-blue-50 disabled:text-gray-300 disabled:hover:bg-transparent"
              >
                Nächste 50 →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SentEmailRowView({
  mail,
  open,
  onToggle,
  body,
  bodyLoaded,
  bodyError,
}: {
  mail: SentEmailRow;
  open: boolean;
  onToggle: () => void;
  body: string | null | undefined;
  bodyLoaded: boolean;
  bodyError?: string;
}) {
  return (
    <>
      <tr
        onClick={onToggle}
        className={`border-t border-gray-100 cursor-pointer align-top ${open ? "bg-blue-50/60" : "hover:bg-gray-50"}`}
      >
        <td className="px-3 py-2 text-xs text-gray-500 whitespace-nowrap">{fmtDateTime(mail.sent_at)}</td>
        <td className="px-3 py-2 min-w-0">
          <div className="font-medium text-gray-800 truncate">{mail.company_name || "–"}</div>
          <div className="text-xs text-gray-400 truncate">
            {mail.recipient_name ? `${mail.recipient_name} · ` : ""}
            {mail.recipient_email || "–"}
          </div>
          <div className="text-xs text-gray-500 truncate sm:hidden mt-0.5">{mail.subject || ""}</div>
        </td>
        <td className="px-3 py-2 text-gray-600 truncate hidden sm:table-cell">{mail.subject || "–"}</td>
      </tr>
      {open && (
        <tr className="bg-blue-50/30">
          <td colSpan={3} className="px-3 pb-3 pt-1">
            {bodyError ? (
              <p className="text-sm text-red-600 py-3">{bodyError}</p>
            ) : !bodyLoaded ? (
              <p className="text-sm text-gray-400 py-3">Mailtext wird geladen...</p>
            ) : !body ? (
              <p className="text-sm text-gray-400 py-3">Für diese Mail ist kein Text gespeichert.</p>
            ) : (
              <iframe
                title={`Mail an ${mail.company_name || mail.recipient_email || ""}`}
                sandbox=""
                referrerPolicy="no-referrer"
                srcDoc={body}
                className="w-full h-[480px] rounded-lg border border-gray-200 bg-white"
              />
            )}
          </td>
        </tr>
      )}
    </>
  );
}
