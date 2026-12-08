// mail-feed — Supabase edge function (deploy with "Verify JWT" OFF).
// Power Automate's standard RSS connector reads waiting mails from here and,
// after sending each one, opens its link, which moves the mail to Sent.
//   GET ?k=<feed key>                      RSS of waiting mails
//   GET ?k=<feed key>&ack=<name>&to=Sent   move one mail to Sent (or Held)
// Each item: title = subject, summary = HTML body,
// categories = [kind, To, Cc ("-" if none), sender].
// Mails that fail the safety check are moved to Held and never listed.

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "https://qsawzayfrbimcdmxfqnh.supabase.co";
const SB_KEY = "sb_publishable_CCygZAVGepB4G0BFVP9sbg_d2AcfaDv"; // public key; the RPCs check the feed key
const SENDER_REMIND = "EverBankFARPeopleOps@protivitimf.onmicrosoft.com";
const SENDER_REPORT = "EverBankFARReports1@protivitimf.onmicrosoft.com";
const ALLOWED = /@(protivitiglobal\.in|protiviti\.com|protivitimf\.onmicrosoft\.com)$/i;

async function rpc(fn: string, body: unknown) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  return await r.json();
}

async function gunzip(b64: string): Promise<string> {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(s).text();
}

const x = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cdata = (s: string) => "<![CDATA[" + String(s ?? "").split("]]>").join("]]]]><![CDATA[>") + "]]>";
const addrs = (s: string) => String(s ?? "").split(/[;,]/).map((a) => a.trim()).filter(Boolean);

function rss(items: string, self: string) {
  return `<?xml version="1.0" encoding="utf-8"?>\n<rss version="2.0"><channel><title>People Ops mail</title><link>${x(self)}</link><description>Waiting mails</description>${items}</channel></rss>`;
}
const xml = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const k = u.searchParams.get("k") ?? "";
  const base = `${SB_URL}/functions/v1/mail-feed`;
  try {
    const ack = u.searchParams.get("ack");
    if (ack) {
      const to = u.searchParams.get("to") === "Held" ? "Held" : "Sent";
      await rpc("mail_ack", { p_key: k, p_name: ack, p_to: to });
      return xml(rss("", base));
    }
    const rows: { name: string; gz: string; at: string }[] = await rpc("mail_feed", { p_key: k });
    let items = "";
    for (const row of rows) {
      let m: Record<string, unknown> = {};
      try { m = JSON.parse(await gunzip(row.gz)); } catch { m = {}; }
      const file = row.name.split("/").pop() ?? "";
      const isRemind = row.name.startsWith("Outbox/Remind/") && file.startsWith("Remind - ") && m.kind === "remind";
      const isReport = row.name.startsWith("Outbox/Ready/") && /^(Daily|Weekly) - /.test(file) && /^EverBank FAR — (Daily|Weekly) production report/.test(String(m.subject ?? ""));
      const to = addrs(String(m.mailTo ?? "")), cc = addrs(String(m.mailCc ?? ""));
      const okAddr = to.length > 0 && to.length <= 60 && [...to, ...cc].every((a) => ALLOWED.test(a));
      const html = String(m.html ?? "");
      if (!(isRemind || isReport) || !okAddr || !html || !m.subject) {
        await rpc("mail_ack", { p_key: k, p_name: row.name, p_to: "Held" });
        continue;
      }
      const link = `${base}?k=${encodeURIComponent(k)}&ack=${encodeURIComponent(row.name)}&to=Sent`;
      items += `<item><guid isPermaLink="false">${x(row.name)}</guid><title>${x(String(m.subject))}</title>` +
        `<link>${x(link)}</link><pubDate>${new Date(row.at).toUTCString()}</pubDate>` +
        `<category>${isRemind ? "remind" : "report"}</category><category>${x(to.join(";"))}</category>` +
        `<category>${x(cc.length ? cc.join(";") : "-")}</category><category>${isRemind ? SENDER_REMIND : SENDER_REPORT}</category>` +
        `<description>${cdata(html)}</description></item>`;
    }
    return xml(rss(items, base));
  } catch (e) {
    // Never echo the key or the error detail; an empty feed sends nothing.
    console.error(String((e as Error).message ?? e));
    return xml(rss("", base), /Not allowed|403|401/.test(String(e)) ? 403 : 200);
  }
});
