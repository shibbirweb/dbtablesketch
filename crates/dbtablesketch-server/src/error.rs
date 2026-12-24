//! The one error type handlers answer with, and how it becomes an HTTP response (SV-01.11).
//!
//! Every API error answers `{"error":{"code":...,"message":...}}`. The codes are a closed list the
//! API promises to keep:
//!
//! - `not_found` (404): no such endpoint or resource.
//! - `invalid_json` (400): the body is not the JSON object the endpoint takes.
//! - `invalid_fields` (422): some fields break their rules; the answer adds `fields`, one entry
//!   per failing field with its own code (`name_required`, `name_too_long`, `email_invalid`,
//!   `email_required`, `password_length`, `password_required`, `unknown_setting`,
//!   `setting_boolean_required`, `update_check_invalid`) and message.
//! - `invalid_credentials` (401): sign-in with a wrong password or an unknown email, the same
//!   answer for both (SV-04.3).
//! - `unauthenticated` (401): the endpoint needs a session and the request has no working one
//!   (SV-04.2).
//! - `forbidden` (403): the signed-in user may not do this, such as a user who is not the
//!   instance admin changing the instance settings (SV-05.2).
//! - `cross_origin` (403): an unsafe API request (`POST`, `PUT`, `PATCH`, `DELETE`) came from
//!   another site (SV-04.13).
//! - `sign_up_closed` (403): sign-up while the instance admin has it off (SV-05.6).
//! - `setup_token_invalid` (403): setup without the server's setup token (SV-03.6).
//! - `email_taken` (409): an account with this email exists, compared without case (AC-01.3,
//!   AC-01.5).
//! - `wrong_password` (422): the account page's `current_password` is missing or wrong; the
//!   answer adds `fields` with `current_password` under the same code (AC-01.5, AC-01.6).
//! - `setup_required` (409): no user exists yet, so every API path but health and setup waits for
//!   setup (SV-03.1).
//! - `already_set_up` (409): the instance already has its first user (SV-03.4, SV-03.5).
//! - `too_many_sign_ins` (429): too many failed sign-ins from this client address, or for this
//!   email from it; the answer has `Retry-After` in seconds (SV-04.11).
//! - `diagram_exists` (409): a new diagram's id is taken by a stored diagram (SV-06.1).
//! - `revision_conflict` (409): a save started from an older revision than the stored one, or a
//!   version is tagged from another one; the answer adds `revision`, the stored revision (SV-06.4,
//!   VH-01.3).
//! - `invalid_document` (422): the body is not a DBTableSketch diagram document (SV-06.7).
//! - `format_too_new` (422): the document's `format_version` is newer than this server reads
//!   (SV-06.7).
//! - `invalid_version` (422): a version's name or note breaks its rule; the answer adds `fields`,
//!   as `invalid_fields` does (`name_required`, `name_too_long`, `note_too_long`) (VH-01.3).
//! - `invalid_visibility` (422): a diagram's visibility is neither `private` nor `public`
//!   (SH-01.1).
//! - `diagram_private` (409): a new link or a share image for a diagram that is private, so has
//!   neither (SH-02.4, SH-04.2).
//! - `body_too_large` (413): the body is larger than the endpoint takes.
//! - `diagram_too_large` (413): a diagram document larger than `DBTABLESKETCH_MAX_DIAGRAM_BYTES`
//!   (SV-05.8).
//! - `unsupported_media_type` (415): a thumbnail upload whose body is not a WebP image
//!   (SV-06.13), or a share image upload whose body is not a PNG image (SH-04.2).
//! - `thumbnail_outdated` (409): a thumbnail upload for an older revision than the stored
//!   thumbnail's; the answer adds `revision`, the stored thumbnail's revision (SV-06.13).
//! - `share_image_outdated` (409): a share image upload for an older revision than the stored share
//!   image's; the answer adds `revision`, the stored share image's revision (SH-04.2).
//! - `playground_closed` (403): a snapshot while the instance admin has the playground closed
//!   (PG-01.5).
//! - `table_cap` (422): a snapshot of a diagram with more tables than the playground's cap
//!   (PG-02.3).
//! - `too_many_snapshots` (429): too many snapshots from this client address within an hour; the
//!   answer has `Retry-After` in seconds (PG-07.3).
//! - `snapshot_expired` (410): the snapshot was there and is past its date (PG-05.3).
//! - `internal` (500): an unexpected failure, whose cause only the log holds.
//!
//! Later features add theirs here.

