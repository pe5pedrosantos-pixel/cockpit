import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[13px] text-[15px] font-semibold transition-[transform,background-color,color] duration-300 ease-[cubic-bezier(.2,1.25,.35,1)] hover:scale-[1.03] active:scale-[.96] disabled:pointer-events-none disabled:opacity-45 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-navy text-on-navy hover:bg-navy/90",
        coral: "bg-coral text-on-coral hover:bg-coral/90",
        outline: "border border-border-strong bg-paper text-ink hover:bg-soft",
        ghost: "text-ink-muted hover:bg-ink/[0.04] hover:text-ink",
        danger: "bg-coral text-on-coral hover:bg-coral/90",
        subtle: "bg-ink/[0.04] text-ink hover:bg-ink/[0.07]",
      },
      size: {
        default: "h-11 px-5",
        sm: "h-10 px-4 text-[14.5px]",
        lg: "h-12 px-6",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
