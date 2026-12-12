//! The 12 table colors (TB-04.1, `06-data-model.md`; `palette.ts` in `packages/core-protocol`):
//! a diagram stores a table's color as one of these hex values. The core picks the next one for
//! a new table with the `auto` default table color (TB-04.3, DM-05).

/// The table colors by name, in palette order.
pub const TABLE_COLOR_PALETTE: [(&str, &str); 12] = [
    ("blue", "#2563eb"),
    ("sky", "#0284c7"),
    ("cyan", "#0891b2"),
    ("teal", "#0d9488"),
    ("green", "#16a34a"),
    ("lime", "#65a30d"),
    ("amber", "#d97706"),
    ("orange", "#ea580c"),
    ("rose", "#e11d48"),
    ("pink", "#db2777"),
    ("violet", "#7c3aed"),
    ("slate", "#475569"),
];

/// The color a new table gets with the `auto` default (TB-04.3): the palette color after the
/// last table's, in turn, so new tables are never grey. Tables with no color, or a color outside
/// the palette, are passed over; with none to go by, the first color (blue).
pub fn next_table_color<'color>(
    existing_colors: impl DoubleEndedIterator<Item = Option<&'color str>>,
) -> &'static str {
    for color in existing_colors.rev() {
        let color = color.map(str::to_lowercase).unwrap_or_default();
        if let Some(palette_index) = TABLE_COLOR_PALETTE
            .iter()
            .position(|(_, hex)| *hex == color)
        {
            return TABLE_COLOR_PALETTE[(palette_index + 1) % TABLE_COLOR_PALETTE.len()].1;
        }
    }
    TABLE_COLOR_PALETTE[0].1
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_the_color_after_the_last_palette_color() {
        assert_eq!(next_table_color(std::iter::empty()), "#2563eb");
        assert_eq!(
            next_table_color([Some("#0D9488"), None, Some("#123456")].into_iter()),
            "#16a34a"
        );
        assert_eq!(next_table_color([Some("#475569")].into_iter()), "#2563eb");
    }
}
