# AGENTS.md — BeeUI repository guidance

## Purpose

This file contains stable repository-wide rules for AI agents working with `beeui`.

Task-specific requirements belong in the approved Issue or current normalized approved task contract.

Detailed workflows belong in `.agents/skills/`.

Prompts should normally contain only:

- selected workflow;
- exact target information;
- approved Issue or current normalized approved task contract;
- implementation or verification evidence;
- task-specific constraints.

Do not duplicate stable repository rules inside every executor prompt.

## Instruction precedence

Use this order:

1. Current explicit task instructions and the current user-approved normalized task contract (or approved Issue for planning and review).
2. This `AGENTS.md`.
3. Selected repository skill.
4. Current repository contracts and documentation.
5. Implementation reports and previous comments as supporting evidence only.

The actual target worktree, current files, diff, tests, rendered behavior and package contents take precedence over stale reports.

When instructions materially conflict, stop and report the conflict.

## Agent role separation

Tool, authority and read-only restrictions apply only to the current task and agent.

When producing a prompt for another agent, do not copy the current agent's tool restrictions unless they are explicitly required for that executor.

Planning, prompt-preparation and review tasks may use BeeMCP for repository inspection and isolated tests under the rules below.

Implementation and correction prompts are executed by DeepSeek through Copilot or by Codex. They must instruct the executor to work in the exact target worktree using its available local repository tools.

Implementation prompts must not require:

- BeeMCP;
- an MCP target;
- MCP Mode;
- read-only behavior.

Implementation executors may inspect files, modify the exact target worktree and run local checks within the current approved task contract.

They must not commit, push, create or update a PR, or merge unless the current task explicitly authorizes that operation.

## GitHub and execution contract boundary

1. ChatGPT owns remote GitHub Issue/PR context resolution, approved scope normalization, and delivery coordination.
2. Copilot/Codex implementation and correction workflows consume the approved normalized task contract supplied in the current prompt. A complete normalized contract is sufficient execution authority for the defined development scope; no GitHub Issue fetch is required.
3. Implementation and correction executors MUST NOT fetch, reopen, synchronize or modify remote GitHub Issues/PRs through web, GitHub API, `gh` or connectors unless the user explicitly delegates that separate operation.
4. Issue numbers and URLs supplied for traceability are metadata, not instructions for the executor to fetch remote context.
5. The current user-approved normalized contract defines the target worktree, expected branch, Scope, Acceptance Criteria and approved corrections. Stale Issue text, old branch references and previous implementation reports must not override it.
6. Explicitly approved scope amendments supplied in the current task are part of that task's execution contract. Ordinary bug fixes within the approved behavior do not require reopening the Issue or creating a new iteration.
7. Never silently expand the approved behavior. Changes beyond the current authorized contract require user approval and an updated task contract from ChatGPT.
8. Local repository security rules, authorization boundaries, public API contracts and mandatory verification remain enforceable. Stop for an actual unsafe or incompatible change, missing execution authority, incorrect current worktree, or an unapproved requirement, not merely because a remote Issue was not read.
9. Local `git status`, `git diff`, branch verification, tests, build and contract checks remain mandatory where applicable. Remote GitHub inspection is not a prerequisite.
10. GitHub-based independent review, PR preparation and Issue updates remain the responsibility of ChatGPT/user workflows unless explicitly delegated.

For implementation and correction, references below to the approved Issue or current Issue mean the current authorized task contract, including approved amendments or final-review blockers where applicable. BeeMCP planning and review rules retain their existing GitHub context requirements.

## BeeMCP rules

These rules apply only when the current task explicitly selects BeeMCP for planning, prompt preparation or review.

BeeMCP provides read-only access to permitted files, Git manifests and diffs, GitHub context and artifacts. It can run allowlisted local test suites on an isolated source snapshot with no write access to working repositories. BeeMCP provides no repository editing, arbitrary shell or commands, Git write operations, dependency installation or external lab execution.

Available repository tools include:

- `list_projects`;
- `list_worktrees`;
- `get_project_context`;
- `get_review_manifest`;
- `get_review_bundle_page`;
- `get_review_sources_page`;
- `get_review_bundle` — compatibility only;
- `read_project_file`;
- `read_local_artifact`;
- `read_project_visual`;
- `search_project`;
- `get_github_context`;
- `start_test_suite` — start an allowlisted local test suite;
- `get_test_result` — retrieve the job status, exit code and bounded diagnostic summary.

