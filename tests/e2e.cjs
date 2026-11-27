const path = require("path");
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/npm-tools/node_modules/playwright"); }
const { chromium } = pw;
const { spawn } = require("child_process");
const server = spawn(process.platform === "win32" ? "python" : "python3", ["-m", "http.server", "8123"], { cwd: path.join(__dirname, "..", "web"), stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await sleep(800);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false });
  const p = await ctx.newPage();
  const errs = [];
  p.on("console", m => { if (m.type() === "error") errs.push("console: " + m.text()); });
  p.on("pageerror", e => errs.push("pageerror: " + e.message));
  require("fs").mkdirSync("e2e-shots", { recursive: true });
  const shot = async n => p.screenshot({ path: `e2e-shots/${n}.png`, fullPage: true });
  await p.goto("http://localhost:8123/");
  await sleep(600);
  console.log("hash after load:", await p.evaluate(() => location.hash));
  await shot("01-learn");
  await p.click("#tour-start");
  await sleep(500);
  await shot("02-setup");
  await p.click("#next");
  await sleep(300);
  const prompt = await p.evaluate(() => document.getElementById("prompt").textContent);
  for (const ch of prompt) {
    const sel = ch === " " ? '.key[data-k=" "]' : `.key[data-k="${ch}"]`;
    await p.locator(sel).click({ delay: 70 });
    await sleep(60);
  }
  await sleep(300);
  console.log("next disabled after typing:", await p.evaluate(() => document.getElementById("next").disabled));
  await shot("03-typing-done");
  await p.click("#next"); await sleep(300);
  const a = await p.locator(".tap-target");
  await p.click("#tap-left"); await sleep(200);
  for (let i = 0; i < 16; i++) { await p.locator(".tap-target").nth(i % 2).click({ delay: 30 }); await sleep(120); }
  await shot("04-tapping");
  await p.click("#next"); await sleep(400);
  const box = await p.locator("#spiral-canvas").boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2, rm = box.width * 0.46;
  await p.mouse.move(cx, cy); await p.mouse.down();
  for (let i = 0; i <= 400; i++) { const th = (i / 400) * 6 * Math.PI, r = rm * i / 400; await p.mouse.move(cx + r * Math.cos(th) + (i % 7 - 3) * 0.3, cy + r * Math.sin(th)); await sleep(10); }
  await p.mouse.up(); await sleep(300);
  console.log("spiral:", await p.evaluate(() => document.getElementById("spiral-out").textContent));
  await shot("05-spiral");
  await p.click("#skip"); await sleep(300);
  await p.click("#skip"); await sleep(300);
  await sleep(1500);
  console.log("result:", await p.evaluate(() => [document.getElementById("mrss").textContent, document.getElementById("label").textContent, document.getElementById("r-range").textContent]));
  await shot("06-result");
  for (const v of ["trends", "experiments", "report", "privacy", "judge"]) {
    await p.evaluate(h => (location.hash = h), "#" + v); await sleep(500); await shot("07-" + v);
  }
  await p.evaluate(() => (location.hash = "#privacy")); await sleep(400); await p.click("#selftest"); await sleep(700);
  console.log("selftest:", await p.evaluate(() => [...document.querySelectorAll("#selftest-out li")].map(l => l.textContent)));
  console.log("ERRORS:", JSON.stringify(errs, null, 1));
  await b.close(); server.kill();
})().catch(e => { console.log("E2E FAIL", e); server.kill(); process.exit(1); });
