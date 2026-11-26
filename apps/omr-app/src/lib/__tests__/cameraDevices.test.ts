import { describe, expect, it } from "vitest";
import {
    buildCameraStreamConstraints,
    filterImageFileList,
    filterImageFilesFromDrop,
    mapMediaDevicesToCameraOptions,
    pickPreferredCameraId,
} from "../cameraDevices";

describe("cameraDevices", () => {
    it("enumerates built-in, USB, and wireless cameras cleanly without duplicates", () => {
        const mapped = mapMediaDevicesToCameraOptions([
            { kind: "audioinput", deviceId: "mic-1", label: "Mic", groupId: "g0" },
            { kind: "videoinput", deviceId: "cam-usb", label: "Logitech C920 HD Pro Webcam", groupId: "g1" },
            { kind: "videoinput", deviceId: "cam-usb", label: "Logitech C920 HD Pro Webcam", groupId: "g1" },
            { kind: "videoinput", deviceId: "cam-wireless", label: "DroidCam Video", groupId: "g2" },
            { kind: "videoinput", deviceId: "cam-unnamed", label: "", groupId: "g3" },
        ]);

        expect(mapped).toHaveLength(3);
        expect(mapped[0]).toMatchObject({
            deviceId: "cam-usb",
            label: "Logitech C920 HD Pro Webcam",
            isWirelessOrVirtual: false,
        });
        expect(mapped[1]).toMatchObject({
            deviceId: "cam-wireless",
            label: "DroidCam Video",
            isWirelessOrVirtual: true,
        });
        expect(mapped[2]).toMatchObject({
            deviceId: "cam-unnamed",
            label: "Camera 3",
        });
    });

    it("resolves preferred camera across current ID, saved ID, label fallback, and platform defaults", () => {
        const devices = mapMediaDevicesToCameraOptions([
            { kind: "videoinput", deviceId: "front", label: "Front Camera", groupId: "g1" },
            { kind: "videoinput", deviceId: "usb-new-port", label: "Document Cam 4K", groupId: "g2" },
            { kind: "videoinput", deviceId: "back-1", label: "Camera2 0, facing back", groupId: "g3" },
        ]);

        expect(
            pickPreferredCameraId(devices, { deviceId: "usb-new-port" }, "front", true)
        ).toBe("front");

        expect(
            pickPreferredCameraId(
                devices,
                { deviceId: "old-usb-id", label: "Document Cam 4K" },
                undefined,
                true
            )
        ).toBe("usb-new-port");

        expect(pickPreferredCameraId(devices, null, undefined, false)).toBe("back-1");
        expect(pickPreferredCameraId(devices, null, undefined, true)).toBe("front");
    });

    it("never constrains external/desktop cameras with facingMode when targeting a deviceId", () => {
        const withId = buildCameraStreamConstraints("cam-wireless", true);
        expect(withId[0]).toEqual({
            video: {
                deviceId: { exact: "cam-wireless" },
                width: { ideal: 2560 },
                height: { ideal: 1920 },
            },
            audio: false,
        });
        expect(JSON.stringify(withId)).not.toContain("facingMode");

        const defaultDesktop = buildCameraStreamConstraints(undefined, true);
        expect(JSON.stringify(defaultDesktop)).not.toContain("facingMode");

        const defaultMobile = buildCameraStreamConstraints(undefined, false);
        expect(JSON.stringify(defaultMobile[0])).toContain("environment");
    });

    it("accepts single or multiple image files and rejects dropped folders", () => {
        const png = new File(["pngbytes"], "sheet-01.png", { type: "image/png" });
        const jpg = new File(["jpgbytes"], "sheet-02.JPG", { type: "" });
        const pdf = new File(["pdfbytes"], "notes.pdf", { type: "application/pdf" });

        const listResult = filterImageFileList([png, jpg, pdf]);
        expect(listResult.files.map((f) => f.name)).toEqual(["sheet-01.png", "sheet-02.JPG"]);
        expect(listResult.rejectedNonImageCount).toBe(1);

        const fakeTransfer = {
            items: [
                {
                    kind: "file",
                    webkitGetAsEntry: () => ({ isDirectory: true }),
                    getAsFile: () => new File([], "SheetsFolder"),
                },
                {
                    kind: "file",
                    webkitGetAsEntry: () => ({ isDirectory: false }),
                    getAsFile: () => png,
                },
                {
                    kind: "file",
                    webkitGetAsEntry: () => ({ isDirectory: false }),
                    getAsFile: () => pdf,
                },
            ],
        } as unknown as DataTransfer;

        const dropResult = filterImageFilesFromDrop(fakeTransfer);
        expect(dropResult.files).toHaveLength(1);
        expect(dropResult.files[0]?.name).toBe("sheet-01.png");
        expect(dropResult.rejectedFolderCount).toBe(1);
        expect(dropResult.rejectedNonImageCount).toBe(1);
    });
});

