import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scriptPath = path.join(root, 'scripts/publish-via-gate.sh');

function readScript() {
  return fs.readFileSync(scriptPath, 'utf8');
}

function extractBetween(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker);
  assert.ok(start >= 0 && end > start, `Missing markers ${startMarker.trim()} .. ${endMarker.trim()}`);
  return text.slice(start + startMarker.length, end);
}

const REPO = 'koltregaskes/kols-korner';
const BRANCH = 'bot/publish-refresh-routed-feed';
const HEAD_SHA = '0d03ec96addb30dfdf175e7b0f1dc8bac96da548';
const PR_NUM = 101;

const EXPECTED_WORKFLOW_JOBS = [
  { path: '.github/workflows/release-gate.yml', required_jobs: ['release-gate'] },
  { path: '.github/workflows/security.yml', required_jobs: ['audit', 'external-links'] },
  { path: '.github/workflows/validate.yml', required_jobs: ['build (1)', 'build (2)', 'build (3)', 'build (4)'] }
];

function runDiscovery(extraEnv = {}) {
  const pyCode = extractBetween(readScript(), '# BEGIN_DISCOVER_PY\n', '# END_DISCOVER_PY');
  return spawnSync('python3', ['-c', pyCode], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...extraEnv }
  });
}

function makeGateHarness(tmpDir, extraDiscoverEnv = {}) {
  const disc = runDiscovery(extraDiscoverEnv);
  assert.equal(disc.status, 0, `Discovery failed: ${disc.stderr}`);
  const expectedObj = JSON.parse(disc.stdout.trim());
  const jqFilter = extractBetween(readScript(), '# BEGIN_GATE_JQ\n', '# END_GATE_JQ');

  return ({ runs, checks, statuses = [] }) => {
    const expFile = path.join(tmpDir, 'expected.json');
    const runsFile = path.join(tmpDir, 'runs.json');
    const checksFile = path.join(tmpDir, 'checks.json');
    const statusesFile = path.join(tmpDir, 'statuses.json');
    fs.writeFileSync(expFile, JSON.stringify(expectedObj));
    fs.writeFileSync(runsFile, JSON.stringify({ workflow_runs: runs }));
    fs.writeFileSync(checksFile, JSON.stringify({ check_runs: checks }));
    fs.writeFileSync(statusesFile, JSON.stringify({ statuses }));
    return execFileSync(
      'jq',
      [
        '-rn',
        '--arg', 'head_sha', HEAD_SHA,
        '--arg', 'repo', REPO,
        '--arg', 'branch', BRANCH,
        '--arg', 'base', 'main',
        '--arg', 'pr_num', String(PR_NUM),
        '--slurpfile', 'expected', expFile,
        '--slurpfile', 'runs', runsFile,
        '--slurpfile', 'checks', checksFile,
        '--slurpfile', 'statuses', statusesFile,
        jqFilter
      ],
      { encoding: 'utf8' }
    ).trim();
  };
}

function buildPassingFixture() {
  const runs = EXPECTED_WORKFLOW_JOBS.map((spec, idx) => ({
    id: 2000 + idx,
    workflow_id: 300 + idx,
    name: path.basename(spec.path, '.yml'),
    path: spec.path,
    event: 'pull_request',
    status: 'completed',
    conclusion: 'success',
    head_sha: HEAD_SHA,
    head_branch: BRANCH,
    repository: { full_name: REPO },
    head_repository: { full_name: REPO },
    pull_requests: [
      {
        number: PR_NUM,
        base: { ref: 'main', repo: { full_name: REPO, url: `https://api.github.com/repos/${REPO}` } },
        head: { ref: BRANCH, sha: HEAD_SHA, repo: { full_name: REPO, url: `https://api.github.com/repos/${REPO}` } }
      }
    ],
    check_suite_id: 6000 + idx,
    html_url: `https://example.test/runs/${2000 + idx}`
  }));

  const checks = [];
  let cid = 9500;
  for (let i = 0; i < EXPECTED_WORKFLOW_JOBS.length; i += 1) {
    for (const jobName of EXPECTED_WORKFLOW_JOBS[i].required_jobs) {
      checks.push({
        id: cid++,
        name: jobName,
        status: 'completed',
        conclusion: 'success',
        started_at: '2026-12-25T12:00:00Z',
        app: { slug: 'github-actions' },
        check_suite: { id: 6000 + i }
      });
    }
  }
  return { runs, checks };
}

