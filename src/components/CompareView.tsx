import type { Notebook, SlotId, WitnessId } from '@/types/game';
import { WITNESS_NAME } from '@/lib/constants';

export interface CompareViewProps {
  notebook: Notebook | null;
  witness: WitnessId;
  busy: boolean;
  onRequestRewind: (witnessId: WitnessId) => void;
}

export function CompareView({ notebook, witness, busy, onRequestRewind }: CompareViewProps) {
  const passes = notebook?.passes ?? [];
  const p1 = passes.find((p) => p.pass === 1);
  const p2 = passes.find((p) => p.pass === 2);
  const keys = [
    ...new Set([
      ...Object.keys(p1?.board ?? {}),
      ...Object.keys(p2?.board ?? {}),
    ]),
  ] as SlotId[];
  const currentW = notebook?.witnesses.find((w) => w.id === witness);
  const firstName = WITNESS_NAME[witness].split(' ')[0];

  return (
    <>
      {keys.length > 0 ? (
        <table className="grid-table">
          <thead>
            <tr>
              <th scope="col">Slot</th>
              <th scope="col">Pass 1</th>
              <th scope="col">Pass 2</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((key) => {
              const a = p1?.board[key] ?? '—';
              const b = p2?.board[key] ?? '—';
              const diff = Boolean(p2 && a !== b);
              return (
                <tr key={key}>
                  <th scope="row">{key}</th>
                  <td>{a}</td>
                  <td>{diff ? <span className="slot-diff">{b}</span> : b}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="empty-state">
          Record a reconstruction first to compare passes.
        </div>
      )}
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy || !currentW?.canRewind}
          onClick={() => onRequestRewind(witness)}
        >
          Start second pass for {firstName}
        </button>
      </div>
    </>
  );
}
