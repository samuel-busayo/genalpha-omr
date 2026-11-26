const PREFERRED_CAMERA_STORAGE_KEY = "genalpha_omr_preferred_camera_v1";

const WIRELESS_CAMERA_NAME_PATTERN =
    /droidcam|camo|iriun|epoccam|ivcam|obs|virtual|wireless|network|ndi|phone link|remote/i;

const IMAGE_EXTENSION_PATTERN =
    /\.(png|jpe?g|webp|bmp|gif|tiff?|heic|heif|avif)$/i;

export interface CameraDeviceOption {
    deviceId: string;
    label: string;
    groupId: string;
    isWirelessOrVirtual: boolean;
}

export interface SavedCameraPreference {
    deviceId?: string;
    label?: string;
}

export interface FilteredImageSelection {
    files: File[];
    rejectedFolderCount: number;
    rejectedNonImageCount: number;
}

/**
 * Returns true if the camera device label suggests a wireless bridge or virtual webcam.
 */
export function isWirelessOrVirtualCameraLabel(label: string): boolean {
    return WIRELESS_CAMERA_NAME_PATTERN.test(label || "");
}

/**
 * Returns true if a File is a valid non-empty image file (and never a dropped folder stub).
 */
export function isAcceptedImageFile(file: File | null | undefined): file is File {
    if (!file) return false;
    if (file.type && file.type.toLowerCase().startsWith("image/")) {
        return file.size > 0;
    }
    if (!file.type && IMAGE_EXTENSION_PATTERN.test(file.name)) {
        return file.size > 0;
    }
    return false;
}

/**
 * Filters a standard `<input type="file">` file list down to image files only.
 */
export function filterImageFileList(
    files: FileList | File[] | null | undefined
): { files: File[]; rejectedNonImageCount: number } {
    if (!files) return { files: [], rejectedNonImageCount: 0 };
    const accepted: File[] = [];
    let rejectedNonImageCount = 0;

    for (const file of Array.from(files)) {
        if (isAcceptedImageFile(file)) {
            accepted.push(file);
        } else {
            rejectedNonImageCount += 1;
        }
    }

    return { files: accepted, rejectedNonImageCount };
}

/**
 * Extracts image files from a desktop drag-and-drop DataTransfer while explicitly rejecting folders.
 */
export function filterImageFilesFromDrop(
    dataTransfer: DataTransfer | null | undefined
): FilteredImageSelection {
    if (!dataTransfer) {
        return { files: [], rejectedFolderCount: 0, rejectedNonImageCount: 0 };
    }

    const accepted: File[] = [];
    let rejectedFolderCount = 0;
    let rejectedNonImageCount = 0;

    const items = dataTransfer.items;
    if (items && items.length > 0) {
        for (const item of Array.from(items)) {
            if (item.kind !== "file") continue;

            const entry =
                typeof (item as unknown as { webkitGetAsEntry?: () => { isDirectory?: boolean } | null })
                    .webkitGetAsEntry === "function"
                    ? (
                          item as unknown as {
                              webkitGetAsEntry: () => { isDirectory?: boolean } | null;
                          }
                      ).webkitGetAsEntry()
                    : null;

            if (entry?.isDirectory) {
                rejectedFolderCount += 1;
                continue;
            }

            const file = item.getAsFile();
            if (!file) continue;

            if (!file.type && file.size === 0 && !IMAGE_EXTENSION_PATTERN.test(file.name)) {
                rejectedFolderCount += 1;
                continue;
            }

            if (isAcceptedImageFile(file)) {
                accepted.push(file);
            } else {
                rejectedNonImageCount += 1;
            }
        }
        return { files: accepted, rejectedFolderCount, rejectedNonImageCount };
    }

    if (dataTransfer.files && dataTransfer.files.length > 0) {
        for (const file of Array.from(dataTransfer.files)) {
            if (!file.type && file.size === 0 && !IMAGE_EXTENSION_PATTERN.test(file.name)) {
                rejectedFolderCount += 1;
            } else if (isAcceptedImageFile(file)) {
                accepted.push(file);
            } else {
                rejectedNonImageCount += 1;
            }
        }
    }

    return { files: accepted, rejectedFolderCount, rejectedNonImageCount };
}

export function loadSavedCameraPreference(): SavedCameraPreference | null {
    if (typeof window === "undefined" || !window.localStorage) return null;
    try {
        const raw = window.localStorage.getItem(PREFERRED_CAMERA_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as SavedCameraPreference;
        if (!parsed || (!parsed.deviceId && !parsed.label)) return null;
        return parsed;
    } catch {
        return null;
    }
}

export function saveCameraPreference(deviceId: string, label?: string): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
        if (!deviceId) {
            window.localStorage.removeItem(PREFERRED_CAMERA_STORAGE_KEY);
            return;
        }
        window.localStorage.setItem(
            PREFERRED_CAMERA_STORAGE_KEY,
            JSON.stringify({ deviceId, label: label || undefined })
        );
    } catch {
        // Ignore storage write errors in restricted WebViews
    }
}

