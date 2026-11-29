import { type CheerioAPI, load } from 'cheerio';
import { SourceEmptyError } from '../common/errors.js';
import { truncateText } from '../common/text.js';

// Turns job pages into the text sent to the LLM:
// "Dados da fonte:\n- label: value\n\nDescrição:\n...".

export const MAX_TEXT_CHARS = 20_000;
// Less useful text than this usually means a page rendered by JavaScript.
export const MIN_DESCRIPTION_CHARS = 300;

const BLOCK_ELEMENTS = 'p, li, h1, h2, h3, h4, h5, h6, div, section, tr, dt, dd';
const NOISE_ELEMENTS = [
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'iframe',
  'nav',
  'header',
  'footer',
  'aside',
  // Not `form`: ASP.NET WebForms pages wrap the whole body in one.
  '[role=search]',
  // Form controls are noise (a country <select> alone can pass the 300-char check).
  'select',
  'textarea',
  'input',
  'button',
  'dialog',
  '[hidden]',
  '[aria-hidden="true"]',
  '[role=navigation]',
  '[role=banner]',
  '[role=contentinfo]',
  '[role=dialog]',
].join(', ');

export type SourceField = [label: string, value: string];

// Puts line breaks around blocks and in place of <br>, so .text() keeps the
// layout. Mutates the document.
function markLineBreaks($: CheerioAPI) {
  $('br').replaceWith('\n');
  $(BLOCK_ELEMENTS).before('\n').after('\n');
}

// Collapses spaces and drops empty lines. A page drops every repeated line
// (menus, cards, banners); a description only consecutive ones, since the same
// item can rightly appear under two sections.
function cleanLines(text: string, dedupe: 'all' | 'consecutive' = 'all'): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const line of text.split('\n')) {
    const clean = line.replace(/\s+/g, ' ').trim();
    if (!clean || clean === lines.at(-1)) continue;
    if (dedupe === 'all') {
      if (seen.has(clean)) continue;
      seen.add(clean);
    }
    lines.push(clean);
  }
  return lines.join('\n');
}

// An HTML fragment (a job description) as text. Some sources send it
// entity-escaped (&lt;p&gt;), so that is unescaped first.
export function fragmentToText(html: string): string {
  let source = html;
  if (!/<[a-z]/i.test(source) && /&lt;[a-z]/i.test(source)) source = load(source).text();
  // Parsed as a fragment: a stray closing tag can't cut the description short.
  const $ = load(source, null, false);
  markLineBreaks($);
  return cleanLines($.root().text(), 'consecutive');
}

export function buildSourceText(fields: SourceField[], description: string): string {
  const lines = fields
    .map(([label, value]) => [label, value.replace(/\s+/g, ' ').trim()])
    .filter(([, value]) => value)
    .map(([label, value]) => `- ${label}: ${value}`);
  const head = lines.length ? `Dados da fonte:\n${lines.join('\n')}\n\n` : '';
  return truncateText(`${head}Descrição:\n${description}`, MAX_TEXT_CHARS);
}

export function assertEnoughText(description: string) {
  if (description.length < MIN_DESCRIPTION_CHARS) {
    throw new SourceEmptyError(`description has ${description.length} chars`);
  }
}

export type PageText = { text: string; path: string };

// Generic page: JSON-LD JobPosting first, the page body when there is none or
// its description is too short.
export function htmlToText(html: string): PageText {
  const $ = load(html);
  const posting = findJobPosting($);

  let fields: SourceField[];
  let description = '';
  let path = 'json-ld';
  if (posting) {
    fields = jobPostingFields(posting);
    description = fragmentToText(str(posting.description));
  } else {
    fields = [['título da página', $('title').first().text()]];
  }

  if (description.length < MIN_DESCRIPTION_CHARS) {
    $(NOISE_ELEMENTS).remove();
    markLineBreaks($);
    const { tag, text } = pageRoot($);
    description = cleanLines([description, text].join('\n'));
    path = posting ? `json-ld+${tag}` : tag;
  }

  assertEnoughText(description);
  return { text: buildSourceText(fields, description), path };
}

// The <main> or <article> with the most text, if it has enough, else the
// whole body: a page's first <article> may be a related-jobs card or a cookie notice.
function pageRoot($: CheerioAPI): { tag: string; text: string } {
  let best = { tag: 'body', text: '' };
  for (const element of $('main, article').toArray()) {
    const text = cleanLines($(element).text());
    if (text.length > best.text.length) best = { tag: element.tagName, text };
  }
  if (best.text.length >= MIN_DESCRIPTION_CHARS) return best;
  return { tag: 'body', text: cleanLines($('body').text()) };
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function findJobPosting($: CheerioAPI): JsonObject | null {
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    let data: unknown;
    try {
      data = JSON.parse($(script).text());
    } catch {
      continue;
    }
    const found = searchJobPosting(data, 0);
    if (found) return found;
  }
  return null;
}

// Looks through arrays and @graph; depth-limited against odd documents.
function searchJobPosting(data: unknown, depth: number): JsonObject | null {
  if (depth > 4) return null;
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = searchJobPosting(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isObject(data)) return null;
  const type = data['@type'];
  if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) return data;
  return searchJobPosting(data['@graph'], depth + 1);
}

// A JSON-LD value as display text: strings, numbers, arrays and { name }.
function str(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(str).filter(Boolean).join(', ');
  if (isObject(value)) return str(value.name);
  return '';
}

function locationText(location: unknown): string {
  const items = Array.isArray(location) ? location : [location];
  return items
    .map((item) => {
      if (!isObject(item)) return str(item);
      const address = item.address;
      if (!isObject(address)) return str(address) || str(item.name);
      return [address.addressLocality, address.addressRegion, address.addressCountry]
        .map(str)
        .filter(Boolean)
        .join(', ');
    })
    .filter(Boolean)
    .join('; ');
}

function jobPostingFields(posting: JsonObject): SourceField[] {
  return [
    ['título', str(posting.title)],
    ['empresa', str(posting.hiringOrganization)],
    ['local', locationText(posting.jobLocation)],
    ['tipo de local', str(posting.jobLocationType)],
    ['contrato', str(posting.employmentType)],
    ['publicada em', str(posting.datePosted)],
    ['válida até', str(posting.validThrough)],
  ];
}