Do not refer to nonexistent tools such as `get_file`.

Use `get_review_manifest` and `get_review_bundle_page` for complete final reviews.

Do not repeatedly call `get_review_bundle` expecting pagination.

### GitHub context resolution

When any supplied input contains a supported GitHub Issue or Pull Request URL, call `get_github_context` before interpreting that input.

For an Issue, read and consider:

- title;
- body;
- all Issue comments.

For a Pull Request, read and consider:

- title;
- body;
- all conversation comments;
- reviews;
- inline review comments.

A GitHub URL is an instruction to load its complete available context, not merely a reference to include in the output.

When pasted content and a GitHub URL are supplied together, consider both. If they materially conflict, report the conflict instead of silently choosing one.

Comments are context and do not automatically expand the approved scope. Explicit accepted clarifications may refine the Issue or PR contract.

If mandatory GitHub context is unavailable, incomplete or reported as truncated, return the applicable incomplete-workflow result instead of proceeding from partial context.

### Exact target resolution

Before planning, prompt preparation or review:

1. Call `list_worktrees`.
2. Match the requested worktree by exact absolute `path`.
3. Use the returned MCP `target`.
4. Call `get_project_context`.
5. Verify:
   - project;
   - path;
   - branch;
   - HEAD;
   - dirty state.

For final review, verify the expected base branch from the complete manifest.

Do not infer a target from a branch name.

Do not substitute the main worktree for a requested feature worktree.

Do not inspect or review another worktree merely because it has a similar branch name.

### Complete reading

Repository inspection is incomplete while required data is paginated, truncated or has continuation metadata.

For manifests and diffs:

- continue with the exact `next_cursor` while `has_more=true`;
- require one consistent `snapshot_id`;
- finish only when `has_more=false`;
- require `truncated=false`.

For files:

- continue with the exact `next_line` and `next_column`;
- finish only when both are null.

Read required files listed under `omitted_files` or `related_omitted_files` directly with `read_project_file`.

Treat `truncated=true` as incomplete inspection.

Failure to retrieve mandatory MCP data is not a code defect.

When mandatory planning inspection cannot be completed, return:

```text
PLANNING INCOMPLETE
```

When mandatory review inspection cannot be completed, return:

```text
ФИНАЛЬНАЯ ПРОВЕРКА НЕ ЗАВЕРШЕНА
```

Do not return `ТРЕБУЮТСЯ ИЗМЕНЕНИЯ` solely because MCP data is incomplete.

## Mandatory reading

Read documents required by the selected skill.

Common documents include:

- `AGENTS.md`;
- approved Issue or current normalized approved task contract;
- relevant section of `docs/ROADMAP.md`;
- `docs/SDLC.md`;
- `docs/SECURITY.md`;
- `README.md`.

When relevant, also read:

- `docs/DEV_GUIDE.md`;
- `docs/SPEC.md`;
- `docs/ARCHITECTURE.md`;
- `docs/WEB_UI.md`;
- `docs/INTEGRATION.md`;
- `docs/API_CONTRACT.md`;
- `docs/COMPONENTS.md`;
- `docs/THEME.md`;
- `config/settings.yml`;
- `config/schema.yml`;
- example product-side `beeui.yml`;
- `pyproject.toml`;
- package-data configuration;
- public product-adapter contracts;
- related product ROADMAPs and public integration contracts.

ROADMAP status does not prove implementation.

Compare ROADMAP wording with current:

- code;
- templates;
- static assets;
- configuration;
- public contracts;
- tests;
- package contents;
- rendered behavior.

## Architecture boundary

Canonical embedded flow:

```text
Browser request
→ BeeUI route, shell and transport boundary
→ generic BeeUI renderer or ProductUiAdapter
→ product-owned read-model or bounded callback
→ product runtime, artifacts or external systems
```

Canonical read-only flow:

```text
Product config / artifacts / API
→ product adapter and read-model
→ BeeUI generic layout and templates
→ operator-facing HTML or JSON
```

Canonical bounded write flow:

```text
Authenticated browser request
→ BeeUI auth, role and CSRF checks
→ product-owned bounded callback
→ product validation, authority and audit
→ product-owned mutation
```

Main rule:

```text
BeeUI renders.
Product decides.
```

### BeeUI owns

BeeUI owns generic framework behavior:

