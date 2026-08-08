/** Icônes de navigation — signifiers IHM (icône + texte). */
export function NavIcon({
  name,
}: {
  name: "home" | "chat" | "docs" | "check" | "school" | "user";
}) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "home":
      return (
        <svg {...common}>
          <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5z" />
        </svg>
      );
    case "chat":
      return (
        <svg {...common}>
          <path d="M5 19 6.5 15A7 7 0 1 1 12 19H5z" />
        </svg>
      );
    case "docs":
      return (
        <svg {...common}>
          <path d="M8 3h6l4 4v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
          <path d="M14 3v4h4M9 12h6M9 16h6" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="M9 11.5 11 13.5 15.5 9" />
          <rect x="4" y="4" width="16" height="16" rx="3" />
        </svg>
      );
    case "school":
      return (
        <svg {...common}>
          <path d="M3 10 12 5l9 5-9 5-9-5z" />
          <path d="M7 12.5v4.2L12 19l5-2.3v-4.2" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.2" />
          <path d="M5 19c1.8-3.2 4-4.8 7-4.8S17.2 15.8 19 19" />
        </svg>
      );
    default: {
      const _exhaustive: never = name;
      return _exhaustive;
    }
  }
}
