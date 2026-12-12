//! File names for saved diagrams (`docs/plans/06-data-model.md`, File format), as
//! `packages/file-format/src/file-name.ts` writes them: plain loops, so a long run of spaces or
//! dots in a name stays linear.

use super::FILE_EXTENSION;
use super::string_formats::is_javascript_whitespace;

/// The most characters (Unicode code points, as the TypeScript loop counts them) a base name
/// keeps.
const LONGEST_BASE_NAME: usize = 120;

/// The base name when nothing of the diagram's name is left.
const EMPTY_NAME_FALLBACK: &str = "diagram";

/// Characters some file system rejects in a file name.
const CHARACTERS_FILE_SYSTEMS_REJECT: [char; 9] = ['/', '\\', ':', '*', '?', '"', '<', '>', '|'];

fn is_control_character(character: char) -> bool {
    u32::from(character) < 0x20 || character == '\u{7f}'
}

fn is_trimmed(character: char) -> bool {
    character == '.' || is_javascript_whitespace(character)
}

/// The characters without leading and trailing whitespace and dots.
fn trim_dots_and_whitespace(characters: &[char]) -> &[char] {
    let start = characters
        .iter()
        .position(|&character| !is_trimmed(character))
        .unwrap_or(characters.len());
    let end = characters
        .iter()
        .rposition(|&character| !is_trimmed(character))
        .map_or(start, |last| last + 1);
    &characters[start..end]
}

/// The suggested file name for a diagram (`diagramFileName`): its name, made safe for every file
/// system, plus `.dbts.json`.
pub fn diagram_file_name(diagram_name: &str) -> String {
    let mut safe: Vec<char> = Vec::with_capacity(diagram_name.len());
    for character in diagram_name.chars() {
        if is_javascript_whitespace(character) {
            if safe.last() != Some(&' ') {
                safe.push(' ');
            }
        } else if CHARACTERS_FILE_SYSTEMS_REJECT.contains(&character)
            || is_control_character(character)
        {
            safe.push('-');
        } else {
            safe.push(character);
        }
    }
    let trimmed = trim_dots_and_whitespace(&safe);
    let shortened = &trimmed[..trimmed.len().min(LONGEST_BASE_NAME)];
    let base_name: String = trim_dots_and_whitespace(shortened).iter().collect();
    let base_name = if base_name.is_empty() {
        EMPTY_NAME_FALLBACK
    } else {
        base_name.as_str()
    };
    format!("{base_name}{FILE_EXTENSION}")
}

#[cfg(test)]
mod tests {
    use super::diagram_file_name;

    #[test]
    fn a_diagram_file_name_is_its_name_made_safe_plus_the_extension() {
        let cases = [
            ("Blog", "Blog.dbts.json".to_owned()),
            (
                "Sales: Q1/Q2 \"draft\"?",
                "Sales- Q1-Q2 -draft--.dbts.json".to_owned(),
            ),
            ("  ..hidden. ", "hidden.dbts.json".to_owned()),
            ("tab\there\u{7}", "tab here-.dbts.json".to_owned()),
            ("", "diagram.dbts.json".to_owned()),
            ("...", "diagram.dbts.json".to_owned()),
            (&"x".repeat(300), format!("{}.dbts.json", "x".repeat(120))),
            ("Café 数据库", "Café 数据库.dbts.json".to_owned()),
            ("\u{feff}a\u{85}b", "a\u{85}b.dbts.json".to_owned()),
        ];
        for (diagram_name, expected) in cases {
            assert_eq!(
                diagram_file_name(diagram_name),
                expected,
                "{diagram_name:?}"
            );
        }
    }

    #[test]
    fn the_limit_counts_code_points_and_trims_again_after_cutting() {
        let name = format!("{}. b", "数".repeat(119));
        assert_eq!(
            diagram_file_name(&name),
            format!("{}.dbts.json", "数".repeat(119))
        );
    }

    #[test]
    fn long_runs_of_spaces_tabs_or_dots_stay_linear() {
        let tabs_and_dots = format!("{}a{}", "\t".repeat(50_000), ".".repeat(50_000));
        assert_eq!(diagram_file_name(&tabs_and_dots), "a.dbts.json");
        let spaces = format!("a{}b{}", " ".repeat(50_000), " .".repeat(50_000));
        assert_eq!(diagram_file_name(&spaces), "a b.dbts.json");
    }
}
