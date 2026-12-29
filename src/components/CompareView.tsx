import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
        <Table className="grid-table">
          <TableHeader>
            <TableRow className="border-0 hover:bg-transparent">
              <TableHead scope="col" className="h-auto px-1 py-1.5 text-left text-[11.5px] font-medium text-[#5f5e5a]">
                Slot
              </TableHead>
              <TableHead scope="col" className="h-auto px-1 py-1.5 text-center text-[11.5px] font-medium text-[#5f5e5a]">
                Pass 1
              </TableHead>
              <TableHead scope="col" className="h-auto px-1 py-1.5 text-center text-[11.5px] font-medium text-[#5f5e5a]">
                Pass 2
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {keys.map((key) => {
              const a = p1?.board[key] ?? '—';
              const b = p2?.board[key] ?? '—';
              const diff = Boolean(p2 && a !== b);
              return (
                <TableRow key={key} className="border-[rgb(0_0_0/0.085)] hover:bg-transparent">
                  <th scope="row" className="px-1 py-1.5 text-left text-[11.5px] font-medium text-[#5f5e5a]">
                    {key}
                  </th>
                  <TableCell className="px-1 py-1.5 text-center text-[12px] text-[#171716]">
                    {a}
                  </TableCell>
                  <TableCell className="px-1 py-1.5 text-center text-[12px] text-[#171716]">
                    {diff ? (
                      <Badge variant="secondary" className="rounded-[5px] bg-[#eceae2] font-semibold text-[#171716]">
                        {b}
                      </Badge>
                    ) : (
                      b
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <Empty className="archival-empty">
          <EmptyHeader>
            <EmptyDescription>
              Record a reconstruction first to compare passes.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <div className="btn-row" style={{ marginTop: 12 }}>
        <Button
          type="button"
          variant="secondary"
          disabled={busy || !currentW?.canRewind}
          onClick={() => onRequestRewind(witness)}
        >
          Start second pass for {firstName}
        </Button>
      </div>
    </>
  );
}
