/* The page list and the file format, shared by the app and by scripts/check.mjs. */

/* The ONE list of pages, in display order. A new page needs a line here, a file in pages/ and an entry in status.json. */
export const PAGES = [
  'cap-adequacy', 'endgame', 'scb', 'gsib', 'eslr', 'stress-testing', 'tlac', 'sr1519',
  'lcr', 'nsfr', 'ilst',
  'tailoring', 'resolution', 'irrbb', 'sccl', 'volcker', 'reg-w',
  'dodd-frank', 'cra', 'genius-act',
];

export const CATEGORIES = ['Capital', 'Liquidity', 'Structural & Prudential', 'Legislation & Community'];

/* Allowed sections, in order. */
export const SECTIONS = ['In short', 'Who it applies to', 'Requirements', 'How it is calculated',
  'Key concepts', 'What changes in 2028', 'History', 'Sources'];

export const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* [text](https://...) or [text](#/page) */
export const LINK = /\[([^\]]+)\]\((https:\/\/[^\s)]+|#\/[^\s)]*)\)/g;

/* Page file -> { meta, sections: [{ name, slug, line, lines }] }. Line numbers count from 1. */
export function parsePage(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const meta = {}, sections = [];
  let i = 0;
  if (lines[0] === '---') {
    for (i = 1; i < lines.length && lines[i] !== '---'; i++) {
      const [, key, value] = lines[i].match(/^(\w+):\s*(.*)$/) || [];
      if (key) meta[key] = value.trim();
    }
    i++;
  }
  for (; i < lines.length; i++) {
    if (lines[i].startsWith('## ')) {
      const name = lines[i].slice(3).trim();
      sections.push({ name, slug: slug(name), line: i + 1, lines: [] });
    } else if (sections.length) sections.at(-1).lines.push(lines[i]);
  }
  return { meta, sections };
}

/* "- 2014-09-03: event" lines -> [{ date, text }] */
export function parseHistory(page) {
  const lines = page.sections.find(s => s.slug === 'history')?.lines || [];
  return lines.map(l => l.match(/^- (\d{4}(?:-\d\d){0,2}): (.+)$/)).filter(Boolean)
    .map(([, date, text]) => ({ date, text }));
}

/* "**TERM**: definition" lines -> [{ term, def, line }] */
export function parseGlossary(text) {
  return text.replace(/\r/g, '').split('\n').flatMap((l, i) => {
    const m = l.match(/^\*\*(.+?)\*\*: (.+)$/);
    return m ? [{ term: m[1], def: m[2].trim(), line: i + 1 }] : [];
  });
}

/* "12 CFR 249; 12 CFR 217.11" -> [{ text, url }] */
export function parseCfr(cfr = '') {
  return cfr.split(';').map(s => s.trim()).filter(Boolean).map(text => {
    const m = text.match(/^(\d+) CFR (?:part )?(\d+)(\.\d+)?/i);
    const place = m && (m[3] ? `section-${m[2]}${m[3]}` : `part-${m[2]}`);
    return { text, url: m && `https://www.ecfr.gov/current/title-${m[1]}/${place}` };
  });
}
