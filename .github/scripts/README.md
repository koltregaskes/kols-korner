# Rooms OS ledger alerts

These scripts write failed workflows and missed or stale schedules to the existing table `public.rooms_os_alert_events`.

- Database URL comes only from the repository secret name `ROOMS_OS_DATABASE_URL`.
- If that secret is absent, the job fails closed and writes `NOT DELIVERED`.
- TLS uses the platform trust store with `rejectUnauthorized: true`. Connection-string SSL overrides are stripped first.
- GitHub Issues stay disabled. These scripts do not open or comment on an Issue.

`workflow-failure-alert.yml` records a watched workflow that finished `failure` or `timed_out`.

`workflow-failure-alert.yml` keys concurrency by the originating workflow run id, so one failure cannot cancel another pending alert.

`schedule-watchdog.yml` records a missed or stale run of:

- Refresh routed feed (`15 5 * * *`)
- Routed feed freshness (`30 6 * * *`)
- Publish routed digest (`45 6 * * *`)

Neither workflow is live until it is on `main`. This folder does not create the repository secret.
