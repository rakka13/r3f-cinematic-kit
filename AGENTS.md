# Notes for AI coding agents

Read [.claude/skills/r3f-cinematic-kit/SKILL.md](.claude/skills/r3f-cinematic-kit/SKILL.md) before you build or change a shot.
It has the order of work, a template and the rules that prevent broken pictures.

- `src/` is the kit and must not import Remotion. `examples/` and `scripts/` may.
- After a change run `npm run typecheck`, then make a storyboard and look at it. Types alone do not prove a shader works.
- After a change to `cvt.tsx`, `engine.tsx` or `motion.ts` run `npm run check:machines`.
- After a change to `gait.ts`, `speech.ts`, `sdf.ts` or `person.tsx` run `npm run check:people`.
- Run `npm run format` before committing.
