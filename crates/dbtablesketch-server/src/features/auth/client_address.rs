//! The client address of a request (SV-04.12): the connection's address, or the last
//! `X-Forwarded-For` address only when the server trusts its proxy (`DBTABLESKETCH_TRUST_PROXY`),
//! so a client cannot pick its own address by sending the header. A proxy that appends to the
//! header leaves what the client claimed in front of the address it added itself.

use std::convert::Infallible;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};

use axum::extract::{ConnectInfo, FromRequestParts};
use axum::http::HeaderMap;
use axum::http::request::Parts;

use crate::state::AppState;

/// The header a reverse proxy names the client in, the address the nearest proxy added last.
pub const FORWARDED_FOR_HEADER: &str = "x-forwarded-for";

/// The address a request counts as when it has no connection info, which only router tests that
/// do not add one send: `serve` always adds it.
pub const UNKNOWN_CLIENT_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::UNSPECIFIED);

/// The bits of an IPv6 address that name a network; the rest are one client's to choose.
const IPV6_NETWORK_MASK: u128 = !0 << 64;

/// The address the request counts as, by SV-04.12's rule: an IPv4 address, or an IPv6 network.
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

/// The last `X-Forwarded-For` address when `trust_proxy` is on and the header ends with one, else
/// the connection's address. The last line counts when a proxy adds a line of its own.
pub fn client_address(
    connection_address: IpAddr,
    headers: &HeaderMap,
    trust_proxy: bool,
) -> IpAddr {
    let forwarded_address = if trust_proxy {
        last_forwarded_address(headers)
    } else {
        None
    };
    address_to_count(forwarded_address.unwrap_or(connection_address))
}

fn last_forwarded_address(headers: &HeaderMap) -> Option<IpAddr> {
    let last_line = headers.get_all(FORWARDED_FOR_HEADER).iter().next_back()?;
    let last_address = last_line.to_str().ok()?.rsplit(',').next()?;
    last_address.trim().parse().ok()
}

/// One client has a whole /64 of IPv6 addresses, so those count as one; an IPv4-mapped address
/// counts as its IPv4 address.
fn address_to_count(address: IpAddr) -> IpAddr {
    match address.to_canonical() {
        IpAddr::V4(ipv4_address) => IpAddr::V4(ipv4_address),
        IpAddr::V6(ipv6_address) => {
            IpAddr::V6(Ipv6Addr::from(u128::from(ipv6_address) & IPV6_NETWORK_MASK))
        }
    }
}
