# COMPONENTS — BeeUI

## Purpose

BeeUI provides generic, product-neutral Tabler presentation blocks. Products send normalized read-models through `ProductUiAdapter`; BeeUI validates and renders them without importing product rules. This document describes supported contracts rather than the chronological history of iterations.

**Do not copy upstream Tabler preview HTML or scripts into a product.** Reuse BeeUI blocks, shared Jinja primitives and package-local assets. The upstream reference snapshot is `docs/vendor/tabler/`, while runtime assets are installed under `src/beeui_module/web/static/vendor/`.

## Two presentation surfaces

- **Configured/demo pages:** declarative blocks sourced from `config/schema.yml` or configured page definitions.
- **Adapter-backed product pages:** a product returns `layout[]` with typed blocks. This is the surface for advanced data tables, charts, the chat workspace and product-specific read-models.

The two systems are not interchangeable schemas. Do not assume an adapter-only block can be introduced as a schema block without its own reviewed contract.

## Generic layout blocks

| `type`                                           | Purpose                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `hero_snapshot`                                  | Summary card with status, values and internal links.                               |
| `metric_card`                                    | Single stat with optional status, hint, safe href and icon.                        |
| `kpi_strip`, `kpi_grid`                          | Bounded responsive KPI groups.                                                     |
| `operator_hero`                                  | High-level operator summary with controlled local illustration and trend metadata. |
| `venue_summary_grid`, `venue_card`, `mode_cards` | Product-neutral summary presentation patterns.                                     |
| `state_grid`                                     | Dense key/value state presentation.                                                |
| `quick_links`, `artifact_links`                  | Safe internal operator and artifact navigation.                                    |
| `run_table`, `status_table`, `event_table`       | Bounded generic tabular summaries.                                                 |
| `attention_list`                                 | Bounded severity-marked event/attention entries.                                   |
| `raw_json_panel`                                 | Escaped JSON presentation; never an editable object.                               |
| `chart`, `leaderboard`                           | Visual summaries from validated numeric/list input.                                |
| `data_table`                                     | Searchable/sortable/paginated advanced table with optional bounded actions.        |
| `filter_form`                                    | Product-owned GET filters using validated field types.                             |
| `group`                                          | Bounded nesting of layout blocks, currently vertical.                              |
| `chat_workspace`                                 | Bounded Case/conversation/history/context/composer presentation.                   |
| `managed_terminal`                               | Bounded terminal tabs, command input, output and protected product actions.        |
| `investigation_graph`, `technical_logs`           | Bounded read-only graph and log presentation on adapter-backed pages.              |
| `canvas_workspace`                               | Investigation graph with a collapsible, resizable rail of read panels.            |
| `degraded`                                       | Explicit safe fallback for malformed or unsupported block content.                 |

### Placement and size

`width`, `span` and `size` are mutually exclusive. `width`/`span` use integer grid spans 1–12; `size` is one of `S`, `M`, `L`, `XL` and maps to a fixed responsive class. Invalid adapter-backed sizing falls back to full width. Do not pass class names supplied by products into templates.

`kpi_grid.columns` supports 1, 2, 3 or 4 columns, defaulting to four for missing/invalid adapter data. `group` uses a bounded recursion depth of three. Broken optional blocks degrade rather than throwing server errors.

### Metric cards and icons

A `metric_card` uses `title`, `value` and optional status/hint. Optional `href` must be internal and validated. Optional `icon` uses a safe canonical Tabler icon name; `icon_tone` uses a fixed allowlist with safe fallback. Existing cards without `href` remain non-clickable. Product-owned data never supplies raw SVG/HTML or CSS.

## Charts and leaderboard

`chart` accepts an optional `title`, `subtitle`, `kind`, `height`, `series`, `categories`, `labels`, `unit`, `status`, `hint` and empty-state message. Implemented kinds are `line`, `bar`, `area`, `donut` and `funnel`; unsupported/malformed kinds degrade safely.

- All series and numeric coordinates are bounded and checked for finite values.
- Product adapters cannot pass arbitrary ApexCharts configuration or arbitrary colors/classes.
- Chart options are normalized and encoded as JSON for the browser; the chart asset is package-local and loaded only when necessary.
- Missing data produces an honest empty/degraded state, not a fabricated chart or HTTP 500.
- Charts nested in `group.children` are detected through the existing layout lifecycle.

