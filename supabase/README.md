# The online service

Leaderboards, play statistics and save backups. The game plays the same without it.

- `migrations/`: the tables, their functions and the views below. Nothing is reachable from outside except through the edge function.
- `functions/api/index.ts`: the edge function (deploy with JWT checking **off**). `rules.ts` holds every rule and is tested in `tests/unit/online-rules.test.ts`.

**When `ROUTE_GEN` in `src/endless/sector.ts` is raised, raise it in `rules.ts` too and deploy the function.** A unit test fails if they differ. Until the function is deployed, runs on new routes are refused quietly.

## Reading the statistics (SQL editor)

| Question                                                          | Query                                                                                     |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Visits, share who start, time to first fall, share who play again | `select * from vs_stats_daily order by day desc;`                                         |
| Run length, by kind of run                                        | `select * from vs_stats_runs order by day desc;`                                          |
| The sector and cause where runs end                               | `select * from vs_stats_ends order by runs desc;`                                         |
| Next-day return (an upper bound)                                  | `select * from vs_stats_return order by day desc;`                                        |
| How far runs get                                                  | `select name, sum(n) from vs_days where name like 'sector_%' group by 1 order by 2 desc;` |

`visits` counts every visit. The other figures come from the visits kept in detail: the first 40 of each hour. Players who switch statistics off, or whose browser asks not to be tracked, are in none of them.

To take a cheated run off the boards: `delete from vs_scores where player = '…';`

## Room on the free plan

Measured on PostgreSQL 16, indexes included: a score takes about 250 bytes, a runner 170, a visit 135, an event 140.

| What                       | Per 1,000 daily players (5 runs each, 400 of them new)                    | Kept                                             |
| -------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------ |
| Statistics                 | at most 1.8 MB a day whatever the traffic (960 visits of about 13 events) | 90 days: 165 MB                                  |
| Route boards               | 1.1 MB a day                                                              | 14 days, 42 if a second runner came: about 16 MB |
| Daily and weekly boards    | 0.35 MB a day                                                             | 30 and 60 days: about 14 MB                      |
| Runners and all-time board | 0.17 MB a day                                                             | 180 days after last seen: about 30 MB            |
| Backups                    | 5,000 at most, 24 KB each at most                                         | a year: 120 MB at the very most                  |

That is well under 500 MB. The limit met first is the 500,000 function calls a month: a visit with five runs makes about 12, so roughly 1,300 daily players. Past it the boards go quiet and the game plays on.

A free project is paused after about a week without use. The game then says the leaderboard cannot be reached; resume the project in the Supabase dashboard and everything is as it was.
