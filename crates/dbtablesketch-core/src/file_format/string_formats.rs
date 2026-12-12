//! The string patterns and formats the file format's JSON Schema uses, checked by hand so the
//! core needs no regular expression engine. Each one gives the answer the TypeScript reader's
//! validator gives (Ajv with `ajv-formats` 3, full mode).

/// The one `pattern` the schema uses, for colors (`$defs/color`).
pub(super) const HEX_COLOR_PATTERN: &str = "^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$";

/// The one `format` the schema uses, for `meta.created_at` and `meta.updated_at`.
pub(super) const DATE_TIME_FORMAT: &str = "date-time";

/// Whether `text` matches a `pattern` of the schema; `None` for a pattern this reader does not
/// know (the schema guard test keeps that from happening).
pub(super) fn matches_pattern(pattern: &str, text: &str) -> Option<bool> {
    match pattern {
        HEX_COLOR_PATTERN => Some(is_hex_color(text)),
        _ => None,
    }
}

/// Whether `text` has a `format` of the schema; `None` for a format this reader does not know.
pub(super) fn has_format(format: &str, text: &str) -> Option<bool> {
    match format {
        DATE_TIME_FORMAT => Some(is_date_time(text)),
        _ => None,
    }
}

/// `^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$`, such as `#3b82f6` or `#fff`.
fn is_hex_color(text: &str) -> bool {
    let Some(digits) = text.strip_prefix('#') else {
        return false;
    };
    (digits.len() == 3 || digits.len() == 6)
        && digits.chars().all(|digit| digit.is_ascii_hexdigit())
}

/// A whitespace character as JavaScript's `\s` defines it.
pub(super) fn is_javascript_whitespace(character: char) -> bool {
    matches!(
        character,
        '\t' | '\n' | '\u{000b}' | '\u{000c}' | '\r' | ' ' | '\u{00a0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200a}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202f}'
                | '\u{205f}'
                | '\u{3000}'
                | '\u{feff}'
    )
}

/// RFC 3339 `date-time` with a time zone, as `getDateTime(true)` in `ajv-formats`: the text
/// splits into a date and a time at a `T`, `t` or whitespace, both of which must be valid.
fn is_date_time(text: &str) -> bool {
    let mut parts = text.split(|character: char| {
        character == 't' || character == 'T' || is_javascript_whitespace(character)
    });
    match (parts.next(), parts.next(), parts.next()) {
        (Some(date), Some(time), None) => is_full_date(date) && is_time_with_zone(time),
        _ => false,
    }
}

fn is_leap_year(year: u32) -> bool {
    year.is_multiple_of(4) && (!year.is_multiple_of(100) || year.is_multiple_of(400))
}

/// The number written by `digits` when every character is an ASCII digit.
fn ascii_number(digits: &str) -> Option<u32> {
    if digits.is_empty() || !digits.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    digits.parse().ok()
}

/// `^(\d\d\d\d)-(\d\d)-(\d\d)$` with a real month and a day that month has.
fn is_full_date(date: &str) -> bool {
    let bytes = date.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return false;
    }
    let (Some(year), Some(month), Some(day)) = (
        ascii_number(&date[0..4]),
        ascii_number(&date[5..7]),
        ascii_number(&date[8..10]),
    ) else {
        return false;
    };
    const DAYS_IN_MONTH: [u32; 13] = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let days_in_month = if month == 2 && is_leap_year(year) {
        29
    } else {
        DAYS_IN_MONTH.get(month as usize).copied().unwrap_or(0)
    };
    (1..=12).contains(&month) && day >= 1 && day <= days_in_month
}

