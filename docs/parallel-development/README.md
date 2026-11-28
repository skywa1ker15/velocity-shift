# Parallel development

VELOCITY: SHIFT is developed by a lead (integration, `main`) and six specialists on their own branches, with an independent QA reviewer.

| File                                           | What it is                                                             |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md)             | how the systems connect, the hotspots, the critical dependencies       |
| [BRANCH-OWNERSHIP.md](BRANCH-OWNERSHIP.md)     | branches, who owns which files, the rules                              |
| [ownership.json](ownership.json)               | the same, machine-readable (`node scripts/check-ownership.mjs`)        |
| [INTEGRATION-GUIDE.md](INTEGRATION-GUIDE.md)   | the merge procedure, merge order, conflicts, rollback, report template |
| [SHARED-INTERFACES.md](SHARED-INTERFACES.md)   | events and data contracts between systems, rules for new ones          |
| [SPECIALIST-PROMPTS.md](SPECIALIST-PROMPTS.md) | ready-to-paste prompts for all eight agents                            |
| [PROJECT-STATUS.md](PROJECT-STATUS.md)         | current status, branches, known issues, integration log                |
| [changes/](changes/)                           | specialists' branch reports                                            |
| [qa/](qa/)                                     | QA reports                                                             |
