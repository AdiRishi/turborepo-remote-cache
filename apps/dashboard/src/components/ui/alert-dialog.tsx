import * as AlertDialogPrimitive from '@ui-sdk/react/alert-dialog';
import { cn } from 'cn';
import * as React from 'react';

const { AlertDialog, AlertDialogClose, AlertDialogTrigger } = AlertDialogPrimitive;

function AlertDialogContent({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.AlertDialogContent>) {
  return (
    <>
      <AlertDialogPrimitive.AlertDialogBackdrop className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <AlertDialogPrimitive.AlertDialogContent
        className={cn(
          'fixed top-1/2 left-1/2 z-50 w-[min(28rem,calc(100%-2.5rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-popover p-7 text-popover-foreground shadow-[0_30px_80px_-24px_rgb(0_0_0/0.4)] ring-1 ring-foreground/10 transition-[opacity,scale] duration-200 ease-[cubic-bezier(0.2,0,0,1)] outline-none data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.96] data-starting-style:opacity-0 motion-reduce:transition-none',
          className,
        )}
        {...props}
      />
    </>
  );
}

function AlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.AlertDialogTitle>) {
  return (
    <AlertDialogPrimitive.AlertDialogTitle
      className={cn('text-2xl font-semibold tracking-[-0.03em] text-balance', className)}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.AlertDialogDescription>) {
  return (
    <AlertDialogPrimitive.AlertDialogDescription
      className={cn('mt-2.5 text-sm text-pretty text-muted-foreground', className)}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
};
