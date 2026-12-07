/** Coarse device descriptors from the User-Agent. Only categories are stored, never the UA string. */
export function describeDevice(ua: string, viewportWidth?: number) {
  const u = ua.toLowerCase();
  const osFamily = /android/.test(u) ? "Android" : /iphone|ipad|ipod/.test(u) ? "iOS" : /mac os x|macintosh/.test(u) ? "macOS"
    : /windows/.test(u) ? "Windows" : /cros/.test(u) ? "ChromeOS" : /linux/.test(u) ? "Linux" : "Other";
  const browserFamily = /edg\//.test(u) ? "Edge" : /opr\/|opera/.test(u) ? "Opera" : /samsungbrowser/.test(u) ? "Samsung Internet"
    : /firefox|fxios/.test(u) ? "Firefox" : /chrome|crios/.test(u) ? "Chrome" : /safari/.test(u) ? "Safari" : "Other";
  const tablet = /ipad|tablet/.test(u) || (/android/.test(u) && !/mobile/.test(u));
  const mobile = !tablet && /mobi|iphone|android/.test(u);
  const deviceCategory = tablet ? "tablet" : mobile ? "mobile" : "desktop";
  const viewportCategory = viewportWidth === undefined ? null
    : viewportWidth < 400 ? "xs(<400)" : viewportWidth < 640 ? "sm(400-639)" : viewportWidth < 1024 ? "md(640-1023)" : viewportWidth < 1440 ? "lg(1024-1439)" : "xl(1440+)";
  return { osFamily, browserFamily, deviceCategory, viewportCategory };
}

/** Broad UTC-offset bucket (whole hours) instead of a named timezone. */
export function utcOffsetBucket(offsetMinutes?: number): string | null {
  if (offsetMinutes === undefined || !Number.isFinite(offsetMinutes) || Math.abs(offsetMinutes) > 14 * 60) return null;
  const h = Math.round(-offsetMinutes / 60);
  return `UTC${h >= 0 ? "+" : ""}${h}`;
}

/** Sanitise a recruitment source code from the URL to the allow-listed set. */
export function sanitiseSource(raw: string | null | undefined, allowed: string[]): string {
  const v = (raw ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
  return allowed.includes(v) ? v : "direct";
}
export function sanitiseCampaign(raw: string | null | undefined): string | null {
  const v = (raw ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
  return v || null;
}
