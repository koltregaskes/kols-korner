// Reads the database URL only from ROOMS_OS_DATABASE_URL and fails closed if absent.
import { insertAlertEvent, redact, requireDatabaseUrl, writeSummary } from "./insert-alert-event.mjs";

export const SCHEDULED_WORKFLOWS = [
  {
    name: "Refresh routed feed",
    file: "refresh-routed-feed.yml",
    hour: 5,
    minute: 15,
  },
  {
    name: "Routed feed freshness",
    file: "routed-feed-freshness.yml",
    hour: 6,
    minute: 30,
  },
  {
    name: "Publish routed digest",
    file: "publish-routed-digest.yml",
    hour: 6,
    minute: 45,
  },
];

// GitHub often starts these daily crons many hours late. Recent Korner
// schedule runs landed between 11:38 and 17:16 UTC. Twelve hours after the
// cron is the missed-run grace. Thirty-six hours without a schedule run is stale.
export const MISS_GRACE_MS = 12 * 60 * 60 * 1000;
export const STALE_AFTER_MS = 36 * 60 * 60 * 1000;

export function utcCronToday(now, hour, minute) {
  return Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    hour,
    minute,
    0,
    0,
  );
}

// Latest cron whose 12-hour grace has already expired. After UTC midnight,
// today's grace has not expired yet, so this still names yesterday's occurrence.
export function latestDueCron(now, hour, minute) {
  const todayCron = utcCronToday(now, hour, minute);
  if (now.getTime() >= todayCron + MISS_GRACE_MS) {
    return todayCron;
  }
  return todayCron - 24 * 60 * 60 * 1000;
}

export function assessSchedule({ now, hour, minute, lastScheduleRunAt }) {
  const nowMs = now.getTime();
  const cronToday = utcCronToday(now, hour, minute);
  const dueCron = latestDueCron(now, hour, minute);
  const lastMs = lastScheduleRunAt ? new Date(lastScheduleRunAt).getTime() : NaN;
  const startedForDue = Number.isFinite(lastMs) && lastMs >= dueCron;
  const missed = !startedForDue;
  const stale = !Number.isFinite(lastMs) || nowMs - lastMs >= STALE_AFTER_MS;
  return { missed, stale, cronToday, dueCron, startedForDue };
}

export function scheduleEventId(kind, file, occurrence) {
  const day = occurrence.toISOString().slice(0, 10);
  return `${kind}:${file}:${day}`;
}

async function listScheduleRuns({ repository, file, token }) {
  const url = new URL(
    `https://api.github.com/repos/${repository}/actions/workflows/${file}/runs`,
  );
  url.searchParams.set("event", "schedule");
  url.searchParams.set("per_page", "10");
  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "kols-korner-schedule-watchdog",
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub Actions API returned ${response.status} for ${file}`);
  }
  const body = await response.json();
  return Array.isArray(body.workflow_runs) ? body.workflow_runs : [];
}

function latestRunTime(runs) {
  const times = runs
    .map((run) => run.run_started_at || run.created_at)
    .filter(Boolean)
    .map((value) => new Date(value).getTime())
    .filter((value) => Number.isFinite(value));
  if (times.length === 0) return null;
  return new Date(Math.max(...times)).toISOString();
}

async function main() {
  requireDatabaseUrl();
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!repository || !token) {
    writeSummary("NOT DELIVERED: schedule watchdog", [
      "Reason: GITHUB_REPOSITORY or GITHUB_TOKEN is missing.",
    ]);
    process.exit(1);
  }

  const now = process.env.ALERT_NOW ? new Date(process.env.ALERT_NOW) : new Date();
  if (!Number.isFinite(now.getTime())) {
    writeSummary("NOT DELIVERED: schedule watchdog", [
      "Reason: ALERT_NOW is not a valid timestamp.",
    ]);
    process.exit(1);
  }

  const findings = [];
  for (const workflow of SCHEDULED_WORKFLOWS) {
    const runs = await listScheduleRuns({
      repository,
      file: workflow.file,
      token,
    });
    const lastScheduleRunAt = latestRunTime(runs);
    const assessment = assessSchedule({
      now,
      hour: workflow.hour,
      minute: workflow.minute,
      lastScheduleRunAt,
    });
    if (assessment.missed) {
      findings.push({
        workflow,
        eventKind: "schedule_missed",
        lastScheduleRunAt,
        dueCron: assessment.dueCron,
        title: `${workflow.name} schedule missed`,
      });
    }
    if (assessment.stale) {
      findings.push({
        workflow,
        eventKind: "schedule_stale",
        lastScheduleRunAt,
        title: `${workflow.name} schedule stale`,
      });
    }
  }

  if (findings.length === 0) {
    writeSummary("OK: scheduled workflows are within the watch window", [
      `Checked at: ${now.toISOString()}`,
      ...SCHEDULED_WORKFLOWS.map(
        (workflow) =>
          `- ${workflow.name} (${workflow.file}) cron ${String(workflow.hour).padStart(2, "0")}:${String(workflow.minute).padStart(2, "0")} UTC`,
      ),
    ]);
    return;
  }

  const delivered = [];
  for (const finding of findings) {
    const occurrence =
      finding.eventKind === "schedule_missed"
        ? new Date(finding.dueCron)
        : now;
    const sourceEventId = scheduleEventId(
      finding.eventKind,
      finding.workflow.file,
      occurrence,
    );
    const htmlUrl = `https://github.com/${repository}/actions/workflows/${finding.workflow.file}`;
    const summary = [
      `${finding.workflow.name} ${finding.eventKind.replace("_", " ")} in ${repository}.`,
      `Last schedule run: ${finding.lastScheduleRunAt || "none"}.`,
      `Checked at ${now.toISOString()}.`,
      htmlUrl,
    ].join(" ");
    const result = await insertAlertEvent({
      repository,
      sourceEventId,
      eventKind: finding.eventKind,
      title: finding.title,
      summary,
      sourceRefType: "github_actions_schedule",
      sourceUrl: htmlUrl,
      occurredAt: now.toISOString(),
      metadata: {
        repository,
        workflow: finding.workflow.name,
        workflowPath: `.github/workflows/${finding.workflow.file}`,
        lastScheduleRunAt: finding.lastScheduleRunAt,
        cronUtc: `${String(finding.workflow.hour).padStart(2, "0")}:${String(finding.workflow.minute).padStart(2, "0")}`,
        linearIssue: "KOL-6328",
        route: "rooms_os_alert_events",
        producer: "schedule-watchdog",
        issuesEnabled: false,
      },
    });
    delivered.push(
      `${finding.title}: alert ${result.alertId}${result.deduped ? " (deduped)" : ""}`,
    );
  }

  writeSummary("DELIVERED: missed or stale schedule alert", [
    `Checked at: ${now.toISOString()}`,
    ...delivered,
    "",
    "Route: public.rooms_os_alert_events. Reader: public.rooms_os_alert_feed_v.",
  ]);
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith("check-missed-schedules.mjs");
if (invokedDirectly) {
  main().catch((error) => {
    writeSummary("NOT DELIVERED: schedule watchdog", [
      `Reason: ${redact(error)}`,
    ]);
    process.exit(1);
  });
}
