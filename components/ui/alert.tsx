import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  [
    "relative w-full rounded-xl border-l-4 p-4 pl-11",
    "[&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4",
    "[&>svg~*]:pl-0",
  ].join(" "),
  {
    variants: {
      variant: {
        /* Neutral / info-blue */
        default:
          "border-l-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.08)] text-[--color-foreground] [&>svg]:text-[hsl(var(--primary))]",

        /* Danger */
        destructive:
          "border-l-[hsl(0_72%_58%)] bg-[hsl(0_72%_58%/0.10)] text-[hsl(0_72%_70%)] [&>svg]:text-[hsl(0_72%_58%)]",

        /* Success */
        success:
          "border-l-[hsl(152_60%_45%)] bg-[hsl(152_60%_45%/0.10)] text-[hsl(152_60%_65%)] [&>svg]:text-[hsl(152_60%_45%)]",

        /* Warning */
        warning:
          "border-l-[hsl(38_92%_50%)] bg-[hsl(38_92%_50%/0.10)] text-[hsl(38_92%_68%)] [&>svg]:text-[hsl(38_92%_50%)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props}
  />
));
Alert.displayName = "Alert";

const AlertTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn("mb-1 font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
AlertTitle.displayName = "AlertTitle";

const AlertDescription = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm opacity-90 [&_p]:leading-relaxed", className)}
    {...props}
  />
));
AlertDescription.displayName = "AlertDescription";

export { Alert, AlertTitle, AlertDescription };
