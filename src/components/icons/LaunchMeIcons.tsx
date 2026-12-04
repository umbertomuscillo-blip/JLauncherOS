import React, { useId } from "react";

export interface AppSquircleIconProps {
  name: string;
  category?: string;
  size?: number;
  appearance?: 'light' | 'dark' | 'tinted' | 'clear_colored' | 'chrome';
  tintColorHex?: string;
}

function resolveGlyphPalette(lower: string, category: string): { bg: [string, string]; accent: string; rgb: string } {
  if (lower.includes("spotify")) return { bg: ["#16221b", "#090f0c"], accent: "#1ED760", rgb: "30, 215, 96" };
  if (lower.includes("music")) return { bg: ["#fb5c74", "#fa233b"], accent: "#FF375F", rgb: "250, 35, 59" };
  if (lower.includes("finder")) return { bg: ["#68c8ff", "#1c7ef2"], accent: "#38BDF8", rgb: "56, 189, 248" };
  if (lower.includes("safari")) return { bg: ["#38b6ff", "#0066ee"], accent: "#0A84FF", rgb: "10, 132, 255" };
  if (lower.includes("mail")) return { bg: ["#56ccf2", "#007aff"], accent: "#38BDF8", rgb: "56, 189, 248" };
  if (lower.includes("calendar")) return { bg: ["#f8fafc", "#e2e8f0"], accent: "#FF3B30", rgb: "255, 59, 48" };
  if (lower.includes("notes")) return { bg: ["#ffffff", "#f1f5f9"], accent: "#FFCC00", rgb: "255, 204, 0" };
  if (lower.includes("reminders")) return { bg: ["#f8fafc", "#e5e7eb"], accent: "#0A84FF", rgb: "10, 132, 255" };
  if (lower.includes("messages") || lower.includes("whatsapp")) return { bg: ["#52e575", "#25b946"], accent: "#30D158", rgb: "48, 209, 88" };
  if (lower.includes("facetime")) return { bg: ["#52e575", "#1fb141"], accent: "#30D158", rgb: "48, 209, 88" };
  if (lower.includes("photos")) return { bg: ["#ffffff", "#f3f4f6"], accent: "#FF9F0A", rgb: "255, 159, 10" };
  if (lower.includes("xcode")) return { bg: ["#38bdf8", "#0284c7"], accent: "#38BDF8", rgb: "56, 189, 248" };
  if (lower.includes("code") || lower.includes("vscode") || lower.includes("cursor")) return { bg: ["#1f2430", "#11141b"], accent: "#24ADF3", rgb: "36, 173, 243" };
  if (lower.includes("terminal") || lower.includes("iterm") || lower.includes("warp")) return { bg: ["#1c1e26", "#0b0c10"], accent: "#30D158", rgb: "48, 209, 88" };
  if (lower.includes("figma")) return { bg: ["#24242b", "#141418"], accent: "#A259FF", rgb: "162, 89, 255" };
  if (lower.includes("notion")) return { bg: ["#ffffff", "#f4f4f5"], accent: "#ffffff", rgb: "226, 232, 240" };
  if (lower.includes("discord")) return { bg: ["#6875f5", "#4c56d8"], accent: "#7289DA", rgb: "114, 137, 218" };
  if (lower.includes("slack")) return { bg: ["#4a154b", "#2e0c2f"], accent: "#E01E5A", rgb: "224, 30, 90" };
  if (lower.includes("app store")) return { bg: ["#34aadc", "#007aff"], accent: "#0A84FF", rgb: "10, 132, 255" };
  if (lower.includes("weather")) return { bg: ["#38bdf8", "#0369a1"], accent: "#FACC15", rgb: "56, 189, 248" };
  if (lower.includes("calculator")) return { bg: ["#2c2c30", "#17171a"], accent: "#FF9F0A", rgb: "255, 159, 10" };
  if (lower.includes("podcasts")) return { bg: ["#c084fc", "#7e22ce"], accent: "#A855F7", rgb: "168, 85, 247" };
  if (lower.includes("system settings") || lower.includes("settings")) return { bg: ["#94a3b8", "#475569"], accent: "#94A3B8", rgb: "148, 163, 184" };
  if (lower.includes("chrome")) return { bg: ["#ffffff", "#f1f5f9"], accent: "#4285F4", rgb: "66, 133, 244" };
  if (lower.includes("arc")) return { bg: ["#f43f5e", "#6366f1"], accent: "#F43F5E", rgb: "244, 63, 94" };
  if (lower.includes("firefox")) return { bg: ["#f97316", "#9333ea"], accent: "#F97316", rgb: "249, 115, 22" };
  if (lower.includes("activity")) return { bg: ["#1f2937", "#090d16"], accent: "#34D399", rgb: "52, 211, 153" };
  if (category === "development") return { bg: ["#0A84FF", "#0040DD"], accent: "#38BDF8", rgb: "56, 189, 248" };
  if (category === "media") return { bg: ["#FF9F0A", "#FF3B30"], accent: "#FF9F0A", rgb: "255, 159, 10" };
  if (category === "games") return { bg: ["#8B5CF6", "#4F46E5"], accent: "#A78BFA", rgb: "139, 92, 246" };
  return { bg: ["#32ADE6", "#0A84FF"], accent: "#38BDF8", rgb: "50, 173, 230" };
}

