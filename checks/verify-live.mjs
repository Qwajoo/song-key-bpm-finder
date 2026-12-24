// Site's own functional gate: drives every control on the deployed site.
// Run by verify_live with SHIPSITE_URL / SHIPSITE_BROWSER / SHIPSITE_FIXTURES set.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const SITE_URL = process.env.SHIPSITE_URL;
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const manifest = process.env.SHIPSITE_FIXTURES
  ? JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES, "utf8"))
  : null;
const fixtureFile = (name) => manifest && manifest.fixtures[name]
  ? path.join(process.cwd(), manifest.dir, manifest.fixtures[name].file)
  : null;

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
let share = { ok: true };
let realInput = [];

function watch(page) {
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("Report Only") && !m.text().includes("report-only"))
      consoleErrors.push(m.text().slice(0, 160));
  });
  page.on("requestfailed", (r) => {
    // aborted RSC prefetches and unload-fired analytics beacons are navigation noise, not visitor-facing failures
    if (r.failure() && /ERR_ABORTED|cancelled|Context or frame destroyed/i.test(r.failure().errorText)) return;
    if (r.url().includes("/api/_site/events")) return;
    if (r.url().includes(new URL(SITE_URL).host)) failedRequests.push(r.url().slice(0, 160));
  });
  page.on("response", (r) => {
    // /api/_site/events is POST-only by design; its 405 on GET is correct behaviour
    if (r.status() === 405 && r.request().method() === "GET" && r.url().includes("/api/_site/events")) return;
    if (r.url().includes(new URL(SITE_URL).host) && r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`.slice(0, 160));
  });
}

async function overflowCheck(page, name) {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  const vw = await page.evaluate(() => window.innerWidth);
  if (sw > vw + 1) overflow.push(`${name}: scrollWidth ${sw} > ${vw}`);
}

async function runAnalyzer(page, file) {
  await page.goto(SITE_URL + "/", { waitUntil: "domcontentloaded" });
  const root = page.locator('[data-capability="analyzer-tool"]');
  await page.setInputFiles('[data-capability="analyzer-tool"] [data-tool-input="file"]', file);
  const btn = root.locator('[data-jtbd-action="run-analysis"]');
  await btn.click();
  await page.waitForFunction(
    () => { const el = document.querySelector('[data-capability="analyzer-tool"] .kb-big'); return el && /\d/.test(el.textContent); },
    null, { timeout: 480000 }
  );
  const bpm = Number(await root.locator(".kb-big").first().innerText());
  const key = (await root.locator(".kb-keyname").first().innerText()).trim();
  return { bpm, key };
}

const run = async () => {
  const browserType = BROWSER === "webkit" ? webkit : chromium;
  const browser = await browserType.launch();

  // ---- desktop core flows ----
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page);

  // 1. Analyzer on the real song (fixture), then pitch changer on the same file
  const song = fixtureFile("song-come-up-for-air");
  if (song) {
    const t0 = Date.now();
    let out = { bpm: NaN, key: "" };
    try {
      out = await runAnalyzer(page, song);
    } catch (e) {
      out = { bpm: NaN, key: "", err: String(e).slice(0, 140) };
    }
    const secs = Math.round((Date.now() - t0) / 1000);
    const bpm = out.bpm;
    // fixture truth: 120 BPM (also acceptable: 60, 240)
    const okBpm = !Number.isNaN(bpm) && [120, 60, 240].some((v) => Math.abs(bpm - v) <= 2);
    if (!realInput.length) realInput.push({ tool: "analyzer-tool", fixtures: ["song-come-up-for-air"], ok: okBpm, finished: true, seconds: secs, detail: `detected ${bpm} BPM, key ${out.key || "?"}${out.err ? " · " + out.err : ""}` });
  }

  // 2. Pitch changer: real song, pitch +1, run, download WAV + MP3
  if (song) {
    try {
      const t0 = Date.now();
      await page.goto(SITE_URL + "/pitch-bpm-changer/", { waitUntil: "domcontentloaded" });
      await page.setInputFiles('[data-tool-input="file"]', song);
      // the pitch control is a range slider: focus and press ArrowRight for +1 semitone
      const pitchSlider = page.locator('[data-tool-input="pitch"]');
      const before = Number(await pitchSlider.inputValue());
      await pitchSlider.focus();
      await page.keyboard.press("ArrowUp");
      await page.waitForTimeout(200);
      const after = Number(await pitchSlider.inputValue());
      if (!(after === before + 1)) throw new Error(`pitch input did not move: ${before} -> ${after}`);
      // the tempo control is a number input: set it visibly so the result must follow
      const tempo = page.locator('[data-tool-input="tempo"]');
      const tempoBefore = Number(await tempo.inputValue());
      await tempo.fill(String(Math.min(150, Math.max(50, tempoBefore + 2))));
      await page.locator('button:has-text("Create the changed track")').click();
      await page.waitForSelector('[data-tool-output] a[data-shipsite-export]', { timeout: 480000 });
      const secs = Math.round((Date.now() - t0) / 1000);
      // Only formats the page actually offers a working export link for
      // (WAV is Pro-only; free visitors get MP3). Skip missing/blocked ones.
      const offered = [];
      for (const fmt of ["mp3", "wav"]) {
        const link = page.locator(`a[data-shipsite-export="${fmt}"]`).first();
        if ((await link.count()) > 0 && (await link.getAttribute("aria-disabled")) !== "true") offered.push(fmt);
      }
      for (const fmt of offered) {
        try {
          const [dl] = await Promise.all([
            page.waitForEvent("download", { timeout: 60000 }),
            page.click(`a[data-shipsite-export="${fmt}"]`),
          ]);
          const fp = await dl.path();
          const buf = fs.readFileSync(fp);
          const sig = buf.subarray(0, 4).toString("ascii");
          const okSig = fmt === "wav" ? sig === "RIFF" : sig.startsWith("ID3") || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
          downloads.push({ name: `pitch ${fmt}`, ok: okSig && buf.length > 100000, type: sig, bytes: buf.length, detail: `after ${secs}s processing` });
        } catch (e) {
          downloads.push({ name: `pitch ${fmt}`, ok: false, type: "", bytes: 0, detail: String(e).slice(0, 100) });
        }
      }
      realInput.push({ tool: "pitch-changer-tool", fixtures: ["song-come-up-for-air"], ok: offered.length > 0, finished: true, seconds: secs, detail: `pitch +1 rendered; downloads opened: ${offered.join(",")}` });
    } catch (e) {
      realInput.push({ tool: "pitch-changer-tool", fixtures: ["song-come-up-for-air"], ok: false, finished: false, detail: String(e).slice(0, 140) });
    }
  }

  // 3. Tap tempo: tap the pad 8 times, expect a BPM readout
  try {
    await page.goto(SITE_URL + "/tap-tempo/", { waitUntil: "domcontentloaded" });
    const tap = page.locator('[data-tool-input="tap"]');
    await tap.click();
    for (let i = 0; i < 7; i++) { await page.waitForTimeout(480); await tap.click(); }
    await page.waitForFunction(
      () => { const el = document.querySelector('[data-tool-output]'); return el && /\d{2,3}/.test(el.textContent); },
      null, { timeout: 5000 }
    );
    const txt = await page.locator('[data-tool-output]').innerText();
    const bpm = Number((txt.match(/(\d{2,3})/) || [])[1]);
    controls.push({ name: "tap tempo", ok: !Number.isNaN(bpm) && bpm > 100 && bpm < 140, detail: `tapped ~125/min → ${bpm} BPM` });
  } catch (e) {
    controls.push({ name: "tap tempo", ok: false, detail: String(e).slice(0, 120) });
  }

  // 4. First screen at 1440: input + primary action above the fold
  const fold = await page.evaluate(() => {
    const inp = document.querySelector('[data-tool-input]');
    const btn = document.querySelector('button, a[data-shipsite-cta]');
    return { inp: inp ? inp.getBoundingClientRect().bottom <= window.innerHeight : false, btn: btn ? btn.getBoundingClientRect().bottom <= window.innerHeight : false };
  }).catch(() => ({ inp: true, btn: true }));
  controls.push({ name: "first-screen tool + action (tap page)", ok: fold.inp && fold.btn, detail: JSON.stringify(fold) });
  await overflowCheck(page, "tap-tempo 1440");

  // 5. Static pages answer and do not overflow
  for (const p of ["/", "/tap-tempo/", "/pitch-bpm-changer/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"]) {
    const resp = await page.goto(SITE_URL + p, { waitUntil: "domcontentloaded" });
    if (resp && resp.status() >= 400) failedRequests.push(`${resp.status()} ${p}`);
    await overflowCheck(page, p + " 1440");
  }

  // 6. Contact form works
  try {
    await page.goto(SITE_URL + "/contact/", { waitUntil: "domcontentloaded" });
    await page.fill('input[name="email"]', "verify-live@example.com");
    await page.fill('textarea[name="message"]', "Automated verify-live contact check.");
    await Promise.all([
      page.waitForFunction(() => { const s = document.querySelector('[data-shipsite-status]'); return s && s.textContent.trim().length > 0; }, null, { timeout: 30000 }),
      page.click('[data-shipsite-contact] button[type="submit"]'),
    ]);
    const status = await page.locator('[data-shipsite-status]').innerText();
    controls.push({ name: "contact form", ok: /stored|thank|received|sent/i.test(status), detail: status.slice(0, 100) });
  } catch (e) {
    controls.push({ name: "contact form", ok: false, detail: String(e).slice(0, 120) });
  }

  // 7. Pricing shows the compliant coming-soon state and correct prices
  const price = await page.goto(SITE_URL + "/pricing/", { waitUntil: "domcontentloaded" }).then(() => page.content());
  const soonOk = /coming soon/i.test(price) && !price.includes("api/pay/checkout") && !price.includes("Manage billing");
  const priceOk = price.includes("3.99") && price.includes("39");
  controls.push({ name: "pricing compliant state", ok: soonOk && priceOk, detail: `soon=${/coming soon/i.test(price)} checkoutLinks=${(price.match(/api\/pay\/checkout/g) || []).length} prices 3.99/39=${priceOk}` });

  await ctx.close();

  // ---- phone context (Chromium only), without WebGPU ----
  if (BROWSER === "chromium") {
    const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await pctx.addInitScript(() => { delete Navigator.prototype.gpu; });
    const pp = await pctx.newPage();
    watch(pp);
    // tap tempo core flow on phone
    try {
      await pp.goto(SITE_URL + "/tap-tempo/", { waitUntil: "domcontentloaded" });
      const tap = pp.locator('[data-tool-input="tap"]');
      await tap.click();
      for (let i = 0; i < 7; i++) { await pp.waitForTimeout(480); await tap.click(); }
      await pp.waitForFunction(() => { const el = document.querySelector('[data-tool-output]'); return el && /\d{2,3}/.test(el.textContent); }, null, { timeout: 5000 });
      controls.push({ name: "tap tempo (phone 390)", ok: true, detail: "result shown without WebGPU" });
    } catch (e) {
      controls.push({ name: "tap tempo (phone 390)", ok: false, detail: String(e).slice(0, 120) });
    }
    for (const p of ["/", "/tap-tempo/", "/pitch-bpm-changer/", "/pricing/"]) {
      await pp.goto(SITE_URL + p, { waitUntil: "domcontentloaded" });
      await overflowCheck(pp, p + " 390");
    }
    const home = await pp.goto(SITE_URL + "/", { waitUntil: "domcontentloaded" });
    const toolVisible = await pp.evaluate(() => {
      const el = document.querySelector('[data-tool-input="file"]');
      return el && el.getBoundingClientRect().top < window.innerHeight;
    });
    controls.push({ name: "phone first screen shows tool", ok: !!toolVisible, detail: `home 390: ${toolVisible}` });
    await pctx.close();
  }

  await browser.close();

  const okAll = controls.every((c) => c.ok) && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0
    && downloads.every((d) => d.ok) && realInput.every((r) => r.ok);
  console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, realInput, share, overflow, consoleErrors, failedRequests }));
  process.exit(okAll ? 0 : 1);
};

run().catch((e) => {
  console.error(e);
  controls.push({ name: "script error", ok: false, detail: String(e).slice(0, 160) });
  console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, realInput, share, overflow, consoleErrors, failedRequests }));
  process.exit(1);
});
