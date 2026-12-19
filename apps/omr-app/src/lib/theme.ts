export type ThemeMode = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "genalpha_omr_theme_mode_v1";
export const THEME_CHANGED_EVENT = "omr:theme-changed";

export function getThemeMode(): ThemeMode {
    if (typeof window === "undefined" || !window.localStorage) return "system";
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
        return stored;
    }
    return "system";
}

export function resolveEffectiveTheme(mode: ThemeMode): "light" | "dark" {
    if (mode === "dark") return "dark";
    if (mode === "light") return "light";
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return "light";
}

export function isDarkThemeActive(): boolean {
    return resolveEffectiveTheme(getThemeMode()) === "dark";
}

export function subscribeResolvedTheme(onChange: (isDark: boolean) => void): () => void {
    onChange(isDarkThemeActive());
    if (typeof window === "undefined") {
        return () => {};
    }
    const notify = () => onChange(isDarkThemeActive());
    window.addEventListener(THEME_CHANGED_EVENT, notify);
    const mq =
        typeof window.matchMedia === "function"
            ? window.matchMedia("(prefers-color-scheme: dark)")
            : null;
    if (mq) {
        if (typeof mq.addEventListener === "function") {
            mq.addEventListener("change", notify);
        } else {
            mq.addListener?.(notify);
        }
    }
    return () => {
        window.removeEventListener(THEME_CHANGED_EVENT, notify);
        if (mq) {
            if (typeof mq.removeEventListener === "function") {
                mq.removeEventListener("change", notify);
            } else {
                mq.removeListener?.(notify);
            }
        }
    };
}

export function applyThemeMode(mode: ThemeMode): "light" | "dark" {
    const resolved = resolveEffectiveTheme(mode);
    if (typeof document !== "undefined") {
        const root = document.documentElement;
        if (resolved === "dark") {
            root.classList.add("dark");
        } else {
            root.classList.remove("dark");
        }
        root.style.colorScheme = resolved;
    }
    if (typeof window !== "undefined") {
        try {
            window.GenAlphaNative?.setSystemBarsTheme?.(resolved === "dark");
            window.GenAlphaNative?.syncWindowInsets?.();
        } catch {
            // Native bridge is only attached in Android container
        }
    }
    return resolved;
}

export function setThemeMode(mode: ThemeMode): void {
    if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
    applyThemeMode(mode);
    if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(THEME_CHANGED_EVENT, { detail: mode }));
    }
}

export function initThemeListener(): () => void {
    applyThemeMode(getThemeMode());

    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return () => {};
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = () => {
        if (getThemeMode() === "system") {
            applyThemeMode("system");
        }
    };

    if (typeof mediaQuery.addEventListener === "function") {
        mediaQuery.addEventListener("change", handleSystemChange);
        return () => mediaQuery.removeEventListener("change", handleSystemChange);
    }

    mediaQuery.addListener?.(handleSystemChange);
    return () => mediaQuery.removeListener?.(handleSystemChange);
}

