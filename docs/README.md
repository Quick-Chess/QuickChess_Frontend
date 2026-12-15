# QuickChess documentation

QuickChess is real-time online chess with friends: create a game, share the link, and play a
timed game in your browser.

## For players

| Page                                       | Read it to…                                |
| ------------------------------------------ | ------------------------------------------ |
| [Get started](getting-started.md)          | Play your first game in under a minute     |
| [User guide](user-guide.md)                | Learn every screen and button              |
| [Game rules](game-rules.md)                | Understand clocks, draws and how games end |
| [FAQ](faq.md)                              | Fix common problems quickly                |
| [Your data & privacy](privacy-and-data.md) | See what we store and why                  |

## For the team

| Page                                       | Read it to…                                     |
| ------------------------------------------ | ----------------------------------------------- |
| [Product requirements](prd.md)             | Goals, requirements and the roadmap             |
| [How a game works](user-event-journey.md)  | Follow every event from login to the final move |
| [Technical reference](events-reference.md) | Look up endpoints, messages, codes and timers   |
| [Known issues](issues.md)                  | See what's being fixed and built next           |

Developer setup and design decisions live in each repository's `README.md` and `DECISIONS.md`.

## Keeping these pages accurate

These pages describe how the code behaves. When a rule, limit or message changes, update the
matching page in the same pull request. Timers and limits are collected in
[Technical reference → Timers and limits](events-reference.md#timers-and-limits).
