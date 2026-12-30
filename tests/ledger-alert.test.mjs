import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { alertConnectionOptions } from "../.github/scripts/alert-connection-options.mjs";
import {
  MISS_GRACE_MS,
  STALE_AFTER_MS,
  assessSchedule,
  scheduleEventId,
} from "../.github/scripts/check-missed-schedules.mjs";

const recorder = readFileSync(
  new URL("../.github/scripts/record-workflow-alert.mjs", import.meta.url),
  "utf8",
);
const insert = readFileSync(
  new URL("../.github/scripts/insert-alert-event.mjs", import.meta.url),
  "utf8",
);
const watchdog = readFileSync(
  new URL("../.github/scripts/check-missed-schedules.mjs", import.meta.url),
  "utf8",
);
const failureWorkflow = readFileSync(
  new URL("../.github/workflows/workflow-failure-alert.yml", import.meta.url),
  "utf8",
);
const watchdogWorkflow = readFileSync(
  new URL("../.github/workflows/schedule-watchdog.yml", import.meta.url),
  "utf8",
);

test("connection URL cannot replace verified TLS or read certificate files", () => {
  for (const suffix of [
    "",
    "?sslmode=disable",
    "?sslmode=no-verify",
    "?sslmode=require",
    "?ssl=false",
    "?sslmode=prefer&uselibpqcompat=true",
    "?sslcert=x&sslkey=y&sslrootcert=z",
    "?SSLMODE=disable&sslmode=require&application_name=alert",
  ]) {
    const options = alertConnectionOptions(
      `postgres://fake:fixture@db.invalid/fixture${suffix}`,
    );
    assert.equal(options.ssl.rejectUnauthorized, true);
    const parsed = new URL(options.connectionString);
    assert.ok(
      [...parsed.searchParams.keys()].every((key) => !/^(ssl|uselibpqcompat)/i.test(key)),
    );
    assert.equal(parsed.hostname, "db.invalid");
    if (suffix.includes("application_name")) {
      assert.equal(parsed.searchParams.get("application_name"), "alert");
    }
  }
});

test("alert scripts never disable certificate verification", () => {
  for (const source of [recorder, insert, watchdog, failureWorkflow, watchdogWorkflow]) {
    assert.equal(source.includes("rejectUnauthorized: false"), false);
    assert.equal(source.includes("rejectUnauthorized:false"), false);
  }
  assert.match(insert, /ROOMS_OS_DATABASE_URL/);
  assert.match(recorder, /ROOMS_OS_DATABASE_URL/);
  assert.match(watchdog, /requireDatabaseUrl/);
});

test("failure alert concurrency cannot cancel another run's pending delivery", () => {
  assert.match(
    failureWorkflow,
    /group: workflow-failure-alert-\$\{\{\s*github\.event\.workflow_run\.id\s*\}\}/,
  );
  assert.equal(
    /^concurrency:\n  group: workflow-failure-alert\n/m.test(failureWorkflow),
    false,
  );
  assert.match(failureWorkflow, /cancel-in-progress: false/);
});

test("failure alert watches current main workflows including digest and freshness", () => {
  for (const name of [
    "Daily News Digest (Manual Build Check)",
    "Build and deploy Pages (Obsidian markdown)",
    "Publish routed digest",
    "Refresh routed feed",
    "Release gate (pre-promotion preview check)",
    "Routed feed freshness",
    "Security launch checks",
    "Validate",
    "alert-selftest",
  ]) {
    assert.equal(failureWorkflow.includes(`- "${name}"`), true);
  }
  assert.equal(failureWorkflow.includes("Workflow failure alert"), true);
  assert.equal(
    /workflows:[\s\S]*Workflow failure alert/.test(failureWorkflow),
    false,
  );
  assert.match(failureWorkflow, /actions\/checkout@v6/);
  assert.match(failureWorkflow, /node-version: "24.22.1"/);
});

test("watchdog covers the three scheduled Korner workflows", () => {
  assert.match(watchdog, /publish-routed-digest\.yml/);
  assert.match(watchdog, /routed-feed-freshness\.yml/);
  assert.match(watchdog, /refresh-routed-feed\.yml/);
  assert.match(watchdogWorkflow, /actions: read/);
  assert.match(watchdogWorkflow, /cron: "20 \* \* \* \*"/);
});

test("a late GitHub start inside the grace window is not missed", () => {
  const now = new Date("2026-12-30T16:00:00.000Z");
  const assessment = assessSchedule({
    now,
    hour: 6,
    minute: 45,
    lastScheduleRunAt: "2026-12-29T15:28:14.000Z",
  });
  assert.equal(assessment.missed, false);
  assert.equal(assessment.stale, false);
  assert.ok(now.getTime() < Date.UTC(2026, 11, 30, 6, 45) + MISS_GRACE_MS);
});

test("no schedule run after cron plus grace is missed", () => {
  const now = new Date("2026-12-30T19:00:00.000Z");
  const assessment = assessSchedule({
    now,
    hour: 6,
    minute: 45,
    lastScheduleRunAt: "2026-12-29T15:28:14.000Z",
  });
  assert.equal(assessment.missed, true);
  assert.equal(assessment.stale, false);
});

test("a schedule run today clears the missed flag", () => {
  const assessment = assessSchedule({
    now: new Date("2026-12-30T19:00:00.000Z"),
    hour: 6,
    minute: 45,
    lastScheduleRunAt: "2026-12-30T15:28:14.000Z",
  });
  assert.equal(assessment.missed, false);
  assert.equal(assessment.stale, false);
});

test("an overdue schedule stays missed after UTC midnight", () => {
  const last = "2026-12-29T15:28:14.000Z";
  const beforeMidnight = assessSchedule({
    now: new Date("2026-12-30T23:20:00.000Z"),
    hour: 6,
    minute: 45,
    lastScheduleRunAt: last,
  });
  const afterMidnight = assessSchedule({
    now: new Date("2026-12-31T00:20:00.000Z"),
    hour: 6,
    minute: 45,
    lastScheduleRunAt: last,
  });
  assert.equal(beforeMidnight.missed, true);
  assert.equal(afterMidnight.missed, true);
  assert.equal(afterMidnight.stale, false);
  assert.equal(
    scheduleEventId(
      "schedule_missed",
      "publish-routed-digest.yml",
      new Date(afterMidnight.dueCron),
    ),
    "schedule_missed:publish-routed-digest.yml:2026-12-30",
  );
});

test("no schedule run for 36 hours is stale", () => {
  const now = new Date("2026-12-31T04:00:00.000Z");
  const last = "2026-12-29T15:28:14.000Z";
  const assessment = assessSchedule({
    now,
    hour: 6,
    minute: 45,
    lastScheduleRunAt: last,
  });
  assert.equal(assessment.stale, true);
  assert.ok(now.getTime() - new Date(last).getTime() >= STALE_AFTER_MS);
});

test("schedule event ids stay unique per workflow, kind and UTC day", () => {
  const now = new Date("2026-12-30T19:00:00.000Z");
  assert.equal(
    scheduleEventId("schedule_missed", "publish-routed-digest.yml", now),
    "schedule_missed:publish-routed-digest.yml:2026-12-30",
  );
});
