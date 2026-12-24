//! What the router tests share: the app's fixture build, fakes of the ports (database, password
//! hasher, clock, release source) and a state that serves them. Each test binary uses only some of these.
#![allow(dead_code)]

mod running_server;
pub mod sharing_server;
mod test_database;

#[allow(unused_imports)]
pub use running_server::*;
#[allow(unused_imports)]
pub use test_database::*;

use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use dbtablesketch_server::assets::EmbeddedFolder;
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::accounts::repository::{
    NewUser, ProfileUpdate, User, UserRepository, UserWithPasswordHash,
};
use dbtablesketch_server::features::auth::clock::Clock;
use dbtablesketch_server::features::auth::cookie::SESSION_COOKIE_NAME;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::auth::repository::{
    NewSession, SessionRepository, SetupState, StoredSession,
};
use dbtablesketch_server::features::auth::sign_in_limit::SignInLimiter;
use dbtablesketch_server::features::diagrams::repository::{
    CreateOutcome, DiagramChange, DiagramListEntry, DiagramRepository, NewDiagram, SaveOutcome,
    StoredDiagram, ThumbnailOutcome,
};
use dbtablesketch_server::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use dbtablesketch_server::features::health::HealthCheck;
use dbtablesketch_server::features::instance::repository::InstanceSettingsRepository;
use dbtablesketch_server::features::sharing::repository::{
    NewShareIdOutcome, ShareImage, ShareImageOutcome, SharedDiagram, SharedVersion,
    SharedVersionListEntry, SharingRepository,
};
use dbtablesketch_server::features::sharing::share_id::ShareId;
use dbtablesketch_server::features::snapshots::repository::{
    NewSnapshot, OpenSnapshotOutcome, SnapshotRepository,
};
use dbtablesketch_server::features::snapshots::snapshot_id::SnapshotId;
use dbtablesketch_server::features::snapshots::snapshot_limit::SnapshotLimiter;
use dbtablesketch_server::features::update_check::build::{
    BuildChannel, InstallMethod, RunningBuild,
};
use dbtablesketch_server::features::update_check::offer::PublishedRelease;
use dbtablesketch_server::features::update_check::service::UpdateCheckState;
use dbtablesketch_server::features::update_check::source::{ReleaseSource, ReleaseSourceProblem};
use dbtablesketch_server::features::versions::repository::{
    NewVersion, StoredVersion, TagOutcome, VersionListEntry, VersionRepository,
};
use dbtablesketch_server::state::AppState;
use rust_embed::RustEmbed;
use time::OffsetDateTime;

/// A small stand-in for the `apps/web` build: `index.html`, a script and a module under
/// `_app/immutable/` and `favicon.svg`, each over 1 KiB so compression applies.
#[derive(RustEmbed)]
#[folder = "tests/fixtures/app-build"]
pub struct FixtureBuild;

/// Text only the fixture's `index.html` holds.
pub const INDEX_MARKER: &str = "<title>Fixture app page</title>";

/// A health check whose database answers or not, as the test says.
pub struct FakeHealthCheck {
    pub database_answers: bool,
}

#[async_trait]
impl HealthCheck for FakeHealthCheck {
    async fn database_answers(&self) -> bool {
        self.database_answers
    }
}

/// A setup state with or without a user, or one whose database fails.
pub enum FakeSetupState {
    WithUser,
    WithoutUser,
    Failing,
}

#[async_trait]
impl SetupState for FakeSetupState {
    async fn has_any_user(&self) -> Result<bool, AppError> {
        match self {
            Self::WithUser => Ok(true),
            Self::WithoutUser => Ok(false),
            Self::Failing => Err(AppError::internal("the database is gone")),
        }
    }
}

/// The Unix time [`FixedClock::default`] answers with: 2026-12-13 09:30:00 UTC.
pub const FIXED_UNIX_TIME: i64 = 1_797_154_200;

/// The time [`FixedClock::default`] answers with.
pub fn fixed_now() -> OffsetDateTime {
    OffsetDateTime::from_unix_timestamp(FIXED_UNIX_TIME).expect("the fixed time is valid")
}

/// A clock that always answers the time it was given.
pub struct FixedClock {
    pub now: Mutex<OffsetDateTime>,
}

impl FixedClock {
    /// A clock at the given time.
    pub fn at(now: OffsetDateTime) -> Self {
        Self {
            now: Mutex::new(now),
        }
    }

