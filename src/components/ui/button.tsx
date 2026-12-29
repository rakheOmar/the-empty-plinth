import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-[7px] border border-transparent text-[12.5px] font-medium whitespace-nowrap transition-[color,background-color,box-shadow,transform] duration-150 outline-none select-none focus-visible:outline-2 focus-visible:outline-[#2b2b2b] focus-visible:outline-offset-2 active:not-aria-[haspopup]:translate-y-[0.5px] disabled:pointer-events-none disabled:opacity-48 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /* Portfolio dark charcoal keycap (product design rule 7.5) */
        default: "keycap-primary",
        /* Portfolio light archival keycap (product design rule 7.5) */
        secondary: "keycap-secondary",
        outline:
          "border-border bg-background text-foreground hover:bg-muted aria-expanded:bg-muted",
        ghost:
          "text-[#494845] hover:bg-[rgb(230_228_221/0.88)] hover:text-[#171716] aria-expanded:bg-[rgb(222_220_212/0.94)]",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[34px] gap-1.5 px-[13px]",
        xs: "h-6 gap-1 rounded-[6px] px-2 text-[11.5px]",
        sm: "h-7 gap-1.5 px-2.5 text-[12px]",
        lg: "h-9 gap-2 px-4 text-[13px]",
        icon: "size-8 p-0",
        "icon-sm": "size-7 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
