import React from 'react';
import { cn } from '../../../utils/cn';
import { Span } from '../../primitives/Span';
import { Stack } from '../../layout/Stack';
import { EggRun } from './egg';
import styles from './styles.module.scss';

export { EggRun, EGG_SOFT } from './egg';

export const SPINNER_SIZES = {
  SM: 'sm',
  MD: 'md',
  LG: 'lg',
} as const;

export type SpinnerSize = (typeof SPINNER_SIZES)[keyof typeof SPINNER_SIZES];

type SpinnerProps = {
  size?: SpinnerSize;
  label?: string;
  className?: string;
};

const sizeMap: Record<SpinnerSize, number> = {
  [SPINNER_SIZES.SM]: 16,
  [SPINNER_SIZES.MD]: 24,
  [SPINNER_SIZES.LG]: 32,
};

/** Something is on its way: the house's egg, with a light running its outline. */
export const Spinner = ({ size = SPINNER_SIZES.MD, label, className = '' }: SpinnerProps) => {
  return (
    <Stack direction="row" align="center" gap={2} className={cn(styles.spinner, className)} role="status">
      <EggRun size={sizeMap[size]} />
      {label && <Span className={styles.label}>{label}</Span>}
    </Stack>
  );
};