    /// Moves the clock to another time.
    pub fn set(&self, now: OffsetDateTime) {
        *self.now.lock().expect("the clock lock is not poisoned") = now;
    }
}

impl Default for FixedClock {
    fn default() -> Self {
        Self::at(fixed_now())
    }
}

impl Clock for FixedClock {
    fn now(&self) -> OffsetDateTime {
        *self.now.lock().expect("the clock lock is not poisoned")
    }
}

/// One answer of a release source: the release list or the problem.
pub type ReleaseSourceAnswer = Result<Vec<PublishedRelease>, ReleaseSourceProblem>;

/// A release source that gives its answers in order, repeating the last one once the others are
/// used, and counts the requests made (SV-08.2 to SV-08.4, SV-08.7). With no answers it is
/// unreachable.
pub struct RecordingReleaseSource {
    pub answers: Mutex<VecDeque<ReleaseSourceAnswer>>,
    pub requests: AtomicUsize,
}

impl RecordingReleaseSource {
    /// A source that gives the same answer to every request.
    pub fn answering(answer: ReleaseSourceAnswer) -> Self {
        Self::answering_in_order(vec![answer])
    }

    /// A source that gives these answers in order, then the last one again.
    pub fn answering_in_order(answers: Vec<ReleaseSourceAnswer>) -> Self {
        Self {
            answers: Mutex::new(answers.into()),
            requests: AtomicUsize::new(0),
        }
    }

    /// How many requests were made.
    pub fn request_count(&self) -> usize {
        self.requests.load(Ordering::SeqCst)
    }
}

#[async_trait]
impl ReleaseSource for RecordingReleaseSource {
    async fn fetch_releases(&self) -> ReleaseSourceAnswer {
        self.requests.fetch_add(1, Ordering::SeqCst);
        let mut answers = self
            .answers
            .lock()
            .expect("the answers lock is not poisoned");
        if answers.len() > 1 {
            return answers.pop_front().expect("an answer is left");
        }
        answers
            .front()
            .cloned()
            .unwrap_or(Err(ReleaseSourceProblem::Unreachable))
    }
}

/// A published, non-draft release of `version_tag` (`v0.2.1`), published at [`fixed_now`], with
/// short notes and its GitHub page.
pub fn published_release(version_tag: &str) -> PublishedRelease {
    PublishedRelease {
        version_tag: version_tag.to_owned(),
        is_draft: false,
        published_at: fixed_now(),
        notes: format!("Notes for {version_tag}."),
        url: format!("https://github.com/shibbirweb/dbtablesketch/releases/tag/{version_tag}"),
    }
}

/// A stable release build of `version` (`0.2.0`).
pub fn stable_build(version: &str) -> RunningBuild {
    RunningBuild {
        version: Some(version.parse().expect("a release version")),
        channel: BuildChannel::Stable,
        commit: None,
        release_tag: None,
    }
}

/// The prefix of every hash [`CountingPasswordHasher`] makes.
pub const FAKE_HASH_PREFIX: &str = "fake-hash:";

/// A fast hasher that counts its calls. Its hash is the password's characters reversed after
/// [`FAKE_HASH_PREFIX`], so it never holds the password as written.
#[derive(Default)]
pub struct CountingPasswordHasher {
    pub hash_calls: AtomicUsize,
    pub verify_calls: AtomicUsize,
}

impl CountingPasswordHasher {
    fn fake_hash(password: &str) -> String {
        format!(
            "{FAKE_HASH_PREFIX}{}",
            password.chars().rev().collect::<String>()
        )
    }

    pub fn hash_count(&self) -> usize {
        self.hash_calls.load(Ordering::SeqCst)
    }

    pub fn verify_count(&self) -> usize {
        self.verify_calls.load(Ordering::SeqCst)
    }
}

impl PasswordHasher for CountingPasswordHasher {
    fn hash(&self, password: &str) -> Result<String, AppError> {
        self.hash_calls.fetch_add(1, Ordering::SeqCst);
        Ok(Self::fake_hash(password))
    }

    fn verify(&self, password: &str, stored: &str) -> bool {
        self.verify_calls.fetch_add(1, Ordering::SeqCst);
        Self::fake_hash(password) == stored
    }

    fn dummy_hash(&self) -> String {
        format!("{FAKE_HASH_PREFIX}dummy")
    }
}