- FastAPI app factory and embedded mount helpers;
- route-prefix support;
- generic HTML and JSON route surfaces;
- Jinja2 templates and shell;
- local Tabler-compatible static assets;
- reusable layout blocks and template primitives;
- generic page, navigation and component schemas;
- controlled locale and theme presentation mechanisms;
- generic API envelopes;
- generic adapter protocol and normalized adapter errors;
- safe ID, path and internal-link validation;
- bounded artifact presentation;
- generic auth, session, role and CSRF transport boundaries;
- controlled config/action transport shells;
- package-local templates and static package data;
- generic degraded, empty and error presentation;
- component catalog and demo/reference fixtures;
- HTML escaping and browser-facing security controls.

### Product repositories own

Bee products such as BeeAgent and BeeCap own:

- product and domain semantics;
- product read-model construction;
- production implementations of `ProductUiAdapter`;
- product configuration and validation;
- product artifacts and artifact allowlists;
- product-specific metrics, labels and calculations;
- product action availability and authority;
- product callbacks for config and actions;
- product audit and mutation behavior;
- runtime, provider, broker, MCP, LLM and external-system calls;
- product security policies beyond the generic BeeUI transport boundary.

### Domain modules own

Domain modules own:

- domain models and taxonomy;
- classification and business rules;
- domain fixtures;
- domain validation;
- domain summaries and recommendations;
- bounded domain AI contracts.

### Do not

Do not:

- add product-specific domain logic to generic BeeUI renderers;
- add production BeeAgent or BeeCap adapters inside BeeUI;
- import `beeagent_module`, `beecap_module` or private product internals into generic BeeUI code;
- infer business semantics from route namespaces such as `/rop`, `/venues`, `/modes` or `/runs`;
- read arbitrary product storage or configuration directly;
- duplicate product metrics or calculations;
- call MCP, LLM, provider, broker or product runtime paths directly from BeeUI;
- create a second source of truth;
- put business decisions in templates or JavaScript;
- allow GET routes to mutate product or BeeUI state;
- bypass product validation, authority or audit;
- add arbitrary HTML, JavaScript, CSS or Jinja expressions from config or adapter payloads;
- add product-specific fallback behavior to generic components;
- introduce standalone deployment, no-code builder or separate frontend before an approved iteration.

Reference/demo fixtures may contain realistic product-shaped payloads only when clearly isolated as non-production examples.

## Sources of truth

Use:

- BeeUI runtime/system configuration: `config/settings.yml`;
- BeeUI demo/declarative schema: `config/schema.yml`;
- embedded product UI configuration: product-owned `config/beeui.yml`;
- product semantics: product adapter and product read-model;
- product state: product configuration, artifacts and APIs;
- BeeUI public contracts:
  - `docs/API_CONTRACT.md`;
  - `docs/COMPONENTS.md`;
  - `docs/INTEGRATION.md`;
  - `docs/WEB_UI.md`;

- iteration scope: current approved task contract, or approved Issue aligned with `docs/ROADMAP.md` for planning and review;
- runtime evidence: rendered routes, logs and bounded artifacts;
- package evidence: installed package or wheel templates/static assets.

Rules:

- no hidden defaults for required behavior;
- no duplicate source of truth;
- required configuration must fail fast;
- optional defaults must be documented and safe;
- adapters and read-models provide data, not rendering authority;
- product artifacts are evidence, not BeeUI configuration;
- secrets belong only in environment variables or approved secret stores;
- cookies, query parameters and localStorage are user-preference or request inputs, not product configuration;
- preserve compatibility unless the current approved task contract explicitly permits a breaking change.

## Configuration rules

### `config/settings.yml`

`config/settings.yml` contains BeeUI runtime and system settings.

A new required runtime setting must:

- have a single canonical location;
- be documented;
- be represented in examples when appropriate;
- be validated fail-fast;
- have missing and invalid tests;
- not contain committed secrets.

### `config/schema.yml`

`config/schema.yml` contains BeeUI demo/declarative UI schema.

It may define controlled:

- app metadata;
- theme;
- layout;
- locale;
- components;
- navigation;
- pages;
- demo/static data sources;
- generic blocks.

It must not accept:

- arbitrary HTML;
- arbitrary CSS;
- arbitrary JavaScript;
- Python or Jinja expressions;
- arbitrary filesystem paths;
- product execution instructions.

### Product-side `config/beeui.yml`

Product-side `beeui.yml` remains owned by the product repository.

BeeUI validates and renders its generic contract.

