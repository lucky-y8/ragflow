import dayjs from "dayjs";

export type ExpiryPreset = "7d" | "30d" | "permanent" | "custom";
export const ExpiryPresets: ExpiryPreset[] = ["7d", "30d", "permanent", "custom"];

export function localExpiry(value: string | null): string {
  return value ? dayjs(value).format("YYYY-MM-DDTHH:mm") : "";
}

// Compute relative deadlines on submission, preserving an untouched stored timestamp exactly.
// 提交时计算相对有效期，未修改的已有时间戳保持原值。
export function resolveExpiry(
  preset: ExpiryPreset,
  custom: string,
  original: string | null,
  now: Date = new Date(),
): string | null {
  if (preset === "permanent") return null;
  if (preset === "7d" || preset === "30d") {
    return new Date(now.getTime() + (preset === "7d" ? 7 : 30) * 86400000).toISOString();
  }
  if (original && custom === localExpiry(original)) return original;
  const parsed = dayjs(custom);
  if (!custom || !parsed.isValid() || parsed.valueOf() <= now.getTime()) {
    throw new Error("Expiration must be a valid future date");
  }
  return parsed.toISOString();
}
