// Capture the four product screens used in the deck from the locally running app.
// Needs: the Django app on 127.0.0.1:8000, `npm i playwright` here, and Chrome installed.
// The Tergov board must be a case built only from synthetic ("Namuna ...") sellers:
//   POST /api/radar/cases {"kind":"signal","ref":"<synthetic signal id>","with":["sellers","laws","market"]}
// Usage: node shoot.cjs <case id>
const { chromium } = require("playwright");
const BASE = "http://127.0.0.1:8000";
const CASE_ID = process.argv[2] || "21";

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const shot = async (path, name, wait = 3500) => {
    await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `shots/${name}.png` });
    console.log("ok", name);
  };
  await shot("/", "landing");
  await shot("/radar/kuzatuv?demo=1", "wall");
  await shot(`/tergov/${CASE_ID}`, "case21", 4000);
  // demo replay of the LPG market: play at 16x until the tape stops on the first alert
  await page.goto(BASE + "/radar/kuzatuv/demo/lpg", { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  await page.getByRole("button", { name: "16x", exact: true }).click();
  await page.keyboard.press("Space");
  await page.waitForTimeout(16000);
  await page.screenshot({ path: "shots/alert-c.png" });
  console.log("ok alert-c");
  await browser.close();
})();
