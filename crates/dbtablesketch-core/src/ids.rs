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
    // Written into one string: an import makes tens of thousands of ids.
    const HEX_DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut id = String::with_capacity(36);
    for (index, byte) in bytes.iter().enumerate() {
        if matches!(index, 4 | 6 | 8 | 10) {
            id.push('-');
        }
        id.push(char::from(HEX_DIGITS[usize::from(byte >> 4)]));
        id.push(char::from(HEX_DIGITS[usize::from(byte & 0x0f)]));
    }
    id
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn holds_the_time_version_and_variant() {
        let id = new_uuid_v7(0x0189_abcd_ef01, [0xff; 16]);
        assert_eq!(id, "0189abcd-ef01-7fff-bfff-ffffffffffff");
    }

    #[test]
    fn writes_every_byte_as_two_lowercase_hex_digits_in_its_group() {
        let random_bytes: [u8; 16] = std::array::from_fn(|index| (index as u8) * 17);
        let id = new_uuid_v7(0x0102_0304_0506, random_bytes);
        assert_eq!(id, "01020304-0506-7677-8899-aabbccddeeff");
    }
}
