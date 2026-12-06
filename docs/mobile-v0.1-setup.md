# MG&CO Dashboard Mobile v0.1

## Setup review

- Local development branch `mobile-v0.1` starts at `91d45e3359d29a9309de989378f20a87caccc31f`, verified against GitHub `main` on December 5, 2026. The branch name was available on GitHub at setup.
- Origin: https://github.com/ceogomaa-1/mgcodashboard.git. The branch has no upstream.
- The mobile checkout is `C:/Users/New/Desktop/mgcloeadsproject/mgcodashboard-mobile`, alongside the existing dashboard checkout. This separate clone has its own Git metadata. The Codex workspace contains a copy of this review note.
- This review note is the only intended working tree change. No app dependencies were installed and no commits, pushes, or deployments were made.

## First milestone

Use Flutter for Android and iOS. Start on Windows with Android and arrange a macOS and Xcode environment for iOS testing. Begin with a mock-data, read-only **Client Workspace Overview** showing a workspace name, a small service summary, and loading, empty, and error states.

The web route `GET /api/client/me` re-exports `GET /api/client/workspace`. It resolves client access through the server-side Supabase session. Confirm the native session and tenant scoping against staging before connecting the mobile app. Keep privileged credentials server-side. The admin overview has a separate cookie-based authentication flow and is outside this milestone.

Use VS Code for editing and reviewing diffs, its terminal for Flutter and Git, and Codex for scoped changes and review summaries. Flutter and `adb` were absent from PATH during setup. Android development needs the Flutter SDK, Android SDK, and an emulator or test device. iOS builds and simulator tests need macOS and Xcode.

Keep `mobile-v0.1` as the first milestone branch. Create `mobile-v0.2` from the approved `mobile-v0.1` tip when work on the next milestone starts. Use the same approach for later milestones through `mobile-v1.0`. Keep mobile code under `mobile/` and use synthetic data locally. Before the first push, review GitHub branch rules and any branch-triggered deployments, including hosting integrations. Review repository tasks, scripts, and extensions before trusting the workspace.

## Prompts for small changes

1. **Verify tools** — Check Flutter, Android SDK, and emulator availability. Report blockers without changing the web project.
2. **Scaffold** — On mobile-v0.1, scaffold Flutter under mobile/ only. Run flutter analyze and a smoke test. Show the diff and test output.
3. **Mock screen** — Build Client Workspace Overview with local fixture data and loading, empty, and error states. Verify small-screen layout and large text. Show screenshots and tests.
4. **Staging integration** — Propose the native authentication and read-only data contract. Check tenant isolation with authorized staging test accounts before any production integration.

## Approval before Git actions

For each change, present the changed files, diff summary, test output, remaining risks, and proposed commit message. Wait for approval before committing. Show the resulting commit, target remote, and branch before requesting approval to push. A proposed message for this note is `docs: record mobile v0.1 setup and scope`.

For every prompt above, add: “Handle only this step on the mobile milestone branch. Add a dated review note with the purpose, changed files, checks and results, and proposed commit message. Show me the diff and wait for approval before committing. After committing, show me the commit and exact GitHub destination and wait for approval before pushing.”