`leaderboard` takes bounded ranked `items[]` with rank, escaped label, initials-only avatar, allowlisted tones, finite progress clamped to 0–100, values and optional metadata. Invalid entries are omitted. No arbitrary image URLs or CSS are accepted.

## Advanced `data_table`

A product-supplied `data_table` has `type`, required `title`, `columns[]`, `rows[]`, and optional `id`, `description`, `toolbar`, `pagination`, `variant`, `striped`, `mobile`, `selectable`, `nowrap`, `compact`, and standard sizing.

An `actions` column may set `actions_align: start` to align its actions at the beginning of the cell. Omitted or unsupported values retain the default end alignment.

The table delegates canonical rendering to `components/primitives/canonical_table.html`. Recognized cell kinds include `text`, `muted`, `link`, `badge`, `status`, `avatar_text`, `progress`, `actions` and `toggle`. Unknown cell types degrade to escaped text; missing values display as `n/a`; unsafe links are omitted. Malformed columns/rows retain an explicit degraded table/card state, rather than crashing.

### Toolbar and GET filters

`toolbar` may contain an optional GET form and controls: `search`, `entries`, `fields[]`, `hidden`, `column_toggles[]`, `actions[]`, `apply`, `reset`. Supported functional filter field families include `text`, `select`, `checkboxes` and `date_range` (through locally packaged Litepicker when needed).

- The product owns query semantics, filtering, sorting, pagination and counts.
- An Apply action is shown only when explicitly declared; adding a date range does not invent an Apply action.
- Sort links, reset, filters, pagination and column toggles use validated internal hrefs and preserve mount prefixes.
- A safe stable table `id` enables optional same-origin progressive GET replacement. Without JS or on failure, ordinary URL/form navigation still works.
- Progressive search with an identified table debounces trimmed search strings of three or more characters, suppresses stale requests and updates URL history on successful replacement. Product-owned direct GET behavior for shorter queries remains independent.
- Functional GET forms disable browser autocomplete; no DataTables/List.js runtime is introduced.

### Pagination

`pagination.pages[]` uses validated internal hrefs with a display label and optional positive page number. The renderer collapses large page lists to a bounded neighborhood with first/current/last and ellipses. Duplicate/unsafe pages are omitted. Optional previous/next and `pagination.page_size` use safe product-supplied links/values; BeeUI does not invent page sizes.

### Bounded actions

`toolbar.actions[]` and `actions` cells may contain safe navigation `href` items or explicit product action metadata (`action_id`, escaped label/description, bounded string `args`, optional confirmation and typed fields).

Supported bounded action fields are `text`, `email`, `number`, `select`, `checkbox`, `radio` and `password`. Password fields are always initialized empty; never render supplied secrets. Optional inline editing and the guarded `pending_action_id` presentation use the existing action transport, not a new endpoint.

The default action flow is `preview_confirm_execute`: protected preview, separate confirmation, then protected execute. An explicit `direct_execute` action may use the same protected execute route for a bounded toolbar form or inline edit. Products may provide strictly validated `follow_up_action_id`/`follow_up_match_arg` behavior using only previously rendered permitted actions. A confirmation dialog is not authorization: the host must recheck role/CSRF/ownership/policy and audit the action.

## `filter_form`

`filter_form` is a standalone generic GET filter block supporting bounded `text`, `select`, `checkboxes` and `date_range` controls, hidden query arguments, safe Apply/Reset URLs, optional column-toggle behavior and the same link/path validation as tables. It does not perform product-side filtering and cannot execute a POST action.

## Managed terminal

`managed_terminal` renders product-supplied `tabs`, a selected tab, bounded `history`, action identifiers and a bounded string `context` used as action payload. Tabs and Inspector links accept internal URLs only and respect embedded route prefixes. Commands and output render as escaped text. Create, execute and close use the existing authenticated action transport and CSRF protection; the product owns authorization, execution, redaction and persistence. The component presents a restricted command broker and does not imply arbitrary shell support.

