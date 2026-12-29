# Browser acceptance: cancel an in-flight interview

Production Vite preview from isolated Git archive `70258ab3e79c9bbf6e81de009127506231321528`, Blood WASM SHA-256 `a57a21972131777ac402f8ad108c4553aa4d1fdb3efd721f7d8d621d683d2bf1`, case SHA-256 `3a36c6215fec1251c2989588f279f3f18aaa994209553534d33ca7d19e061b23`. Build succeeded. Chromium mobile viewport 390×844, Still mode.

The test deliberately held a single Minico completion route open. No actual model server or generated testimony was used. The held request is a fault injection, not a quality or latency benchmark.

1. Begin a real investigation, type a question for Arthur, click Send, and verify the separate cancellation control identifies Arthur.
2. Navigate to Evidence while the operation is active, collapse the notebook, and verify that the cancellation control remains in the HUD.
3. Click HUD Cancel. The browser aborts the completion request and displays “Interview cancelled. No testimony was recorded.”
4. Reopen the notebook and return to Interview. Exact question draft remains; manual Send enabled; no retry or recorded statement.
5. Continue the investigation with actual press search. Release the deliberately held completion with a late response; the browser request had already aborted, so no testimony or extra accepted command appears. The journal contains only `{ op: 'search', id: 'press' }`.
6. Return to Interview: draft remains; no active cancel control. Page exceptions: 0; held completion requests: 1; expected `net::ERR_ABORTED`: 1.

**Passed.** One observed click-to-visible neutral status measurement was 314 ms; a concurrent test run means this is not a general latency claim. The captured screenshot shows an offline health badge after cancellation; initial health was not asserted in this run, so the browser test does not establish pre/post health equality. Scoped controller tests separately assert online health is preserved by cancellation. No remote computation-stop claim.

Evidence: `cancel-browser-70258ab-results.zip`, SHA-256 `499c7b63be136233a751a4106999c0523cbbcea53abb2965036304dba938a47c`, includes exact runner, fault-injection harness, build and preview logs, snapshot, raw result JSON, four genuine screenshots and contact sheet. 