/// `^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$` (case-insensitive) with a
/// time zone, a real time, or a leap second at 23:59:60 UTC.
fn is_time_with_zone(time: &str) -> bool {
    // Two digits each for the hour, minute and second, with colons between them.
    if time.len() < 8 || !time.is_char_boundary(8) {
        return false;
    }
    let (clock, after_clock) = time.split_at(8);
    let clock_bytes = clock.as_bytes();
    if clock_bytes[2] != b':' || clock_bytes[5] != b':' {
        return false;
    }
    let (Some(hour), Some(minute), Some(whole_seconds)) = (
        ascii_number(&clock[0..2]),
        ascii_number(&clock[3..5]),
        ascii_number(&clock[6..8]),
    ) else {
        return false;
    };

    // An optional fraction of a second: a dot and at least one digit.
    let mut zone = after_clock;
    if let Some(after_dot) = after_clock.strip_prefix('.') {
        let digit_count = after_dot
            .bytes()
            .take_while(|byte| byte.is_ascii_digit())
            .count();
        if digit_count == 0 {
            return false;
        }
        zone = &after_dot[digit_count..];
    }

    // The time zone: `z`, or a sign, two digits for the hours and optionally two for the
    // minutes, with or without a colon. `getDateTime(true)` requires one.
    let (zone_sign, zone_hours, zone_minutes) = if zone.eq_ignore_ascii_case("z") {
        (1, 0, 0)
    } else {
        let sign = match zone.as_bytes().first() {
            Some(b'+') => 1,
            Some(b'-') => -1,
            _ => return false,
        };
        let offset = &zone[1..];
        if !offset.is_ascii() {
            return false;
        }
        let (hours_text, minutes_text) = match offset.len() {
            2 => (offset, None),
            4 => (&offset[0..2], Some(&offset[2..4])),
            5 if offset.as_bytes()[2] == b':' => (&offset[0..2], Some(&offset[3..5])),
            _ => return false,
        };
        let Some(hours) = ascii_number(hours_text) else {
            return false;
        };
        let minutes = match minutes_text {
            Some(minutes_text) => match ascii_number(minutes_text) {
                Some(minutes) => minutes,
                None => return false,
            },
            None => 0,
        };
        (sign, hours, minutes)
    };
    if zone_hours > 23 || zone_minutes > 59 {
        return false;
    }
    if hour <= 23 && minute <= 59 && whole_seconds < 60 {
        return true;
    }
    // A leap second: 23:59:60 in UTC.
    let minute_in_utc = i64::from(minute) - i64::from(zone_minutes) * zone_sign;
    let hour_in_utc =
        i64::from(hour) - i64::from(zone_hours) * zone_sign - i64::from(minute_in_utc < 0);
    (hour_in_utc == 23 || hour_in_utc == -1)
        && (minute_in_utc == 59 || minute_in_utc == -1)
        && whole_seconds < 61
}

#[cfg(test)]
mod tests {
    use super::{is_date_time, is_hex_color};

    #[test]
    fn hex_colors_are_three_or_six_hex_digits_after_a_hash() {
        for color in ["#3b82f6", "#FFF", "#a1B2c3"] {
            assert!(is_hex_color(color), "{color}");
        }
        for not_a_color in [
            "3b82f6",
            "#3b82f",
            "#ggg",
            "#3b82f6 ",
            "blue",
            "#",
            "#\u{663}\u{663}\u{663}",
        ] {
            assert!(!is_hex_color(not_a_color), "{not_a_color}");
        }
    }

    #[test]
    fn date_times_follow_ajv_formats() {
        let date_times = [
            "2026-12-12T10:00:00Z",
            "2026-12-12t10:00:00z",
            "2026-12-12 10:00:00.123+05:30",
            "2024-02-29T23:59:59-0800",
            "2026-12-12T10:00:00+05",
            "2016-12-31T23:59:60Z",
            "2016-12-31T15:59:60-08:00",
        ];
        for date_time in date_times {
            assert!(is_date_time(date_time), "{date_time}");
        }
        let not_date_times = [
            "2026-12-12",
            "2026-12-12T10:00:00",
            "2026-13-12T10:00:00Z",
            "2025-02-29T10:00:00Z",
            "2026-12-12T24:00:00Z",
            "2026-12-12T10:00:60Z",
            "2026-12-12T10:00:00.Z",
            "2026-12-12T10:00:00+24:00",
            "2026-12-12T10:00:00+05:3",
            "yesterday",
            "2026-12-12TT10:00:00Z",
        ];
        for not_a_date_time in not_date_times {
            assert!(!is_date_time(not_a_date_time), "{not_a_date_time}");
        }
    }
}
