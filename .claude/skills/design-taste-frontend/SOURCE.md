Source: https://github.com/Leonxlnx/taste-skill/tree/952435f63acece7d2fcb4b4d3c1786c1c43603e0/skills/taste-skill (tasteskill 2.5.1)
License: MIT (LICENSE.md). Vendored 2026-12-08.

Local changes:
- Removed the `hooks: Stop:` block from SKILL.md frontmatter (it ran gate.mjs on every stop).
- Added the "Bergeron Maps overrides" section at the top of SKILL.md; CLAUDE.md wins.

Checked before vendoring: no telemetry or analytics. Network use only from commands run by hand
(photos.mjs: Wikimedia Commons; icons.mjs: Simple Icons via jsDelivr; fx-map/bake.mjs: Overpass).
The browser scripts launch a local headless Chrome on 127.0.0.1.

To update: `git clone https://github.com/Leonxlnx/taste-skill`, copy `skills/taste-skill/` over this
folder, then remove the `hooks:` block again and put back the overrides section.
