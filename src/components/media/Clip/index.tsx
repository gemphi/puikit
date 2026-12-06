import React from 'react';
import { Play } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { Box } from '../../layout/Box';
import { Picture } from '../Picture';
import styles from './styles.module.scss';

export type ClipProps = {
  /** The video. */
  src: string;
  /** A frame of it as a picture; where there is none, the video's own first frame stands for it. */
  poster?: string;
  /** Read out for it. */
  label?: string;
  className?: string;
};

/**
 * A video where it was posted, as a picture is: its poster (or its first frame) whole on the kit's surface, the play
 * mark over its middle. It fills the positioned box it is put in (a Frame); a press on what holds it opens it to play.
 */
export const Clip = ({ src, poster, label, className }: ClipProps) => (
  <Box as="span" className={cn(styles.root, className)} role="img" aria-label={label}>
    {poster ? <Picture src={poster} alt="" /> : (
      <Box as="span" className={styles.room}><video src={src} preload="metadata" muted playsInline aria-hidden="true" /></Box>
    )}
    <Box as="span" className={styles.play} aria-hidden="true"><Play size={20} /></Box>
  </Box>
);

export default Clip;
