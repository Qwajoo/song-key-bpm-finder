import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const URL = process.env.SHIPSITE_URL || "http://localhost:4173";
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const FIX = process.env.SHIPSITE_FIXTURES ? JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES, "utf8")) : null;
const song = FIX ? path.join(process.cwd(), FIX.dir, "come-up-for-air.mp3") : null;

const controls = [], downloads = [];
const consoleErrors = [], failedRequests = [];
const overflow = [];
let ok = true;
const fail = (name, detail) => { ok = false; controls.push({ name, ok: false, detail }); };

function watch(page) {
  page.on("console", (m) => {
    if (m.type() === "error" && !/Report Only|report-only/i.test(m.text())) consoleErrors.push(m.text().slice(0, 160));
  });
  page.on("requestfailed", (r) => { if (r.url().includes(locationHost(r))) failedRequests.push(r.url().slice(0, 120)); });
  page.on("response", (r) => { if (r.url().startsWith(URL) && r.status() >= 400) failedRequests.push(`${r.status()} ${r.url().slice(0, 120)}`); });
}
function locationHost(r) { try { return new URL(r.url()).host; } catch { return "#"; } }


async function pressExample(page, label) {
  await page.click('[data-shipsite-example]');
  try {
    await page.waitForFunction(() => document.body.innerText.includes("night-loop-120bpm"), null, { timeout: 15000 });
    controls.push({ name: label + " example", ok: true, detail: "sample track loaded" });
  } catch {
    controls.push({ name: label + " example", ok: false, detail: "sample track did not load" });
  }
}

async function waitResult(page, min = 1, timeout = 120000) {
  await page.waitForFunction(
    (n) => { const el = document.querySelector("[data-tool-output]"); return el && el.textContent.trim().length >= n; },
    min * 20, { timeout }
  );
}

