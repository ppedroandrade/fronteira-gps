/** Ícones SVG inline (sem dependências). */
type P = { className?: string };
const base = (className?: string) => ({
  className: className ?? "h-6 w-6",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  viewBox: "0 0 24 24",
  "aria-hidden": true,
});

export const IconSun = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
export const IconMoon = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
);
export const IconLayers = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 2 2 7l10 5 10-5-10-5z" />
    <path d="m2 17 10 5 10-5M2 12l10 5 10-5" />
  </svg>
);
export const IconLocate = ({ className }: P) => (
  <svg {...base(className)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    <circle cx="12" cy="12" r="7" />
  </svg>
);
export const IconAlert = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
);
export const IconClose = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
export const IconBack = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);
export const IconChevron = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);
export const IconCube = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="m21 16-9 5-9-5V8l9-5 9 5v8z" />
    <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
  </svg>
);
export const IconRetry = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
  </svg>
);
export const IconBridge = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M2 17h20M4 17V9M20 17V9M4 9c3 4 13 4 16 0M8 17v-4M12 17v-3M16 17v-4" />
  </svg>
);
export const IconTurn = ({ modifier, className }: P & { modifier: string | null }) => {
  const rot =
    modifier === "left" || modifier === "sharp_left"
      ? -90
      : modifier === "right" || modifier === "sharp_right"
        ? 90
        : modifier === "slight_left"
          ? -45
          : modifier === "slight_right"
            ? 45
            : 0;
  return (
    <svg {...base(className)} style={{ transform: `rotate(${rot}deg)` }}>
      <path d="M12 20V5M6 11l6-6 6 6" />
    </svg>
  );
};
