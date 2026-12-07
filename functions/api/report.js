export async function onRequestPost({ request, env }) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") !== "same-origin") {
    return Response.json({ error: "forbidden" }, { status: 403, headers });
  }
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 3500) return Response.json({ error: "too_large" }, { status: 413, headers });
    body = JSON.parse(raw);
  } catch { return Response.json({ error: "invalid_json" }, { status: 400, headers }); }
  const type = body?.type === "error" ? "error" : "suggestion";
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, 2500) : "";
  const experiment = typeof body?.experiment === "string" ? body.experiment.slice(0, 120) : null;
  const page = typeof body?.page === "string" ? body.page.slice(0, 300) : "/";
  if (message.length < 3) return Response.json({ error: "message_required" }, { status: 400, headers });
  try {
    const seed = crypto.randomUUID();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed));
    const hash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
    await env.ANALYTICS_DB.prepare("INSERT INTO events (event_type,session_hash,page_path,experiment_id,country,device_type,referrer_host) VALUES ('report',?,?,?,?,?,?)")
      .bind(hash, type + ": " + message + " | " + page, experiment, request.cf?.country || null, "unknown", null).run();
    return Response.json({ ok: true }, { status: 201, headers });
  } catch {
    return Response.json({ error: "report_unavailable" }, { status: 503, headers });
  }
}