import { sha256Hex } from "./crypto";

export type ClickRow = {
  code: string;
  at: number;
  ip_hash: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  device: string | null;
  browser: string | null;
  os: string | null;
  referer: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
};

// portado de apps/web/src/app/utils/analyticsCollector.ts (mesmos valores)
const parseUserAgent = (userAgent: string) => {
  const ua = userAgent.toLowerCase();
  const isMobile = /mobile|android|iphone|ipad|phone|blackberry|opera mini|windows phone/i.test(userAgent);
  const isTablet = /ipad|tablet|kindle|silk|gt-p|sm-t|nexus 7|nexus 9|nexus 10/i.test(userAgent);
  const device = isTablet ? "tablet" : isMobile ? "mobile" : "desktop";

  const browser = ua.includes("firefox")
    ? "Firefox"
    : ua.includes("chrome") && !ua.includes("edg")
      ? "Chrome"
      : ua.includes("safari") && !ua.includes("chrome")
        ? "Safari"
        : ua.includes("edg")
          ? "Edge"
          : ua.includes("opera")
            ? "Opera"
            : "Unknown";

  const os = ua.includes("windows")
    ? "Windows"
    : ua.includes("mac os")
      ? "macOS"
      : ua.includes("linux")
        ? "Linux"
        : ua.includes("android")
          ? "Android"
          : ua.includes("ios") || ua.includes("iphone") || ua.includes("ipad")
            ? "iOS"
            : "Unknown";

  return { device, browser, os };
};

const processReferer = (referer: string | null) => {
  if (!referer) return "Direct";
  try {
    const h = new URL(referer).hostname.toLowerCase();
    const known: [string[], string][] = [
      [["facebook.com", "fb.com"], "Facebook"],
      [["twitter.com", "t.co"], "Twitter"],
      [["instagram.com"], "Instagram"],
      [["linkedin.com"], "LinkedIn"],
      [["youtube.com", "youtu.be"], "YouTube"],
      [["tiktok.com"], "TikTok"],
      [["pinterest.com"], "Pinterest"],
      [["reddit.com"], "Reddit"],
      [["google.com"], "Google Search"],
      [["bing.com"], "Bing Search"],
      [["yahoo.com"], "Yahoo Search"],
      [["duckduckgo.com"], "DuckDuckGo"],
      [["whatsapp.com", "wa.me"], "WhatsApp"],
      [["telegram.org", "t.me"], "Telegram"],
      [["discord.com"], "Discord"],
      [["mail.google.com"], "Gmail"],
      [["outlook.com", "hotmail.com"], "Outlook"],
    ];
    return known.find(([hosts]) => hosts.some((x) => h.includes(x)))?.[1] ?? h;
  } catch {
    return "Unknown";
  }
};

const utm = (url: string | null, key: string) => {
  try {
    return new URL(url!).searchParams.get(key) || null;
  } catch {
    return null;
  }
};

export const clickInfo = async (req: Request, salt: string): Promise<Omit<ClickRow, "code" | "at">> => {
  const ip = req.headers.get("cf-connecting-ip");
  const ua = req.headers.get("user-agent");
  const referer = req.headers.get("referer");
  const cf = req.cf as { country?: string; region?: string; city?: string } | undefined;
  // utm na própria url curta vale mais que no referer
  const param = (k: string) => utm(req.url, k) ?? utm(referer, k);
  return {
    ip_hash: ip ? await sha256Hex(ip + salt) : null,
    country: cf?.country ?? null,
    region: cf?.region ?? null,
    city: cf?.city ?? null,
    ...(ua ? parseUserAgent(ua) : { device: null, browser: null, os: null }),
    referer: processReferer(referer),
    utm_source: param("utm_source"),
    utm_medium: param("utm_medium"),
    utm_campaign: param("utm_campaign"),
  };
};
