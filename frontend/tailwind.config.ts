import type { Config } from "tailwindcss";
import daisyui from "daisyui";

const config: Config = {
    content: [
        "./pages/**/*.{js,ts,jsx,tsx,mdx}",
        "./components/**/*.{js,ts,jsx,tsx,mdx}",
        "./app/**/*.{js,ts,jsx,tsx,mdx}",
    ],
    theme: {
        extend: {
            colors: {
                flare: {
                    red: "#E62058", // Approximate Flare Pink-Red
                    dark: "#191919",
                    gray: "#F5F5F7",
                },
            },
            fontFamily: {
                space: ["var(--font-space-grotesk)", "sans-serif"],
            },
        },
    },
    plugins: [daisyui],
    daisyui: {
        themes: [
            {
                flarelight: {
                    primary: "#E62058", // Flare Red
                    "primary-content": "#FFFFFF",
                    secondary: "#191919", // Black/Dark Gray
                    accent: "#9620E6", // Slight purple accent kept for flair, or maybe just gray
                    neutral: "#F5F5F7",
                    "base-100": "#FFFFFF", // White background
                    "base-200": "#F9F9FB", // Very light gray for sections
                    "base-300": "#EAEAEF", // Borders/Separators
                    info: "#1982C4",
                    success: "#10B981",
                    warning: "#F59E0B",
                    error: "#E62058",
                },
            },
            "light",
        ],
        darkTheme: "flarelight", // Force light mode for now as requested
    },
};

export default config;
