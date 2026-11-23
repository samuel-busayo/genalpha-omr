/**
 * Converts low-level Prisma / database errors into clean, human-readable
 * error messages safe to show directly in portal UI banners and toasts.
 * Never exposes raw `Invalid \`prisma.*\` invocation` stack messages to users.
 */
export function formatServerError(
    error: unknown,
    fallback = "Something went wrong. Please try again."
): string {
    if (!error) return fallback;

    const err = error as {
        code?: string;
        name?: string;
        message?: string;
        meta?: { target?: string[] | string; field_name?: string; cause?: string };
    };

    const rawMessage = typeof err.message === "string" ? err.message.trim() : "";
    const code = typeof err.code === "string" ? err.code : "";

    // 1. Unique constraint violation (Prisma P2002)
    if (
        code === "P2002" ||
        /Unique constraint failed/i.test(rawMessage)
    ) {
        const metaTarget = Array.isArray(err.meta?.target)
            ? err.meta.target.join(",")
            : String(err.meta?.target || "");
        const fieldMatch = rawMessage.match(/fields:\s*\(([^)]+)\)/i);
        const fieldsText = `${metaTarget} ${fieldMatch?.[1] || ""}`.toLowerCase();

        if (fieldsText.includes("email")) {
            return "This email address is already registered to another user. Please use a different email address.";
        }
        if (fieldsText.includes("examinercode")) {
            return "This Examiner Code is already assigned to another examiner. Please choose a different code.";
        }
        if (fieldsText.includes("admissionnumber") || fieldsText.includes("studentidentifier")) {
            return "A candidate with this Admission / Exam ID already exists. Please use a unique ID.";
        }
        if (fieldsText.includes("examcode")) {
            return "An OMR exam with this Exam Code already exists. Please enter a unique Exam Code.";
        }
        if (fieldsText.includes("subdomain")) {
            return "This portal subdomain is already taken by another institution. Please choose another subdomain.";
        }
        if (fieldsText.includes("barcode")) {
            return "This OMR sheet barcode already exists. Please refresh and try again.";
        }
        if (fieldsText.includes("name")) {
            return "A record with this name already exists. Please use a different name.";
        }
        return "A record with these details already exists. Please check for duplicate values and try again.";
    }

    // 2. Foreign key constraint violation (Prisma P2003)
    if (code === "P2003" || /Foreign key constraint failed/i.test(rawMessage)) {
        return "This action could not be completed because a related record is missing or still referenced.";
    }

    // 3. Record not found (Prisma P2025)
    if (code === "P2025" || /Record to .* does not exist/i.test(rawMessage)) {
        return "The requested record could not be found or has already been removed.";
    }

    // 4. Connection / timeout errors (Prisma P1001, P1002, P1008, P1017, P2024, P2028)
    if (
        ["P1001", "P1002", "P1008", "P1017", "P2024"].includes(code) ||
        /Can't reach database server|Timed out fetching a new connection|Server has closed the connection/i.test(
            rawMessage
        )
    ) {
        return "Unable to reach the database server right now. Please try again in a moment.";
    }

    if (
        code === "P2028" ||
        /Transaction API error|Transaction not found|expired transaction/i.test(rawMessage)
    ) {
        return "The operation timed out while saving changes. Please try again.";
    }

    // 5. Missing table / schema drift (Prisma P2021, P2022)
    if (code === "P2021" || code === "P2022") {
        return "Database schema mismatch detected. Please contact platform support.";
    }

    // 6. Suppress any remaining raw Prisma / SQL / stack internals
    if (
        !rawMessage ||
        /Invalid `prisma\.|PrismaClient|ConnectorError|QueryError|ECONNREFUSED|ENOTFOUND|stack trace/i.test(
            rawMessage
        ) ||
        rawMessage.includes("\n") && rawMessage.length > 220
    ) {
        return fallback;
    }

    return rawMessage;
}

