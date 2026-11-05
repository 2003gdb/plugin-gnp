// End to end check: CRM + Excel import + extension filling the practice cotizador.
// Needs the CRM running on http://localhost:3000 with an empty database, and Playwright.
//   node scripts/e2e.mjs [screenshotDir]
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.CRM_URL || "http://localhost:3000";
const EXT = path.resolve(process.cwd(), "../extension");
const SAMPLES = path.resolve(process.cwd(), "../samples");
const SHOTS = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), "e2e-"));
fs.mkdirSync(SHOTS, { recursive: true });

let failures = 0;
const check = (cond, msg) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
  if (!cond) failures++;
};

const ctx = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  viewport: { width: 1280, height: 900 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent("serviceworker");
const extId = sw.url().split("/")[2];
console.log("extension id", extId);

const page = await ctx.newPage();
page.on("dialog", (d) => d.accept());

// ---------------------------------------------------------------- register
await page.goto(BASE + "/login");
check(page.url().includes("/registro"), "first visit goes to account creation");
await page.fill("#name", "Agente Prueba");
await page.fill("#email", "agente@example.com");
await page.fill("#password", "contrasena-segura");
await page.click("button:has-text('Crear cuenta')");
await page.waitForURL("**/clientes");
check(true, "account created and logged in");

// ---------------------------------------------------------------- import each sample
for (const file of fs.readdirSync(SAMPLES).sort()) {
  await page.goto(BASE + "/importar");
  await page.setInputFiles("input[type=file]", path.join(SAMPLES, file));
  await page.waitForSelector("text=Revisa qué es cada columna", { timeout: 15000 });
  if (file.startsWith("2_")) await page.screenshot({ path: path.join(SHOTS, "import-review.png"), fullPage: true });
  const btn = page.locator("button:has-text('Importar ')").first();
  const label = await btn.textContent();
  await btn.click();
  await page.waitForSelector("text=Listo", { timeout: 15000 });
  const summary = await page.locator("p:has-text('clientes nuevos')").textContent();
  check(true, `${file}: ${label.trim()} -> ${summary.trim()}`);
}

await page.goto(BASE + "/clientes");
const rows = await page.locator("tbody tr").count();
check(rows === 8, `client list has the 8 people from the 4 files (got ${rows})`);
await page.screenshot({ path: path.join(SHOTS, "clientes.png"), fullPage: true });

// ---------------------------------------------------------------- token for the extension
await page.goto(BASE + "/extension");
await page.click("button:has-text('Generar clave')");
const token = (await page.locator("code.break-all").textContent()).trim();
check(token.startsWith("gnp_"), "token generated");

// ---------------------------------------------------------------- open the practice cotizador
const sim = await ctx.newPage();
sim.on("dialog", (d) => d.accept());
await sim.goto(BASE + "/simulador/index.html");
await sim.waitForFunction(() => !!window.__model);
const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: "http://localhost/simulador/*" }))[0]?.id);
check(!!tabId, "simulator tab found by the extension");

// side panel opened as a normal page, pointed at the simulator tab
const panel = await ctx.newPage();
panel.on("dialog", (d) => d.accept());
await panel.goto(`chrome-extension://${extId}/sidepanel/sidepanel.html?tab=${tabId}`);
await panel.fill("#crmUrl", BASE);
await panel.fill("#token", token);
await panel.click("#connectBtn");
await panel.waitForSelector("#main:not([hidden])", { timeout: 10000 });
check(true, "extension connected to the CRM");

await panel.fill("#q", "laura");
await panel.waitForSelector("#results li:has-text('Laura')", { timeout: 5000 });
await panel.click("#results li:has-text('Laura')");
await panel.waitForSelector("#selected:not([hidden])");

async function fillAndReport(stepName) {
  await panel.click("#fillBtn");
  await panel.waitForFunction(() => document.getElementById("fillBtn").textContent.includes("Llenar esta"), null, { timeout: 60000 });
  const report = await panel.locator("#report").innerText();
  console.log(`--- ${stepName}\n${report}\n`);
  return report;
}

// step 1
await fillAndReport("paso 1 vehículo");
let m = await sim.evaluate(() => window.__model);
check(m.modelo === "2021", `year chosen in "Modelo" (${m.modelo})`);
check(m.marca === "NISSAN", `brand (${m.marca})`);
check(m.subMarca === "VERSA", `line in "Submarca" (${m.subMarca})`);
check(m.descripcion === "VERSA ADVANCE CVT", `version (${m.descripcion})`);
check(m.cp === "03100", `postal code (${m.cp})`);
await sim.screenshot({ path: path.join(SHOTS, "sim-step1.png"), fullPage: true });
await panel.screenshot({ path: path.join(SHOTS, "panel-step1.png"), fullPage: true });

