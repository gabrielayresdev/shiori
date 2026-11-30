"""Shared by the Claude Code hooks in this folder: the GitHub issues API with
the issues-only token, the hook payload and the hook output."""
import json
import os
import re
import sys
import urllib.request

REPO = 'gabrielayresdev/shiori'
ROOT = os.environ.get('CLAUDE_PROJECT_DIR') or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)
TOKEN_FILE = os.path.expanduser('~/.config/shiori/github-issues-token')
# "RF10", or a range such as "RF02–RF04".
RF_REF = re.compile(r'RF(\d+)(?:\s*[–-]\s*RF(\d+))?')
DRY_RUN = os.environ.get('DRY_RUN') == '1'


def rf_numbers(text):
    numbers = set()
    for start, end in RF_REF.findall(text):
        numbers.update(range(int(start), int(end or start) + 1))
    return numbers


def payload():
    """The hook payload on stdin, or None for a manual run (a terminal, or an
    empty or unreadable stdin, as under Claude's Bash tool)."""
    if sys.stdin.isatty():
        return None
    text = sys.stdin.read()
    try:
        data = json.loads(text) if text.strip() else None
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def edited(path, data):
    """True when the payload is an edit to `path` (always true by hand)."""
    if data is None:
        return True
    edited_path = (data.get('tool_input') or {}).get('file_path') or (
        data.get('tool_response') or {}
    ).get('filePath')
    return bool(edited_path) and os.path.realpath(edited_path) == os.path.realpath(path)


def read_token():
    try:
        with open(TOKEN_FILE) as f:
            return f.read().strip()
    except OSError:
        return None


def api(token, method, path, body=None):
    req = urllib.request.Request(
        f'https://api.github.com{path}',
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            'Authorization': f'Bearer {token}',
            'Accept': 'application/vnd.github+json',
            'User-Agent': 'shiori-claude-hooks',
        },
    )
    with urllib.request.urlopen(req, timeout=5) as res:
        return json.load(res)


def issues(token):
    """Every issue, open or closed (the issues endpoint also lists PRs)."""
    found, page = [], 1
    while True:
        items = api(token, 'GET', f'/repos/{REPO}/issues?state=all&per_page=100&page={page}')
        found += [item for item in items if 'pull_request' not in item]
        if len(items) < 100:
            return found
        page += 1


def report(tag, lines):
    """Shown to the user and given to Claude as context."""
    text = '\n'.join(f'[{tag}] {line}' for line in lines)
    print(json.dumps({
        'systemMessage': text,
        'hookSpecificOutput': {'hookEventName': 'PostToolUse', 'additionalContext': text},
    }))
