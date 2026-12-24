//! Edits of the DBML text. The protocol counts places in UTF-16 units, as editors do; the core
//! counts bytes. [`TextEdit::from_changes`], [`TextEdit::to_changes`] and [`byte_offset`] convert.
//!
//! An undo step keeps its edits, not two whole texts. The text may have changed since without a
//! step of its own (a comment), so [`TextEdit::after`] finds where the step's edit belongs now.

use serde::{Deserialize, Serialize};

#[cfg(feature = "dbml-import")]
use crate::dbml::TextReplacement;
use crate::protocol::TextChange;

/// Text replaced by other text, at a byte of the text before the edit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Replacement {
    from: usize,
    removed: String,
    insert: String,
}

impl Replacement {
    /// The byte after the last one replaced.
    fn to(&self) -> usize {
        self.from + self.removed.len()
    }

    /// Without the text that stays at its start and end.
    fn trimmed(mut self) -> Self {
        let same_start: usize = self
            .removed
            .chars()
            .zip(self.insert.chars())
            .take_while(|(removed, insert)| removed == insert)
            .map(|(character, _)| character.len_utf8())
            .sum();
        self.from += same_start;
        self.removed.drain(..same_start);
        self.insert.drain(..same_start);
        let same_end: usize = self
            .removed
            .chars()
            .rev()
            .zip(self.insert.chars().rev())
            .take_while(|(removed, insert)| removed == insert)
            .map(|(character, _)| character.len_utf8())
            .sum();
        self.removed.truncate(self.removed.len() - same_end);
        self.insert.truncate(self.insert.len() - same_end);
        self
    }

    /// Whether all of this stands before `other`. Two inserts at one place have no order.
    fn is_before(&self, other: &Self) -> bool {
        self.to() < other.from
            || (self.to() == other.from && !(self.removed.is_empty() && other.removed.is_empty()))
    }
}

/// One edit of the text: replacements in text order, all placed in the text before the edit.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TextEdit {
    replacements: Vec<Replacement>,
}

/// The byte of each of `units`, places in UTF-16 units in rising order. `None` when they are not,
/// go past the end or cut a character in two.
fn byte_offsets(text: &str, units: impl Iterator<Item = u32>) -> Option<Vec<usize>> {
    let mut offsets = Vec::new();
    let mut units = units.peekable();
    if text.is_ascii() {
        let mut last = 0;
        for unit in units {
            let offset = usize::try_from(unit).ok()?;
            if offset < last || offset > text.len() {
                return None;
            }
            last = offset;
            offsets.push(offset);
        }
        return Some(offsets);
    }
    let mut units_before = 0;
    let characters = text
        .char_indices()
        .map(|(offset, character)| (offset, character.len_utf16() as u32));
    for (offset, unit_count) in characters.chain(std::iter::once((text.len(), 0))) {
        while units.next_if_eq(&units_before).is_some() {
            offsets.push(offset);
        }
        if units.peek().is_none() {
            return Some(offsets);
        }
        units_before += unit_count;
    }
    None
}

/// The byte of a place in UTF-16 units; `None` past the end and inside of a character.
#[cfg(feature = "dbml-import")]
pub(super) fn byte_offset(text: &str, unit: u32) -> Option<usize> {
    byte_offsets(text, std::iter::once(unit))?.first().copied()
}

/// How many lines at the start of `old` and `new` differ before both go on with the same two lines,
/// or end; all of them when that is far away.
fn differing_lines(old: &[&str], new: &[&str]) -> (usize, usize) {
    const FARTHEST: usize = 200;
    for distance in 1..=FARTHEST.min(old.len() + new.len()) {
        for removed in distance.saturating_sub(new.len())..=distance.min(old.len()) {
            let (old_rest, new_rest) = (&old[removed..], &new[distance - removed..]);
            if old_rest.iter().take(2).eq(new_rest.iter().take(2)) {
                return (removed, distance - removed);
            }
        }
    }
    (old.len(), new.len())
}