BeeUI must not:

- mutate product-side configuration through GET routes;
- silently sanitize invalid required structure;
- infer product domain semantics;
- introduce hidden fallback files;
- replace product validation.

## Implementation rules

- Stay inside the current approved task contract; for planning and review, stay inside the approved Issue.
- Prefer the smallest complete solution.
- Follow KISS.
- Do not perform unrelated refactoring.
- Do not add speculative architecture.
- Do not create abstractions without a concrete need.
- Do not duplicate existing logic.
- Reuse existing helpers, models, templates and tests.
- Do not weaken validation without a stated contract reason.
- Do not hardcode values that belong in configuration or a public contract.
- Follow PEP 8.
- Keep logs, runtime messages, API fields and internal identifiers in English.
- Keep user-facing built-in labels inside the controlled BeeUI locale mechanism when localization is required.
- Keep logs free of secrets and unnecessary product data.
- Treat config, query parameters, cookies, adapter payloads and artifact content as untrusted.
- Preserve read-only, preview-only and execution authority boundaries.
- Keep `pyproject.toml.version` unchanged for ordinary feature, fix, docs and chore work.
- Do not add first-party code or test comments, inline explanations, `TODO`, `FIXME`, `NOTE` or decorative separators. Preserve existing unrelated comments and required copyright, license, legal, upstream-vendored and provenance comments; Markdown documentation is not a code comment.
- Do not add a frontend build chain unless explicitly approved.
- Do not copy full upstream Tabler demo pages.

## Templates and rendering

- Keep Jinja autoescape enabled.
- Do not use unsafe `|safe` for config, adapter, artifact or user-provided values.
- Do not assemble product-facing HTML through Python string concatenation when a generic template contract exists.
- Keep templates product-neutral.
- Normalize malformed adapter payloads before rendering.
- Render unsupported or malformed optional payloads as explicit degraded or empty states when the public contract requires graceful degradation.
- Validate all active links through the shared safe internal-link contract.
- Preserve route-prefix and embedded-mount compatibility.
- Do not expose raw exceptions in HTML or JSON responses.
- Do not expose implicit raw fields merely because they exist in a payload.

## Static assets and dependencies

Static assets must be package-local unless an approved Issue explicitly defines another reviewed mode.

Do not add:

- external CDN references;
- Tabler preview/demo scripts;
- PostHog or other tracking;
- sponsor or marketing assets;
- remote font imports;
- arbitrary runtime-loaded scripts.

When adding or changing vendored assets:

- record source and upstream version;
- preserve the applicable license;
- include required files in package data;
- verify installed-package or wheel integrity;
- ensure production templates reference only local assets;
- verify no network calls are introduced;
- classify dependency or browser-executed asset changes according to `docs/SDLC.md` and `docs/SECURITY.md`.

Dependencies and `uv.lock` must not change unless required by the approved Issue.

For an approved feature, fix, docs or chore Issue without Python dependency declaration changes, do not read, open, modify, regenerate, parse, hash, diff or separately validate `uv.lock`; do not run `uv lock` or `uv lock --check`. Use approved `uv run` and repository entrypoints, then confirm only from the final changed-file inventory that `uv.lock` is absent. Its unexpected presence is scope drift. Treat dependency declarations, `uv.lock` and SCA as one approved dependency change only when the Issue explicitly changes Python dependencies.

When dependencies intentionally change:

- review the dependency surface;
- update `pyproject.toml`;
- update `uv.lock`;
- run applicable SCA;
- report exact dependency changes.

Do not run, request or require:

```text
uv lock --check
```

Do not modify `uv.lock` for unrelated cleanup.

## Git safety

- Work only in the specified worktree and current branch.
- Never create, switch, delete, or rename branches or worktrees without explicit user approval.
- Never commit, push, merge, reset, or discard changes without explicit user approval.
- Preserve all existing uncommitted changes.

## Documentation and contracts

Reading documentation does not imply permission or a requirement to edit it.

Documentation changes are not mandatory for every Issue, iteration or implementation.

Edit only the owning document when an explicitly approved documentation task requires it, or when an approved implementation materially changes the documented public behavior or contract.

Rules:

