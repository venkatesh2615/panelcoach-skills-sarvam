# Interview release verification

| Check | Observed result |
| --- | --- |
| Guest interview at 390 × 844 | Chromium mobile emulation, simulated camera/microphone, display capture and fullscreen APIs unavailable. The learner joined the live panel, paused during a synthetic spoken answer, submitted, skipped and finished early. The report became available and its tutor accepted a practice answer. [Device lobby](mobile-interview-check.jpg) |
| Language selectors on production | 11 voice choices and 23 study-note choices including English. Every regional choice displayed its native script. Tamil selected ta-IN in both controls. [Voice](voice-languages.jpg) · [Study notes](study-languages.jpg) |
| Anonymous admin mutations | The deployed Worker denied signed-out writes. Repeated requests from the same connection produced HTTP 429 with a retry delay before document processing. |
| Shared admin configuration | Automated Worker tests exercised Google roles, shared panel edits, masked reviews, cross-account protections and closure of reviewer access. |
| Layout | Browser checks covered learner, lobby, feedback and admin routes at eight simulated screen sizes. Long pages retain vertical scrolling. |

The device test used synthesized English speech. Physical iOS/Android hardware and conversation quality in every regional language require separate checks.
## Follow-up production checks

- [Regional test outputs](language-results.md) include one live translation for every regional study target and synthesized audio byte counts for all eleven spoken options.
- [Tablet lobby](tablet-lobby.jpg) used an 820 × 1180 emulated viewport and a synthetic invitation. After simulated display capture ended, the camera, microphone, network and consent checks still allowed joining.
- Live voice tutoring accepted an interruption, displayed a learner transcript, spoke a follow-up and returned to chat.
- *(Earlier snapshot)* All 25 Worker and configuration tests and two Python provider tests passed at the time of this check; the current suite is tracked in `README.md`. The deployed token, document parsing and voice preview endpoints returned 405 for GET. The owner and reviewer access checks used synthetic identities.