use std::borrow::Cow;

use axum::Json;
use axum::http::StatusCode;
use axum::http::header::RETRY_AFTER;
use axum::response::{IntoResponse, Response};
use serde_json::{Map, Value, json};

/// The message an unexpected failure answers with; its cause goes to the log only.
pub const INTERNAL_ERROR_MESSAGE: &str = "Something went wrong on the server.";

/// The code of a missing or wrong current password on the account page (AC-01.5, AC-01.6).
pub const WRONG_PASSWORD_CODE: &str = "wrong_password";

/// What a missing or wrong current password answers.
const WRONG_PASSWORD_MESSAGE: &str = "Your current password is missing or wrong.";

/// One field that breaks its rule, in an `invalid_fields` or `invalid_version` answer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FieldError {
    /// The field's name in the request body: owned when the request chose it, such as an unknown
    /// instance setting's key (SV-05.3).
    pub field: Cow<'static, str>,
    /// The rule's stable code, such as `password_length`.
    pub code: &'static str,
    /// What to change, for the person filling in the form.
    pub message: &'static str,
}

/// An error a handler answers with, each variant with a stable code and status.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// No such endpoint or resource: 404, code `not_found`.
    #[error("not found: {message}")]
    NotFound {
        /// What was not found, for the person reading the answer.
        message: String,
    },
    /// The body is not the JSON object the endpoint takes: 400, code `invalid_json`. The parser's
    /// own message is never sent, since it can quote the body.
    #[error("the request body is not valid JSON")]
    InvalidJson,
    /// Some fields break their rules: 422, code `invalid_fields`, with one entry per field.
    #[error("invalid fields")]
    InvalidFields(Vec<FieldError>),
    /// Sign-in with a wrong password or an unknown email: 401, code `invalid_credentials`.
    #[error("invalid credentials")]
    InvalidCredentials,
    /// No working session: 401, code `unauthenticated`.
    #[error("unauthenticated")]
    Unauthenticated,
    /// The signed-in user may not do this: 403, code `forbidden`.
    #[error("forbidden")]
    Forbidden,
    /// An unsafe API request from another site: 403, code `cross_origin`.
    #[error("cross-origin request")]
    CrossOrigin,
    /// Sign-up while the instance admin has it off: 403, code `sign_up_closed` (SV-05.6).
    #[error("sign-up closed")]
    SignUpClosed,
    /// Sign-up, or an account's new email, with the email of another account, compared without
    /// case: 409, code `email_taken` (AC-01.3, AC-01.5).
    #[error("email taken")]
    EmailTaken,
    /// The account page's current password is missing or wrong: 422, code `wrong_password`, with
    /// the field `current_password` (AC-01.5, AC-01.6).
    #[error("wrong password")]
    WrongPassword,
    /// Deleting an account with a confirmation other than the account's email: 422, code
    /// `confirmation_mismatch` (AC-02.2).
    #[error("confirmation mismatch")]
    ConfirmationMismatch,
    /// The instance admin asked to delete their own account: 409, code `last_admin` (AC-02.5).
    #[error("last admin")]
    LastAdmin,
    /// Setup without the server's setup token, or with a wrong one: 403, code
    /// `setup_token_invalid`.
    #[error("setup token invalid")]
    SetupTokenInvalid,
    /// No user exists yet: 409, code `setup_required`.
    #[error("setup required")]
    SetupRequired,
    /// The instance already has its first user: 409, code `already_set_up`.
    #[error("already set up")]
    AlreadySetUp,
    /// Too many failed sign-ins: 429, code `too_many_sign_ins`, with `Retry-After`.
    #[error("too many sign-ins")]
    TooManySignIns {
        /// Whole seconds until sign-in opens again, at least 1.
        retry_after_seconds: u64,
    },
    /// A new diagram's id is taken by a stored diagram, this user's or another's: 409, code
    /// `diagram_exists`.
    #[error("diagram exists")]
    DiagramExists,
    /// A save started from an older revision than the stored one, or a version is tagged from
    /// another one: 409, code `revision_conflict`, with the stored revision.
    #[error("revision conflict")]
    RevisionConflict {
        /// The revision stored now.
        stored_revision: i64,
    },
    /// The body is not a DBTableSketch diagram document: 422, code `invalid_document`. The core's
    /// own problem is never sent, since it can quote the body.
    #[error("invalid document")]
    InvalidDocument,
    /// The document's `format_version` is newer than this server's core reads: 422, code
    /// `format_too_new`.
    #[error("format too new")]
    FormatTooNew,
    /// A version's name or note breaks its rule: 422, code `invalid_version`, with one entry per
    /// field (VH-01.3).
    #[error("invalid version")]
    InvalidVersion(Vec<FieldError>),
    /// A diagram's visibility is neither `private` nor `public`: 422, code `invalid_visibility`
    /// (SH-01.1).
    #[error("invalid visibility")]
    InvalidVisibility,
    /// A new link or a share image for a private diagram: 409, code `diagram_private` (SH-02.4,
    /// SH-04.2).
    #[error("diagram private")]
    DiagramPrivate,
    /// The body is larger than the endpoint takes: 413, code `body_too_large`.
    #[error("body too large")]
    BodyTooLarge,
    /// A diagram document larger than `DBTABLESKETCH_MAX_DIAGRAM_BYTES`: 413, code
    /// `diagram_too_large` (SV-05.8).
    #[error("diagram too large")]
    DiagramTooLarge,
    /// An image upload whose content type is not the one the endpoint takes: 415, code
    /// `unsupported_media_type`.
    #[error("unsupported media type")]
    UnsupportedMediaType {
        /// Which images the endpoint takes, for the person reading the answer.
        message: &'static str,
    },
    /// A thumbnail upload for an older revision than the stored thumbnail's: 409, code
    /// `thumbnail_outdated`, with the stored thumbnail's revision.
    #[error("thumbnail outdated")]
    ThumbnailOutdated {
        /// The revision the stored thumbnail was made from.
        stored_revision: i64,
    },
    /// A share image upload for an older revision than the stored share image's: 409, code
    /// `share_image_outdated`, with the stored share image's revision (SH-04.2).
    #[error("share image outdated")]
    ShareImageOutdated {
        /// The revision the stored share image was drawn from.
        stored_revision: i64,
    },
    /// A snapshot while the instance admin has the playground closed: 403, code
    /// `playground_closed` (PG-01.5).
    #[error("playground closed")]
    PlaygroundClosed,
    /// A snapshot of a diagram with more tables than the instance setting `playground_table_cap`:
    /// 422, code `table_cap` (PG-02.3).
    #[error("table cap")]
    TableCap,
    /// Too many snapshots from one client address: 429, code `too_many_snapshots`, with
    /// `Retry-After` (PG-07.3).
    #[error("too many snapshots")]
    TooManySnapshots {
        /// Whole seconds until this address may make another, at least 1.
        retry_after_seconds: u64,
    },
    /// The snapshot is past its date and its document is deleted: 410, code `snapshot_expired`
    /// (PG-05.3).
    #[error("snapshot expired")]
    SnapshotExpired,
    /// An unexpected failure: 500, code `internal`. The cause is logged and never sent.
    #[error("internal error: {0}")]
    Internal(Box<dyn std::error::Error + Send + Sync>),
}

