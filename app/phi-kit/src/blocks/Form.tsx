import React from 'react';
import { Button, Checkbox, Input, Select, Stack, StepForm, type StepFormStep, TabList, Text, Textarea } from '@pui/components';
import type { Block } from '../data';
import { apiSend, hasApi, persisted } from '../api';
import { currentAppKey } from '../data';
import words from '../words.json';
import { useMe } from '../auth';
import { AccountPanel } from '../AccountDialog';
import { NavIcon, iconOf } from '../icons';
import { pullItems, type Pull } from '../pulls';
// Values handed in the address (/back-round?fundingId=…): a card's "Back this round" opens the form filled in.
import { pathOf, queryOf } from '../address';

/** The house marks this part draws (icons.tsx). */
const CheckCircle2 = iconOf('check-circle');

/**
 * One field of a data-driven form. Controls: text · textarea · select · radio · number · date · link (pick a record
 * of a kind, live from Phiora: `pull`) · consent (a box that must be ticked). `required` blocks Next until filled.
 */
type FieldDef = {
  id: string; label: string; control?: string; options?: string[]; placeholder?: string; hint?: string; full?: boolean;
  required?: boolean; pull?: Pull; min?: number;
  /** `group` gathers a step's fields into titled sections; `locked` shows the field but keeps it for later (filled in by review). */
  group?: string; locked?: boolean;
  /** What the field starts on. */
  value?: string;
};
type StepDef = { id: string; label: string; icon?: string; title?: string; lede?: string; fields?: FieldDef[]; review?: boolean };
type Option = { value: string; label: string; title?: string };

const W = words.form;
/** A step form's draft: what one person has written and the step they were on, kept on this device and in Phiora
 *  (/state, theirs alone), until it is sent: by the form's `id` (one form used by two sites keeps one draft), else by
 *  app and the kind it creates. */
type Draft = { vals: Record<string, string>; at: number; savedAt: number } | null;
const draftOf = (b: Block) => persisted<Draft>('draft.' + String(b.id ?? currentAppKey() + '.' + (b.createKind ?? b.heading ?? 'form')).replace(/[^\w.-]/g, '-').slice(0, 58), null);
const trim = (s: string, n = 36) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const missing = (f: FieldDef, v: string) => !!f.required && (f.control === 'consent' ? v !== 'yes' : !v.trim());

/** A step's fields: flat, or in titled sections when the fields name a `group`. */
const grouped = <T,>(fields: FieldDef[], row: (f: FieldDef) => T): { fields: T[] } | { sections: { title: string; fields: T[] }[] } => {
  const groupList = [...new Set(fields.map((f) => f.group ?? ''))];
  return groupList.some(Boolean) ? { sections: groupList.map((g) => ({ title: g, fields: fields.filter((f) => (f.group ?? '') === g).map(row) })) } : { fields: fields.map(row) };
};

const Control: React.FC<{ f: FieldDef; value: string; options?: Option[]; onChange: (v: string) => void }> = ({ f, value, options, onChange }) => {
  if (f.locked) return <Input value={value} disabled placeholder={f.placeholder ?? 'Filled in later'} />;
  switch (f.control) {
    case 'textarea': return <Textarea value={value} rows={3} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
    case 'select': return <Select value={value} placeholder="Choose" onChange={(e) => onChange(e.target.value)} options={(f.options ?? []).map((o) => ({ value: o, label: o }))} />;
    case 'link': return <Select value={value} placeholder={options ? (options.length ? 'Choose' : 'Nothing to pick yet') : 'Loading'} onChange={(e) => onChange(e.target.value)} options={options ?? []} />;
    case 'radio': return <TabList size="sm" variant="pills" activeId={value} onChange={(id) => onChange(String(id))} items={(f.options ?? []).map((o) => ({ id: o, label: o }))} />;
    case 'number': return <Input type="number" min={f.min} value={value} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
    case 'date': return <Input type="date" value={value} onChange={(e) => onChange(e.target.value)} />;
    case 'consent': return <Checkbox checked={value === 'yes'} label={f.placeholder ?? 'I agree'} onChange={(e) => onChange(e.target.checked ? 'yes' : '')} />;
    default: return <Input value={value} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
  }
};

/**
 * A data-driven form block: the app declares its steps and fields (`{kind:'form', createKind, set, submitLabel, steps}`);
 * this renders them through the shared {@link StepForm}, so every form in every app wears the same rail, icons and
 * field groups. Required fields hold Next; link fields pick records live from Phiora; submit writes one record of
 * `createKind` (plus the fixed props in `set`), owned by the signed-in user, so it shows on their profile. Guests sign
 * in on the review step. Add a form to an app's data, never a form component per app.
 */
