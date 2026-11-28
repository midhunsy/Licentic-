/*!
 * Licentic feedback widget: a feedback form for a product's website. Everything sent arrives in
 * Licentic under Feedback, filed under the product.
 *
 * A floating "Feedback" button on every page:
 *   <script src="https://dashboard.licentic.org/api/public/feedback-widget.js" data-product="GEOTRACK_X3QS" async></script>
 *
 * Or the form inside your page:
 *   <div data-licentic-feedback="GEOTRACK_X3QS"></div>
 *   <script src="https://dashboard.licentic.org/api/public/feedback-widget.js" async></script>
 *
 * Options (attributes on the script tag or the div):
 *   data-accent        colour of buttons and stars, e.g. "#0EA5E9"
 *   data-title         heading (default "Share your feedback")
 *   data-button-text   the floating button's text (default "Feedback")
 *   data-position      floating button side: right (default) | left
 *   data-email         optional (default) | required | hidden
 *   data-user-name, data-user-email   fill in who is signed in (those fields are then not asked)
 *   data-screenshots   on (default) | off: let people attach up to 3 screenshots (shrunk on the phone)
 *
 * Your own form: LicenticFeedback.send("GEOTRACK_X3QS", { rating: 5, category: "idea", message: "…" })
 * returns a promise. LicenticFeedback.open() opens the floating form.
 */
