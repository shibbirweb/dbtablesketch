//! The daily update check (SV-08.4) over a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set), with the recording release source and a timer that
//! moves the fixed clock on instead of sleeping, so three days pass in a moment and no test reaches
//! GitHub.

mod common;

use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use axum::extract::FromRef;
use dbtablesketch_server::features::auth::clock::Clock;
use dbtablesketch_server::features::update_check::daily_check::{CheckTimer, run_daily_checks};
use dbtablesketch_server::features::update_check::service::{UpdateCheckService, UpdateCheckState};
use dbtablesketch_server::features::update_check::source::ReleaseSourceProblem;
use dbtablesketch_server::state::AppState;
use tokio::sync::Notify;

use common::{
    FixedClock, RecordingReleaseSource, TestDatabase, published_release, stable_build,
    test_database,
};

/// One hour, the unit of a run's length.
const ONE_HOUR: Duration = Duration::from_secs(60 * 60);

/// A timer that moves the fixed clock on by each wait's length and returns at once, until the run's
/// length is spent: then it tells the test the run is over and never returns.
struct ClockAdvancingTimer {
    clock: Arc<FixedClock>,
    hours_left: Mutex<u32>,
    finished: Notify,
}

impl ClockAdvancingTimer {
    fn new(clock: Arc<FixedClock>, run_hours: u32) -> Self {
        Self {
            clock,
            hours_left: Mutex::new(run_hours),
            finished: Notify::new(),
        }
    }
}

#[async_trait]
impl CheckTimer for ClockAdvancingTimer {
    async fn wait(&self, length: Duration) {
        self.clock.set(self.clock.now() + length);
        let length_in_hours = u32::try_from(length.as_secs() / ONE_HOUR.as_secs())
            .expect("a beat is a few hours at most");
        let is_run_over = {
            let mut hours_left = self
                .hours_left
                .lock()
                .expect("the hours lock is not poisoned");
            *hours_left = hours_left.saturating_sub(length_in_hours);
            *hours_left == 0
        };
        if is_run_over {
            self.finished.notify_one();
            std::future::pending::<()>().await;
        }
    }
}

/// A stable `0.2.0` server over a fresh app database, with the recording release source and the
/// update check's state kept across runs.
struct DailyCheckServer {
    database: TestDatabase,
    clock: Arc<FixedClock>,
    release_source: Arc<RecordingReleaseSource>,
    update_check: Arc<UpdateCheckState>,
}

impl DailyCheckServer {
    async fn start(test_name: &str, release_source: RecordingReleaseSource) -> Self {
        Self {
            database: test_database(&format!("update-check-daily-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            release_source: Arc::new(release_source),
            update_check: Arc::new(UpdateCheckState::default()),
        }
    }

    /// A server whose release source lists `v0.2.1`.
    async fn start_with_a_release(test_name: &str) -> Self {
        Self::start(
            test_name,
            RecordingReleaseSource::answering(Ok(vec![published_release("v0.2.1")])),
        )
        .await
    }

    fn state(&self) -> AppState {
        AppState {
            clock: self.clock.clone(),
            release_source: self.release_source.clone(),
            running_build: stable_build("0.2.0"),
            update_check: self.update_check.clone(),
            ..self.database.state()
        }
    }

    /// Stores the update check mode through the instance settings port, as the admin's save does.
    async fn set_mode(&self, mode: &str) {
        self.state()
            .instance_settings
            .save(
                vec![("update_check".to_owned(), format!("\"{mode}\""))],
                self.clock.now(),
            )
            .await
            .expect("the mode is saved");
    }

    /// Runs the daily check task from the clock's time until `run_hours` have passed on it, then
    /// stops the task.
    async fn run_daily_checks_for(&self, run_hours: u32) {
        let timer = Arc::new(ClockAdvancingTimer::new(self.clock.clone(), run_hours));
        let daily_checks = tokio::spawn(run_daily_checks(
            UpdateCheckService::from_ref(&self.state()),
            timer.clone(),
        ));
        timer.finished.notified().await;
        daily_checks.abort();
    }

    fn request_count(&self) -> usize {
        self.release_source.request_count()
    }
}

// AC: SV-08.4
#[tokio::test]
async fn sv_08_4_the_daily_check_asks_once_a_day() {
    let server = DailyCheckServer::start_with_a_release("once-a-day").await;
    server.set_mode("daily").await;

    server.run_daily_checks_for(72).await;

    assert_eq!(
        server.request_count(),
        3,
        "three days give a request at 0, 24 and 48 hours"
    );
}

// AC: SV-08.4
#[tokio::test]
async fn sv_08_4_the_daily_check_never_asks_in_off_or_manual_mode() {
    for mode in ["off", "manual"] {
        let server = DailyCheckServer::start_with_a_release(&format!("never-{mode}")).await;
        server.set_mode(mode).await;

        server.run_daily_checks_for(72).await;

        assert_eq!(server.request_count(), 0, "no request in {mode} mode");
    }
}

// AC: SV-08.4
#[tokio::test]
async fn sv_08_4_a_failure_waits_a_day_before_the_next_daily_request() {
    let server = DailyCheckServer::start(
        "failure",
        RecordingReleaseSource::answering_in_order(vec![
            Err(ReleaseSourceProblem::Unreachable),
            Ok(vec![published_release("v0.2.1")]),
        ]),
    )
    .await;
    server.set_mode("daily").await;

    server.run_daily_checks_for(30).await;

    assert_eq!(
        server.request_count(),
        2,
        "a request at 0 hours that fails and the next one at 24 hours"
    );
}

// AC: SV-08.4
#[tokio::test]
async fn sv_08_4_turning_the_mode_off_stops_the_daily_check() {
    let server = DailyCheckServer::start_with_a_release("turned-off").await;
    server.set_mode("daily").await;
    server.run_daily_checks_for(24).await;
    assert_eq!(server.request_count(), 1, "one request in the first day");

    server.set_mode("off").await;
    server.run_daily_checks_for(72).await;

    assert_eq!(
        server.request_count(),
        1,
        "no request in the three days after the mode is off"
    );
}
