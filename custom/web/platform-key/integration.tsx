import { KeyRound } from "lucide-react";
import type { TFunction } from "i18next";
import "./translations";

export const PlatformKeyPath = "/admin/platform-key";
export const PlatformKeyRoute = { path: PlatformKeyPath, Component: () => import("./index") };

export function platformKeyNavigation(t: TFunction) {
  return {
    path: PlatformKeyPath,
    name: t("platformKey:title"),
    icon: <KeyRound className="size-[1em]" />,
  };
}
