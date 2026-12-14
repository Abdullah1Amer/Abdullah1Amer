#!/usr/bin/env node
// Builds self-hosted, verified GitHub stats cards (no third-party stats service).
// Runs daily in GitHub Actions; uses only public repository metadata.
import { writeFile } from "node:fs/promises";

const USER = process.env.GH_USER || "Abdullah1Amer";
const HIDE = new Set(["github-slideshow", "itset-ops", "digital-link-quotes", USER.toLowerCase()]);
const headers = { Accept: "application/vnd.github+json", "User-Agent": `${USER}-stats`, ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };

async function gh(path) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`https://api.github.com${path}`, { headers });
    if (r.ok) return r.json();
    await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
  }
  throw new Error(`GitHub API failed: ${path}`);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function card(t, s) {
  const rows = [
    ["Portfolio repositories", s.repos],
    ["With documentation", `${s.documented}/${s.repos}`],
    ["Active in last 6 months", s.active],
    ["Last public push", s.lastPush],
  ];
  const total = Object.values(s.langs).reduce((a, b) => a + b, 0) || 1;
  let x = 0;
  const colors = [t.a1, t.a2, t.ok, "#D29922", t.muted];
  const bars = Object.entries(s.langs).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v], i) => {
    const w = (v / total) * 360, r = `<rect x="${30 + x}" y="186" width="${Math.max(w - 2, 2)}" height="8" rx="4" fill="${colors[i]}"/>`;
    const label = `<circle cx="${36 + i * 76}" cy="214" r="4" fill="${colors[i]}"/><text x="${44 + i * 76}" y="218" font-size="11" fill="${t.muted}">${esc(k)}</text>`;
    x += w; return r + label;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240" viewBox="0 0 420 240" role="img" aria-label="GitHub statistics for ${USER}">
<rect x="0.5" y="0.5" width="419" height="239" rx="12" fill="${t.bg}" stroke="${t.line}"/>
<g font-family="'Segoe UI', Inter, -apple-system, Helvetica, Arial, sans-serif">
<text x="30" y="40" font-size="16" font-weight="600" fill="${t.fg}">GitHub, verified</text>
<text x="390" y="40" font-size="11" text-anchor="end" fill="${t.muted}">updated ${s.date}</text>
${rows.map(([k, v], i) => `<text x="30" y="${76 + i * 24}" font-size="13" fill="${t.muted}">${k}</text><text x="390" y="${76 + i * 24}" font-size="13" font-weight="600" text-anchor="end" fill="${t.fg}">${esc(v)}</text>`).join("")}
<text x="30" y="176" font-size="11" fill="${t.muted}">Languages (by repository)</text>
${bars}
</g></svg>
`;
}

const repos = (await gh(`/users/${USER}/repos?type=owner&per_page=100`)).filter((r) => !r.fork && !r.private && !HIDE.has(r.name.toLowerCase()) && r.size > 0);
let documented = 0;
for (const r of repos) {
  const res = await fetch(`https://api.github.com/repos/${r.full_name}/readme`, { headers });
  if (res.ok) documented++;
}
const langs = {};
repos.forEach((r) => r.language && (langs[r.language] = (langs[r.language] ?? 0) + 1));
const latest = repos.map((r) => r.pushed_at).sort().pop();
const s = {
  repos: repos.length,
  documented,
  active: repos.filter((r) => Date.now() - new Date(r.pushed_at) < 182 * 864e5).length,
  lastPush: latest ? new Date(latest).toISOString().slice(0, 10) : "n/a",
  langs,
  date: new Date().toISOString().slice(0, 10),
};
const dark = { bg: "#0D1117", line: "#30363D", fg: "#F0F6FC", muted: "#8B949E", a1: "#58A6FF", a2: "#00D4FF", ok: "#3FB950" };
const light = { bg: "#FFFFFF", line: "#D0D7DE", fg: "#1F2328", muted: "#57606A", a1: "#085CC4", a2: "#00687F", ok: "#1A7F37" };
await writeFile("assets/stats-dark.svg", card(dark, s));
await writeFile("assets/stats-light.svg", card(light, s));
console.log(s);