/// How many UTF-16 units `text` has.
pub(super) fn unit_count(text: &str) -> u32 {
    text.chars()
        .map(|character| character.len_utf16() as u32)
        .sum()
}

impl TextEdit {
    /// The edit `changes` describe in `text`. `None` when they are not in text order, overlap, go
    /// past the end or cut a character in two.
    pub fn from_changes(text: &str, changes: &[TextChange]) -> Option<Self> {
        let units = changes.iter().flat_map(|change| [change.from, change.to]);
        let offsets = byte_offsets(text, units)?;
        let replacements = changes
            .iter()
            .zip(offsets.as_chunks().0)
            .map(|(change, [from, to])| {
                Some(Replacement {
                    from: *from,
                    removed: text.get(*from..*to)?.to_owned(),
                    insert: change.insert.clone(),
                })
            })
            .collect::<Option<_>>()?;
        Some(Self { replacements })
    }

    /// The edit that makes `before` into `after`, line by line: what differs is told apart as long
    /// as the same lines follow soon.
    pub fn between(before: &str, after: &str) -> Self {
        let old: Vec<&str> = before.split_inclusive('\n').collect();
        let new: Vec<&str> = after.split_inclusive('\n').collect();
        let pairs = old.iter().rev().zip(new.iter().rev());
        let same_at_end = pairs.take_while(|(old, new)| old == new).count();
        let mut old = &old[..old.len() - same_at_end];
        let mut new = &new[..new.len() - same_at_end];
        let mut replacements = Vec::new();
        let mut from = 0;
        while !old.is_empty() || !new.is_empty() {
            let same = old.iter().zip(new).take_while(|(old, new)| old == new);
            let same = same.count();
            from += old[..same].iter().map(|line| line.len()).sum::<usize>();
            (old, new) = (&old[same..], &new[same..]);
            let (removed_count, inserted_count) = differing_lines(old, new);
            let removed = old[..removed_count].concat();
            let insert = new[..inserted_count].concat();
            (old, new) = (&old[removed_count..], &new[inserted_count..]);
            let end = from + removed.len();
            if removed != insert {
                let replacement = Replacement {
                    from,
                    removed,
                    insert,
                };
                replacements.push(replacement.trimmed());
            }
            from = end;
        }
        Self { replacements }
    }

    /// The edit that makes these replacements, which are in text order and apart from each other.
    #[cfg(feature = "dbml-import")]
    pub fn from_replacements(text: &str, replacements: &[TextReplacement]) -> Self {
        let replacements = replacements.iter().map(|one| Replacement {
            from: one.range.start,
            removed: text[one.range.clone()].to_owned(),
            insert: one.insert.clone(),
        });
        Self {
            replacements: replacements.collect(),
        }
    }

    /// The edit as the protocol has it; `text` is the text before it.
    pub fn to_changes(&self, text: &str) -> Vec<TextChange> {
        let mut counted_to = 0;
        let mut units = 0;
        self.replacements
            .iter()
            .map(|replacement| {
                units += unit_count(&text[counted_to..replacement.from]);
                counted_to = replacement.from;
                TextChange {
                    from: units,
                    to: units + unit_count(&replacement.removed),
                    insert: replacement.insert.clone(),
                }
            })
            .collect()
    }

    /// Whether the edit leaves the text as it is.
    pub fn is_empty(&self) -> bool {
        self.replacements
            .iter()
            .all(|replacement| replacement.removed == replacement.insert)
    }

    /// `text` with the edit made.
    pub fn apply(&self, text: &str) -> String {
        let inserted: usize = self.replacements.iter().map(|one| one.insert.len()).sum();
        let mut changed = String::with_capacity(text.len() + inserted);
        let mut copied_to = 0;
        for replacement in &self.replacements {
            changed.push_str(&text[copied_to..replacement.from]);
            changed.push_str(&replacement.insert);
            copied_to = replacement.to();
        }
        changed.push_str(&text[copied_to..]);
        changed
    }

