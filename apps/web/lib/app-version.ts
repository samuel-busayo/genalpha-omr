import omrAppPackage from "../../omr-app/package.json";

export const CURRENT_OMR_APP_VERSION = String(
  omrAppPackage.version || "0.1.8"
).trim();

