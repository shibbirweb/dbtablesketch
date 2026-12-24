//! The playground (PG-01): the app's diagram list and editor at `/draw`, for everyone who can
//! reach the server, on their own browser's storage. The server gives it its pages and what its
//! settings say, and sees a playground
//! diagram only when the visitor makes a snapshot link of it (`features/snapshots`).

mod dto;
mod handlers;
pub mod routes;
