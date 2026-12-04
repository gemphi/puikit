'use client';

import React from 'react';
import { cn } from '../../../utils/cn';
import { Title } from '../../primitives/Title';
import { Text } from '../../primitives/Text';
import { Stack } from '../../layout/Stack';
import { TabList } from '../../navigation/TabList';
import { BusyContext, useWork } from '../../shared/busy';
import { useNarrow } from '../../shared/responsive';
import styles from './styles.module.scss';

/**
 * A FORM IS A COLUMN OF SECTIONS, AND IN A HAND IT IS TABS.
 *
 * Three things are true of every form in the house, and are true here so that
 * no app has to arrange them:
 *
 *   Each section stands on the gradient ground, as every other group of things
 *   that belong together does (`FormSection`, and the rule in tokens.scss for
 *   forms that name no sections of their own).
 *
 *   In a hand a form of two or more sections is a row of tabs with one section
 *   showing, never one long scroll: a phone's form is read a step at a time or
 *   it is not read.
 *
 *   While its submission is at work, the buttons inside it are dead and the
 *   egg runs in them. The form says so once, through `BusyContext`, and every
 *   submit button in it answers; an app that writes `onSubmit={async …}` gets
 *   this and writes no flag of its own.
 */

type FormProps = React.FormHTMLAttributes<HTMLFormElement> & {
  title?: string;
  error?: string;
  className?: string;
  children?: React.ReactNode;
};

/** A titled part of a form: its own ground, and in a hand its own tab. */
export type FormSectionProps = {
  /** The heading, which is also the tab's word in a hand. */
  title?: string;
  /** One line under the heading. */
  hint?: string;
  children?: React.ReactNode;
  className?: string;
};

export const FormSection = ({ title, hint, children, className = '' }: FormSectionProps) => (
  <section data-form-section className={cn(styles.section, className)}>
    {title && <Title variant="h4" className={styles.sectionTitle}>{title}</Title>}
    {hint && <Text size="sm" className={styles.sectionHint}>{hint}</Text>}
    {children}
  </section>
);

/** The sections of a form, in order, each with the word its tab shows: its own
 *  heading, or its place in the form where it has none. */
const sectionsOf = (children: React.ReactNode) =>
  React.Children.toArray(children)
    .filter((child): child is React.ReactElement<FormSectionProps> => React.isValidElement(child) && child.type === FormSection)
    .map((child, index) => ({ label: child.props.title ?? String(index + 1), child }));

export const Form = ({ title, error, className = '', children, onSubmit, ...props }: FormProps) => {
  const [submit, submitting] = useWork(onSubmit as ((event: React.FormEvent<HTMLFormElement>) => unknown) | undefined);
  const narrow = useNarrow();
  const section = sectionsOf(children);
  /* In a hand, with sections to choose between: the tabs. The chosen one is
     held by its place in the row, so a form whose sections change (a kind
     gained a part) does not jump to a tab that is gone. */
  const [on, setOn] = React.useState(0);
  const tabbed = narrow && section.length > 1;
  const here = Math.min(on, section.length - 1);

  const body = tabbed ? (
    <>
      <TabList
        items={section.map((part, index) => ({ id: String(index), label: part.label }))}
        activeId={String(here)}
        onChange={(id) => setOn(Number(id))}
        place="start"
        aria-label={title}
      />
      {section[here]?.child}
      {/* What the form holds besides its sections (its actions, a note) stays
          under every tab: a form's submit must not hide behind one of them. */}
      {React.Children.toArray(children).filter((child) => !(React.isValidElement(child) && child.type === FormSection))}
    </>
  ) : (
    children
  );

  return (
    <BusyContext.Provider value={submitting}>
      <form onSubmit={submit} className={cn(styles.form, className)} aria-busy={submitting || undefined} {...props}>
        {title && <Title variant="h3">{title}</Title>}
        {error && (
          <Text size="sm" className={styles.error}>
            {error}
          </Text>
        )}
        {body}
      </form>
    </BusyContext.Provider>
  );
};

type FormFieldProps = {
  label: string;
  error?: string;
  children: React.ReactElement<{ id?: string }>;
  className?: string;
};

export const FormField = ({ label, error, children, className = '' }: FormFieldProps) => {
  const id = React.useId();
  return (
    <Stack direction="column" gap={2} className={cn(styles.field, error && styles.fieldError, className)}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {React.cloneElement(children, { id })}
      {error && (
        <Text size="xs" className={styles.fieldErrorText}>
          {error}
        </Text>
      )}
    </Stack>
  );
};

type FormRowProps = {
  children: React.ReactNode;
  className?: string;
};

export const FormRow = ({ children, className = '' }: FormRowProps) => {
  return <Stack direction="row" gap={2} className={cn(styles.row, className)}>{children}</Stack>;
};

type FormActionsProps = {
  children: React.ReactNode;
  className?: string;
};

export const FormActions = ({ children, className = '' }: FormActionsProps) => {
  return <Stack direction="row" gap={2} justify="end" className={cn(styles.actions, className)}>{children}</Stack>;
};
