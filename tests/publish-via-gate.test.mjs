import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scriptText = fs.readFileSync(path.join(root, 'scripts/publish-via-gate.sh'), 'utf8');

function extractBetween(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker);
  assert.ok(start >= 0 && end > start, `Missing markers ${startMarker} .. ${endMarker}`);
  return text.slice(start + startMarker.length, end);
}

test('publish-via-gate statically approves all PR runs without release-gate-only filter or CLI argjson', () => {
  assert.equal(scriptText.includes('endswith("release-gate.yml"))) | .id'), false);
  assert.equal(scriptText.includes('--argjson'), false);
  assert.equal(scriptText.includes('declare -A'), false);
  assert.match(scriptText, /actions\/runs\/\$\{RUN_ID\}\/approve/);
  assert.match(scriptText, /-f "sha=\$\{HEAD_SHA\}"/);
  assert.match(scriptText, /--slurpfile expected/);
  assert.match(scriptText, /record_approval_cooldown/);

  // Caller workflows in kols-korner omit narrow timeout-minutes caps (inheriting GitHub's 360-minute default >= 30m gate deadline)
  for (const wfPath of [
    '.github/workflows/refresh-routed-feed.yml',
    '.github/workflows/publish-routed-digest.yml'
  ]) {
    const wf = fs.readFileSync(path.join(root, wfPath), 'utf8');
    const match = wf.match(/timeout-minutes:\s*(\d+)/);
    assert.ok(!match || Number(match[1]) >= 40, `${wfPath} must not cap job timeout below 40 minutes`);
  }
});

test('embedded PR workflow discovery matches all 3 unfiltered PR workflows under PyYAML and stdlib fallback', () => {
  const pyCode = extractBetween(scriptText, '# BEGIN_DISCOVER_PY\n', '# END_DISCOVER_PY');
  const expected = [
    '.github/workflows/release-gate.yml',
    '.github/workflows/security.yml',
    '.github/workflows/validate.yml'
  ];

  const normalOut = JSON.parse(execFileSync('python3', ['-c', pyCode], { cwd: root, encoding: 'utf8' }).trim());
  assert.deepEqual(normalOut, expected);

  const stdlibOnlyCode = pyCode.replace('import yaml', 'raise ImportError("forced stdlib fallback")');
  const stdlibOut = JSON.parse(execFileSync('python3', ['-c', stdlibOnlyCode], { cwd: root, encoding: 'utf8' }).trim());
  assert.deepEqual(stdlibOut, expected);
});

test('embedded jq gate evaluator rejects missing workflows, skipped/0-job completions, and handles 160 KB check summaries', () => {
  const jqFilter = extractBetween(scriptText, '# BEGIN_GATE_JQ\n', '# END_GATE_JQ');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-gate-eval-'));

  const expected = [
    '.github/workflows/release-gate.yml',
    '.github/workflows/security.yml',
    '.github/workflows/validate.yml'
  ];

  const evalGate = (runs, checks) => {
    const expFile = path.join(tmpDir, 'expected.json');
    const runsFile = path.join(tmpDir, 'runs.json');
    const checksFile = path.join(tmpDir, 'checks.json');
    fs.writeFileSync(expFile, JSON.stringify(expected));
    fs.writeFileSync(runsFile, JSON.stringify({ workflow_runs: runs }));
    fs.writeFileSync(checksFile, JSON.stringify({ check_runs: checks }));
    return execFileSync(
      'jq',
      ['-rn', '--slurpfile', 'expected', expFile, '--slurpfile', 'runs', runsFile, '--slurpfile', 'checks', checksFile, jqFilter],
      { encoding: 'utf8' }
    ).trim();
  };

  try {
    const baseRuns = expected.map((wfPath, idx) => ({
      id: 2000 + idx,
      workflow_id: 300 + idx,
      name: path.basename(wfPath, '.yml'),
      path: wfPath,
      event: 'pull_request',
      status: 'completed',
      conclusion: 'success',
      check_suite_id: 6000 + idx,
      html_url: `https://example.test/runs/${2000 + idx}`
    }));

    // 1. Missing unregistered expected workflows -> PENDING
    assert.match(evalGate(baseRuns.slice(0, 1), []), /^PENDING\twaiting for PR workflows to register: .*security\.yml, .*validate\.yml/);

    // 2. Completed workflow with 0 job check-runs -> FAIL (workflow file / unapproved expiry guard)
    const partialChecks = baseRuns.slice(0, 2).map((r, idx) => ({
      id: 9500 + idx,
      name: r.name === 'release-gate' ? 'release-gate' : `job-${idx}`,
      status: 'completed',
      conclusion: 'success',
      started_at: '2026-12-25T12:00:00Z',
      check_suite: { id: r.check_suite_id }
    }));
    assert.match(evalGate(baseRuns, partialChecks), /^FAIL\tPR workflow validate .* completed without starting any job check-runs/);

    // 3. Expected PR workflow concluding skipped -> FAIL (cannot weaken expected checks)
    const skippedSecurity = baseRuns.map(r => (r.path.endsWith('security.yml') ? { ...r, conclusion: 'skipped' } : r));
    assert.match(evalGate(skippedSecurity, partialChecks), /^FAIL\tPR workflow security .* finished with completed\/skipped/);

    // 4. All 3 PR workflows + 4 matrix shards + 160 KB check summary (> 128 KiB MAX_ARG_STRLEN) -> PASS
    const hugeSummary = 'x'.repeat(160 * 1024);
    const fullChecks = [
      {
        id: 9501,
        name: 'release-gate',
        status: 'completed',
        conclusion: 'success',
        started_at: '2026-12-25T12:00:00Z',
        output: { title: 'Gate', summary: hugeSummary },
        check_suite: { id: 6000 }
      },
      {
        id: 9502,
        name: 'audit',
        status: 'completed',
        conclusion: 'success',
        started_at: '2026-12-25T12:00:00Z',
        check_suite: { id: 6001 }
      },
      {
        id: 9503,
        name: 'external-links',
        status: 'completed',
        conclusion: 'success',
        started_at: '2026-12-25T12:00:00Z',
        check_suite: { id: 6001 }
      },
      ...[1, 2, 3, 4].map(shard => ({
        id: 9510 + shard,
        name: `build (${shard})`,
        status: 'completed',
        conclusion: 'success',
        started_at: '2026-12-25T12:00:00Z',
        check_suite: { id: 6002 }
      }))
    ];
    assert.equal(evalGate(baseRuns, fullChecks), 'PASS\tall 3 PR workflows started their jobs and passed');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
