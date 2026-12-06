import React from 'react';
import { type LucideIcon } from 'lucide-react';
import { Button } from '../../primitives/Button';
import styles from './styles.module.scss';

export type FilePickProps = {
  /** What the system's chooser offers (`image/*,video/*`, or nothing for any file). */
  accept?: string;
  /** More than one file at a time. */
  multiple?: boolean;
  /** The files chosen; nothing is called when the chooser is put away. */
  onPick: (files: File[]) => void;
  /** Read out, and shown on hover. */
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
};

/**
 * The one way a page asks the person for files from their device: an icon button that opens the system's own
 * chooser (a phone's photo library or files, a desktop's file dialog). The field the browser needs is there, unseen.
 */
export const FilePick = ({ accept, multiple, onPick, label, icon, disabled }: FilePickProps) => {
  const field = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="icon" iconLeft={icon} aria-label={label} title={label} disabled={disabled} onClick={() => field.current?.click()} />
      <input ref={field} className={styles.field} type="file" accept={accept} multiple={multiple} tabIndex={-1} aria-hidden="true"
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) onPick(files); }} />
    </>
  );
};

export default FilePick;
