// Full verification of the Cloud-Native demo, used by the /verify-stack skill,
// by agents before they report a change as done, and by people before a demo.
//
// Usage:  node scripts/verify/verify-stack.mjs           quick: rules + backend + frontend tests
//         node scripts/verify/verify-stack.mjs --full    + Docker Compose, API smoke, browser E2E
//         add --keep to leave the Compose stack running after --full
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(join(fileURLToPath(import.meta.url), '../../..'));
const full = process.argv.includes('--full');
const keep = process.argv.includes('--keep');
const results = [];

function run(cmd, cwd = root) {
  const started = Date.now();
  const res = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  // Strip ANSI colour codes so the summaries can be parsed.
  const output = `${res.stdout ?? ''}${res.stderr ?? ''}`.replace(/\x1b\[[0-9;]*m/g, '');
  return { ok: res.status === 0, output, seconds: ((Date.now() - started) / 1000).toFixed(0) };
}

/** Runs a stage, prints a one-line result (and the output when it fails), records it for the summary. */
function stage(name, cmd, { cwd, summarize = () => '', showOutput = false } = {}) {
  process.stdout.write(`▶ ${name} ... `);
  const r = run(cmd, cwd);
  const detail = summarize(r.output);
  console.log(`${r.ok ? '✔' : '✖'} (${r.seconds}s)${detail ? ` ${detail}` : ''}`);
  if (!r.ok || showOutput) console.log(r.output.trim().split('\n').map((l) => `    ${l}`).join('\n'));
  results.push({ name, ok: r.ok, detail, seconds: r.seconds });
  return r.ok;
}

const dotnetCounts = (out) => {
  const lines = [...out.matchAll(/Passed!\s+-\s+Failed:\s+(\d+),\s+Passed:\s+(\d+).*?-\s+(\S+)\.dll/g)];
  const passed = lines.reduce((s, m) => s + Number(m[2]), 0);
  return lines.length ? `${passed} tests passed (${lines.map((m) => `${m[3]} ${m[2]}`).join(', ')})` : '';
};
const vitestCount = (out) => out.match(/Tests\s+(\d+ passed[^\n]*)/)?.[1]?.trim() ?? '';
const ruleCount = (out) => out.match(/(\d+\/\d+ rules passed[^\n]*)/)?.[1] ?? '';

console.log(`Cloud-Native demo verification (${full ? 'full' : 'quick'} mode)\n`);

// 1. Architecture rules
stage('Architecture rules', 'node scripts/verify/check-architecture.mjs', { summarize: ruleCount });

// 2. Backend
stage('Backend build (.NET)', 'dotnet build backend/CloudNativeDemo.slnx -c Release -nologo -v q', {
  summarize: (o) => o.match(/(\d+) Warning\(s\)/)?.[0] ?? '',
});
stage('Backend tests (.NET)', 'dotnet test backend/CloudNativeDemo.slnx -c Release --no-build -nologo', { summarize: dotnetCounts });

// 3. Frontend unit tests
for (const app of ['shell', 'products-mfe']) {
  const cwd = join(root, 'frontend', app);
  if (!existsSync(join(cwd, 'node_modules'))) stage(`Frontend install (${app})`, 'npm ci --no-audit --no-fund', { cwd });
  stage(`Frontend tests (${app})`, 'npx ng test --watch=false', { cwd, summarize: vitestCount });
}

// 4. Whole system (full mode)
if (full) {
  if (!run('docker info').ok) {
    results.push({ name: 'Docker Compose stages', ok: false, detail: 'Docker is not running - start Docker Desktop', seconds: '0' });
    console.log('✖ Docker is not running - start Docker Desktop and re-run with --full');
  } else {
    const up = stage('Docker Compose up (build + wait for healthy)', 'docker compose up --build -d --wait --wait-timeout 300', {
      summarize: () => {
        const ps = run('docker compose ps --format "{{.Service}}={{.Health}}"').output.trim().split('\n');
        return `${ps.filter((l) => l.endsWith('=healthy')).length}/${ps.length} containers healthy`;
      },
    });
    if (up) {
      stage('API smoke tests through the gateway', 'node scripts/verify/api-smoke.mjs http://localhost:5000 http://localhost:4200', {
        summarize: (o) => o.match(/ORD-\d+/)?.[0] ? `created ${o.match(/ORD-\d+/)[0]}` : '',
        showOutput: true,
      });
      const e2eDir = join(root, 'scripts', 'e2e');
      if (!existsSync(join(e2eDir, 'node_modules'))) stage('E2E install', 'npm ci --no-audit --no-fund', { cwd: e2eDir });
      const shots = mkdtempSync(join(tmpdir(), 'e2e-shots-'));
      stage('Browser E2E (Shell → remote → checkout → order)', `node smoke.mjs http://localhost:4200 "${shots}"`, {
        cwd: e2eDir,
        summarize: (o) => (o.includes('E2E PASSED') ? `screenshots in ${shots}` : ''),
        showOutput: true,
      });
    }
    if (keep) console.log('  (--keep: Compose stack left running on http://localhost:4200)');
    else run('docker compose down');
  }
}

// Summary
const failed = results.filter((r) => !r.ok);
console.log('\nSummary');
console.log('| Stage | Result | Details |\n|---|---|---|');
for (const r of results) console.log(`| ${r.name} | ${r.ok ? '✔ pass' : '✖ FAIL'} | ${r.detail} |`);
if (!full) console.log('\nNot run in quick mode: Docker Compose, API smoke tests, browser E2E (use --full).');
console.log(failed.length ? `\nVERIFY FAILED - ${failed.length} stage(s)` : '\nVERIFY PASSED');
process.exit(failed.length ? 1 : 0);