/**
 * Selects the best active camera ID across current selection, saved user preference,
 * label fallback (across Windows USB port changes), and platform defaults.
 */
export function pickPreferredCameraId(
    devices: CameraDeviceOption[],
    saved: SavedCameraPreference | null,
    currentDeviceId?: string,
    isDesktop = false
): string {
    if (devices.length === 0) return "";

    if (currentDeviceId && devices.some((d) => d.deviceId === currentDeviceId)) {
        return currentDeviceId;
    }

    if (saved?.deviceId && devices.some((d) => d.deviceId === saved.deviceId)) {
        return saved.deviceId;
    }

    if (saved?.label) {
        const targetLabel = saved.label.trim().toLowerCase();
        const labelMatch = devices.find(
            (d) => d.label.trim().toLowerCase() === targetLabel
        );
        if (labelMatch) return labelMatch.deviceId;
    }

    if (!isDesktop) {
        const rearCamera = devices.find((d) =>
            /back|rear|environment/i.test(d.label)
        );
        if (rearCamera) return rearCamera.deviceId;
    }

    return devices[0]?.deviceId || "";
}

/**
 * Normalizes raw MediaDeviceInfo entries into deduplicated video input choices.
 */
export function mapMediaDevicesToCameraOptions(
    rawDevices: ReadonlyArray<Pick<MediaDeviceInfo, "kind" | "deviceId" | "label" | "groupId">>
): CameraDeviceOption[] {
    const seenIds = new Set<string>();
    const options: CameraDeviceOption[] = [];

    for (const dev of rawDevices) {
        if (dev.kind !== "videoinput") continue;
        const id = (dev.deviceId || "").trim();
        if (id && seenIds.has(id)) continue;
        if (id) seenIds.add(id);

        const cleanLabel = (dev.label || "").trim();
        const fallbackLabel = `Camera ${options.length + 1}`;
        const label = cleanLabel || fallbackLabel;

        options.push({
            deviceId: id,
            label,
            groupId: dev.groupId || "",
            isWirelessOrVirtual: isWirelessOrVirtualCameraLabel(label),
        });
    }

    return options;
}

/**
 * Enumerates all connected cameras (built-in, USB webcams, and wireless virtual cameras).
 */
export async function enumerateConnectedCameras(): Promise<CameraDeviceOption[]> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
        return [];
    }
    const raw = await navigator.mediaDevices.enumerateDevices();
    return mapMediaDevicesToCameraOptions(raw);
}

/**
 * Builds ordered MediaStreamConstraints fallback tiers. Never forces `facingMode`
 * on external/desktop cameras so USB/wireless DirectShow drivers stay compatible.
 */
export function buildCameraStreamConstraints(
    deviceId: string | undefined,
    isDesktop: boolean
): MediaStreamConstraints[] {
    const cleanId = (deviceId || "").trim();

    if (cleanId) {
        return [
            {
                video: {
                    deviceId: { exact: cleanId },
                    width: { ideal: 2560 },
                    height: { ideal: 1920 },
                },
                audio: false,
            },
            {
                video: {
                    deviceId: { exact: cleanId },
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                },
                audio: false,
            },
            {
                video: {
                    deviceId: { exact: cleanId },
                },
                audio: false,
            },
        ];
    }

    if (isDesktop) {
        return [
            {
                video: {
                    width: { ideal: 2560 },
                    height: { ideal: 1920 },
                },
                audio: false,
            },
            {
                video: {
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                },
                audio: false,
            },
            {
                video: true,
                audio: false,
            },
        ];
    }

    return [
        {
            video: {
                facingMode: { ideal: "environment" },
                width: { ideal: 2560 },
                height: { ideal: 1920 },
            },
            audio: false,
        },
        {
            video: {
                facingMode: { ideal: "environment" },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
            },
            audio: false,
        },
        {
            video: {
                facingMode: { ideal: "environment" },
            },
            audio: false,
        },
        {
            video: true,
            audio: false,
        },
    ];
}

export async function openCameraStreamWithFallbacks(
    deviceId: string | undefined,
    isDesktop: boolean
): Promise<MediaStream> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera capture is not supported in this runtime.");
    }

    const tiers = buildCameraStreamConstraints(deviceId, isDesktop);
    let lastError: unknown = null;

    for (const constraints of tiers) {
        try {
            return await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err: any) {
            lastError = err;
            const errName = String(err?.name || "");
            if (
                errName === "NotAllowedError" ||
                errName === "PermissionDeniedError" ||
                errName === "SecurityError"
            ) {
                throw err;
            }
        }
    }

    throw lastError instanceof Error
        ? lastError
        : new Error("Unable to open the selected camera.");
}

