//! Dates and times as `meta` stores them: JavaScript's `Date.prototype.toISOString`, such as
//! `2026-12-12T09:30:00.000Z`, from milliseconds since the Unix epoch.

/// The RFC 3339 text of a time in milliseconds since the Unix epoch, in UTC with milliseconds.
pub fn iso_timestamp(milliseconds_since_epoch: u64) -> String {
    let milliseconds = milliseconds_since_epoch % 1000;
    let seconds_since_epoch = milliseconds_since_epoch / 1000;
    let days_since_epoch = seconds_since_epoch / 86_400;
    let seconds_of_day = seconds_since_epoch % 86_400;
    let (year, month, day) = civil_date_from_days(days_since_epoch);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{milliseconds:03}Z",
        seconds_of_day / 3600,
        seconds_of_day % 3600 / 60,
        seconds_of_day % 60,
    )
}

/// Year, month and day of a day count since 1970-01-01 (Howard Hinnant's `civil_from_days`).
pub(crate) fn civil_date_from_days(days_since_epoch: u64) -> (u64, u64, u64) {
    let shifted_days = days_since_epoch + 719_468;
    let era = shifted_days / 146_097;
    let day_of_era = shifted_days % 146_097;
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_from_march = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_from_march + 2) / 5 + 1;
    let month = if month_from_march < 10 {
        month_from_march + 3
    } else {
        month_from_march - 9
    };
    let year = year_of_era + era * 400 + u64::from(month <= 2);
    (year, month, day)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_times_as_javascript_does() {
        assert_eq!(iso_timestamp(0), "1970-01-01T00:00:00.000Z");
        // new Date(Date.UTC(2026, 11, 12, 9, 30, 5, 7)).toISOString()
        assert_eq!(iso_timestamp(1_797_067_805_007), "2026-12-12T09:30:05.007Z");
        // A leap day.
        assert_eq!(iso_timestamp(951_782_400_000), "2000-02-29T00:00:00.000Z");
    }
}