test('(1) mandatory workflow jobs and all 4 matrix shards must exist and conclude success; skipped or neutral jobs fail unless explicitly named', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-gate-t1-'));
  try {
    const evalGate = makeGateHarness(tmpDir);
    const { runs, checks } = buildPassingFixture();

    // Baseline all-7-jobs success passes
    assert.match(evalGate({ runs, checks }), /^PASS\t/);

    // Only job in an expected workflow ending skipped -> MUST FAIL
    const skippedOnlyJob = checks.map(c => (c.name === 'release-gate' ? { ...c, conclusion: 'skipped' } : c));
    assert.match(evalGate({ runs, checks: skippedOnlyJob }), /^FAIL\t.*release-gate.*skipped/i);

    // Non-release-gate mandatory job ending skipped -> MUST FAIL
    const skippedAudit = checks.map(c => (c.name === 'audit' ? { ...c, conclusion: 'skipped' } : c));
    assert.match(evalGate({ runs, checks: skippedAudit }), /^FAIL\t.*audit.*skipped/i);

    // Only job in a workflow / matrix shard ending neutral -> MUST FAIL
    const neutralShard = checks.map(c => (c.name === 'build (3)' ? { ...c, conclusion: 'neutral' } : c));
    assert.match(evalGate({ runs, checks: neutralShard }), /^FAIL\t.*build \(3\).*neutral/i);

    // Reviewer H01 counterexample: missing external-links and build (2..4) while workflows report success -> MUST FAIL
    const missingMatrixShards = checks.filter(c => ['release-gate', 'audit', 'build (1)'].includes(c.name));
    assert.match(evalGate({ runs, checks: missingMatrixShards }), /^FAIL\t.*(external-links|build \(2\))/);

    // Explicitly named workflow job in GATE_ALLOWED_SKIP_WORKFLOW_JOBS may conclude skipped, but never neutral
    const evalWithAllow = makeGateHarness(tmpDir, {
      GATE_ALLOWED_SKIP_WORKFLOW_JOBS: '.github/workflows/security.yml#external-links'
    });
    const extSkipped = checks.map(c => (c.name === 'external-links' ? { ...c, conclusion: 'skipped' } : c));
    assert.match(evalWithAllow({ runs, checks: extSkipped }), /^PASS\t/);
    const extNeutral = checks.map(c => (c.name === 'external-links' ? { ...c, conclusion: 'neutral' } : c));
    assert.match(evalWithAllow({ runs, checks: extNeutral }), /^FAIL\t.*external-links.*neutral/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('(2) every check-run and commit status on HEAD outside chosen workflow suites is evaluated', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-gate-t2-'));
  try {
    const evalGate = makeGateHarness(tmpDir);
    const { runs, checks } = buildPassingFixture();

    // Failed external check-run outside workflow suites -> MUST FAIL
    assert.match(
      evalGate({
        runs,
        checks: [
          ...checks,
          { id: 9901, name: 'external-link-audit', status: 'completed', conclusion: 'failure', app: { slug: 'third-party-ci' }, check_suite: { id: 99999 } }
        ]
      }),
      /^FAIL\t.*external-link-audit/
    );

    // Still-running external check-run outside workflow suites -> MUST BE PENDING
    assert.match(
      evalGate({
        runs,
        checks: [
          ...checks,
          { id: 9902, name: 'pages-preview', status: 'in_progress', conclusion: null, app: { slug: 'third-party-ci' }, check_suite: { id: 99998 } }
        ]
      }),
      /^PENDING\t.*pages-preview/
    );

    // Unallowlisted external check-run concluding skipped -> MUST FAIL
    assert.match(
      evalGate({
        runs,
        checks: [
          ...checks,
          { id: 9903, name: 'unlisted-bot', status: 'completed', conclusion: 'skipped', app: { slug: 'other-app' }, check_suite: { id: 99997 } }
        ]
      }),
      /^FAIL\t.*unlisted-bot/
    );

    // Explicitly named external check CodeRabbit (app.slug == coderabbitai) concluding skipped -> PASS; spoofed app or in_progress -> rejected
    assert.match(
      evalGate({
        runs,
        checks: [
          ...checks,
          { id: 9904, name: 'CodeRabbit', status: 'completed', conclusion: 'skipped', app: { slug: 'coderabbitai' }, check_suite: { id: 99996 } }
        ]
      }),
      /^PASS\t/
    );
    assert.match(
      evalGate({
        runs,
        checks: [
          ...checks,
          { id: 9905, name: 'CodeRabbit', status: 'completed', conclusion: 'skipped', app: { slug: 'github-actions' }, check_suite: { id: 99995 } }
        ]
      }),
      /^FAIL\t.*CodeRabbit/
    );
    assert.match(
      evalGate({
        runs,
        checks: [
          ...checks,
          { id: 9906, name: 'CodeRabbit', status: 'in_progress', conclusion: null, app: { slug: 'coderabbitai' }, check_suite: { id: 99996 } }
        ]
      }),
      /^PENDING\t.*CodeRabbit/
    );

    // Commit statuses on HEAD: failure/error -> FAIL, pending -> PENDING, superseded pending->success + 160 KB check summary -> PASS
    assert.match(
      evalGate({
        runs,
        checks,
        statuses: [{ id: 10, context: 'ci/commit-status', state: 'error' }]
      }),
      /^FAIL\t.*ci\/commit-status/
    );
    assert.match(
      evalGate({
        runs,
        checks,
        statuses: [{ id: 11, context: 'ci/commit-status', state: 'pending' }]
      }),
      /^PENDING\t.*ci\/commit-status/
    );

    const hugeSummary = 'x'.repeat(160 * 1024);
    const hugeChecks = checks.map(c => (c.name === 'release-gate' ? { ...c, output: { title: 'Gate', summary: hugeSummary } } : c));
    assert.match(
      evalGate({
        runs,
        checks: hugeChecks,
        statuses: [
          { id: 11, context: 'ci/commit-status', state: 'pending' },
          { id: 12, context: 'ci/commit-status', state: 'success' }
        ]
      }),
      /^PASS\t/
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('(3) changed remote PR head is never adopted, behind updates use local rebase + force-with-lease, and pre-merge read fails closed', () => {
  const scriptText = readScript();
  assert.equal(scriptText.includes('EXPECTED_SHA="${CURRENT_SHA}"'), false, 'Must never adopt unverified CURRENT_SHA');
  assert.equal(scriptText.includes('EXPECTED_SHA="${HEAD_SHA}"'), false, 'Must never adopt unverified remote HEAD_SHA');
  assert.equal(scriptText.includes('pulls/${PR}/update-branch'), false, 'Must rebase locally rather than creating unverified remote update-branch commits');
  assert.equal(scriptText.includes('STATE="unknown"'), false, 'Pre-merge PR fetch failure must not fall through as STATE="unknown"');
  assert.equal(scriptText.includes('--argjson'), false);
  assert.equal(scriptText.includes('declare -A'), false);
  assert.match(scriptText, /--force-with-lease=/);
  assert.match(scriptText, /-f "sha=\$\{EXPECTED_SHA\}"/);

  for (const wfPath of [
    '.github/workflows/refresh-routed-feed.yml',
    '.github/workflows/publish-routed-digest.yml'
  ]) {
    const wf = fs.readFileSync(path.join(root, wfPath), 'utf8');
    const match = wf.match(/timeout-minutes:\s*(\d+)/);
    assert.ok(!match || Number(match[1]) >= 40, `${wfPath} must not cap job timeout below 40 minutes`);
  }
});

test('(4) workflow discovery fails closed on broken/unreadable files and evaluates matrix shards plus path, branch, and type filters', () => {
  const scriptText = readScript();
  assert.equal(scriptText.includes('printf \'[".github/workflows/release-gate.yml"]\\n\''), false, 'Must not fail open to release-gate-only fallback');

  // Exact real repository inventory including all 4 matrix shards and 2 security jobs
  const realDisc = runDiscovery();
  assert.equal(realDisc.status, 0, realDisc.stderr);
  const parsedReal = JSON.parse(realDisc.stdout.trim());
  assert.deepEqual(parsedReal.workflows, EXPECTED_WORKFLOW_JOBS);
  const stdlibReal = runDiscovery({ GATE_FORCE_STDLIB_YAML: '1' });
  assert.equal(stdlibReal.status, 0, stdlibReal.stderr);
  assert.deepEqual(JSON.parse(stdlibReal.stdout.trim()), parsedReal);
  assert.deepEqual(parsedReal.allowed_skip_workflow_jobs, []);
  assert.deepEqual(parsedReal.allowed_skip_external_checks, [{ app: 'coderabbitai', name: 'CodeRabbit' }]);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-disc-t4-'));
  try {
    const wfDir = path.join(tmpDir, 'workflows');
    fs.mkdirSync(wfDir, { recursive: true });
    fs.copyFileSync(path.join(root, '.github/workflows/release-gate.yml'), path.join(wfDir, 'release-gate.yml'));

    // Path-filtered workflow: included when changed file matches, excluded when changed file does not match
    fs.writeFileSync(
      path.join(wfDir, 'feed-contract.yml'),
      [
        'name: Feed contract',
        'on:',
        '  pull_request:',
        '    branches: [main]',
        '    paths:',
        '      - "news-digests/**"',
        'jobs:',
        '  verify-feed:',
        '    runs-on: ubuntu-latest',
        '    steps:',
        '      - run: echo ok'
      ].join('\n')
    );

    const changedMatch = path.join(tmpDir, 'changed-match.txt');
    fs.writeFileSync(changedMatch, 'news-digests/news-feed-latest.json\n');
    const matchRes = runDiscovery({
      GATE_WF_DIR: wfDir,
      GATE_CHANGED_FILES_FILE: changedMatch,
      GATE_BASE_BRANCH: 'main',
      GATE_PR_EVENT_TYPE: 'synchronize'
    });
    assert.equal(matchRes.status, 0, matchRes.stderr);
    assert.deepEqual(
      JSON.parse(matchRes.stdout.trim()).workflows.map(w => w.path),
      ['.github/workflows/feed-contract.yml', '.github/workflows/release-gate.yml']
    );

    const changedNonMatch = path.join(tmpDir, 'changed-nonmatch.txt');
    fs.writeFileSync(changedNonMatch, 'docs/notes.md\n');
    const nonMatchRes = runDiscovery({
      GATE_WF_DIR: wfDir,
      GATE_CHANGED_FILES_FILE: changedNonMatch,
      GATE_BASE_BRANCH: 'main',
      GATE_PR_EVENT_TYPE: 'synchronize'
    });
    assert.equal(nonMatchRes.status, 0, nonMatchRes.stderr);
    assert.deepEqual(
      JSON.parse(nonMatchRes.stdout.trim()).workflows.map(w => w.path),
      ['.github/workflows/release-gate.yml']
    );

    // Malformed YAML workflow -> MUST fail closed (non-zero exit), never silently omitted
    fs.writeFileSync(path.join(wfDir, 'malformed.yml'), 'on: [pull_request\njobs: :\n');
    const badYamlRes = runDiscovery({ GATE_WF_DIR: wfDir, GATE_CHANGED_FILES_FILE: changedMatch });
    assert.notEqual(badYamlRes.status, 0, 'Malformed YAML workflow must fail closed');
    const badYamlStdlib = runDiscovery({ GATE_WF_DIR: wfDir, GATE_CHANGED_FILES_FILE: changedMatch, GATE_FORCE_STDLIB_YAML: '1' });
    assert.notEqual(badYamlStdlib.status, 0, 'Malformed YAML workflow must fail closed without PyYAML');
    fs.unlinkSync(path.join(wfDir, 'malformed.yml'));

    // Undecodable / unreadable workflow -> MUST fail closed (non-zero exit)
    fs.writeFileSync(path.join(wfDir, 'corrupt.yml'), Buffer.from([0xff, 0xfe, 0x00, 0x81]));
    const corruptRes = runDiscovery({ GATE_WF_DIR: wfDir, GATE_CHANGED_FILES_FILE: changedMatch });
    assert.notEqual(corruptRes.status, 0, 'Unreadable/corrupt workflow must fail closed');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('(5) open PR reuse validates base is main and approval selector binds PR, repo, branch, SHA, and trusted workflows', () => {
  const scriptText = readScript();
  const selectPrJq = extractBetween(scriptText, '# BEGIN_SELECT_PR_JQ\n', '# END_SELECT_PR_JQ');
  const approveJq = extractBetween(scriptText, '# BEGIN_APPROVE_FILTER_JQ\n', '# END_APPROVE_FILTER_JQ');

  const evalSelectPr = pulls =>
    execFileSync(
      'jq',
      ['-r', '--arg', 'repo', REPO, '--arg', 'branch', BRANCH, '--arg', 'base', 'main', selectPrJq],
      { input: JSON.stringify(pulls), encoding: 'utf8' }
    ).trim();

  // Open PR targeting non-main base -> FAIL
  assert.match(
    evalSelectPr([
      {
        number: 84,
        draft: false,
        base: { ref: 'codex/kk-routed-reliability', repo: { full_name: REPO } },
        head: { ref: BRANCH, sha: HEAD_SHA, repo: { full_name: REPO } }
      }
    ]),
    /^FAIL\t.*codex\/kk-routed-reliability/
  );

  // Open draft PR -> FAIL
  assert.match(
    evalSelectPr([
      {
        number: 85,
        draft: true,
        base: { ref: 'main', repo: { full_name: REPO } },
        head: { ref: BRANCH, sha: HEAD_SHA, repo: { full_name: REPO } }
      }
    ]),
    /^FAIL\t.*draft/i
  );

  // Valid open PR targeting main -> REUSE with number and current head SHA
  assert.equal(
    evalSelectPr([
      {
        number: 101,
        draft: false,
        base: { ref: 'main', repo: { full_name: REPO } },
        head: { ref: BRANCH, sha: HEAD_SHA, repo: { full_name: REPO } }
      }
    ]),
    `REUSE\t101\t${HEAD_SHA}`
  );

  // Empty open PR list -> CREATE
  assert.equal(evalSelectPr([]), 'CREATE');

  // Approval selector verification
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kk-approve-t5-'));
  try {
    const disc = runDiscovery();
    const expFile = path.join(tmpDir, 'expected.json');
    const runsFile = path.join(tmpDir, 'runs.json');
    fs.writeFileSync(expFile, disc.stdout.trim());

    const evalApprove = runs => {
      fs.writeFileSync(runsFile, JSON.stringify({ workflow_runs: runs }));
      return execFileSync(
        'jq',
        [
          '-rn',
          '--arg', 'head_sha', HEAD_SHA,
          '--arg', 'repo', REPO,
          '--arg', 'branch', BRANCH,
          '--arg', 'base', 'main',
          '--arg', 'pr_num', String(PR_NUM),
          '--slurpfile', 'expected', expFile,
          '--slurpfile', 'runs', runsFile,
          approveJq
        ],
        { encoding: 'utf8' }
      ).trim();
    };

    // Foreign PR sharing same commit SHA is ignored (never approved)
    const foreignRun = {
      id: 8001,
      workflow_id: 301,
      path: '.github/workflows/validate.yml',
      event: 'pull_request',
      status: 'action_required',
      conclusion: 'action_required',
      head_sha: HEAD_SHA,
      head_branch: 'other-branch',
      repository: { full_name: REPO },
      head_repository: { full_name: REPO },
      pull_requests: [
        {
          number: 999,
          base: { ref: 'main', repo: { url: `https://api.github.com/repos/${REPO}` } },
          head: { ref: 'other-branch', sha: HEAD_SHA, repo: { url: `https://api.github.com/repos/${REPO}` } }
        }
      ]
    };
    assert.equal(evalApprove([foreignRun]), '');

    // Untrusted new workflow on our PR in action_required -> UNTRUSTED (aborts without approving)
    const untrustedRun = {
      ...foreignRun,
      id: 8002,
      path: '.github/workflows/untrusted.yml',
      head_branch: BRANCH,
      pull_requests: [
        {
          number: PR_NUM,
          base: { ref: 'main', repo: { url: `https://api.github.com/repos/${REPO}` } },
          head: { ref: BRANCH, sha: HEAD_SHA, repo: { url: `https://api.github.com/repos/${REPO}` } }
        }
      ]
    };
    assert.match(evalApprove([untrustedRun]), /^UNTRUSTED\t8002\t/);

    // Trusted expected workflow bound to exact PR, base=main, branch, repo, and SHA -> APPROVE
    const trustedRun = {
      ...untrustedRun,
      id: 8003,
      path: '.github/workflows/validate.yml'
    };
    assert.equal(evalApprove([trustedRun]), 'APPROVE\t8003\t.github/workflows/validate.yml');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
