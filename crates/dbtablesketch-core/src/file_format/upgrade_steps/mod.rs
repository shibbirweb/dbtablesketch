//! The upgrade steps registry (`docs/plans/06-data-model.md`, File format), as
//! `packages/file-format/src/upgrade-steps/index.ts`. Each step takes a document from
//! `source_version` to `source_version + 1`. To add one when the format changes: write
//! `from_<n>_to_<n+1>.rs` with a type that implements [`UpgradeStep`], list it below, bump
//! [`super::CURRENT_FORMAT_VERSION`] and keep the old fixtures so every step stays tested.

use super::upgrade::UpgradeStep;

mod from_1_to_2;
mod from_2_to_3;
mod from_3_to_4;
mod from_4_to_5;
mod from_5_to_6;
mod from_6_to_7;
mod from_7_to_8;

pub use from_1_to_2::FromVersion1To2;
pub use from_2_to_3::FromVersion2To3;
pub use from_3_to_4::FromVersion3To4;
pub use from_4_to_5::FromVersion4To5;
pub use from_5_to_6::{DEFAULT_AUTOSAVE_SECONDS, FromVersion5To6};
pub use from_6_to_7::FromVersion6To7;
pub use from_7_to_8::FromVersion7To8;

/// Every step the app ships, from format version 1 (the first) on.
pub const SHIPPED_UPGRADE_STEPS: &[&dyn UpgradeStep] = &[
    &FromVersion1To2,
    &FromVersion2To3,
    &FromVersion3To4,
    &FromVersion4To5,
    &FromVersion5To6,
    &FromVersion6To7,
    &FromVersion7To8,
];
