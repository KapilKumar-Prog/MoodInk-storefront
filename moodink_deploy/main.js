(function () {
  "use strict";

  /* ── Helpers ───────────────────────────────────────────────── */
  const $        = (sel, scope) => (scope || document).querySelector(sel);
  const $$       = (sel, scope) => Array.from((scope || document).querySelectorAll(sel));
  const reduced  = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fineHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const escHTML  = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" })[c]);

  function safe(fn, name) {
    try { fn(); } catch (e) { console.warn("[" + name + "]", e); }
  }

  const data = window.__BRAND__ || {};
  const CART_KEY = "moodink-cart";
  const REMEMBER_EMAIL_KEY = "moodink-remember-email";
  const CHECKOUT_CLEAR_KEY = "moodink-checkout-cleared";
  const BUILD_CHECK_KEY = "moodink-last-build-check";
  const APP_BUILD_VERSION = "20260626a";
  let sbClient = null;
  let currentSessionUser = null;

  function isEnglish() {
    return document.documentElement.lang === "en";
  }

  function ui(es, en) {
    return isEnglish() ? en : es;
  }

  function priceNumber(price) {
    return Number(String(price || "0").replace(/[^\d,.-]/g, "").replace(",", ".")) || 0;
  }

  function productById(id) {
    return (data.products || []).find(p => p.id === id);
  }

  function packByIndex(index) {
    return (data.packs || [])[Number(index)];
  }

  function productsForPack(pack) {
    if (!pack || !data.products) return [];
    if (pack.name === "Pack Temáticos") return data.products.filter(p => p.cat === "Temáticos");
    if (pack.name === "Pack Doodles") return data.products.filter(p => p.cat === "Doodles");
    if (pack.name === "Pack Color-in") return data.products.filter(p => p.cat === "Color-in");
    return [];
  }

  function productImages(product) {
    if (!product) return [];
    if (Array.isArray(product.images) && product.images.length) return product.images;
    const count = Math.max(1, Number(product.imageCount || 1));
    const match = String(product.photo || "").match(/^(.*\/)image\d+(\.\w+)$/);
    if (!match) return product.photo ? [product.photo] : [];
    return Array.from({ length: count }, (_, i) => match[1] + "image" + String(i + 1).padStart(5, "0") + match[2]);
  }

  function downloadUrlForProduct(productId) {
    if (!productId || productId === "pack-3") return "";
    return "assets/downloads/" + encodeURIComponent(productId) + ".zip";
  }

  const PROTECTED_MEDIA_SELECTOR = [
    ".product-img-wrap",
    ".modal-product-gallery",
    ".gallery-thumb",
    ".pack-include-item",
    ".cart-line",
    ".purchase-downloads",
    ".about-img",
    ".doodle-card",
    ".mini-card"
  ].join(",");

  function protectImages(scope) {
    $$("img", scope || document).forEach(img => {
      img.setAttribute("draggable", "false");
      img.setAttribute("oncontextmenu", "return false");
    });
  }

  function initImageProtection() {
    protectImages(document);

    document.addEventListener("contextmenu", event => {
      if (event.target.closest(PROTECTED_MEDIA_SELECTOR + ", img")) {
        event.preventDefault();
      }
    });

    document.addEventListener("dragstart", event => {
      if (event.target.closest(PROTECTED_MEDIA_SELECTOR + ", img")) {
        event.preventDefault();
      }
    });

    if (window.MutationObserver) {
      const observer = new MutationObserver(mutations => {
        mutations.forEach(mutation => {
          mutation.addedNodes.forEach(node => {
            if (node.nodeType === 1) protectImages(node);
          });
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  function getSupabaseClient() {
    const cfg = window.MOODINK_SUPABASE || {};
    if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient) return null;
    if (!sbClient) {
      sbClient = window.supabase.createClient(cfg.url, cfg.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true }
      });
    }
    return sbClient;
  }

  function authRedirectTo() {
    return window.MOODINK_SUPABASE?.emailRedirectTo || (window.location.origin + window.location.pathname);
  }

  async function checkEmailExists(email) {
    const client = getSupabaseClient();
    if (!client || !email) return null;
    try {
      const { data, error } = await client.functions.invoke("auth-email-status", {
        body: { email }
      });
      if (error || typeof data?.exists !== "boolean") return null;
      return data.exists;
    } catch (error) {
      console.warn("[MoodInk auth email check]", error);
      return null;
    }
  }

  function loginErrorMessage(error, emailExists) {
    const message = String(error?.message || error?.error_description || error?.error || "").toLowerCase();
    if (message.includes("email not confirmed")) {
      return ui(
        "Este correo existe, pero todavía no está verificado. Revisa tu bandeja de entrada.",
        "This email exists, but it has not been verified yet. Check your inbox."
      );
    }
    if (emailExists === false) {
      return ui(
        "No existe ninguna cuenta con este correo electrónico.",
        "No account exists with this email address."
      );
    }
    if (emailExists === true) {
      return ui(
        "La contraseña es incorrecta.",
        "The password is incorrect."
      );
    }
    if (message.includes("invalid login credentials")) {
      return ui(
        "El correo o la contraseña no son correctos.",
        "The email or password is incorrect."
      );
    }
    return errorText(error, ui("No se pudo iniciar sesión.", "Could not log in."));
  }

  function closeModalSoon(delay) {
    window.setTimeout(() => {
      const root = $("#appModal");
      if (!root || root.hidden) return;
      if ($(".modal-success", root)) closeModal();
    }, delay || 3000);
  }

  function checkFreshBuildDaily() {
    try {
      const now = Date.now();
      const last = Number(localStorage.getItem(BUILD_CHECK_KEY) || 0);
      if (now - last < 24 * 60 * 60 * 1000) return;
      localStorage.setItem(BUILD_CHECK_KEY, String(now));
      fetch(window.location.pathname + "?build-check=" + now, { cache: "no-store" })
        .then(response => response.ok ? response.text() : "")
        .then(html => {
          const match = String(html).match(/main\.js\?v=([0-9a-z]+)/i);
          if (match && match[1] && match[1] !== APP_BUILD_VERSION) {
            window.location.reload();
          }
        })
        .catch(error => console.warn("[MoodInk build check]", error));
    } catch (_) {}
  }

  function passwordRequirementLabel() {
    return ui(
      "Mínimo 6 caracteres, con minúsculas, mayúsculas, letras y números.",
      "Minimum 6 characters, with lowercase, uppercase, letters and digits."
    );
  }

  function passwordMeetsRequirements(password) {
    return String(password || "").length >= 6 &&
      /[a-z]/.test(password) &&
      /[A-Z]/.test(password) &&
      /[A-Za-z]/.test(password) &&
      /\d/.test(password);
  }

  function sessionDisplayName(user) {
    const meta = user?.user_metadata || {};
    const raw = meta.name || meta.full_name || user?.email || "";
    return String(raw).trim().split(/\s+/)[0] || ui("usuario", "there");
  }

  function setHeaderSession(user) {
    currentSessionUser = user || null;
    const logged = Boolean(user);
    const name = sessionDisplayName(user);
    $$(".auth-login-btn").forEach(btn => {
      btn.textContent = logged ? ui("Hola, ", "Hi, ") + name : ui("Iniciar sesión", "Log in");
      btn.setAttribute("data-auth-action", logged ? "account" : "login");
      btn.setAttribute("aria-label", logged ? ui("Cuenta de ", "Account for ") + name : ui("Iniciar sesión", "Log in"));
    });
    $$(".auth-register-btn").forEach(btn => {
      btn.textContent = logged ? ui("Cerrar sesión", "Log out") : ui("Registrarse", "Sign up");
      btn.setAttribute("data-auth-action", logged ? "logout" : "register");
      btn.classList.toggle("btn-session-logout", logged);
    });
  }

  function accountHTML(user) {
    return `
      <div class="account-modal">
        <p class="section-label">${escHTML(ui("Mi sesión", "My session"))}</p>
        <h3 id="appModalTitle">${escHTML(ui("Hola, ", "Hi, ") + sessionDisplayName(user))}</h3>
        <p class="modal-note">${escHTML(user?.email || "")}</p>
        <button class="btn btn-primary" type="button" data-account-action="purchases">${escHTML(ui("Mis compras", "My purchases"))}</button>
        <button class="btn btn-ghost" type="button" data-account-action="profile">${escHTML(ui("Configurar nombre", "Edit name"))}</button>
        <button class="btn btn-ghost" type="button" data-auth-action="logout">${escHTML(ui("Cerrar sesión", "Log out"))}</button>
      </div>
    `;
  }

  function profileHTML(user) {
    const currentName = user?.user_metadata?.name || user?.user_metadata?.full_name || "";
    return `
      <h3 id="appModalTitle">${escHTML(ui("Configurar nombre", "Edit name"))}</h3>
      <form class="auth-form" data-profile-form>
        <label>
          <span>${escHTML(ui("Nombre", "Name"))}</span>
          <input type="text" name="name" value="${escHTML(currentName)}" autocomplete="name" required>
        </label>
        <button class="btn btn-primary" type="submit">${escHTML(ui("Guardar cambios", "Save changes"))}</button>
      </form>
    `;
  }

  function checkoutSuccessHTML() {
    return `
      <div class="checkout-success-modal">
        <p class="section-label">${escHTML(ui("Compra completada", "Purchase completed"))}</p>
        <h3 id="appModalTitle">${escHTML(ui("¡Gracias por tu compra!", "Thank you for your purchase!"))}</h3>
        <p>${escHTML(ui(
          "Tu pago se ha realizado correctamente. Hemos vaciado el carrito y guardado la compra en tu cuenta.",
          "Your payment was successful. We cleared your cart and saved the purchase in your account."
        ))}</p>
        <p>${escHTML(ui(
          "Recibirás un correo con el resumen y los enlaces de descarga cuando Stripe confirme el pago.",
          "You will receive an email with the summary and download links when Stripe confirms the payment."
        ))}</p>
        <button class="btn btn-primary" type="button" data-account-action="purchases">${escHTML(ui("Ver mis compras", "View my purchases"))}</button>
        <button class="btn btn-ghost" type="button" data-modal-close>${escHTML(ui("Seguir navegando", "Keep browsing"))}</button>
      </div>
    `;
  }

  function passwordInputHTML(name, autocomplete) {
    return `
      <div class="password-field">
        <input type="password" name="${escHTML(name)}" autocomplete="${escHTML(autocomplete)}" required>
        <button class="password-toggle" type="button" data-password-toggle aria-label="${escHTML(ui("Mostrar contraseña", "Show password"))}" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/>
          </svg>
        </button>
      </div>
    `;
  }

  function resetPasswordHTML() {
    return `
      <h3 id="appModalTitle">${escHTML(ui("Crear nueva contraseña", "Create a new password"))}</h3>
      <form class="auth-form" data-reset-password-form>
        <p>${escHTML(ui(
          "Introduce una nueva contraseña para tu cuenta de MoodInk.",
          "Enter a new password for your MoodInk account."
        ))}</p>
        <label>
          <span>${escHTML(ui("Nueva contraseña", "New password"))}</span>
          ${passwordInputHTML("password", "new-password")}
          <small class="password-hint">${escHTML(passwordRequirementLabel())}</small>
        </label>
        <label>
          <span>${escHTML(ui("Repetir contraseña", "Repeat password"))}</span>
          ${passwordInputHTML("passwordConfirm", "new-password")}
        </label>
        <button class="btn btn-primary" type="submit">${escHTML(ui("Guardar contraseña", "Save password"))}</button>
      </form>
    `;
  }

  function setFormFeedback(form, message, type) {
    let node = $(".form-feedback", form);
    if (!node) {
      node = document.createElement("p");
      node.className = "form-feedback";
      form.appendChild(node);
    }
    node.className = "form-feedback " + (type || "");
    node.textContent = message;
  }

  function errorText(error, fallback) {
    if (!error) return fallback;
    if (typeof error === "string") return error === "{}" ? fallback : error;
    if (error.name === "AuthRetryableFetchError" || error.status >= 500) {
      return ui(
        "Supabase devolvió un error interno al crear la cuenta. Revisa SMTP, plantilla de confirmación y Logs > Auth.",
        "Supabase returned an internal error while creating the account. Check SMTP, confirmation template and Logs > Auth."
      );
    }
    if (error.message && error.message !== "{}") return error.message;
    if (error.error_description && error.error_description !== "{}") return error.error_description;
    if (error.error && error.error !== "{}") return error.error;
    try {
      const json = JSON.stringify(error);
      return json && json !== "{}" ? json : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function readCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeCart(items) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch (_) {}
    updateCartBadge(items);
  }

  function cartCount(items) {
    return items.reduce((sum, item) => sum + (item.qty || 1), 0);
  }

  function formatCurrency(cents, currency) {
    const locale = isEnglish() ? "en-GB" : "es-ES";
    try {
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency: String(currency || "eur").toUpperCase()
      }).format((Number(cents) || 0) / 100);
    } catch (_) {
      return ((Number(cents) || 0) / 100).toFixed(2).replace(".", ",") + "€";
    }
  }

  function formatDate(value) {
    try {
      return new Date(value).toLocaleString(isEnglish() ? "en-GB" : "es-ES", {
        timeZone: "Atlantic/Canary",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (_) {
      return String(value || "");
    }
  }

  function updateCartBadge(items) {
    const list = items || readCart();
    const count = cartCount(list);
    $$(".cart-badge").forEach(badge => badge.textContent = String(count));
    $$(".cart-btn").forEach(btn => btn.setAttribute("aria-label", ui(
      "Carrito de compra, " + count + " artículos",
      "Shopping cart, " + count + " items"
    )));
  }

  function addCartItem(item) {
    const items = readCart();
    const existing = items.find(i => i.id === item.id);
    if (existing) existing.qty = (existing.qty || 1) + 1;
    else items.push({ ...item, qty: 1 });
    writeCart(items);
    return items;
  }

  function modalRoot() {
    let root = $("#appModal");
    if (root) return root;
    root = document.createElement("div");
    root.id = "appModal";
    root.className = "app-modal";
    root.hidden = true;
    root.innerHTML = `
      <div class="app-modal-backdrop" data-modal-close></div>
      <div class="app-modal-panel" role="dialog" aria-modal="true" aria-labelledby="appModalTitle">
        <button class="app-modal-close" type="button" data-modal-close aria-label="Cerrar">×</button>
        <div class="app-modal-body"></div>
      </div>
    `;
    document.body.appendChild(root);
    return root;
  }

  function openModal(html) {
    const root = modalRoot();
    $(".app-modal-body", root).innerHTML = html;
    root.hidden = false;
    document.body.classList.add("modal-open");
    $(".app-modal-close", root)?.focus();
  }

  function closeModal() {
    const root = $("#appModal");
    if (!root) return;
    root.hidden = true;
    $(".app-modal-body", root).innerHTML = "";
    document.body.classList.remove("modal-open");
  }

  /* ── Mounts ─────────────────────────────────────────────────── */

  function mountStats() {
    const target = $("[data-stats]");
    if (!target || !data.stats) return;
    target.innerHTML = data.stats.map(s => `
      <div class="hero-stat">
        <span class="hero-stat-num">${escHTML(s.num)}</span>
        <span class="hero-stat-lbl">${escHTML(s.label)}</span>
      </div>
    `).join("");
  }

  function mountCategories() {
    const target = $("[data-categories]");
    if (!target || !data.categories) return;
    target.innerHTML = data.categories.map(c => `
      <a class="cat-card reveal" href="${escHTML(c.href)}">
        <span class="cat-icon" aria-hidden="true">${escHTML(c.icon)}</span>
        <div class="cat-name">${escHTML(c.name)}</div>
        <p class="cat-desc">${escHTML(c.desc)}</p>
        <div class="cat-link">Ver productos →</div>
      </a>
    `).join("");
  }

  function mountChips() {
    const target = $("[data-chips]");
    if (!target || !data.filterChips) return;
    target.innerHTML = data.filterChips.map((c, i) => `
      <button class="chip${i === 0 ? "" : ""}" aria-pressed="${i === 0}" data-filter="${escHTML(c)}">
        ${escHTML(c)}
      </button>
    `).join("");
  }

  function tagHTML(tags) {
    return tags.map(t => {
      if (t === "nuevo")   return `<span class="tag tag-new">🆕 Nuevo</span>`;
      if (t === "popular") return `<span class="tag tag-pop">⭐ Popular</span>`;
      if (t === "oferta")  return `<span class="tag tag-sale">🔥 Oferta</span>`;
      return "";
    }).join("");
  }

  function mountProducts() {
    const target = $("[data-products]");
    if (!target || !data.products) return;
    target.innerHTML = data.products.map(p => `
      <article class="product-card reveal" data-category="${escHTML(p.cat)}" data-product-id="${escHTML(p.id)}">
        <div class="product-img-wrap">
          <img src="${escHTML(p.photo)}" alt="${escHTML(p.name)}" loading="lazy" decoding="async">
          <div class="product-tag-row">${tagHTML(p.tags)}</div>
          <div class="product-overlay" aria-hidden="true">
            <button class="overlay-btn overlay-btn-view" data-id="${escHTML(p.id)}">Ver detalles</button>
            <button class="overlay-btn overlay-btn-add" data-id="${escHTML(p.id)}">+ Carrito</button>
          </div>
        </div>
        <div class="product-body">
          <div class="product-cat">${escHTML(p.cat)}</div>
          <div class="product-name">${escHTML(p.name)}</div>
          <div class="product-footer">
            <span class="product-price">${escHTML(p.price)}</span>
            <span class="product-rating"><span class="stars">★★★★★</span> ${escHTML(p.rating)}</span>
          </div>
        </div>
      </article>
    `).join("");
  }

  function mountPacks() {
    const target = $("[data-packs]");
    if (!target || !data.packs) return;
    target.innerHTML = data.packs.map((p, index) => `
      <article class="pack-card reveal"${p.name === "Personalizado" ? " onclick=\"location.href='#personalizados'\"" : ""} data-pack-index="${index}">
        <span class="pack-emoji" aria-hidden="true">${escHTML(p.emoji)}</span>
        <div class="pack-name">${escHTML(p.name)}</div>
        <div class="pack-items">${escHTML(p.items)}</div>
        <div class="pack-pricing">
          <span class="pack-price">${escHTML(p.price)}</span>
          <span class="pack-original">${escHTML(p.original)}</span>
          <span class="pack-discount">${escHTML(p.pct)}</span>
        </div>
        ${p.name === "Personalizado" ? `<a class="pack-btn" href="#personalizados">Solicitar personalizado</a>` : `<button class="pack-btn" type="button" data-pack-index="${index}">Ver pack completo</button>`}
      </article>
    `).join("");
  }

  function mountTestimonials() {
    const target = $("[data-testimonials]");
    if (!target || !data.testimonials) return;
    target.innerHTML = data.testimonials.map(t => `
      <article class="testi-card reveal">
        <div class="testi-stars" aria-label="${t.rating} estrellas">${"★".repeat(t.rating)}</div>
        <p class="testi-text">"${escHTML(t.text)}"</p>
        <div class="testi-author">
          <div class="testi-avatar" aria-hidden="true">${escHTML(t.initials)}</div>
          <div>
            <div class="testi-name">${escHTML(t.name)}</div>
            <div class="testi-role">${escHTML(t.role)}</div>
          </div>
        </div>
      </article>
    `).join("");
  }

  function mountAudience() {
    const target = $("[data-audience]");
    if (!target || target.children.length > 0 || !data.audience) return;
    target.innerHTML = data.audience.map(a => `
      <span class="audience-chip">
        <span aria-hidden="true">${escHTML(a.icon)}</span>
        ${escHTML(a.label)}
      </span>
    `).join("");
  }

  /* ── Header scroll effect ───────────────────────────────────── */
  function initHeader() {
    const header = $(".site-header");
    if (!header) return;
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 30);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ── Logo smooth scroll to top ──────────────────────────────── */
  function initLogoScroll() {
    const logo = $(".logo");
    if (!logo) return;
    logo.addEventListener("click", e => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ── Hamburger / mobile nav ─────────────────────────────────── */
  function initMobileNav() {
    const btn    = $("#hamburgerBtn");
    const drawer = $("#mobileNav");
    if (!btn || !drawer) return;

    function close() {
      btn.setAttribute("aria-expanded", "false");
      drawer.classList.remove("open");
    }
    function open() {
      btn.setAttribute("aria-expanded", "true");
      drawer.classList.add("open");
    }
    function toggle() {
      btn.getAttribute("aria-expanded") === "true" ? close() : open();
    }

    btn.addEventListener("click", toggle);

    // Close when a nav link is clicked
    $$("a", drawer).forEach(a => a.addEventListener("click", close));

    // Close on outside click
    document.addEventListener("click", e => {
      if (!btn.contains(e.target) && !drawer.contains(e.target)) close();
    });
  }

  /* -- Language switch --------------------------------------------------- */
  function initLangSwitch() {
    const switches = $$("[data-lang-switch]");
    if (!switches.length) return;

    const originalText = new WeakMap();
    const translations = {
      "Saltar al contenido": "Skip to content",
      "Inicio": "Home",
      "Catálogo": "Catalog",
      "Packs": "Packs",
      "Personalizados": "Custom",
      "Nosotros": "About",
      "Contacto": "Contact",
      "Iniciar sesión": "Log in",
      "Registrarse": "Sign up",
      "🎨 Explorar catálogo": "🎨 Explore catalog",
      "✏️ Doodle personalizado": "✏️ Custom doodle",
      "✏️ Pedir doodle personalizado": "✏️ Request a custom doodle",
      "Productos digitales": "Digital products",
      "Recursos digitales": "Digital resources",
      "Colecciones disponibles": "Available collections",
      "Formatos de catálogo": "Catalog formats",
      "Valoración media": "Average rating",
      "Clientes felices": "Happy customers",
      "+1.200 doodles digitales disponibles": "+1,200 digital doodles available",
      "Doodles digitales para dar": "Digital doodles to bring",
      "vida": "life",
      "a tus ideas": "to your ideas",
      "Descubre ilustraciones tipo sketch, stickers y recursos gráficos": "Discover sketch-style illustrations, stickers and graphic resources",
      "listos para descargar. Perfectos para creadores, diseñadores y marcas.": "ready to download. Perfect for creators, designers and brands.",
      "Catálogo completo": "Full catalog",
      "Nuestros doodles más queridos": "Our most-loved doodles",
      "Colecciones disponibles": "Available collections",
      "Descarga al instante en PNG, SVG, JPG y PDF. Licencia personal y comercial disponible.": "Instant downloads in PNG, SVG, JPG and PDF. Personal and commercial license available.",
      "Explora packs temáticos, doodles listos para usar y láminas color-in organizadas por colección.": "Explore themed packs, ready-to-use doodles and color-in sheets organized by collection.",
      "Todos": "All",
      "Temáticos": "Themed",
      "Doodles": "Doodles",
      "Color-in": "Color-in",
      "Novedades": "New",
      "Populares": "Popular",
      "Animales": "Animals",
      "Naturaleza": "Nature",
      "Espacio": "Space",
      "Ofertas": "Offers",
      "Ver detalles": "View details",
      "+ Carrito": "+ Cart",
      "Nuevo": "New",
      "Popular": "Popular",
      "Oferta": "Offer",
      "🆕 Nuevo": "🆕 New",
      "⭐ Popular": "⭐ Popular",
      "🔥 Oferta": "🔥 Offer",
      "Packs con descuento": "Discounted packs",
      "Más doodles, mejor precio 🎉": "More doodles, better price 🎉",
      "Colecciones temáticas pensadas para cada tipo de creador. Ahorra hasta un 41%.": "Themed collections made for every kind of creator. Save up to 41%.",
      "Colecciones temáticas pensadas para cada tipo de creador. Ahorra hasta un 40%.": "Themed collections made for every kind of creator. Save up to 40%.",
      "Elige entre colecciones temáticas, doodles, color-in o un diseño personalizado.": "Choose between themed collections, doodles, color-in or a custom design.",
      "Packs temáticos": "Themed packs",
      "Packs doodles": "Doodle packs",
      "Carnaval, Halloween, Navidad y San Valentín con 6 ilustraciones por colección.": "Carnival, Halloween, Christmas and Valentine's Day with 6 illustrations per collection.",
      "Cinco colecciones listas para usar: variados, comidas, trabajo y países.": "Five ready-to-use collections: assorted, food, work and countries.",
      "Láminas para colorear organizadas por hogar, momentos, deporte, tiempo y estilo cute.": "Coloring sheets organized by home, moments, sport, time and cute style.",
      "Pack Temáticos": "Themed Pack",
      "+30 elementos organizados por tema": "+30 items organized by theme",
      "6 elementos organizados por tema": "6 themed items",
      "4 colecciones: carnaval, Halloween, Navidad y San Valentín": "4 collections: Carnival, Halloween, Christmas and Valentine's Day",
      "Pack Doodles": "Doodles Pack",
      "+25 doodles listos para usar": "+25 ready-to-use doodles",
      "5 doodles por cada pack listos para usar": "5 ready-to-use doodles per pack",
      "5 colecciones con 25 doodles variados y temáticos": "5 collections with 25 assorted and themed doodles",
      "Pack Color-in": "Color-in Pack",
      "+50 láminas para colorear": "+50 coloring sheets",
      "5 láminas para colorear por pack": "5 coloring sheets per pack",
      "9 colecciones con 46 láminas para colorear": "9 collections with 46 coloring sheets",
      "Personalizado": "Custom",
      "Tu pack a medida con estilo MoodInk": "Your custom pack in MoodInk style",
      "Ver pack completo": "View complete pack",
      "Solicitar personalizado": "Request custom pack",
      "Pack Carnaval": "Carnival Pack",
      "Pack Halloween": "Halloween Pack",
      "Pack Navidad": "Christmas Pack",
      "Pack San Valentín": "Valentine's Day Pack",
      "Doodles Variados 1": "Assorted Doodles 1",
      "Doodles Variados 2": "Assorted Doodles 2",
      "Doodles Comidas": "Food Doodles",
      "Doodles Trabajo": "Work Doodles",
      "Doodles Países": "Countries Doodles",
      "Color-in Hogar 1": "Color-in Home 1",
      "Color-in Hogar 2": "Color-in Home 2",
      "Color-in Momentos": "Color-in Moments",
      "Color-in Más Cosas": "Color-in More Stuff",
      "Color-in Deporte": "Color-in Sport",
      "Color-in Tiempo": "Color-in Time",
      "Color-in Cute 1": "Color-in Cute 1",
      "Color-in Cute 2": "Color-in Cute 2",
      "Color-in Cute 3": "Color-in Cute 3",
      "Proceso de compra": "Purchase process",
      "Tu experiencia en 4 pasos": "Your experience in 4 steps",
      "Elige tus doodles, confirma tu pedido y recibe tus archivos listos para usar.": "Choose your doodles, confirm your order and receive your ready-to-use files.",
      "Elige tu Pack": "Choose your pack",
      "Explora el catálogo, packs o doodles personalizados y añade al carrito lo que necesitas.": "Explore the catalog, packs or custom doodles and add what you need to your cart.",
      "Revisa tu carrito": "Review your cart",
      "Comprueba formatos, licencias y detalles antes de confirmar tu pedido.": "Check formats, licenses and details before confirming your order.",
      "Paga de forma segura": "Pay securely",
      "Finaliza la compra con una pasarela segura. Recibirás confirmación por email.": "Complete your purchase through a secure checkout. You will receive confirmation by email.",
      "Descarga y crea": "Download and create",
      "Accede a tus archivos digitales y empieza a usarlos en tus proyectos al instante.": "Access your digital files and start using them in your projects instantly.",
      "FAQ": "FAQ",
      "Resolviendo tus dudas": "Your questions answered",
      "Las preguntas más habituales antes de comprar o pedir un doodle a medida.": "The most common questions before buying or requesting a custom doodle.",
      "¿Qué recibo al comprar un doodle?": "What do I receive when I buy a doodle?",
      "Recibes archivos digitales listos para descargar. Según el producto, pueden incluir PNG, SVG, JPG o PDF.": "You receive ready-to-download digital files. Depending on the product, they may include PNG, SVG, JPG or PDF.",
      "¿Puedo usar los doodles en redes sociales o en mi marca?": "Can I use the doodles on social media or for my brand?",
      "Sí. Puedes utilizarlos en publicaciones, presentaciones, materiales digitales y proyectos de marca respetando la licencia indicada.": "Yes. You can use them in posts, presentations, digital materials and brand projects while respecting the stated license.",
      "¿Cómo funciona un doodle personalizado?": "How does a custom doodle work?",
      "Nos envías tu idea, referencias y fecha límite. Preparamos una propuesta con estilo MoodInk y te entregamos los archivos finales.": "You send us your idea, references and deadline. We prepare a MoodInk-style proposal and deliver the final files.",
      "¿Cuándo recibo mi compra?": "When do I receive my purchase?",
      "Los productos digitales del catálogo se descargan al instante después del pago. Los doodles personalizados dependen del alcance del pedido.": "Catalog digital products are downloaded instantly after payment. Custom doodles depend on the scope of the order.",
      "¿Qué métodos de pago aceptáis?": "What payment methods do you accept?",
      "La web está preparada para trabajar con una pasarela de pago segura. Podrás ver las opciones disponibles antes de confirmar la compra.": "The website is prepared to work with a secure payment gateway. You will see the available options before confirming the purchase.",
      "Doodles a medida": "Custom doodles",
      "Tu idea, nuestro trazo": "Your idea, our line",
      "¿Tienes una idea en mente? Te la dibujamos.": "Have an idea in mind? We draw it for you.",
      "Doodles 100% exclusivos para tu marca, proyecto o regalo especial.": "100% exclusive doodles for your brand, project or special gift.",
      "Envías tu idea": "Send your idea",
      "Rellena el formulario con los detalles: descripción, estilo, colores y fecha límite.": "Fill in the form with the details: description, style, colors and deadline.",
      "Creamos el diseño": "We create the design",
      "Nuestros ilustradores trabajan tu idea con el estilo doodle de MoodInk. Te enviamos bocetos previos.": "Our illustrators work on your idea in MoodInk's doodle style. We send you preview sketches.",
      "Recibes tu doodle digital": "Receive your digital doodle",
      "Descarga tu ilustración en PNG, SVG y PDF. Lista para usar en cualquier proyecto.": "Download your illustration in PNG, SVG and PDF. Ready to use in any project.",
      "Solicitar presupuesto": "Request a quote",
      "Nombre": "Name",
      "Email": "Email",
      "Describe tu idea": "Describe your idea",
      "Estilo deseado": "Desired style",
      "Kawaii / Cute": "Kawaii / Cute",
      "Minimalista": "Minimalist",
      "Retro": "Retro",
      "Sketch limpio": "Clean sketch",
      "Colorido": "Colorful",
      "Botánico": "Botanical",
      "Fantasía": "Fantasy",
      "No estoy seguro": "I'm not sure",
      "Fecha límite": "Deadline",
      "Presupuesto aproximado": "Approximate budget",
      "Referencia visual": "Visual reference",
      "(opcional)": "(optional)",
      "✉️ Solicitar presupuesto gratuito": "✉️ Request a free quote",
      "Nuestra historia": "Our story",
      "Bienvenido a MoodInk": "Welcome to MoodInk",
      "Todo empezó con una conversación entre dos personas compartiendo ideas, ilusiones y ganas de crear algo diferente. Nunca pensamos que aquella charla acabaría convirtiéndose en MoodInk.": "It all began with a conversation between two people sharing ideas, hopes and the desire to create something different. We never imagined that chat would end up becoming MoodInk.",
      "Este proyecto nace del amor por el dibujo, los colores y esos pequeños momentos de tranquilidad que tanto necesitamos en el día a día. Aquí encontrarás ilustraciones creadas con cariño para que disfrutes, desconectes y dejes volar tu imaginación.": "This project was born from a love of drawing, colors and those small moments of calm we need so much in everyday life. Here you will find illustrations created with care so you can enjoy, disconnect and let your imagination fly.",
      "MoodInk no es solo una colección de páginas para colorear; es una invitación a parar, respirar y disfrutar del placer de crear sin prisas.": "MoodInk is not just a collection of coloring pages; it is an invitation to pause, breathe and enjoy the pleasure of creating without rushing.",
      "¿Qué es MoodInk?": "What is MoodInk?",
      "MoodInk nació de la creencia de que el arte dibujado a mano tiene un poder especial:": "MoodInk was born from the belief that hand-drawn art has a special power:",
      "conecta, transmite emoción y transforma proyectos ordinarios en experiencias memorables.": "it connects, carries emotion and turns ordinary projects into memorable experiences.",
      "Somos un equipo de ilustradores apasionados por los doodles y el diseño creativo.": "We are a team of illustrators passionate about doodles and creative design.",
      "Cada trazo de nuestro catálogo está pensado para inspirar, comunicar y dar": "Every line in our catalog is designed to inspire, communicate and give",
      "personalidad a tus ideas.": "personality to your ideas.",
      "Nuestros recursos están pensados para cualquier persona con un proyecto creativo:": "Our resources are made for anyone with a creative project:",
      "desde estudiantes y profesores hasta emprendedores, creadores de contenido y diseñadores profesionales.": "from students and teachers to entrepreneurs, content creators and professional designers.",
      "Lo que dicen de nosotros": "What people say about us",
      "Clientes que ya lo han vivido 💜": "Customers who have already experienced it 💜",
      "\"Los doodles de MoodInk han transformado mis publicaciones de Instagram. Son adorables, únicos y se descargan en segundos. Totalmente recomendable.\"": "\"MoodInk doodles have transformed my Instagram posts. They are adorable, unique and download in seconds. Totally recommended.\"",
      "\"Compré un pack digital para mi tienda y lo recibí al momento. Los archivos venían listos para usar y el proceso fue muy sencillo.\"": "\"I bought a digital pack for my shop and received it right away. The files were ready to use and the process was very simple.\"",
      "\"Como profesora, uso los doodles en mis presentaciones y fichas de clase. Mis alumnos adoran el estilo y a mí me facilita mucho el trabajo creativo.\"": "\"As a teacher, I use the doodles in my presentations and class worksheets. My students love the style and it makes creative work much easier for me.\"",
      "Content Creator · Madrid": "Content Creator · Madrid",
      "Emprendedor · Barcelona": "Entrepreneur · Barcelona",
      "Docente · Sevilla": "Teacher · Seville",
      "Doodles digitales con alma. Ilustraciones tipo sketch para": "Digital doodles with soul. Sketch-style illustrations for",
      "creadores, diseñadores y marcas que quieren diferenciarse.": "creators, designers and brands that want to stand out.",
      "Tienda": "Shop",
      "Catálogo completo": "Full catalog",
      "Packs con descuento": "Discounted packs",
      "Más vendidos": "Best sellers",
      "Ofertas activas": "Active offers",
      "Cuenta": "Account",
      "Mis compras": "My purchases",
      "Mis descargas": "My downloads",
      "Favoritos": "Favorites",
      "Legal": "Legal",
      "Aviso legal": "Legal notice",
      "Política de privacidad": "Privacy policy",
      "Términos de uso": "Terms of use",
      "Licencias digitales": "Digital licenses",
      "© 2026 MoodInk · Todos los derechos reservados": "© 2026 MoodInk · All rights reserved",
      "Hecho con 💜 y mucho doodle": "Made with 💜 and lots of doodles",
      "Cookies en MoodInk": "Cookies on MoodInk",
      "Utilizamos cookies para recordar tus preferencias, mejorar la experiencia y analizar el uso de la web. Puedes aceptar todas, mantener solo las esenciales o rechazarlas.": "We use cookies to remember your preferences, improve the experience and analyze website usage. You can accept all, keep only essential cookies or reject them.",
      "Rechazar": "Reject",
      "Solo esenciales": "Essentials only",
      "Aceptar todas": "Accept all"
    };

    const attrTranslations = {
      "MoodInk — Doodles digitales para dar vida a tus ideas": "MoodInk — Digital doodles to bring your ideas to life",
      "Compra doodles digitales, ilustraciones tipo sketch y recursos gráficos listos para descargar. Stickers, packs, iconos y doodles personalizados.": "Buy digital doodles, sketch-style illustrations and ready-to-download graphic resources. Stickers, packs, icons and custom doodles.",
      "Ilustraciones tipo sketch, stickers y recursos gráficos listos para descargar.": "Sketch-style illustrations, stickers and ready-to-download graphic resources.",
      "MoodInk — Ir al inicio": "MoodInk — Go to home",
      "Navegación principal": "Main navigation",
      "Cambiar idioma": "Change language",
      "Carrito de compra, 3 artículos": "Shopping cart, 3 items",
      "Iniciar sesión": "Log in",
      "Abrir menú": "Open menu",
      "Menú móvil": "Mobile menu",
      "Video promocional MoodInk": "MoodInk promotional video",
      "Buscar productos": "Search products",
      "Buscar doodles, stickers, packs...": "Search doodles, stickers, packs...",
      "Buscar doodles, color-in, packs...": "Search doodles, color-in, packs...",
      "Filtrar por categoría": "Filter by category",
      "Productos": "Products",
      "5 estrellas": "5 stars",
      "Tu nombre": "Your name",
      "Cuéntanos qué quieres que dibujemos...": "Tell us what you want us to draw...",
      "Aviso de cookies": "Cookie notice",
      "Tienda": "Shop",
      "Cuenta": "Account",
      "Enviar email": "Send email"
    };

    function translated(value, lang) {
      if (lang !== "en") return value;
      return translations[value] || attrTranslations[value] || value;
    }

    function translateTextNodes(lang) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          if (node.parentElement?.closest("script, style")) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(node => {
        if (!originalText.has(node)) originalText.set(node, node.nodeValue);
        const original = originalText.get(node);
        const leading = original.match(/^\s*/)[0];
        const trailing = original.match(/\s*$/)[0];
        const key = original.trim();
        node.nodeValue = leading + translated(key, lang) + trailing;
      });
    }

    function translateAttributes(lang) {
      const attrs = ["placeholder", "aria-label", "title", "content"];
      $$("[placeholder], [aria-label], [title], meta[content]").forEach(el => {
        attrs.forEach(attr => {
          if (!el.hasAttribute(attr)) return;
          const key = "data-i18n-original-" + attr.replace(/[^a-z]/g, "-");
          if (!el.hasAttribute(key)) el.setAttribute(key, el.getAttribute(attr));
          const original = el.getAttribute(key);
          el.setAttribute(attr, translated(original, lang));
        });
      });
      document.title = translated("MoodInk — Doodles digitales para dar vida a tus ideas", lang);
    }

    function applyLanguage(lang) {
      translateTextNodes(lang);
      translateAttributes(lang);
    }

    let saved = null;
    try { saved = localStorage.getItem("moodink-lang"); } catch (_) {}
    let current = saved === "en" ? "en" : "es";

    function render(lang) {
      current = lang === "en" ? "en" : "es";
      document.documentElement.lang = current;
      switches.forEach(sw => {
        sw.classList.toggle("is-en", current === "en");
        $$(".lang-option", sw).forEach(btn => {
          const active = btn.dataset.lang === current;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });
      });
      applyLanguage(current);
      if (currentSessionUser) setHeaderSession(currentSessionUser);
      try { localStorage.setItem("moodink-lang", current); } catch (_) {}
    }

    switches.forEach(sw => {
      sw.addEventListener("click", e => {
        const btn = e.target.closest(".lang-option");
        if (!btn) return;
        render(btn.dataset.lang);
      });
    });

    render(current);
  }

  /* ── Scroll reveal (IntersectionObserver) ───────────────────── */
  function initReveals() {
    if (!window.IntersectionObserver) {
      $$(".reveal").forEach(el => el.classList.add("visible"));
      return;
    }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((e, i) => {
        if (e.isIntersecting) {
          setTimeout(() => e.target.classList.add("visible"), i * 55);
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.05, rootMargin: "0px 0px -30px 0px" });

    // Safety net — reveal anything still hidden after 6s
    const safety = setTimeout(() => $$(".reveal").forEach(el => el.classList.add("visible")), 6000);

    $$(".reveal").forEach(el => io.observe(el));

    // Clear safety if all revealed
    const check = setInterval(() => {
      if ($$(".reveal:not(.visible)").length === 0) {
        clearInterval(check);
        clearTimeout(safety);
      }
    }, 500);
  }

  /* ── Filter chips + product filtering ──────────────────────── */
  function initFilters() {
    const chipsContainer = $("[data-chips]");
    const grid           = $("[data-products]");
    if (!chipsContainer || !grid) return;

    function applyFilter(filter) {
      let activeChip = null;
      $$(".chip", chipsContainer).forEach(c => {
        const active = c.dataset.filter === filter;
        c.setAttribute("aria-pressed", String(active));
        if (active) activeChip = c;
      });

      $$(".product-card", grid).forEach(card => {
        const cat = card.dataset.category || "";
        const match =
          filter === "Todos"      ? true :
          filter === "Novedades"  ? card.querySelector(".tag-new") !== null :
          filter === "Populares"  ? card.querySelector(".tag-pop") !== null :
          filter === "Ofertas"    ? card.querySelector(".tag-sale") !== null :
          cat === filter;
        card.style.display = match ? "" : "none";
      });

      activeChip?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }

    window.MoodInkFilters = { apply: applyFilter };

    chipsContainer.addEventListener("click", e => {
      const chip = e.target.closest(".chip");
      if (!chip) return;
      applyFilter(chip.dataset.filter);
    });

    $$(".chips-arrow").forEach(btn => {
      btn.addEventListener("click", () => {
        const direction = btn.dataset.chipScroll === "left" ? -1 : 1;
        chipsContainer.scrollBy({
          left: direction * Math.max(140, chipsContainer.clientWidth * .72),
          behavior: "smooth"
        });
      });
    });
  }

  /* ── Search ─────────────────────────────────────────────────── */
  function initSearch() {
    const input = $(".search-input");
    const grid  = $("[data-products]");
    if (!input || !grid) return;

    input.addEventListener("input", () => {
      const q = input.value.toLowerCase().trim();
      $$(".product-card", grid).forEach(card => {
        const name = (card.querySelector(".product-name")?.textContent || "").toLowerCase();
        const cat  = (card.querySelector(".product-cat")?.textContent  || "").toLowerCase();
        card.style.display = (!q || name.includes(q) || cat.includes(q)) ? "" : "none";
      });
    });
  }

  function productDetailHTML(product) {
    const images = productImages(product);
    const galleryData = encodeURIComponent(JSON.stringify(images));
    return `
      <div class="modal-product">
        <div class="modal-product-gallery" data-gallery="${galleryData}" data-gallery-index="0">
          <img class="modal-product-img" data-gallery-image src="${escHTML(images[0] || product.photo)}" alt="${escHTML(product.name)}">
          ${images.length > 1 ? `
            <button class="gallery-nav gallery-prev" type="button" data-gallery-prev aria-label="${escHTML(ui("Imagen anterior", "Previous image"))}">‹</button>
            <button class="gallery-nav gallery-next" type="button" data-gallery-next aria-label="${escHTML(ui("Imagen siguiente", "Next image"))}">›</button>
            <div class="gallery-counter" data-gallery-counter>1 / ${images.length}</div>
            <div class="gallery-thumbs" aria-label="${escHTML(ui("Imágenes incluidas", "Included images"))}">
              ${images.map((src, index) => `
                <button class="gallery-thumb${index === 0 ? " is-active" : ""}" type="button" data-gallery-thumb="${index}" aria-label="${escHTML(ui("Ver imagen ", "View image ") + (index + 1))}">
                  <img src="${escHTML(src)}" alt="">
                </button>
              `).join("")}
            </div>
          ` : ""}
        </div>
        <div>
          <p class="section-label">${escHTML(product.cat)}</p>
          <h3 id="appModalTitle">${escHTML(product.name)}</h3>
          <p>${escHTML(ui(
            "Colección digital lista para descargar y utilizar en tus proyectos creativos.",
            "Ready-to-download digital collection for your creative projects."
          ))}</p>
          <div class="modal-price-row">
            <strong>${escHTML(product.price)}</strong>
            <span><span class="stars">★★★★★</span> ${escHTML(product.rating)}</span>
          </div>
          <button class="btn btn-primary" type="button" data-add-product="${escHTML(product.id)}">${escHTML(ui("Añadir al carrito", "Add to cart"))}</button>
        </div>
      </div>
    `;
  }

  function packDetailHTML(pack, index) {
    const included = productsForPack(pack);
    return `
      <div class="modal-pack">
        <span class="modal-pack-emoji" aria-hidden="true">${escHTML(pack.emoji)}</span>
        <p class="section-label">${escHTML(ui("Pack con descuento", "Discounted pack"))}</p>
        <h3 id="appModalTitle">${escHTML(pack.name)}</h3>
        <p>${escHTML(pack.items)}</p>
        <div class="modal-price-row">
          <strong>${escHTML(pack.price)}</strong>
          <span class="pack-original">${escHTML(pack.original)}</span>
          <span class="pack-discount">${escHTML(pack.pct)}</span>
        </div>
        ${included.length ? `
          <div class="pack-includes">
            <h4>${escHTML(ui("Colecciones incluidas", "Included collections"))}</h4>
            <div class="pack-include-grid">
              ${included.map(product => `
                <article class="pack-include-item">
                  <img src="${escHTML(product.photo)}" alt="${escHTML(product.name)}">
                  <div>
                    <strong>${escHTML(product.name)}</strong>
                    <span>${escHTML(product.price)}</span>
                  </div>
                  <button type="button" class="mini-action" data-add-product="${escHTML(product.id)}">${escHTML(ui("Añadir", "Add"))}</button>
                </article>
              `).join("")}
            </div>
          </div>
        ` : ""}
        <button class="btn btn-primary" type="button" data-add-pack="${index}">${escHTML(ui("Añadir pack al carrito", "Add pack to cart"))}</button>
      </div>
    `;
  }

  function cartHTML(mode) {
    const manage = mode !== "after-add";
    const items = readCart();
    const total = items.reduce((sum, item) => sum + priceNumber(item.price) * (item.qty || 1), 0);
    if (!items.length) {
      return `
        <h3 id="appModalTitle">${escHTML(ui("Tu carrito", "Your cart"))}</h3>
        <p>${escHTML(ui("Tu carrito está vacío. Añade una colección o un pack para continuar.", "Your cart is empty. Add a collection or pack to continue."))}</p>
        <a class="btn btn-primary" href="#catalogo" data-modal-close>${escHTML(ui("Ver catálogo", "View catalog"))}</a>
      `;
    }
    return `
      <h3 id="appModalTitle">${escHTML(ui("Tu carrito", "Your cart"))}</h3>
      <div class="cart-lines">
        ${items.map(item => `
          <div class="cart-line">
            ${item.photo ? `<img src="${escHTML(item.photo)}" alt="">` : `<span class="cart-line-emoji">${escHTML(item.emoji || "🛒")}</span>`}
            <div>
              <strong>${escHTML(item.name)}</strong>
              <span>${escHTML(item.type)} · ${escHTML(item.price)} × ${item.qty || 1}</span>
            </div>
            ${manage ? `<button class="cart-remove" type="button" data-remove-cart="${escHTML(item.id)}">${escHTML(ui("Quitar", "Remove"))}</button>` : ""}
          </div>
        `).join("")}
      </div>
      <div class="cart-total">
        <span>${escHTML(ui("Total", "Total"))}</span>
        <strong>${total.toFixed(2).replace(".", ",")}€</strong>
      </div>
      <div class="cart-actions">
        <button class="btn btn-primary" type="button" data-checkout>${escHTML(ui("Continuar al pago", "Continue to checkout"))}</button>
        ${manage
          ? `<button class="btn btn-ghost" type="button" data-clear-cart>${escHTML(ui("Vaciar carrito", "Clear cart"))}</button>`
          : `<button class="btn btn-ghost" type="button" data-modal-close>${escHTML(ui("Seguir comprando", "Keep shopping"))}</button>`}
      </div>
    `;
  }

  function purchasesLoadingHTML() {
    return `
      <div class="purchases-modal">
        <p class="section-label">${escHTML(ui("Cuenta", "Account"))}</p>
        <h3 id="appModalTitle">${escHTML(ui("Mis compras", "My purchases"))}</h3>
        <p class="modal-note">${escHTML(ui("Cargando historial...", "Loading history..."))}</p>
      </div>
    `;
  }

  function purchasesHTML(orders) {
    const list = Array.isArray(orders) ? orders : [];
    return `
      <div class="purchases-modal">
        <p class="section-label">${escHTML(ui("Cuenta", "Account"))}</p>
        <h3 id="appModalTitle">${escHTML(ui("Mis compras", "My purchases"))}</h3>
        ${list.length ? `
          <div class="purchase-list">
            ${list.map(order => `
              <article class="purchase-card">
                <div class="purchase-card-head">
                  <div>
                    <strong>${escHTML(formatCurrency(order.total_cents, order.currency))}</strong>
                    <span>${escHTML(formatDate(order.created_at))}</span>
                  </div>
                  <span class="purchase-status ${order.status === "paid" ? "is-paid" : ""}">${escHTML(order.status === "paid" ? ui("Pagado", "Paid") : order.status)}</span>
                </div>
                <ul>
                  ${(order.order_items || []).map(item => `
                    <li>
                      <span>${escHTML(item.name)}</span>
                      <small>${escHTML((item.category || "") + " · x" + (item.quantity || 1))}</small>
                      ${downloadUrlForProduct(item.product_id) ? `<a href="${escHTML(downloadUrlForProduct(item.product_id))}" download>${escHTML(ui("Descargar ZIP", "Download ZIP"))}</a>` : ""}
                    </li>
                  `).join("")}
                </ul>
              </article>
            `).join("")}
          </div>
        ` : `
          <p>${escHTML(ui("Todavía no tienes compras guardadas en esta cuenta.", "You do not have any saved purchases in this account yet."))}</p>
          <a class="btn btn-primary" href="#catalogo" data-modal-close>${escHTML(ui("Ver catálogo", "View catalog"))}</a>
        `}
      </div>
    `;
  }

  function authHTML(mode) {
    const register = mode === "register";
    const forgot = mode === "forgot";
    const rememberedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY) || "";
    if (forgot) {
      return `
        <h3 id="appModalTitle">${escHTML(ui("Recuperar contraseña", "Recover password"))}</h3>
        <form class="auth-form" data-recovery-form>
          <p>${escHTML(ui("Introduce tu correo y te enviaremos las instrucciones para restablecer la contraseña.", "Enter your email and we will send you instructions to reset your password."))}</p>
          <label>
            <span>${escHTML(ui("Email", "Email"))}</span>
            <input type="email" name="email" autocomplete="email" required>
          </label>
          <button class="btn btn-primary" type="submit">${escHTML(ui("Enviar enlace de recuperación", "Send recovery link"))}</button>
          <button class="auth-link" type="button" data-auth-action="login">${escHTML(ui("Volver a iniciar sesión", "Back to log in"))}</button>
        </form>
      `;
    }
    return `
      <h3 id="appModalTitle">${escHTML(register ? ui("Crear cuenta", "Create account") : ui("Iniciar sesión", "Log in"))}</h3>
      <form class="auth-form" data-auth-form data-auth-mode="${register ? "register" : "login"}">
        ${register ? `
          <label>
            <span>${escHTML(ui("Nombre", "Name"))}</span>
            <input type="text" name="name" autocomplete="name" required>
          </label>
        ` : ""}
        <label>
          <span>${escHTML(ui("Email", "Email"))}</span>
          <input type="email" name="email" autocomplete="email" value="${escHTML(register ? "" : rememberedEmail)}" required>
        </label>
        <label>
          <span>${escHTML(ui("Contraseña", "Password"))}</span>
          ${passwordInputHTML("password", register ? "new-password" : "current-password")}
          ${register ? `<small class="password-hint">${escHTML(passwordRequirementLabel())}</small>` : ""}
        </label>
        ${register ? `
          <label>
            <span>${escHTML(ui("Repetir contraseña", "Repeat password"))}</span>
            ${passwordInputHTML("passwordConfirm", "new-password")}
          </label>
          <label class="auth-check">
            <input type="checkbox" name="promoOptIn">
            <span>${escHTML(ui(
              "Quiero recibir novedades, promociones y recursos creativos por correo electrónico.",
              "I want to receive news, promotions and creative resources by email."
            ))}</span>
          </label>
          <label class="auth-check">
            <input type="checkbox" name="legalTerms" required>
            <span>${escHTML(ui("Acepto los términos de uso y la política de privacidad.", "I accept the terms of use and privacy policy."))}</span>
          </label>
        ` : `
          <label class="auth-check">
            <input type="checkbox" name="remember" ${rememberedEmail ? "checked" : ""}>
            <span>${escHTML(ui("Recordar usuario y mantener la sesión", "Remember user and keep me signed in"))}</span>
          </label>
        `}
        ${!register ? `<button class="auth-link" type="button" data-auth-action="forgot">${escHTML(ui("¿Has olvidado tu contraseña?", "Forgot your password?"))}</button>` : ""}
        <button class="btn btn-primary" type="submit">${escHTML(register ? ui("Registrarse", "Sign up") : ui("Iniciar sesión", "Log in"))}</button>
        <p class="modal-note">${escHTML(register
          ? ui("Al registrarte recibirás un correo de verificación.", "After signing up you will receive a verification email.")
          : ui("Por seguridad no guardamos tu contraseña en claro.", "For security, we do not store your password in plain text."))}</p>
      </form>
    `;
  }

  function legalModalHTML(type) {
    const emailLine = ui("Email de contacto", "Contact email") + ": " + (data.email || "doodles@moodink.es");
    const docs = {
      "legal-notice": {
        title: ui("Aviso legal", "Legal notice"),
        body: [
          ui("Este sitio web pertenece a MoodInk y ofrece recursos digitales, doodles, láminas color-in y servicios creativos personalizados.", "This website belongs to MoodInk and offers digital resources, doodles, color-in sheets and custom creative services."),
          emailLine,
          ui("El uso de esta web implica navegar de forma responsable y no intentar acceder a áreas privadas, alterar el servicio o reutilizar contenidos fuera de la licencia contratada.", "Using this website means browsing responsibly and not attempting to access private areas, alter the service or reuse content outside the purchased license.")
        ]
      },
      privacy: {
        title: ui("Política de privacidad", "Privacy policy"),
        body: [
          ui("Tratamos los datos necesarios para crear cuentas, gestionar compras, enviar descargas, responder consultas y, si lo aceptas, enviarte promociones por correo electrónico.", "We process the data needed to create accounts, manage purchases, send downloads, answer enquiries and, if you accept it, send promotional emails."),
          ui("La base legal puede ser la ejecución de la compra, tu consentimiento o el interés legítimo en mantener la seguridad del servicio.", "The legal basis may be fulfilment of the purchase, your consent or legitimate interest in keeping the service secure."),
          ui("Correo para derechos de privacidad", "Email for privacy rights") + ": " + (data.email || "doodles@moodink.es")
        ]
      },
      terms: {
        title: ui("Términos de uso", "Terms of use"),
        body: [
          ui("Los productos digitales de MoodInk se entregan como archivos descargables para uso personal, educativo, profesional o de marca según la licencia indicada.", "MoodInk digital products are delivered as downloadable files for personal, educational, professional or brand use according to the indicated license."),
          ui("No está permitido revender, redistribuir, compartir los archivos fuente o presentarlos como propios sin autorización expresa.", "You may not resell, redistribute, share source files or present them as your own without express permission."),
          ui("Los pedidos personalizados se preparan a partir de la información facilitada por el cliente y pueden requerir confirmación de alcance, plazos y precio antes del inicio.", "Custom orders are prepared from the information provided by the customer and may require confirmation of scope, timelines and price before work begins.")
        ]
      },
      licenses: {
        title: ui("Licencias digitales", "Digital licenses"),
        body: [
          ui("La compra concede una licencia de uso sobre los archivos digitales, no la transmisión de la propiedad intelectual de las ilustraciones.", "Purchase grants a usage license over the digital files, not a transfer of intellectual property ownership of the illustrations."),
          ui("Puedes usar los recursos en redes sociales, presentaciones, materiales educativos, diseños internos y proyectos creativos propios.", "You may use the resources on social media, presentations, educational materials, internal designs and your own creative projects."),
          ui("Para usos de reventa, productos físicos masivos, sublicencias o campañas de gran alcance, contacta previamente con MoodInk.", "For resale uses, large physical product runs, sublicensing or large-scale campaigns, contact MoodInk first.")
        ]
      }
    };
    const doc = docs[type] || docs["legal-notice"];
    return `
      <div class="legal-modal">
        <p class="section-label">${escHTML(ui("Información legal", "Legal information"))}</p>
        <h3 id="appModalTitle">${escHTML(doc.title)}</h3>
        ${doc.body.map(text => `<p>${escHTML(text)}</p>`).join("")}
      </div>
    `;
  }

  function emailModalHTML() {
    const email = data.email || "doodles@moodink.es";
    return `
      <div class="email-modal">
        <p class="section-label">${escHTML(ui("Contacto", "Contact"))}</p>
        <h3 id="appModalTitle">${escHTML(ui("Escríbenos", "Write to us"))}</h3>
        <p>${escHTML(ui(
          "Puedes copiar el correo o abrir tu aplicación de email para enviarnos un mensaje.",
          "You can copy the email or open your email app to send us a message."
        ))}</p>
        <input class="email-copy-field" type="text" value="${escHTML(email)}" readonly data-email-field aria-label="${escHTML(ui("Correo de MoodInk", "MoodInk email"))}">
        <div class="email-actions">
          <button class="btn btn-primary" type="button" data-copy-email>${escHTML(ui("Copiar correo", "Copy email"))}</button>
          <a class="btn btn-ghost" href="mailto:${escHTML(email)}">${escHTML(ui("Abrir email", "Open email"))}</a>
        </div>
      </div>
    `;
  }

  async function handleAuth(form) {
    const mode = form.dataset.authMode || "login";
    const fields = new FormData(form);
    const email = String(fields.get("email") || "").trim();
    const password = String(fields.get("password") || "");
    const client = getSupabaseClient();

    if (mode === "register") {
      const passwordConfirm = String(fields.get("passwordConfirm") || "");
      const name = String(fields.get("name") || "").trim();
      if (password !== passwordConfirm) {
        setFormFeedback(form, ui("Las contraseñas no coinciden.", "Passwords do not match."), "is-error");
        return;
      }
      if (!passwordMeetsRequirements(password)) {
        setFormFeedback(form, passwordRequirementLabel(), "is-error");
        return;
      }
      if (!fields.get("legalTerms")) {
        setFormFeedback(form, ui(
          "Debes aceptar los términos de uso y la política de privacidad para crear la cuenta.",
          "You must accept the terms of use and privacy policy to create an account."
        ), "is-error");
        return;
      }
      if (!client) {
        setFormFeedback(form, ui(
          "Falta configurar Supabase para crear cuentas y enviar la verificación por email.",
          "Supabase must be configured before accounts and verification emails can be created."
        ), "is-error");
        return;
      }
      const submit = $("button[type='submit']", form);
      if (submit) submit.disabled = true;
      try {
        const { error } = await client.auth.signUp({
          email,
          password,
          options: {
            data: {
              name,
              promoOptIn: Boolean(fields.get("promoOptIn")),
              legalTermsAcceptedAt: new Date().toISOString()
            },
            emailRedirectTo: authRedirectTo()
          }
        });
        if (error) {
          setFormFeedback(form, errorText(error, ui(
            "No se pudo crear la cuenta. Revisa la configuración de Auth/SMTP en Supabase.",
            "Could not create the account. Check Auth/SMTP settings in Supabase."
          )), "is-error");
          return;
        }
      } catch (error) {
        console.error("[MoodInk signup]", error);
        setFormFeedback(form, errorText(error, ui(
          "No se pudo conectar con Supabase. Revisa la URL, anon key, dominio permitido y conexión.",
          "Could not connect to Supabase. Check URL, anon key, allowed domain and connection."
        )), "is-error");
        return;
      } finally {
        if (submit) submit.disabled = false;
      }
      form.innerHTML = `<p class="modal-success">${escHTML(ui(
        "Cuenta creada. Revisa tu correo para verificarla antes de iniciar sesión.",
        "Account created. Check your email to verify it before logging in."
      ))}</p>`;
      return;
    }

    if (!client) {
      setFormFeedback(form, ui(
        "Falta configurar Supabase para iniciar sesión.",
        "Supabase must be configured before users can log in."
      ), "is-error");
      return;
    }
    const submit = $("button[type='submit']", form);
    if (submit) submit.disabled = true;
    try {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        const emailExists = await checkEmailExists(email);
        setFormFeedback(form, loginErrorMessage(error, emailExists), "is-error");
        return;
      }
    } catch (error) {
      console.error("[MoodInk login]", error);
      setFormFeedback(form, errorText(error, ui(
        "No se pudo conectar con Supabase.",
        "Could not connect to Supabase."
      )), "is-error");
      return;
    } finally {
      if (submit) submit.disabled = false;
    }
    if (fields.get("remember")) localStorage.setItem(REMEMBER_EMAIL_KEY, email);
    else localStorage.removeItem(REMEMBER_EMAIL_KEY);
    const { data: sessionData } = await client.auth.getSession();
    setHeaderSession(sessionData?.session?.user || null);
    form.innerHTML = `<p class="modal-success">${escHTML(ui("Sesión iniciada correctamente.", "You are now logged in."))}</p>`;
    closeModalSoon(3000);
  }

  async function handleRecovery(form) {
    const email = String(new FormData(form).get("email") || "").trim();
    const client = getSupabaseClient();
    if (!client) {
      setFormFeedback(form, ui(
        "Falta configurar Supabase para enviar el correo de recuperación.",
        "Supabase must be configured before recovery emails can be sent."
      ), "is-error");
      return;
    }
    const submit = $("button[type='submit']", form);
    if (submit) submit.disabled = true;
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: authRedirectTo() });
      if (error) {
        setFormFeedback(form, errorText(error, ui("No se pudo enviar el correo de recuperación.", "Could not send the recovery email.")), "is-error");
        return;
      }
    } catch (error) {
      console.error("[MoodInk recovery]", error);
      setFormFeedback(form, errorText(error, ui(
        "No se pudo conectar con Supabase.",
        "Could not connect to Supabase."
      )), "is-error");
      return;
    } finally {
      if (submit) submit.disabled = false;
    }
    form.innerHTML = `<p class="modal-success">${escHTML(ui(
      "Te hemos enviado un enlace de recuperación al correo indicado.",
      "We have sent a recovery link to the email provided."
    ))}</p>`;
  }

  async function handlePasswordUpdate(form) {
    const fields = new FormData(form);
    const password = String(fields.get("password") || "");
    const passwordConfirm = String(fields.get("passwordConfirm") || "");
    const client = getSupabaseClient();
    if (password !== passwordConfirm) {
      setFormFeedback(form, ui("Las contraseñas no coinciden.", "Passwords do not match."), "is-error");
      return;
    }
    if (!passwordMeetsRequirements(password)) {
      setFormFeedback(form, passwordRequirementLabel(), "is-error");
      return;
    }
    if (!client) {
      setFormFeedback(form, ui(
        "Falta configurar Supabase para actualizar la contraseña.",
        "Supabase must be configured before the password can be updated."
      ), "is-error");
      return;
    }
    const submit = $("button[type='submit']", form);
    if (submit) submit.disabled = true;
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) {
        setFormFeedback(form, errorText(error, ui("No se pudo guardar la nueva contraseña.", "Could not save the new password.")), "is-error");
        return;
      }
      const { data: sessionData } = await client.auth.getSession();
      setHeaderSession(sessionData?.session?.user || null);
      form.innerHTML = `<p class="modal-success">${escHTML(ui(
        "Contraseña actualizada correctamente.",
        "Password updated successfully."
      ))}</p>`;
    } catch (error) {
      console.error("[MoodInk password update]", error);
      setFormFeedback(form, errorText(error, ui(
        "No se pudo conectar con Supabase.",
        "Could not connect to Supabase."
      )), "is-error");
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  async function handleProfileUpdate(form) {
    const client = getSupabaseClient();
    const name = String(new FormData(form).get("name") || "").trim();
    if (!client || !name) return;
    const submit = $("button[type='submit']", form);
    if (submit) submit.disabled = true;
    try {
      const { data: updated, error } = await client.auth.updateUser({ data: { name } });
      if (error) {
        setFormFeedback(form, errorText(error, ui("No se pudo actualizar el nombre.", "Could not update the name.")), "is-error");
        return;
      }
      setHeaderSession(updated?.user || currentSessionUser);
      form.innerHTML = `<p class="modal-success">${escHTML(ui("Nombre actualizado correctamente.", "Name updated successfully."))}</p>`;
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  async function openPurchaseHistory() {
    const client = getSupabaseClient();
    if (!client) {
      openModal(authHTML("login"));
      return;
    }
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session) {
      openModal(authHTML("login"));
      return;
    }
    openModal(purchasesLoadingHTML());
    const { data: orders, error } = await client
      .from("orders")
      .select("id,status,total_cents,currency,created_at,order_items(name,category,quantity,product_id)")
      .eq("status", "paid")
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) {
      openModal(`
        <div class="purchases-modal">
          <h3 id="appModalTitle">${escHTML(ui("Mis compras", "My purchases"))}</h3>
          <p class="form-feedback is-error">${escHTML(errorText(error, ui("No se pudo cargar el historial.", "Could not load purchase history.")))}</p>
        </div>
      `);
      return;
    }
    openModal(purchasesHTML(orders || []));
  }

  async function beginCheckout(button) {
    const items = readCart();
    const cfg = window.MOODINK_PAYMENT || {};
    const endpoint = cfg.checkoutEndpoint || "";
    const holder = button.parentElement || button.closest(".app-modal-body");
    const show = (message, type, actionHTML) => {
      let node = $(".checkout-feedback", holder);
      if (!node) {
        node = document.createElement("div");
        node.className = "checkout-feedback";
        button.insertAdjacentElement("afterend", node);
      }
      node.className = "checkout-feedback " + (type || "");
      node.innerHTML = `<p>${escHTML(message)}</p>${actionHTML || ""}`;
    };

    if (!items.length) {
      show(ui("Tu carrito está vacío.", "Your cart is empty."), "is-error");
      return;
    }
    if (!endpoint) {
      show(ui(
        "Pasarela preparada. Añade el endpoint seguro de Stripe en lib/payment-config.js para activar el pago.",
        "Checkout is prepared. Add the secure Stripe endpoint in lib/payment-config.js to activate payments."
      ), "is-error");
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      show(ui(
        "Inicia sesión para poder continuar con la compra.",
        "Log in to continue with your purchase."
      ), "is-error", `<button class="checkout-login-link" type="button" data-auth-action="login">${escHTML(ui("Iniciar sesión", "Log in"))}</button>`);
      return;
    }

    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      show(ui(
        "Inicia sesión para poder continuar con la compra. Así podremos guardar tus compras y descargas.",
        "Log in to continue with your purchase. This lets us save your purchases and downloads."
      ), "is-error", `<button class="checkout-login-link" type="button" data-auth-action="login">${escHTML(ui("Iniciar sesión", "Log in"))}</button>`);
      return;
    }

    const previous = button.textContent;
    button.disabled = true;
    button.textContent = ui("Abriendo pago seguro...", "Opening secure checkout...");
    try {
      const headers = {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      };
      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          items,
          locale: isEnglish() ? "en" : "es",
          successUrl: window.location.origin + window.location.pathname + "?checkout=success",
          cancelUrl: window.location.href
        })
      });
      const payload = await response.json();
      if (!response.ok || !payload.url) throw new Error(payload.error || "Checkout error");
      window.location.href = payload.url;
    } catch (error) {
      button.disabled = false;
      button.textContent = previous;
      const rawMessage = error?.message || "";
      const friendlyMessage = /failed to fetch|networkerror|load failed/i.test(rawMessage)
        ? ui(
          "No se pudo conectar con la pasarela de pago. Revisa que la función de Supabase esté desplegada y que los secretos de Stripe estén guardados.",
          "Could not connect to the payment gateway. Check that the Supabase function is deployed and the Stripe secrets are saved."
        )
        : rawMessage || ui("No se pudo iniciar el pago.", "Could not start checkout.");
      show(friendlyMessage, "is-error");
    }
  }

  /* ── Cart, modals and UI actions ───────────────────────────── */
  function initCart() {
    updateCartBadge();

    document.addEventListener("click", async e => {
      const passwordToggle = e.target.closest("[data-password-toggle]");
      if (passwordToggle) {
        const field = passwordToggle.closest(".password-field");
        const input = field?.querySelector("input");
        if (!input) return;
        const showing = input.type === "text";
        input.type = showing ? "password" : "text";
        passwordToggle.classList.toggle("is-visible", !showing);
        passwordToggle.setAttribute("aria-pressed", String(!showing));
        passwordToggle.setAttribute("aria-label", !showing
          ? ui("Ocultar contraseña", "Hide password")
          : ui("Mostrar contraseña", "Show password"));
        return;
      }

      const close = e.target.closest("[data-modal-close]");
      if (close) {
        closeModal();
        return;
      }

      const footerFilter = e.target.closest("[data-footer-filter]");
      if (footerFilter) {
        e.preventDefault();
        const filter = footerFilter.dataset.footerFilter || "Todos";
        $("#catalogo")?.scrollIntoView({ behavior: "smooth", block: "start" });
        window.MoodInkFilters?.apply(filter);
        return;
      }

      const legalLink = e.target.closest("[data-legal-modal]");
      if (legalLink) {
        e.preventDefault();
        openModal(legalModalHTML(legalLink.dataset.legalModal));
        return;
      }

      const emailLink = e.target.closest("[data-email-modal]");
      if (emailLink) {
        e.preventDefault();
        openModal(emailModalHTML());
        const field = $("[data-email-field]");
        field?.focus();
        field?.select();
        return;
      }

      const copyEmail = e.target.closest("[data-copy-email]");
      if (copyEmail) {
        const field = $("[data-email-field]");
        if (!field) return;
        field.focus();
        field.select();
        try {
          await navigator.clipboard.writeText(field.value);
          copyEmail.textContent = ui("Correo copiado", "Email copied");
        } catch (_) {
          copyEmail.textContent = ui("Seleccionado", "Selected");
        }
        setTimeout(() => { copyEmail.textContent = ui("Copiar correo", "Copy email"); }, 1600);
        return;
      }

      const cartOpen = e.target.closest("[data-cart-open], .cart-btn");
      if (cartOpen) {
        e.preventDefault();
        openModal(cartHTML("cart"));
        return;
      }

      const accountAction = e.target.closest("[data-account-action]");
      if (accountAction) {
        e.preventDefault();
        const action = accountAction.dataset.accountAction;
        if (action === "purchases") {
          await openPurchaseHistory();
          return;
        }
        if (action === "profile") {
          const client = getSupabaseClient();
          const { data: sessionData } = client ? await client.auth.getSession() : { data: null };
          openModal(profileHTML(sessionData?.session?.user));
          return;
        }
      }

      const auth = e.target.closest("[data-auth-action]");
      if (auth) {
        e.preventDefault();
        const action = auth.dataset.authAction;
        if (action === "logout") {
          const client = getSupabaseClient();
          if (client) await client.auth.signOut();
          setHeaderSession(null);
          closeModal();
          return;
        }
        if (action === "account") {
          const client = getSupabaseClient();
          const { data: sessionData } = client ? await client.auth.getSession() : { data: null };
          openModal(accountHTML(sessionData?.session?.user));
          return;
        }
        openModal(authHTML(action));
        return;
      }

      const galleryButton = e.target.closest("[data-gallery-prev], [data-gallery-next], [data-gallery-thumb]");
      if (galleryButton) {
        const gallery = galleryButton.closest("[data-gallery]");
        if (!gallery) return;
        const images = JSON.parse(decodeURIComponent(gallery.dataset.gallery || "%5B%5D"));
        if (!images.length) return;
        const current = Number(gallery.dataset.galleryIndex || 0);
        let next = current;
        if (galleryButton.matches("[data-gallery-prev]")) next = (current - 1 + images.length) % images.length;
        if (galleryButton.matches("[data-gallery-next]")) next = (current + 1) % images.length;
        if (galleryButton.matches("[data-gallery-thumb]")) next = Number(galleryButton.dataset.galleryThumb || 0);
        gallery.dataset.galleryIndex = String(next);
        const img = $("[data-gallery-image]", gallery);
        if (img) img.src = images[next];
        const counter = $("[data-gallery-counter]", gallery);
        if (counter) counter.textContent = (next + 1) + " / " + images.length;
        $$(".gallery-thumb", gallery).forEach((thumb, index) => thumb.classList.toggle("is-active", index === next));
        return;
      }

      const view = e.target.closest(".overlay-btn-view");
      if (view) {
        e.preventDefault();
        const product = productById(view.dataset.id || view.closest(".product-card")?.dataset.productId);
        if (product) openModal(productDetailHTML(product));
        return;
      }

      const btn = e.target.closest(".overlay-btn-add");
      if (btn) {
        const product = productById(btn.dataset.id || btn.closest(".product-card")?.dataset.productId);
        if (!product) return;
        addCartItem({ id: product.id, type: product.cat, name: product.name, price: product.price, photo: product.photo });
        btn.textContent = ui("✓ Añadido", "✓ Added");
        btn.style.background = "#06d6a0";
        setTimeout(() => {
          btn.textContent = "+ Carrito";
          btn.style.background = "";
        }, 1500);
        return;
      }

      const productCard = e.target.closest(".product-card[data-product-id]");
      if (productCard && !e.target.closest("button, a, input, select, textarea")) {
        const product = productById(productCard.dataset.productId);
        if (product) openModal(productDetailHTML(product));
        return;
      }

      const addProduct = e.target.closest("[data-add-product]");
      if (addProduct) {
        const product = productById(addProduct.dataset.addProduct);
        if (product) {
          addCartItem({ id: product.id, type: product.cat, name: product.name, price: product.price, photo: product.photo });
          openModal(cartHTML("after-add"));
        }
        return;
      }

      const packBtn = e.target.closest(".pack-btn[data-pack-index]");
      if (packBtn) {
        e.preventDefault();
        const pack = packByIndex(packBtn.dataset.packIndex);
        if (pack) openModal(packDetailHTML(pack, packBtn.dataset.packIndex));
        return;
      }

      const addPack = e.target.closest("[data-add-pack]");
      if (addPack) {
        const pack = packByIndex(addPack.dataset.addPack);
        if (pack) {
          addCartItem({
            id: "pack-" + addPack.dataset.addPack,
            type: ui("Pack", "Pack"),
            name: pack.name,
            price: pack.price,
            emoji: pack.emoji
          });
          openModal(cartHTML("after-add"));
        }
        return;
      }

      const removeCart = e.target.closest("[data-remove-cart]");
      if (removeCart) {
        const filtered = readCart().filter(item => item.id !== removeCart.dataset.removeCart);
        writeCart(filtered);
        openModal(cartHTML("cart"));
        return;
      }

      const clearCart = e.target.closest("[data-clear-cart]");
      if (clearCart) {
        writeCart([]);
        openModal(cartHTML("cart"));
        return;
      }

      const checkout = e.target.closest("[data-checkout]");
      if (checkout) {
        await beginCheckout(checkout);
      }
    });

    document.addEventListener("submit", async e => {
      const form = e.target.closest("[data-auth-form]");
      const recovery = e.target.closest("[data-recovery-form]");
      const reset = e.target.closest("[data-reset-password-form]");
      const profile = e.target.closest("[data-profile-form]");
      if (!form && !recovery && !reset && !profile) return;
      e.preventDefault();
      if (profile) {
        await handleProfileUpdate(profile);
        return;
      }
      if (recovery) {
        await handleRecovery(recovery);
        return;
      }
      if (reset) {
        await handlePasswordUpdate(reset);
        return;
      }
      await handleAuth(form);
    });

    document.addEventListener("keydown", e => {
      if (e.key === "Escape") closeModal();
    });
  }

  /* ── Smooth scroll for all anchor links ─────────────────────── */
  function initSmoothScroll() {
    document.addEventListener("click", e => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href");
      if (id === "#") return;
      const target = $(id);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  /* ── Newsletter form ────────────────────────────────────────── */
  function initNewsletter() {
    const form = $(".newsletter-form");
    if (!form) return;
    const input  = form.querySelector("input");
    const button = form.querySelector("button");
    if (!input || !button) return;

    button.addEventListener("click", e => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val || !val.includes("@")) {
        input.focus();
        input.style.borderColor = "#e55";
        setTimeout(() => input.style.borderColor = "", 1500);
        return;
      }
      button.textContent = "✓ ¡Suscrito!";
      button.style.background = "#06d6a0";
      button.style.color = "#fff";
      input.value = "";
      setTimeout(() => {
        button.textContent = "Suscribirme gratis";
        button.style.background = "";
        button.style.color = "";
      }, 3000);
    });
  }

  /* ── Cookie consent ────────────────────────────────────────── */
  function initCookieConsent() {
    const banner = $("[data-cookie-consent]");
    if (!banner) return;

    let saved = null;
    try { saved = localStorage.getItem("moodink-cookie-consent"); } catch (_) {}
    if (saved) {
      banner.hidden = true;
      return;
    }

    banner.hidden = false;

    banner.addEventListener("click", e => {
      const btn = e.target.closest("[data-cookie-action]");
      if (!btn) return;
      const action = btn.dataset.cookieAction || "essential";
      try {
        localStorage.setItem("moodink-cookie-consent", action);
        localStorage.setItem("moodink-cookie-consent-date", new Date().toISOString());
      } catch (_) {}
      banner.hidden = true;
      document.documentElement.dataset.cookieConsent = action;
    });
  }

  /* ── GSAP scroll-reveal (enhanced) ─────────────────────────── */
  function initGsapReveals() {
    if (!window.gsap || !window.ScrollTrigger) return;
    gsap.registerPlugin(ScrollTrigger);

    // Section headers stagger
    $$(".section-header").forEach(header => {
      const children = Array.from(header.children);
      if (!children.length) return;
      gsap.from(children, {
        y: 30,
        opacity: 0,
        duration: .7,
        stagger: .1,
        ease: "power3.out",
        scrollTrigger: {
          trigger: header,
          start: "top 88%",
          once: true
        }
      });
    });
  }

  function initAuthSession() {
    const client = getSupabaseClient();
    if (!client) return;

    client.auth.getSession()
      .then(({ data: sessionData }) => setHeaderSession(sessionData?.session?.user || null))
      .catch(error => console.warn("[MoodInk auth session]", error));

    client.auth.onAuthStateChange((event, session) => {
      setHeaderSession(session?.user || null);
      if (event === "PASSWORD_RECOVERY") {
        openModal(resetPasswordHTML());
      }
    });
  }

  function initCheckoutReturn() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") !== "success") return;
    const sessionId = params.get("session_id") || "";
    const clearKey = sessionId || "latest";
    if (localStorage.getItem(CHECKOUT_CLEAR_KEY) !== clearKey) {
      writeCart([]);
      localStorage.setItem(CHECKOUT_CLEAR_KEY, clearKey);
    }
    openModal(checkoutSuccessHTML());
    params.delete("checkout");
    params.delete("session_id");
    const clean = window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash;
    window.history.replaceState({}, document.title, clean);
  }

  function initScrollProgress() {
    const bar = $("[data-scroll-progress]");
    if (!bar) return;
    let ticking = false;

    function update() {
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / max));
      bar.style.transform = "scaleX(" + progress + ")";
      ticking = false;
    }

    function requestUpdate() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
  }

  /* ── Boot ───────────────────────────────────────────────────── */
  function boot() {
    // 1. Mounts (idempotent)
    safe(mountStats,        "mountStats");
    safe(mountCategories,   "mountCategories");
    safe(mountChips,        "mountChips");
    safe(mountProducts,     "mountProducts");
    safe(mountPacks,        "mountPacks");
    safe(mountTestimonials, "mountTestimonials");
    safe(mountAudience,     "mountAudience");

    // 2. UI interactions
    safe(initHeader,        "initHeader");
    safe(initScrollProgress,"initScrollProgress");
    safe(initImageProtection, "initImageProtection");
    safe(initLogoScroll,    "initLogoScroll");
    safe(initMobileNav,     "initMobileNav");
    safe(initLangSwitch,    "initLangSwitch");
    safe(initSmoothScroll,  "initSmoothScroll");
    safe(initReveals,       "initReveals");
    safe(initFilters,       "initFilters");
    safe(initSearch,        "initSearch");
    safe(initCart,          "initCart");
    safe(initAuthSession,   "initAuthSession");
    safe(initCheckoutReturn,"initCheckoutReturn");
    safe(initNewsletter,    "initNewsletter");
    safe(initCookieConsent, "initCookieConsent");
    safe(checkFreshBuildDaily, "checkFreshBuildDaily");

    // 3. GSAP enhancements (gracefully degrade if not loaded)
    if (window.gsap && window.ScrollTrigger) {
      safe(initGsapReveals, "initGsapReveals");
    }

    document.documentElement.classList.add("is-ready");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

})();

