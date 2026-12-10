# Source

Third-party skill vendored from https://github.com/Leonxlnx/taste-skill
(path `skills/taste-skill`, commit 952435f63acece7d2fcb4b4d3c1786c1c43603e0, tasteskill 2.5.1), MIT License (see LICENSE).

Equivalent to: `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"`.

Review notes:
- SKILL.md declares a `Stop` hook (active only while the skill is in use) that runs `scripts/gate.mjs`; it exits 0 immediately when no `.taste-skill/build.json` exists.
- Scripts launch a local headless Chrome for checks and may download images (Wikimedia Commons, picsum.photos), icons (jsdelivr, GitHub) and Google Fonts. No access to secrets or environment credentials was found.
