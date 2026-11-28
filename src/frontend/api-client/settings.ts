import { api } from "./client";
import type { SettingsView } from "@shared/api-types";
import type { SettingsPatch } from "@shared/schemas/settings";
export const getSettings = () => api<SettingsView>("/api/settings");
export const updateSettings = (patch: SettingsPatch) => api<SettingsView>("/api/settings", {method: "PATCH", body: JSON.stringify(patch)});
