import { api } from "./client";
import type { Inbox } from "@shared/api-types";
export const getNotifications = () => api<Inbox>("/api/notifications");
export const markNotificationsSeen = () => api<void>("/api/notifications/seen", {method: "POST"});