// the person clicks Cotizar, then the package step. Laura has no package in the Excel.
await sim.click("#btnCotizar");
await fillAndReport("paso 2 cotización");
await sim.click("text=AMPLIA");
await sim.click("#btnContinuar2");

// step 3: contratante
await fillAndReport("paso 3 contratante");
m = await sim.evaluate(() => window.__model);
check(m.tipoPersona === "Persona física", `persona (${m.tipoPersona})`);
check(m.nombre === "Laura" && m.apellidoPaterno === "Méndez" && m.apellidoMaterno === "Ortiz", "names");
check(m.fechaNacimiento === "12/05/1988", `birth date as dd/mm/aaaa (${m.fechaNacimiento})`);
check(m.sexo === "Mujer", `sex mapped Femenino -> Mujer (${m.sexo})`);
check(m.rfc === "MEOL880512AB1", "RFC");
check(m.correo === "laura.mendez@example.com", "email");
check(m.celular === "5512345678", `phone (${m.celular})`);
await sim.screenshot({ path: path.join(SHOTS, "sim-step3.png"), fullPage: true });

// step 4
await sim.click("#btnContinuar3");
await fillAndReport("paso 4 emisión");
m = await sim.evaluate(() => window.__model);
check(m.serie === "3N1CN8AE5ML812345", `VIN (${m.serie})`);
check(m.placas === "NXR-123-A", `plates (${m.placas})`);
const emitted = await sim.evaluate(() => window.__emitted);
check(emitted === false, "the extension did NOT press Emitir");

// auto mode with another client: each new step fills by itself
await panel.click("#changeClient");
await panel.fill("#q", "mar");
await panel.waitForSelector("#results li:has-text('María Fernanda')", { timeout: 5000 });
await panel.click("#results li:has-text('María Fernanda')");
await panel.waitForSelector("#selected:not([hidden])");
await panel.check("#autoChk");
await sim.reload();
await sim.waitForFunction(() => !!window.__model);
await sim.waitForFunction(() => window.__model.descripcion, null, { timeout: 30000 }).catch(() => {});
m = await sim.evaluate(() => window.__model);
check(m.marca === "CHEVROLET" && m.subMarca === "AVEO" && m.modelo === "2018", `auto mode filled step 1 (${m.marca} ${m.subMarca} ${m.modelo} ${m.descripcion})`);
await sim.click("#btnCotizar");
await sim.waitForFunction(() => window.__model.paquete && window.__model.formaPago, null, { timeout: 15000 }).catch(() => {});
m = await sim.evaluate(() => window.__model);
check(m.paquete === "AMPLIA" && m.formaPago === "MENSUAL", `auto mode filled step 2 (${m.paquete} ${m.formaPago})`);
await sim.click("#btnContinuar2");
await sim.waitForFunction(() => window.__model.colonia === "JUAREZ", null, { timeout: 20000 }).catch(() => {});
m = await sim.evaluate(() => window.__model);
check(m.nombre === "María Fernanda" && m.apellidoMaterno === "de la Cruz", `auto mode step 3 names (${m.nombre} / ${m.apellidoMaterno})`);
check(m.colonia === "JUAREZ", `colonia picked from autocomplete (${m.colonia})`);
check(m.numInt === "5" && m.calle === "Av. Reforma", `address split from one cell (${m.calle} ${m.numExt} int ${m.numInt})`);
await sim.screenshot({ path: path.join(SHOTS, "sim-auto-step3.png"), fullPage: true });
await panel.uncheck("#autoChk");

// teach mode: map a field by clicking it
await panel.click("#teach summary");
const rfcRow = panel.locator("#mapList li", { hasText: "RFC" }).first();
await rfcRow.locator("button:has-text('Asignar')").click();
await sim.waitForSelector("text=Haz clic en el campo");
await sim.click("#mat-input-5");
await panel.waitForSelector("#mapList li:has-text('RFC') .tag", { timeout: 5000 });
const learned = await panel.evaluate(async () => (await chrome.storage.local.get("gnpMappings")).gnpMappings);
check(learned?.rfc?.[0]?.strategies?.[0]?.css === 'input[formcontrolname="rfc"]', `teach mode saved a stable selector (${JSON.stringify(learned?.rfc?.[0]?.strategies?.[0])})`);

// diagnostics export works and contains no client values
const frames = await panel.evaluate(async (tab) => {
  const r = await chrome.scripting.executeScript({ target: { tabId: tab, allFrames: true }, func: () => window.__gnpAssist.inspect() });
  return r.map((x) => x.result);
}, tabId);
const json = JSON.stringify(frames);
check(frames[0].controls.length > 10 && !json.includes("Reforma") && !json.includes("GOCM900214HN4"), `inspect lists ${frames[0].controls.length} controls and no client values`);

await ctx.close();
console.log(`\n${failures ? failures + " FAILED" : "ALL PASSED"}  screenshots in ${SHOTS}`);
process.exit(failures ? 1 : 0);
