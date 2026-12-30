# Motion and interrupted audio compatibility

Two independent, narrow changes with no new music, assets, model requests or story rules. On the integrated `2930a9b` snapshot, the four scoped files (`game-machine`, `claim-test`, `sound`, `stage-characters`) passed 54 tests; TypeScript passed.

## Reduced-motion preference during movement (`cbf2339`)

Previously the camera respected reduced motion only when initiating a move. Enabling the preference during the existing 480 ms interpolation allowed the remainder to continue. The frame loop now reads the preference once and finishes an active transition at its exact preexisting camera position, orientation and field of view. Tests use real Three camera/quaternion math with the existing mocked rendering boundary: normal timing reaches the same destination, mid-transition preference change snaps on the next frame, and subsequent frames do not continue drawing. This is a regression test, not a physical GPU or browser accessibility measurement.

## Interrupted Web Audio (`a902e0b`)

[MDN's AudioContext state documentation](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state) describes the interruption state that may occur when iOS Safari is backgrounded or the device locked. The existing engine only considered suspended contexts for resume. The candidate now attempts resume for an interrupted context on real activation, with the existing one-second retry interval; no new polling or automatic background retries. Ordinary suspended handling is unchanged. Fake-context tests cover hidden/visible cleanup, recovery on activation, cached functional and room sound without refetch, suppression of a 100-gesture burst, and a later activation after a stalled resume promise. No physical iOS Safari test was performed; a browser can still reject or defer audio recovery. Optional sound never becomes a requirement for investigation.
