from pathlib import Path
ROOT=Path(__file__).resolve().parent
for variant in ('baseline','candidate'):
 src=ROOT/variant/'src/lib/blood-engine.ts';s=src.read_text()
 def sub(a,b):
  global s
  assert s.count(a)==1,(variant,a[:90],s.count(a));s=s.replace(a,b)
 sub('const encoder = new TextEncoder();','''type ProfileMetric = { n: number; ms: number; bytes: number };
const replayProfile: Record<string, ProfileMetric> = {};
function measureProfile(key: string, start: number, bytes = 0) {
  const row = replayProfile[key] ??= { n: 0, ms: 0, bytes: 0 };
  row.n++; row.ms += performance.now() - start; row.bytes += bytes;
}
export function resetReplayProfile() { for (const key of Object.keys(replayProfile)) delete replayProfile[key]; }
export function getReplayProfile() { return structuredClone(replayProfile); }
const encoder = new TextEncoder();''')
 sub('    const input = encoder.encode(prefix + JSON.stringify(request));','''    const profileOp = String((request.command as Record<string, unknown> | undefined)?.op ?? 'unknown');
    let phaseStart = performance.now();
    const text = prefix + JSON.stringify(request);
    measureProfile(`wasm.${profileOp}.stringify`, phaseStart);
    phaseStart = performance.now();
    const input = encoder.encode(text);
    measureProfile(`wasm.${profileOp}.utf8Encode`, phaseStart, input.length);''')
 sub('    const inputPointer = allocate(input.length, 1) >>> 0;','''    phaseStart = performance.now();
    const inputPointer = allocate(input.length, 1) >>> 0;
    measureProfile(`wasm.${profileOp}.allocInput`, phaseStart, input.length);''')
 sub('      new Uint8Array(memory.buffer, inputPointer, input.length).set(input);','''      phaseStart = performance.now();
      new Uint8Array(memory.buffer, inputPointer, input.length).set(input);
      measureProfile(`wasm.${profileOp}.copyInput`, phaseStart, input.length);''')
 if variant=='baseline':
  sub('        const outputPointer = allocate(outputSize, 1) >>> 0;','''        phaseStart = performance.now();
        const outputPointer = allocate(outputSize, 1) >>> 0;
        measureProfile(`wasm.${profileOp}.allocOutput`, phaseStart, outputSize);''')
  sub('            return JSON.parse(decoder.decode(new Uint8Array(memory.buffer, outputPointer, size))) as T;','''            phaseStart = performance.now();
            const json = decoder.decode(new Uint8Array(memory.buffer, outputPointer, size));
            measureProfile(`wasm.${profileOp}.utf8Decode`, phaseStart, size);
            phaseStart = performance.now();
            const result = JSON.parse(json) as T;
            measureProfile(`wasm.${profileOp}.jsonParse`, phaseStart, size);
            return result;''')
 else:
  sub('        let outputPointer = allocate(outputSize, 1) >>> 0;','''        phaseStart = performance.now();
        let outputPointer = allocate(outputSize, 1) >>> 0;
        measureProfile(`wasm.${profileOp}.allocOutput`, phaseStart, outputSize);''')
  sub('            const result = JSON.parse(decoder.decode(new Uint8Array(memory.buffer, outputPointer, size))) as T;','''            phaseStart = performance.now();
            const json = decoder.decode(new Uint8Array(memory.buffer, outputPointer, size));
            measureProfile(`wasm.${profileOp}.utf8Decode`, phaseStart, size);
            phaseStart = performance.now();
            const result = JSON.parse(json) as T;
            measureProfile(`wasm.${profileOp}.jsonParse`, phaseStart, size);''')
 sub('          const size = dispatch(inputPointer, input.length, outputPointer, outputSize) >>> 0;','''          phaseStart = performance.now();
          const size = dispatch(inputPointer, input.length, outputPointer, outputSize) >>> 0;
          measureProfile(`wasm.${profileOp}.dispatch`, phaseStart, input.length);
          if (attempt > 0) measureProfile(`wasm.${profileOp}.retryDispatch`, phaseStart, input.length);
          if (size > outputSize) measureProfile(`wasm.${profileOp}.requiredGrowth`, performance.now(), size);''')
 sub('          free(outputPointer, outputSize);','''          phaseStart = performance.now();
          free(outputPointer, outputSize);
          measureProfile(`wasm.${profileOp}.freeOutput`, phaseStart);''')
 sub('      free(inputPointer, input.length);','''      phaseStart = performance.now();
      free(inputPointer, input.length);
      measureProfile(`wasm.${profileOp}.freeInput`, phaseStart);''')
 sub('  const response = await fetch(wasmUrl, { signal });','''  let bootPhase = performance.now();
  const response = await fetch(wasmUrl, { signal });''')
 sub('  const bytes = await response.arrayBuffer();\n  const run = await openBloodWasm(bytes);','''  const bytes = await response.arrayBuffer();
  measureProfile('boot.fetchBody', bootPhase, bytes.byteLength);
  bootPhase = performance.now();
  const run = await openBloodWasm(bytes);
  measureProfile('boot.wasmInstantiate', bootPhase);''')
 sub('  const journal = persistence\n    ? openCaseJournal({ storage: persistence.storage, rules: await caseRulesFingerprint(bytes, caseFile), caseFile, onStatus: persistence.onStatus })\n    : null;','''  bootPhase = performance.now();
  const rules = persistence ? await caseRulesFingerprint(bytes, caseFile) : null;
  measureProfile('boot.fingerprint', bootPhase);
  bootPhase = performance.now();
  const journal = persistence
    ? openCaseJournal({ storage: persistence.storage, rules: rules!, caseFile, onStatus: persistence.onStatus })
    : null;
  measureProfile('boot.journalReadDecodeNormalize', bootPhase);''')
 sub("  const initialRaw = run<EngineState>({ case_file: caseFile, command: { op: 'start' } }, 'investigation\\n');",'''  bootPhase = performance.now();
  const initialRaw = run<EngineState>({ case_file: caseFile, command: { op: 'start' } }, 'investigation\\n');
  measureProfile('boot.startDispatch', bootPhase);''')
 sub('''    const context = buildContext({
      mode: command.mode, id: command.id, cards: command.cards, stance: command.stance,''','''    let phaseStart = performance.now();
    const context = buildContext({
      mode: command.mode, id: command.id, cards: command.cards, stance: command.stance,''')
 sub('''    const verified = witnessCommit({
      mode: command.mode,''','''    measureProfile('replay.context', phaseStart);
    phaseStart = performance.now();
    const verified = witnessCommit({
      mode: command.mode,''')
 sub("      throw new Error('Saved witness dialogue failed validation.');\n    }\n  }",'''      throw new Error('Saved witness dialogue failed validation.');
    }
    measureProfile('replay.jsWitnessPolicy', phaseStart);
  }''')
 sub('''      const saved = journal.loaded;
      for (let index''','''      const saved = journal.loaded;
      const replayStart = performance.now();
      for (let index''')
 sub('''        verifyReplay(command);
        applyMutation(command, false);''','''        let phaseStart = performance.now();
        verifyReplay(command);
        measureProfile('replay.verify', phaseStart);
        phaseStart = performance.now();
        applyMutation(command, false);
        measureProfile('replay.mutation', phaseStart);''')
 sub('''        if ((index + 1) % 8 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));''','''        if ((index + 1) % 8 === 0) {
          phaseStart = performance.now();
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          measureProfile('replay.yield', phaseStart);
        }''')
 sub('''      journal.markRestored();''','''      journal.markRestored();
      measureProfile('replay.total', replayStart);''')
 (ROOT/variant/'src/lib/blood-engine-profile.ts').write_text(s)
