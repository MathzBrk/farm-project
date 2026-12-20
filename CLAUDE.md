@AGENTS.md

## Claude Code

Topic rules in `.claude/rules/` load automatically when you read or edit a file that matches their `paths:`. They explain the why behind each `[ARCH-xx]` check; read the one a failure points to before changing code to satisfy it.

Attribution is turned off in `.claude/settings.json`; do not add it back in commit messages or pull request bodies.
