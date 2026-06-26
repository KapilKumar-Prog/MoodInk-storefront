import Stripe from "https://esm.sh/stripe@15.12.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
  apiVersion: "2024-06-20",
});

function getSupabaseAdmin() {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SERVICE_ROLE_KEY") || "";
  if (!url) throw new Error("Missing SUPABASE_URL secret.");
  if (!serviceRoleKey) throw new Error("Missing SERVICE_ROLE_KEY secret.");
  return createClient(url, serviceRoleKey, { auth: { persistSession: false } });
}

const DOWNLOAD_BASE_URL = Deno.env.get("DOWNLOAD_BASE_URL") || "https://moodink.es";
const FROM_EMAIL = Deno.env.get("PURCHASE_EMAIL_FROM") || "MoodInk <doodles@moodink.es>";

const catalog: Record<string, { name: string; category: string; path: string; count: number }> = {
  "t-carnaval": { name: "Pack Carnaval", category: "Temáticos", path: "assets/catalog/tematicos/carnaval", count: 6 },
  "t-halloween": { name: "Pack Halloween", category: "Temáticos", path: "assets/catalog/tematicos/halloween", count: 6 },
  "t-navidad": { name: "Pack Navidad", category: "Temáticos", path: "assets/catalog/tematicos/navidad", count: 6 },
  "t-valentin": { name: "Pack San Valentín", category: "Temáticos", path: "assets/catalog/tematicos/san-valentin", count: 6 },
  "d-varios-1": { name: "Doodles Variados 1", category: "Doodles", path: "assets/catalog/doodles/variados-1", count: 5 },
  "d-varios-2": { name: "Doodles Variados 2", category: "Doodles", path: "assets/catalog/doodles/variados-2", count: 5 },
  "d-comidas": { name: "Doodles Comidas", category: "Doodles", path: "assets/catalog/doodles/comidas", count: 5 },
  "d-trabajo": { name: "Doodles Trabajo", category: "Doodles", path: "assets/catalog/doodles/trabajo", count: 5 },
  "d-paises": { name: "Doodles Países", category: "Doodles", path: "assets/catalog/doodles/paises", count: 5 },
  "c-hogar-1": { name: "Color-in Hogar 1", category: "Color-in", path: "assets/catalog/color-in/hogar-1", count: 6 },
  "c-hogar-2": { name: "Color-in Hogar 2", category: "Color-in", path: "assets/catalog/color-in/hogar-2", count: 5 },
  "c-momentos": { name: "Color-in Momentos", category: "Color-in", path: "assets/catalog/color-in/momentos", count: 5 },
  "c-mas-cosas": { name: "Color-in Más Cosas", category: "Color-in", path: "assets/catalog/color-in/mas-cosas", count: 5 },
  "c-deporte": { name: "Color-in Deporte", category: "Color-in", path: "assets/catalog/color-in/deporte", count: 5 },
  "c-tiempo": { name: "Color-in Tiempo", category: "Color-in", path: "assets/catalog/color-in/tiempo", count: 5 },
  "c-cute-1": { name: "Color-in Cute 1", category: "Color-in", path: "assets/catalog/color-in/cute-1", count: 5 },
  "c-cute-2": { name: "Color-in Cute 2", category: "Color-in", path: "assets/catalog/color-in/cute-2", count: 5 },
  "c-cute-3": { name: "Color-in Cute 3", category: "Color-in", path: "assets/catalog/color-in/cute-3", count: 5 },
};

const packProducts: Record<string, string[]> = {
  "pack-0": ["t-carnaval", "t-halloween", "t-navidad", "t-valentin"],
  "pack-1": ["d-varios-1", "d-varios-2", "d-comidas", "d-trabajo", "d-paises"],
  "pack-2": ["c-hogar-1", "c-hogar-2", "c-momentos", "c-mas-cosas", "c-deporte", "c-tiempo", "c-cute-1", "c-cute-2", "c-cute-3"],
};

function downloadLinks(productId: string, fallbackName: string) {
  const base = DOWNLOAD_BASE_URL.replace(/\/$/, "");
  if (packProducts[productId]) {
    return [{
      name: fallbackName || "Pack MoodInk",
      url: `${base}/assets/downloads/${productId}.zip`,
    }];
  }
  const item = catalog[productId];
  if (!item) return [];
  return [{
    name: item.name,
    url: `${base}/assets/downloads/${productId}.zip`,
  }];
}

