import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition duration-200 disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        accent: "btn-accent h-11 rounded-full px-5",
        glass: "glass h-11 rounded-full px-4 text-foreground",
        ghost: "h-10 rounded-2xl px-3 text-muted hover:bg-black/5 hover:text-foreground",
        danger: "h-11 rounded-full bg-red-50 px-4 text-red-700",
      },
      size: {
        default: "",
        icon: "h-11 w-11 rounded-full px-0",
      },
    },
    defaultVariants: { variant: "glass", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