(function () {
  "use strict";
  if (window.LicenticFeedback && window.LicenticFeedback.version) return;

  var script = document.currentScript;
  if (!script || !script.src || script.src.indexOf("feedback-widget.js") < 0) {
    var tags = document.querySelectorAll('script[src*="/api/public/feedback-widget.js"]');
    script = tags.length ? tags[tags.length - 1] : null;
  }
  var API = (script && script.src ? new URL(script.src).origin : "") || "";
  var TYPES = [["idea", "Idea"], ["problem", "Problem"], ["praise", "Praise"], ["question", "Question"]];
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
      ".lcf{--lcf-accent:#0EA5E9;font-family:inherit;color:#0f172a;font-size:14px;line-height:1.45;box-sizing:border-box}" +
      ".lcf *{box-sizing:border-box}" +
      ".lcf-card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:18px;max-width:440px}" +
      ".lcf h3{margin:0 0 4px;font-size:17px;font-weight:700}" +
      ".lcf p.lcf-sub{margin:0 0 14px;color:#64748b;font-size:13px}" +
      ".lcf label{display:block;font-size:12px;font-weight:600;color:#334155;margin:10px 0 4px}" +
      ".lcf-stars{display:flex;gap:4px}" +
      ".lcf-star{background:none;border:0;padding:2px;cursor:pointer;font-size:26px;line-height:1;color:#cbd5e1}" +
      ".lcf-star[aria-pressed=true],.lcf-star.lcf-hover{color:var(--lcf-accent)}" +
      ".lcf-star:focus-visible,.lcf-type:focus-visible,.lcf button:focus-visible,.lcf input:focus,.lcf textarea:focus{outline:2px solid var(--lcf-accent);outline-offset:2px}" +
      ".lcf-types{display:flex;flex-wrap:wrap;gap:6px}" +
      ".lcf-type{border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:600;cursor:pointer}" +
      ".lcf-type[aria-pressed=true]{background:var(--lcf-accent);border-color:var(--lcf-accent);color:#fff}" +
      ".lcf input,.lcf textarea{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font:inherit;color:#0f172a;background:#fff}" +
      ".lcf textarea{min-height:96px;resize:vertical}" +
      ".lcf-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}" +
      ".lcf-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}" +
      ".lcf-send{margin-top:14px;width:100%;border:0;border-radius:8px;background:var(--lcf-accent);color:#fff;font-weight:700;padding:10px;cursor:pointer;font-size:14px}" +
      ".lcf-send[disabled]{opacity:.6;cursor:default}" +
      ".lcf-err{color:#b91c1c;font-size:12px;margin-top:8px}" +
      ".lcf-files{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}" +
      ".lcf-thumb{position:relative;width:56px;height:56px;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0}" +
      ".lcf-thumb img{width:100%;height:100%;object-fit:cover}" +
      ".lcf-thumb button{position:absolute;top:1px;right:1px;border:0;border-radius:999px;width:18px;height:18px;line-height:18px;padding:0;background:rgba(15,23,42,.7);color:#fff;cursor:pointer;font-size:12px}" +
      ".lcf-attach{display:inline-block;margin-top:8px;border:1px dashed #94a3b8;border-radius:8px;padding:7px 12px;font-size:13px;color:#334155;cursor:pointer;background:#f8fafc}" +
      ".lcf-done{text-align:center;padding:18px 6px}" +
      ".lcf-done b{display:block;font-size:16px;margin-bottom:4px}" +
      ".lcf-fab{position:fixed;bottom:20px;z-index:2147483000;border:0;border-radius:999px;background:var(--lcf-accent);color:#fff;font-weight:700;padding:11px 18px;box-shadow:0 6px 20px rgba(15,23,42,.25);cursor:pointer;font-family:inherit;font-size:14px}" +
      ".lcf-panel{position:fixed;bottom:76px;z-index:2147483001;width:min(380px,calc(100vw - 32px));max-height:calc(100vh - 100px);overflow:auto;box-shadow:0 18px 50px rgba(15,23,42,.28);border-radius:14px}" +
      ".lcf-panel .lcf-card{max-width:none;border:0}" +
      ".lcf-close{position:absolute;top:10px;right:12px;background:none;border:0;font-size:20px;color:#64748b;cursor:pointer;line-height:1}" +
      "@media (max-width:420px){.lcf-row{grid-template-columns:1fr}}";
    document.head.appendChild(h("style", { "data-licentic-feedback-style": "" }, [css]));
  }

  // Phone photos are large: the longest side becomes at most 1600 px (small PNG screenshots stay PNG)
  function shrink(file) {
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
    return fetch(API + "/api/public/feedback/" + encodeURIComponent(code), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify(Object.assign({ pageUrl: location.href }, data || {})),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 413) throw new Error("The screenshots are too large to send. Try one at a time.");
        if (!r.ok) throw new Error(j.message || "Could not send your feedback. Please try again.");
        return j;
      });
    });
  }

  function opt(el, name, fallback) {
    var v = el && el.getAttribute("data-" + name);
    return v === null || v === undefined || v === "" ? fallback : v;
  }

  // Builds one form; `onDone` runs after a successful send
  function buildForm(code, cfg, onDone) {
    var n = ++uid;
    var state = { rating: 0, category: "" };
    var knownName = cfg.userName, knownEmail = cfg.userEmail;
    var emailMode = knownEmail ? "hidden" : cfg.email;

    var stars = [];
    var starRow = h("div", { class: "lcf-stars", role: "group", "aria-label": "Rating" });
    function paint(upto, cls) {
      stars.forEach(function (s, i) {
        if (cls) s.classList.toggle("lcf-hover", i < upto);
        else s.setAttribute("aria-pressed", String(i < upto));
      });
    }
    for (var i = 1; i <= 5; i++) {
      (function (value) {
        var b = h("button", {
          type: "button", class: "lcf-star", "aria-label": value + (value === 1 ? " star" : " stars"), "aria-pressed": "false", text: "★",
          onclick: function () { state.rating = state.rating === value ? 0 : value; paint(state.rating); },
          onmouseenter: function () { paint(value, true); },
          onmouseleave: function () { paint(0, true); },
        });
        stars.push(b);
        starRow.appendChild(b);
      })(i);
    }

    var typeRow = h("div", { class: "lcf-types", role: "group", "aria-label": "Type of feedback" });
    var typeButtons = TYPES.map(function (t) {
      var b = h("button", {
        type: "button", class: "lcf-type", "aria-pressed": "false", text: t[1],
        onclick: function () {
          state.category = state.category === t[0] ? "" : t[0];
          typeButtons.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b && state.category === t[0])); });
        },
      });
      typeRow.appendChild(b);
      return b;
    });

    var msg = h("textarea", { id: "lcf-msg-" + n, maxlength: "2000", placeholder: "What should we know?" });
    var nameInput = h("input", { id: "lcf-name-" + n, type: "text", maxlength: "100", autocomplete: "name" });
    var emailInput = h("input", { id: "lcf-email-" + n, type: "email", maxlength: "200", autocomplete: "email", required: emailMode === "required" });
    var trap = h("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });
    var err = h("div", { class: "lcf-err", role: "alert" });
    var btn = h("button", { type: "submit", class: "lcf-send", text: "Send feedback" });

    // Screenshots (camera or gallery on a phone), up to 3
    var shots = [];
    var thumbs = h("div", { class: "lcf-files" });
    var picker = h("input", { type: "file", accept: "image/*", multiple: true, style: "display:none" });
    var attach = cfg.screenshots ? h("label", { class: "lcf-attach" }, ["📷 Add screenshot", picker]) : null;
    function paintShots() {
      thumbs.innerHTML = "";
      shots.forEach(function (f, i) {
        thumbs.appendChild(h("div", { class: "lcf-thumb" }, [
          h("img", { src: f.data, alt: f.name }),
          h("button", { type: "button", "aria-label": "Remove " + f.name, text: "×", onclick: function () { shots.splice(i, 1); paintShots(); } }),
        ]));
      });
      if (attach) attach.style.display = shots.length >= 3 ? "none" : "";
    }
    picker.addEventListener("change", function () {
      err.textContent = "";
      var chosen = Array.prototype.slice.call(picker.files || []).filter(function (f) { return /^image\//.test(f.type); });
      picker.value = "";
      chosen = chosen.slice(0, 3 - shots.length);
      attach.textContent = "Adding…";
      Promise.all(chosen.map(shrink))
        .then(function (read) { shots = shots.concat(read); })
        .catch(function (e) { err.textContent = e.message; })
        .then(function () { attach.textContent = "📷 Add screenshot"; attach.appendChild(picker); paintShots(); });
    });

    var who = null;
    if (!knownName || emailMode !== "hidden") {
      var cells = [];
      if (!knownName) cells.push(h("div", null, [h("label", { for: "lcf-name-" + n, text: "Name (optional)" }), nameInput]));
      if (emailMode !== "hidden") cells.push(h("div", null, [h("label", { for: "lcf-email-" + n, text: emailMode === "required" ? "Email" : "Email (optional)" }), emailInput]));
      who = h("div", { class: cells.length > 1 ? "lcf-row" : "" }, cells);
    }

    var form = h("form", { novalidate: true }, [
      h("label", { text: "How would you rate it?" }), starRow,
      h("label", { text: "What is it about?" }), typeRow,
      h("label", { for: "lcf-msg-" + n, text: "Your feedback" }), msg,
      attach, thumbs,
      who,
      h("div", { class: "lcf-hp" }, [trap]),
      btn, err,
    ]);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      err.textContent = "";
      var message = msg.value.trim();
      var email = knownEmail || emailInput.value.trim();
      if (!state.rating && message.length < 2 && !shots.length) { err.textContent = "Pick a rating, write a few words or add a screenshot."; return; }
      if (emailMode === "required" && !email) { err.textContent = "Please add your email."; emailInput.focus(); return; }
      btn.disabled = true;
      btn.textContent = "Sending…";
      send(code, {
        rating: state.rating || null, category: state.category || "other", message: message,
        name: knownName || nameInput.value.trim() || null, email: email || null, website: trap.value,
        images: shots,
      }).then(function () {
        onDone();
      }).catch(function (e2) {
        err.textContent = e2.message;
        btn.disabled = false;
        btn.textContent = "Send feedback";
      });
    });
    return form;
  }

  function card(code, cfg, extra) {
    var wrap = h("div", { class: "lcf-card" });
    function render() {
      wrap.innerHTML = "";
      if (extra) wrap.appendChild(extra);
      wrap.appendChild(h("h3", { text: cfg.title }));
      wrap.appendChild(h("p", { class: "lcf-sub", text: "We read every message." }));
      wrap.appendChild(buildForm(code, cfg, function () {
        wrap.innerHTML = "";
        if (extra) wrap.appendChild(extra);
        wrap.appendChild(h("div", { class: "lcf-done", role: "status" }, [
          h("b", { text: "Thank you!" }), "Your feedback has been sent.",
          h("div", null, [h("button", { type: "button", class: "lcf-type", style: "margin-top:12px", text: "Send more", onclick: render })]),
        ]));
      }));
    }
    render();
    return wrap;
  }

  function config(el) {
    return {
      accent: opt(el, "accent", "#0EA5E9"),
      title: opt(el, "title", "Share your feedback"),
      buttonText: opt(el, "button-text", "Feedback"),
      position: opt(el, "position", "right") === "left" ? "left" : "right",
      email: ["required", "hidden"].indexOf(opt(el, "email", "optional")) >= 0 ? opt(el, "email") : "optional",
      userName: opt(el, "user-name", null),
      userEmail: opt(el, "user-email", null),
      screenshots: opt(el, "screenshots", "on") !== "off",
    };
  }

  // Inline forms
  function mountInline(el) {
    if (el.getAttribute("data-licentic-mounted")) return;
    el.setAttribute("data-licentic-mounted", "1");
    var cfg = config(el);
    var root = h("div", { class: "lcf", style: "--lcf-accent:" + cfg.accent });
    root.appendChild(card(el.getAttribute("data-licentic-feedback"), cfg));
    el.innerHTML = "";
    el.appendChild(root);
  }

  // The floating button
  var fab = null;
  var openPanel = function () {};
  function mountButton(code, cfg) {
    if (fab) return;
    var side = cfg.position + ":20px";
    var root = h("div", { class: "lcf", style: "--lcf-accent:" + cfg.accent });
    var panel = null;
    var lastFocus = null;
    function close() {
      if (!panel) return;
      panel.remove();
      panel = null;
      fab.setAttribute("aria-expanded", "false");
      if (lastFocus) lastFocus.focus();
    }
    openPanel = function () {
      if (panel) return;
      lastFocus = document.activeElement;
      var closeBtn = h("button", { type: "button", class: "lcf-close", "aria-label": "Close", text: "×", onclick: close });
      panel = h("div", { class: "lcf-panel", role: "dialog", "aria-modal": "false", "aria-label": cfg.title, style: side }, [card(code, cfg, closeBtn)]);
      panel.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
      root.appendChild(panel);
      fab.setAttribute("aria-expanded", "true");
      var first = panel.querySelector(".lcf-star");
      if (first) first.focus();
    };
    fab = h("button", {
      type: "button", class: "lcf-fab", style: side, "aria-haspopup": "dialog", "aria-expanded": "false", text: cfg.buttonText,
      onclick: function () { if (panel) close(); else openPanel(); },
    });
    root.appendChild(fab);
    document.body.appendChild(root);
  }

  function init() {
    addStyles();
    var nodes = document.querySelectorAll("[data-licentic-feedback]");
    for (var i = 0; i < nodes.length; i++) mountInline(nodes[i]);
    var code = script && script.getAttribute("data-product");
    if (code) mountButton(code, config(script));
  }

  window.LicenticFeedback = {
    version: "1",
    send: send,
    open: function () { openPanel(); },
    mount: function (el) { addStyles(); mountInline(el); },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
