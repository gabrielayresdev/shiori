#!/usr/bin/env python3
"""Claude Code PostToolUse hook, run after Bash commands.

When the command just merged into develop, the RFs the merge added to
CLAUDE.md's "Done so far" paragraph are the ones it implements: their open
issues are closed as completed, and the GitHub Projects workflow "Item closed"
moves them to Pronto. An issue covering a range ("RF02–RF04") closes once every
RF in it is done. Issues without an RF in the title are left alone.

"Just merged" is read from develop's reflog, not from the command: its last
entry must be a merge (also one finished with `git commit` after a conflict)
from the last two minutes. This skips merge-base, aborted or no-op merges, and
works when the same command switches branches afterwards.

By hand: done-issues.py [<base-rev>] compares <base-rev> (default develop@{1})
with develop. DRY_RUN=1 only prints. A missing token or a GitHub error only
produces a warning; the hook never blocks.
"""
import re
import subprocess
import sys
import time

from github_issues import DRY_RUN, REPO, ROOT, TOKEN_FILE, api, issues, payload, read_token, report, rf_numbers

TAG = 'done-issues'
GIT_MERGE_OR_COMMIT = re.compile(r'\bgit\b.*\b(merge(?![-\w])|commit)\b')
RECENT_SECONDS = 120


def git(*args):
    return subprocess.run(['git', '-C', ROOT, *args], capture_output=True, text=True, check=True).stdout


def done_rfs(rev):
    # The paragraph is one line: "... Done so far: RF01 (auth), ...".
    try:
        text = git('show', f'{rev}:CLAUDE.md')
    except subprocess.CalledProcessError:
        return set()
    for line in text.splitlines():
        if 'Done so far' in line:
            return rf_numbers(line.split('Done so far', 1)[1])
    return set()


def just_merged_into_develop():
    try:
        subject, when = git('log', '-g', '-1', '--date=unix', '--format=%gs%n%gd', 'refs/heads/develop').splitlines()
    except (subprocess.CalledProcessError, ValueError):
        return False
    is_merge = subject.startswith('merge ') or subject.startswith('commit (merge)')
    stamp = re.search(r'@\{(\d+)\}', when)
    return is_merge and bool(stamp) and time.time() - int(stamp.group(1)) < RECENT_SECONDS


def main():
    data = payload()
    if data is not None:
        command = (data.get('tool_input') or {}).get('command') or ''
        if not GIT_MERGE_OR_COMMIT.search(command) or not just_merged_into_develop():
            return
    base = sys.argv[1] if len(sys.argv) > 1 else 'develop@{1}'
    try:
        git('rev-parse', '--verify', '-q', f'{base}^{{commit}}')
    except subprocess.CalledProcessError:
        report(TAG, [f'unknown base revision {base}'])
        return
    done = done_rfs('develop')
    new = done - done_rfs(base)
    if not new:
        return
    token = read_token()
    if not token:
        report(TAG, [f'no token at {TOKEN_FILE}: issues of RF{sorted(new)} were not closed'])
        return
    lines = []
    try:
        for item in issues(token):
            numbers = rf_numbers(item['title'])
            if item['state'] != 'open' or not numbers & new or not numbers <= done:
                continue
            if DRY_RUN:
                lines.append(f'would close #{item["number"]} "{item["title"]}"')
                continue
            api(token, 'PATCH', f'/repos/{REPO}/issues/{item["number"]}',
                {'state': 'closed', 'state_reason': 'completed'})
            lines.append(f'closed issue #{item["number"]} "{item["title"]}": {item["html_url"]}')
    except Exception as error:  # noqa: BLE001 - a hook must never fail
        lines.append(f'GitHub call failed ({error}); run .claude/hooks/done-issues.py {base} to retry')
    if lines:
        report(TAG, lines)


if __name__ == '__main__':
    main()
