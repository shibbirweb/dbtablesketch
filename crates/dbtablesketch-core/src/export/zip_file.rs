//! The zip of an export with several files (EX-03.1; `zip-file.ts`): local headers with their
//! files, the central directory and the end record of the zip format (APPNOTE.TXT 4.3), and
//! nothing else. Files are stored without compression, so the bytes are the same on every platform
//! and in both cores, and `core.wasm` carries no compression code.

use super::ExportedFile;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::timestamps::civil_date_from_days;

/// The media type of a zip.
pub const ZIP_MIME_TYPE: &str = "application/zip";

const LOCAL_HEADER_SIGNATURE: u32 = 0x0403_4b50;
const CENTRAL_HEADER_SIGNATURE: u32 = 0x0201_4b50;
const END_RECORD_SIGNATURE: u32 = 0x0605_4b50;

/// Version 2.0 of the format, which every program that reads zips knows.
const FORMAT_VERSION: u16 = 20;
/// Unix (3) in the high byte, so that programs read the names and the file mode as they are.
const VERSION_MADE_BY: u16 = (3 << 8) | FORMAT_VERSION;
/// Bit 11: names are UTF-8.
const UTF8_NAME_FLAG: u16 = 0x0800;
/// A regular file that its owner may write and everyone may read (0644), in the high 16 bits.
const EXTERNAL_ATTRIBUTES: u32 = 0o100_644 << 16;

/// 1980-01-01T00:00:00Z, the first time the format can hold, in seconds since the Unix epoch.
const EARLIEST_SECOND: u64 = 315_532_800;
/// 2107-12-31T23:59:58Z, the last one.
const LATEST_SECOND: u64 = 4_354_819_198;

/// The 256 steps of CRC-32 (polynomial 0xEDB88320).
fn checksum_steps() -> [u32; 256] {
    let mut steps = [0; 256];
    for (step, byte) in steps.iter_mut().zip(0_u32..) {
        *step = (0..8).fold(byte, |value, _| {
            if value & 1 == 1 {
                (value >> 1) ^ 0xedb8_8320
            } else {
                value >> 1
            }
        });
    }
    steps
}

/// The CRC-32 of the bytes, as zips and PNGs use it.
fn crc32(steps: &[u32; 256], bytes: &[u8]) -> u32 {
    !bytes.iter().fold(u32::MAX, |checksum, byte| {
        steps[usize::from(checksum.to_le_bytes()[0] ^ byte)] ^ (checksum >> 8)
    })
}

/// A number in one of the format's 16-bit fields; fails when it does not fit.
fn short_number(number: impl TryInto<u16>) -> Result<u16, CoreFailure> {
    number.try_into().map_err(|_| too_large())
}

/// A number in one of the format's 32-bit fields; fails when it does not fit.
fn long_number(number: usize) -> Result<u32, CoreFailure> {
    u32::try_from(number).map_err(|_| too_large())
}

fn too_large() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::TooLarge,
        "This export has too many files or too long a name for a zip",
    )
}

/// A time as the format's time and date (two-second steps, UTC), held between 1980 and 2107.
fn dos_time_and_date(milliseconds_since_epoch: u64) -> Result<[u16; 2], CoreFailure> {
    let seconds = (milliseconds_since_epoch / 1000).clamp(EARLIEST_SECOND, LATEST_SECOND);
    let (year, month, day) = civil_date_from_days(seconds / 86_400);
    let second_of_day = seconds % 86_400;
    let time = ((second_of_day / 3600) << 11)
        | ((second_of_day % 3600 / 60) << 5)
        | (second_of_day % 60 / 2);
    let date = ((year - 1980) << 9) | (month << 5) | day;
    Ok([short_number(time)?, short_number(date)?])
}

fn write_shorts(bytes: &mut Vec<u8>, numbers: &[u16]) {
    bytes.extend(numbers.iter().flat_map(|number| number.to_le_bytes()));
}

fn write_longs(bytes: &mut Vec<u8>, numbers: &[u32]) {
    bytes.extend(numbers.iter().flat_map(|number| number.to_le_bytes()));
}

/// The bytes of a zip with the files in the order given, each dated `time` (milliseconds since the
/// Unix epoch). No files give an empty zip. More files, or a longer path, than the format can
/// count fail with `too_large`.
pub fn zip_of(files: &[ExportedFile], time: u64) -> Result<Vec<u8>, CoreFailure> {
    let file_count = short_number(files.len())?;
    let steps = checksum_steps();
    let [modified_time, modified_date] = dos_time_and_date(time)?;
    let mut bytes = Vec::new();
    let mut central_directory = Vec::new();
    for file in files {
        let offset = long_number(bytes.len())?;
        let length = long_number(file.text.len())?;
        // The fields both headers share, from the version needed to the extra length (0).
        let mut shared_fields = Vec::new();
        write_shorts(
            &mut shared_fields,
            &[
                FORMAT_VERSION,
                UTF8_NAME_FLAG,
                0,
                modified_time,
                modified_date,
            ],
        );
        let checksum = crc32(&steps, file.text.as_bytes());
        write_longs(&mut shared_fields, &[checksum, length, length]);
        write_shorts(&mut shared_fields, &[short_number(file.path.len())?, 0]);

        write_longs(&mut bytes, &[LOCAL_HEADER_SIGNATURE]);
        bytes.extend_from_slice(&shared_fields);
        bytes.extend_from_slice(file.path.as_bytes());
        bytes.extend_from_slice(file.text.as_bytes());

        write_longs(&mut central_directory, &[CENTRAL_HEADER_SIGNATURE]);
        write_shorts(&mut central_directory, &[VERSION_MADE_BY]);
        central_directory.extend_from_slice(&shared_fields);
        // No comment, the first disk, no internal attributes.
        write_shorts(&mut central_directory, &[0, 0, 0]);
        write_longs(&mut central_directory, &[EXTERNAL_ATTRIBUTES, offset]);
        central_directory.extend_from_slice(file.path.as_bytes());
    }
    let directory_offset = long_number(bytes.len())?;
    bytes.extend_from_slice(&central_directory);
    write_longs(&mut bytes, &[END_RECORD_SIGNATURE]);
    write_shorts(&mut bytes, &[0, 0, file_count, file_count]);
    write_longs(
        &mut bytes,
        &[long_number(central_directory.len())?, directory_offset],
    );
    write_shorts(&mut bytes, &[0]);
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_checksum_is_the_crc_32_of_the_zip_format() {
        let steps = checksum_steps();
        assert_eq!(crc32(&steps, b"123456789"), 0xcbf4_3926);
        assert_eq!(crc32(&steps, b""), 0);
    }

    #[test]
    fn a_path_or_a_number_of_files_the_format_cannot_count_is_too_large() {
        let file = |path: String| ExportedFile {
            path,
            text: String::new(),
        };
        let long_path = zip_of(&[file("a".repeat(65_536))], 0).expect_err("too long a path");
        assert_eq!(long_path.code, ErrorCode::TooLarge);
        let mut files = vec![file("a".to_owned()); 65_536];
        let many_files = zip_of(&files, 0).expect_err("too many files");
        assert_eq!(many_files.code, ErrorCode::TooLarge);
        files.pop();
        assert!(zip_of(&files, 0).is_ok());
    }
}