The terminal uses a bounded xterm line input with command history and an accessible form fallback. It refreshes the protected action context after each mutation. Opening the Terminal view creates the first session through the protected action when none exists; the GET remains read-only and no command runs automatically. Compact tabs restore the last selected open session and provide individual close controls.

## Generic detail page

`render_beeui_detail_page()` consumes a normalized page model with an optional safe `back_href`, title, subtitle, warnings and sections. Standard section kinds are `key_value`, `text`, `table` and `links`. Details can also contain read-only graph and technical log sections and an optional generic `layout` alongside sections. Text is escaped; unsupported sections are omitted/degraded, and unsafe internal links are rejected. See [API_CONTRACT.md](API_CONTRACT.md) for the model and [WEB_UI.md](WEB_UI.md) for rendering behavior.

A `key_value` item can supply a compact `display` and set `copy: true` to copy its full string `value`. A `quick_links` item can supply an internal Inspector `href` and validated `inspector_id` to open the existing Inspector instead of navigating.

### Graph and technical logs

Adapter-backed pages may also use these presentations as layout blocks by supplying the section fields with `type` set to the corresponding kind.

- `investigation_graph` accepts up to 25 visible `nodes` with `{id, kind, label, status?, outcome?, href?, inspector_href?, inspector_id?}` and 300 directed `edges` with `{id, source, target, label, relation?, secondary?}`. IDs are 1–160 ASCII characters from letters, digits, underscore, period, colon and hyphen, beginning with a letter or digit. All node and edge IDs must be unique within the section, and both edge endpoints must name a supplied node. Node labels are limited to 160 characters and edge labels to 128. Allowed node kinds are `group`, `execution`, `action`, `observation`, `finding`, `evidence` and `entity`; an `entity` also requires `entity_type` (`domain`, `host`, `service`, `resource`, `account`, `profile` or `finding`) and `evidence_count` from 1 to 128. Optional edge `relation` accepts `service`, `links_to`, `authentication`, `resource`, `comment`, `metadata`, `form`, `robots`, `sitemap` or `supports`. `secondary: true` marks an additional relationship shown by default when its endpoints are visible. Optional graph `counts` supplies nonnegative source-backed totals, visible counts and a validated internal `resource_href` for the complete source list. Optional status and outcome are separate escaped labels of up to 80 characters each.
- Optional `canvas_key` enables the viewport-height canvas with search, Tabler inline entity-category and finding-severity checkboxes, and dragging. Entity categories count only source-backed `entity_type` values: domains include `domain` and `host`, profiles include `account` and `profile`, and web resources include `service` and `resource`. Subdomains, related domains, DNS, certificates and mail remain zero-count disabled categories until the product supplies those evidence contracts. Filters affect presentation in the canvas and synchronized node list; they do not remove graph records. Confirmed primary and secondary relationships are visible by default, while relationships hidden by collapsed presentation groups stay hidden. Supply an opaque 64-character lowercase hexadecimal identifier scoped to the authorized principal and graph. The browser stores opaque node position keys and coordinates under the mount prefix and canvas key. Coordinates are presentation preferences and are never sent to the server. Omit `canvas_key` for a compact, fixed-position graph.
- An existing chat polling response may include `data.presentation.canvas_graph` as a normalized graph with its Canvas key, node position keys and bounded nodes and edges. The browser updates the existing graph when that projection changes while preserving the viewport and existing node positions; the product is responsible for authentication, source verification and excluding secrets from the projection.
- A top-level `canvas_workspace` supplies an `investigation_graph` in `canvas` and one to five `panels`. Each panel supplies a unique lowercase `id`, plain-text `label`, Tabler `icon`, and one to eight supported children, including `state_grid`, `quick_links`, `data_table`, `technical_logs` and `graph_navigation`. Graph search and inline entity and vulnerability filters appear once in the existing Graph tools panel. Table cells support text, links and status badges. Optional `active_panel` selects a panel on initial render. The browser can remember the current panel and width for the page. Links and filter forms use the existing internal URL validators and mount prefix.
- The adapter supplies `case_selector.new_action` and `case_selector.status_href` for Case creation and live controls. Action identifiers are bounded strings, and the status URL must be an internal path; protected actions retain the server's authorization and CSRF checks.
- When an adapter page supplies a single `canvas_workspace`, BeeUI renders a full-bleed shell with a floating tool rail and a mobile Tabler offcanvas. The shell preserves the document title and main landmark, and moves the existing language and theme controls into the Sidebar account menu. The menu displays the verified BeeUI session's identifier and role when available. Modules uses the already authorized navigation item, and sign-out uses BeeUI's existing POST route.
- The optional Canvas `case_selector` supplies the title and Case actions. When it supplies an internal `list_href`, the Cases menu preloads the first page of the authorized read-only projection after Workspace readiness, requests further pages on scroll, and sends debounced title or ID search to the server. A pointer can open the submenu through the Tabler dropdown; click, touch and keyboard access remain available. BeeUI prefixes links for the mount and enables New Case, Rename, Duplicate and Delete when the adapter supplies the corresponding available action. Delete uses a confirmation modal with the Case title and irreversible-action warning. A chat message may reference a current composer form by its `menu_action` ID. BeeUI opens the existing form only when its action is enabled.
- Optional `chat` accepts a standard `chat_workspace` and uses its existing validation and mount-prefix link handling. The compact composer, expanded view and right dock share one browser chat instance. Supply a read-only message projection for Canvas history. The Canvas hides the standalone Cases and context columns, and omits live message actions. Optional `chat_notice` displays plain text when the selected record has no conversation.
- The Workspace graph initializes even when the node and edge lists are empty. Its dot grid follows the Cytoscape viewport. Wheel zoom is centered on the pointer, and desktop dragging on the background pans the graph. The viewport toolbar fits visible nodes, shows the zoom percentage, and restores the initial viewport. Resizing preserves the current zoom and pan.
- Links are bounded internal paths resolved under the embedded prefix. Generic graphs may supply an execution node with `inspector_href` and the exact `inspector_id` expected in the existing Inspector envelope. A product security-entity Canvas must not synthesize execution nodes; its execution cards and Results views retain the Inspector route. Entity selection shows secondary relationships and the keyboard-accessible controls remain available. The list retains node identity, details links and supplied relationships if the canvas is unavailable. The embedding product owns persisted record bindings, authorization and permitted disclosure.
- `technical_logs` accepts up to 64 `entries` with `{timestamp, level, source, message, copy?}`. Supply timezone-qualified ISO timestamps with seconds, `INFO`, `WARNING` or `ERROR`, source up to 128 characters and an already sanitized message up to 1024 characters. Tabs and line feeds are allowed in messages. An entry may include a safe internal `inspector_href` and matching `inspector_id` to open the shared read-only Inspector. The copy button requires explicit `copy: true` and copies only the displayed message through the browser Clipboard API.
- Each Detail page accepts up to eight graph or log sections. Sections accept an optional title and a state of `ready` (default), `incomplete` or `unavailable`. Unavailable input has no entries or relationships. Invalid content rejects the section as a whole. Empty, incomplete, unavailable and rejected states render separately.

