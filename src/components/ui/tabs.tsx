"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { useMarcador } from "@/components/motion/seg";
import { cn } from "@/lib/utils";

export const Tabs = TabsPrimitive.Root;

/** Abas em pílula: o marcador desliza até a aba escolhida. */
export function TabsList({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  const ref = useMarcador<HTMLDivElement>();
  return (
    <TabsPrimitive.List ref={ref} className={cn("seg", className)} {...props}>
      <i className="marcador" aria-hidden />
      {children}
    </TabsPrimitive.List>
  );
}

export function TabsTrigger(props: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  return <TabsPrimitive.Trigger {...props} />;
}

export function TabsContent({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn("mt-4 animate-[entra_.45s_cubic-bezier(.2,.8,.2,1)] focus-visible:outline-none", className)}
      {...props}
    />
  );
}
