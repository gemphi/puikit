import React from 'react';
import { Download, FileText } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { Box } from '../../layout/Box';
import { Button } from '../../primitives/Button';
import { Text } from '../../primitives/Text';
import styles from './styles.module.scss';

export type FileCardProps = {
  /** The file's name, as it was sent. */
  name: string;
  /** How big it is, as words (`2.4 MB`). */
  size?: string;
  /** Where it downloads from, and the words on the download. */
  href: string;
  download: string;
  className?: string;
};

/**
 * A file shared in a conversation: its mark on a tile of the label's light, its name and size, and the way to download
 * it. It stands in the message as a picture would, with the room's light under it.
 */
export const FileCard = ({ name, size, href, download, className }: FileCardProps) => (
  <Box className={cn(styles.card, className)}>
    <Box as="span" className={styles.tile} aria-hidden="true"><FileText size={20} /></Box>
    <Box className={styles.said}>
      <Text as="span" size="sm" weight="semibold" truncate title={name}>{name}</Text>
      {size && <Text as="span" size="xs" intent="muted">{size}</Text>}
    </Box>
    <Button variant="icon" iconLeft={Download} href={href} {...({ download: name } as object)} aria-label={download + ' ' + name} title={download} />
  </Box>
);

export default FileCard;
