//! UUIDv7 ids (`06-data-model.md`, IDs): a 48-bit millisecond timestamp, then random bits, so ids
//! sort by creation time and never clash across devices. The core cannot read a clock or a random
//! source, so the caller passes both in (`CoreEnvironment`).

/// A UUIDv7 from the time in milliseconds since the Unix epoch and 16 random bytes.
pub fn new_uuid_v7(now_milliseconds: u64, random_bytes: [u8; 16]) -> String {
    let mut bytes = random_bytes;
    let timestamp = now_milliseconds.to_be_bytes();
    bytes[..6].copy_from_slice(&timestamp[2..]);
    bytes[6] = (bytes[6] & 0x0f) | 0x70;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    let hex: String = bytes.iter().map(|byte| format!("{byte:02x}")).collect();
    format!(
        "{}-{}-{}-{}-{}",
        &hex[0..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..]
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn holds_the_time_version_and_variant() {
        let id = new_uuid_v7(0x0189_abcd_ef01, [0xff; 16]);
        assert_eq!(id, "0189abcd-ef01-7fff-bfff-ffffffffffff");
    }
}
