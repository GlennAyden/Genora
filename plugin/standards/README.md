# Genora project standards

These 12 standards help people and AI agents describe the same project consistently. Keep a fact in one place, give it a stable ID, and link to it from the screens, code, decisions, and tests that depend on it.

Use the table to find the guidance for your task. Each topic links to its source in this package. The detailed guides are in Indonesian.

| Topic | When to use it | What to check |
| --- | --- | --- |
| [01 · Identity and naming](01-naming/standard.md) | Creating or renaming an item | Keep IDs stable when labels, routes, or files move. |
| [02 · Status](02-status/standard.md) | Reporting progress | Distinguish a proposal, an implementation, and a verified result. |
| [03 · Documentation](03-documentation/standard.md) | Planning or recording a change | Update the owning document and link to the decision or evidence. |
| [04 · UI states](04-ui-states/standard.md) | Mapping a screen or action | Include relevant loading, empty, error, access, and recovery states. |
| [05 · Responsive views and assets](05-responsive-assets/standard.md) | Reviewing designs or captures | Match screen, platform, device, state, and revision before comparing images. |
| [06 · Design system](06-design-system/standard.md) | Adding or changing a component | Check reusable patterns, interaction, and accessibility. |
| [07 · Engineering](07-engineering/standard.md) | Editing implementation or dependencies | Identify the owner, consumers, public contracts, and [architecture boundaries](07-engineering/architecture.md). |
| [08 · Service contracts and data](08-api-database/standard.md) | Changing an operation or storage model | Trace callers, access rules, inputs, errors, affected data, and migration needs. |
| [09 · Readiness and completion](09-readiness-completion/standard.md) | Starting or closing work | Identify prerequisites, acceptance criteria, open questions, and verification limits. |
| [10 · Evidence and coverage](10-evidence/standard.md) | Planning or reporting tests | Connect a case to the behavior, target, environment, revision, and actual result. |
| [11 · Severity and priority](11-severity-priority/standard.md) | Investigating a finding | Explain the impact, affected scope, urgency, and next action. |
| [12 · Lifecycle and history](12-lifecycle/standard.md) | Revisiting a decision or change | Preserve the sequence of revisions, decisions, and their reasons. |

## Find the same guidance in Studio

Open **Review → Guidelines** or run these commands from the [Studio generator](../skills/development-workflow/scripts/change-site/).

```sh
node open.mjs standard list
node open.mjs standard 09
```

Choose a topic by its two-digit number. The CLI reads the shared guidance and the applicable values from the [generator schema](../skills/development-workflow/scripts/change-site/schema.json). Projects can reference this library directly.

<a name="contoh-lanjutan"></a>
## Example · A second reader tries to borrow the same book

The [book lending example](../skills/studio-content/references/Examples.md) connects feature `FEAT-001` to `POST /loans` and the `loans` entity. The contract describes a conflict, while `TC-001` checks the success case. Here is how to plan coverage for the gap.

1. **Product · 03 and 09.** Define what the second reader should see when a book is already on loan. Confirm the expected behavior before implementation.
2. **Experience · 04.** Record the conflict message and the action available to the reader. Reuse the catalog screen ID.
3. **Engineering · 07 and 08.** Follow `ACT-001` to `API-001` and `DB-001`. Check where the service enforces the rule. The contract specifies `409`. Check the code before documenting how the database enforces this rule.
4. **Validation · 10 and 11.** Add a separate case for the second request. Check the response and whether a second loan was created. Keep the result unverified until the test runs.
5. **History · 02 and 12.** Record the actual outcome, affected revision, and any remaining risk. Link a confirmed defect to its fix and regression test.

<a name="pemilik-informasi"></a>
## Where each rule lives

| Question | Authoritative source |
| --- | --- |
| When should the agent plan, implement, test, and review? | [Workflow rules](<../skills/development-workflow/references/Rules/00 - Indeks dan Cara Menggunakan Rules.md>) |
| How should the team implement and review the change? | [Implementation guidance](../skills/development-workflow/references/Guidelines.md) and [review checklist](../skills/development-workflow/references/Review.md) |
| Which fields and values can the generator validate? | [Schema](../skills/development-workflow/scripts/change-site/schema.json) and [model reference](../skills/studio-content/references/Model.md) |
| How do we update a project without duplicating facts? | [Update workflow](../skills/studio-content/references/Update.md) and [examples](../skills/studio-content/references/Examples.md) |

<a name="panduan-platform"></a>
## Platform guidance

Use [platform profiles](../skills/studio-content/references/Platforms.md) when a feature has multiple targets. Select **Platform guidance** under topic 05 or 07 in Studio, or run the corresponding command.

```sh
node open.mjs standard 05 --platform
node open.mjs standard 07 --platform
```

Topic 05 covers [views and assets](05-responsive-assets/platform-views.md). Topic 07 covers [code boundaries](07-engineering/platform-code.md). A browser capture can demonstrate a web layout. Native behavior needs evidence from the relevant runtime.

## Check the project records

Use [project check](../skills/development-workflow/references/Studio.md#aktivasi-proyek) before refreshing an index. For a cross-stack change follow the [documented operation path](08-api-database/standard.md#penelusuran-operasi) from the caller to data and linked operations. Then check the [platform matrix](../skills/studio-content/references/Platforms.md#matriks-pemeriksaan). The CLI and Studio read these relationships from the owning domain.

## Compatibility and review

New projects created with `init` declare `schemaVersion`, `standardsVersion`, and `architectureVersion` in `INDEX.md`. Each currently starts at `1`. These values are independent of the product version.

Preserve the existing layout and IDs when opening older projects. Leave absent version markers alone. For an approved migration, [preview the plan and stage a separate copy](../skills/studio-content/references/Import.md#menyiapkan-salinan). Compare the records and their references with the original before adopting the result.

A broken reference can stop a build. An incomplete draft can still be useful for review. People decide whether the proposed behavior meets the need and whether the available evidence is sufficient.
