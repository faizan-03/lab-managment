import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

type PaginationProps = {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    totalItems?: number;
    itemsPerPage?: number;
};

export function Pagination({
    currentPage,
    totalPages,
    onPageChange,
    totalItems,
    itemsPerPage,
}: PaginationProps) {
    if (totalPages <= 1) return null;

    const pageNumbers = (): (number | "…")[] => {
        const nums = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
            (n) => n === 1 || n === totalPages || Math.abs(n - currentPage) <= 1
        );
        return nums.reduce<(number | "…")[]>((acc, n, i, arr) => {
            if (i > 0 && n - (arr[i - 1] as number) > 1) acc.push("…");
            acc.push(n);
            return acc;
        }, []);
    };

    return (
        <div className="flex items-center justify-between px-4 py-3 border-t border-[--color-border] bg-[hsl(220_16%_10%)]">
            {totalItems !== undefined && itemsPerPage !== undefined && (
                <p className="text-xs text-[--color-muted-foreground]">
                    {totalItems === 0 ? (
                        "Showing 0 of 0"
                    ) : (
                        <>
                            Showing {(currentPage - 1) * itemsPerPage + 1}–
                            {Math.min(currentPage * itemsPerPage, totalItems)} of {totalItems}
                        </>
                    )}
                </p>
            )}

            <div className="flex items-center gap-1 ml-auto">
                <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                >
                    <ChevronLeft size={14} />
                </Button>

                {pageNumbers().map((item, i) =>
                    item === "…" ? (
                        <span
                            key={`ellipsis-${i}`}
                            className="px-1.5 text-xs text-[--color-muted-foreground]"
                        >
                            …
                        </span>
                    ) : (
                        <Button
                            key={item}
                            size="xs"
                            variant={currentPage === item ? "default" : "ghost"}
                            onClick={() => onPageChange(item as number)}
                        >
                            {item}
                        </Button>
                    )
                )}

                <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                >
                    <ChevronRight size={14} />
                </Button>
            </div>
        </div>
    );
}
