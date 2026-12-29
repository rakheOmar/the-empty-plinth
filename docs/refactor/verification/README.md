# Browser verification

These scripts use Playwright and scoped Chromium, outside the product dependency graph. Install `playwright-core` and `@sparticuz/chromium` in a separate QA folder and copy these scripts there; serve the production dist over localhost. Pass an output directory and server port as arguments. Use one Chromium run at a time.

The browser is a cloud Chromium / SwiftShader environment, not a physical phone. Static-view screenshot sweeps visit every route at 390x844 and 1440x900. The session flow intercepts Minico health and completion with deterministic synthetic responses; no real inference latency is claimed. The live stage script deliberately aborts the first mobile desk GLB request, retries and checks real WebGL idle draw counters and visible scene. Its successful recovered/refactored build result recorded two requests, live graphics, zero offscreen idle draws and zero static cast idle draws over three seconds.