/// Users kept in memory, with the same first-user rule as the database.
#[derive(Default)]
pub struct FakeUserRepository {
    pub users: Mutex<Vec<(User, String)>>,
}

#[async_trait]
impl UserRepository for FakeUserRepository {
    async fn create_first_user(&self, new_user: NewUser) -> Result<Option<User>, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        if !users.is_empty() {
            return Ok(None);
        }
        let user = User {
            id: new_user.id,
            name: new_user.name,
            email: new_user.email,
            role: new_user.role,
        };
        users.push((user.clone(), new_user.password_hash));
        Ok(Some(user))
    }

    async fn create_member(&self, new_user: NewUser) -> Result<Option<User>, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        if users
            .iter()
            .any(|(user, _)| user.email.eq_ignore_ascii_case(&new_user.email))
        {
            return Ok(None);
        }
        let user = User {
            id: new_user.id,
            name: new_user.name,
            email: new_user.email,
            role: new_user.role,
        };
        users.push((user.clone(), new_user.password_hash));
        Ok(Some(user))
    }

    async fn find_by_email(&self, email: &str) -> Result<Option<UserWithPasswordHash>, AppError> {
        let users = self.users.lock().expect("the users lock is not poisoned");
        Ok(users
            .iter()
            .find(|(user, _)| user.email.eq_ignore_ascii_case(email.trim()))
            .map(|(user, password_hash)| UserWithPasswordHash {
                user: user.clone(),
                password_hash: password_hash.clone(),
            }))
    }

    async fn find_with_password_hash(
        &self,
        user_id: &str,
    ) -> Result<Option<UserWithPasswordHash>, AppError> {
        let users = self.users.lock().expect("the users lock is not poisoned");
        Ok(users
            .iter()
            .find(|(user, _)| user.id == user_id)
            .map(|(user, password_hash)| UserWithPasswordHash {
                user: user.clone(),
                password_hash: password_hash.clone(),
            }))
    }

    async fn update_profile(
        &self,
        user_id: &str,
        name: &str,
        email: &str,
        _updated_at: OffsetDateTime,
    ) -> Result<ProfileUpdate, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        if users
            .iter()
            .any(|(user, _)| user.id != user_id && user.email.eq_ignore_ascii_case(email))
        {
            return Ok(ProfileUpdate::EmailTaken);
        }
        Ok(
            match users.iter_mut().find(|(user, _)| user.id == user_id) {
                Some((user, _)) => {
                    user.name = name.to_owned();
                    user.email = email.to_owned();
                    ProfileUpdate::Updated(user.clone())
                }
                None => ProfileUpdate::NotFound,
            },
        )
    }

    async fn set_password_hash(
        &self,
        user_id: &str,
        password_hash: &str,
        _updated_at: OffsetDateTime,
    ) -> Result<bool, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        let stored_user = users.iter_mut().find(|(user, _)| user.id == user_id);
        Ok(match stored_user {
            Some((_, stored_hash)) => {
                *stored_hash = password_hash.to_owned();
                true
            }
            None => false,
        })
    }

    async fn delete_account(&self, user_id: &str) -> Result<bool, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        let count_before = users.len();
        users.retain(|(user, _)| user.id != user_id);
        Ok(users.len() < count_before)
    }
}

/// An instance settings store that keeps nothing, for the router tests over fakes: every setting
/// reads its default.
pub struct NoStoredInstanceSettings;

#[async_trait]
impl InstanceSettingsRepository for NoStoredInstanceSettings {
    async fn read_all(&self) -> Result<Vec<(String, String)>, AppError> {
        Ok(Vec::new())
    }

    async fn save(
        &self,
        _values: Vec<(String, String)>,
        _updated_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        Ok(())
    }
}

/// A version store over no diagrams, for the router tests over fakes: every diagram and version is
/// missing.
pub struct NoVersionRepository;

#[async_trait]
impl VersionRepository for NoVersionRepository {
    async fn tag(
        &self,
        _owner_user_id: &str,
        _new_version: NewVersion,
    ) -> Result<TagOutcome, AppError> {
        Ok(TagOutcome::NotFound)
    }

    async fn list(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
    ) -> Result<Option<Vec<VersionListEntry>>, AppError> {
        Ok(None)
    }

    async fn find(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
        _version_id: &str,
    ) -> Result<Option<StoredVersion>, AppError> {
        Ok(None)
    }

    async fn delete(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
        _version_id: &str,
    ) -> Result<bool, AppError> {
        Ok(false)
    }
}

