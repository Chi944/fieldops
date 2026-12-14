# Focused task audit: before

Report SHA-256: `16197749085eacaa9c1ac0681fb5f27523d6eb405366c78dfd596761d0093adc`. Audit code SHA-256: `9e9cb8fb779c78cd90d02db4137b129419b55b15b9f1d2d43bf0fc93e0d44b31`. Zero provider calls and held-out reads.

| Document | Result | Planned tasks | Validated | Rejected | Failed targets / all targets |
|---|---|---:|---:|---:|---:|
| industrial-1 | partial | 4 | 3 | 1 | 20/40 |
| translation-2 | partial | 4 | 3 | 1 | 7/32 |
| office-2 | partial | 4 | 3 | 1 | 6/27 |

- Task validation and partial availability are not semantic extraction correctness. Resolvable field references do not prove that cited text supports a claim.
- Failed-target counts use the focused planner, excluding repeated read-only context. No legacy character-chunk assumptions are used.
- Returned task counts are checked against metadata and exact static failed-task issue sets. Fresh journal counts are separate and may include cached reuse or operational failures.
- No output means exact task attribution is unavailable. This audit does not decode, repair, replay or accept rejected replies.
- The cost probe uses approved singleton groups solely to test unresolved coverage/evidence blocking; it is not a comparative recommendation or matching-quality benchmark.
- Only sanitized counts and hashes are published. Source arrays, supplier values, source identifiers and model replies remain private.

[Sanitized audit JSON](focused-task-audit-before.json). Original phase reports and private checkpoints were read only.
