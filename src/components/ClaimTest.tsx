import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CaretRight } from '@/components/Icons';
import { readClaimTest, type ClaimRelation, type ClaimReading, type ClaimTestPair } from '@/lib/claim-test';
import '@/styles/claim-test.css';

const RELATION_LABELS: Record<ClaimRelation, string> = {
  conflicts: 'Conflicts with the claim',
  unsettled: 'Does not settle the claim',
};

export function ClaimTest({ pair }: { pair: ClaimTestPair }) {
  const [relation, setRelation] = useState<ClaimRelation | null>(null);
  const [reading, setReading] = useState<ClaimReading | null>(null);
  function choose(next: ClaimRelation) {
    setRelation(next);
    setReading(null);
  }
  return (
    <details className="claim-test-slip" aria-label="Optional claim check">
      <summary><span>Test a claim</span><span className="claim-test-kicker">Investigator’s scratchpad</span><CaretRight size={16} aria-hidden="true" /></summary>
      <div className="claim-test-body">
        <p>How does <strong>{pair.comparison.title}</strong> relate to the assertion in <strong>{pair.source.title}</strong>?</p>
        <div className="claim-test-choices" role="group" aria-label="My reading of the two records">
          {(Object.keys(RELATION_LABELS) as ClaimRelation[]).map(value => (
            <Button key={value} type="button" variant="outline" aria-pressed={relation === value} onClick={() => choose(value)}>
              {RELATION_LABELS[value]}
            </Button>
          ))}
        </div>
        <Button type="button" variant="secondary" disabled={!relation} onClick={() => relation && setReading(readClaimTest(pair))}>Compare my reading with the records</Button>
        {reading && (
          <section className="claim-test-reading" aria-label="Documentary reading" aria-live="polite">
            <h3>{RELATION_LABELS[reading.relation]}</h3>
            <p>{reading.text}</p>
            <p>Only a reading of these two exhibits. This is not a filed finding or witness admission.</p>
          </section>
        )}
        {!reading && <p className="claim-test-note">This is a temporary reading. Nothing is filed or sent.</p>}
      </div>
    </details>
  );
}
