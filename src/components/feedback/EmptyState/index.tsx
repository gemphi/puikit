import React from 'react';
import { cn } from '../../../utils/cn';
import { Title } from '../../primitives/Title';
import { Text } from '../../primitives/Text';
import { Stack } from '../../layout/Stack';
import styles from './styles.module.scss';

type EmptyStateProps = {
  /** Any icon part that takes a size: the house's own, drawn on the font, or a set's. */
  icon?: React.ComponentType<{ className?: string; size?: number }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
};

export const EmptyState = ({ icon: Icon, title, description, action, className = '' }: EmptyStateProps) => {
  return (
    <Stack direction="column" align="center" gap={3} className={cn(styles.empty, className)}>
      {Icon && <Icon className={styles.icon} size={48} />}
      <Title variant="h4" className={styles.title}>
        {title}
      </Title>
      {description && <Text variant="muted">{description}</Text>}
      {action && <Stack direction="row" className={styles.action}>{action}</Stack>}
    </Stack>
  );
};
