# Contributing to QuickChess

Thanks for helping improve QuickChess! This guide covers how work is planned, how to make a change, and how a pull request gets from "opened" to "merged".

QuickChess is two repositories that follow the same process:

- [QuickChess_Backend](https://github.com/Quick-Chess/QuickChess_Backend): the game server
- [QuickChess_Frontend](https://github.com/Quick-Chess/QuickChess_Frontend): the web app (this repository)

## Contents

- [Code of conduct](#code-of-conduct)
- [How work is tracked](#how-work-is-tracked)
- [Roles and access](#roles-and-access)
- [Step by step: from issue to merge](#step-by-step-from-issue-to-merge)
- [Branches and commits](#branches-and-commits)
- [Pull request checks](#pull-request-checks)
- [Code review and merging](#code-review-and-merging)
- [Coding standards](#coding-standards)
- [Tests](#tests)
- [Documentation](#documentation)
- [Reporting bugs and requesting features](#reporting-bugs-and-requesting-features)
- [Security issues](#security-issues)
- [Getting help](#getting-help)

---

## Code of conduct

Be respectful and constructive. Assume good intent, keep discussions about the code rather than the person, and help newcomers find their way. Harassment or abusive behaviour isn't tolerated; maintainers may remove comments or block participants who don't follow this.

## How work is tracked

### Issues

Every change starts with a GitHub issue. One issue covers one piece of work: a bug, a feature, or a task.

| Issue type  | Use for                                       |
| ----------- | --------------------------------------------- |
| **Bug**     | Something that doesn't work as intended       |
| **Feature** | New behaviour for players or admins           |
| **Task**    | Everything else: refactoring, tests, CI, docs |

**Labels** describe the kind of change and the area of code:

- **Kind:** `Bug`, `Enhancement`, `FeatureRequest`, `TechDebt`, `Documentation`
- **Area:** `module: app`, `module: game`, `module: socket`, `module: auth`, `module: ops`, `module: build`, `module: testing`, and so on
- **`good first issue`:** marks issues that are a good place to start

Priority, size and severity aren't labels; they're fields on the project board.

### The project board

All issues from both repositories are on the **[Quick-Chess project board](https://github.com/orgs/Quick-Chess/projects/3)**. Its **Status** shows where each issue is:

| Status               | Meaning                                                                               |
| -------------------- | ------------------------------------------------------------------------------------- |
| **Backlog**          | Planned, not started                                                                  |
| **In Design Review** | The approach is being agreed in the issue before any code is written                  |
| **Work in progress** | Someone is assigned and coding                                                        |
| **In Code Review**   | A pull request is open and waiting for review. **Required for the PR checks to pass** |
| **Done**             | Merged; the issue closes automatically                                                |

The board also has **Priority** (P0 = most urgent), **Size** (XS–XL), **Severity** (for bugs) and **Estimate** fields. Maintainers set these.

**Design review:**

- **When it applies:** features, larger changes, and anything that changes screens or flows, or needs a backend change.
- **What to post:** your plan as an issue comment (what you'll change and why) before you start coding.
- **What happens next:** a maintainer moves the issue on once the approach is agreed. This step is a team agreement, and no automated check enforces it.

## Roles and access

Access is given through teams in the [Quick-Chess organization](https://github.com/orgs/Quick-Chess/teams), never to individuals.

| Who                      | Repositories | [Project board](https://github.com/orgs/Quick-Chess/projects/3) | Does                                                                                            |
| ------------------------ | ------------ | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **maintainers**          | Admin        | Admin                                                           | Settings, rules, secrets, releases and deployments                                              |
| **code_reviewers**       | Write        | Write                                                           | Review pull requests. **An approval from this team is required to merge into `main`**           |
| **developers**           | Write        | Write                                                           | Work on their assigned issues: branches in the repository, pull requests, merging once approved |
| **Outside contributors** | Read         | –                                                               | Fork the repository and open pull requests; a reviewer helps with the board and labels          |

- **Merging into `main` needs:** an approval from a **code reviewer** (not the author), all [pull request checks](#pull-request-checks) passing, and every review conversation resolved. New commits dismiss earlier approvals. Nobody can push to `main` directly or bypass these rules, admins included.
- **Who merges:** the **author**, once those are met, with **Squash and merge** (the only method allowed): one commit per pull request on `main`, titled after the pull request.
- **Joining a team:** outside contributor → **developer** after a few good merged pull requests → **code reviewer** → **maintainer**. Ask a maintainer.

## Step by step: from issue to merge

1. **Pick or open an issue.**
   - Browse [open issues](https://github.com/Quick-Chess/QuickChess_Frontend/issues). `good first issue` is a good place to start.
   - Comment that you'd like to work on one; a maintainer will assign it to you.
   - For something new, open an issue first, using the bug or feature template, so the approach can be agreed before you invest time.
2. **Agree on the approach** for anything non-trivial (**In Design Review**, see above).
3. **Get the code.**
   - **Team members** (developers, code reviewers): create a branch in this repository.
   - **Everyone else:** [fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo) the repository, clone your fork, and create a branch there.

   ```bash
   git switch main && git pull
   git switch -c fix/12-board-freeze
   ```

   See the [README](README.md#getting-started) for setup.

4. **Make the change, with tests.**
   - Keep each pull request focused on its issue.
   - Run all checks locally before pushing:

   ```bash
   npm run typecheck && npm run lint && npm run format:check && npm test && npm run build
   ```

5. **Open a pull request** against `main`:
   - **Title:** a short summary of the change, for example `Fix: board freezes after a move when the connection drops`.
   - **Description:** fill in the template. It **must** contain a closing keyword with the issue number, for example `Closes #12`. Several issues: one `Closes #N` each.
6. **Get the checks green** (see [Pull request checks](#pull-request-checks)):
   - the issue is **assigned to you**,
   - its Status is **In Code Review**,
   - the PR has the `READY_FOR_REVIEW` label: add it when the PR is ready for review. Before that, no checks run.

   If you can't edit the board or labels (for example from a fork), ask a maintainer in the pull request and they'll do it.

7. **Address review feedback.**
   - Push more commits to the same branch; don't open a new pull request.
   - Reply to each comment. **Every review conversation must be resolved** before merging.
   - New commits dismiss earlier approvals, so the reviewer looks again.
8. **Merge.**
   - Once a **code reviewer** has approved and every check passes, **you merge it** with **Squash and merge** (the only option).
   - The issue then closes and moves to **Done**, and the branch is deleted automatically (a **Restore branch** button stays on the pull request).

## Branches and commits

**Branches:**

- **Name:** `<type>/<issue-number>-<short-description>`, lower case with hyphens:

| Prefix   | For                                        |
| -------- | ------------------------------------------ |
| `feat/`  | New features                               |
| `fix/`   | Bug fixes                                  |
| `test/`  | Tests only                                 |
| `docs/`  | Documentation only                         |
| `ci/`    | GitHub Actions and checks                  |
| `chore/` | Maintenance: dependencies, config, cleanup |

Examples: `fix/1-pending-move-lock`, `feat/12-premoves`, `docs/30-contributing-guide`.

- **Branch from the latest `main`.** Never commit directly to `main`; it's protected and only accepts merged pull requests.

**Commits:**

- **Subject line:** imperative mood, under about 72 characters. For example `Show a warning before leaving a game in progress`, not `fixed stuff`.
- **Body (optional):** explain _why_, not just what, and reference the issue (`Refs #13`).
- **Size:** keep commits focused. A pull request may have several commits.

**Keeping up to date:** if `main` moves on while your pull request is open, use **Update branch** on the pull request, or merge `main` into your branch locally. Don't force-push over commits a reviewer has already looked at.

## Pull request checks

Every pull request runs **one workflow, PR checks**, with ten checks. **All are required** to merge into `main`, End-to-end included (since GitHub issue #133).

**Nothing runs until the pull request has the `READY_FOR_REVIEW` label.** Until then only **Ready for review** runs, and fails within seconds. That is on purpose: GitHub counts a skipped required check as passed, so this failing gate keeps an unlabelled pull request from being merged.

| Check                            | Passes when                                                                                     | How to fix a failure                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Ready for review**             | The PR has the `READY_FOR_REVIEW` label                                                         | Add the label when the PR is ready (maintainers can add it for you). Everything else then runs |
| **Linked issue**                 | The description closes at least one issue (`Closes #12`, `Fixes owner/repo#12` or an issue URL) | Edit the description. Keywords inside code blocks or HTML comments don't count                 |
| **Issue assigned to PR author**  | Every closed issue is assigned to the PR's author                                               | Ask a maintainer to assign the issue to you, then **Re-run**                                   |
| **Issue status: In Code Review** | Every closed issue's Status is **In Code Review** on the board                                  | Set the Status (sidebar → Projects → Status), or ask a maintainer, then **Re-run**             |
| **Type check (TypeScript)**      | `npm run typecheck` passes                                                                      | Run it locally and fix the errors                                                              |
| **Lint (oxlint)**                | `npm run lint` passes                                                                           | Run it locally; `npx oxlint --fix` fixes some problems                                         |
| **Formatting (Prettier)**        | `npm run format:check` passes                                                                   | Run `npm run format` and commit the result                                                     |
| **Unit tests (Vitest)**          | `npm test` passes                                                                               | Run the tests locally; see [Tests](#tests)                                                     |
| **Production build**             | `npm run build` passes                                                                          | Run it locally                                                                                 |
| **End-to-end**                   | The Playwright suite (QuickChess_E2E) passes with this change                                   | Open the run's summary; download the `playwright-report-…` artifact (traces, videos)           |

**Things to know:**

- **Changing an issue doesn't restart the checks.** After you assign the issue or change its Status, open the failed check (**Issue assigned to PR author** or **Issue status: In Code Review**) and press **Re-run**. Both only run once **Linked issue** passes. Adding the label, pushing a commit or editing the description starts a new run by itself.
- **If a check's settings changed on `main`** (for example a renamed check), a re-run still uses the old settings. Get a fresh run instead: **Update branch**, or push a commit.
- **Pull requests from forks:** GitHub gives fork runs no secrets, and the board can only be read with one. So for forks, **Issue status: In Code Review** passes with a notice instead of reading the board, and the code reviewer checks the Status.
- **First-time fork contributors:** a maintainer has to approve the workflow run before any checks start. This is a GitHub safety feature.

After each merge, **Main build** checks that `main` still builds.

## Code review and merging

- **Approvals:** every pull request needs an approving review from a **code reviewer** (see [Roles and access](#roles-and-access)); your own approval doesn't count. New commits dismiss earlier approvals, and every review conversation must be resolved.
- **What reviewers look for:**
  - correctness and edge cases
  - tests for the change
  - no unrelated changes
  - clear names and comments where the _why_ isn't obvious
  - updated docs
- **Merging:** the **author** merges, with **Squash and merge**, once the approval and all checks are in. Reviewers don't need to come back to click merge.
- **Branch cleanup:** branches are deleted automatically after merging.

## Coding standards

- **TypeScript in strict mode.** Avoid `any`, and avoid type assertions (`as`) where a proper type works.
- **Formatting is Prettier's job.** Don't hand-format. Set your editor to format on save with the repository's `.prettierrc.json`.
- **Linting:** fix lint errors rather than disabling rules. If disabling one is truly needed, add a comment explaining why.
- **Components:**
  - Use function components and hooks.
  - Screens live in `src/screens/`, the live game in `src/game/`, and shared parts in `src/components/`.
- **Styling:** build screens from the UI kit in `src/shared/ui` (Button, AlertDialog, Alert, Card, Field, Badge, Spinner, PageHeader); add a variant there rather than styling a button or alert by hand. Colours, radii and spacing are design tokens in `src/index.css` (`@theme`): use `bg-panel`, `text-ink-muted`, `rounded-control` and so on in new code. Adjust a kit component with `className` (later classes win, via `cx`). Keep screens usable on phones, and keep them accessible: labels, keyboard use and contrast.
- **Backend access:**
  - Only through `apiClient` (`src/shared/api/`), from an API module such as `gamesApi`. Never hard-code the backend's URL; `urls.ts` decides it.
  - Every answer is checked with a zod schema in `src/entities/*/model/`, which mirror the backend's types. Update them whenever the backend's API changes.
  - Error texts for players come from `toUserMessage` (`src/shared/lib/errors.ts`).
- **The server decides.** Don't apply moves or game results locally before the server confirms them.
- **Secrets:** never commit `.env` files. `NEXT_PUBLIC_` variables are public, so never put secrets in them.
- **Decisions:** for a design choice others will wonder about later, add a short entry to [DECISIONS.md](DECISIONS.md): the decision, why, and alternatives considered.

## Tests

**Coverage and reports:** `npm run test:coverage` runs the tests with coverage and writes
`reports/index.html` (totals, failed tests, least-covered files), linking the full test report
(`reports/tests/`) and coverage report (`reports/coverage/`). Every pull request shows the same
summary on its **Unit tests** check and attaches the reports (artifact `test-reports`); the latest
for `main` is published at https://quick-chess.github.io/QuickChess_Frontend/. There is no
percentage gate: a pull request fails only when a test fails. New code should come with tests
for its scenarios, errors included.

- **Every change needs tests.** A bug fix starts with a test that fails without the fix.
- **Don't delete or weaken an existing test** without a replacement that covers the same behaviour, and explain why in the pull request.
- **How to write them:**
  - Put tests next to the code they test (`Component.test.tsx`).
  - Use React Testing Library: query what the user sees (roles, labels, text), not internals.
- **No real backend:** tests use the fake backend and fake WebSocket in `src/test/helpers.tsx`, and never need the real server or network.

## Documentation

Update the docs in the same pull request as the code:

- [README.md](README.md): setup, environment variables, scripts
- [docs/](docs/): player guides, rules, FAQ, product docs. They're shown in the app at `/docs`; register a new page in `src/features/docs/model/registry.ts`. In a Mermaid diagram, don't write `;` (Mermaid reads it as the end of a line; a test checks).
- [.env.example](.env.example): every build-time variable
- [AGENTS.md](AGENTS.md) and [docs/dev/codebase-map.md](docs/dev/codebase-map.md): the short project context and the file-by-file map, read by new contributors and AI coding assistants. Update them when you add, rename or remove files, or change commands, structure or rules. (`docs/dev/` isn't shown in the app.)
- API and WebSocket reference: in the [backend's docs](https://github.com/Quick-Chess/QuickChess_Backend#documentation).

## Reporting bugs and requesting features

Open an issue with the matching template:

- **Bug report:**
  - steps to reproduce
  - expected and actual behaviour
  - browser and operating system
  - any **request id** from an error message (it lets us find the server logs)
- **Feature request:**
  - the problem you want solved
  - your proposed solution
  - alternatives you considered

Search existing issues first to avoid duplicates.

## Security issues

**Don't open public issues for security vulnerabilities.** Report them privately: **Security → Report a vulnerability** in the repository. Include steps to reproduce and the impact. We'll respond as soon as we can.

## Getting help

- **About an issue:** ask in its comments.
- **About your pull request:** ask in the pull request.
- **Setup problems:** check the [README's troubleshooting table](README.md#troubleshooting) first, then open an issue.

Thank you for contributing! ♟️
