// Mail robot: opens the web tracker headless, lets its own reminder and
// report code queue the due mails in the shared folder, waits for the
// save, and exits. Prints nothing about people or mails (the log is public).
import { chromium } from "playwright";

const SITE = process.env.SITE_URL || "https://shift-checkin.github.io/";
const KEY = process.env.ROBOT_KEY || "";
if (KEY.length < 32) { console.log("ROBOT_KEY secret is not set."); process.exit(1); }

let browser;
try { browser = await chromium.launch(); }
catch (e) { console.log("Bundled Chromium unavailable, using the runner's Chrome:", String(e.message || e).split("\n")[0]); browser = await chromium.launch({ channel: "chrome" }); }
const page = await browser.newPage();
const t0 = Date.now();
const until = async (fn, ms, what) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await page.evaluate(fn).catch(() => null); if (v) return v; await page.waitForTimeout(1000); }
  throw new Error("Timed out: " + what);
};
let code = 0;
try {
  await page.goto(SITE + "?robot=" + Date.now(), { waitUntil: "load" });
  await until(() => !!(window.__poSupa && window.__poSupa.robotSignIn), 60000, "sign-in script");
  const ok = await page.evaluate((k) => window.__poSupa.robotSignIn(k), KEY);
  if (!ok) throw new Error("Robot key was refused.");
  const st = await until(() => {
    const po = window.__poSupa;
    if (po.robotState === "test") return "test";
    return po.robotDone ? "done" : null;
  }, 180000, "mail run");
  if (st === "test") console.log("Web version is still a test copy: nothing sent.");
  else {
    await until(() => { const t = window.__poTracker; return t && !t.saving && !(t.state && t.state.dirty) ? 1 : null; }, 60000, "save");
    const r = await page.evaluate(() => window.__poSupa.robotDone);
    console.log(r.err ? "Finished with a problem (see the tracker's Reports page)." : "Finished.");
  }
} catch (e) {
  console.log(String(e && e.message || e).slice(0, 200));
  code = 1;
} finally {
  console.log("Took " + Math.round((Date.now() - t0) / 1000) + " s");
  await browser.close();
  process.exit(code);
}
