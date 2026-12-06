export async function onRequestPost({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (request.method !== "POST") return new Response(null, { status: 405, headers });
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (origin !== requestUrl.origin || request.headers.get("Sec-Fetch-Site") !== "same-origin") {
    return new Response(null, { status: 403, headers });
  }
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return new Response(null, { status: 413, headers });
    body = JSON.parse(raw);
  } catch { return new Response(null, { status: 400, headers }); }
  const type = body?.type, session = body?.session;
  const page = typeof body?.page === "string" ? body.page.slice(0, 180) : "/";
  const experiment = typeof body?.experiment === "string" ? body.experiment.slice(0, 80) : null;
  if (!["pageview", "experiment_open"].includes(type) || typeof session !== "string" || session.length < 16 || session.length > 100) {
    return new Response(null, { status: 400, headers });
  }
  if (/^\/?admin(?:\.html)?(?:[/?#]|$)/i.test(page)) return new Response(null, { status: 204, headers });
  if (requestUrl.hostname !== "kids-activity.pages.dev") return new Response(null, { status: 204, headers });
  const ua = request.headers.get("user-agent") || "";
  const botScore = request.cf?.botManagement?.score;
  if ((typeof botScore === "number" && botScore < 30) ||
      /bot|crawler|spider|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegrambot|discordbot|slackbot|curl|wget|python-requests/i.test(ua) ||
      request.cf?.botManagement?.verifiedBot) return new Response(null, { status: 204, headers });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(session));
  const sessionHash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  const country = request.cf?.country || null;
  const device = /tablet|ipad/i.test(ua) ? "tablet" : /mobile|android|iphone/i.test(ua) ? "mobile" : "desktop";
  let referrer = null;
  try {
    const rawReferrer = request.headers.get("referer");
    if (rawReferrer) {
      const parsed = new URL(rawReferrer);
      if (parsed.hostname !== requestUrl.hostname) referrer = parsed.hostname.slice(0, 120);
    }
  } catch {}
  try {
    await env.ANALYTICS_DB.prepare(
      "INSERT INTO events (event_type, session_hash, page_path, experiment_id, country, device_type, referrer_host) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(type, sessionHash, page, experiment, country, device, referrer).run();
    return new Response(null, { status: 204, headers });
  } catch {
    return new Response(JSON.stringify({ error: "tracking_unavailable" }), { status: 503, headers });
  }
}