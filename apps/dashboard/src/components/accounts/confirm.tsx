import type { ReactElement } from 'react';

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

/** Asks before a change that takes access away. Browser agents need a person to agree to it. */
export function Confirm({
  trigger,
  title,
  description,
  confirm,
  consequence,
  onConfirm,
}: {
  trigger: ReactElement;
  title: string;
  description: string;
  confirm: string;
  /** What an agent tells the person it asks. */
  consequence: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      onOpenChange={(open, details) => {
        if (!open && details.returnValue === 'confirm') {
          onConfirm();
        }
      }}
    >
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
        <div className="mt-7 flex justify-end gap-2">
          <AlertDialogClose render={<Button variant="ghost" size="lg" className="px-4" />}>
            Cancel
          </AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            data-agent-confirm={consequence}
            render={
              <Button
                size="lg"
                className="bg-destructive px-4 text-white hover:bg-destructive/85 dark:text-background"
              />
            }
          >
            {confirm}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