/* ── PROMO VIDEO CONTROLLER (injected) ─────────────────────── */
(function () {
  "use strict";

  function initPromoVideo() {
    var scenes    = document.querySelectorAll(".promo-scene");
    var dots      = document.querySelectorAll(".promo-dot");
    var playBtn   = document.getElementById("promoPlayBtn");
    var screen    = document.getElementById("promoScreen");
    if (!scenes.length || !screen) return;

    var current   = 0;
    var total     = scenes.length;
    var timer     = null;
    var playing   = true;
    var DURATION  = 5000; // ms per scene

    function showScene(idx) {
      // Remove leaving class from all, hide non-active
      scenes.forEach(function(s, i) {
        if (i === current && i !== idx) {
          s.classList.add("leaving");
          setTimeout(function() {
            s.style.display = "none";
            s.classList.remove("leaving");
          }, 500);
        } else if (i !== idx) {
          s.style.display = "none";
        }
      });

      current = idx;
      var active = scenes[current];
      active.style.display = "flex";
      active.style.animation = "none";
      void active.offsetWidth; // force reflow
      active.style.animation = "";

      // Re-trigger draw animations in SVG
      var drawPaths = active.querySelectorAll(".draw-path");
      drawPaths.forEach(function(p) {
        p.style.animation = "none";
        void p.offsetWidth;
        p.style.animation = "";
      });

      dots.forEach(function(d, i) {
        d.classList.toggle("active", i === current);
      });
    }

    function next() {
      showScene((current + 1) % total);
    }

    function startTimer() {
      clearInterval(timer);
      timer = setInterval(next, DURATION);
    }

    function stopTimer() {
      clearInterval(timer);
    }

    // Dot clicks
    dots.forEach(function(dot, i) {
      dot.addEventListener("click", function() {
        showScene(i);
        if (playing) { stopTimer(); startTimer(); }
      });
    });

    // Play/pause
    if (playBtn) {
      playBtn.addEventListener("click", function() {
        playing = !playing;
        playBtn.textContent = playing ? "⏸" : "▶";
        playBtn.setAttribute("aria-label", playing ? "Pausar video" : "Reproducir video");
        playing ? startTimer() : stopTimer();
      });
    }

    // Pause when tab hidden
    document.addEventListener("visibilitychange", function() {
      if (document.hidden) { stopTimer(); }
      else if (playing) { startTimer(); }
    });

    // Pause when out of viewport
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function(entries) {
        entries.forEach(function(e) {
          if (e.isIntersecting && playing) { startTimer(); }
          else { stopTimer(); }
        });
      }, { threshold: 0.3 });
      io.observe(screen);
    }

    // Start
    showScene(0);
    startTimer();
  }

  // Wait for DOM
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPromoVideo);
  } else {
    initPromoVideo();
  }
})();