async function sendPurchaseEmail(email: string, orderId: string, supabase: ReturnType<typeof createClient>) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey || !email) return;

  const { data: items, error } = await supabase
    .from("order_items")
    .select("product_id,name,category,quantity")
    .eq("order_id", orderId);
  if (error) throw error;

  const links = (items || []).flatMap((item) => downloadLinks(item.product_id, item.name));
  const downloadButtonsEs = links.length
    ? links.map((link) => `
        <a href="${link.url}" style="display:block;margin:10px 0;padding:14px 18px;border-radius:999px;background:#7c5cbf;color:#ffffff;text-decoration:none;font-weight:700;text-align:center;">
          Descargar ${link.name} · ZIP
        </a>
      `).join("")
    : `<p style="margin:0;color:#6b6b88;">MoodInk preparará tus archivos y te contactará por email.</p>`;
  const downloadButtonsEn = links.length
    ? links.map((link) => `
        <a href="${link.url}" style="display:block;margin:10px 0;padding:14px 18px;border-radius:999px;background:#7c5cbf;color:#ffffff;text-decoration:none;font-weight:700;text-align:center;">
          Download ${link.name} · ZIP
        </a>
      `).join("")
    : `<p style="margin:0;color:#6b6b88;">MoodInk will prepare your files and contact you by email.</p>`;

  const html = `
    <div style="margin:0;padding:0;background:#faf8f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a2e;">
      <div style="max-width:640px;margin:0 auto;padding:28px 18px;">
        <div style="background:#ffffff;border:1px solid #d4c4ef;border-radius:18px;padding:28px;box-shadow:0 10px 30px rgba(124,92,191,.12);">
          <p style="margin:0 0 8px;text-align:center;color:#7c5cbf;font-size:22px;">💜 MoodInk 💜</p>
          <h1 style="margin:0 0 18px;text-align:center;font-size:28px;line-height:1.2;">Gracias por tu compra</h1>
          <p style="margin:0 0 14px;color:#2a2a3e;line-height:1.6;">Tu pago se ha confirmado correctamente. Hemos preparado tus archivos digitales en ZIP para que puedas descargarlos de una sola vez.</p>
          <div style="margin:20px 0;">${downloadButtonsEs}</div>
          <p style="margin:0 0 22px;color:#6b6b88;line-height:1.6;">Guarda este correo para acceder a tus recursos cuando lo necesites. Si tienes cualquier duda, responde a este mensaje o escribe a <a href="mailto:doodles@moodink.es" style="color:#7c5cbf;">doodles@moodink.es</a>.</p>

          <hr style="border:none;border-top:1px solid #eee7fa;margin:24px 0;">

          <h2 style="margin:0 0 14px;text-align:center;font-size:24px;line-height:1.2;">Thank you for your purchase</h2>
          <p style="margin:0 0 14px;color:#2a2a3e;line-height:1.6;">Your payment has been confirmed. Your digital files are ready as ZIP downloads so you can get everything in one file.</p>
          <div style="margin:20px 0;">${downloadButtonsEn}</div>
          <p style="margin:0;color:#6b6b88;line-height:1.6;">Keep this email so you can access your resources whenever you need them. If you need help, reply to this message or write to <a href="mailto:doodles@moodink.es" style="color:#7c5cbf;">doodles@moodink.es</a>.</p>
        </div>

        <div style="padding:18px 10px 0;text-align:center;color:#77728a;font-size:12px;line-height:1.6;">
          <p style="margin:0 0 8px;">© 2026 MoodInk. Todos los derechos reservados.</p>
          <p style="margin:0;">Este mensaje contiene información relacionada con una compra digital. Los enlaces y archivos son para uso del comprador y no autorizan la reventa, redistribución o publicación de los recursos fuera de la licencia aplicable.</p>
          <p style="margin:10px 0 0;">This message contains information related to a digital purchase. Links and files are for the buyer's use and do not authorize resale, redistribution or publication outside the applicable license.</p>
        </div>
      </div>
    </div>
  `;

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: email,
      subject: "💜 Tu descarga de MoodInk | Your MoodInk download 💜",
      html,
    }),
  });
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const signature = request.headers.get("stripe-signature");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!signature || !webhookSecret) {
    return new Response("Missing Stripe webhook signature or secret", { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const payload = await request.text();
    event = await stripe.webhooks.constructEventAsync(payload, signature, webhookSecret);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid webhook";
    return new Response(message, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const supabase = getSupabaseAdmin();
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.order_id || session.client_reference_id;
    if (orderId) {
      const { error } = await supabase
        .from("orders")
        .update({
          status: "paid",
          email: session.customer_details?.email || session.customer_email || null,
          stripe_session_id: session.id,
          total_cents: session.amount_total || 0,
          currency: session.currency || "eur",
        })
        .eq("id", orderId);

      if (error) {
        return new Response(error.message, { status: 500 });
      }
      const email = session.customer_details?.email || session.customer_email || "";
      await sendPurchaseEmail(email, orderId, supabase);
    }
  }

  if (event.type === "checkout.session.expired") {
    const supabase = getSupabaseAdmin();
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.order_id || session.client_reference_id;
    if (orderId) {
      await supabase.from("orders").update({ status: "expired" }).eq("id", orderId);
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
