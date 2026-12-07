const enc = new TextEncoder();
function unb64(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s + "=".repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
}
async function valid(token, secret) {
  try {
    const [payload, signature] = token.split(".");
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (!await crypto.subtle.verify("HMAC", key, unb64(signature), enc.encode(payload))) return false;
    const data = JSON.parse(new TextDecoder().decode(unb64(payload)));
    return Number.isFinite(data.exp) && data.exp > Date.now();
  } catch { return false; }
}
export async function onRequestGet({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (!env.ADMIN_SESSION_SECRET || !env.ANALYTICS_DB) return Response.json({ error: "not_configured" }, { status: 503, headers });
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)lab_admin=([^;]+)/);
  if (!match || !await valid(match[1], env.ADMIN_SESSION_SECRET)) return Response.json({ error: "unauthorized" }, { status: 401, headers });
  try {
    const db = env.ANALYTICS_DB;
    const [totals, daily, popular, countries, cities, devices, referrers, reports] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS events, COUNT(DISTINCT CASE WHEN event_type='pageview' AND occurred_at >= datetime('now','-29 days') THEN session_hash END) AS visitors, SUM(CASE WHEN event_type='pageview' THEN 1 ELSE 0 END) AS pageviews, SUM(CASE WHEN event_type='experiment_open' THEN 1 ELSE 0 END) AS experiment_opens, MAX(occurred_at) AS last_updated FROM events").all(),
      db.prepare("SELECT substr(occurred_at,1,10) AS day, COUNT(*) AS views FROM events WHERE event_type='pageview' AND occurred_at >= datetime('now','-29 days') GROUP BY day ORDER BY day").all(),
      db.prepare("SELECT experiment_id, COUNT(*) AS opens FROM events WHERE event_type='experiment_open' AND experiment_id IS NOT NULL GROUP BY experiment_id ORDER BY opens DESC LIMIT 12").all(),
      db.prepare("SELECT COALESCE(country,'غير محدد') AS country, COUNT(DISTINCT session_hash) AS visitors FROM events WHERE event_type='pageview' GROUP BY country ORDER BY visitors DESC LIMIT 12").all(),
      db.prepare("SELECT COALESCE(city,'مدينة غير محددة') AS city, COALESCE(region,'منطقة غير محددة') AS region, COALESCE(country,'دولة غير محددة') AS country, COUNT(DISTINCT session_hash) AS visitors FROM events WHERE event_type='pageview' GROUP BY city, region, country ORDER BY visitors DESC LIMIT 30").all(),
      db.prepare("SELECT COALESCE(device_type,'غير محدد') AS device, COUNT(DISTINCT session_hash) AS visitors FROM events WHERE event_type='pageview' GROUP BY device_type ORDER BY visitors DESC").all(),
      db.prepare("SELECT COALESCE(referrer_host,'زيارة مباشرة') AS referrer, COUNT(*) AS visits FROM events WHERE event_type='pageview' GROUP BY referrer_host ORDER BY visits DESC LIMIT 10").all(),
      db.prepare("SELECT occurred_at, experiment_id, page_path FROM events WHERE event_type='report' ORDER BY occurred_at DESC LIMIT 100").all()
    ]);
    return Response.json({
      totals: totals.results?.[0] || {},
      daily: daily.results || [],
      popular: popular.results || [],
      countries: countries.results || [],
      cities: cities.results || [],
      devices: devices.results || [],
      referrers: referrers.results || [],
      reports: reports.results || []
    }, { headers });
  } catch {
    return Response.json({ error: "analytics_unavailable" }, { status: 503, headers });
  }
}