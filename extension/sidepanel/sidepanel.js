// Side panel: connects to the CRM, lets the agent pick a client and vehicle,
// and tells the page script to fill the form in the current tab.
const $ = (id) => document.getElementById(id);
const state = {
  crmUrl: "",
  token: "",
  fields: [],
  client: null, // detail from the CRM
  vehicleId: null,
  mappings: {},
  lastReports: [],
};

const STATUS = {
  lleno: ["ok", "Lleno"],
  "ya-estaba": ["ok", "Ya estaba bien"],
  revisar: ["warn", "Revisa"],
  "ya-tenia": ["warn", "Ya tenía otro valor"],
  "sin-opcion": ["bad", "No encontré la opción"],
  bloqueado: ["bad", "Campo bloqueado"],
  error: ["bad", "Error"],
};

// ------------------------------------------------------------------ storage
async function loadSettings() {
  const s = await chrome.storage.local.get(["crmUrl", "token", "gnpMappings"]);
  state.crmUrl = s.crmUrl || "";
  state.token = s.token || "";
  state.mappings = s.gnpMappings || {};
}

async function saveMappings() {
  await chrome.storage.local.set({ gnpMappings: state.mappings });
  await pushActive();
}

// The active session lives in session storage: it is cleared when the browser closes.
async function pushActive() {
  if (!state.client) return chrome.storage.session.remove("gnpActive");
  await chrome.storage.session.set({
    gnpActive: {
      clientId: state.client.id,
      vehicleId: state.vehicleId,
      auto: $("autoChk").checked,
      payload: buildPayload(),
      mappings: state.mappings,
    },
  });
}

// ------------------------------------------------------------------ CRM API
async function api(path) {
  const res = await fetch(state.crmUrl.replace(/\/+$/, "") + path, {
    headers: { Authorization: `Bearer ${state.token}` },
  });
  let json = {};
  try {
    json = await res.json();
  } catch {
    // not JSON
  }
  if (!res.ok) throw new Error(json.error || `El CRM respondió ${res.status}`);
  return json;
}

// ------------------------------------------------------------------ views
function show(view) {
  $("setup").hidden = view !== "setup";
  $("main").hidden = view !== "main";
  $("settingsBtn").hidden = view !== "main";
}

async function connect() {
  $("setupError").hidden = true;
  let url = $("crmUrl").value.trim() || "http://localhost:3000";
  if (!/^https?:\/\//.test(url)) url = "https://" + url;
  url = url.replace(/\/+$/, "");
  const token = $("token").value.trim();
  if (!token) return setupError("Pega la clave que generaste en el CRM.");
  // Remote CRMs need permission to be contacted; localhost is already allowed.
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) {
    const origin = new URL(url).origin + "/*";
    const ok = await chrome.permissions.request({ origins: [origin] }).catch(() => false);
    if (!ok) return setupError("Necesito permiso para conectarme a " + new URL(url).host);
  }
  state.crmUrl = url;
  state.token = token;
  try {
    const me = await api("/api/ext/me");
    await chrome.storage.local.set({ crmUrl: url, token });
    await enterMain(me);
  } catch (e) {
    setupError(e.message === "Failed to fetch" ? "No pude conectar. ¿Está abierto el CRM en esa dirección?" : e.message);
  }
}

function setupError(msg) {
  $("setupError").textContent = msg;
  $("setupError").hidden = false;
}

async function enterMain(me) {
  $("who").textContent = `${me.user.name} · ${me.clientes} clientes`;
  const { fields } = await api("/api/ext/campos");
  state.fields = fields;
  show("main");
  renderMapList();
  const s = await chrome.storage.session.get("gnpActive");
  if (s.gnpActive?.clientId) {
    $("autoChk").checked = !!s.gnpActive.auto;
    await selectClient(s.gnpActive.clientId, s.gnpActive.vehicleId);
  } else {
    showPicker();
  }
  updatePageHint();
}

