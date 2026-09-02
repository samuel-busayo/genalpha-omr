/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './src/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // GenAlpha brand – overridden at runtime per school tenant
        primary: {
          DEFAULT: '#570013',
          container: '#800020',
          foreground: '#ffffff',
        },
        secondary: {
          DEFAULT: '#795900',
          container: '#ffbf00',
          foreground: '#ffffff',
        },
        // Semantic surface colours
        background: '#f8f9fa',
        surface: '#ffffff',
        'surface-variant': '#f3f4f5',
        'on-surface': '#191c1d',
        'on-surface-variant': '#584141',
        outline: '#8c7071',
        // Status
        success: '#165132',
        'success-container': '#b4f0c7',
        error: '#ba1a1a',
        'error-container': '#ffdad6',
        warning: '#7a5900',
        'warning-container': '#ffdeab',
      },
      fontFamily: {
        sans: ['Inter', 'System'],
        mono: ['JetBrainsMono', 'Courier'],
      },
      borderRadius: {
        none: '0',
        sm: '4px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        '2xl': '24px',
        full: '9999px',
      },
      spacing: {
        1: '4px',
        2: '8px',
        3: '12px',
        4: '16px',
        5: '20px',
        6: '24px',
        8: '32px',
        10: '40px',
        12: '48px',
        16: '64px',
      },
    },
  },
  plugins: [],
};
