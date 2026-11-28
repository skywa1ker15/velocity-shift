# Handover: exact state for resuming

Update this at every milestone and before any session ends.

- **Repository:** `skywa1ker15/velocity-shift`, production on Vercel from `main` (https://velocity-shift.vercel.app).
- **Design:** `docs/campaign/01`–`08` (approved). **Plan:** `ROADMAP.md`. **History:** `DEVLOG.md`. **Agent rules:** `AGENT-RULES.md`.
- **Contract:** `src/campaign/contract.ts`; presentation bus: `src/core/presentation.ts`.
- **Push procedure:** `git -c push.negotiate=true push origin HEAD:<branch>`, then verify with `git ls-remote`. Commit trailers are in `AGENT-RULES.md`.
- **Standing rules:** nothing is pushed or deployed until typecheck, lint, the full unit suite, the build and the full browser suite pass on the integrated result; never claim human playtesting; the Trials must not change.

## Current state

- Milestone: **M0** (contract and documents) in progress; M1 specialists about to start.
- Last verified commit on `main`: see `git log`.

## Next steps

1. Finish M0: typecheck, unit suite, commit, push.
2. Start M1 with four specialists in worktrees (campaign core; combat simulation; zone runtime and level kit; enemy presentation).
3. Integrate, run everything, push (campaign stays hidden in production until M2).
