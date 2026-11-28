/*!
 * Licentic support widget: a "raise a request" form for a product's website. Each request becomes
 * a numbered support ticket in Licentic (Support), the visitor is emailed a private link to follow
 * it, reply and attach more screenshots, and can rate the help once it's resolved.
 *
 * A floating "Help" button on every page:
 *   <script src="https://dashboard.licentic.org/api/public/support-widget.js" data-product="GEOTRACK_X3QS" async></script>
 *
 * Or the form inside your page (e.g. a Contact or Support page):
 *   <div data-licentic-support="GEOTRACK_X3QS"></div>
 *   <script src="https://dashboard.licentic.org/api/public/support-widget.js" async></script>
 *
 * Options (attributes on the script tag or the div):
 *   data-accent        colour of buttons, e.g. "#0EA5E9"
 *   data-title         heading (default "Contact support")
 *   data-button-text   the floating button's text (default "Help")
 *   data-position      floating button side: right (default) | left
 *   data-user-name, data-user-email   fill in who is signed in on your site
 */
(function () {
  "use strict";
  if (window.LicenticSupport && window.LicenticSupport.version) return;

  var script = document.currentScript;
  if (!script || !script.src || script.src.indexOf("support-widget.js") < 0) {
    var tags = document.querySelectorAll('script[src*="/api/public/support-widget.js"]');
    script = tags.length ? tags[tags.length - 1] : null;
  }
  var API = (script && script.src ? new URL(script.src).origin : "") || "";
  var TYPES = [
    ["TECHNICAL_SUPPORT", "Help using the product"],
    ["BUG_REPORT", "Something isn't working"],
    ["BILLING_QUESTION", "Billing or license"],
    ["FEATURE_REQUEST", "Suggest a feature"],
    ["SALES_INQUIRY", "Sales question"],
    ["OTHER", "Something else"],
  ];
  var MAX_FILES = 5, MAX_BYTES = 25 * 1024 * 1024; // before shrinking
  var uid = 0;

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    for (var k in attrs || {}) {
      if (attrs[k] === null || attrs[k] === undefined || attrs[k] === false) continue;
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    (children || []).forEach(function (c) { if (c) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }

  var styled = false;
  function addStyles() {
    if (styled) return;
    styled = true;
    var css =
      ".lcs{--lcs-accent:#0EA5E9;font-family:inherit;color:#0f172a;font-size:14px;line-height:1.45;box-sizing:border-box}" +
      ".lcs *{box-sizing:border-box}" +
      ".lcs-card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:18px;max-width:480px}" +
      ".lcs h3{margin:0 0 4px;font-size:17px;font-weight:700}" +
      ".lcs p.lcs-sub{margin:0 0 12px;color:#64748b;font-size:13px}" +
      ".lcs label{display:block;font-size:12px;font-weight:600;color:#334155;margin:10px 0 4px}" +
      ".lcs input,.lcs textarea,.lcs select{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font:inherit;color:#0f172a;background:#fff}" +
      ".lcs textarea{min-height:110px;resize:vertical}" +
      ".lcs input:focus,.lcs textarea:focus,.lcs select:focus,.lcs button:focus-visible{outline:2px solid var(--lcs-accent);outline-offset:1px}" +
      ".lcs-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}" +
      ".lcs-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}" +
      ".lcs-files{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}" +
      ".lcs-thumb{position:relative;width:56px;height:56px;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0}" +
      ".lcs-thumb img{width:100%;height:100%;object-fit:cover}" +
      ".lcs-thumb button{position:absolute;top:1px;right:1px;border:0;border-radius:999px;width:18px;height:18px;line-height:18px;padding:0;background:rgba(15,23,42,.7);color:#fff;cursor:pointer;font-size:12px}" +
      ".lcs-attach{display:inline-block;margin-top:6px;border:1px dashed #94a3b8;border-radius:8px;padding:6px 10px;font-size:12px;color:#334155;cursor:pointer;background:#f8fafc}" +
      ".lcs-send{margin-top:14px;width:100%;border:0;border-radius:8px;background:var(--lcs-accent);color:#fff;font-weight:700;padding:10px;cursor:pointer;font-size:14px}" +
      ".lcs-send[disabled]{opacity:.6;cursor:default}" +
      ".lcs-err{color:#b91c1c;font-size:12px;margin-top:8px}" +
      ".lcs-done{text-align:center;padding:16px 6px}" +
      ".lcs-done b{display:block;font-size:16px;margin-bottom:4px}" +
      ".lcs-done a{display:inline-block;margin-top:12px;color:#fff;background:var(--lcs-accent);border-radius:8px;padding:8px 14px;text-decoration:none;font-weight:600}" +
      ".lcs-fab{position:fixed;bottom:20px;z-index:2147483000;border:0;border-radius:999px;background:var(--lcs-accent);color:#fff;font-weight:700;padding:11px 18px;box-shadow:0 6px 20px rgba(15,23,42,.25);cursor:pointer;font-family:inherit;font-size:14px}" +
      ".lcs-panel{position:fixed;bottom:76px;z-index:2147483001;width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 100px);overflow:auto;box-shadow:0 18px 50px rgba(15,23,42,.28);border-radius:14px}" +
      ".lcs-panel .lcs-card{max-width:none;border:0}" +
      ".lcs-close{position:absolute;top:10px;right:12px;background:none;border:0;font-size:20px;color:#64748b;cursor:pointer;line-height:1}" +
      "@media (max-width:440px){.lcs-row{grid-template-columns:1fr}}";
    document.head.appendChild(h("style", { "data-licentic-support-style": "" }, [css]));
  }

  // Phone photos are large: the longest side becomes at most 1600 px (small PNG screenshots stay PNG)
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, hgt = img.naturalHeight, scale = Math.min(1, 1600 / Math.max(w, hgt));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * scale));
        c.height = Math.max(1, Math.round(hgt * scale));
        var g = c.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var png = file.type === "image/png" && file.size < 1.5 * 1024 * 1024 && scale === 1;
        var base = String(file.name || "screenshot").replace(/\.[^.]+$/, "") || "screenshot";
        resolve({ name: base + (png ? ".png" : ".jpg"), data: png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85) });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error((file.name || "This image") + " can't be read. Please send a PNG or JPEG screenshot.")); };
      img.src = url;
    });
  }

  function send(code, data) {
    if (!code) return Promise.reject(new Error("No product code"));
    return fetch(API + "/api/public/support/" + encodeURIComponent(code), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify(data || {}),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.message || "Couldn't send your request. Please try again.");
        return j;
      });
    });
  }

  function opt(el, name, fallback) {
    var v = el && el.getAttribute("data-" + name);
    return v === null || v === undefined || v === "" ? fallback : v;
  }

  function buildForm(code, cfg, onDone, channel) {
    var n = ++uid;
    var files = [];
    var nameInput = h("input", { id: "lcs-name-" + n, type: "text", maxlength: "120", autocomplete: "name", required: true, value: cfg.userName || null });
    var emailInput = h("input", { id: "lcs-email-" + n, type: "email", maxlength: "200", autocomplete: "email", required: true, value: cfg.userEmail || null });
    var type = h("select", { id: "lcs-type-" + n }, TYPES.map(function (t) { return h("option", { value: t[0], text: t[1] }); }));
    var subject = h("input", { id: "lcs-subject-" + n, type: "text", maxlength: "200", required: true, placeholder: "In a few words" });
    var msg = h("textarea", { id: "lcs-msg-" + n, maxlength: "10000", placeholder: "What happened? What did you expect?" });
    var thumbs = h("div", { class: "lcs-files" });
    var picker = h("input", { type: "file", accept: "image/*", multiple: true, style: "display:none" });
    var attach = h("label", { class: "lcs-attach" }, ["📎 Add screenshots", picker]);
    var trap = h("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });
    var err = h("div", { class: "lcs-err", role: "alert" });
    var btn = h("button", { type: "submit", class: "lcs-send", text: "Send request" });

    function paint() {
      thumbs.innerHTML = "";
      files.forEach(function (f, i) {
        thumbs.appendChild(h("div", { class: "lcs-thumb" }, [
          h("img", { src: f.data, alt: f.name }),
          h("button", { type: "button", "aria-label": "Remove " + f.name, text: "×", onclick: function () { files.splice(i, 1); paint(); } }),
        ]));
      });
      attach.style.display = files.length >= MAX_FILES ? "none" : "";
    }
    picker.addEventListener("change", function () {
      err.textContent = "";
      var chosen = Array.prototype.slice.call(picker.files || []);
      picker.value = "";
      var room = MAX_FILES - files.length;
      if (chosen.length > room) err.textContent = "Up to " + MAX_FILES + " screenshots.";
      chosen = chosen.slice(0, room).filter(function (f) {
        if (f.size > MAX_BYTES) { err.textContent = f.name + " is too large."; return false; }
        if (!/^image\//.test(f.type)) { err.textContent = f.name + " isn't an image."; return false; }
        return true;
      });
      Promise.all(chosen.map(readFile)).then(function (read) { files = files.concat(read); paint(); }).catch(function (e) { err.textContent = e.message; });
    });

    var who = [];
    if (!cfg.userName) who.push(h("div", null, [h("label", { for: "lcs-name-" + n, text: "Your name" }), nameInput]));
    if (!cfg.userEmail) who.push(h("div", null, [h("label", { for: "lcs-email-" + n, text: "Email (we reply here)" }), emailInput]));

    var form = h("form", { novalidate: true }, [
      who.length ? h("div", { class: who.length > 1 ? "lcs-row" : "" }, who) : null,
      h("label", { for: "lcs-type-" + n, text: "What is it about?" }), type,
      h("label", { for: "lcs-subject-" + n, text: "Subject" }), subject,
      h("label", { for: "lcs-msg-" + n, text: "Details" }), msg,
      attach, thumbs,
      h("div", { class: "lcs-hp" }, [trap]),
      btn, err,
    ]);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      err.textContent = "";
      var name = (cfg.userName || nameInput.value).trim();
      var email = (cfg.userEmail || emailInput.value).trim();
      if (name.length < 2) { err.textContent = "Please add your name."; return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = "Please add a valid email: we reply there."; return; }
      if (subject.value.trim().length < 3) { err.textContent = "Please add a short subject."; subject.focus(); return; }
      if (msg.value.trim().length < 2 && !files.length) { err.textContent = "Please describe the problem or add a screenshot."; msg.focus(); return; }
      btn.disabled = true;
      btn.textContent = "Sending…";
      send(code, {
        name: name, email: email, category: type.value, subject: subject.value.trim(), message: msg.value.trim(),
        images: files, website: trap.value, channel: channel, pageUrl: location.href,
      }).then(function (res) { onDone(res); }).catch(function (e2) {
        err.textContent = e2.message;
        btn.disabled = false;
        btn.textContent = "Send request";
      });
    });
    return form;
  }

  function card(code, cfg, extra, channel) {
    var wrap = h("div", { class: "lcs-card" });
    function render() {
      wrap.innerHTML = "";
      if (extra) wrap.appendChild(extra);
      wrap.appendChild(h("h3", { text: cfg.title }));
      wrap.appendChild(h("p", { class: "lcs-sub", text: "We'll email you a link to follow your request and reply." }));
      wrap.appendChild(buildForm(code, cfg, function (res) {
        wrap.innerHTML = "";
        if (extra) wrap.appendChild(extra);
        wrap.appendChild(h("div", { class: "lcs-done", role: "status" }, [
          h("b", { text: "Request " + (res.reference || "") + " received" }),
          "We've emailed you a link to follow it. You can add more details or screenshots there.",
          res.url ? h("div", null, [h("a", { href: res.url, target: "_blank", rel: "noopener", text: "Open my request" })]) : null,
          h("div", null, [h("button", { type: "button", class: "lcs-attach", style: "margin-top:12px", text: "Raise another request", onclick: render })]),
        ]));
      }, channel));
    }
    render();
    return wrap;
  }

  function config(el) {
    return {
      accent: opt(el, "accent", "#0EA5E9"),
      title: opt(el, "title", "Contact support"),
      buttonText: opt(el, "button-text", "Help"),
      position: opt(el, "position", "right") === "left" ? "left" : "right",
      userName: opt(el, "user-name", null),
      userEmail: opt(el, "user-email", null),
    };
  }

  function mountInline(el) {
    if (el.getAttribute("data-licentic-mounted")) return;
    el.setAttribute("data-licentic-mounted", "1");
    var cfg = config(el);
    var root = h("div", { class: "lcs", style: "--lcs-accent:" + cfg.accent });
    root.appendChild(card(el.getAttribute("data-licentic-support"), cfg, null, "website"));
    el.innerHTML = "";
    el.appendChild(root);
  }

  var fab = null;
  var openPanel = function () {};
  function mountButton(code, cfg) {
    if (fab) return;
    var side = cfg.position + ":20px";
    var root = h("div", { class: "lcs", style: "--lcs-accent:" + cfg.accent });
    var panel = null;
    function close() {
      if (!panel) return;
      panel.remove();
      panel = null;
      fab.setAttribute("aria-expanded", "false");
      fab.focus();
    }
    openPanel = function () {
      if (panel) return;
      var closeBtn = h("button", { type: "button", class: "lcs-close", "aria-label": "Close", text: "×", onclick: close });
      panel = h("div", { class: "lcs-panel", role: "dialog", "aria-modal": "false", "aria-label": cfg.title, style: side }, [card(code, cfg, closeBtn, "widget")]);
      panel.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
      root.appendChild(panel);
      fab.setAttribute("aria-expanded", "true");
      var first = panel.querySelector("input,select,textarea");
      if (first) first.focus();
    };
    fab = h("button", {
      type: "button", class: "lcs-fab", style: side, "aria-haspopup": "dialog", "aria-expanded": "false", text: cfg.buttonText,
      onclick: function () { if (panel) close(); else openPanel(); },
    });
    root.appendChild(fab);
    document.body.appendChild(root);
  }

  function init() {
    addStyles();
    var nodes = document.querySelectorAll("[data-licentic-support]");
    for (var i = 0; i < nodes.length; i++) mountInline(nodes[i]);
    var code = script && script.getAttribute("data-product");
    if (code) mountButton(code, config(script));
  }

  window.LicenticSupport = {
    version: "1",
    send: send,
    open: function () { openPanel(); },
    mount: function (el) { addStyles(); mountInline(el); },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