## Page tabs and shared primitives

Product configuration supports URL-driven tabs with `variant: fill_icons`, `active_param`, optional `surface: separated` and `progressive: true`. Progressive fetch replaces the matching tab surface, cancels stale requests, supports Back/Forward and falls back to canonical GET. It does not introduce a client-side product router.

Progressive replacement preserves the unsent chat draft for the selected record, loads local graph and terminal assets on demand, and disposes their instances when their surface is removed.

Generic primitives include Tabler cards, icons, lists, dropdowns, forms, responsive tables, badges, status indicators, dates and modal/confirmation surfaces. Use the shared primitives in `src/beeui_module/web/templates/components/primitives/` rather than copy-pasting demo templates.

## `chat_workspace`

The adapter-only `chat_workspace` displays bounded conversation history, escaped factual messages, optional read-only Case context, a persistent product-controlled composer and optional same-origin polling. It creates neither a message database nor a chat/LLM runtime.

### Base shape

```json
{
  "type": "chat_workspace",
  "id": "investigation",
  "title": "New case",
  "new_href": "/cases",
  "history": [],
  "messages": [],
  "composer": {
    "action_id": "start_investigation",
    "label": "Start",
    "disabled": true,
    "fields": [
      {
        "name": "task",
        "type": "textarea",
        "label": "Task",
        "max_length": 1024
      }
    ]
  }
}
```