impl AppError {
    /// An unexpected failure with its cause, which only the log will hold.
    pub fn internal(cause: impl Into<Box<dyn std::error::Error + Send + Sync>>) -> Self {
        Self::Internal(cause.into())
    }

    /// The stable code the API answers with.
    pub fn code(&self) -> &'static str {
        match self {
            Self::NotFound { .. } => "not_found",
            Self::InvalidJson => "invalid_json",
            Self::InvalidFields(_) => "invalid_fields",
            Self::InvalidCredentials => "invalid_credentials",
            Self::Unauthenticated => "unauthenticated",
            Self::Forbidden => "forbidden",
            Self::CrossOrigin => "cross_origin",
            Self::SignUpClosed => "sign_up_closed",
            Self::EmailTaken => "email_taken",
            Self::WrongPassword => WRONG_PASSWORD_CODE,
            Self::ConfirmationMismatch => "confirmation_mismatch",
            Self::LastAdmin => "last_admin",
            Self::SetupTokenInvalid => "setup_token_invalid",
            Self::SetupRequired => "setup_required",
            Self::AlreadySetUp => "already_set_up",
            Self::TooManySignIns { .. } => "too_many_sign_ins",
            Self::DiagramExists => "diagram_exists",
            Self::RevisionConflict { .. } => "revision_conflict",
            Self::InvalidDocument => "invalid_document",
            Self::FormatTooNew => "format_too_new",
            Self::InvalidVersion(_) => "invalid_version",
            Self::InvalidVisibility => "invalid_visibility",
            Self::DiagramPrivate => "diagram_private",
            Self::BodyTooLarge => "body_too_large",
            Self::DiagramTooLarge => "diagram_too_large",
            Self::UnsupportedMediaType { .. } => "unsupported_media_type",
            Self::ThumbnailOutdated { .. } => "thumbnail_outdated",
            Self::ShareImageOutdated { .. } => "share_image_outdated",
            Self::PlaygroundClosed => "playground_closed",
            Self::TableCap => "table_cap",
            Self::TooManySnapshots { .. } => "too_many_snapshots",
            Self::SnapshotExpired => "snapshot_expired",
            Self::Internal(_) => "internal",
        }
    }

    /// The HTTP status the API answers with.
    pub fn status(&self) -> StatusCode {
        match self {
            Self::NotFound { .. } => StatusCode::NOT_FOUND,
            Self::InvalidJson => StatusCode::BAD_REQUEST,
            Self::InvalidFields(_)
            | Self::WrongPassword
            | Self::ConfirmationMismatch
            | Self::InvalidDocument
            | Self::FormatTooNew
            | Self::InvalidVersion(_)
            | Self::InvalidVisibility
            | Self::TableCap => StatusCode::UNPROCESSABLE_ENTITY,
            Self::InvalidCredentials | Self::Unauthenticated => StatusCode::UNAUTHORIZED,
            Self::Forbidden
            | Self::CrossOrigin
            | Self::SignUpClosed
            | Self::SetupTokenInvalid
            | Self::PlaygroundClosed => StatusCode::FORBIDDEN,
            Self::SetupRequired
            | Self::EmailTaken
            | Self::AlreadySetUp
            | Self::LastAdmin
            | Self::DiagramExists
            | Self::DiagramPrivate
            | Self::RevisionConflict { .. }
            | Self::ThumbnailOutdated { .. }
            | Self::ShareImageOutdated { .. } => StatusCode::CONFLICT,
            Self::BodyTooLarge | Self::DiagramTooLarge => StatusCode::PAYLOAD_TOO_LARGE,
            Self::UnsupportedMediaType { .. } => StatusCode::UNSUPPORTED_MEDIA_TYPE,
            Self::TooManySignIns { .. } | Self::TooManySnapshots { .. } => {
                StatusCode::TOO_MANY_REQUESTS
            }
            Self::SnapshotExpired => StatusCode::GONE,
            Self::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    /// The message the API answers with: never the cause of an unexpected failure.
    fn public_message(&self) -> &str {
        match self {
            Self::NotFound { message } => message,
            Self::InvalidJson => "The request body must be a JSON object.",
            Self::InvalidFields(_) => "Some fields need changes.",
            Self::InvalidCredentials => "Email or password is incorrect.",
            Self::Unauthenticated => "Sign in to continue.",
            Self::Forbidden => "Only the instance admin can do this.",
            Self::CrossOrigin => "This request came from another site.",
            Self::SignUpClosed => {
                "Sign-up is closed on this instance. Ask its admin for an account."
            }
            Self::EmailTaken => "An account with this email already exists.",
            Self::WrongPassword => WRONG_PASSWORD_MESSAGE,
            Self::ConfirmationMismatch => "Type your email to confirm.",
            Self::LastAdmin => "The instance admin cannot delete their account.",
            Self::SetupTokenInvalid => "The setup token is missing or wrong.",
            Self::SetupRequired => "Set up this server first.",
            Self::AlreadySetUp => "This server is already set up.",
            Self::TooManySignIns { .. } => "Too many failed sign-ins. Try again later.",
            Self::DiagramExists => "A diagram with this id already exists.",
            Self::RevisionConflict { .. } => "This diagram was changed since you opened it.",
            Self::InvalidDocument => "The body is not a DBTableSketch diagram document.",
            Self::FormatTooNew => "This diagram was saved by a newer version of DBTableSketch.",
            Self::InvalidVersion(_) => "The version's name or note needs changes.",
            Self::InvalidVisibility => "A diagram is either private or public.",
            Self::DiagramPrivate => "Make the diagram public to share it.",
            Self::BodyTooLarge => "The request body is too large.",
            Self::DiagramTooLarge => "This diagram is larger than this server takes.",
            Self::UnsupportedMediaType { message } => message,
            Self::ThumbnailOutdated { .. } => "A thumbnail of a newer revision is already stored.",
            Self::ShareImageOutdated { .. } => {
                "A share image of a newer revision is already stored."
            }
            Self::PlaygroundClosed => "Drawing without an account is closed on this instance.",
            Self::TableCap => "This diagram has more tables than this server's playground takes.",
            Self::TooManySnapshots { .. } => "Too many snapshot links. Try again later.",
            Self::SnapshotExpired => "This snapshot link has expired.",
            Self::Internal(_) => INTERNAL_ERROR_MESSAGE,
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        if let Self::Internal(cause) = &self {
            tracing::error!(cause = %cause, "unexpected failure");
        }
        let mut error = Map::new();
        error.insert("code".to_owned(), json!(self.code()));
        error.insert("message".to_owned(), json!(self.public_message()));
        let wrong_password_fields;
        let field_errors = match &self {
            Self::InvalidFields(field_errors) | Self::InvalidVersion(field_errors) => {
                Some(field_errors)
            }
            Self::WrongPassword => {
                wrong_password_fields = vec![FieldError {
                    field: Cow::Borrowed("current_password"),
                    code: WRONG_PASSWORD_CODE,
                    message: WRONG_PASSWORD_MESSAGE,
                }];
                Some(&wrong_password_fields)
            }
            _ => None,
        };
        if let Some(field_errors) = field_errors {
            let fields: Map<String, Value> = field_errors
                .iter()
                .map(|field_error| {
                    (
                        field_error.field.to_string(),
                        json!({ "code": field_error.code, "message": field_error.message }),
                    )
                })
                .collect();
            error.insert("fields".to_owned(), Value::Object(fields));
        }
        if let Self::RevisionConflict { stored_revision }
        | Self::ThumbnailOutdated { stored_revision }
        | Self::ShareImageOutdated { stored_revision } = &self
        {
            error.insert("revision".to_owned(), json!(stored_revision));
        }
        let mut response = (self.status(), Json(json!({ "error": error }))).into_response();
        if let Self::TooManySignIns {
            retry_after_seconds,
        }
        | Self::TooManySnapshots {
            retry_after_seconds,
        } = self
        {
            response
                .headers_mut()
                .insert(RETRY_AFTER, retry_after_seconds.into());
        }
        response
    }
}
