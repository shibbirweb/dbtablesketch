//! The changes of a text while they are collected: replacements in any order, whole lines taken
//! out, and new lines that look like the ones beside them.

use std::cmp::Reverse;
use std::ops::Range;

use rowan::TextRange;

/// Text to put in the place of other text.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TextReplacement {
    /// The bytes that go.
    pub range: Range<usize>,
    /// What comes there.
    pub insert: String,
}

pub(in crate::dbml) fn bytes(range: TextRange) -> Range<usize> {
    range.into()
}

/// Collects the changes of one text.
pub(super) struct TextChanges<'text> {
    pub(super) text: &'text str,
    replacements: Vec<TextReplacement>,
    /// Where new lines were put behind something, with the indentation of the line of a `}` that
    /// may follow on the same line.
    line_ends: Vec<(usize, String)>,
    line_end: &'static str,
    /// What one level of indentation is.
    indentation_unit: String,
}

fn is_blank(text: &str) -> bool {
    text.chars()
        .all(|character| matches!(character, ' ' | '\t' | '\r'))
}

/// How the lines of `text` end, as its first one does.
pub(in crate::dbml) fn line_end_of(text: &str) -> &'static str {
    let first_line = text.split_once('\n').map(|(line, _)| line);
    if first_line.is_some_and(|line| line.ends_with('\r')) {
        "\r\n"
    } else {
        "\n"
    }
}

impl<'text> TextChanges<'text> {
    pub(super) fn new(text: &'text str, indentation_unit: String) -> Self {
        Self {
            text,
            replacements: Vec::new(),
            line_ends: Vec::new(),
            line_end: line_end_of(text),
            indentation_unit,
        }
    }

    pub(super) fn replace(&mut self, range: Range<usize>, insert: impl Into<String>) {
        let insert = insert.into();
        if self.text[range.clone()] != insert {
            self.replacements.push(TextReplacement { range, insert });
        }
    }

    pub(super) fn insert(&mut self, at: usize, insert: impl Into<String>) {
        self.replace(at..at, insert);
    }

    // Lines.

    fn line_start(&self, at: usize) -> usize {
        self.text[..at]
            .rfind('\n')
            .map_or(0, |line_end| line_end + 1)
    }

    /// Where the line of `at` ends, before its line end.
    fn rest_of_line(&self, at: usize) -> Range<usize> {
        let length = self.text[at..].find('\n');
        at..length.map_or(self.text.len(), |length| at + length)
    }

    /// Whether only spaces stand before `at` on its line.
    pub(super) fn is_first_on_line(&self, at: usize) -> bool {
        is_blank(&self.text[self.line_start(at)..at])
    }