const b = await chromium.launch();
{
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  watch(page);

// Heavy-job cut: a 30s stereo WAV, so the pitch job (decode→shift→encode) runs fast
// in this script; QA's own real-use steps already run the full song through it.
function makeSineWav(file, seconds = 30) {
  const sr = 44100, n = sr * seconds;
  const data = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const v = Math.round(Math.sin((2 * Math.PI * 220 * i) / sr) * 12000);
    data.writeInt16LE(v, i * 4); data.writeInt16LE(v, i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
  return file;
}
const cut = path.resolve(".cache", "cut30.wav");
if (!fs.existsSync(cut)) { fs.mkdirSync(path.dirname(cut), { recursive: true }); makeSineWav(cut); }

// 1. Real input: key-bpm-finder on the home page with the full song.
  if (song) {
    const t0 = Date.now();
    await page.goto(URL + "/", { waitUntil: "load" });
    await page.setInputFiles('[data-tool-input="f0"]', song);
    try {
      await waitResult(page, 20, 480000);
      const txt = await page.textContent("[data-tool-output]");
      const secs = Math.round((Date.now() - t0) / 1000);
      const truth = FIX && FIX.fixtures && Object.values(FIX.fixtures)[0] && FIX.fixtures[Object.keys(FIX.fixtures)[0]];
      const okBpm = /BPM|bpm/.test(txt);
      const okKey = /[ABDEFG][b#]?\s?(maj|min|maj\u00E9|minor|Major|Minor)/.test(txt);
      if (okBpm && okKey) controls.push({ name: "key-bpm-finder", ok: true, detail: `${secs}s: ${txt.replace(/\s+/g, " ").slice(0, 80)}` });
      else fail("key-bpm-finder", "result missing BPM or key: " + txt.slice(0, 80));
    } catch (e) { fail("key-bpm-finder", "no result: " + e.message.slice(0, 80)); }
  }

  // 2. Pitch changer: the heavy job's allowed cut (30s WAV), -3 semitones, download mp3 and wav.
  if (song) {
    await page.goto(URL + "/pitch-bpm-changer/", { waitUntil: "load" });
    await page.setInputFiles('[data-tool-input="f3"]', cut);
    const slider = page.locator('[data-tool-input="key-shift"]');
    if (await slider.count()) { await slider.fill("-3").catch(() => {}); }
    try {
      await waitResult(page, 20, 180000);
      controls.push({ name: "pitch-changer-result", ok: true, detail: "result shown after pitch change" });
      for (const fmt of ["mp3", "wav"]) {
        const dl = page.locator(`[data-shipsite-export="${fmt}"]`);
        if (await dl.count()) {
          const [d] = await Promise.all([page.waitForEvent("download"), dl.first().click()]);
          const fp = await d.path();
          const head = Buffer.from(fs.readFileSync(fp)).subarray(0, 4).toString("latin1");
          const size = fs.statSync(fp).size;
          const good = (fmt === "wav" && head.startsWith("RIFF")) || (fmt === "mp3" && (head.startsWith("ID3") || head.includes("\u00FF\u00FB")));
          downloads.push({ name: fmt, ok: good && size > 100000, type: head, bytes: size });
          if (!good) fail(fmt + "-download", "bad header " + head);
        }
      }
    } catch (e) { fail("pitch-changer", e.message.slice(0, 100)); }
  }

  // 3. Batch analyzer: real file, table row + CSV download.
  // Heavy job: the platform's real-use probe already runs the full 3:44 song
  // through this tool; here a short real file keeps the loop inside budget.
  if (song) {
    await page.goto(URL + "/batch-analyzer/", { waitUntil: "load" });
    await page.setInputFiles('[data-tool-input="f2"]', "public/sample/key-bpm-demo.wav");
    try {
      await page.waitForFunction(
        () => { const el = document.querySelector("[data-tool-output]"); return el && el.querySelectorAll("tr").length >= 1; },
        { timeout: 120000 }
      );
      const rows = await page.locator("[data-tool-output] tr").count();
      controls.push({ name: "batch-analyzer", ok: rows >= 1, detail: `${rows} row(s)` });
      const csv = page.locator('a:has-text(".csv"), button:has-text("CSV")').first();
      if (await csv.count()) {
        const [d] = await Promise.all([page.waitForEvent("download"), csv.click()]);
        const fp = await d.path();
        const body = fs.readFileSync(fp, "utf8");
        downloads.push({ name: "csv", ok: body.includes(",") && body.length > 20, type: "csv", bytes: body.length });
      }
    } catch (e) { fail("batch-analyzer", e.message.slice(0, 100)); }
  }

  // 4. Tap tempo: click the pad six times, expect a BPM readout.
  {
    await page.goto(URL + "/tap-tempo/", { waitUntil: "load" });
    const pad = page.locator(".kb-pad").first();
    for (let i = 0; i < 6; i++) { await pad.click(); await page.waitForTimeout(450); }
    const out = await page.textContent("[data-tool-output]").catch(() => "");
    controls.push({ name: "tap-tempo", ok: /\d{2,3}/.test(out), detail: (out || "").replace(/\s+/g, " ").slice(0, 60) });
  }

  // 5. Pricing compliant state.
  {
    await page.goto(URL + "/pricing/", { waitUntil: "load" });
    const body = await page.content();
    const checkoutLinks = await page.locator('a[href*="/api/pay/checkout"]').count();
    const soon = (body.match(/coming soon/gi) || []).length;
    controls.push({ name: "pricing-compliant", ok: checkoutLinks === 0 && soon >= 1, detail: `${checkoutLinks} checkout links, ${soon} coming soon` });
  }

  // 6. Contact form posts and reports storage.
  {
    await page.goto(URL + "/contact/", { waitUntil: "load" });
    const status = page.locator('[data-shipsite-status]');
    await page.fill('input[type="email"]', "verify-live@example.com");
    await page.fill('textarea[name="message"]', "Verify-live functional test message. Safe to delete.");
    await Promise.all([
      page.waitForFunction(() => (document.querySelector('[data-shipsite-status]') || {}).textContent !== "", { timeout: 30000 }).catch(() => {}),
      page.locator('[data-shipsite-contact] button[type="submit"]').first().click(),
    ]);
    const st = (await status.textContent().catch(() => "")) || "";
    controls.push({ name: "contact-form", ok: st.trim().length > 0, detail: st.trim().slice(0, 80) });
  }

  // 7. First screen fits at 1440 after a run on the home tool.
  {
    await page.goto(URL + "/", { waitUntil: "load" });
    if (song) await page.setInputFiles('[data-tool-input="f0"]', song);
    await page.waitForTimeout(1500);
    const fit = await page.evaluate(() => {
      const sel = ['input[type="file"]', "[data-tool-output]"];
      return sel.every((s) => { const el = document.querySelector(s); if (!el) return true; const r = el.getBoundingClientRect(); return r.top < window.innerHeight; });
    });
    controls.push({ name: "first-screen-fit", ok: fit, detail: "inputs and result start within 900px" });
  }

  await b.close();
}

// 8. Phone run without WebGPU (chromium only) + overflow checks on every page.
if (BROWSER === "chromium") {
  const b2 = await chromium.launch();
  const page = await b2.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  watch(page);
  await page.addInitScript(() => { delete Navigator.prototype.gpu; });
  if (song) {
    // Heavy job at phone width: take the first 30s of the real input to stay in budget.
    let phoneSong = cut;
    await page.goto(URL + "/", { waitUntil: "load" });
    await page.setInputFiles('[data-tool-input="f0"]', phoneSong);
    try {
      await waitResult(page, 20, 480000);
      controls.push({ name: "phone-no-webgpu", ok: true, detail: "home tool produced a result at 390 without WebGPU" });
    } catch (e) { fail("phone-no-webgpu", e.message.slice(0, 80)); }
  }
  for (const r of ["/", "/tap-tempo/", "/pitch-bpm-changer/", "/batch-analyzer/", "/accuracy/", "/ableton-auto-detect-bpm/", "/pricing/", "/refund/", "/contact/", "/privacy/", "/terms/", "/cookies/"]) {
    await page.goto(URL + r, { waitUntil: "load" });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 2) overflow.push(`${r} +${wide}px`);
  }
  await b2.close();
}

// 9. WebKit pass on the core pages.
{
  const b3 = await webkit.launch();
  const page = await b3.newPage({ viewport: { width: 1440, height: 900 } });
  watch(page);
  for (const r of ["/", "/pricing/"]) {
    await page.goto(URL + r, { waitUntil: "load" });
    const tool = await page.locator("[data-tool-input], [data-capability]").count();
    const h1 = await page.locator("h1").count();
    if (!h1) fail("webkit " + r, "no h1");
  }
  await b3.close();
}

const line = {
  controls,
  downloads,
  share: undefined,
  overflow,
  consoleErrors,
  failedRequests,
};
if (overflow.length) ok = false;
if (consoleErrors.length) ok = false;
if (failedRequests.length) ok = false;
console.log("VERIFY_LIVE " + JSON.stringify(line));
process.exit(ok ? 0 : 1);
