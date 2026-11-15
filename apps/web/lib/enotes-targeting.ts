/**
 * Shared arm-targeting utilities for E-Notes.
 * An empty `targetArmIds` array means the resource applies to all arms of the class.
 */

export interface ArmOption {
    id: string;
    name: string;
}

export function normalizeArmIds(rawArmIds: unknown): string[] {
    if (!Array.isArray(rawArmIds)) return [];
    const cleaned = rawArmIds
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean);
    return Array.from(new Set(cleaned));
}

export function isNoteVisibleToArm(
    targetArmIds: string[] | null | undefined,
    armId?: string | null
): boolean {
    if (!targetArmIds || targetArmIds.length === 0) return true;
    if (!armId) return false;
    return targetArmIds.includes(armId);
}

export function resolveNoteArmNames(
    targetArmIds: string[] | null | undefined,
    classArms: ArmOption[] = []
): string[] {
    if (!targetArmIds || targetArmIds.length === 0) return [];
    const byId = new Map(classArms.map((a) => [a.id, a.name]));
    return targetArmIds.map((id) => byId.get(id)).filter((name): name is string => Boolean(name));
}

