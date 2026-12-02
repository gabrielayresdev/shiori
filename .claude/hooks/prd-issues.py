#!/usr/bin/env python3
"""Claude Code PostToolUse hook, run after an edit to docs/PRD.md.

- A new feature (an RF heading "### RFxx — Title" with no issue yet, open or
  closed; a "RF02–RF04" title counts for every RF in the range) gets a new
  GitHub issue.
- An edit to an existing RF updates the body of its issue, but only when the
  issue is open, was created by this hook (it carries the marker) and was not
  edited on GitHub since. The marker holds a hash of the text the hook wrote:
  when the issue's text no longer matches it, the hook warns instead.
- Any other edit does nothing.

Run by hand (no stdin) to retry; DRY_RUN=1 only prints. A missing token or a
GitHub error only produces a warning; the hook never blocks the edit.
"""
import hashlib
import os
import re

from github_issues import DRY_RUN, REPO, ROOT, TOKEN_FILE, api, edited, issues, payload, read_token, report, rf_numbers

PRD = os.path.join(ROOT, 'docs', 'PRD.md')
HEADING = re.compile(r'^### (RF\d+) — (.+)$')
MARKER = re.compile(r'^<!-- prd-issues:(RF\d+):([0-9a-f]{12}) -->\n')
TAG = 'prd-issues'


def sections():
    # {rf: (title, body)}; a body runs to the next heading or rule.
    found, current = {}, None
    with open(PRD, encoding='utf-8') as f:
        for line in f.read().splitlines():
            match = HEADING.match(line)
            if match:
                current = match.group(1)
                found[current] = (match.group(2).strip(), [])
            elif current and (line.startswith('#') or line.strip() == '---'):
                current = None
            elif current:
                found[current][1].append(line)
    return {rf: (title, '\n'.join(body).strip()) for rf, (title, body) in found.items()}


def digest(text):
    return hashlib.sha256(text.strip().encode()).hexdigest()[:12]


def issue_body(rf, body):
    text = f'Requisito do `docs/PRD.md`.\n\n{body}'
    return f'<!-- prd-issues:{rf}:{digest(text)} -->\n{text}'


def marked(item):
    """(rf, written_hash, current_text) for an issue created by this hook."""
    body = (item.get('body') or '').replace('\r\n', '\n')
    match = MARKER.match(body)
    return (match.group(1), match.group(2), body[match.end():]) if match else None


def main():
    if not edited(PRD, payload()):
        return
    rfs = sections()
    if not rfs:
        return
    token = read_token()
    if not token:
        report(TAG, [f'no token at {TOKEN_FILE}: issues for new RFs were not checked'])
        return
    lines = []
    try:
        all_issues = issues(token)
        covered = set().union(*(rf_numbers(item['title']) for item in all_issues))
        by_rf = {m[0]: (item, m) for item in all_issues if (m := marked(item))}
        for rf, (title, body) in rfs.items():
            new_body = issue_body(rf, body)
            if int(rf[2:]) not in covered:
                issue_title = f'{rf}: {title[:1].lower()}{title[1:]}'
                if DRY_RUN:
                    lines.append(f'would create "{issue_title}"\n{new_body}')
                    continue
                issue = api(token, 'POST', f'/repos/{REPO}/issues',
                            {'title': issue_title, 'body': new_body, 'labels': ['enhancement']})
                lines.append(f'created issue #{issue["number"]} "{issue_title}": {issue["html_url"]}')
                continue
            if rf not in by_rf:
                continue
            issue, (_, written, current) = by_rf[rf]
            if issue['state'] != 'open' or new_body.startswith(f'<!-- prd-issues:{rf}:{written} -->'):
                continue  # closed, or this RF's section did not change
            if digest(current) != written:
                lines.append(f'#{issue["number"]} ({rf}) was edited on GitHub; not updated: {issue["html_url"]}')
                continue
            if DRY_RUN:
                lines.append(f'would update #{issue["number"]}\n{new_body}')
                continue
            api(token, 'PATCH', f'/repos/{REPO}/issues/{issue["number"]}', {'body': new_body})
            lines.append(f'updated issue #{issue["number"]} ({rf}): {issue["html_url"]}')
    except Exception as error:  # noqa: BLE001 - a hook must never fail the edit
        lines.append(f'GitHub call failed ({error}); run .claude/hooks/prd-issues.py to retry')
    if lines:
        report(TAG, lines)


if __name__ == '__main__':
    main()