    /// The edit that takes this one back.
    pub fn taken_back(&self) -> Self {
        let (mut inserted, mut removed) = (0, 0);
        let turn = |replacement: &Replacement| {
            let from = replacement.from + inserted - removed;
            inserted += replacement.insert.len();
            removed += replacement.removed.len();
            Replacement {
                from,
                removed: replacement.insert.clone(),
                insert: replacement.removed.clone(),
            }
        };
        Self {
            replacements: self.replacements.iter().map(turn).collect(),
        }
    }

    /// This edit and then `next`, an edit of the text after it, as one that changes as little as it
    /// can: what was typed and taken away again is not in it.
    pub fn then(&self, next: &Self) -> Self {
        let mut replacements = Vec::new();
        let mut first = self.taken_back().replacements.into_iter().peekable();
        let mut second = next.replacements.iter().cloned().peekable();
        // The bytes this edit added in front of the place reached, less those it took away.
        let (mut inserted, mut removed) = (0, 0);
        loop {
            // What touches each other in the text between the two edits becomes one replacement.
            let starts = [first.peek(), second.peek()].into_iter().flatten();
            let Some(start) = starts.map(|part| part.from).min() else {
                break;
            };
            let (mut firsts, mut seconds) = (Vec::new(), Vec::new());
            let mut end = start;
            loop {
                if let Some(part) = first.next_if(|part| part.from <= end) {
                    end = end.max(part.to());
                    firsts.push(part);
                } else if let Some(part) = second.next_if(|part| part.from <= end) {
                    end = end.max(part.to());
                    seconds.push(part);
                } else {
                    break;
                }
            }
            // Each byte between is in a part of one of them.
            let mut between = vec![0; end - start];
            for part in firsts.iter().chain(&seconds) {
                let place = part.from - start;
                between[place..place + part.removed.len()].copy_from_slice(part.removed.as_bytes());
            }
            let from = start + removed - inserted;
            for part in &firsts {
                inserted += part.removed.len();
                removed += part.insert.len();
            }
            let replacement = Replacement {
                from,
                removed: replaced_in(&between, start, &firsts),
                insert: replaced_in(&between, start, &seconds),
            };
            let replacement = replacement.trimmed();
            if !(replacement.removed.is_empty() && replacement.insert.is_empty()) {
                replacements.push(replacement);
            }
        }
        Self { replacements }
    }

    /// This edit as it is once `other`, an edit of the same text, was made. `None` when both
    /// change the same place.
    pub fn after(&self, other: &Self) -> Option<Self> {
        let mut moved = Vec::with_capacity(self.replacements.len());
        let mut others = other.replacements.iter().peekable();
        let (mut inserted, mut removed) = (0, 0);
        for replacement in &self.replacements {
            while let Some(before) = others.next_if(|next| next.is_before(replacement)) {
                inserted += before.insert.len();
                removed += before.removed.len();
            }
            if others
                .peek()
                .is_some_and(|next| !replacement.is_before(next))
            {
                return None;
            }
            moved.push(Replacement {
                from: replacement.from + inserted - removed,
                ..replacement.clone()
            });
        }
        Some(Self {
            replacements: moved,
        })
    }

    /// This edit as it is once `other`, an edit of the same text, was made. What both change stays
    /// as `other` has it, and of two inserts at one place this one goes behind.
    pub fn after_where_free(&self, other: &Self) -> Self {
        let mut moved = Vec::with_capacity(self.replacements.len());
        let mut others = other.replacements.iter().peekable();
        let (mut inserted, mut removed) = (0, 0);
        for replacement in &self.replacements {
            let is_passed = |next: &&Replacement| {
                let is_same_place = next.from == replacement.from && next.removed.is_empty();
                next.is_before(replacement) || (is_same_place && replacement.removed.is_empty())
            };
            while let Some(before) = others.next_if(is_passed) {
                inserted += before.insert.len();
                removed += before.removed.len();
            }
            let is_free = others.peek().is_none_or(|next| replacement.is_before(next));
            if is_free {
                moved.push(Replacement {
                    from: replacement.from + inserted - removed,
                    ..replacement.clone()
                });
            }
        }
        Self {
            replacements: moved,
        }
    }
}

