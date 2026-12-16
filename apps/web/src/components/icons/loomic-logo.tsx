import { useId, type SVGProps } from "react";

/**
 * RiffWave Studio（即浪工坊）Brand Logo
 * Sculpted ribbon "R" monogram curving into an ocean wave curl,
 * rendered with the signature Indigo (#7366FF) -> Azure (#3B82F6) -> Cyan (#22D3EE) gradient.
 *
 * Exported as both `RiffWaveLogo` and `LoomicLogo` / `LoomicLogoInverted`
 * for seamless drop-in compatibility across all existing components.
 */
export function RiffWaveLogo(props: SVGProps<SVGSVGElement>) {
  const uid = useId().replace(/:/g, "");
  const mainGradId = `rw-main-${uid}`;
  const waveGradId = `rw-wave-${uid}`;
  const highlightGradId = `rw-hl-${uid}`;

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <defs>
        <linearGradient
          id={mainGradId}
          x1="16"
          y1="84"
          x2="86"
          y2="16"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#7366FF" />
          <stop offset="52%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient
          id={waveGradId}
          x1="22"
          y1="78"
          x2="88"
          y2="56"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="48%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient
          id={highlightGradId}
          x1="20"
          y1="20"
          x2="78"
          y2="78"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#A5B4FC" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#7DD3FC" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#67E8F9" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Outer arch & left ribbon stem of the R */}
      <path
        d="M23 76 C16 62, 17 33, 32 19 C43 9, 63 8, 72 20 C80 31, 76 47, 63 55 C57 59, 51 60, 46 58 C55 51, 61 42, 60 32 C59 23, 50 20, 41 25 C30 31, 27 52, 31 68 C33 75, 27 81, 23 76 Z"
        fill={`url(#${mainGradId})`}
      />

      {/* Inner crest & ocean wave curl sweeping to bottom-right */}
      <path
        d="M22 76 C24 85, 34 86, 40 77 L48 64 C52 57, 56 58, 60 65 L65 74 C71 84, 83 84, 88 73 C91 66, 88 57, 81 54 C84 60, 81 67, 75 68 C71 69, 67 65, 64 59 L58 49 C52 40, 42 41, 36 51 L27 66 C24 71, 21 72, 22 76 Z"
        fill={`url(#${waveGradId})`}
      />

      {/* Crisp ribbon specular highlight along the top curve */}
      <path
        d="M27 52 C28 34, 38 19, 53 17 C64 16, 71 23, 70 33"
        stroke={`url(#${highlightGradId})`}
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export const LoomicLogo = RiffWaveLogo;
export const LoomicLogoInverted = RiffWaveLogo;
