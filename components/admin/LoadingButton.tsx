import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

type LoadingButtonProps = ButtonProps & {
    loading?: boolean;
    loadingText?: string;
    icon?: React.ReactNode;
};

export function LoadingButton({
    loading,
    loadingText,
    icon,
    children,
    disabled,
    ...props
}: LoadingButtonProps) {
    return (
        <Button {...props} disabled={disabled || loading}>
            {loading ? (
                <>
                    <Loader2 size={14} className="animate-spin" />
                    {loadingText || children}
                </>
            ) : (
                <>
                    {icon}
                    {children}
                </>
            )}
        </Button>
    );
}