/// The text `bytes`, which starts at `start`, with `parts` replaced.
fn replaced_in(bytes: &[u8], start: usize, parts: &[Replacement]) -> String {
    let mut replaced = Vec::with_capacity(bytes.len());
    let mut copied_to = 0;
    for part in parts {
        replaced.extend_from_slice(&bytes[copied_to..part.from - start]);
        replaced.extend_from_slice(part.insert.as_bytes());
        copied_to = part.to() - start;
    }
    replaced.extend_from_slice(&bytes[copied_to..]);
    String::from_utf8(replaced).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn change(from: u32, to: u32, insert: &str) -> TextChange {
        TextChange {
            from,
            to,
            insert: insert.to_string(),
        }
    }

    fn edited(text: &str, changes: &[TextChange]) -> Option<String> {
        let edit = TextEdit::from_changes(text, changes)?;
        assert_eq!(edit.to_changes(text), changes, "the places come back");
        Some(edit.apply(text))
    }

    #[test]
    fn places_count_utf16_units_also_behind_emoji_and_other_letters() {
        // One unit and two bytes, two units and four bytes, one unit and three bytes.
        let text = "é😀漢 id int";
        assert_eq!(
            edited(text, &[change(0, 1, "e"), change(5, 7, "key")]).as_deref(),
            Some("e😀漢 key int")
        );
        assert_eq!(
            edited(text, &[change(11, 11, " [pk]")]).as_deref(),
            Some("é😀漢 id int [pk]")
        );
    }

    #[test]
    fn places_that_make_no_sense_are_refused() {
        for text in ["é😀 abc", "abcdefg"] {
            assert_eq!(edited(text, &[change(7, 9, "")]), None, "past the end");
            assert_eq!(edited(text, &[change(3, 1, "")]), None, "backwards");
            let unordered = [change(4, 5, ""), change(0, 1, "")];
            assert_eq!(edited(text, &unordered), None, "not in order");
            let overlapping = [change(0, 4, ""), change(3, 5, "")];
            assert_eq!(edited(text, &overlapping), None, "overlapping");
        }
        assert_eq!(edited("é😀", &[change(2, 2, "x")]), None, "inside an emoji");
    }

    #[test]
    fn an_edit_is_taken_back_exactly() {
        let before = "Table a {\r\n  id int // é\r\n}\n";
        let edit = TextEdit::from_changes(before, &[change(6, 7, "users"), change(13, 13, "x")])
            .expect("an edit");
        let after = edit.apply(before);
        assert_eq!(after, "Table users {\r\n  xid int // é\r\n}\n");
        let taken_back = edit.taken_back();
        assert_eq!(taken_back.apply(&after), before);
        assert_eq!(taken_back.taken_back(), edit);
    }

    #[test]
    fn edits_of_different_places_end_at_the_same_text_in_both_orders() {
        let text = "one two three";
        let edit = |changes: &[TextChange]| TextEdit::from_changes(text, changes).expect("an edit");
        let first = edit(&[change(0, 3, "> 1"), change(7, 7, "nd")]);
        let second = edit(&[change(3, 3, ","), change(4, 7, "seco"), change(8, 13, "3")]);
        let first_after = first.after(&second).expect("nothing in common");
        let second_after = second.after(&first).expect("nothing in common");
        assert_eq!(second_after.apply(&first.apply(text)), "> 1, second 3");
        assert_eq!(first_after.apply(&second.apply(text)), "> 1, second 3");
    }

    #[test]
    fn two_edits_become_one_that_changes_as_little_as_it_can() {
        let text = "a é b 😀 c d";
        let units = unit_count(text);
        let mut count = 0;
        for from in 0..units {
            for to in from..=units {
                let Some(first) = TextEdit::from_changes(text, &[change(from, to, "é1😀")])
                else {
                    continue;
                };
                let between = first.apply(text);
                for place in 0..=unit_count(&between) {
                    let end = unit_count(&between);
                    let changes = [change(place, place, "x"), change(end, end, "é")];
                    let Some(second) = TextEdit::from_changes(&between, &changes) else {
                        continue;
                    };
                    let both = first.then(&second);
                    let after = second.apply(&between);
                    assert_eq!(both.apply(text), after);
                    assert_eq!(both.taken_back().apply(&after), text);
                    count += 1;
                }
                assert_eq!(first.then(&first.taken_back()), TextEdit::default());
            }
        }
        assert!(count > 500);
    }

    #[test]
    fn edits_of_the_same_place_have_no_order() {
        let edit = |from, to, insert| {
            TextEdit::from_changes("abcdef", &[change(from, to, insert)]).expect("an edit")
        };
        for (first, second) in [
            (edit(0, 3, ""), edit(1, 2, "x")),
            (edit(2, 2, "x"), edit(2, 2, "y")),
            (edit(1, 4, "x"), edit(3, 6, "")),
        ] {
            assert_eq!(first.after(&second), None);
            assert_eq!(second.after(&first), None);
        }
        assert!(edit(1, 3, "x").after(&edit(3, 3, "y")).is_some());

        // Where an edit has to go on, the other one keeps what both change.
        let both = |first: &TextEdit, second: &TextEdit| {
            second.after_where_free(first).apply(&first.apply("abcdef"))
        };
        assert_eq!(both(&edit(2, 2, "x"), &edit(2, 2, "y")), "abxycdef");
        assert_eq!(both(&edit(1, 4, "x"), &edit(3, 6, "")), "axef");
        assert_eq!(both(&edit(0, 1, "é"), &edit(3, 4, "D")), "ébcDef");
    }

    #[test]
    fn the_edit_between_two_texts_tells_what_differs_line_by_line() {
        let before =
            "Table a {\n  id int\n  name text\n}\n\nTable b {\n  id int\n}\n\nRef: a.id > b.id\n";
        let changes = |after: &str| {
            let edit = TextEdit::between(before, after);
            assert_eq!(edit.apply(before), after);
            assert_eq!(edit.taken_back().apply(after), before);
            edit.to_changes(before)
        };
        assert_eq!(changes(before), []);
        // A name in two places is two small edits.
        let renamed = before.replace("Table b", "Table é").replace("> b.", "> é.");
        let named_at = before.find("b {").expect("it") as u32;
        let used_at = before.rfind("b.id").expect("it") as u32;
        assert_eq!(
            changes(&renamed),
            [
                change(named_at, named_at + 1, "é"),
                change(used_at, used_at + 1, "é")
            ]
        );
        assert_eq!(changes(&before.replace("  name text\n", "")).len(), 1);
        assert_eq!(changes("").len(), 1);
        let lines: Vec<&str> = before.split_inclusive('\n').collect();
        for from in 0..lines.len() {
            for to in 0..lines.len() {
                // Moved, left out, doubled and without the last line end.
                let mut moved = lines.clone();
                let line = moved.remove(from);
                moved.insert(to, line);
                changes(&moved.concat());
                changes(&lines[from..].concat());
                changes(&[&lines[..to], &lines[from..]].concat().concat());
                changes(moved.concat().trim_end());
            }
        }
        // Texts with nothing in common, longer than the search looks ahead.
        let many = |word: &str| {
            (0..500)
                .map(|line| format!("{word} {line}\n"))
                .collect::<String>()
        };
        let edit = TextEdit::between(&many("a"), &many("b"));
        assert_eq!(edit.apply(&many("a")), many("b"));
    }
}