/**
 * Renders an authentic macOS squircle icon with bespoke vector artwork
 * supporting the 4 System Icon Appearances (Light/Default, Dark, Tinted, Clear Liquid Glass).
 */
export const MacAppSquircleIcon: React.FC<AppSquircleIconProps> = ({
  name,
  category = "productivity",
  size = 60,
  appearance = "light",
  tintColorHex = "#38bdf8",
}) => {
  const uid = useId().replace(/:/g, "");
  const lower = name.toLowerCase();
  const r = 14.4;
  const palette = resolveGlyphPalette(lower, category);
  const isDarkSurface = appearance === "dark" || appearance === "tinted" || appearance === "chrome";
  const isClear = appearance === "clear_colored";
  const isChrome = appearance === "chrome";

  const accentHex = appearance === "tinted" ? tintColorHex : isChrome ? "#e2e8f0" : palette.accent;
  const todayDay = new Date().getDate();

  const wrapAppearance = (glyph: React.ReactNode, customLightSurface?: string) => {
    const surfaceBg =
      isChrome
        ? "radial-gradient(circle at 28% 20%, #1c222d 0%, #050608 58%, #000000 100%)"
        : appearance === "dark"
        ? "linear-gradient(180deg, #252832 0%, #111319 100%)"
        : appearance === "tinted"
        ? `linear-gradient(165deg, color-mix(in srgb, ${tintColorHex} 24%, #181b24) 0%, #0b0d13 100%)`
        : isClear
        ? `radial-gradient(circle at 28% 22%, rgba(255,255,255,0.42) 0%, rgba(${palette.rgb}, 0.28) 52%, rgba(${palette.rgb}, 0.45) 100%)`
        : customLightSurface ?? `linear-gradient(165deg, ${palette.bg[0]} 0%, ${palette.bg[1]} 100%)`;

    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: "22.5%",
          background: surfaceBg,
          backdropFilter: isClear ? "blur(18px) saturate(185%)" : undefined,
          WebkitBackdropFilter: isClear ? "blur(18px) saturate(185%)" : undefined,
          boxShadow: isChrome
            ? "inset 0 1px 1px rgba(255,255,255,0.38), inset 0 -1px 1px rgba(0,0,0,0.85), 0 10px 22px rgba(0,0,0,0.6)"
            : isClear
            ? "inset 0 1px 1px rgba(255,255,255,0.55), inset 0 -1px 1px rgba(0,0,0,0.22), 0 8px 20px rgba(0,0,0,0.34)"
            : isDarkSurface
            ? "inset 0 1px 0 rgba(255,255,255,0.16), 0 8px 20px rgba(0,0,0,0.45)"
            : "inset 0 1px 0 rgba(255,255,255,0.4), 0 8px 18px rgba(0,0,0,0.3)",
          border: isChrome
            ? "1px solid rgba(255,255,255,0.26)"
            : isClear
            ? "1px solid rgba(255,255,255,0.42)"
            : isDarkSurface
            ? "1px solid rgba(255,255,255,0.12)"
            : "0.5px solid rgba(255,255,255,0.25)",
        }}
        className="relative flex items-center justify-center overflow-hidden select-none shrink-0"
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          className="relative z-10 block"
          style={
            isChrome
              ? { filter: "grayscale(0.88) contrast(1.38) brightness(1.08) drop-shadow(0 1px 2px rgba(255,255,255,0.25))" }
              : undefined
          }
        >
          {glyph}
        </svg>
        {isClear && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[22.5%] opacity-50"
            style={{
              background:
                "linear-gradient(135deg, rgba(255,255,255,0.45) 0%, transparent 42%, rgba(255,255,255,0.12) 100%)",
            }}
          />
        )}
      </div>
    );
  };

  if (lower.includes("finder")) {
    return wrapAppearance(
      <>
        <path
          d="M0 0H34C30 16 28 32 32 45L26 45V64H0V0Z"
          fill={isDarkSurface || isClear ? "rgba(255,255,255,0.12)" : "#6BD3FF"}
        />
        <circle cx="20" cy="24" r="3" fill={isDarkSurface || isClear ? accentHex : "#111827"} />
        <circle cx="44" cy="24" r="3" fill={isDarkSurface || isClear ? accentHex : "#111827"} />
        <path d="M33 17C30 25 29 33 34 38H28" stroke={isDarkSurface || isClear ? accentHex : "#111827"} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M16 42C22 49 42 49 48 42" stroke={isDarkSurface || isClear ? accentHex : "#111827"} strokeWidth="3.2" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("spotify")) {
    return wrapAppearance(
      <>
        <circle cx="32" cy="32" r="22" fill={isDarkSurface ? accentHex : isClear ? "rgba(30,215,96,0.9)" : "#1ED760"} />
        <path d="M21 26.5C27.5 24.5 36.5 25 43 28.5" stroke="#0B0C0E" strokeWidth="3.6" strokeLinecap="round" />
        <path d="M23 32.5C28.5 31 35.5 31.5 40.5 34.2" stroke="#0B0C0E" strokeWidth="3.1" strokeLinecap="round" />
        <path d="M25 38.2C29.5 37 34.5 37.4 38.5 39.5" stroke="#0B0C0E" strokeWidth="2.6" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("music")) {
    return wrapAppearance(
      <path
        d="M25 43.5V21.5L46 17V39.5"
        stroke={isDarkSurface ? accentHex : "#FFFFFF"}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    );
  }

  if (lower.includes("safari")) {
    return wrapAppearance(
      <>
        <defs>
          <linearGradient id={`saf_${uid}`} x1="0" y1="8" x2="0" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={appearance === "tinted" ? tintColorHex : "#38B6FF"} />
            <stop offset="100%" stopColor={appearance === "tinted" ? "#0f172a" : "#0066EE"} />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="23"
          fill={isDarkSurface || isClear ? "rgba(10,132,255,0.22)" : `url(#saf_${uid})`}
          stroke={isDarkSurface || isClear ? accentHex : "none"}
          strokeWidth="2"
        />
        <circle cx="32" cy="32" r="19" stroke="rgba(255,255,255,0.45)" strokeWidth="1" strokeDasharray="2 3" />
        <polygon points="32,14 36,32 32,35 28,32" fill="#FF3B30" />
        <polygon points="32,50 36,32 32,29 28,32" fill="#FFFFFF" />
        <circle cx="32" cy="32" r="2.4" fill="#E5E5EA" />
      </>,
      "#FFFFFF",
    );
  }

  if (lower.includes("chrome")) {
    return wrapAppearance(
      <>
        <circle cx="32" cy="32" r="22" fill={appearance === "tinted" ? tintColorHex : "#EA4335"} />
        <path d="M32 32H54A22 22 0 0 1 21 51Z" fill={appearance === "tinted" ? tintColorHex : "#FBBC05"} fillOpacity={appearance === "tinted" ? 0.8 : 1} />
        <path d="M32 32L21 51A22 22 0 0 1 13 21Z" fill={appearance === "tinted" ? tintColorHex : "#34A853"} fillOpacity={appearance === "tinted" ? 0.65 : 1} />
        <circle cx="32" cy="32" r="10.5" fill="#FFFFFF" />
        <circle cx="32" cy="32" r="7.5" fill={appearance === "tinted" ? tintColorHex : "#1A73E8"} />
      </>,
      "#FFFFFF",
    );
  }

  if (lower.includes("firefox")) {
    return wrapAppearance(
      <>
        <circle cx="32" cy="34" r="16" fill={appearance === "tinted" ? tintColorHex : "#2563EB"} />
        <path
          d="M46 24C44 17 37 13 30 14C20 15 13 24 14 35C15 44 23 51 33 51C43 51 50 43 50 33C50 30 49 27 46 24Z"
          fill={appearance === "tinted" ? tintColorHex : "#FF7139"}
          fillOpacity="0.88"
        />
        <circle cx="33" cy="34" r="8.5" fill="#7C3AED" fillOpacity="0.8" />
        <path d="M23 22C29 19 37 20 42 25C37 22 31 23 27 28" stroke="#FACC15" strokeWidth="3.2" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("arc")) {
    return wrapAppearance(
      <>
        <defs>
          <linearGradient id={`arc_${uid}`} x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={appearance === "tinted" ? tintColorHex : "#FF5E7E"} />
            <stop offset="100%" stopColor={appearance === "tinted" ? tintColorHex : "#7C3AED"} />
          </linearGradient>
        </defs>
        <path d="M16 48L32 15L48 48" stroke={`url(#arc_${uid})`} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M22 38C26 34 38 34 42 38" stroke="#FACC15" strokeWidth="4" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("mail")) {
    return wrapAppearance(
      <>
        <rect
          x="12"
          y="18"
          width="40"
          height="28"
          rx="4"
          fill={isDarkSurface || isClear ? "rgba(255,255,255,0.16)" : "#FFFFFF"}
          stroke={isDarkSurface ? accentHex : "rgba(255,255,255,0.85)"}
          strokeWidth="1.5"
        />
        <path
          d="M14 20L32 34L50 20"
          stroke={isDarkSurface || isClear ? accentHex : "#0A84FF"}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>,
    );
  }

  if (lower.includes("calendar")) {
    return wrapAppearance(
      <>
        <path
          d="M0 14C0 6.268 6.268 0 14 0H50C57.732 0 64 6.268 64 14V19H0V14Z"
          fill={isDarkSurface ? "rgba(255,59,48,0.28)" : "#FF3B30"}
        />
        <text
          x="32"
          y="48"
          textAnchor="middle"
          fill={isDarkSurface || isClear ? "#FFFFFF" : "#111827"}
          fontSize="26"
          fontWeight="700"
          fontFamily="-apple-system, SF Pro Display, sans-serif"
        >
          {todayDay}
        </text>
      </>,
    );
  }

  if (lower.includes("photos")) {
    const colors = ["#FF3B30", "#FF9500", "#FFCC00", "#34C759", "#32ADE6", "#007AFF", "#AF52DE", "#FF2D55"];
    return wrapAppearance(
      <>
        {colors.map((c, idx) => (
          <ellipse
            key={c}
            cx="32"
            cy="19"
            rx="5.4"
            ry="10.5"
            fill={appearance === "tinted" ? tintColorHex : c}
            fillOpacity={isDarkSurface || isClear ? 0.88 : 0.92}
            transform={`rotate(${idx * 45} 32 32)`}
          />
        ))}
        <circle cx="32" cy="32" r="3.5" fill={isDarkSurface ? "#111319" : "#FFFFFF"} />
      </>,
    );
  }

  if (lower.includes("xcode")) {
    return wrapAppearance(
      <>
        <rect x="13" y="13" width="38" height="38" rx="9" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" strokeDasharray="3 2.5" />
        <path d="M21 44L41 24" stroke="#FFFFFF" strokeWidth="4.8" strokeLinecap="round" />
        <path d="M35 16L48 29L43.5 33.5L30.5 20.5Z" fill={isDarkSurface ? accentHex : "#F8FAFC"} />
      </>,
    );
  }

  if (lower.includes("code") || lower.includes("vscode") || lower.includes("cursor")) {
    return wrapAppearance(
      <>
        <defs>
          <linearGradient id={`vs_${uid}`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={appearance === "tinted" ? tintColorHex : "#38BDF8"} />
            <stop offset="100%" stopColor={appearance === "tinted" ? tintColorHex : "#0284C7"} />
          </linearGradient>
        </defs>
        <path
          d="M44 13L23 32L15 25L11 27.5V36.5L15 39L23 32L44 51L52 47V17L44 13Z"
          fill={`url(#vs_${uid})`}
        />
      </>,
    );
  }

  if (lower.includes("terminal") || lower.includes("iterm") || lower.includes("warp")) {
    return wrapAppearance(
      <>
        <path d="M17 22L27 30L17 38" stroke={isDarkSurface || isClear ? accentHex : "#30D158"} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="30" y1="39" x2="45" y2="39" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("figma") || lower.includes("sketch") || lower.includes("design")) {
    return wrapAppearance(
      <>
        <rect x="21" y="13" width="11" height="12" rx="5.5" fill={appearance === "tinted" ? tintColorHex : "#F24E1E"} />
        <rect x="32" y="13" width="11" height="12" rx="5.5" fill={appearance === "tinted" ? tintColorHex : "#FF7262"} />
        <rect x="21" y="25" width="11" height="12" rx="5.5" fill={appearance === "tinted" ? tintColorHex : "#A259FF"} />
        <circle cx="37.5" cy="31" r="5.5" fill={appearance === "tinted" ? tintColorHex : "#1ABCFE"} />
        <path d="M21 42.5C21 39.5 23.5 37 26.5 37H32V42.5C32 45.5 29.5 48 26.5 48C23.5 48 21 45.5 21 42.5Z" fill={appearance === "tinted" ? tintColorHex : "#0ACF83"} />
      </>,
    );
  }

  if (lower.includes("whatsapp") || lower.includes("messages") || lower.includes("facetime")) {
    return wrapAppearance(
      <path
        d="M32 15C21.5 15 13 22.1 13 30.8C13 35.1 15.1 39 18.6 41.8L16.5 48.5L24.1 45.5C26.6 46.3 29.2 46.7 32 46.7C42.5 46.7 51 39.6 51 30.8C51 22.1 42.5 15 32 15Z"
        fill={isDarkSurface ? accentHex : "#FFFFFF"}
      />,
    );
  }

  if (lower.includes("slack") || lower.includes("discord")) {
    return wrapAppearance(
      <>
        <rect x="15" y="21" width="34" height="22" rx="11" fill={isDarkSurface ? accentHex : "#FFFFFF"} />
        <circle cx="25.5" cy="32" r="3.5" fill={isDarkSurface ? "#111319" : "#5865F2"} />
        <circle cx="38.5" cy="32" r="3.5" fill={isDarkSurface ? "#111319" : "#5865F2"} />
      </>,
    );
  }

  if (lower.includes("notion")) {
    return wrapAppearance(
      <>
        <rect x="15" y="15" width="34" height="34" rx="6" fill={isDarkSurface ? "rgba(255,255,255,0.08)" : "#FFFFFF"} stroke={isDarkSurface || isClear ? "#FFFFFF" : "#111827"} strokeWidth="2.5" />
        <path d="M24 41V23L38 41V23" stroke={isDarkSurface || isClear ? "#FFFFFF" : "#111827"} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </>,
    );
  }

  if (lower.includes("reminders")) {
    return wrapAppearance(
      <>
        <circle cx="17" cy="21" r="3.6" fill="#0A84FF" />
        <line x1="25" y1="21" x2="50" y2="21" stroke={isDarkSurface || isClear ? "rgba(255,255,255,0.45)" : "#CBD5E1"} strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="17" cy="32" r="3.6" fill="#FF3B30" />
        <line x1="25" y1="32" x2="50" y2="32" stroke={isDarkSurface || isClear ? "rgba(255,255,255,0.45)" : "#CBD5E1"} strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="17" cy="43" r="3.6" fill="#FF9500" />
        <line x1="25" y1="43" x2="50" y2="43" stroke={isDarkSurface || isClear ? "rgba(255,255,255,0.45)" : "#CBD5E1"} strokeWidth="2.8" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("notes")) {
    return wrapAppearance(
      <>
        <path d="M0 14C0 6.268 6.268 0 14 0H50C57.732 0 64 6.268 64 14V19H0V14Z" fill={isDarkSurface ? "rgba(255,204,0,0.28)" : "#FFCC00"} />
        <line x1="14" y1="30" x2="50" y2="30" stroke={isDarkSurface || isClear ? "rgba(255,255,255,0.45)" : "#CBD5E1"} strokeWidth="2.5" strokeLinecap="round" />
        <line x1="14" y1="40" x2="50" y2="40" stroke={isDarkSurface || isClear ? "rgba(255,255,255,0.45)" : "#CBD5E1"} strokeWidth="2.5" strokeLinecap="round" />
        <line x1="14" y1="50" x2="38" y2="50" stroke={isDarkSurface || isClear ? "rgba(255,255,255,0.45)" : "#CBD5E1"} strokeWidth="2.5" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("settings") || lower.includes("system")) {
    return wrapAppearance(
      <>
        <circle cx="32" cy="32" r="18" stroke={isDarkSurface || isClear ? "#E2E8F0" : "#F8FAFC"} strokeWidth="5" strokeDasharray="5 3" />
        <circle cx="32" cy="32" r="11" stroke="rgba(255,255,255,0.65)" strokeWidth="3" />
        <circle cx="32" cy="32" r="4.5" fill={isDarkSurface ? accentHex : "#E2E8F0"} />
      </>,
    );
  }

  if (lower.includes("weather")) {
    return wrapAppearance(
      <>
        <circle cx="38" cy="24" r="10" fill="#FACC15" />
        <path d="M22 44H42C46.4 44 50 40.4 50 36C50 31.8 46.8 28.4 42.7 28C41.2 22.8 36.4 19 30.7 19C23.7 19 18 24.7 18 31.7C18 38.5 20.5 44 22 44Z" fill="#FFFFFF" fillOpacity="0.95" />
      </>,
    );
  }

  if (lower.includes("calculator")) {
    return wrapAppearance(
      <>
        <rect x="14" y="14" width="36" height="11" rx="3" fill="rgba(255,255,255,0.16)" />
        <circle cx="20" cy="34" r="3.5" fill="rgba(255,255,255,0.6)" />
        <circle cx="32" cy="34" r="3.5" fill="rgba(255,255,255,0.6)" />
        <circle cx="44" cy="34" r="3.5" fill="#FF9F0A" />
        <circle cx="20" cy="45" r="3.5" fill="rgba(255,255,255,0.6)" />
        <circle cx="32" cy="45" r="3.5" fill="rgba(255,255,255,0.6)" />
        <rect x="40" y="41.5" width="8" height="7" rx="3.5" fill="#FF9F0A" />
      </>,
    );
  }

  if (lower.includes("clock")) {
    return wrapAppearance(
      <>
        <circle cx="32" cy="32" r="21" fill="#FFFFFF" fillOpacity={isDarkSurface || isClear ? 0.14 : 0.95} />
        <line x1="32" y1="32" x2="32" y2="20" stroke={isDarkSurface || isClear ? "#FFFFFF" : "#111827"} strokeWidth="2.6" strokeLinecap="round" />
        <line x1="32" y1="32" x2="41" y2="37" stroke={isDarkSurface || isClear ? "#FFFFFF" : "#111827"} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="34" x2="23" y2="24" stroke="#FF9500" strokeWidth="1.5" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("app store")) {
    return wrapAppearance(
      <path d="M32 16L20 46M32 16L44 46M22 39H42" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />,
    );
  }

  if (lower.includes("activity")) {
    return wrapAppearance(
      <path d="M12 34H22L27 20L34 44L40 30L44 34H52" stroke="#34D399" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />,
    );
  }

  if (lower.includes("podcasts")) {
    return wrapAppearance(
      <>
        <circle cx="32" cy="27" r="15" stroke="rgba(255,255,255,0.45)" strokeWidth="2.4" />
        <circle cx="32" cy="27" r="10" stroke="rgba(255,255,255,0.8)" strokeWidth="2.4" />
        <circle cx="32" cy="27" r="4.5" fill="#FFFFFF" />
        <rect x="28.5" y="34" width="7" height="15" rx="3.5" fill="#FFFFFF" />
      </>,
    );
  }

  if (lower === "tv" || lower.includes("apple tv")) {
    return wrapAppearance(
      <>
        <rect x="13" y="18" width="38" height="28" rx="6" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.8)" strokeWidth="2" />
        <text x="32" y="37" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800" fontFamily="-apple-system, sans-serif">
          tv
        </text>
      </>,
    );
  }

  if (lower.includes("freeform")) {
    return wrapAppearance(
      <>
        <circle cx="24" cy="36" r="10" fill="#FF9F0A" fillOpacity="0.9" />
        <rect x="24" y="16" width="22" height="20" rx="7" fill="#38BDF8" fillOpacity="0.9" />
        <path d="M18 32C22 25 27 39 32 30C36 22 41 36 46 28" stroke="#111827" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </>,
      "#FFFFFF",
    );
  }

  if (lower.includes("maps")) {
    return wrapAppearance(
      <>
        <rect x="0" y="0" width="64" height="64" rx={r} fill={isDarkSurface ? "#1c2433" : "#4ADE80"} fillOpacity={isDarkSurface ? 1 : 0.85} />
        <rect x="26" y="0" width="12" height="64" fill="#3B82F6" />
        <path d="M0 40L64 20" stroke="#FACC15" strokeWidth="8" />
        <circle cx="32" cy="32" r="11" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2.5" />
        <polygon points="32,24 37,37 32,34 27,37" fill="#FFFFFF" />
      </>,
    );
  }

  if (lower.includes("home")) {
    return wrapAppearance(
      <>
        <path d="M32 14L49 28V48H15V28L32 14Z" fill="rgba(255,159,10,0.28)" stroke="#FF9F0A" strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M32 23L42 31V44H22V31L32 23Z" fill="#FFCC00" />
      </>,
    );
  }

  if (lower.includes("github")) {
    return wrapAppearance(
      <>
        <circle cx="32" cy="33" r="16" fill="#FFFFFF" />
        <circle cx="24" cy="20" r="4.5" fill="#FFFFFF" />
        <circle cx="40" cy="20" r="4.5" fill="#FFFFFF" />
        <circle cx="26.5" cy="32" r="2.4" fill="#111827" />
        <circle cx="37.5" cy="32" r="2.4" fill="#111827" />
      </>,
    );
  }

  if (lower.includes("sublime")) {
    return wrapAppearance(
      <path
        d="M21 22L43 15V24L21 31V22ZM21 33L43 40V49L21 42V33Z"
        fill={appearance === "tinted" ? tintColorHex : "#FF9800"}
      />,
    );
  }

  if (lower.includes("steam")) {
    return wrapAppearance(
      <>
        <circle cx="38" cy="26" r="10" stroke="#FFFFFF" strokeWidth="3.5" />
        <circle cx="38" cy="26" r="4" fill="#FFFFFF" />
        <path d="M16 40L32 32" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
        <circle cx="22" cy="43" r="5" fill="#FFFFFF" />
      </>,
    );
  }

  if (lower.includes("quicktime")) {
    return wrapAppearance(
      <>
        <circle cx="32" cy="32" r="19" fill="none" stroke="#FFFFFF" strokeWidth="5.5" />
        <polygon points="28,24 41,32 28,40" fill="#38BDF8" />
      </>,
    );
  }

  if (lower.includes("voice")) {
    return wrapAppearance(
      <>
        <line x1="16" y1="32" x2="16" y2="32" stroke="#FF3B30" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="22" y1="24" x2="22" y2="40" stroke="#FF3B30" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="28" y1="16" x2="28" y2="48" stroke="#FF3B30" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="34" y1="22" x2="34" y2="42" stroke="#FF3B30" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="40" y1="18" x2="40" y2="46" stroke="#FF3B30" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="46" y1="27" x2="46" y2="37" stroke="#FF3B30" strokeWidth="3.5" strokeLinecap="round" />
      </>,
    );
  }

  if (lower.includes("chess")) {
    return wrapAppearance(
      <>
        <path
          d="M23 48H41L39 40H25L23 48ZM25 38L28 24L22 26L21 21L27 16C31 14 37 15 39 20C40 24 37 29 35 31L39 38H25Z"
          fill="#FFFFFF"
        />
      </>,
    );
  }

  if (lower.includes("font")) {
    return wrapAppearance(
      <text
        x="32"
        y="43"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="30"
        fontWeight="700"
        fontFamily="Georgia, serif"
      >
        Aa
      </text>,
    );
  }

  // Fallback category-tuned macOS Squircle
  return wrapAppearance(
    <>
      <rect
        x="17"
        y="17"
        width="30"
        height="30"
        rx="8"
        fill="rgba(255,255,255,0.2)"
        stroke="rgba(255,255,255,0.7)"
        strokeWidth="2"
      />
      <circle cx="32" cy="32" r="6" fill={isDarkSurface ? accentHex : "#FFFFFF"} />
      <rect width="64" height="64" rx={r} fill="none" />
    </>,
  );
};

/**
 * Bright Cyan macOS Finder Folder Icon matching IMG_0149.PNG
 */
export const CyanMacFolderIcon: React.FC<{ size?: number }> = ({ size = 56 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <defs>
      <linearGradient id="cyanFolderBack" x1="0" y1="10" x2="0" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#2797D8" />
        <stop offset="100%" stopColor="#1A75B8" />
      </linearGradient>
      <linearGradient id="cyanFolderFront" x1="0" y1="20" x2="0" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#69D2FF" />
        <stop offset="100%" stopColor="#26A9F2" />
      </linearGradient>
    </defs>
    <path
      d="M6 16C6 12.6863 8.68629 10 12 10H24.5C26.4 10 28.1 10.9 29.2 12.4L31.4 15.2C32.1 16.1 33.2 16.6 34.4 16.6H52C55.3137 16.6 58 19.2863 58 22.6V48C58 51.3137 55.3137 54 52 54H12C8.68629 54 6 51.3137 6 48V16Z"
      fill="url(#cyanFolderBack)"
    />
    <rect
      x="6"
      y="20"
      width="52"
      height="34"
      rx="6"
      fill="url(#cyanFolderFront)"
      stroke="rgba(255,255,255,0.35)"
      strokeWidth="1"
    />
  </svg>
);

/**
 * 3D Tactile Space Icons matching IMG_0149.PNG (Design Palette, Dev Laptop, Study Book)
 */
export const Space3DIcon: React.FC<{ type: string; size?: number }> = ({ type, size = 64 }) => {
  if (type.includes("palette") || type.toLowerCase().includes("design")) {
    return (
      <svg width={size} height={size} viewBox="0 0 72 72" fill="none">
        <defs>
          <linearGradient id="woodPal" x1="10" y1="10" x2="62" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5C384" />
            <stop offset="100%" stopColor="#C98845" />
          </linearGradient>
        </defs>
        <path
          d="M36 10C20.5 10 8 21.6 8 36C8 50.4 20.5 62 36 62C41.2 62 45 58.2 45 53.6C45 51.4 44.1 49.5 42.8 48C41.6 46.6 41 44.8 42.2 43.2C43.3 41.7 45.2 41 47.4 41H52C59.7 41 64 35.4 64 28.5C64 17.8 51.5 10 36 10Z"
          fill="url(#woodPal)"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="1.5"
        />
        <circle cx="22" cy="28" r="5" fill="#FF3B30" />
        <circle cx="33" cy="21" r="5" fill="#FFCC00" />
        <circle cx="46" cy="24" r="5" fill="#0A84FF" />
        <circle cx="21" cy="41" r="5" fill="#30D158" />
        <circle cx="34" cy="49" r="4.5" fill="#18191D" />
      </svg>
    );
  }

  if (type.includes("book") || type.toLowerCase().includes("study")) {
    return (
      <svg width={size} height={size} viewBox="0 0 72 72" fill="none">
        <defs>
          <linearGradient id="bookGrad" x1="14" y1="10" x2="58" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF7A2F" />
            <stop offset="100%" stopColor="#D9381E" />
          </linearGradient>
        </defs>
        <rect x="16" y="10" width="42" height="52" rx="6" fill="url(#bookGrad)" />
        <rect x="16" y="10" width="8" height="52" rx="3" fill="rgba(0,0,0,0.28)" />
        <rect x="20" y="54" width="36" height="5" rx="2.5" fill="#F5F5F7" />
        <rect x="29" y="20" width="20" height="8" rx="2" fill="rgba(255,255,255,0.25)" />
      </svg>
    );
  }

  // Dev Laptop 3D Icon
  return (
    <svg width={size} height={size} viewBox="0 0 72 72" fill="none">
      <defs>
        <linearGradient id="screenGrad" x1="14" y1="14" x2="58" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#252836" />
          <stop offset="100%" stopColor="#11131A" />
        </linearGradient>
      </defs>
      <rect x="14" y="14" width="44" height="30" rx="4" fill="url(#screenGrad)" stroke="#8E8E93" strokeWidth="2" />
      <path d="M26 25L21 29L26 33" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M46 25L51 29L46 33" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="38" y1="23" x2="34" y2="35" stroke="#FF9F0A" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M8 45H64L59 53H13L8 45Z" fill="#C7C7CC" />
      <rect x="30" y="45" width="12" height="2" rx="1" fill="#636366" />
    </svg>
  );
};

/**
 * Weather Moon & Stars Icon (IMG_0141.jpg) and Sun Cloud Icon (IMG_0139.PNG)
 */
export const WeatherArtworkIcon: React.FC<{ isNight?: boolean; size?: number }> = ({
  isNight = true,
  size = 38,
}) => {
  if (isNight) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <path
          d="M31.5 29.8C24.6 29.8 19 24.2 19 17.3C19 14.3 20.1 11.5 21.9 9.4C14.8 10.6 9.5 16.7 9.5 24.1C9.5 32.4 16.2 39.1 24.5 39.1C31.2 39.1 36.9 34.7 38.8 28.6C36.6 29.4 34.1 29.8 31.5 29.8Z"
          fill="#FFD60A"
        />
        <circle cx="36" cy="14" r="1.8" fill="#FFFFFF" />
        <circle cx="41" cy="21" r="1.3" fill="rgba(255,255,255,0.75)" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <circle cx="20" cy="20" r="9" fill="#FFD60A" />
      <path
        d="M18 35H35C38.9 35 42 31.9 42 28C42 24.4 39.3 21.4 35.8 21.1C34.5 16.5 30.3 13 25.2 13C19.1 13 14.2 17.9 14.2 24C14.2 24.4 14.2 24.8 14.3 25.2C11.3 26.1 9.2 28.8 9.2 32C9.2 33.7 13.1 35 18 35Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
    </svg>
  );
};
