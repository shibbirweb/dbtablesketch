#!/usr/bin/env node
// Checks a split-plan-skill plan folder (README.md plus part-NN-<slug>.md files) against the templates.
// Usage: node scripts/validate_plan.js <plan-folder>
// Prints "OK: ..." and exits 0, or prints "FAIL" and one "file: problem" line per problem and exits 1.
// Exits 2 when the folder or its README cannot be read.
'use strict';

const fs = require('fs');
const path = require('path');

const EM_DASH = String.fromCharCode(0x2014);

const README_HEADINGS = [
  'How to start a part',
  'Base',
  'Rules for every part',
  'Shared result files',
  'Parts',
  'Status',
  'Decisions',
  'Handoff',
];

const PART_HEADINGS = [
  'Goal',
  'Read first',
  'Known facts',
  'Steps',
  'Done when',
  'Review before ending',
];

// Delivery mode (references/delivery-mode.md): a README that names that file is a delivery
// plan, whose part files also have a Code section between Known facts and Steps.
const DELIVERY_MARKER = 'delivery-mode.md';
const DELIVERY_PART_HEADINGS = [
  'Goal',
  'Read first',
  'Known facts',
  'Code',
  'Steps',
  'Done when',
  'Review before ending',
];
// Pull request and Issue belong to the optional sync with a hosted remote, so only Branch
// and Model are required; an Issue column, when there is one, is checked like the others.
const DELIVERY_BASE_ROWS = [
  'Branch',
];
const DELIVERY_PART_COLUMNS = [
  'model',
];
const DELIVERY_OPTIONAL_COLUMNS = [
  'issue',
];
const CODE_PLACEHOLDER = /to be written just before this part starts/i;

const HANDOFF_FIELDS = [
  'Done',
  'Left',
  'Decisions',
  'Files',
  'Open questions',
];

const PART_ID = /^\d+[a-z]?$/i;
const PART_FILE = /^part-(\d{2,})([a-z]?)-[^/]+\.md$/;
const START_LINE = /^Continue\s+\S.*\s+part\s+N\s+from\s+\S*README\.md\.?$/;

// "02b", "2B" and "2b" are the same part id.
function partId(text) {
  return text.toLowerCase().replace(/^0+(?=\d)/, '');
}

function normalize(text) {
  return text.toLowerCase().replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();
}

