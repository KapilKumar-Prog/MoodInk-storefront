import Stripe from "https://esm.sh/stripe@15.12.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
  apiVersion: "2024-06-20",
});

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SERVICE_ROLE_KEY") || "";
const SITE_URL = Deno.env.get("SITE_URL") || "https://moodink.es";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") || Deno.env.get("ALLOWED_ORIGIN") || "https://moodink.es")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const catalog: Record<string, { name: string; category: string; amount: number }> = {
  "t-carnaval": { name: "Pack Carnaval", category: "Temáticos", amount: 1199 },
  "t-halloween": { name: "Pack Halloween", category: "Temáticos", amount: 1199 },
  "t-navidad": { name: "Pack Navidad", category: "Temáticos", amount: 1199 },
  "t-valentin": { name: "Pack San Valentín", category: "Temáticos", amount: 1199 },
  "d-varios-1": { name: "Doodles Variados 1", category: "Doodles", amount: 999 },
  "d-varios-2": { name: "Doodles Variados 2", category: "Doodles", amount: 999 },
  "d-comidas": { name: "Doodles Comidas", category: "Doodles", amount: 999 },
  "d-trabajo": { name: "Doodles Trabajo", category: "Doodles", amount: 999 },
  "d-paises": { name: "Doodles Países", category: "Doodles", amount: 999 },
  "c-hogar-1": { name: "Color-in Hogar 1", category: "Color-in", amount: 1099 },
  "c-hogar-2": { name: "Color-in Hogar 2", category: "Color-in", amount: 1099 },
  "c-momentos": { name: "Color-in Momentos", category: "Color-in", amount: 1099 },
  "c-mas-cosas": { name: "Color-in Más Cosas", category: "Color-in", amount: 1099 },
  "c-deporte": { name: "Color-in Deporte", category: "Color-in", amount: 1099 },
  "c-tiempo": { name: "Color-in Tiempo", category: "Color-in", amount: 1099 },
  "c-cute-1": { name: "Color-in Cute 1", category: "Color-in", amount: 1099 },
  "c-cute-2": { name: "Color-in Cute 2", category: "Color-in", amount: 1099 },
  "c-cute-3": { name: "Color-in Cute 3", category: "Color-in", amount: 1099 },
  "pack-0": { name: "Pack Temáticos", category: "Pack", amount: 1199 },
  "pack-1": { name: "Pack Doodles", category: "Pack", amount: 999 },
  "pack-2": { name: "Pack Color-in", category: "Pack", amount: 1099 },
  "pack-3": { name: "Personalizado", category: "Pack", amount: 699 },
};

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

function sanitizeUrl(value: unknown, fallback: string) {
  const raw = String(value || "");
  try {
    const url = new URL(raw);
    if (url.hostname === "moodink.es" || url.hostname === "www.moodink.es" || url.hostname === "127.0.0.1" || url.hostname === "localhost") {
      return url.toString();
    }
  } catch (_) {
    // Ignore invalid URLs and use fallback.
  }
  return fallback;
}

function getSupabaseAdmin() {
  if (!SUPABASE_URL) throw new Error("Missing SUPABASE_URL secret.");
  if (!SERVICE_ROLE_KEY) throw new Error("Missing SERVICE_ROLE_KEY secret.");
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
}

async function getUser(request: Request, supabase: ReturnType<typeof createClient>) {
  const authHeader = request.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error) return null;
  return data.user;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(request) });
  if (request.method !== "POST") return jsonResponse(request, { error: "Method not allowed" }, 405);

  try {
    if (!Deno.env.get("STRIPE_SECRET_KEY")) throw new Error("Missing STRIPE_SECRET_KEY secret.");
    const supabase = getSupabaseAdmin();

    const body = await request.json();
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (!rawItems.length) throw new Error("Cart is empty.");

    const items = rawItems.map((item: Record<string, unknown>) => {
      const id = String(item.id || "");
      const product = catalog[id];
      if (!product) throw new Error(`Invalid product: ${id}`);
      const quantity = Math.max(1, Math.min(20, Number(item.qty || 1)));
      return { id, quantity, ...product };
    });

    const totalCents = items.reduce((sum, item) => sum + item.amount * item.quantity, 0);
    const user = await getUser(request, supabase);
    const orderId = crypto.randomUUID();
    const successUrl = sanitizeUrl(body.successUrl, `${SITE_URL}/?checkout=success`);
    const cancelUrl = sanitizeUrl(body.cancelUrl, SITE_URL);

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: orderId,
      customer_email: user?.email || undefined,
      success_url: successUrl.includes("{CHECKOUT_SESSION_ID}")
        ? successUrl
        : `${successUrl}${successUrl.includes("?") ? "&" : "?"}session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl,
      metadata: {
        order_id: orderId,
        user_id: user?.id || "",
      },
      line_items: items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: "eur",
          unit_amount: item.amount,
          product_data: {
            name: item.name,
            description: item.category,
            metadata: { product_id: item.id },
          },
        },
      })),
    });

    const { error: orderError } = await supabase.from("orders").insert({
      id: orderId,
      user_id: user?.id || null,
      email: user?.email || null,
      stripe_session_id: session.id,
      status: "pending",
      currency: "eur",
      total_cents: totalCents,
    });
    if (orderError) throw orderError;

    const { error: itemError } = await supabase.from("order_items").insert(items.map((item) => ({
      order_id: orderId,
      product_id: item.id,
      name: item.name,
      category: item.category,
      unit_amount_cents: item.amount,
      quantity: item.quantity,
    })));
    if (itemError) throw itemError;

    return jsonResponse(request, { url: session.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Checkout error";
    return jsonResponse(request, { error: message }, 400);
  }
});
