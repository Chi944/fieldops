# Focused task audit: after

Report SHA-256: `b9c7bf7fff3268a82612cd2ee9a6e55fed1706616b0dc28080e37b141d183985`. Audit code SHA-256: `07e46e52074e45badd4b9e0c9273ad8704c99c84ff7ebc434a7e910009f2e427`. Zero provider calls and held-out reads.

| Document | Result | Planned tasks | Validated | Rejected | Failed targets / all targets |
|---|---|---:|---:|---:|---:|
| industrial-1 | rejected | 4 | unavailable | unavailable | unavailable |
| translation-2 | not_attempted | 4 | unavailable | unavailable | unavailable |
| office-2 | not_attempted | 4 | unavailable | unavailable | unavailable |

- Task validation and partial availability are not semantic extraction correctness. Resolvable field references do not prove that cited text supports a claim.
- Failed-target counts use the focused planner, excluding repeated read-only context. No legacy character-chunk assumptions are used.
- Returned task counts are checked against metadata and exact static failed-task issue sets. Fresh journal counts are separate and may include cached reuse or operational failures.
- No output means exact task attribution is unavailable. This audit does not decode, repair, replay or accept rejected replies.
- The cost probe uses approved singleton groups solely to test unresolved coverage/evidence blocking; it is not a comparative recommendation or matching-quality benchmark.
- Only sanitized counts and hashes are published. Source arrays, supplier values, source identifiers and model replies remain private.

[Sanitized audit JSON](focused-task-audit-after.json). Original phase reports and private checkpoints were read only.
