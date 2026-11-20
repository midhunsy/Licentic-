/*!
 * Licentic pricing widget — shows a product's live plans and prices on any website.
 *
 *   <div data-licentic-pricing="GEOTRACK_X3QS"></div>
 *   <script src="https://dashboard.licentic.org/api/public/pricing-widget.js" async></script>
 *
 * Options (attributes on the div):
 *   data-buy-url   where a plan's button goes: "licentic" for Licentic's secure checkout page
 *                  (the plan's real price is charged and the license key is emailed), or your own
 *                  URL with {plan} {planId} {licenseId} {cycle} {ref} filled in,
 *                  e.g. "https://geotrack.example/signup?plan={planId}&cycle={cycle}"
 *   data-buy-text  button text (default "Get started")
 *   data-cycle     billing cycle shown first: monthly | quarterly | half-yearly | yearly
 *   data-accent    accent colour, e.g. "#0EA5E9"
 *   data-columns   cards per row on wide screens (default: up to 4)
 *
 * Prices come from Licentic every time the page loads (and every 5 minutes while it stays
 * open), so a change made in the Licentic dashboard shows on the website by itself.
 *
 * Partner referrals: a visitor who arrives with ?ref=<code> (from a partner's referral link) is
 * remembered on this site for 30 days, and the checkout links carry the code, so the purchase is
 * credited to that partner.
 *
 * For your own design: LicenticPricing.load("GEOTRACK_X3QS").then((pricing) => ...), or listen
 * for the "licentic:pricing" event on the div (event.detail is the same data).
 */