    /// The spaces the line of `at` begins with.
    pub(super) fn indentation_at(&self, at: usize) -> &'text str {
        let line = &self.text[self.line_start(at)..];
        let length = line.len() - line.trim_start_matches([' ', '\t']).len();
        &line[..length]
    }

    /// Whether an item of a list has a comment beside it that would go with it, or one on the line
    /// above that is about it (`remove_items`).
    pub(super) fn has_comment_beside(&self, item: &Range<usize>) -> bool {
        let is_comment = |text: &str| text.starts_with("//") || text.starts_with("/*");
        let is_space = [' ', '\t'];
        let rest = self.text[item.end..].trim_start_matches(is_space);
        if is_comment(rest) {
            return true;
        }
        if !self.is_first_on_line(item.start) {
            return false;
        }
        let after_comma = rest.strip_prefix(',').unwrap_or(rest);
        let lines_above = self.text[..self.line_start(item.start)].trim_end();
        let line_above = lines_above.rsplit('\n').next().unwrap_or_default();
        is_comment(after_comma.trim_start_matches(is_space)) || is_comment(line_above.trim_start())
    }

    /// The indentation of a line inside the block at `block_start`: that of `sibling`, a line
    /// there, else one level more than the block's.
    pub(super) fn indentation_inside(&self, block_start: usize, sibling: Option<usize>) -> String {
        match sibling.filter(|at| self.is_first_on_line(*at)) {
            Some(at) => self.indentation_at(at).to_owned(),
            None => format!(
                "{}{}",
                self.indentation_at(block_start),
                self.indentation_unit
            ),
        }
    }

    /// The writer's lines as this text has them: two spaces are a level, of which `outer_levels`
    /// are not counted, and each line begins with `indentation`.
    pub(super) fn styled(
        &self,
        lines: &[String],
        indentation: &str,
        outer_levels: usize,
    ) -> String {
        let lines = lines.iter().map(|line| {
            let words = line.trim_start_matches(' ');
            if words.is_empty() {
                return String::new();
            }
            let level = ((line.len() - words.len()) / 2).saturating_sub(outer_levels);
            let inner_indentation = self.indentation_unit.repeat(level);
            format!("{indentation}{inner_indentation}{words}").replace('\n', self.line_end)
        });
        lines.collect::<Vec<String>>().join(self.line_end)
    }

    /// Puts `lines`, which have their indentation, on lines of their own behind what ends at
    /// `at`. `block_start` is a place on the first line of the block they are in.
    pub(super) fn insert_lines_after(&mut self, at: usize, lines: &str, block_start: usize) {
        self.insert(at, format!("{}{lines}", self.line_end));
        let block_indentation = self.indentation_at(block_start).to_owned();
        self.line_ends.push((at, block_indentation));
    }

    /// Puts `lines` on lines of their own before the line that starts with what is at `at`.
    pub(super) fn insert_lines_before(&mut self, at: usize, lines: &str) {
        let own_indentation = self.indentation_at(at);
        let lines = lines.strip_prefix(own_indentation).unwrap_or(lines);
        self.insert(at, format!("{lines}{}{own_indentation}", self.line_end));
    }

    /// Puts whole blocks at the end of the text, with a blank line before each.
    pub(super) fn insert_blocks_at_the_end(&mut self, blocks: &[String]) {
        if blocks.is_empty() {
            return;
        }
        let line_end = self.line_end;
        let blank_line = line_end.repeat(2);
        let joined = blocks.join(&blank_line);
        let end = self.text.len();
        let last_lines = self.text.trim_end_matches([' ', '\t', '\r']);
        let insert = if self.text.trim().is_empty() {
            format!("{joined}{line_end}")
        } else if let Some(before) = last_lines.strip_suffix('\n') {
            let before = before.trim_end_matches([' ', '\t', '\r']);
            let gap = if before.ends_with('\n') { "" } else { line_end };
            format!("{gap}{joined}{line_end}")
        } else {
            format!("{blank_line}{joined}")
        };
        self.insert(end, insert);
    }

    /// Puts a whole block behind the one that ends at `at`, with a blank line before it.
    pub(super) fn insert_block_after(&mut self, at: usize, block: &str) {
        self.insert(at, format!("{}{block}", self.line_end.repeat(2)));
    }

    /// Puts a whole block before the one that starts at `at`, with a blank line behind it.
    pub(super) fn insert_block_before(&mut self, at: usize, block: &str) {
        self.insert(at, format!("{block}{}", self.line_end.repeat(2)));
    }

    /// Whether what ends at `at` is taken out.
    pub(super) fn is_deleted(&self, at: usize) -> bool {
        self.replacements.iter().any(|change| {
            change.insert.is_empty() && change.range.start < at && at <= change.range.end
        })
    }

    /// The bytes that go with a node on lines of its own: its lines whole, or only the node when
    /// something else stands on them.
    fn lines_of(&self, node: &Range<usize>) -> Range<usize> {
        let line_start = self.line_start(node.start);
        let rest = self.rest_of_line(node.end);
        let is_first = is_blank(&self.text[line_start..node.start]);
        let is_last = is_blank(&self.text[rest.clone()]);
        if is_first && is_last {
            if rest.end < self.text.len() {
                return line_start..rest.end + 1;
            }
            // The last line of a text goes with the line end before it.
            let before = self.text[..line_start].strip_suffix('\n');
            let before = before.map(|before| before.strip_suffix('\r').unwrap_or(before));
            return before.map_or(0, str::len)..self.text.len();
        }
        if is_last {
            let before = self.text[..node.start].trim_end_matches([' ', '\t']);
            return before.len()..node.end;
        }
        let after = self.text[node.end..].trim_start_matches([' ', '\t']);
        node.start..self.text.len() - after.len()
    }

    /// Takes a node out with its lines.
    pub(super) fn delete_lines(&mut self, node: Range<usize>) {
        let lines = self.lines_of(&node);
        self.replace(lines, "");
    }

    /// Takes a node out with its lines and gives its text, with the changes made in it so far.
    pub(super) fn take_lines(&mut self, node: Range<usize>) -> String {
        let is_inside = |change: &TextReplacement| {
            node.start <= change.range.start && change.range.end <= node.end
        };
        let (mut inside, others): (Vec<_>, Vec<_>) = std::mem::take(&mut self.replacements)
            .into_iter()
            .partition(is_inside);
        self.replacements = others;
        inside.sort_by_key(|change| (change.range.start, change.range.end));
        let taken = replaced(self.text, node.clone(), &inside);
        self.delete_lines(node);
        taken.trim_end_matches([' ', '\t']).to_owned()
    }

    // Lists.

    /// Takes the items of `is_removed` out of a list, each with one comma. `gap_text` between them
    /// stays when it holds a comment or a line end.
    pub(super) fn remove_items(&mut self, items: &[Range<usize>], is_removed: &[bool]) {
        for (place, item) in items.iter().enumerate() {
            if !is_removed.get(place).copied().unwrap_or(false) {
                continue;
            }
            let previous_end = place
                .checked_sub(1)
                .and_then(|before| items.get(before))
                .map(|before| before.end);
            let next_start = items.get(place + 1).map(|next| next.start);
            let is_plain = |gap: &Range<usize>| {
                self.text[gap.clone()]
                    .chars()
                    .all(|character| matches!(character, ' ' | '\t' | ','))
            };
            let has_kept_before = is_removed[..place].contains(&false);
            let gap_before = previous_end.map(|end| end..item.start);
            let gap_after = next_start.map(|start| item.end..start);
            if has_kept_before && let Some(gap) = gap_before.clone().filter(is_plain) {
                self.replace(gap.start..item.end, "");
            } else if !has_kept_before && let Some(gap) = gap_after.clone().filter(is_plain) {
                self.replace(item.start..gap.end, "");
            } else if let Some(gap) = &gap_after
                && let Some(comma) = comma_in(self.text, gap)
            {
                self.remove_item_with_its_line(item.start..comma + 1);
            } else {
                if has_kept_before
                    && let Some(gap) = &gap_before
                    && let Some(comma) = comma_in(self.text, gap)
                {
                    self.replace(comma..comma + 1, "");
                }
                self.remove_item_with_its_line(item.clone());
            }
        }
    }

    /// Takes out an item of a list over several lines, and its line with the comment on it when
    /// nothing else stands there.
    fn remove_item_with_its_line(&mut self, item: Range<usize>) {
        let rest = self.rest_of_line(item.end);
        let rest_text = self.text[rest.clone()].trim_start_matches([' ', '\t']);
        let has_only_comment = is_blank(rest_text) || rest_text.starts_with("//");
        if self.is_first_on_line(item.start) && has_only_comment && rest.end < self.text.len() {
            self.replace(self.line_start(item.start)..rest.end + 1, "");
        } else {
            self.replace(item, "");
        }
    }

    // The end.

    /// The replacements in text order, none touching another. What was changed inside something
    /// that goes is left out; new text at its edges stays.
    pub(super) fn finish(mut self) -> Vec<TextReplacement> {
        let mut closed: Vec<usize> = Vec::new();
        for (at, block_indentation) in std::mem::take(&mut self.line_ends) {
            let rest = &self.text[self.rest_of_line(at)];
            let is_before_brace = rest.trim_start_matches([' ', '\t']).starts_with('}');
            if is_before_brace && !closed.contains(&at) {
                closed.push(at);
                self.insert(at, format!("{}{block_indentation}", self.line_end));
            }
        }
        // Stable: what was put at one place stays in the order it was put there. Of two that start
        // at one place, the longer one has the other inside.
        self.replacements.sort_by_key(|change| {
            let length = change.range.len();
            (change.range.start, length > 0, Reverse(length))
        });
        let mut finished: Vec<TextReplacement> = Vec::new();
        for change in self.replacements {
            match finished.last_mut() {
                Some(last) if change.range.start < last.range.end => {
                    if change.range.end > last.range.end {
                        last.range.end = change.range.end;
                        last.insert.push_str(&change.insert);
                    }
                }
                Some(last) if change.range.start == last.range.end => {
                    last.range.end = change.range.end;
                    last.insert.push_str(&change.insert);
                }
                _ => finished.push(change),
            }
        }
        finished
    }
}

/// The place of the first comma in `gap` that is in no comment.
fn comma_in(text: &str, gap: &Range<usize>) -> Option<usize> {
    let mut at = gap.start;
    while at < gap.end {
        let rest = &text[at..gap.end];
        if rest.starts_with("//") {
            at += rest.find('\n')?;
        } else if rest.starts_with("/*") {
            at += rest.find("*/")? + 2;
        } else if rest.starts_with(',') {
            return Some(at);
        } else {
            at += rest.chars().next()?.len_utf8();
        }
    }
    None
}

/// The part `range` of `text` with `changes` made, which are in order and inside it.
pub(in crate::dbml) fn replaced(
    text: &str,
    range: Range<usize>,
    changes: &[TextReplacement],
) -> String {
    let mut changed = String::with_capacity(range.len());
    let mut copied_to = range.start;
    for change in changes {
        if change.range.start < copied_to {
            continue;
        }
        changed.push_str(&text[copied_to..change.range.start]);
        changed.push_str(&change.insert);
        copied_to = change.range.end;
    }
    changed.push_str(&text[copied_to..range.end]);
    changed
}