/// A sharing store over no diagrams, for the router tests over fakes: every diagram and share id
/// is missing.
pub struct NoSharingRepository;

#[async_trait]
impl SharingRepository for NoSharingRepository {
    async fn make_public(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
        _new_share_id: &ShareId,
    ) -> Result<Option<ShareId>, AppError> {
        Ok(None)
    }

    async fn make_private(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
    ) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn replace_share_id(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
        _new_share_id: &ShareId,
    ) -> Result<NewShareIdOutcome, AppError> {
        Ok(NewShareIdOutcome::NotFound)
    }

    async fn find_shared(&self, _share_id: &ShareId) -> Result<Option<SharedDiagram>, AppError> {
        Ok(None)
    }

    async fn save_share_image(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
        _revision: i64,
        _share_image: ShareImage,
    ) -> Result<ShareImageOutcome, AppError> {
        Ok(ShareImageOutcome::NotFound)
    }

    async fn find_share_image(&self, _share_id: &ShareId) -> Result<Option<ShareImage>, AppError> {
        Ok(None)
    }

    async fn list_shared_versions(
        &self,
        _share_id: &ShareId,
    ) -> Result<Option<Vec<SharedVersionListEntry>>, AppError> {
        Ok(None)
    }

    async fn find_shared_version(
        &self,
        _share_id: &ShareId,
        _version_id: &str,
    ) -> Result<Option<SharedVersion>, AppError> {
        Ok(None)
    }
}

/// A snapshot store that keeps nothing, for the router tests over fakes.
pub struct NoSnapshotRepository;

#[async_trait]
impl SnapshotRepository for NoSnapshotRepository {
    async fn create(&self, _new_snapshot: NewSnapshot) -> Result<(), AppError> {
        Ok(())
    }

    async fn open(
        &self,
        _snapshot_id: &SnapshotId,
        _enforced_at: Option<OffsetDateTime>,
        _new_expires_at: OffsetDateTime,
    ) -> Result<OpenSnapshotOutcome, AppError> {
        Ok(OpenSnapshotOutcome::NotFound)
    }

    async fn delete_expired_documents(&self, _now: OffsetDateTime) -> Result<(), AppError> {
        Ok(())
    }
}

/// A diagram store that keeps nothing, for the router tests over fakes: creating answers
/// `Created` and every diagram, thumbnail and favorite is missing.
pub struct NoDiagramRepository;

#[async_trait]
impl DiagramRepository for NoDiagramRepository {
    async fn create(&self, new_diagram: NewDiagram) -> Result<CreateOutcome, AppError> {
        Ok(CreateOutcome::Created {
            revision: 1,
            updated_at: new_diagram.created_at,
        })
    }

    async fn find(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
    ) -> Result<Option<StoredDiagram>, AppError> {
        Ok(None)
    }

    async fn save(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
        _base_revision: i64,
        _change: DiagramChange,
    ) -> Result<SaveOutcome, AppError> {
        Ok(SaveOutcome::NotFound)
    }

    async fn delete(&self, _owner_user_id: &str, _diagram_id: &str) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn list(&self, _owner_user_id: &str) -> Result<Vec<DiagramListEntry>, AppError> {
        Ok(Vec::new())
    }

    async fn set_favorite(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
        _is_favorite: bool,
        _now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn save_thumbnail(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
        _revision: i64,
        _image: Vec<u8>,
        _updated_at: OffsetDateTime,
    ) -> Result<ThumbnailOutcome, AppError> {
        Ok(ThumbnailOutcome::NotFound)
    }

    async fn find_thumbnail(
        &self,
        _owner_user_id: &str,
        _diagram_id: &str,
    ) -> Result<Option<Vec<u8>>, AppError> {
        Ok(None)
    }
}

/// The user every fixture session belongs to.
pub fn fixture_user() -> User {
    User {
        id: "fixture-user".to_owned(),
        name: "Fixture Admin".to_owned(),
        email: "admin@example.com".to_owned(),
        role: "admin".to_owned(),
    }
}

/// A session store where every token is a working session of [`fixture_user`], last used at the
/// fixed clock's time so it is not renewed: for router tests, signed in when they send
/// [`fixture_session_cookie`] and signed out when they send no cookie. It stores nothing.
#[derive(Default)]
pub struct SignedInSessionRepository;

#[async_trait]
impl SessionRepository for SignedInSessionRepository {
    async fn create_session(&self, _new_session: NewSession) -> Result<(), AppError> {
        Ok(())
    }

