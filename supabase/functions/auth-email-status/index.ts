const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SERVICE_ROLE_KEY") || "";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || Deno.env.get("ALLOWED_ORIGIN") || "https://moodink.es")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

function corsHeaders(request: Request) {
  const origin = request.headers.get("Origin") || "";
  const allowedOrigin = ALLOWED_ORIGINS.includes("*")
    ? "*"
    : ALLOWED_ORIGINS.includes(origin)
      ? origin
      : ALLOWED_ORIGINS[0] || "https://moodink.es";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(request: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request), "Content-Type": "application/json" },
  });
}

async function emailExists(email: string) {
  if (!SUPABASE_URL) throw new Error("Missing SUPABASE_URL secret.");
  if (!SERVICE_ROLE_KEY) throw new Error("Missing SERVICE_ROLE_KEY secret.");

  const target = email.trim().toLowerCase();
  const perPage = 1000;

  for (let page = 1; page <= 20; page += 1) {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=${perPage}`, {
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      },
    });
    if (!response.ok) throw new Error(`Auth admin lookup failed: ${response.status}`);

    const payload = await response.json();
    const users = Array.isArray(payload) ? payload : Array.isArray(payload.users) ? payload.users : [];
    if (users.some((user: { email?: string }) => String(user.email || "").toLowerCase() === target)) {
      return true;
    }
    if (users.length < perPage) break;
  }

  return false;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(request) });
  if (request.method !== "POST") return jsonResponse(request, { error: "Method not allowed" }, 405);

  try {
    const body = await request.json();
    const email = String(body.email || "").trim();
    if (!email || !email.includes("@")) return jsonResponse(request, { exists: false });
    return jsonResponse(request, { exists: await emailExists(email) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Email lookup error";
    return jsonResponse(request, { error: message }, 400);
  }
});
