# Evidence action hover contrast

An actual claim-scratchpad browser screenshot showed dark action text against the dark green hover surface. The agent measured computed button/text/span/SVG/path colors in a production `993d671` build, then injected the exact proposed CSS declaration on the same page. No model requests or case mutation needed for the color change.

| State | Baseline | Narrow injected candidate |
|---|---:|---:|
| Normal (#f5edda / #293a30) | 10.337:1 | 10.337:1 |
| Hover (#1f2118 / #394b3e → #f5edda / #394b3e) | 1.746:1 | 8.004:1 |

The global primary keycap hover set dark text while the more specific exhibit action rule changed only the background. `8bcd177` adds the foreground color to that existing hover rule. Icons and label inherit the same color, the normal state stays unchanged, and disabled opacity .48 stays unchanged (raw disabled colors in JSON are uncomposited, not a disabled-contrast claim). The exact source built successfully after the fix; the numeric comparison is from the actual injected candidate, not a second rebuilt application measurement. Raw computed colors are available in `contrast.json`; original baseline/candidate screenshots and exact harness were archived privately.