export const Form: React.FC<{ b: Block }> = ({ b }) => {
  const defs: StepDef[] = b.steps ?? (b.fields ? [{ id: 'only', label: '', fields: b.fields }] : []);
  const allFields = defs.flatMap((s) => s.fields ?? []);
  const blank = () => ({ ...Object.fromEntries(allFields.map((f) => [f.id, f.value ?? ''])), ...queryOf() });
  const me = useMe();
  const guest = hasApi && (!me || me.guest);
  // What the person has written so far is theirs to come back to (a step form only, not an inline one).
  const keep = b.variant !== 'inline' && b.draft !== false;
  const draft = React.useMemo(() => draftOf(b), [b]);
  const stored = draft.use();
  const touched = React.useRef(false);
  const [vals, setVals] = React.useState<Record<string, string>>(() => (keep && stored ? { ...blank(), ...stored.vals, ...queryOf() } : blank()));
  const [at, setAt] = React.useState(() => (keep && stored ? stored.at : 0));
  const [resumed, setResumed] = React.useState(keep && stored ? stored.savedAt : 0);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [done, setDone] = React.useState<{ name: string } | null>(null);
  const [opts, setOpts] = React.useState<Record<string, Option[]>>({});
  const set = (id: string) => (v: string) => { touched.current = true; setVals((x) => ({ ...x, [id]: v })); };
  const step = (n: number) => { touched.current = true; setAt(n); };
  // The draft Phiora holds (written on another device) arrives after the first paint: taken while nothing is typed here.
  React.useEffect(() => {
    if (!keep || touched.current || !stored || stored.savedAt === resumed) return;
    setVals({ ...blank(), ...stored.vals, ...queryOf() }); setAt(stored.at); setResumed(stored.savedAt);
  }, [stored]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every change is kept a moment after the typing stops.
  React.useEffect(() => {
    if (!keep || !touched.current) return;
    const t = window.setTimeout(() => draft.set({ vals, at, savedAt: Date.now() }), 700);
    return () => window.clearTimeout(t);
  }, [vals, at]); // eslint-disable-line react-hooks/exhaustive-deps
  const restart = () => { touched.current = false; draft.set(null); setVals(blank()); setAt(0); setResumed(0); };

  // Link fields: their choices are records, read live.
  React.useEffect(() => {
    for (const f of allFields) if (f.control === 'link' && f.pull) void pullItems({ n: 50, ...f.pull }).then((items) =>
      setOpts((o) => ({ ...o, [f.id]: items.map((it) => ({ value: it.id ?? it.title, title: it.title, label: it.sub ? it.title + ' · ' + it.sub : it.title })) })));
  }, [b]); // eslint-disable-line react-hooks/exhaustive-deps

  const labelOf = (f: FieldDef, v: string) => (f.control === 'link' ? opts[f.id]?.find((o) => o.value === v)?.label ?? v : f.control === 'consent' ? (v === 'yes' ? 'Yes' : '') : v);
  const submit = async () => {
    if (guest) { setError('Sign in first, then submit.'); return; }
    setBusy(true); setError('');
    const fields: Record<string, unknown> = { ...(b.set ?? {}) };
    for (const f of allFields) { const v = vals[f.id]?.trim(); if (!v) continue; fields[f.id] = f.control === 'number' ? Number(v) : f.control === 'consent' ? true : v; }
    const from = b.nameFrom ? allFields.find((f) => f.id === b.nameFrom) : undefined;
    const name = String(fields.name || fields.title || (from && (opts[from.id]?.find((o) => o.value === vals[from.id])?.title ?? vals[from.id])) || b.heading || 'Untitled');
    fields.name = fields.name ?? (b.namePrefix ? b.namePrefix + ' · ' + name : name);
    fields.submittedAt = new Date().toISOString();
    if (b.onSubmit) await b.onSubmit(fields);
    if (hasApi && b.createKind) {
      const r = await apiSend<{ item: { id: string } }>('POST', '/tree/item', { kind: b.createKind, fields });
      setBusy(false);
      if (!r.ok) { setError(r.message || 'That did not go through. Try again.'); return; }
    } else setBusy(false);
    touched.current = false; draft.set(null); setResumed(0);
    setDone({ name: String(fields.name) });
  };

  // The inline variant (`variant: 'inline'`, flat `fields`): the fields and their button in one row, the values handed
  // to the block's own `onSubmit`. `busy`, `disabled`, `note` (a line beside the button) and `output` (a result, in
  // mono) are the block's to set. For a console action, a lookup, a publish: no rail, no record written.
  if (b.variant === 'inline') {
    return (
      <Stack direction="column" gap={2}>
        <Stack as="form" direction="row" gap={2} align="end" wrap onSubmit={(e: React.FormEvent) => { e.preventDefault(); void b.onSubmit?.(vals); }}>
          {allFields.map((f) => (
            <Stack as="label" key={f.id} direction="column" gap={1} flex={(f.full ?? f.control === 'textarea') ? '1 1 100%' : '0 1 16rem'}>
              <Text as="span" size="xs" intent="muted">{f.label}</Text>
              <Control f={f} value={vals[f.id] ?? ''} options={opts[f.id]} onChange={set(f.id)} />
            </Stack>
          ))}
          <Button type="submit" variant={b.submitVariant ?? 'primary'} loading={!!b.busy} disabled={!!b.disabled || allFields.some((f) => missing(f, vals[f.id] ?? ''))}>{b.submitLabel ?? 'Submit'}</Button>
          {b.note ? <Text as="span" size="sm" intent="secondary" role="status">{b.note}</Text> : null}
        </Stack>
        {b.output ? <Stack direction="column" surface="sunken" maxHeight="20rem" scroll="y"><Text size="xs" mono pre>{b.output}</Text></Stack> : null}
      </Stack>
    );
  }

  if (done) {
    return (
      <Stack direction="column" gap={3} surface="card" align="start">
        <Stack direction="row" gap={2} align="center"><NavIcon name="check" size={20} /><Text font="heading" size="lg">{b.doneTitle ?? 'Submitted'}</Text></Stack>
        <Text intent="secondary">{b.done ?? 'Received. It is on your profile and under review.'}</Text>
        <Text size="sm" weight="medium">{done.name}</Text>
        <Stack direction="row" gap={2} wrap>
          <Button variant="glass" href={pathOf('_you')}>See it on your profile</Button>
          <Button variant="glass" onClick={() => { setVals(blank()); setAt(0); setDone(null); }}>{b.againLabel ?? 'Submit another'}</Button>
        </Stack>
      </Stack>
    );
  }

  const steps: StepFormStep[] = defs.map((s) => {
    const icon = s.icon ? <NavIcon name={s.icon} size={16} /> : undefined;
    if (s.review) {
      return {
        id: s.id, label: s.label, icon: icon ?? <CheckCircle2 size={16} />, title: s.title ?? s.label, lede: s.lede,
        valid: !guest,
        content: (
          <Stack direction="column" gap={3}>
            <Stack direction="column" gap={2} surface="card">
              {allFields.map((f) => (
                <Stack key={f.id} direction="row" justify="between" gap={3}>
                  <Text size="sm" intent="muted">{f.label}</Text>
                  <Text size="sm" truncate>{labelOf(f, vals[f.id] ?? '').trim() || '·'}</Text>
                </Stack>
              ))}
            </Stack>
            {guest ? (
              <Stack direction="column" gap={2} surface="card">
                <Text weight="medium">Sign in to submit</Text>
                <Text size="sm" intent="secondary">What you submit is kept on your profile, under your Phione identity.</Text>
                <AccountPanel />
              </Stack>
            ) : null}
            {error ? <Text size="sm" intent="danger">{error}</Text> : null}
          </Stack>
        ),
      };
    }
    const fields = s.fields ?? [];
    const chosen = fields.map((f) => labelOf(f, vals[f.id] ?? '').trim()).filter(Boolean).join(' · ');
    return {
      id: s.id, label: s.label, icon, title: s.title ?? s.label, lede: s.lede, hint: chosen ? trim(chosen) : undefined,
      valid: !fields.some((f) => missing(f, vals[f.id] ?? '')),
      ...grouped(fields, (f) => ({
        id: f.id, label: f.required ? f.label + ' *' : f.label, hint: f.hint, full: f.full ?? (f.control === 'textarea' || f.control === 'consent'),
        control: <Control f={f} value={vals[f.id] ?? ''} options={opts[f.id]} onChange={set(f.id)} />,
      })),
    };
  });

  return (
    <Stack direction="column" gap={3}>
      {resumed ? (
        <Stack direction="row" gap={2} align="center" wrap surface="card">
          <Text size="sm" intent="secondary" flex="1">{W.resumed.replace('{when}', new Date(resumed).toLocaleString())}</Text>
          <Button variant="glass" size="sm" onClick={restart}>{W.restart}</Button>
        </Stack>
      ) : null}
      <StepForm steps={steps} activeIndex={at} onStepChange={step} onSubmit={submit}
        submitLabel={b.submitLabel ?? 'Submit'} busy={busy} title={b.heading ?? b.title} sub={b.sub} fill={false} />
    </Stack>
  );
};
