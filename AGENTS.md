# Notes for AI coding agents

Read [.claude/skills/r3f-drone-kit/SKILL.md](.claude/skills/r3f-drone-kit/SKILL.md) before you build or change a shot.
It has the order of work, a template and the rules that prevent broken pictures.

- `src/` is the kit and must not import Remotion. `examples/` and `scripts/` may.
- After a change run `npm run typecheck`, then make a storyboard and look at it. Types alone do not prove a shader works.
- Run `npm run format` before committing.
