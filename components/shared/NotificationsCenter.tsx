"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, X, Check, AlertTriangle, Info, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export type Notification = {
    id: string;
    type: "info" | "success" | "warning" | "error";
    title: string;
    message: string;
    timestamp: string;
    read: boolean;
    actionUrl?: string;
    actionLabel?: string;
};

type NotificationsCenterProps = {
    role: "admin" | "student";
};

export function NotificationsCenter({ role }: NotificationsCenterProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(false);

    const unreadCount = notifications.filter((n) => !n.read).length;

    useEffect(() => {
        if (isOpen && notifications.length === 0) {
            fetchNotifications();
        }
    }, [isOpen]);

    // Poll for new notifications every 30 seconds
    useEffect(() => {
        const interval = setInterval(() => {
            fetchNotifications(true); // Silent refresh
        }, 30000);

        return () => clearInterval(interval);
    }, []);

    async function fetchNotifications(silent = false) {
        if (!silent) setLoading(true);

        try {
            const res = await fetch(`/api/${role}/notifications`);
            if (res.ok) {
                const data = await res.json();
                setNotifications(data.notifications || []);
            }
        } catch (error) {
            console.error("Failed to fetch notifications:", error);
        } finally {
            if (!silent) setLoading(false);
        }
    }

    async function markAsRead(id: string) {
        try {
            const res = await fetch(`/api/${role}/notifications/${id}/read`, {
                method: "POST",
            });
            if (!res.ok) {
                console.error("Failed to mark notification as read", res.status);
                return;
            }
            setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, read: true } : n))
            );
        } catch (error) {
            console.error("Failed to mark notification as read:", error);
        }
    }

    async function markAllAsRead() {
        try {
            const res = await fetch(`/api/${role}/notifications/read-all`, {
                method: "POST",
            });
            if (!res.ok) {
                console.error("Failed to mark all notifications as read", res.status);
                return;
            }
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        } catch (error) {
            console.error("Failed to mark all as read:", error);
        }
    }

    async function deleteNotification(id: string) {
        try {
            const res = await fetch(`/api/${role}/notifications/${id}`, {
                method: "DELETE",
            });
            if (!res.ok) {
                console.error("Failed to delete notification", res.status);
                return;
            }
            setNotifications((prev) => prev.filter((n) => n.id !== id));
        } catch (error) {
            console.error("Failed to delete notification:", error);
        }
    }

    /** Returns true only for relative paths and http/https URLs to prevent javascript: XSS */
    function isSafeUrl(url: string): boolean {
        if (url.startsWith("/")) return true;
        try {
            const { protocol } = new URL(url);
            return protocol === "http:" || protocol === "https:";
        } catch {
            return false;
        }
    }

    // Close panel on Escape key
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setIsOpen(false);
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen]);

    const getIcon = (type: Notification["type"]) => {
        switch (type) {
            case "success":
                return <CheckCircle size={16} className="text-[hsl(152_60%_50%)]" />;
            case "warning":
                return <AlertTriangle size={16} className="text-[hsl(38_92%_55%)]" />;
            case "error":
                return <AlertTriangle size={16} className="text-[hsl(0_72%_58%)]" />;
            default:
                return <Info size={16} className="text-[hsl(200_80%_55%)]" />;
        }
    };

    return (
        <>
            {/* Bell Icon Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="relative p-2 rounded-lg hover:bg-[hsl(220_16%_14%)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--color-primary]"
                aria-label="Notifications"
            >
                <Bell size={20} />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-[hsl(0_72%_58%)] text-white text-[10px] font-bold flex items-center justify-center">
                        {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                )}
            </button>

            {/* Notifications Panel */}
            <AnimatePresence>
                {isOpen && (
                    <>
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40"
                            onClick={() => setIsOpen(false)}
                        />

                        {/* Panel */}
                        <motion.div
                            initial={{ opacity: 0, x: 20, scale: 0.95 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{ opacity: 0, x: 20, scale: 0.95 }}
                            transition={{ duration: 0.2 }}
                            className="fixed right-4 top-16 w-full max-w-md bg-[--color-card] border border-[--color-border] rounded-xl shadow-2xl z-50 max-h-[calc(100vh-5rem)] flex flex-col"
                        >
                            {/* Header */}
                            <div className="flex items-center justify-between p-4 border-b border-[--color-border]">
                                <div className="flex items-center gap-2">
                                    <h3 className="font-semibold">Notifications</h3>
                                    {unreadCount > 0 && (
                                        <Badge variant="destructive">{unreadCount} new</Badge>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    {unreadCount > 0 && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={markAllAsRead}
                                            className="text-xs"
                                        >
                                            <Check size={14} />
                                            Mark all read
                                        </Button>
                                    )}
                                    <button
                                        onClick={() => setIsOpen(false)}
                                        className="p-1 rounded-md hover:bg-[hsl(220_16%_14%)] transition-colors"
                                        aria-label="Close"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                            </div>

                            {/* Notifications List */}
                            <div className="flex-1 overflow-y-auto">
                                {loading ? (
                                    <div className="p-4 space-y-3">
                                        {[1, 2, 3].map((i) => (
                                            <div
                                                key={i}
                                                className="h-20 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse"
                                            />
                                        ))}
                                    </div>
                                ) : notifications.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-12 text-center">
                                        <Bell size={48} className="text-[--color-muted-foreground] mb-3" />
                                        <p className="text-sm text-[--color-muted-foreground]">
                                            No notifications yet
                                        </p>
                                    </div>
                                ) : (
                                    <div className="divide-y divide-[--color-border]">
                                        {notifications.map((notification) => (
                                            <motion.div
                                                key={notification.id}
                                                initial={{ opacity: 0, y: -10 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, x: -20 }}
                                                className={`p-4 hover:bg-[hsl(220_16%_14%)] transition-colors ${!notification.read ? "bg-[hsl(var(--primary)/0.05)]" : ""}`}
                                            >
                                                <div className="flex gap-3">
                                                    <div className="shrink-0 mt-0.5">
                                                        {getIcon(notification.type)}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-start justify-between gap-2 mb-1">
                                                            <h4 className="text-sm font-medium">
                                                                {notification.title}
                                                            </h4>
                                                            {!notification.read && (
                                                                <div className="h-2 w-2 rounded-full bg-[hsl(var(--primary))] shrink-0 mt-1" />
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-[--color-muted-foreground] mb-2">
                                                            {notification.message}
                                                        </p>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-[10px] text-[--color-muted-foreground]">
                                                                {new Date(notification.timestamp).toLocaleString(
                                                                    "en-GB",
                                                                    {
                                                                        day: "numeric",
                                                                        month: "short",
                                                                        hour: "2-digit",
                                                                        minute: "2-digit",
                                                                    }
                                                                )}
                                                            </span>
                                                            <div className="flex items-center gap-2">
                                                                {notification.actionUrl && isSafeUrl(notification.actionUrl) && (
                                                                    <a
                                                                        href={notification.actionUrl}
                                                                        className="text-xs text-[hsl(var(--primary))] hover:underline"
                                                                        rel={notification.actionUrl.startsWith("http://") || notification.actionUrl.startsWith("https://") ? "noopener noreferrer" : undefined}
                                                                        onClick={() => {
                                                                            markAsRead(notification.id);
                                                                            setIsOpen(false);
                                                                        }}
                                                                    >
                                                                        {notification.actionLabel || "View"}
                                                                    </a>
                                                                )}
                                                                {!notification.read && (
                                                                    <button
                                                                        onClick={() => markAsRead(notification.id)}
                                                                        className="text-xs text-[--color-muted-foreground] hover:text-[--color-foreground]"
                                                                    >
                                                                        Mark read
                                                                    </button>
                                                                )}
                                                                <button
                                                                    onClick={() =>
                                                                        deleteNotification(notification.id)
                                                                    }
                                                                    className="text-xs text-[--color-muted-foreground] hover:text-[hsl(0_72%_58%)]"
                                                                >
                                                                    Delete
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
}
