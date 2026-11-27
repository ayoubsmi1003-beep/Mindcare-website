// Lighthouse (mobile) on the built synthetic patient app (node scripts/sanad-master-local.mjs --synthetic --demo --built).
// Signs in as the fictional patient, then audits each screen with that session. Synthetic data only.
//   node scripts/v2-lighthouse.mjs <outDir>
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
const out = process.argv[2] ?? ".superpowers/lighthouse";
mkdirSync(out, { recursive: true });
const runtime = JSON.parse(readFileSync(".superpowers/sdd/MASTER-TRANSFORMATION/runtime.json", "utf8"));
const origin = new URL(runtime.portal).origin;
const res = await fetch(`${origin}/api/sanad/sign-in`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ phone: "+447700900001", password: "01011990" }) });
if (!res.ok) throw new Error(`sign-in ${res.status}`);
const cookie = res.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
// Seen-before welcome, so the audit measures the real home and not a first-run card.
await fetch(`${origin}/api/sanad/command`, { method: "POST", headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify({ action: "save", kind: "preferences", body: { locale: "fr", onboardingVersion: 1 }, idempotencyKey: crypto.randomUUID() }) });
const pw = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const chrome = process.env.CHROME_PATH ?? readdirSync(pw).filter(d => /^chromium-\d+$/.test(d)).sort().reverse().map(d => join(pw, d, "chrome-win", "chrome.exe")).find(existsSync);
const screens = { home: "view=home", checkin: "view=home&section=checkin", treatment: "view=cabinet&section=treatment", thread: "view=journey" };
const scores = {};
for (const [name, q] of Object.entries(screens)) {
  const file = join(out, `lh-${name}`);
  // Lighthouse's own CLI through node, no shell: the cookie header goes in a file, the URL stays one argument.
  // The session header lives in the temp folder, never next to the reports; reports are scrubbed of it below.
  const headers = join(process.env.TEMP ?? out, 'sanad-lh-headers.json'); writeFileSync(headers, JSON.stringify({ Cookie: cookie }));
  const npx = join(process.env.LOCALAPPDATA ?? '', 'npm-cache', '_npx');
  const cli = process.env.LIGHTHOUSE_CLI ?? readdirSync(npx).map(d => join(npx, d, 'node_modules', 'lighthouse', 'cli', 'index.js')).find(existsSync);
  if (!cli) throw new Error('Lighthouse introuvable : lancez une fois « npx lighthouse@12.6.1 --version ».');
  execFileSync(process.execPath, [cli, `${origin}/sanad?${q}`, '--quiet', '--only-categories=performance,accessibility', '--form-factor=mobile', `--extra-headers=${headers}`, '--output=json', '--output=html', `--output-path=${file}`, '--chrome-flags=--headless=new --no-first-run'],
    { stdio: 'inherit', env: { ...process.env, ...(chrome ? { CHROME_PATH: chrome } : {}) }, timeout: 300000 });
  for (const ext of ["json", "html"]) { const p = `${file}.report.${ext}`; writeFileSync(p, readFileSync(p, "utf8").replace(/sanad_session=[A-Za-z0-9_-]+/g, "sanad_session=[retiré]")); }
  const report = JSON.parse(readFileSync(`${file}.report.json`, "utf8"));
  scores[name] = { performance: Math.round(report.categories.performance.score * 100), accessibility: Math.round(report.categories.accessibility.score * 100), lcp: report.audits["largest-contentful-paint"].displayValue, tbt: report.audits["total-blocking-time"].displayValue, cls: report.audits["cumulative-layout-shift"].displayValue };
}
console.log(JSON.stringify(scores, null, 1));