`disabled: true` is shown deliberately. Only an explicit `disabled: false` can enable presentation of the submit control; actual execution still requires protected host authorization.

### History and messages

- `history`: at most 25 unique entries containing bounded `id`, `title`, internal `href`, optional `active`, `status` and up to two bounded protected `actions`. History actions use the contextual composer-action schema and render in a Tabler ellipsis dropdown as a sibling of the title link; buttons are never nested in links. The product owns ownership, freshness, rename, archival and evidence semantics.
- `messages`: at most 100 unique entries with `id`, `sender` (`operator`, `host`, `assistant`), bounded `name`, plaintext `text`, optional valid ISO timestamp and status.
- Each message may contain up to three protected `actions` using the existing contextual composer-action contract. Initial HTML and polling render the same buttons through the existing protected action handler; an action with no fields submits with one click, while fields use the existing form. The product still validates ownership, authority, source, nonce and revision on POST. Optional escaped `details` (4096 characters) and product-localized `details_label` provide an expandable technical view; text plus details share the 32768-character message collection limit. Optional `links` contain up to eight `{label, href}` read-only internal navigation links, with the same validation and embedded-prefix handling as other component links. These links never trigger product actions. Stable message IDs preserve expanded details across polling updates.
- Message IDs are at most 128 characters; name up to 256; message text up to 4096, combined message text up to 32768 characters. Live updates use safe text insertion and stable identities.
- `message_style`: optional `standard` (default, compatible author/status/ISO presentation) or `conversation` (author and status badges omitted, ISO timestamps displayed with `Intl.DateTimeFormat` in the browser locale/timezone). Original timestamp data remains unchanged and DOM insertion stays escaped.
- `errors`: optional mapping of up to 16 bounded error-code identifiers to escaped localized messages of at most 512 characters; contextual action failures select only an explicit matching code, otherwise the existing generic failure label. Product exception bodies are not displayed.
- `history_notice`: optional escaped 1024-character notice for empty/filter states.
- `search`: optional GET `{href, name, value?, hidden?}`, with up to 128 characters of text and at most four bounded hidden entries. Tabs preserve bounded search and selected Case/run query state through canonical URLs.

### Read-only context

`context` accepts `{title, sections}` with up to eight unique sections. Each section has `{id, title, items, inline?}` with unique items `{id, label, value, detail?, href?, focus_primary?, tone?}`. Optional boolean `inline` groups items on a wrapping row. Simple items can use an optional `tone` (`secondary`, `blue`, `green`, `yellow` or `red`) to add a decorative status dot beside their text. Optional `href` is a validated bounded internal link with mount-prefix resolution; it never supplies action authority. Normalization defaults `detail` to an empty string, and products must use the same shape for initial context and live projections. A missing optional context DOM is ignored safely during live updates. There are at most 128 items total, at most 64 per section and a combined text budget of 32768 characters. Detail disclosures are escaped and preserve expansion state on polling. A context item with `focus_primary: true` uses its value as a button label and cannot include a link or detail. The button is shown when the existing primary composer control is enabled. It switches to the conversation panel and focuses the primary button without invoking it. Context does not grant execution or arbitrary links.

### Composer

`composer` supports `action_id`, `label`, `disabled`, `hint`, `args`, `fields`, optional `navigate`, `redirect`, `confirmation`, `settings_label`, `variant`, `submit_on_enter` and `menu`.

