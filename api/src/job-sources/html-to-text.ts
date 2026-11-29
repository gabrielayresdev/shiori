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
  'form',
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

// Text of an element with line breaks around blocks, collapsed spaces and no
// repeated lines. Mutates the document.
function elementText($: CheerioAPI, selector: string): string {
  const root = $(selector).first();
  root.find('br').replaceWith('\n');
  root.find(BLOCK_ELEMENTS).before('\n').after('\n');
  return cleanLines(root.text());
}

function cleanLines(text: string): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const line of text.split('\n')) {
    const clean = line.replace(/\s+/g, ' ').trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    lines.push(clean);
  }
  return lines.join('\n');
}

// An HTML fragment (a job description) as text. Some sources send it
// entity-escaped (&lt;p&gt;), so that is unescaped first.
export function fragmentToText(html: string): string {
  let source = html;
  if (!/<[a-z]/i.test(source) && /&lt;[a-z]/i.test(source)) source = load(source).text();
  const $ = load(`<div id="root">${source}</div>`);
  return elementText($, '#root');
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
    const root = ['main', 'article', 'body'].find((tag) => $(tag).length > 0) ?? 'body';
    description = cleanLines([description, elementText($, root)].join('\n'));
    path = posting ? `json-ld+${root}` : root;
  }

  assertEnoughText(description);
  return { text: buildSourceText(fields, description), path };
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
