//! The client address of a request (SV-04.12): the connection's address, or the first
//! `X-Forwarded-For` address only when the server trusts its proxy (`DBTABLESKETCH_TRUST_PROXY`),
//! so a client cannot pick its own address by sending the header to a server not behind a proxy.

use std::convert::Infallible;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};

use axum::extract::{ConnectInfo, FromRequestParts};
use axum::http::HeaderMap;
use axum::http::request::Parts;

use crate::state::AppState;

/// The header a reverse proxy names the client in, the client first.
pub const FORWARDED_FOR_HEADER: &str = "x-forwarded-for";

/// The address a request counts as when it has no connection info, which only router tests that
/// do not add one send: `serve` always adds it.
pub const UNKNOWN_CLIENT_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::UNSPECIFIED);

/// The address the request came from, by SV-04.12's rule.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ClientAddress(pub IpAddr);

impl FromRequestParts<AppState> for ClientAddress {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Infallible> {
        let connection_address = parts
            .extensions
            .get::<ConnectInfo<SocketAddr>>()
            .map_or(UNKNOWN_CLIENT_ADDRESS, |ConnectInfo(address)| address.ip());
        Ok(Self(client_address(
            connection_address,
            &parts.headers,
            state.trust_proxy,
        )))
    }
}

/// The first `X-Forwarded-For` address when `trust_proxy` is on and the header holds one, else
/// the connection's address. A header that does not start with an IP address counts as missing.
pub fn client_address(
    connection_address: IpAddr,
    headers: &HeaderMap,
    trust_proxy: bool,
) -> IpAddr {
    if !trust_proxy {
        return connection_address;
    }
    headers
        .get(FORWARDED_FOR_HEADER)
        .and_then(|header| header.to_str().ok())
        .and_then(|header| header.split(',').next())
        .and_then(|first_address| first_address.trim().parse().ok())
        .unwrap_or(connection_address)
}
