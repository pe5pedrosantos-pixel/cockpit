"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { calmo, ultimaOrigem } from "@/lib/motion";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/** A janela nasce de onde foi o clique e cresce até o lugar dela. */
function nasce(el: HTMLElement, lateral: boolean) {
  if (calmo()) return;
  const de = ultimaOrigem();
  const r = el.getBoundingClientRect();
  if (!de) {
    el.animate([{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], {
      duration: 320,
      easing: "cubic-bezier(.2,.9,.25,1)",
    });
    return;
  }
  if (lateral) {
    el.animate(
      [
        { left: `${de.left}px`, top: `${de.top}px`, width: `${de.width}px`, height: `${de.height}px`, right: "auto", bottom: "auto" },
        { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, right: "auto", bottom: "auto" },
      ],
      { duration: 480, easing: "cubic-bezier(.2,.9,.25,1)" }
    );
    return;
  }
  const dx = de.left + de.width / 2 - (r.left + r.width / 2);
  const dy = de.top + de.height / 2 - (r.top + r.height / 2);
  const s = Math.max(0.12, Math.min(1, de.width / r.width));
  el.animate(
    [
      { transform: `translate(${dx}px,${dy}px) scale(${s})`, opacity: 0.2 },
      { opacity: 1, offset: 0.35 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 420, easing: "cubic-bezier(.2,.95,.25,1)" }
  );
}

export function DialogContent({
  className,
  children,
  title,
  description,
  side = false,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  title: string;
  description?: string;
  /** Ficha: painel de altura inteira, à direita. */
  side?: boolean;
}) {
  const abre = React.useCallback(
    (el: HTMLDivElement | null) => {
      if (el) nasce(el, side);
    },
    [side]
  );
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="veu fixed inset-0 z-50 bg-[rgb(10_10_14/0.5)]" />
      <DialogPrimitive.Content
        ref={abre}
        {...(description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "janela fixed z-50 overflow-y-auto rounded-xl bg-paper p-6 text-ink shadow-[0_30px_90px_-20px_rgba(0,0,0,0.6)] focus:outline-none",
          side
            ? "bottom-3.5 right-3.5 top-3.5 w-[calc(100vw-1.75rem)] max-w-[40rem] md:p-7"
            : "left-1/2 top-1/2 max-h-[90vh] w-[calc(100vw-1.75rem)] max-w-lg -translate-x-1/2 -translate-y-1/2",
          className
        )}
        {...props}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <DialogPrimitive.Title
              className={cn(
                "font-extrabold leading-[1.1] tracking-[-0.035em] text-ink [overflow-wrap:anywhere]",
                side ? "text-[30px]" : "text-[24px]"
              )}
            >
              {title}
            </DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-1.5 text-[15px] text-ink-muted">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            className="-mr-1 grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-[13px] bg-soft text-ink-muted hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
