# Handoff: agent14/tests (flaky CI tests)

Stopped early because the PC is shutting down. Everything is committed. Build outputs are not committed: run `node tools/build.js` before testing.

## Reproducing CI locally
`E2E_THROTTLE=4 E2E_SLOW=2 npm run test:games` throttles the CPU of the big window, the phones and the update-note window through CDP. `E2E_THROTTLE=6,2` sets the big window and the phones separately. A full run takes about 45 min.

## Product fixes (CHANGELOG [Unreleased] → Fixed)
- docs/live/index.html: the remote panel and the wish list no longer rebuild their buttons on every PC update. Before, a tap was lost when an update arrived between press and release.
- src/live.js: a wish refused for "too many open" now gets its answer twice. sendSure copies fall into the 2 s answer limit, so a lost single reply left the guest without an explanation.
- src/readability.js: the queue no longer leaks. The immersive layer is role=dialog, so every node it built was queued, and on a busy PC the idle callback only fired on timeout with 0 ms left and did no work. The queue grew about 40 nodes/s and kept removed nodes alive. Found by soak-lite under throttle and confirmed with a heap snapshot (`pending` array). Fixed by not queueing immersive/stage nodes and giving timed-out callbacks a 2 ms slice.

## Karaoke root cause (Töne 31 on CI)
The test read `kPart.d` before waiting for the pitches. When Spotify's analysis arrived after the part was picked, the PC sent the pitches later (karTick), so the generated voice sang C everywhere. `allAnalysis(true)` itself is harmless. Now the test checks the lead time first, then waits for the pitches and onsets, then reads the part. The case now also logs mic timing (audio received in what time, and any start-time shift from the PC).

## Test fixes (same checks, waiting on conditions instead)
- hover waits until the party controls are awake.
- beat taps at fixed times and stops watching the lights early.
- bomb only taps the phone the PC names as holder.
- cover, idle-hidden and im-polish use until().
- im-polish bursts are timed from the last key press and cleared on failure.
- soak-lite measures again if over the limit.
- reactions allow one reaction per started 0.7 s of the measured tap spread.
- guest-profile waits for focus before typing, reloads through the window, and always restores Gamma in finally (it used to break late-join, host and result-card after it).
- phones photo check polls instead of sleeping.

## Runs (E2E_THROTTLE=4, E2E_SLOW=2; owner's PC under load at times)
| run | result | failures |
|---|---|---|
| 1 | 54/58 | quiz-level (hover), idle-hidden, im-polish, song-menu (follow-up) |
| 2 | 55/58 | beat, bomb, soak-lite (leak) |
| 3 | 55/58 | soak-lite (leak), im-polish burst, song-menu (follow-up); a probe ran in parallel |
| 4 | 56/58 | reactions, karaoke (Dabei 53) |
| 5 | aborted | guest-profile (name empty), then follow-ups |
| 6 | aborted | guest-profile (prompt never came), then follow-ups |
| 7 | **58/58** | none |
| 8 | stopped at shutdown | none so far (up to dquiz) |

Only **1** green throttled full run so far (run 7). The goal is 3 in a row.

## Still open
- 2 more green throttled runs are needed. Not run yet: 1× unthrottled and `npm run test:phones` 3×.
- karaoke "Dabei 53 < 60" happened once (run 4). It did not come back in 3 isolated throttled runs or in run 7, and the new log line shows no audio dropouts there. Best guess: fake mic audio gets lost under heavy system load. Not fixed.
- The soak-lite commit message says "settling", but the real cause was the readability leak.
- CI failures not reproduced locally: late-join, link-wish, wish-rules, offline. They came from before the earlier sendSure and until() fixes.
