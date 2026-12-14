"use client";
import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "./button";

// shadcn/ui Dialog (new-york), restyled with the design.md tokens: backdrop fade + scale .97→1, ~200ms.

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn("fixed inset-0 z-50 bg-black/60 duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0", className)}
      {...props}
    />
  );
}

function DialogContent({ className, children, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          // grid-cols-1 is minmax(0, 1fr): without it a wide child (an input's intrinsic width) stretches the dialog off-screen
          "fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-[400px] grid-cols-1 -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-surface p-6 shadow-[0_24px_64px_-24px_rgb(0_0_0/0.6)] outline-none duration-200",
          "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-97 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-97",
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn("text-h2", className)} {...props} />;
}

function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description data-slot="dialog-description" className={cn("text-body-sm text-muted-foreground", className)} {...props} />;
}

const DialogClose = DialogPrimitive.Close;

export { Dialog, DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogTitle };

/**
 * Critical / destructive decision (design.md §8.6, L3). Outside taps never dismiss it, so a
 * financial or destructive action can't be cancelled or confirmed by accident.
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  cancelLabel = t("Cancel"),
  busy,
  onConfirm,
  confirmVariant = "danger",
  look,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  /** primary for a decision that isn't destructive, like paying for a plan. */
  confirmVariant?: "danger" | "primary";
  /** A page's own look for this dialog (PRO's glass and gold): extra classes and styles for the panel and the two buttons. */
  look?: { panel?: string; panelStyle?: React.CSSProperties; confirm?: string; confirmStyle?: React.CSSProperties; cancel?: string };
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      {/* scrolls on a short screen, so a long text never pushes the buttons off it */}
      <DialogContent onInteractOutside={(e) => e.preventDefault()} className={cn("max-h-[calc(100dvh-2rem)] overflow-y-auto", look?.panel)} style={look?.panelStyle}>
        <div className="flex flex-col gap-2">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-col gap-2">{description}</div>
          </DialogDescription>
        </div>
        <div className="mt-2 flex flex-col gap-2">
          <Button variant={confirmVariant} size="lg" block loading={busy} onClick={onConfirm} className={look?.confirm} style={look?.confirmStyle}>
            {confirmLabel}
          </Button>
          <Button variant="secondary" size="lg" block disabled={busy} onClick={onClose} className={look?.cancel}>
            {cancelLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