(function () {
  "use strict";
  if (window.LicenticPricing && window.LicenticPricing.version) return;

  var script = document.currentScript;
  var API = (script && script.src ? new URL(script.src).origin : "") || "";
  var REFRESH_MS = 5 * 60 * 1000;
  var CYCLE_LABEL = { monthly: "Monthly", quarterly: "Quarterly", "half-yearly": "Half-yearly", yearly: "Yearly" };
  var CYCLE_NOUN = { monthly: "month", quarterly: "quarter", "half-yearly": "half-year", yearly: "year" };

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }

  function inr(n) {
    var frac = Number(n) % 1 ? 2 : 0; // whole rupees, or always two decimals (1,174.10)
    return "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: frac, maximumFractionDigits: frac });
  }

  var styled = false;
  function addStyles() {
    if (styled) return;
    styled = true;
    var css =
      ".lcp{--lcp-accent:#0EA5E9;font-family:inherit;color:#0f172a}" +
      ".lcp-tabs{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:0 0 20px}" +
      ".lcp-tab{border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:999px;padding:7px 14px;font-size:13px;font-weight:600;cursor:pointer}" +
      ".lcp-tab[aria-pressed=true]{background:var(--lcp-accent);border-color:var(--lcp-accent);color:#fff}" +
      ".lcp-tab small{margin-left:6px;font-weight:700;opacity:.85}" +
      ".lcp-grid{display:grid;gap:18px;grid-template-columns:repeat(var(--lcp-cols,4),minmax(0,1fr))}" +
      "@media(max-width:1000px){.lcp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
      "@media(max-width:620px){.lcp-grid{grid-template-columns:1fr}}" +
      ".lcp-card{border:1px solid #e2e8f0;border-radius:16px;padding:22px;background:#fff;display:flex;flex-direction:column;box-shadow:0 4px 18px rgba(15,23,42,.06)}" +
      ".lcp-name{font-size:18px;font-weight:700;margin:0 0 4px}" +
      ".lcp-users{font-size:13px;color:#64748b;margin:0 0 14px}" +
      ".lcp-price{font-size:30px;font-weight:800;line-height:1.1}" +
      ".lcp-price span{font-size:14px;font-weight:600;color:#64748b}" +
      ".lcp-was{font-size:13px;color:#94a3b8;text-decoration:line-through;margin-top:2px}" +
      ".lcp-billed{font-size:12.5px;color:#475569;margin:6px 0 16px}" +
      ".lcp-feat{list-style:none;padding:0;margin:0 0 18px;font-size:14px;color:#334155;flex:1}" +
      ".lcp-feat li{padding:4px 0 4px 22px;position:relative}" +
      ".lcp-feat li:before{content:'\\2713';position:absolute;left:0;color:var(--lcp-accent);font-weight:800}" +
      ".lcp-btn{display:block;text-align:center;background:var(--lcp-accent);color:#fff;border-radius:10px;padding:11px 14px;font-weight:700;text-decoration:none;font-size:14px}" +
      ".lcp-btn[aria-disabled=true]{background:#cbd5e1;pointer-events:none}" +
      ".lcp-note{text-align:center;font-size:12px;color:#64748b;margin-top:14px}" +
      ".lcp-msg{text-align:center;color:#64748b;font-size:14px;padding:24px}";
    document.head.appendChild(h("style", { "data-licentic-pricing-styles": "" }, [css]));
  }

  var cache = {};
  function load(code, fresh) {
    if (!fresh && cache[code]) return cache[code];
    var url = API + "/api/public/pricing/" + encodeURIComponent(code);
    cache[code] = fetch(url, { credentials: "omit", cache: fresh ? "no-cache" : "default" }).then(function (r) {
      if (!r.ok) throw new Error(r.status === 404 ? "Unknown product code" : "Pricing unavailable");
      return r.json();
    });
    cache[code].catch(function () { delete cache[code]; });
    return cache[code];
  }

  // A partner's referral code from this visit (?ref=) or one in the last 30 days
  var REF_KEY = "licentic_ref";
  var REF_DAYS = 30;
  function referralCode() {
    var fromUrl = null;
    try { fromUrl = new URLSearchParams(location.search).get("ref"); } catch (e) { fromUrl = null; }
    if (fromUrl && /^[A-Za-z2-9]{6,12}$/.test(fromUrl)) {
      try { localStorage.setItem(REF_KEY, JSON.stringify({ code: fromUrl.toUpperCase(), at: Date.now() })); } catch (e) { /* storage off */ }
      return fromUrl.toUpperCase();
    }
    try {
      var saved = JSON.parse(localStorage.getItem(REF_KEY) || "null");
      if (saved && saved.code && Date.now() - saved.at < REF_DAYS * 86400000) return saved.code;
    } catch (e) { /* storage off */ }
    return "";
  }
  var REF = referralCode();

  function buyLink(template, plan, cycle) {
    if (template === "licentic") {
      return plan.checkoutUrl ? plan.checkoutUrl + "?cycle=" + encodeURIComponent(cycle) + (REF ? "&ref=" + encodeURIComponent(REF) : "") : "#";
    }
    return template
      .replace(/\{ref\}/g, encodeURIComponent(REF))
      .replace(/\{planId\}/g, encodeURIComponent(plan.id))
      .replace(/\{plan\}/g, encodeURIComponent(plan.name))
      .replace(/\{licenseId\}/g, encodeURIComponent(plan.licenseId || ""))
      .replace(/\{cycle\}/g, encodeURIComponent(cycle));
  }

  function render(el, data) {
    var cycle = el.__lcpCycle || el.getAttribute("data-cycle") || "monthly";
    if (data.cycles.indexOf(cycle) < 0) cycle = data.cycles[0];
    el.__lcpCycle = cycle;
    var accent = el.getAttribute("data-accent");
    var cols = parseInt(el.getAttribute("data-columns"), 10);
    var buyUrl = el.getAttribute("data-buy-url");
    var buyText = el.getAttribute("data-buy-text") || "Get started";

    // Discount badges: the biggest discount any plan gives on that cycle
    var best = {};
    data.cycles.forEach(function (c) {
      best[c] = data.plans.reduce(function (m, p) { return Math.max(m, p.cycles[c].discountPct || 0); }, 0);
    });

    var tabs = h("div", { class: "lcp-tabs", role: "group", "aria-label": "Billing cycle" },
      data.cycles.map(function (c) {
        return h("button", {
          type: "button", class: "lcp-tab", "aria-pressed": String(c === cycle),
          onclick: function () { el.__lcpCycle = c; render(el, data); },
        }, [CYCLE_LABEL[c] || c, best[c] ? h("small", { text: "-" + best[c] + "%" }) : null]);
      })
    );

    var cards = data.plans.map(function (p) {
      var q = p.cycles[cycle];
      var priceEl = p.free
        ? h("div", { class: "lcp-price", text: "Free" })
        : h("div", { class: "lcp-price" }, [inr(q.perMonth), h("span", { text: " /month" })]);
      var was = !p.free && q.discountPct ? h("div", { class: "lcp-was", text: inr(q.beforeDiscount / q.months) + " /month" }) : null;
      var billed = p.free
        ? h("div", { class: "lcp-billed", text: "No payment needed" })
        : h("div", { class: "lcp-billed", text: inr(q.subtotal) + " per " + (CYCLE_NOUN[cycle] || cycle) + " + " + data.gstRate + "% GST (" + inr(q.total) + " total)" });
      var feats = h("ul", { class: "lcp-feat" }, p.features.map(function (f) { return h("li", { text: f.label }); }));
      var btn = null;
      if (buyUrl) {
        btn = h("a", {
          class: "lcp-btn", href: p.available ? buyLink(buyUrl, p, cycle) : "#",
          "aria-disabled": String(!p.available), rel: "noopener",
        }, [p.available ? buyText : "Not available right now"]);
      }
      return h("div", { class: "lcp-card" }, [
        h("h3", { class: "lcp-name", text: p.name }),
        h("p", { class: "lcp-users", text: p.users + (p.users === 1 ? " user" : " users") + " included" }),
        priceEl, was, billed, feats, btn,
      ]);
    });

    var root = h("div", { class: "lcp" }, [
      tabs,
      h("div", { class: "lcp-grid" }, cards),
      h("p", { class: "lcp-note", text: "Prices in INR, exclusive of " + data.gstRate + "% GST unless shown as total." }),
    ]);
    if (accent && /^#[0-9a-f]{3,8}$/i.test(accent)) root.style.setProperty("--lcp-accent", accent);
    if (cols > 0 && cols <= 6) root.style.setProperty("--lcp-cols", String(Math.min(cols, data.plans.length || 1)));
    else root.style.setProperty("--lcp-cols", String(Math.min(4, data.plans.length || 1)));
    if (!data.plans.length) root = h("div", { class: "lcp-msg", text: "No plans published yet." });

    el.innerHTML = "";
    el.appendChild(root);
  }

  function mount(el, fresh) {
    var code = el.getAttribute("data-licentic-pricing");
    if (!code || el.__lcpPending) return; // one load at a time per element
    el.__lcpPending = true;
    addStyles();
    if (!el.__lcpData) { el.innerHTML = ""; el.appendChild(h("div", { class: "lcp-msg", text: "Loading prices…" })); }
    load(code, fresh).finally(function () { el.__lcpPending = false; }).then(function (data) {
      var sig = JSON.stringify(data.plans);
      if (el.__lcpSig === sig) return; // nothing changed
      el.__lcpSig = sig;
      el.__lcpData = data;
      render(el, data);
      el.dispatchEvent(new CustomEvent("licentic:pricing", { detail: data, bubbles: true }));
    }).catch(function (err) {
      // Keep showing the last prices if a refresh fails
      if (!el.__lcpData) { el.innerHTML = ""; el.appendChild(h("div", { class: "lcp-msg", text: "Prices could not be loaded (" + err.message + ")." })); }
    });
  }

  function mountAll(fresh) {
    var els = document.querySelectorAll("[data-licentic-pricing]");
    for (var i = 0; i < els.length; i++) mount(els[i], fresh);
  }

  window.LicenticPricing = {
    version: "1.0.0",
    load: function (code) { return load(code, true); },
    refresh: function () { mountAll(true); },
    // Redraw one element now, e.g. after changing its data-* options
    render: function (el) { el.__lcpSig = null; el.__lcpCycle = null; mount(el, true); },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { mountAll(false); });
  else mountAll(false);

  // Single-page apps (React, Vue…) add the pricing element after this script has run, or
  // swap it when the visitor navigates: draw every new one as soon as it appears
  if (window.MutationObserver) {
    new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (n.nodeType !== 1) continue;
          if (n.hasAttribute("data-licentic-pricing") && !n.__lcpData) mount(n, false);
          var inner = n.querySelectorAll ? n.querySelectorAll("[data-licentic-pricing]") : [];
          for (var k = 0; k < inner.length; k++) if (!inner[k].__lcpData) mount(inner[k], false);
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  setInterval(function () { if (!document.hidden) mountAll(true); }, REFRESH_MS);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) mountAll(true); });
})();
