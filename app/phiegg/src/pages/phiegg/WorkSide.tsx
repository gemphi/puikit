import React, { useMemo, useState } from 'react';
import { Avatar, Box, Button, Input, Pressable, Stack, Switch, Tag, Text, Title, Tree, type TreeNode } from '@pui/components';
import { Drawing } from '@phi-kit/drawing';
import work from '../../data/work.json';
import { choose, invite, isOnline, say, type Folder, type Machine, type TreeFolder } from '../../lib/work';
import type { Where } from './WorkPage';
import styles from './WorkPage.module.scss';

/** An icon of the house's own, drawn on the font (the media store's icon/), by the name the page's data gives it: never
 *  a borrowed set. Its lines take the ink of what holds it. */
export const Icon: React.FC<{ name: string; size?: number }> = ({ name, size = 16 }) => (
  <Drawing src={work.iconAt.replace('{name}', name)} width={size / 16 + 'rem'} />
);

/** The flat list of folders as a tree, the way to the open one unfolded. */
const nest = (folders: TreeFolder[], at: string): TreeNode[] => {
  const top: TreeNode[] = []; const byPath = new Map<string, TreeNode>();
  for (const f of folders) {
    const name = f.path.split('/').at(-1) ?? f.path; const open = at === f.path || at.startsWith(f.path + '/');
    const node: TreeNode = { id: f.path, label: name, secondaryLabel: String(f.files), icon: <Icon name={work.icon.folder} size={14} />, isExpanded: open, isSelected: at === f.path, childNodes: [] };
    byPath.set(f.path, node); const parent = byPath.get(f.path.split('/').slice(0, -1).join('/'));
    (parent ? parent.childNodes! : top).push(node);
  }
  return top;
};

/**
 * The left of the page: the people and their machines, who is online and how each stands, a way to invite one; the
 * open machine's own folders, each switched on to be listed or not, and a listed one to sync by itself or not (off until
 * somebody turns it on); and every folder it has listed, as a tree.
 */
export const WorkSide: React.FC<{ list: Machine[]; machine?: Machine; tree: TreeFolder[]; where: Where; go: (w: Partial<Where>) => void; reload: () => void }> = ({ list, machine, tree, where, go, reload }) => {
  const [name, setName] = useState('');
  const [made, setMade] = useState('');
  const nodes = useMemo(() => nest(tree, where.at), [tree, where.at]);
  const add = () => { const who = name.trim(); if (!who) return; void invite(who).then((r) => { if (r) setMade(who); setName(''); reload(); }); };
  const chosen: Folder[] = machine?.folders ?? [];
  const listed = (path: string) => chosen.find((f) => f.path === path);
  const keep = (next: Folder[]) => machine && void choose(machine.id, next).then(reload);
  const toggle = (path: string) => keep(listed(path) ? chosen.filter((f) => f.path !== path) : [...chosen, { path }]);
  const autoSync = (path: string) => keep(chosen.map((f) => (f.path === path ? { ...f, auto: !f.auto } : f)));
  const count = (path: string) => machine?.found.find((f) => f.path === path)?.files;
  const system = work.system.folders.filter((f) => count(f.path) !== undefined || !!listed(f.path));
  return (
    <Stack direction="column" gap={3} className={styles.side}>
      <Box surface="region" className={styles.group}>
        <Title level={3} size="sm">{work.people}</Title>
        {list.map((m) => {
          const here = isOnline(m); const tag = m.state !== 'active' ? work.state[m.state] : m.recording ? work.tag.recording : m.connected ? work.tag.paused : work.tag.waiting;
          return (
            <Pressable key={m.id} row gap={2} fill hover pad="sm" selected={m.id === machine?.id} onClick={() => go({ m: m.id, at: '', f: '', q: '' })}>
              <Avatar size="sm" initials={(m.user?.name || m.person || m.name).slice(0, 1).toUpperCase()} seed={m.person || m.name} presence={here ? 'here' : 'off'} presenceLabel={here ? work.online.here : work.online.away} />
              <Stack direction="column" gap={0} flex="1" minWidth="0">
                <Text as="span" size="sm" weight="semibold" truncate>{m.user?.name || m.person || m.name}</Text>
                <Text as="span" size="xs" intent="muted" truncate>{m.host || (m.state === 'invited' ? say(work.enroll.waiting, { name: m.person || m.name }) : '')}</Text>
              </Stack>
              <Tag size="sm" minimal round intent={m.behind ? 'error' : m.recording ? 'success' : 'none'}>{m.behind ? work.tag.behind : tag}</Tag>
            </Pressable>);
        })}
        <Stack direction="row" gap={1} align="center">
          <Input value={name} placeholder={work.enroll.placeholder} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)} onKeyDown={(e: React.KeyboardEvent) => e.key === 'Enter' && add()} />
          <Button variant="glass" size="sm" icon={<Icon name={work.ui.invite} />} onClick={add}>{work.enroll.button}</Button>
        </Stack>
        {made && <Text size="xs" intent="muted">{say(work.enroll.code, { name: made })}. {work.enroll.hint}</Text>}
      </Box>
      {machine && system.length > 0 && (
        <Box surface="region" className={styles.group}>
          <Title level={3} size="sm">{work.system.title}</Title>
          <Text size="xs" intent="muted">{work.system.hint}</Text>
          {system.map((f) => (
            <Stack key={f.path} direction="column" gap={1}>
              <Stack direction="row" gap={2} align="center">
                <Pressable row gap={2} fill hover pad="sm" selected={where.at === f.path} onClick={() => go({ at: f.path, f: '', q: '' })}>
                  <Icon name={f.icon} />
                  <Text as="span" size="sm" truncate>{f.path}</Text>
                  {count(f.path) !== undefined && <Text as="span" size="xs" intent="muted">{say(work.system.files, { n: count(f.path) ?? 0 })}</Text>}
                </Pressable>
                <Switch checked={!!listed(f.path)} onChange={() => toggle(f.path)} aria-label={say(work.system.list, { name: f.path })} />
              </Stack>
              {listed(f.path) && <Switch label={work.system.auto} checked={!!listed(f.path)?.auto} onChange={() => autoSync(f.path)} aria-label={say(work.system.autoOf, { name: f.path })} />}
            </Stack>))}
        </Box>)}
      {machine && nodes.length > 0 && (
        <Box surface="region" className={styles.group}>
          <Title level={3} size="sm">{work.tree}</Title>
          <Tree key={machine.id} nodes={nodes} onNodeClick={(n) => go({ at: String(n.id), f: '', q: '' })} />
        </Box>)}
    </Stack>
  );
};