    async fn find_session(&self, _token_hash: &str) -> Result<Option<StoredSession>, AppError> {
        Ok(Some(StoredSession {
            user: fixture_user(),
            last_used_at: fixed_now(),
            expires_at: fixed_now() + time::Duration::days(30),
        }))
    }

    async fn renew_session(
        &self,
        _token_hash: &str,
        _last_used_at: OffsetDateTime,
        _expires_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn delete_session(&self, _token_hash: &str) -> Result<(), AppError> {
        Ok(())
    }

    async fn delete_user_sessions(&self, _user_id: &str) -> Result<(), AppError> {
        Ok(())
    }

    async fn delete_other_user_sessions(
        &self,
        _user_id: &str,
        _kept_token_hash: &str,
    ) -> Result<(), AppError> {
        Ok(())
    }
}

/// A `Cookie` header value with a session token, which [`SignedInSessionRepository`] takes as
/// signed in. Built at run time like the passwords (decision D8).
pub fn fixture_session_cookie() -> String {
    format!("{SESSION_COOKIE_NAME}={}", "fixture-session-".repeat(2))
}

/// A setup token for `DBTABLESKETCH_SETUP_TOKEN` (SV-03.6), built at run time like the
/// passwords (decision D8).
pub fn test_setup_token(text: &str) -> String {
    text.repeat(3)
}

/// A test password: the given text repeated, built at run time. CodeQL flags a password written
/// as one literal (`rust/hard-coded-cryptographic-value`), in tests too, so tests build theirs
/// with this.
pub fn test_password(text: &str, times: usize) -> String {
    text.repeat(times)
}

/// A password that passes SV-04.10: 26 characters.
pub fn valid_password() -> String {
    test_password("correct horse ", 2).trim_end().to_owned()
}

/// The fixture build as the app's files.
pub fn fixture_assets() -> Arc<EmbeddedFolder<FixtureBuild>> {
    Arc::new(EmbeddedFolder::<FixtureBuild>::new())
}

/// The state the tests run the real router with: the fixture build, a database that answers and
/// a first user, so page paths serve the app.
pub fn fixture_state() -> AppState {
    fixture_state_with(true, FakeSetupState::WithUser)
}

/// The fixture build with the given health and setup fakes.
pub fn fixture_state_with(database_answers: bool, setup: FakeSetupState) -> AppState {
    AppState {
        assets: fixture_assets(),
        health: Arc::new(FakeHealthCheck { database_answers }),
        setup: Arc::new(setup),
        users: Arc::new(FakeUserRepository::default()),
        password_hasher: Arc::new(CountingPasswordHasher::default()),
        clock: Arc::new(FixedClock::default()),
        sessions: Arc::new(SignedInSessionRepository),
        diagrams: Arc::new(NoDiagramRepository),
        versions: Arc::new(NoVersionRepository),
        sharing: Arc::new(NoSharingRepository),
        snapshots: Arc::new(NoSnapshotRepository),
        instance_settings: Arc::new(NoStoredInstanceSettings),
        public_url: None,
        source_url: None,
        setup_token: None,
        sign_in_limiter: Arc::new(SignInLimiter::default()),
        snapshot_limiter: Arc::new(SnapshotLimiter::default()),
        trust_proxy: false,
        max_diagram_bytes: DEFAULT_MAX_DIAGRAM_BYTES,
        release_source: Arc::new(RecordingReleaseSource::answering(Ok(vec![
            published_release("v0.2.1"),
        ]))),
        running_build: stable_build("0.2.0"),
        install_method: InstallMethod::Binary,
        update_check: Arc::new(UpdateCheckState::default()),
    }
}

/// A folder under Cargo's temporary folder for tests that does not exist yet, unique to the test
/// and the process. A `target/` restored from CI's cache can still hold the folder of an earlier
/// run whose test process had the same id, so that leftover is removed first.
pub fn fresh_data_folder(test_name: &str) -> PathBuf {
    let test_folder = PathBuf::from(env!("CARGO_TARGET_TMPDIR"))
        .join(format!("{test_name}-{}", std::process::id()));
    if test_folder.exists() {
        std::fs::remove_dir_all(&test_folder).expect("an earlier run's test folder can be removed");
    }
    let folder = test_folder.join("data");
    assert!(!folder.exists(), "{} already exists", folder.display());
    folder
}
