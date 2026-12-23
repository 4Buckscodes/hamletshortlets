# Archive — superseded, not active instructions

Everything in this folder is kept **only for auditability**. It records how HAMLET was built before the
FX buffer was retired (`docs/adr/0001-retire-fx-buffer.md`, 19 December 2026). It describes pricing and
payment behaviour, including a 10% international currency buffer and the rules version
`v2_20pct_markup_10pct_fx_buffer`, that **no longer exist**.

| File | What it is | Status |
|---|---|---|
| `CODE_CHANGES.md` | Narrative log of early pull requests | **Superseded.** Do not follow its pricing/payment guidance. |
| `hamlet-all-code-changes-pr1-to-pr21.patch` | Combined diff of PR 1–21 | **Superseded.** Do not apply or copy from it. |

Current authority: `docs/PRICING_AND_PAYMENT_CONTRACT.md`, `MVP_SPECIFICATION.md` (v1.4) and `src/lib/pricing.ts`.

Developers, reviewers and AI assistants must not treat anything in this folder as an instruction.
