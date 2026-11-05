// Asistente GNP: fills the visible form on the page with the selected client's data.
//
// Safety rules (do not relax):
//   - It only types into fields and picks options in dropdowns, radios and checkboxes.
//   - It never clicks submit buttons or buttons that issue, pay, send or confirm.
//   - It never presses Enter.
// The agent always moves between steps and submits by himself.
(() => {
  if (window.__gnpAssist) return;
  const A = (window.__gnpAssist = { version: "0.1.0" });

  // ------------------------------------------------------------------ text helpers
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9ñ]+/g, " ")
      .trim();
  const words = (s) => String(s || "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-.]+/g, " ");
  const stripTimestamp = (s) => String(s || "").replace(/\d{6,}$/, ""); // GNP adds Date.now() to input names
  const AUTO_ID = /^(mat-|cdk-|ng-|mdc-|ui-id|input-|select-|radio-|checkbox-)|\d{3,}|^[a-f0-9-]{16,}$/i;
  const attrEsc = (v) => String(v).replace(/["\\]/g, "\\$&");
  const DANGER = /\b(emitir|emision|pagar|pago en linea|enviar|contratar|confirmar|finalizar|guardar|imprimir|comprar|domiciliar|aceptar|submit|siguiente|continuar|cotizar|buscar|eliminar|borrar|cancelar)\b/;

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const st = getComputedStyle(el);
    return st.visibility !== "hidden" && st.display !== "none";
  }

  function isDisabled(el) {
    return (
      el.disabled === true ||
      el.getAttribute("aria-disabled") === "true" ||
      el.classList.contains("mat-mdc-select-disabled") ||
      el.classList.contains("mat-select-disabled") ||
      el.classList.contains("ng-select-disabled") ||
      !!el.closest("fieldset[disabled]")
    );
  }

  // ------------------------------------------------------------------ finding controls
  const CUSTOM_SELECT = 'mat-select, [role="combobox"]:not(input), ng-select, .ng-select, [aria-haspopup="listbox"]:not(input):not(button)';
  const RADIO_GROUP = 'mat-radio-group, [role="radiogroup"], mat-button-toggle-group';

  function nearbyText(el) {
    let node = el;
    for (let depth = 0; depth < 4 && node && node !== document.body; depth++) {
      let sib = node.previousElementSibling;
      while (sib) {
        const t = (sib.textContent || "").replace(/\s+/g, " ").trim();
        if (t && t.length < 60 && !sib.querySelector("input, select, textarea, mat-select")) return t;
        sib = sib.previousElementSibling;
      }
      node = node.parentElement;
    }
    return "";
  }

  function labelsFor(el) {
    const out = [];
    const push = (t, w) => {
      t = String(t || "").replace(/[*:]/g, " ").replace(/\s+/g, " ").trim();
      if (t && t.length < 120 && !out.some((x) => x.text === t)) out.push({ text: t, w });
    };
    push(el.getAttribute("aria-label"), 1);
    const lb = el.getAttribute("aria-labelledby");
    if (lb) push(lb.split(/\s+/).map((id) => document.getElementById(id)?.textContent || "").join(" "), 1);
    if (el.labels) for (const l of el.labels) push(l.textContent, 1);
    const ff = el.closest("mat-form-field, .mat-mdc-form-field, .mat-form-field");
    if (ff) push(ff.querySelector("mat-label, .mat-mdc-floating-label, label")?.textContent, 1);
    if (el.matches(RADIO_GROUP)) {
      const legend = el.closest("fieldset")?.querySelector("legend");
      if (legend) push(legend.textContent, 1);
    }
    push(el.getAttribute("placeholder"), 0.9);
    const fcn = el.getAttribute("formcontrolname") || el.getAttribute("ng-reflect-name");
    if (fcn) push(words(fcn), 0.95);
    if (el.getAttribute("name")) push(words(stripTimestamp(el.getAttribute("name"))), 0.8);
    if (el.id && !AUTO_ID.test(el.id)) push(words(el.id), 0.7);
    const near = nearbyText(el);
    if (near) push(near, 0.75);
    return out;
  }

  function radioOptions(group) {
    const opts = [];
    const items = group.matches("mat-button-toggle-group")
      ? group.querySelectorAll("mat-button-toggle, .mat-button-toggle")
      : group.querySelectorAll('mat-radio-button, .mat-mdc-radio-button, [role="radio"], input[type="radio"]');
    for (const it of items) {
      let input = it.matches("input") ? it : it.querySelector('input[type="radio"], button');
      if (!input) input = it;
      let text = "";
      if (it.matches("input")) text = (it.labels?.[0]?.textContent || it.closest("label")?.textContent || it.value || "").trim();
      else text = (it.textContent || "").trim();
      if (!opts.some((o) => o.input === input)) opts.push({ el: it, input, text });
    }
    return opts;
  }

  function kindOf(el) {
    if (el.matches(RADIO_GROUP)) return "radio-group";
    if (el.matches(CUSTOM_SELECT) && el.tagName !== "INPUT") return "custom-select";
    if (el.tagName === "SELECT") return "select";
    if (el.tagName === "TEXTAREA") return "text";
    const type = (el.getAttribute("type") || "text").toLowerCase();
    if (type === "checkbox") return "checkbox";
    if (type === "date") return "date";
    if (
      el.getAttribute("aria-autocomplete") === "list" ||
      el.getAttribute("role") === "combobox" ||
      el.getAttribute("aria-haspopup") === "listbox"
    )
      return "autocomplete";
    return "text";
  }

  function makeControl(el, kind) {
    return { el, kind, labels: labelsFor(el), options: kind === "radio-group" ? radioOptions(el) : null };
  }

  function collectControls(root = document) {
    const out = [];
    const seen = new Set();
    const add = (el, kind) => {
      if (seen.has(el)) return;
      seen.add(el);
      out.push(makeControl(el, kind));
    };
    for (const el of root.querySelectorAll(RADIO_GROUP)) {
      if (!el.closest("[data-gnp-assist-ui]") && isVisible(el)) add(el, "radio-group");
    }
    for (const el of root.querySelectorAll(CUSTOM_SELECT)) {
      if (el.tagName === "INPUT" || el.closest("[data-gnp-assist-ui]")) continue;
      if (el.parentElement?.closest(CUSTOM_SELECT)) continue;
      if (isVisible(el)) add(el, "custom-select");
    }
    // loose radios without a group element: group them by name
    const loose = new Map();
    for (const el of root.querySelectorAll('input[type="radio"]')) {
      if (el.closest(RADIO_GROUP) || !el.name) continue;
      if (!loose.has(el.name)) loose.set(el.name, []);
      loose.get(el.name).push(el);
    }
    for (const [, radios] of loose) {
      const container = radios[0].closest("fieldset, .form-group, .radio-group, div") || radios[0].parentElement;
      if (container && isVisible(container) && !seen.has(container)) {
        seen.add(container);
        out.push({
          el: container,
          kind: "radio-group",
          labels: labelsFor(container).concat(labelsFor(radios[0]).filter((l) => l.w < 1)),
          options: radios.map((r) => ({ el: r, input: r, text: (r.labels?.[0]?.textContent || r.value || "").trim() })),
        });
      }
    }
    for (const el of root.querySelectorAll("input, select, textarea")) {
      if (el.closest("[data-gnp-assist-ui]")) continue;
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (["hidden", "submit", "button", "reset", "image", "file", "password", "radio", "search"].includes(type)) continue;
      if (el.closest(CUSTOM_SELECT) && el.closest(CUSTOM_SELECT) !== el) continue; // the input inside ng-select
      const kind = kindOf(el);
      if (kind === "checkbox") {
        const host = el.closest("mat-checkbox, .mat-mdc-checkbox, label") || el;
        if (!isVisible(host)) continue;
      } else if (!isVisible(el)) continue;
      add(el, kind);
    }
    out.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return out;
  }

  // ------------------------------------------------------------------ matching labels to fields
  function sim(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const A_ = ` ${a} `, B_ = ` ${b} `;
    if (A_.includes(B_)) return Math.max(0.6, 0.9 - (a.split(" ").length - b.split(" ").length) * 0.1);
    if (B_.includes(A_) && a.length >= 3) return 0.7;
    const ta = new Set(a.split(" ")), tb = new Set(b.split(" "));
    const inter = [...ta].filter((t) => tb.has(t)).length;
    return (inter / new Set([...ta, ...tb]).size) * 0.7;
  }

  function scoreField(ctrl, field) {
    let best = 0;
    const keyWords = norm(words(field.key));
    for (const { text, w } of ctrl.labels) {
      const n = norm(text);
      for (const fl of field.formLabels) best = Math.max(best, sim(n, norm(fl)) * w);
      if (keyWords === n) best = Math.max(best, 0.95 * w);
    }
    return best;
  }

  // ------------------------------------------------------------------ values
  function variants(value, field) {
    const out = [String(value)];
    const aliases = field.valueAliases?.[value];
    if (aliases) out.push(...aliases);
    return [...new Set(out.map(norm).filter(Boolean))];
  }

  function optionScore(text, value, field) {
    const t = norm(text);
    if (!t) return 0;
    let best = 0;
    for (const v of variants(value, field)) {
      if (t === v) return 1;
      if (v.length < 2 || t.length < 2) continue; // single letters only count when exact
      const tt = t.split(" "), vt = v.split(" ");
      const tset = new Set(tt);
      const covered = vt.filter((x) => tset.has(x)).length / vt.length;
      const extra = Math.max(0, tt.length - vt.length);
      if (` ${t} `.includes(` ${v} `)) best = Math.max(best, 0.88 - extra * 0.02);
      else if (` ${v} `.includes(` ${t} `)) best = Math.max(best, 0.72);
      else if (covered > 0) best = Math.max(best, covered * 0.8 - extra * 0.01);
    }
    return best;
  }

  function bestOption(options, value, field) {
    let best = null;
    for (const o of options) {
      const s = optionScore(o.text, value, field);
      if (s > 0 && (!best || s > best.score)) best = { ...o, score: s };
    }
    return best && best.score >= 0.5 ? best : null;
  }

  function toDMY(iso) {
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso);
  }

  function textValue(ctrl, field) {
    const v = String(field.value);
    if (field.type === "date") {
      if (ctrl.el.type === "date") return v;
      const ph = norm(ctrl.el.getAttribute("placeholder") || "");
      if (/^(mm|mes)/.test(ph)) {
        const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (m) return `${m[2]}/${m[3]}/${m[1]}`;
      }
      if (/^(aaaa|yyyy)/.test(ph)) return v;
      return toDMY(v);
    }
    if (field.type === "phone") return v.replace(/\D/g, "").slice(-10);
    return v;
  }

  // ------------------------------------------------------------------ safe interactions
  function safeToClick(el) {
    const btn = el.closest('button, a[href], [role="button"], input[type="submit"], input[type="button"]');
    if (!btn) return true;
    if (btn.matches('[type="submit"]')) return false;
    // Only toggle buttons inside a button-toggle group are allowed, and never ones that sound like an action.
    if (!btn.closest("mat-button-toggle, .mat-button-toggle, [role='radio']")) return false;
    return !DANGER.test(norm(btn.textContent || btn.getAttribute("aria-label") || ""));
  }

  function press(el) {
    if (!safeToClick(el)) throw new Error("Bloqueado por seguridad: " + (el.textContent || "").trim().slice(0, 40));
    const o = { bubbles: true, cancelable: true, view: window, button: 0 };
    el.dispatchEvent(new PointerEvent("pointerdown", o));
    el.dispatchEvent(new MouseEvent("mousedown", o));
    el.dispatchEvent(new PointerEvent("pointerup", o));
    el.dispatchEvent(new MouseEvent("mouseup", o));
    el.click();
  }

  function setNativeValue(el, value) {
    const proto =
      el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
  }

  async function typeInto(el, value) {
    el.focus();
    el.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    setNativeValue(el, "");
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
    setNativeValue(el, value);
    const last = value.slice(-1);
    el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: last }));
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
    el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: last }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function leave(el) {
    el.dispatchEvent(new FocusEvent("blur"));
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    if (document.activeElement === el) el.blur();
  }

  async function waitFor(fn, timeout = 6000, every = 120) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const r = fn();
      if (r) return r;
      await sleep(every);
    }
    return fn();
  }

  function overlayOptions(el) {
    const ids = [el.getAttribute("aria-controls"), el.getAttribute("aria-owns")]
      .filter(Boolean)
      .flatMap((s) => s.split(/\s+/));
    let containers = ids.map((id) => document.getElementById(id)).filter(Boolean);
    if (!containers.length && el.matches("ng-select, .ng-select")) {
      const p = el.querySelector(".ng-dropdown-panel") || document.querySelector(".ng-dropdown-panel");
      if (p) containers = [p];
    }
    if (!containers.length) {
      containers = [...document.querySelectorAll('.cdk-overlay-container, [role="listbox"], .ng-dropdown-panel, .dropdown-menu.show')];
    }
    const out = [];
    const seen = new Set();
    for (const c of containers) {
      for (const o of c.querySelectorAll('[role="option"], mat-option, .mat-mdc-option, .ng-option, .dropdown-item')) {
        if (seen.has(o) || !isVisible(o)) continue;
        if (o.matches('[aria-disabled="true"], .mat-mdc-option-disabled, .ng-option-disabled')) continue;
        seen.add(o);
        const text = (o.textContent || "").replace(/\s+/g, " ").trim();
        if (text) out.push({ el: o, text });
      }
    }
    return out;
  }

  async function waitOptions(el, value, field, timeout) {
    let lastCount = -1, stableSince = Date.now();
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const opts = overlayOptions(el);
      const loading = opts.length === 1 && /cargando|loading|buscando/.test(norm(opts[0].text));
      if (opts.length && !loading) {
        const b = bestOption(opts, value, field);
        if (b && b.score >= 0.88) return opts;
        if (opts.length !== lastCount) {
          lastCount = opts.length;
          stableSince = Date.now();
        } else if (Date.now() - stableSince > 900) return opts;
      }
      await sleep(120);
    }
    return overlayOptions(el);
  }

  function closeOverlay(el) {
    const ev = { bubbles: true, key: "Escape", code: "Escape", keyCode: 27 };
    el.dispatchEvent(new KeyboardEvent("keydown", ev));
    document.dispatchEvent(new KeyboardEvent("keydown", ev));
    document.querySelector(".cdk-overlay-backdrop")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }

  function shownValue(ctrl) {
    const el = ctrl.el;
    if (ctrl.kind === "custom-select") {
      const v = el.querySelector(".mat-mdc-select-value-text, .mat-select-value-text, .ng-value-label, .ng-value");
      if (v) return v.textContent.trim();
      if (el.querySelector(".mat-mdc-select-placeholder, .mat-select-placeholder, .ng-placeholder")) return "";
      return "";
    }
    if (ctrl.kind === "select") {
      const o = el.selectedOptions?.[0];
      return o && o.value !== "" ? o.textContent.trim() : "";
    }
    if (ctrl.kind === "radio-group") {
      const sel = ctrl.options.find(
        (o) =>
          o.input?.checked ||
          o.el.classList.contains("mat-mdc-radio-checked") ||
          o.el.classList.contains("mat-radio-checked") ||
          o.el.classList.contains("mat-button-toggle-checked") ||
          o.el.getAttribute("aria-checked") === "true",
      );
      return sel ? sel.text : "";
    }
    if (ctrl.kind === "checkbox") return el.checked ? "si" : "";
    return el.value || "";
  }

  // ------------------------------------------------------------------ filling one control
  async function fillControl(ctrl, field, opts) {
    const el = ctrl.el;
    const value = String(field.value);
    const current = shownValue(ctrl);
    if (current && !opts.overwrite) {
      const same =
        ctrl.kind === "text" || ctrl.kind === "date" || ctrl.kind === "autocomplete"
          ? norm(current) === norm(textValue(ctrl, field)) || norm(current) === norm(value)
          : optionScore(current, value, field) >= 0.88;
      return { status: same ? "ya-estaba" : "ya-tenia", detail: same ? "" : `Tenía “${current}”, no lo cambié` };
    }
    if (isDisabled(el)) {
      const ok = await waitFor(() => !isDisabled(el), opts.auto ? 1500 : 6000);
      if (!ok) return { status: "bloqueado", detail: "El campo está deshabilitado" };
    }

    switch (ctrl.kind) {
      case "text":
      case "date": {
        if (el.readOnly) return { status: "revisar", detail: `Es de solo lectura. Escríbelo o elígelo a mano: ${textValue(ctrl, field)}` };
        const v = textValue(ctrl, field);
        await typeInto(el, v);
        leave(el);
        const got = el.value;
        const ok = norm(got) === norm(v) || got.replace(/\D/g, "") === v.replace(/\D/g, "");
        return ok ? { status: "lleno" } : { status: "revisar", detail: `Quedó “${got}”` };
      }
      case "autocomplete": {
        const v = textValue(ctrl, field);
        // Some lists only match without accents ("Juárez" vs "JUAREZ"): try both spellings.
        const plain = v.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        let options = [];
        for (const attempt of [...new Set([v, plain])]) {
          await typeInto(el, attempt);
          options = await waitOptions(el, attempt, field, 2500);
          const best = bestOption(options, value, field);
          if (best) {
            press(best.el);
            await sleep(150);
            leave(el);
            return best.score >= 0.88 ? { status: "lleno" } : { status: "revisar", detail: `Elegí “${best.text}”` };
          }
        }
        leave(el);
        return {
          status: "revisar",
          detail: options.length ? `Escribí “${v}” pero ninguna opción coincide` : `Escribí “${v}”, no apareció lista para elegir`,
        };
      }
      case "select": {
        await waitFor(() => [...el.options].filter((o) => o.value !== "" && !o.disabled).length > 0, opts.auto ? 1500 : 6000);
        const options = [...el.options]
          .filter((o) => !o.disabled && o.value !== "")
          .map((o) => ({ el: o, text: o.textContent.trim(), value: o.value }));
        const best = bestOption(options, value, field);
        if (!best) return { status: "sin-opcion", detail: `No hay opción para “${value}”. Hay: ${options.slice(0, 6).map((o) => o.text).join(", ")}` };
        el.focus();
        setNativeValue(el, best.value);
        best.el.selected = true;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        leave(el);
        return best.score >= 0.88 ? { status: "lleno" } : { status: "revisar", detail: `Elegí “${best.text}”` };
      }
      case "custom-select": {
        const trigger =
          el.querySelector(".mat-mdc-select-trigger, .mat-select-trigger, .ng-select-container") ||
          el;
        press(trigger);
        const options = await waitOptions(el, value, field, opts.auto ? 4000 : 8000);
        if (!options.length) {
          closeOverlay(el);
          return { status: "sin-opcion", detail: "La lista no tenía opciones todavía" };
        }
        const best = bestOption(options, value, field);
        if (!best) {
          closeOverlay(el);
          return { status: "sin-opcion", detail: `No hay opción para “${value}”. Hay: ${options.slice(0, 6).map((o) => o.text).join(", ")}` };
        }
        press(best.el);
        await sleep(200);
        if (overlayOptions(el).length) closeOverlay(el);
        return best.score >= 0.88 ? { status: "lleno" } : { status: "revisar", detail: `Elegí “${best.text}”` };
      }
      case "radio-group": {
        const best = bestOption(ctrl.options, value, field);
        if (!best) return { status: "sin-opcion", detail: `No hay opción para “${value}”` };
        press(best.input || best.el);
        return best.score >= 0.88 ? { status: "lleno" } : { status: "revisar", detail: `Elegí “${best.text}”` };
      }
      case "checkbox": {
        const want = /^(si|sí|true|1|x)$/i.test(value);
        if (el.checked !== want) press(el);
        return { status: "lleno" };
      }
    }
    return { status: "revisar", detail: "Tipo de campo desconocido" };
  }

  // ------------------------------------------------------------------ marks on the page
  const MARK_COLORS = { lleno: "#16a34a", "ya-estaba": "#16a34a", revisar: "#f59e0b", "ya-tenia": "#f59e0b", "sin-opcion": "#dc2626", bloqueado: "#dc2626", error: "#dc2626" };
  function mark(ctrl, status) {
    const target = ctrl.el.closest("mat-form-field, .mat-mdc-form-field, .ng-select") || ctrl.el;
    const color = MARK_COLORS[status] || "#64748b";
    target.style.setProperty("outline", `2px solid ${color}`, "important");
    target.style.setProperty("outline-offset", "2px", "important");
    target.setAttribute("data-gnp-assist-mark", status);
  }
  A.clearMarks = () => {
    for (const el of document.querySelectorAll("[data-gnp-assist-mark]")) {
      el.style.removeProperty("outline");
      el.style.removeProperty("outline-offset");
      el.removeAttribute("data-gnp-assist-mark");
    }
    return true;
  };

  // ------------------------------------------------------------------ user-taught mappings
  function resolveMapping(m, controls) {
    for (const s of m.strategies || []) {
      if (s.css) {
        let found = [];
        try {
          found = [...document.querySelectorAll(s.css)].filter(isVisible);
        } catch {
          continue;
        }
        if (found.length === 1) {
          const el = found[0];
          return controls.find((c) => c.el === el || c.el.contains(el)) || makeControl(el, kindOf(el));
        }
      } else if (s.label) {
        const n = norm(s.label);
        const hits = controls.filter((c) => c.labels.some((l) => norm(l.text) === n));
        if (hits.length === 1) return hits[0];
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ plan and fill the page
  function plan(controls, fields, mappings, skip) {
    const pairs = [];
    const taught = new Set();
    for (const f of fields) {
      for (const m of mappings?.[f.key] || []) {
        const c = resolveMapping(m, controls);
        if (c && !skip.has(c.el)) {
          pairs.push({ ctrl: c, field: f, score: 2 });
          taught.add(c.el);
        }
      }
    }
    for (const c of controls) {
      if (skip.has(c.el) || taught.has(c.el)) continue;
      for (const f of fields) {
        let s = scoreField(c, f);
        if (s < 0.6) continue;
        // An ambiguous label like "Modelo" can be the year or the car line: check the options.
        const opts = c.kind === "select" ? [...c.el.options].map((o) => ({ text: o.textContent })) : c.kind === "radio-group" ? c.options : null;
        if (opts && opts.length > 1) s += bestOption(opts, f.value, f) ? 0.2 : -0.3;
        if (s >= 0.6) pairs.push({ ctrl: c, field: f, score: s });
      }
    }
    // On ties, the control (or field) with fewer alternatives goes first. Example: with
    // "Modelo" and "Submarca" on the page, "Submarca" can only be the car line, so
    // "Modelo" ends up as the year, which is the Mexican convention.
    const ctrlAlts = new Map(), fieldAlts = new Map();
    for (const p of pairs) {
      ctrlAlts.set(p.ctrl.el, (ctrlAlts.get(p.ctrl.el) || 0) + 1);
      fieldAlts.set(p.field.key, (fieldAlts.get(p.field.key) || 0) + 1);
    }
    pairs.sort(
      (a, b) =>
        b.score - a.score ||
        ctrlAlts.get(a.ctrl.el) - ctrlAlts.get(b.ctrl.el) ||
        fieldAlts.get(a.field.key) - fieldAlts.get(b.field.key),
    );
    const usedCtrl = new Set(), usedField = new Set(), chosen = [];
    for (const p of pairs) {
      if (usedCtrl.has(p.ctrl.el) || usedField.has(p.field.key)) continue;
      usedCtrl.add(p.ctrl.el);
      usedField.add(p.field.key);
      chosen.push(p);
    }
    // top to bottom: dependent dropdowns (brand > model > version) come in page order
    chosen.sort((a, b) => (a.ctrl.el.compareDocumentPosition(b.ctrl.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return chosen;
  }

  A.handled = new WeakSet();
  let busy = false;

  /**
   * payload: { fields: [{key,label,type,formLabels,options,valueAliases,value}], mappings, overwrite, auto }
   * Returns a report for this frame.
   */
  A.fillPage = async (payload) => {
    if (busy) return { frame: frameName(), busy: true, items: [] };
    busy = true;
    const items = [];
    const filledFields = new Set();
    try {
      const fields = (payload.fields || []).filter((f) => f.value !== undefined && f.value !== null && String(f.value) !== "");
      for (let pass = 0; pass < 3; pass++) {
        const controls = collectControls();
        const skip = new Set();
        for (const c of controls) if (A.handled.has(c.el) && (payload.auto || pass > 0)) skip.add(c.el);
        const todo = plan(controls, fields.filter((f) => !filledFields.has(f.key)), payload.mappings, skip);
        if (!todo.length) break;
        for (const { ctrl, field } of todo) {
          if (!ctrl.el.isConnected) continue;
          let r;
          try {
            r = await fillControl(ctrl, field, payload);
          } catch (e) {
            r = { status: "error", detail: String(e && e.message ? e.message : e) };
          }
          A.handled.add(ctrl.el);
          filledFields.add(field.key);
          mark(ctrl, r.status);
          items.push({ key: field.key, label: field.label, status: r.status, detail: r.detail || "" });
          if (ctrl.kind === "custom-select" || ctrl.kind === "select" || ctrl.kind === "autocomplete") await sleep(350);
        }
        await sleep(400); // let new fields appear (e.g. after choosing persona física)
      }
    } finally {
      busy = false;
      lastOwnChange = Date.now();
    }
    return { frame: frameName(), url: location.origin + location.pathname, items };
  };

  function frameName() {
    return window === window.top ? "principal" : "marco " + (location.pathname || "");
  }

  // ------------------------------------------------------------------ teach mode (click a field to map it)
  function controlFrom(target) {
    const direct = target.closest(`input, select, textarea, ${CUSTOM_SELECT}, ${RADIO_GROUP}`);
    if (direct) {
      const outer = direct.closest(CUSTOM_SELECT);
      return outer || direct.closest(RADIO_GROUP) || direct;
    }
    const ff = target.closest("mat-form-field, .mat-mdc-form-field, .form-group, label");
    return ff ? ff.querySelector(`input:not([type=hidden]), select, textarea, ${CUSTOM_SELECT}`) : null;
  }

  function cssPath(el) {
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.body && parts.length < 8) {
      let p = node.tagName.toLowerCase();
      const fcn = node.getAttribute("formcontrolname");
      if (fcn) {
        parts.unshift(`${p}[formcontrolname="${attrEsc(fcn)}"]`);
        break;
      }
      const parent = node.parentElement;
      if (parent) {
        const same = [...parent.children].filter((c) => c.tagName === node.tagName);
        if (same.length > 1) p += `:nth-of-type(${same.indexOf(node) + 1})`;
      }
      parts.unshift(p);
      node = parent;
    }
    return parts.join(" > ");
  }

  function describe(el) {
    const tag = el.tagName.toLowerCase();
    const strategies = [];
    const fcn = el.getAttribute("formcontrolname");
    if (fcn) strategies.push({ css: `${tag}[formcontrolname="${attrEsc(fcn)}"]` });
    if (el.id && !AUTO_ID.test(el.id)) strategies.push({ css: `#${CSS.escape(el.id)}` });
    const name = el.getAttribute("name");
    if (name) {
      const base = stripTimestamp(name);
      strategies.push({ css: base !== name ? `${tag}[name^="${attrEsc(base)}"]` : `${tag}[name="${attrEsc(name)}"]` });
    }
    const al = el.getAttribute("aria-label");
    if (al) strategies.push({ css: `${tag}[aria-label="${attrEsc(al)}"]` });
    const labels = labelsFor(el);
    if (labels[0]) strategies.push({ label: labels[0].text });
    strategies.push({ css: cssPath(el) });
    return { strategies, label: labels[0]?.text || "", kind: kindOf(el), path: location.pathname, savedAt: new Date().toISOString() };
  }

  let pick = null;
  function stopPick() {
    if (!pick) return;
    window.removeEventListener("mousemove", pick.move, true);
    for (const t of ["click", "mousedown", "mouseup", "pointerdown", "pointerup"]) window.removeEventListener(t, pick.block, true);
    window.removeEventListener("keydown", pick.key, true);
    pick.box.remove();
    pick.tip.remove();
    pick = null;
  }

  A.startPick = ({ fieldKey, label }) => {
    stopPick();
    const box = document.createElement("div");
    box.setAttribute("data-gnp-assist-ui", "");
    box.style.cssText = "position:fixed;pointer-events:none;border:2px dashed #2563eb;background:rgba(37,99,235,.08);z-index:2147483647;border-radius:6px;display:none";
    const tip = document.createElement("div");
    tip.setAttribute("data-gnp-assist-ui", "");
    tip.style.cssText = "position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#1e3a8a;color:#fff;font:14px system-ui,sans-serif;padding:8px 14px;border-radius:8px;z-index:2147483647;box-shadow:0 4px 12px rgba(0,0,0,.25)";
    tip.textContent = `Haz clic en el campo de “${label}”. Esc para cancelar.`;
    document.documentElement.append(box, tip);
    const move = (e) => {
      const c = controlFrom(e.target);
      if (!c) return (box.style.display = "none");
      const host = c.closest("mat-form-field, .mat-mdc-form-field") || c;
      const r = host.getBoundingClientRect();
      Object.assign(box.style, { display: "block", left: r.left - 4 + "px", top: r.top - 4 + "px", width: r.width + 8 + "px", height: r.height + 8 + "px" });
    };
    const block = (e) => {
      if (e.target.closest?.("[data-gnp-assist-ui]")) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (e.type !== "click") return;
      const c = controlFrom(e.target);
      if (!c) return;
      const mapping = describe(c);
      stopPick();
      chrome.runtime.sendMessage({ type: "gnp-picked", fieldKey, mapping });
    };
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        stopPick();
        chrome.runtime.sendMessage({ type: "gnp-pick-cancel", fieldKey });
      }
    };
    window.addEventListener("mousemove", move, true);
    for (const t of ["click", "mousedown", "mouseup", "pointerdown", "pointerup"]) window.addEventListener(t, block, true);
    window.addEventListener("keydown", key, true);
    pick = { move, block, key, box, tip };
    return true;
  };
  A.stopPick = () => {
    stopPick();
    return true;
  };

  // ------------------------------------------------------------------ diagnostics (structure only, no values)
  A.inspect = () => {
    const controls = collectControls().map((c) => {
      const el = c.el;
      const name = el.getAttribute("name");
      return {
        kind: c.kind,
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute("type") || undefined,
        labels: c.labels.map((l) => l.text),
        formcontrolname: el.getAttribute("formcontrolname") || undefined,
        name: name ? stripTimestamp(name) : undefined,
        id: el.id && !AUTO_ID.test(el.id) ? el.id : undefined,
        required: el.required || el.getAttribute("aria-required") === "true" || undefined,
        disabled: isDisabled(el) || undefined,
        options:
          c.kind === "select"
            ? [...el.options].slice(0, 80).map((o) => o.textContent.trim())
            : c.kind === "radio-group"
              ? c.options.map((o) => o.text)
              : undefined,
        selector: describe(el).strategies[0],
      };
    });
    const buttons = [...document.querySelectorAll('button, [role="button"], input[type="submit"]')]
      .filter(isVisible)
      .map((b) => (b.textContent || b.value || b.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .slice(0, 40);
    const framework = document.querySelector("[ng-version]")?.getAttribute("ng-version");
    return {
      url: location.origin + location.pathname,
      title: document.title,
      frame: frameName(),
      angular: framework || undefined,
      controls,
      buttons,
    };
  };

  A.ping = () => ({ frame: frameName(), url: location.origin + location.pathname, controls: collectControls().length });

  // ------------------------------------------------------------------ auto mode: fill each new step as it appears
  let active = null;
  let timer = null;
  let lastOwnChange = 0;
  let lastUserInput = 0;
  document.addEventListener("keydown", (e) => {
    if (e.isTrusted) lastUserInput = Date.now();
  }, true);

  function schedule() {
    if (!active?.auto) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (busy || Date.now() - lastOwnChange < 1200 || Date.now() - lastUserInput < 2000) return schedule();
      const report = await A.fillPage({ ...active.payload, mappings: active.mappings, overwrite: false, auto: true });
      if (report.items?.length) chrome.runtime.sendMessage({ type: "gnp-report", report, auto: true }).catch(() => {});
    }, 900);
  }

  const observer = new MutationObserver(() => {
    if (active?.auto && !busy) schedule();
  });

  function applyActive(v) {
    active = v || null;
    if (active?.auto) {
      // steps often appear by toggling hidden/class/style, not only by adding nodes
      observer.observe(document.documentElement, {
        childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class", "style", "aria-disabled"],
      });
      schedule();
    } else {
      observer.disconnect();
    }
  }

  try {
    chrome.storage.session.get("gnpActive").then((r) => applyActive(r.gnpActive)).catch(() => {});
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "session" && changes.gnpActive) {
        A.handled = new WeakSet();
        applyActive(changes.gnpActive.newValue);
      }
    });
  } catch {
    // running outside the extension (tests): auto mode off
  }
})();