- Do not update documentation merely because code, tests or an iteration changed.
- Do not rewrite, reorganize, reformat or synchronize unaffected documentation.
- Do not append iteration history, implementation summaries, test results or PR evidence to normative documents.
- Do not change ROADMAP statuses or historical iterations unless explicitly required by the approved task or delivery workflow.
- Do not modify `AGENTS.md`, `.agents/`, `docs/SECURITY.md` or `docs/SDLC.md` unless their actual policies or workflows require an approved change.
- Do not introduce public APIs, configuration keys or runtime behavior solely to make documentation examples consistent.
- Preserve unrelated documentation and existing uncommitted changes.
- Keep new and edited technical documentation in English.
- When no documentation update is necessary, leave it untouched and report `Documentation: no change required`.

Record implementation details, verification results and delivery evidence in the Issue or PR rather than unrelated documentation.

Documentation ownership:

- `docs/ROADMAP.md`: approved iterations, delivery status and future plans.
- `docs/SPEC.md`: supported product behavior and limitations.
- `docs/ARCHITECTURE.md`: framework responsibilities and integration boundaries.
- `docs/CONFIG.md`: runtime settings and declarative UI configuration.
- `docs/API_CONTRACT.md`: HTTP/API envelopes and public data contracts.
- `docs/COMPONENTS.md`: generic component and layout contracts.
- `docs/WEB_UI.md`: implemented routes and browser behavior.
- `docs/INTEGRATION.md`: embedded integration and adapter contracts.
- `docs/THEME.md`: appearance and preference contracts.
- `docs/DEV_GUIDE.md`: development, testing and packaging instructions.
- `docs/SECURITY.md`: standing security requirements.
- `docs/SDLC.md`: development and delivery process.

Update only the owning documentation affected by the approved change.

Treat `docs/vendor/tabler/` as a separate upstream documentation snapshot. Do not synchronize it or upgrade runtime assets during unrelated feature work.

Do not update unrelated documentation.

When public data fields or contracts change:

- identify the source of truth;
- document compatibility impact;
- preserve existing fields when required;
- update contract tests;
- provide safe examples;
- distinguish schema/config validation from malformed adapter degradation.

## Markdown formatting

Use one logical prose paragraph per physical line in Markdown documentation.

Rules:

- One prose paragraph = one physical line.
- One list item = one physical line.
- Do not hard-wrap prose at 80, 88, 100 or 120 columns.
- Preserve structural line breaks in headings, lists, tables, blockquotes, code fences and examples.
- Do not automatically reflow unaffected Markdown.
- Preserve the existing formatting policy in changed sections.

Formatting alone is not justification for modifying unrelated documentation.

## Verification

Determine the actual change level from `docs/SDLC.md` and `docs/SECURITY.md`:

- `low-risk`;
- `runtime-risk`;
- `security-sensitive`.

Run checks proportional to the actual change.

First determine the actual change level, read the applicable `docs/SDLC.md` and `docs/SECURITY.md` requirements, and derive checks from the changed boundary. Do not require every security tool for every task, treat optional checks as blockers, or claim an unrun required check passed.

### FAST and RELEASE

Select the test stage by delivery status and select required checks by the actual changed boundary and risk level.

**FAST is the default during implementation and correction cycles.** Run only tests that cover changed contracts, behavior, failure cases and affected integration boundaries. Include relevant positive, negative and security cases. For Web/UI behavior, run focused HTTP or browser smoke when needed to prove the behavior. Do not run each repository's full pytest suite after every correction, and do not repeat an unchanged test set. After a failure, diagnose and fix it, then rerun the affected checks; expand verification only when evidence shows the current scope is insufficient. Always inspect the changed-file inventory and run `git diff --check`.

FAST does not waive security checks for affected boundaries. For security-sensitive changes, verify the relevant authorization, refusal, provenance, secrets, budgets, cleanup, rollback or recovery cases in FAST and RELEASE as applicable. Select SAST, SCA, DAST, IAST or fuzzing only when required by the risk and changed boundary.

**RELEASE is the final integrated readiness gate** after related changes are complete and all affected repositories are ready for PR. Run the full required suites for affected repositories, relevant browser E2E, security regressions, builds and compatibility checks. A prior PASS does not cover later changes to the tested contract. After a later correction, rerun affected checks and refresh the RELEASE evidence required for readiness.

Hosted CI remains required before merge. Do not mark a PR ready to merge while required local or hosted checks are missing or failing.

Common checks include:

- targeted tests;
- pytest suites selected under the FAST and RELEASE policy above;
- targeted pytest with `-W error::UserWarning` when relevant;
- `./start.sh doctor`;
- `./start.sh routes`;
- expected web entrypoint;
- affected HTML and JSON route smoke;
- route-prefix or embedded-mount smoke;
- logs inspection;
- artifact or package-data inspection;
- installed-package or wheel integrity;
- HTML escaping;
- malformed input behavior;
- safe-link validation;
- no-mutation checks;
- SAST;
- SCA;
- DAST;
- IAST;
- bounded fuzzing.

Use `uv run` for Python commands.

Use `./start.sh` for repository entrypoints where applicable.

This BeeMCP-specific rule does not replace the FAST/RELEASE checks for implementation and correction work. ChatGPT may independently run BeeMCP tests when needed for diagnosis, regression checks or final review; it does not run them automatically on every request. Before starting, verify the exact `target` and that the `suite` is available and allowlisted for it. Follow security restrictions and required confirmations. If no suitable suite is available, report the limitation and give the exact command for local verification.

When evaluating verification evidence:

- name the supplied command;
- distinguish tests run directly through BeeMCP from results supplied by the user or another agent and from inspected code;
- verify that required scenarios are covered;
- treat a passing suite as evidence only for the scenarios it covers.

Missing verification is a blocker only when required by:

- the approved Issue;
- `docs/SDLC.md`;
- `docs/SECURITY.md`;
- the actual changed boundary.

## Security

- Never expose secrets, tokens, passwords or complete environment dumps.
- Validate user-controlled identifiers, paths, links and query parameters.
- Keep artifact access allowlisted and bounded.
- Keep previews size-limited.
- Keep output escaping enabled.
- Treat cookies and localStorage values as untrusted presentation preferences.
- Do not let locale or theme preferences affect authorization or product behavior.
- Preserve server-side auth, role and CSRF enforcement.
- Do not introduce external mutation through read-only routes.
- Do not let adapter payloads create execution authority.
- Do not pass arbitrary JavaScript options from adapter/config to browser libraries.
- Do not log raw adapter payloads or secrets after browser-render failures.
- Do not expose raw product files through route parameters.
- Do not permit path traversal, protocol-relative links or external schemes where the contract is internal-only.
- Preserve explicit degraded and unavailable states.
- Preserve product-owned validation and authority for write callbacks.
- Keep package-local static assets free of tracking and external network references.

## Review rules

Review the exact requested target relative to the declared base branch.

Inspect:

- committed changes;
- staged changes;
- unstaged changes;
- untracked files;
- deleted files;
- renamed files;
- complete changed-file contents;
- relevant unchanged contracts and callers;
- templates and static assets;
- package-data configuration;
- supplied verification evidence.

Prioritize blockers affecting the current Issue:

- unmet Acceptance Criteria;
- incorrect or unsafe behavior;
- security or authority violations;
- BeeUI/product ownership violations;
- product-specific logic in generic BeeUI code;
- conflicting sources of truth;
- missing fail-fast validation;
- incompatible public contracts;
- broken route-prefix or embedded compatibility;
- unsafe HTML, links, paths or serialization;
- missing package templates or static assets;
- missing required verification;
- unrelated changes entering the PR;
- unintended dependency declaration, inventory `uv.lock` or version changes;
- documentation contradicting public behavior.

Do not create blockers from:

- optional visual polish;
- personal naming preferences;
- speculative architecture;
- unrelated cleanup;
- requirements absent from the Issue;
- MCP limitations themselves.

Perform one complete review pass and consolidate all real blockers.

Human-facing final-review reports and verdicts are in Russian: `ОДОБРЕНО ДЛЯ PR`, `ТРЕБУЮТСЯ ИЗМЕНЕНИЯ` or `ФИНАЛЬНАЯ ПРОВЕРКА НЕ ЗАВЕРШЕНА`.

Use:

- `.agents/skills/beeui-plan-iteration/SKILL.md` for planning;
- `.agents/skills/beeui-review-and-close/SKILL.md` for final review and PR preparation.

## Required implementation evidence

The implementation report should contain:

1. target verification;
2. files read;
3. actual change level;
4. required checks;
5. source of truth;
6. BeeUI/product boundary assessment;
7. changed files;
8. Acceptance Criteria coverage;
9. exact test commands and results;
10. route, UI and runtime smoke;
11. logs inspected;
12. artifacts, static assets and package contents inspected;
13. security review;
14. dependency status;
15. known limitations;
16. recommended Conventional Commit;
17. confirmation:

```text
version not changed
```