// ------------------------------------------------------------------ client search
let searchTimer = null;
async function search() {
  const q = $("q").value.trim();
  try {
    const { clientes } = await api("/api/ext/clientes?q=" + encodeURIComponent(q));
    const ul = $("results");
    ul.textContent = "";
    if (!clientes.length) {
      const li = document.createElement("li");
      li.className = "muted";
      li.textContent = q ? "Sin resultados" : "No hay clientes en el CRM todavía";
      ul.append(li);
      return;
    }
    for (const c of clientes) {
      const li = document.createElement("li");
      li.tabIndex = 0;
      const n = document.createElement("div");
      n.textContent = c.nombre;
      const sub = document.createElement("div");
      sub.className = "sub";
      sub.textContent = [c.rfc, c.telefono, `${c.vehiculos} vehículo${c.vehiculos === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
      li.append(n, sub);
      li.addEventListener("click", () => selectClient(c.id));
      li.addEventListener("keydown", (e) => e.key === "Enter" && selectClient(c.id));
      ul.append(li);
    }
  } catch (e) {
    $("results").innerHTML = "";
    const li = document.createElement("li");
    li.className = "error";
    li.textContent = e.message;
    $("results").append(li);
  }
}

function showPicker() {
  state.client = null;
  $("selected").hidden = true;
  $("pickClient").hidden = false;
  $("report").textContent = "";
  $("q").focus();
  search();
}

async function selectClient(id, vehicleId) {
  try {
    const c = await api(`/api/ext/clientes/${id}`);
    state.client = c;
    if (c.fields) state.fields = c.fields;
    state.vehicleId = vehicleId && c.vehiculos.some((v) => v.id === vehicleId) ? vehicleId : c.vehiculos[0]?.id ?? null;
  } catch (e) {
    alert(e.message);
    return showPicker();
  }
  $("pickClient").hidden = true;
  $("selected").hidden = false;
  $("clientName").textContent = state.client.nombre || "Cliente";
  $("clientSub").textContent = [state.client.cliente.rfc, state.client.cliente.telefono].filter(Boolean).join(" · ");
  const sel = $("vehicle");
  sel.textContent = "";
  for (const v of state.client.vehiculos) {
    const o = document.createElement("option");
    o.value = v.id;
    o.textContent = [v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(" ") || `Vehículo ${v.id}`;
    sel.append(o);
  }
  if (!state.client.vehiculos.length) {
    const o = document.createElement("option");
    o.textContent = "Sin vehículos en el CRM";
    sel.append(o);
  }
  sel.value = state.vehicleId ?? "";
  sel.disabled = state.client.vehiculos.length < 2;
  renderData();
  await pushActive();
}

function currentValues() {
  if (!state.client) return {};
  const v = state.client.vehiculos.find((x) => x.id === state.vehicleId) || {};
  const { id: _id, ...vehicle } = v;
  return { ...state.client.cliente, ...vehicle };
}

function buildPayload() {
  const values = currentValues();
  return {
    fields: state.fields
      .filter((f) => values[f.key])
      .map((f) => ({
        key: f.key, label: f.label, type: f.type, formLabels: f.formLabels,
        options: f.options, valueAliases: f.valueAliases, value: values[f.key],
      })),
  };
}

function renderData() {
  const values = currentValues();
  const dl = $("dataList");
  dl.textContent = "";
  let n = 0;
  const missing = [];
  for (const f of state.fields) {
    const v = values[f.key];
    if (!v) {
      if (f.requiredForQuote) missing.push(f.label);
      continue;
    }
    n++;
    const dt = document.createElement("dt");
    dt.textContent = f.label;
    const dd = document.createElement("dd");
    dd.textContent = f.type === "date" ? v.split("-").reverse().join("/") : v;
    dl.append(dt, dd);
  }
  $("dataCount").textContent = n;
  $("missing").hidden = !missing.length;
  $("missing").textContent = missing.length ? `Para cotizar faltan en el CRM: ${missing.join(", ")}` : "";
}

// ------------------------------------------------------------------ talking to the page
async function targetTab() {
  const override = new URLSearchParams(location.search).get("tab");
  if (override) return chrome.tabs.get(Number(override));
  const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return t;
}

async function runInPage(cmd, arg) {
  const tab = await targetTab();
  if (!tab?.id || !tab.url) throw new Error("Abre el portal de intermediarios GNP en esta pestaña.");
  const target = { tabId: tab.id, allFrames: true };
  try {
    await chrome.scripting.executeScript({ target, files: ["content/assist.js"] });
  } catch {
    throw new Error("Esta pestaña no es del portal GNP. Ábrelo y vuelve a intentar.");
  }
  const results = await chrome.scripting.executeScript({
    target,
    func: (c, a) => (window.__gnpAssist && window.__gnpAssist[c] ? window.__gnpAssist[c](a) : null),
    args: [cmd, arg ?? null],
  });
  return results.map((r) => r.result).filter((r) => r !== null && r !== undefined);
}

async function updatePageHint() {
  const hint = $("pageHint");
  try {
    const tab = await targetTab();
    if (!tab?.url) {
      hint.textContent = "Abre el portal GNP en la pestaña de al lado.";
      return;
    }
    const frames = await runInPage("ping");
    const n = frames.reduce((s, f) => s + f.controls, 0);
    hint.textContent = n ? `Veo ${n} campos en esta página.` : "No veo campos en esta página todavía.";
  } catch (e) {
    hint.textContent = e.message;
  }
}

async function fill() {
  const btn = $("fillBtn");
  btn.disabled = true;
  btn.textContent = "Llenando...";
  $("report").textContent = "";
  try {
    await pushActive();
    const payload = { ...buildPayload(), mappings: state.mappings, overwrite: $("overwriteChk").checked, auto: false };
    const reports = await runInPage("fillPage", payload);
    renderReport(reports);
  } catch (e) {
    renderError(e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Llenar esta página";
  }
}

function renderError(msg) {
  const p = document.createElement("p");
  p.className = "error";
  p.textContent = msg;
  $("report").textContent = "";
  $("report").append(p);
}

function renderReport(reports, auto = false) {
  const items = reports.flatMap((r) => r.items || []);
  const box = $("report");
  box.textContent = "";
  const ok = items.filter((i) => STATUS[i.status]?.[0] === "ok").length;
  const warn = items.filter((i) => STATUS[i.status]?.[0] === "warn").length;
  const bad = items.filter((i) => STATUS[i.status]?.[0] === "bad").length;
  const head = document.createElement("div");
  head.className = "rep-summary";
  head.textContent = items.length
    ? `${auto ? "Paso nuevo: " : ""}${ok} listos${warn ? `, ${warn} por revisar` : ""}${bad ? `, ${bad} sin llenar` : ""}`
    : "No encontré campos que coincidan con los datos del cliente en esta página.";
  box.append(head);
  const order = { bad: 0, warn: 1, ok: 2 };
  items.sort((a, b) => order[STATUS[a.status]?.[0] ?? "bad"] - order[STATUS[b.status]?.[0] ?? "bad"]);
  for (const i of items) {
    const [cls, txt] = STATUS[i.status] || ["bad", i.status];
    const row = document.createElement("div");
    row.className = `rep ${cls}`;
    const l = document.createElement("div");
    l.innerHTML = "";
    const strong = document.createElement("strong");
    strong.textContent = i.label;
    l.append(strong, document.createTextNode(` · ${txt}`));
    if (i.detail) {
      const d = document.createElement("div");
      d.className = "d";
      d.textContent = i.detail;
      l.append(d);
    }
    row.append(l);
    box.append(row);
  }
  if (!items.length || bad) {
    const tip = document.createElement("p");
    tip.className = "muted small";
    tip.textContent = "Si un campo no se llena, ábrelo en “Enseñar un campo” y haz clic en él.";
    box.append(tip);
  }
}

// ------------------------------------------------------------------ teach mode
function renderMapList() {
  const ul = $("mapList");
  ul.textContent = "";
  for (const f of state.fields) {
    const li = document.createElement("li");
    const l = document.createElement("span");
    l.className = "lbl";
    l.textContent = f.label;
    li.append(l);
    const count = state.mappings[f.key]?.length || 0;
    if (count) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = count === 1 ? "aprendido" : `${count} lugares`;
      tag.title = state.mappings[f.key].map((m) => `${m.label || ""} (${m.path})`).join("\n");
      li.append(tag);
    }
    const b = document.createElement("button");
    b.textContent = "Asignar";
    b.addEventListener("click", () => startPick(f, b));
    li.append(b);
    if (count) {
      const x = document.createElement("button");
      x.textContent = "Olvidar";
      x.addEventListener("click", async () => {
        delete state.mappings[f.key];
        await saveMappings();
        renderMapList();
      });
      li.append(x);
    }
    ul.append(li);
  }
}

let picking = null;
async function startPick(field, button) {
  try {
    if (picking) await runInPage("stopPick");
    picking = field.key;
    button.textContent = "Haz clic en el portal...";
    await runInPage("startPick", { fieldKey: field.key, label: field.label });
  } catch (e) {
    picking = null;
    button.textContent = "Asignar";
    alert(e.message);
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "gnp-picked" && msg.fieldKey) {
    const list = (state.mappings[msg.fieldKey] ||= []);
    // keep one mapping per page path, newest first, at most 5 places
    const filtered = list.filter((m) => m.path !== msg.mapping.path);
    state.mappings[msg.fieldKey] = [msg.mapping, ...filtered].slice(0, 5);
    picking = null;
    runInPage("stopPick").catch(() => {});
    saveMappings().then(renderMapList);
  } else if (msg?.type === "gnp-pick-cancel") {
    picking = null;
    runInPage("stopPick").catch(() => {});
    renderMapList();
  } else if (msg?.type === "gnp-report" && msg.report) {
    renderReport([msg.report], true);
  }
});

function download(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ------------------------------------------------------------------ wire up
async function init() {
  await loadSettings();
  $("crmUrl").value = state.crmUrl || "http://localhost:3000";
  $("token").value = state.token;
  $("connectBtn").addEventListener("click", connect);
  $("token").addEventListener("keydown", (e) => e.key === "Enter" && connect());
  $("settingsBtn").addEventListener("click", () => {
    show("setup");
    $("cancelSetupBtn").hidden = false;
  });
  $("cancelSetupBtn").addEventListener("click", () => show("main"));
  $("q").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(search, 250);
  });
  $("changeClient").addEventListener("click", async () => {
    await chrome.storage.session.remove("gnpActive");
    showPicker();
  });
  $("endBtn").addEventListener("click", async () => {
    await chrome.storage.session.remove("gnpActive");
    await runInPage("clearMarks").catch(() => {});
    showPicker();
  });
  $("vehicle").addEventListener("change", async (e) => {
    state.vehicleId = Number(e.target.value);
    renderData();
    await pushActive();
  });
  $("fillBtn").addEventListener("click", fill);
  $("autoChk").addEventListener("change", pushActive);
  $("clearBtn").addEventListener("click", () => runInPage("clearMarks").catch((e) => renderError(e.message)));
  $("inspectBtn").addEventListener("click", async () => {
    try {
      const frames = await runInPage("inspect");
      download(`estructura-pagina-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`, {
        extension: chrome.runtime.getManifest().version,
        fecha: new Date().toISOString(),
        frames,
      });
    } catch (e) {
      alert(e.message);
    }
  });
  $("exportMap").addEventListener("click", () => download("campos-aprendidos.json", state.mappings));
  $("importMap").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (typeof data !== "object" || Array.isArray(data)) throw new Error("Archivo inválido");
      state.mappings = { ...state.mappings, ...data };
      await saveMappings();
      renderMapList();
    } catch (err) {
      alert("No pude leer el archivo: " + err.message);
    }
    e.target.value = "";
  });
  $("resetMap").addEventListener("click", async () => {
    if (!confirm("¿Borrar todos los campos aprendidos?")) return;
    state.mappings = {};
    await saveMappings();
    renderMapList();
  });
  chrome.tabs.onActivated.addListener(updatePageHint);
  chrome.tabs.onUpdated.addListener((_id, info) => info.status === "complete" && updatePageHint());

  if (state.crmUrl && state.token) {
    try {
      const me = await api("/api/ext/me");
      return enterMain(me);
    } catch (e) {
      show("setup");
      setupError(e.message === "Failed to fetch" ? "No pude conectar con el CRM. ¿Está abierto?" : e.message);
      return;
    }
  }
  show("setup");
}

init();
