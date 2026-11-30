import { Button, Stack, Text } from '@pui/components';
import { persisted } from '../api';
import type { Block } from '../data';

type Option = { value: string; label: string };

/**
 * A choice a person makes once per record and can change: a ballot, a pick, a rating. What they chose is kept under
 * the block's `state` (Phiora's /state/<state> with an API, the browser otherwise), one entry per `id`, so every block
 * on that state agrees. Its words are data:
 *   { "kind": "choice", "state": "dao.votes", "id": "p16", "options": [{ "value": "for", "label": "Vote for" }, ...],
 *     "lead": "Your weight: 1,420 PFT", "chosen": "you voted {value}", "note": "..." }
 */
export const Choice: React.FC<{ b: Block }> = ({ b }) => {
  const kept = persisted<Record<string, string>>(b.state, {});
  const all = kept.use();
  const mine = all[b.id];
  const pick = (v: string) => kept.set({ ...kept.get(), [b.id]: v });
  const lead = [b.lead, mine && b.chosen ? String(b.chosen).replace('{value}', mine) : ''].filter(Boolean).join(' · ');
  return (
    <Stack direction="column" gap={2}>
      {lead ? <Text size="xs" intent="muted" as="span">{lead}</Text> : null}
      <Stack direction="row" gap={2} wrap align="center">
        {((b.options ?? []) as Option[]).map((o) => (
          <Button key={o.value} variant={mine === o.value ? 'primary' : 'outline'} onClick={() => pick(o.value)}>{o.label}</Button>
        ))}
      </Stack>
      {b.note ? <Text size="xs" intent="muted" as="span">{b.note}</Text> : null}
    </Stack>
  );
};