// Splits a markdown file into lines, marking the lines inside fenced code blocks,
// so a heading or list shown as an example in a code block is not read as structure.
function parseLines(text) {
  const lines = text.split(/\r?\n/);
  let fence = null;
  return lines.map(line => {
    const trimmed = line.trim();
    const marker = trimmed.match(/^(`{3,}|~{3,})/);
    if (marker) {
      if (fence === null) {
        fence = marker[1][0];
        return {text: line, code: true, fenceEdge: true};
      }
      if (marker[1][0] === fence) {
        fence = null;
        return {text: line, code: true, fenceEdge: true};
      }
    }
    return {text: line, code: fence !== null, fenceEdge: false};
  });
}

function headingsOf(lines) {
  const out = [];
  lines.forEach((line, index) => {
    if (line.code) {
      return;
    }
    const m = line.text.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (m) {
      out.push({level: m[1].length, text: m[2], index});
    }
  });
  return out;
}

// Finds each required H2 by its text (case-insensitive prefix, so "Known facts (2026-01-15)"
// matches "Known facts"), reports missing and out-of-order ones, and returns the sections.
function checkHeadings(file, lines, required, problems) {
  const h2 = headingsOf(lines).filter(h => h.level === 2);
  const sections = {};
  let lastPos = -1;
  let lastName = null;
  required.forEach(name => {
    const want = normalize(name);
    const pos = h2.findIndex(h => normalize(h.text).startsWith(want));
    if (pos < 0) {
      problems.push(`${file}: missing heading "## ${name}"`);
      return;
    }
    if (pos < lastPos) {
      problems.push(`${file}: heading "## ${name}" is out of order (it should come after "## ${lastName}")`);
    } else {
      lastPos = pos;
      lastName = name;
    }
    const start = h2[pos].index;
    const next = headingsOf(lines).find(h => h.index > start && h.level <= 2);
    sections[name] = lines.slice(start + 1, next ? next.index : lines.length);
  });
  return sections;
}

function plainLines(section) {
  return (section || []).filter(l => !l.code).map(l => l.text);
}

function splitRow(row) {
  let inner = row.trim();
  if (inner.startsWith('|')) {
    inner = inner.slice(1);
  }
  if (inner.endsWith('|')) {
    inner = inner.slice(0, -1);
  }
  return inner.split('|').map(cell => cell.trim());
}

function readTable(section) {
  const rows = plainLines(section).filter(t => t.trim().startsWith('|'));
  if (rows.length < 2) {
    return null;
  }
  const header = splitRow(rows[0]).map(normalize);
  const body = rows.slice(1).filter(r => !/^\s*\|?\s*:?-{3,}/.test(r)).map(splitRow);
  return {header, body};
}

function checkReadme(readmeText, problems) {
  const file = 'README.md';
  const lines = parseLines(readmeText);
  const headings = headingsOf(lines);
  const h1 = headings.filter(h => h.level === 1);
  if (h1.length !== 1) {
    problems.push(`${file}: expected one "# <title>" heading, found ${h1.length}`);
  } else {
    if (headings[0] !== h1[0]) {
      problems.push(`${file}: the "# <title>" heading must come first`);
    }
    const firstH2 = headings.find(h => h.level === 2);
    const goal = lines
      .slice(h1[0].index + 1, firstH2 ? firstH2.index : lines.length)
      .filter(l => !l.code && l.text.trim() !== '');
    if (goal.length === 0) {
      problems.push(`${file}: no goal line under the title`);
    }
  }
  const sections = checkHeadings(file, lines, README_HEADINGS, problems);

  if (sections['How to start a part']) {
    const found = sections['How to start a part'].some(l => l.code && !l.fenceEdge && START_LINE.test(l.text.trim()));
    if (!found) {
      problems.push(`${file}: no start line in a code block under "## How to start a part" ` +
        '(expected "Continue <task> part N from <folder>/README.md.")');
    }
  }

  if (sections.Handoff) {
    const text = plainLines(sections.Handoff).map(t => t.replace(/\*\*/g, ''));
    HANDOFF_FIELDS.forEach(field => {
      const re = new RegExp('^\\s*[-*]\\s+' + field + '\\s*:', 'i');
      if (!text.some(t => re.test(t))) {
        problems.push(`${file}: Handoff has no "- ${field}:" line`);
      }
    });
  }

  checkDecisionIds(file, sections.Decisions, problems);

  const isDelivery = lines.some(l => !l.code && l.text.includes(DELIVERY_MARKER));
  if (isDelivery) {
    checkDeliveryBase(file, sections.Base, problems);
  }

  return {
    parts: readParts(file, sections.Parts, isDelivery, problems),
    status: sections.Status,
    isDelivery,
  };
}

// A delivery plan's parts all commit to one branch, so Base must name it.
function checkDeliveryBase(file, section, problems) {
  if (!section) {
    return;
  }
  const table = readTable(section);
  const rows = table ? [table.header].concat(table.body.map(cells => cells.map(normalize))) : [];
  DELIVERY_BASE_ROWS.forEach(name => {
    if (!rows.some(cells => (cells[0] || '').startsWith(normalize(name)))) {
      problems.push(`${file}: delivery mode needs a "${name}" row in the Base table`);
    }
  });
}

// Decision ids are referred to from Handoff and later parts, so each one may appear only once.
function checkDecisionIds(file, section, problems) {
  const counts = new Map();
  plainLines(section).forEach(t => {
    const m = t.replace(/\*\*/g, '').match(/^\s*[-*]\s+D(\d+)\b/);
    if (m) {
      const id = 'D' + parseInt(m[1], 10);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
  });
  counts.forEach((count, id) => {
    if (count > 1) {
      problems.push(`${file}: Decisions uses ${id} ${count} times; give the newer one the next free id`);
    }
  });
}

function readParts(file, section, isDelivery, problems) {
  if (!section) {
    return [];
  }
  const table = readTable(section);
  if (!table) {
    problems.push(`${file}: no table under "## Parts"`);
    return [];
  }
  const col = name => table.header.indexOf(name);
  const missing = ['part', 'file', 'output'].filter(name => col(name) < 0);
  if (missing.length) {
    problems.push(`${file}: the Parts table has no ${missing.map(m => '"' + m + '"').join(', ')} column`);
    return [];
  }
  if (isDelivery) {
    const missingDelivery = DELIVERY_PART_COLUMNS.filter(name => col(name) < 0);
    if (missingDelivery.length) {
      problems.push(`${file}: delivery mode needs the Parts table column(s) ${missingDelivery.map(m => '"' + m + '"').join(', ')}`);
    }
  }
  const parts = [];
  const seen = new Set();
  table.body.forEach((cells, i) => {
    const raw = (cells[col('part')] || '').replace(/[`*]/g, '').trim();
    const id = partId(raw);
    const where = raw ? `part ${raw}` : `row ${i + 1}`;
    if (!PART_ID.test(id)) {
      problems.push(`${file}: Parts table ${where} has part id "${id}", expected a number with an optional letter (1, 2, 3b)`);
      return;
    }
    if (seen.has(id)) {
      problems.push(`${file}: Parts table lists part ${id} twice`);
      return;
    }
    seen.add(id);
    const fileCell = cells[col('file')] || '';
    const m = fileCell.match(/`([^`]+)`/);
    if (!m) {
      problems.push(`${file}: Parts table ${where} has no file name in backticks`);
      parts.push({id, file: null});
      return;
    }
    const partFile = m[1].trim();
    const nameMatch = partFile.match(PART_FILE);
    if (!nameMatch) {
      problems.push(`${file}: Parts table ${where} file "${partFile}" is not named part-NN-<slug>.md`);
    } else if (String(parseInt(nameMatch[1], 10)) + nameMatch[2] !== id) {
      problems.push(`${file}: Parts table ${where} file "${partFile}" does not match the part id (expected part-${pad(id)}-<slug>.md)`);
    }
    if (!(cells[col('output')] || '').trim()) {
      problems.push(`${file}: Parts table ${where} has an empty Output`);
    }
    if (isDelivery) {
      DELIVERY_PART_COLUMNS.concat(DELIVERY_OPTIONAL_COLUMNS).filter(name => col(name) >= 0 && !(cells[col(name)] || '').trim()).forEach(name => {
        problems.push(`${file}: Parts table ${where} has an empty ${name[0].toUpperCase() + name.slice(1)}`);
      });
    }
    parts.push({id, file: partFile});
  });
  if (parts.length === 0) {
    problems.push(`${file}: the Parts table has no rows`);
  }
  return parts;
}

function pad(id) {
  const m = id.match(/^(\d+)([a-z]?)$/);
  return m[1].padStart(2, '0') + m[2];
}

function checkStatus(section, parts, problems) {
  if (!section || parts.length === 0) {
    return;
  }
  const file = 'README.md';
  const ids = [];
  plainLines(section).forEach(t => {
    const m = t.match(/^\s*[-*]\s+\[[ xX]\]\s+Part\s+(\d+[a-z]?)\b/i);
    if (m) {
      ids.push(partId(m[1]));
    }
  });
  const want = parts.map(p => p.id);
  if (ids.length !== want.length) {
    problems.push(`${file}: Status has ${ids.length} part checkbox(es), the Parts table has ${want.length} part(s)`);
  }
  want.forEach(id => {
    const count = ids.filter(x => x === id).length;
    if (count === 0) {
      problems.push(`${file}: Status has no "- [ ] Part ${id} ..." line`);
    } else if (count > 1) {
      problems.push(`${file}: Status has ${count} lines for part ${id}`);
    }
  });
  ids.filter(id => !want.includes(id)).forEach(id => {
    problems.push(`${file}: Status has a line for part ${id}, which is not in the Parts table`);
  });
  const common = ids.filter(id => want.includes(id));
  const expected = want.filter(id => common.includes(id));
  if (common.length === expected.length && common.join(',') !== expected.join(',')) {
    problems.push(`${file}: Status lists the parts in a different order from the Parts table (${common.join(', ')} vs ${expected.join(', ')})`);
  }
}

// The ids of the parts ticked in Status, so delivery mode can find the next part to run.
function tickedParts(section) {
  const ticked = new Set();
  plainLines(section).forEach(t => {
    const m = t.match(/^\s*[-*]\s+\[[xX]\]\s+Part\s+(\d+[a-z]?)\b/i);
    if (m) {
      ticked.add(partId(m[1]));
    }
  });
  return ticked;
}

function checkPartFile(dir, part, isDelivery, isNext, problems) {
  const full = path.join(dir, part.file);
  if (!fs.existsSync(full)) {
    problems.push(`README.md: Parts table part ${part.id} names "${part.file}", which does not exist`);
    return;
  }
  const lines = parseLines(fs.readFileSync(full, 'utf8'));
  const headings = headingsOf(lines);
  const h1 = headings.filter(h => h.level === 1);
  if (h1.length !== 1) {
    problems.push(`${part.file}: expected one "# Part ${part.id}: <title>" heading, found ${h1.length}`);
  } else {
    const m = h1[0].text.match(/^Part\s+(\d+[a-z]?)\s*:\s*\S/i);
    if (!m) {
      problems.push(`${part.file}: title "# ${h1[0].text}" is not "# Part ${part.id}: <title>"`);
    } else if (partId(m[1]) !== part.id) {
      problems.push(`${part.file}: title says part ${m[1]}, the Parts table says part ${part.id}`);
    }
    if (headings[0] !== h1[0]) {
      problems.push(`${part.file}: the "# Part ${part.id}: <title>" heading must come first`);
    }
  }
  const sections = checkHeadings(part.file, lines, isDelivery ? DELIVERY_PART_HEADINGS : PART_HEADINGS, problems);
  if (sections.Code) {
    const code = sections.Code.filter(l => !l.fenceEdge && l.text.trim() !== '').map(l => l.text);
    if (code.length === 0) {
      problems.push(`${part.file}: Code is empty (write the placeholder line until it is written)`);
    } else if (isNext && code.some(t => CODE_PLACEHOLDER.test(t))) {
      problems.push(`${part.file}: part ${part.id} runs next but its Code section is still the placeholder`);
    }
  }
  if (sections.Steps && !plainLines(sections.Steps).some(t => /^\s*\d+[.)]\s+\S/.test(t))) {
    problems.push(`${part.file}: Steps has no numbered step`);
  }
  if (sections['Done when'] && !plainLines(sections['Done when']).some(t => /^\s*([-*]|\d+[.)])\s+\S/.test(t))) {
    problems.push(`${part.file}: Done when has no condition`);
  }
}

function checkEmDash(dir, problems) {
  fs.readdirSync(dir).filter(name => name.endsWith('.md')).sort().forEach(name => {
    const lines = fs.readFileSync(path.join(dir, name), 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      if (line.includes(EM_DASH)) {
        problems.push(`${name}: line ${i + 1} contains an em-dash character`);
      }
    });
  });
}

function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Usage: node scripts/validate_plan.js <plan-folder>');
    process.exit(2);
  }
  const readmePath = path.join(dir, 'README.md');
  if (!fs.existsSync(readmePath)) {
    console.error(`FAIL\nREADME.md: not found in ${dir}`);
    process.exit(2);
  }
  const problems = [];
  const {parts, status, isDelivery} = checkReadme(fs.readFileSync(readmePath, 'utf8'), problems);
  checkStatus(status, parts, problems);

  const ticked = tickedParts(status);
  const next = parts.find(p => !ticked.has(p.id));
  const listed = new Set(parts.filter(p => p.file).map(p => p.file));
  parts.filter(p => p.file).forEach(p => checkPartFile(dir, p, isDelivery, p === next, problems));
  fs.readdirSync(dir).filter(name => /^part-.*\.md$/.test(name)).sort().forEach(name => {
    if (!listed.has(name)) {
      problems.push(`${name}: not listed in the README Parts table`);
    }
  });
  checkEmDash(dir, problems);

  if (problems.length) {
    console.error(`FAIL: ${problems.length} problem(s)`);
    problems.forEach(p => console.error(p));
    process.exit(1);
  }
  console.log(`OK: README.md and ${parts.length} part file(s) checked`);
}

main();
