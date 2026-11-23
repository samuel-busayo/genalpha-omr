import { supabase } from "@/lib/supabase";

const LOGO_BUCKET = "institutional-assets";
const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "image/svg+xml": "svg",
    "image/gif": "gif",
};

function hasConfiguredSupabaseStorage(): boolean {
    const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
    const rawKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    if (!rawUrl || !rawKey) return false;
    if (rawUrl.includes("placeholder.supabase.co")) return false;
    if (rawKey === "placeholder-key") return false;
    return rawUrl.startsWith("https://") || rawUrl.startsWith("http://");
}

function resolveImageMimeType(file: File): { mimeType: string; ext: string } | null {
    const rawMime = (file.type || "").toLowerCase().trim();
    if (ALLOWED_IMAGE_MIME_TYPES[rawMime]) {
        return { mimeType: rawMime === "image/jpg" ? "image/jpeg" : rawMime, ext: ALLOWED_IMAGE_MIME_TYPES[rawMime] };
    }

    const ext = (file.name.split(".").pop() || "").toLowerCase().trim();
    if (ext === "png") return { mimeType: "image/png", ext: "png" };
    if (ext === "jpg" || ext === "jpeg") return { mimeType: "image/jpeg", ext: "jpg" };
    if (ext === "webp") return { mimeType: "image/webp", ext: "webp" };
    if (ext === "svg") return { mimeType: "image/svg+xml", ext: "svg" };
    if (ext === "gif") return { mimeType: "image/gif", ext: "gif" };
    return null;
}

/**
 * Uploads an institutional logo reliably across Vercel serverless production and local dev.
 *
 * 1. Validates MIME type and 2MB size limit.
 * 2. When Supabase Storage is configured, uploads to the public `institutional-assets` bucket
 *    (auto-creating the bucket if it does not yet exist).
 * 3. If Supabase Storage is unavailable or returns an error (e.g., missing env vars, bucket policy,
 *    or storage service error), falls back seamlessly to an embedded base64 Data URI rather than
 *    writing to Vercel's read-only filesystem (`EROFS`).
 */
export async function uploadInstitutionalLogo(
    file: File,
    ownerPrefix: string
): Promise<{ ok: true; url: string; storage: "supabase" | "data-uri" } | { ok: false; error: string }> {
    if (!file || typeof file.arrayBuffer !== "function") {
        return { ok: false, error: "Please select a valid image file to upload." };
    }

    const resolved = resolveImageMimeType(file);
    if (!resolved) {
        return {
            ok: false,
            error: "Unsupported file format. Please upload a PNG, JPG, WEBP, or SVG image.",
        };
    }

    if (file.size <= 0) {
        return { ok: false, error: "The selected logo file is empty." };
    }

    if (file.size > MAX_LOGO_SIZE_BYTES) {
        return { ok: false, error: "Logo size cannot exceed 2MB. Please compress or resize your image." };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (hasConfiguredSupabaseStorage()) {
        const cleanPrefix = ownerPrefix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "school";
        const objectPath = `logos/${cleanPrefix}-${Date.now()}.${resolved.ext}`;

        try {
            let uploadRes = await supabase.storage
                .from(LOGO_BUCKET)
                .upload(objectPath, buffer, {
                    contentType: resolved.mimeType,
                    cacheControl: "3600",
                    upsert: true,
                });

            if (uploadRes.error && /bucket.*not.*found|not found/i.test(uploadRes.error.message || "")) {
                const createRes = await supabase.storage.createBucket(LOGO_BUCKET, {
                    public: true,
                    fileSizeLimit: MAX_LOGO_SIZE_BYTES,
                });
                if (!createRes.error || /already exists/i.test(createRes.error.message || "")) {
                    uploadRes = await supabase.storage
                        .from(LOGO_BUCKET)
                        .upload(objectPath, buffer, {
                            contentType: resolved.mimeType,
                            cacheControl: "3600",
                            upsert: true,
                        });
                }
            }

            if (!uploadRes.error) {
                const {
                    data: { publicUrl },
                } = supabase.storage.from(LOGO_BUCKET).getPublicUrl(objectPath);
                if (publicUrl) {
                    return { ok: true, url: publicUrl, storage: "supabase" };
                }
            } else {
                console.warn(
                    "[LogoStorage] Supabase Storage upload failed, falling back to inline data URI:",
                    uploadRes.error.message
                );
            }
        } catch (err) {
            console.warn(
                "[LogoStorage] Unexpected Supabase Storage error, falling back to inline data URI:",
                err
            );
        }
    }

    const dataUri = `data:${resolved.mimeType};base64,${buffer.toString("base64")}`;
    return { ok: true, url: dataUri, storage: "data-uri" };
}