- Up to 10 bounded, named string args; up to eight uniquely named fields. A field name cannot override an existing arg.
- Field kinds: `text`, `url`, `textarea`, `select`, `target`, `segmented`, `secret`. Fields carry a validated name, label, bounded value, length 1–4096, `required`/`readonly` and `placement` (`inline`/`settings`).
- Contextual non-secret fields may opt into `inherit: true` to initialize from a same-named non-secret main composer control; this is presentation-only and the host revalidates submitted values. Secret inputs cannot inherit values.
- Main composer `select` fields may use `widget: dropdown` for a canonical Tabler menu with bounded options, keyboard/touch controls and selected-state feedback; `widget: native` is the compatible default. Selection still submits one named field and does not authorize execution.
- `select`/`segmented` provide 1–20 `{value,label}` options with a matching selected value; segmented selection uses native radio inputs.
- `variant: compact` renders one rounded message container with a bounded auto-growing textarea and an internal bottom toolbar: menu left, optional selections and upward-arrow Send right; visible labels for these toolbar selections remain available to assistive technology; `form` retains the existing conventional composer form.
- `target` is a neutral-icon text input, optionally with up to four allowlisted `protocols`, boolean `origin_only` and an escaped `invalid_message`. Browser target feedback is not product authorization and does not expand supported target types.
- `submit_on_enter: true` opts into textarea Enter submission; Shift+Enter inserts a newline, and IME composition is protected. The accessible icon-only submit remains available for pointer/touch use.
- An optional `sync_href` on the main composer is a validated internal read-only projection URL for Canvas contextual actions. Its bounded JSON response supplies `data.revision` and `data.presentation.canvas_composer`; the composer contains the current `args.case_id`, `args.revision`, nonce, menu and chips. A successful action for an existing Case refreshes the complete composer and its action arguments from that projection without replacing the page; the product owns the response, freshness, authorization and secret redaction. A failed projection leaves the stale controls disabled while canonical refresh is attempted.
- `menu: {label, items}` retains one to six legacy string labels as disabled items. Interactive entries use `{id, label, kind, action}` with unique validated IDs and `kind: form`, `action` or `file`. Each action uses the bounded composer action shape (`action_id`, `args`, `fields`, `label`, `disabled`, optional `navigate`, `redirect` and escaped `confirmation`); nested controls are omitted. `action` and `file` entries have no fields. The interactive `+` trigger sits at the bottom-left inside the compact composer. Contextual forms open in a canonical Tabler modal with focus trapping, Escape/cancel and write-only secret cleanup; they do not expand the composer. A product may enable actions before a conversation exists, and owns any first-mutation creation semantics.
- `chips` accepts at most 32 unique `{id, label, edit?, remove?}` entries. Edit/remove use the same protected action shape. The product returns replacement chips after successful mutations; the renderer never mutates product state itself.
- Optional `primary` remains compatible and uses the same action shape to open a contextual modal. Mode selection can use select/segmented composer fields or a contextual action field.
- `secret` fields always normalize to an empty value, render as password inputs and clear after submission or cancellation. They are excluded from retained presentation state; adapters must never supply secrets through args, messages or error text.
- File actions open native file selection and POST multipart only to the fixed same-origin `/api/actions/upload` transport. An adapter must explicitly register that action ID through `upload_actions`; no adapter-provided upload URL is accepted.
- The complete normalized workspace has a 128 KiB serialized bound.
- `redirect` is an optional validated internal destination for successful protected actions without a returned identity; `confirmation` is optional escaped dialog text (maximum 1024 characters), with no implicit execution.
- `navigate: {href, param, result_key}` appends one validated result identifier to an internal destination after a successful protected action. No untrusted returned action URL is opened.

### Execution cards and Inspector

A message may use `kind: execution` with the existing stable message `id`, nonempty `name` and `status`, an optional extended ISO date or timestamp such as `2026-11-19T09:00:00+05:00`, an optional Boolean `terminal` state and an `execution` object. `source_message_id` may carry the originating accepted message identity for same-Run reconciliation. The object accepts `tone` (`secondary`, `blue`, `green`, `yellow` or `red`), separate `outcome` text (160 characters), `duration_ms` (nonnegative integer through 10¹²), up to eight `metrics` rows (`label` and `value`, 80 characters each), and an optional internal `inspector_href`. Ordinary text messages retain the existing contract. Repeated tools need a distinct message ID for every execution in adapter order. The whole card opens its Inspector when a route is available. Execution status and any distinct outcome are available in a Tabler tooltip and the card’s accessible name. A separate `kind: result` message uses a `result` object with a required internal `href` to open details and a required `progress` object; result progress reports completion of publishing the result and does not indicate verification of a finding. Result cards are terminal and do not accept `inspector_href`.

