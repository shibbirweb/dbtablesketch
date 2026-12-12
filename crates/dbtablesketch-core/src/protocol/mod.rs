//! The messages between the UI and the core (`docs/plans/09-core-interface.md`), as
//! `packages/core-protocol` defines them: the envelope, the error codes and the capabilities the
//! core reports in `hello`.

mod bytes;
mod capabilities;
mod envelope;
mod errors;
mod javascript_text;
mod palette;

pub use bytes::{BYTES_MARKER, Bytes};
pub use capabilities::{OPEN_FORMATS, SERIALIZE_FORMATS, core_capabilities};
pub use envelope::{
    PROTOCOL_VERSION, REQUEST_TYPES, event_message, failure_message, success_message,
};
pub use errors::{CoreFailure, ErrorCode};
pub use javascript_text::javascript_text;
pub use palette::{TABLE_COLOR_PALETTE, next_table_color};
