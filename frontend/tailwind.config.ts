import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

const config: Config = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      /* ───────────────────────────────────────────────
       * Color Palette — Warm Indian-Inspired Aesthetic
       * ─────────────────────────────────────────────── */
      colors: {
        saffron: {
          50: "#FFF4ED",
          100: "#FFE6D5",
          200: "#FFCBA4",
          300: "#FFA970",
          400: "#FF8540",
          500: "#FF6B35", // primary
          600: "#E64E1A",
          700: "#C03A10",
          800: "#962F11",
          900: "#6E2510",
          950: "#3C1006",
        },
        amber: {
          50: "#FFFBEB",
          100: "#FFF3C6",
          200: "#FFE588",
          300: "#FFD34A",
          400: "#FFC220",
          500: "#FFA62B", // accent
          600: "#E07D00",
          700: "#BA5A02",
          800: "#974508",
          900: "#7C390B",
          950: "#481C00",
        },
        cream: {
          50: "#FFFDF9",
          100: "#FFF8F0", // primary background
          200: "#FFF0E0",
          300: "#FFE4C9",
          400: "#FFD4A8",
          500: "#FFC28A",
          600: "#E09960",
          700: "#BA7540",
          800: "#975D30",
          900: "#7C4D2A",
          950: "#432614",
        },
        "deep-brown": {
          50: "#F9F3F0",
          100: "#F0E2DA",
          200: "#E0C4B5",
          300: "#CDA088",
          400: "#B87B60",
          500: "#A86040",
          600: "#8E4A2E",
          700: "#703A26",
          800: "#4A2718",
          900: "#2D1810", // text primary
          950: "#180C08",
        },
        "forest-green": {
          50: "#F0FDF6",
          100: "#DCFCE9",
          200: "#BBF7D4",
          300: "#86EFAE",
          400: "#4ADE7E",
          500: "#22C55E",
          600: "#16A349",
          700: "#15803C",
          800: "#166533",
          900: "#1B4332", // success / confirm
          950: "#0A2618",
        },
        // Semantic aliases
        surface: {
          DEFAULT: "#FFF8F0",
          raised: "#FFFFFF",
          overlay: "rgba(45, 24, 16, 0.6)",
        },
        border: {
          DEFAULT: "#FFE4C9",
          strong: "#FFCBA4",
          muted: "#FFF0E0",
        },
      },

      /* ───────────────────────────────────────────────
       * Typography
       * ─────────────────────────────────────────────── */
      fontFamily: {
        heading: [
          '"Playfair Display"',
          "Georgia",
          '"Times New Roman"',
          "serif",
        ],
        body: [
          '"Noto Sans"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Tamil"',
          '"Noto Sans Telugu"',
          '"Noto Sans Bengali"',
          "system-ui",
          "sans-serif",
        ],
      },
      fontSize: {
        "display-lg": ["3rem", { lineHeight: "1.15", fontWeight: "700" }],
        "display-md": ["2.25rem", { lineHeight: "1.2", fontWeight: "700" }],
        "display-sm": ["1.875rem", { lineHeight: "1.25", fontWeight: "600" }],
        "heading-lg": ["1.5rem", { lineHeight: "1.3", fontWeight: "600" }],
        "heading-md": ["1.25rem", { lineHeight: "1.35", fontWeight: "600" }],
        "heading-sm": ["1.125rem", { lineHeight: "1.4", fontWeight: "600" }],
        "body-lg": ["1.125rem", { lineHeight: "1.6", fontWeight: "400" }],
        "body-md": ["1rem", { lineHeight: "1.6", fontWeight: "400" }],
        "body-sm": ["0.875rem", { lineHeight: "1.5", fontWeight: "400" }],
        caption: ["0.75rem", { lineHeight: "1.4", fontWeight: "400" }],
      },

      /* ───────────────────────────────────────────────
       * Spacing & Layout
       * ─────────────────────────────────────────────── */
      spacing: {
        "4.5": "1.125rem",
        "13": "3.25rem",
        "15": "3.75rem",
        "18": "4.5rem",
        "22": "5.5rem",
        "26": "6.5rem",
        "30": "7.5rem",
        "mic": "7.5rem", // 120px — mic button size
        "mic-lg": "9rem", // 144px — large mic button
        "touch": "3rem", // 48px — min touch target
      },

      /* ───────────────────────────────────────────────
       * Border Radius
       * ─────────────────────────────────────────────── */
      borderRadius: {
        "xl": "0.75rem",
        "2xl": "1rem",
        "3xl": "1.25rem",
        "4xl": "1.5rem",
        "card": "1rem",
        "button": "0.75rem",
        "mic": "9999px",
      },

      /* ───────────────────────────────────────────────
       * Box Shadows — Glass & Card Effects
       * ─────────────────────────────────────────────── */
      boxShadow: {
        "card-sm": "0 1px 3px rgba(45, 24, 16, 0.06), 0 1px 2px rgba(45, 24, 16, 0.04)",
        "card": "0 4px 12px rgba(45, 24, 16, 0.08), 0 2px 4px rgba(45, 24, 16, 0.04)",
        "card-lg": "0 8px 24px rgba(45, 24, 16, 0.1), 0 4px 8px rgba(45, 24, 16, 0.06)",
        "card-hover": "0 12px 32px rgba(45, 24, 16, 0.12), 0 6px 12px rgba(45, 24, 16, 0.06)",
        "glass": "0 8px 32px rgba(45, 24, 16, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.5)",
        "glass-lg": "0 16px 48px rgba(45, 24, 16, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.6)",
        "mic": "0 8px 32px rgba(255, 107, 53, 0.3), 0 4px 12px rgba(255, 107, 53, 0.2)",
        "mic-active": "0 0 0 8px rgba(255, 107, 53, 0.15), 0 12px 40px rgba(255, 107, 53, 0.35)",
        "inner-glow": "inset 0 1px 2px rgba(255, 255, 255, 0.4)",
        "warm": "0 4px 16px rgba(255, 166, 43, 0.15)",
      },

      /* ───────────────────────────────────────────────
       * Backdrop Blur (glassmorphism)
       * ─────────────────────────────────────────────── */
      backdropBlur: {
        xs: "2px",
        glass: "12px",
        "glass-lg": "20px",
      },

      /* ───────────────────────────────────────────────
       * Keyframe Animations
       * ─────────────────────────────────────────────── */
      keyframes: {
        "pulse-saffron": {
          "0%, 100%": {
            boxShadow: "0 0 0 0 rgba(255, 107, 53, 0.4)",
          },
          "50%": {
            boxShadow: "0 0 0 16px rgba(255, 107, 53, 0)",
          },
        },
        "slide-up": {
          "0%": {
            transform: "translateY(16px)",
            opacity: "0",
          },
          "100%": {
            transform: "translateY(0)",
            opacity: "1",
          },
        },
        "slide-down": {
          "0%": {
            transform: "translateY(-16px)",
            opacity: "0",
          },
          "100%": {
            transform: "translateY(0)",
            opacity: "1",
          },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-in-scale": {
          "0%": {
            opacity: "0",
            transform: "scale(0.95)",
          },
          "100%": {
            opacity: "1",
            transform: "scale(1)",
          },
        },
        shimmer: {
          "0%": {
            backgroundPosition: "-200% 0",
          },
          "100%": {
            backgroundPosition: "200% 0",
          },
        },
        "mic-ripple": {
          "0%": {
            transform: "scale(1)",
            opacity: "0.6",
          },
          "100%": {
            transform: "scale(1.8)",
            opacity: "0",
          },
        },
        "gentle-bounce": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
        },
        "spin-slow": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
      },
      animation: {
        "pulse-saffron": "pulse-saffron 2s ease-in-out infinite",
        "slide-up": "slide-up 0.4s ease-out",
        "slide-down": "slide-down 0.4s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
        "fade-in-scale": "fade-in-scale 0.3s ease-out",
        shimmer: "shimmer 2s linear infinite",
        "mic-ripple": "mic-ripple 1.5s ease-out infinite",
        "gentle-bounce": "gentle-bounce 2s ease-in-out infinite",
        "spin-slow": "spin-slow 3s linear infinite",
      },

      /* ───────────────────────────────────────────────
       * Transitions
       * ─────────────────────────────────────────────── */
      transitionDuration: {
        "250": "250ms",
        "350": "350ms",
        "400": "400ms",
      },
      transitionTimingFunction: {
        "out-expo": "cubic-bezier(0.19, 1, 0.22, 1)",
        "in-out-back": "cubic-bezier(0.68, -0.55, 0.27, 1.55)",
      },

      /* ───────────────────────────────────────────────
       * Background Image — Gradients & Patterns
       * ─────────────────────────────────────────────── */
      backgroundImage: {
        "gradient-warm":
          "linear-gradient(135deg, #FFF8F0 0%, #FFE4C9 50%, #FFF0E0 100%)",
        "gradient-saffron":
          "linear-gradient(135deg, #FF6B35 0%, #FFA62B 100%)",
        "gradient-saffron-v":
          "linear-gradient(180deg, #FF6B35 0%, #FFA62B 100%)",
        "gradient-glass":
          "linear-gradient(135deg, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.1) 100%)",
        "gradient-dark":
          "linear-gradient(135deg, #2D1810 0%, #4A2718 100%)",
        "shimmer-gradient":
          "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.4) 50%, transparent 100%)",
        // Rangoli-inspired subtle dot pattern (via radial gradient)
        "pattern-rangoli":
          "radial-gradient(circle, rgba(255,107,53,0.06) 1px, transparent 1px)",
        "pattern-dots":
          "radial-gradient(circle, rgba(45,24,16,0.04) 1px, transparent 1px)",
      },
      backgroundSize: {
        "pattern-sm": "16px 16px",
        "pattern-md": "24px 24px",
        "pattern-lg": "32px 32px",
        shimmer: "200% 100%",
      },

      /* ───────────────────────────────────────────────
       * Z-index Scale
       * ─────────────────────────────────────────────── */
      zIndex: {
        "60": "60",
        "70": "70",
        "80": "80",
        "90": "90",
        "100": "100",
      },

      /* ───────────────────────────────────────────────
       * Screens — Mobile-first breakpoints
       * ─────────────────────────────────────────────── */
      screens: {
        xs: "390px",
        "3xl": "1920px",
      },

      /* Min / Max Width helpers */
      minWidth: {
        touch: "3rem",
      },
      minHeight: {
        touch: "3rem",
        screen: "100dvh",
      },
      maxWidth: {
        mobile: "430px",
        content: "720px",
      },
    },
  },
  plugins: [
    /* ───────────────────────────────────────────────
     * Custom Utilities Plugin
     * ─────────────────────────────────────────────── */
    plugin(function ({ addUtilities }) {
      addUtilities({
        /* Glass card utility */
        ".glass-card": {
          background:
            "linear-gradient(135deg, rgba(255,255,255,0.6) 0%, rgba(255,255,255,0.25) 100%)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: "1px solid rgba(255, 255, 255, 0.4)",
          boxShadow:
            "0 8px 32px rgba(45, 24, 16, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.5)",
        },
        ".glass-card-strong": {
          background:
            "linear-gradient(135deg, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0.4) 100%)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          border: "1px solid rgba(255, 255, 255, 0.5)",
          boxShadow:
            "0 16px 48px rgba(45, 24, 16, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.6)",
        },
        /* Scrollbar styling */
        ".scrollbar-warm": {
          scrollbarWidth: "thin",
          scrollbarColor: "#FFCBA4 transparent",
        },
        ".scrollbar-warm::-webkit-scrollbar": {
          width: "6px",
        },
        ".scrollbar-warm::-webkit-scrollbar-track": {
          background: "transparent",
        },
        ".scrollbar-warm::-webkit-scrollbar-thumb": {
          backgroundColor: "#FFCBA4",
          borderRadius: "9999px",
        },
        /* Touch-friendly target */
        ".touch-target": {
          minWidth: "48px",
          minHeight: "48px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        },
        /* Safe area insets for mobile */
        ".safe-bottom": {
          paddingBottom: "env(safe-area-inset-bottom, 16px)",
        },
        ".safe-top": {
          paddingTop: "env(safe-area-inset-top, 0px)",
        },
      });
    }),
  ],
};

export default config;