`progress` is optional for execution cards and required for result cards. With a known actual `total`, provide an integer `completed` from zero through `total` and a positive integer `total` through 10⁹. The optional Boolean `indeterminate` defaults to false; only an active execution may set it true, and a null or absent total alone never starts animation. Successful terminal stages with unknown work may use `1/1` to mean the stage completed; failed terminal stages must not invent a denominator or completion percentage. Optional `tone` is `blue` or `red`; the default is blue. A request budget is a ceiling and should remain a metric unless it is also the actual amount of work. Result progress describes publication only and does not indicate successful exploitation or a verified Finding.

For live progress, each execution keeps its own stable identity and receives only its own lifecycle updates. A result is displayed only after the matching execution is terminal; independent executions may advance separately. The client may defer a terminal result for visual ordering, but must retain the validated projection and release it without requiring another status request. Reload displays the saved projection immediately and does not replay transient delays.

The shared Inspector opens a same-origin GET on demand, rejects redirects, and verifies the returned `data.id` against the triggering message. Its response uses `{ok: true, data: {id, sections, checks_table?}}`. An optional `checks_table` object has one to six string `columns` and one to sixteen `rows` of the same width. Headers are nonempty and every header or cell is plain text of up to 128 characters. The table is absent when omitted. Section keys are `overview`, `checks`, `events`, `logs`, `technical` and `connections`. Each section accepts up to 32 `{label, value, href?}` rows, with labels through 128 characters and values through 1024 characters, at most 100 rows and 32,768 text characters across all sections. Omitted or empty sections are displayed as unavailable. An empty log section explicitly says no log entries are available. A row may mark an ISO timestamp with `format: timestamp`. Log rows may supply `level` as `INFO`, `WARNING` or `ERROR`. In the collapsed technical and connection sections only, `copy: true` enables copying a row without a link. Links must be internal and are resolved under the embedded prefix. Products own authorization and disclosure for the endpoint and must supply sanitized text. The dialog never interprets HTML or Markdown.

The desktop history control hides the history column and retains that preference for the browser tab. On mobile, history opens in a Tabler offcanvas. Neither control replaces the composer or restarts polling.

### Polling

Optional `refresh` contains a safe internal `href`, interval 1000–30000 ms (default 3000) and attempt bound 1–300 (default 300). The browser fetches only same-origin, bounded, non-redirecting read responses; pauses when hidden; stops after repeated failures; aborts on page disposal. Its normalized product payload is `data.presentation = {state, messages, values, complete, context?}`.

`values` is a bounded list of at most 12 `{id,value}` updates for already-rendered metric cards. Live messages and context use the same limits as initial render. The main composer sends the rendered page locale as a query parameter on its protected action request. `complete: true` reloads the canonical page to re-evaluate final state and permitted product actions. A non-secret message draft is kept in memory while a canonical GET replaces the matching chat or tab surface and refreshes action arguments; it is never stored in browser storage. An open contextual form or Inspector defers replacement until it is closed. Secret fields are not copied into the replacement. A read-only status GET never sends a target request.

### Security and ownership

Every displayed string is escaped or assigned as DOM text. Internal links, IDs, payload sizes and polling are bounded. The framework owns only session/role/CSRF transport, not the meanings of Target, Scope, Task, findings, AI usage, costs or current approval. The product adapter must return truthful states and reauthorize all submitted actions.

## Compatibility and tests

- Keep schema/demo blocks and earlier adapter block shapes compatible unless a reviewed breaking change is approved.
- Keep responsive layouts, RU/EN localization and light/dark behavior consistent with the existing BeeUI shell.
- Verify malformed input, expired/foreign resource visibility, internal-link safety, read-only polling, exact action authorization, keyboard interaction and installed-wheel packaging where applicable.
- Maintain the generic/product-neutral boundary; ROP and BeeScan read-models remain in their own products.

See [INTEGRATION.md](INTEGRATION.md), [WEB_UI.md](WEB_UI.md), [API_CONTRACT.md](API_CONTRACT.md) and [SECURITY.md](SECURITY.md).
