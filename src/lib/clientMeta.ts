/** Métadonnées appareil / fuseau envoyées au serveur (suivi mentor). */

export type ClientMeta = {
  deviceType: "mobile" | "desktop" | "tablet";
  timezone?: string;
  userAgent?: string;
};

export function collectClientMeta(): ClientMeta {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const tablet =
    /iPad|Tablet/i.test(ua) ||
    (typeof navigator !== "undefined" &&
      navigator.maxTouchPoints > 1 &&
      /Macintosh/i.test(ua));
  const mobile = /Mobi|Android|iPhone|iPod/i.test(ua);
  let deviceType: ClientMeta["deviceType"] = "desktop";
  if (tablet) deviceType = "tablet";
  else if (mobile) deviceType = "mobile";

  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone = undefined;
  }

  return {
    deviceType,
    timezone,
    userAgent: ua.slice(0, 240) || undefined,
  };
}
