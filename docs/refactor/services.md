# Service boundaries and live Minico deployment

## Ownership

- `src/lib/minico-contract.ts`: typed transport settings and error kinds; no browser I/O or case rules.
- `src/lib/minico-transport.ts`: normalized llama.cpp URLs, health, completion HTTP and JSON envelope, per-request deadline, caller abort, typed connectivity classification.
- `src/lib/testimony-policy.ts`: deterministic preparation of available option/placement schema and the case-specific dialogue policy. Persona and tactic priority tables live here rather than in the HTTP adapter. It validates the model's response shape, available option, legal placement keys/values, required slots and spoken answer limits. The existing entity-specific disclosure filter still sanitizes narrative text; it is not a security boundary.
- `src/lib/minico-client.ts`: thin orchestration facade; asks Blood for the context, prepares request, invokes transport, validates output, checks cancellation just before recording, then commits to Blood. Retries a panel conflict once *only* for Blood's typed `panel-conflict` code, without treating every invalid placement as a conflict. No rules engine is moved into the model: all final commits and eligibility/consistency checks remain in Blood.
- `src/lib/sound.ts`: browser audio owns its context, cache, lifetime and persisted mute. Exported `getStoredMute()` avoids duplicated storage keys. No changes to the measured codec, cue-first loading, gain, loop, timing or retry behavior.
- `App` runtime owns request lifecycle and FSM dispatch, including generation/cancellation guards. Health is advisory and does not gate offline documentary investigation.

## Live Minico API

Use the official llama.cpp native server API, not the OpenAI-compatible chat route: [`GET /health` and `POST /completion`](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md#api-endpoints). The documented ready response is HTTP 200 with JSON `{"status":"ok"}`; while loading the server returns 503. HTML or another JSON shape is not considered ready. Health probes have a three-second deadline; completions a 60-second default deadline and caller cancellation. Non-JSON data is a protocol error, HTTP 502/503/504 and network/deadline failures mean unavailable, and cancellation is neither a connectivity failure nor a new testimony result.

Local development defaults to a llama-server on `http://127.0.0.1:8080`. For a different backend location, set **server-side** `MINICO_PROXY_TARGET` (e.g. in local `.env.local`) before running Vite. Vite's dev/preview proxy serves `/minico/*` and strips that prefix to the backend. Keep default client base `/minico` for the local proxy. This backend override is not injected into the browser bundle.

For a production static build, configure the actual host/reverse proxy to route `/minico/health` and `/minico/completion` to the approved Minico server, stripping `/minico`. Vite's dev/preview proxy is **not** deployed in `dist/`. A SPA fallback returning index.html must not be treated as Minico health. For an intentional non-default browser API base, set `VITE_MINICO_BASE_URL` at build time; it may be a same-origin path or absolute permitted API URL. Direct cross-origin requests require appropriate CORS policy; avoid exposing an authenticated backend or private connection details. No secret belongs in a VITE-prefixed variable. Deployment's root-path assumptions for static 3D/audio assets are separate from the API base and remain unchanged.

Example local environment (omit values for normal defaults):

```dotenv
MINICO_PROXY_TARGET=http://127.0.0.1:8080
VITE_MINICO_BASE_URL=/minico
```

The case remains offline-playable for documentary paths when the server is unavailable; live witness inference is not fabricated locally.

## Case policy and compatibility

Blood-supplied stable `witness_id` replaces display-name inference for real engine contexts; known older fixtures remain compatible. Structured `recent_turns` replace ambiguous embedded `Q:`/`A:` strings; legacy context strings are retained with a bounded fallback. The unused private witness `brief` is not leaked into spoken prompts; public-facing persona/tactic data remains explicitly scoped to the case for now. A future multi-case runtime can move these policy tables into a validated case configuration without changing the generic transport.

A statement-only social/neutral question cannot silently update a populated reconstruction; schema and parser both require empty placements. Substantive questions may still request permitted engine-supplied changes. Malformed JSON, missing or unknown placements, invalid values, unavailable tactics, repeated and overlong answers are rejected before commit. Structured Blood validation remains the authority for cross-field consistency. No new witness facts, case prerequisites, inference model or service were introduced.

## Verification

Focused mocked-transport suite covers documented health JSON vs HTML fallback and 503, normalized URLs, 503/429/network/protocol distinction, deadline and caller cancellation, cancellation before engine commit, typed panel-conflict-only retry, stable witness ID, typed recent turns, schema-valid reconstruct/confront test fixtures, neutral board protection, invalid placements and reply validation; original prompt/tactic/disclosure behaviors remain covered. No real Minico service or browser benchmark was run in this refactoring pass. The preceding audio performance report remains scoped to the measured earlier code; this pass does not claim new latency savings.
