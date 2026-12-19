import { useEffect, useState } from "react";
import { APP_VERSION, getAppRuntimeInfo } from "./runtimePlatform";

/**
 * Returns the current application version string, seeded synchronously from
 * `package.json` (`APP_VERSION`) and reconciled with the native Tauri runtime.
 */
export function useAppVersion(): string {
    const [version, setVersion] = useState<string>(APP_VERSION);

    useEffect(() => {
        let active = true;
        getAppRuntimeInfo()
            .then((info) => {
                if (active && info.version) {
                    setVersion(info.version);
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    return version;
}

