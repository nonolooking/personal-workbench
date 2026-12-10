// Supabase Edge Function — 人生进度条只读日历订阅
// 部署：supabase functions deploy calendar-ics
// 订阅：/<supabase>/functions/v1/calendar-ics?token=<设置页生成的令牌>
// 数据按令牌从 workbench_data.data 读取，仅输出未完成待办、未来固定收支和每周课表。

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const PERIOD_TIME: Record<number, string> = {
  1: "8:10~8:20", 2: "8:20~9:00", 3: "9:35~10:15", 4: "10:30~11:10",
  5: "11:30~12:10", 6: "14:10~14:50", 7: "15:10~15:50", 8: "16:00~16:40",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });
}

function pad(n: number) { return String(n).padStart(2, "0"); }
function parts(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return { y: y || 1970, m: m || 1, d: d || 1 };
}
function iso(y: number, m: number, d: number) {
  return `${y}-${pad(m)}-${pad(d)}`;
}
function addDays(s: string, n: number) {
  const p = parts(s);
  const d = new Date(p.y, p.m - 1, p.d + n);
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
function lastDay(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}
function normTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${pad(h || 0)}:${pad(m || 0)}`;
}
function icsEscape(s: unknown) {
  return String(s ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
function icsFold(line: string) {
  if (line.length <= 72) return line;
  const out: string[] = [];
  let rest = line;
  while (rest.length > 72) { out.push(rest.slice(0, 72)); rest = " " + rest.slice(72); }
  out.push(rest);
  return out.join("\r\n");
}
function endTimeOf(time: string, given: string) {
  const add = (t: string, mins: number) => {
    const [h, m] = t.split(":").map(Number);
    const n = (h * 60 + m + mins) % (24 * 60);
    return `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
  };
  const end = given && given > time ? normTime(given) : add(time, 60);
  return `${end.replace(":", "")}00`;
}

type CalEvent = { id: string; title: string; time: string; endTime?: string };

function eventsForDate(data: any, dt: string): CalEvent[] {
  const out: CalEvent[] = [];
  for (const x of (data.todo || [])) {
    if (!x.done && (x.date || "") === dt) {
      out.push({ id: `todo-${x.id}`, title: x.title || "未命名任务", time: x.time ? normTime(x.time) : "" });
    }
  }
  const dow = ((new Date(dt + "T00:00:00").getDay() + 6) % 7) + 1;
  for (const x of (data.timetable || [])) {
    if ((+x.day) !== dow) continue;
    let time = "", endTime = "";
    if (x.customSlot) { time = normTime(x.startTime || ""); endTime = normTime(x.endTime || ""); }
    else { const rt = (PERIOD_TIME[x.period] || "").split("~"); time = normTime(rt[0] || ""); endTime = normTime(rt[1] || ""); }
    out.push({ id: `class-${x.id}`, title: x.subject || "课程", time, endTime });
  }
  const ym = dt.slice(0, 7);
  for (const r of (data.recurring || [])) {
    if (r.active === false) continue;
    if (r.sinceYM && ym < r.sinceYM) continue;
    if (r.endYM && ym > r.endYM) continue;
    const last = lastDay(ym), day = r.day === "L" ? last : (+r.day || 1);
    if (day < 1 || day > last || iso(+ym.slice(0, 4), +ym.slice(5, 7), day) !== dt) continue;
    if ((data.money || []).some((x: any) => x.recId === r.id && x.recYM === ym)) continue;
    out.push({ id: `rec-${r.id}`, title: `${r.title || "固定收支"}${r.type === "income" ? " · 收" : " · 支"}`, time: "" });
  }
  return out;
}

function buildICS(data: any) {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Life Progress Bar//Unified Calendar//CN",
    "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:人生进度条",
  ];
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const today = new Date();
  const start = addDays(iso(today.getFullYear(), today.getMonth() + 1, today.getDate()), -30);
  const end = addDays(start, 395);
  let d = start, guard = 0;
  while (d <= end && guard++ < 420) {
    for (const e of eventsForDate(data, d)) {
      lines.push("BEGIN:VEVENT");
      lines.push(`UID:${e.id}-${d}@lifeprogress.local`);
      lines.push(`DTSTAMP:${stamp}`);
      lines.push(`DTSTART${e.time ? "" : ";VALUE=DATE"}:${d.replace(/-/g, "")}${e.time ? "T" + e.time.replace(":", "") + "00" : ""}`);
      if (e.time) lines.push(`DTEND:${d.replace(/-/g, "")}T${endTimeOf(e.time, e.endTime || "")}`);
      lines.push(`SUMMARY:${icsEscape(`[人生进度条] ${e.title}`)}`);
      lines.push("DESCRIPTION:来自人生进度条 · 只读订阅");
      lines.push("END:VEVENT");
    }
    d = addDays(d, 1);
  }
  lines.push("END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const token = (new URL(req.url).searchParams.get("token") || "").trim();
  if (!token) return json({ error: "missing token" }, 400);
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: "server not configured" }, 500);

  // 不用 PostgREST 的 JSONB 过滤语法（-> 会把值当 JSON，带引号容易匹配失败），
  // 直接取回数据列后在函数内按令牌查找，稳定且便于排错。
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/workbench_data?select=data&limit=1000`,
    { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } },
  );
  if (!res.ok) return json({ error: "data lookup failed" }, 502);
  const rows = await res.json();
  if (!Array.isArray(rows)) return json({ error: "data lookup failed" }, 502);
  const row = rows.find(r => (r.data || {}).__calToken === token);
  if (!row) return json({ error: "invalid token" }, 404);

  return new Response(buildICS(row.data || {}), {
    headers: { ...CORS, "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" },
  });
});
