import { TabRail } from '@pui/components';
import React from 'react';
import type { Block } from '../data';
import { HeroPlayer } from '../blocks/Content';
import s from '../kit.module.scss';

/** `{ "kind": "tabs", "label", "blocks": [...] }`: its blocks as tabs standing down the left, each its `heading`, the
 *  one that is on opening to its `body` under it; the picture of the one that is on (its `image`, `mini` or `screen`,
 *  as a hero draws it) fills the right. A row of tabs over the picture on a phone (the kit's TabRail, `side`). */
export const Tabs: React.FC<{ b: Block }> = ({ b }) => {
  const blocks = (b.blocks ?? []) as Block[];
  const [on, setOn] = React.useState('0');
  const items = blocks.map((c, i) => ({
    id: String(i),
    label: <span className={s.tabWords}><span className={s.tabHeading}>{c.heading}</span>{String(i) === on && c.body ? <span className={s.tabBody}>{c.body}</span> : null}</span>,
  }));
  const shown = blocks[Number(on)];
  return (
    <TabRail place="side" items={items} activeId={on} onChange={setOn} aria-label={b.label} className={s.tabs}>
      {shown ? <div className={s.tabPicture} key={on}><HeroPlayer b={shown} /></div> : null}
    </TabRail>
  );
};
