//! The id a public diagram is read through (decision D21).

use std::fmt;

use crate::error::AppError;

/// How many characters a share id has: 16 bytes at 6 bits a character.
pub const SHARE_ID_LENGTH: usize = 22;

/// The URL-safe Base64 alphabet (RFC 4648, section 5).
const URL_SAFE_ALPHABET: &[u8; 64] =
    b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/// A share id: 16 random bytes from the operating system as 22 URL-safe characters. Whoever has it
/// can read the diagram, so `Debug` hides it and it never reaches a log line by accident.
#[derive(Clone, PartialEq, Eq)]
pub struct ShareId(String);

impl ShareId {
    /// A new random share id.
    pub fn generate() -> Result<Self, AppError> {
        let mut random_bytes = [0_u8; 16];
        getrandom::fill(&mut random_bytes)
            .map_err(|_| AppError::internal("the operating system gave no random bytes"))?;
        Ok(Self::from_bytes(random_bytes))
    }

    /// The bytes as URL-safe Base64 without padding.
    fn from_bytes(bytes: [u8; 16]) -> Self {
        let mut text = String::with_capacity(SHARE_ID_LENGTH);
        for group in bytes.chunks(3) {
            let mut group_bits = 0_u32;
            for index in 0..3 {
                group_bits = (group_bits << 8) | u32::from(group.get(index).copied().unwrap_or(0));
            }
            // One byte fills two characters, two bytes three and three bytes four.
            for index in 0..=group.len() {
                let character_bits = (group_bits >> (18 - 6 * index)) & 0b11_1111;
                text.push(char::from(URL_SAFE_ALPHABET[character_bits as usize]));
            }
        }
        Self(text)
    }

    /// The share id a request names, `None` when the text cannot be one, so it never reaches the
    /// database.
    pub fn parse(text: &str) -> Option<Self> {
        let is_share_id = text.len() == SHARE_ID_LENGTH
            && text.bytes().all(|byte| URL_SAFE_ALPHABET.contains(&byte));
        is_share_id.then(|| Self(text.to_owned()))
    }

    /// The share id read back from the database.
    pub fn from_stored(text: String) -> Self {
        Self(text)
    }

    /// The share id as links and the database hold it.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for ShareId {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("ShareId(***)")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: SH-01.1
    #[test]
    fn sh_01_1_sixteen_bytes_are_22_url_safe_characters() {
        assert_eq!(
            ShareId::from_bytes([0; 16]).as_str(),
            "AAAAAAAAAAAAAAAAAAAAAA"
        );
        assert_eq!(
            ShareId::from_bytes([0xff; 16]).as_str(),
            "_____________________w"
        );
        let counting_bytes = std::array::from_fn(|index| index as u8);
        assert_eq!(
            ShareId::from_bytes(counting_bytes).as_str(),
            "AAECAwQFBgcICQoLDA0ODw"
        );
    }

    // AC: SH-01.1
    #[test]
    fn sh_01_1_a_new_share_id_is_well_formed_and_never_the_last_one() {
        let first = ShareId::generate().expect("the system gives random bytes");
        let second = ShareId::generate().expect("the system gives random bytes");
        assert!(first != second);
        assert!(ShareId::parse(first.as_str()).is_some());
    }

    // AC: SH-01.3
    #[test]
    fn sh_01_3_a_text_that_cannot_be_a_share_id_is_none() {
        let too_long = "a".repeat(200);
        for text in [
            "",
            "abc",
            "AAAAAAAAAAAAAAAAAAAAA\0",
            "AAAAAAAAAAAAAAAAAAAA+/",
            &too_long,
        ] {
            assert!(ShareId::parse(text).is_none(), "{text:?} is not a share id");
        }
    }

    #[test]
    fn debug_hides_the_share_id() {
        let share_id = ShareId::from_bytes([7; 16]);
        assert_eq!(format!("{share_id:?}"), "ShareId(***)");
    }
}
