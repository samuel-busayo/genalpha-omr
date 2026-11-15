"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Global top navigation progress bar.
 * - Fires immediately on internal navigation clicks
 * - Smoothly progresses toward 80%
 * - Completes when route or searchParams changes
 * - Has a 3.5s safety timeout to auto-dismiss if route does not change or navigation is delayed
 */
export function TopProgressBar() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [width, setWidth] = useState(0);
    const [visible, setVisible] = useState(false);
    
    const timers = useRef<NodeJS.Timeout[]>([]);
    const prevUrlRef = useRef<string>("");

    const clearAllTimers = () => {
        timers.current.forEach((t) => clearTimeout(t));
        timers.current = [];
    };

    const startProgress = () => {
        clearAllTimers();
        setVisible(true);
        setWidth(25);

        // Gradually progress
        timers.current.push(setTimeout(() => setWidth(55), 180));
        timers.current.push(setTimeout(() => setWidth(80), 450));

        // Safety fallback: auto-complete and dismiss after 3.5 seconds if transition stalls
        timers.current.push(setTimeout(() => {
            setWidth(100);
            timers.current.push(setTimeout(() => {
                setVisible(false);
                setWidth(0);
            }, 300));
        }, 3500));
    };

    const completeProgress = () => {
        clearAllTimers();
        setWidth(100);
        timers.current.push(setTimeout(() => {
            setVisible(false);
            setWidth(0);
        }, 300));
    };

    // Detect navigation completion whenever pathname or searchParams change
    useEffect(() => {
        const currentUrl = pathname + (searchParams?.toString() ? `?${searchParams.toString()}` : "");
        if (prevUrlRef.current && prevUrlRef.current !== currentUrl) {
            completeProgress();
        }
        prevUrlRef.current = currentUrl;
    }, [pathname, searchParams]);

    // Listen for link clicks to start the bar immediately
    useEffect(() => {
        const handleClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
                return;
            }

            const target = e.target as HTMLElement;
            const anchor = target.closest("a");
            if (
                !anchor ||
                !anchor.href ||
                anchor.href.startsWith("#") ||
                anchor.href.startsWith("javascript:") ||
                anchor.href.startsWith("mailto:") ||
                anchor.href.startsWith("tel:") ||
                anchor.target === "_blank" ||
                anchor.hasAttribute("download")
            ) {
                return;
            }

            try {
                const targetUrl = new URL(anchor.href, window.location.href);
                if (targetUrl.origin !== window.location.origin) return;

                const currentFull = window.location.pathname + window.location.search;
                const targetFull = targetUrl.pathname + targetUrl.search;

                // Only start progress if navigating to a different URL
                if (currentFull !== targetFull) {
                    startProgress();
                }
            } catch {
                // Ignore URL parsing errors
            }
        };

        document.addEventListener("click", handleClick, { capture: true });
        return () => {
            document.removeEventListener("click", handleClick, { capture: true });
            clearAllTimers();
        };
    }, []);

    if (!visible) return null;

    return (
        <div
            className="fixed top-0 left-0 z-[9999] h-[3px] bg-primary shadow-[0_0_8px_rgba(var(--primary),0.6)] pointer-events-none transition-all duration-300 ease-out"
            style={{ width: `${width}%` }}
        />
    );
}
