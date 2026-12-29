import json
import sys
from pathlib import Path

source = Path(sys.argv[1])
data = json.loads(source.read_text())
pairs = {}
for row in data['rows']:
    pairs.setdefault((row['id'], row['rep']), {})[row['variant']] = row

def metrics(row):
    timing = (row.get('native') or {}).get('timings') or {}
    return {
        'status': row['status'], 'option': row.get('option'),
        'prompt_tokens': timing.get('prompt_n'), 'decode_tokens': timing.get('predicted_n'),
        'prefill_ms': timing.get('prompt_ms'), 'decode_ms': timing.get('predicted_ms'),
        'wall_ms': round(row['wallMs'], 2), 'preferred_met': row.get('preferredMet'),
        'generated_length': row.get('generatedAnswerLength'),
        'recorded_answer': (row.get('recorded') or {}).get('answer'), 'error': row.get('error'),
        'state_unchanged_on_failure': row.get('stateUnchanged'),
    }

summary = []
matched = []
for (case, repeat), pair in pairs.items():
    if set(pair) != {'baseline', 'candidate'}:
        summary.append({'id': case, 'rep': repeat, 'incomplete': True})
        continue
    b, c = pair['baseline'], pair['candidate']
    same_context = b['contextHash'] == c['contextHash']
    both_committed = b['status'] == c['status'] == 'committed'
    matched_formal = bool(both_committed and same_context and b.get('formal') and c.get('formal') and b['option'] == c['option'] and b['stateHash'] == c['stateHash'])
    info = {'id': case, 'rep': repeat, 'same_context': same_context,
            'same_prompt': b['promptHash'] == c['promptHash'], 'same_schema': b['schemaHash'] == c['schemaHash'],
            'same_state': bool(both_committed and b['stateHash'] == c['stateHash']), 'same_choice': bool(both_committed and b['option'] == c['option']),
            'matched_formal': matched_formal, 'baseline': metrics(b), 'candidate': metrics(c)}
    summary.append(info)
    if matched_formal:
        matched.append(info)

totals = {}
for key in ('prompt_tokens', 'decode_tokens', 'prefill_ms', 'decode_ms', 'wall_ms'):
    if matched and all(p[v][key] is not None for p in matched for v in ('baseline', 'candidate')):
        b, c = [sum(p[v][key] for p in matched) for v in ('baseline', 'candidate')]
        totals[key] = {'baseline': round(b, 2), 'candidate': round(c, 2), 'change_pct': round((c / b - 1) * 100, 2) if b else None}
result = {'source': str(source), 'commit': data['commit'], 'wasmHash': data['wasmHash'], 'caseHash': data['caseHash'],
          'committed_by_variant': {v: sum(r['status'] == 'committed' for r in data['rows'] if r['variant'] == v) for v in ('baseline', 'candidate')},
          'matched_formal_count': len(matched), 'paired_summaries': summary,
          'matched_formal_aggregate_only': totals,
          'caution': 'Do not aggregate changed tactic/board/state or compare failed inference latency as gameplay wins. Contexts are a small purposeful sample, single seed and host. Neutral-only speech/choice quality is checked separately; no universal latency claim.'}
print(json.dumps(result, indent=2))
