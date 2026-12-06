/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Barlow Condensed"', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        ninja: {
          obsidian: '#0F1724',
          slate: '#172235',
          lime: '#C6FF00',
          coral: '#FF4522',
          gold: '#FFC933',
          amber: '#F59E0B',
          emerald: '#10B981',
        },
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.75', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.04)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'scale(0.86)' },
          '70%': { opacity: '1', transform: 'scale(1.03)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shakeBox: {
          '0%, 100%': { transform: 'translateX(0) rotate(0deg)' },
          '20%': { transform: 'translateX(-6px) rotate(-5deg)' },
          '40%': { transform: 'translateX(6px) rotate(5deg)' },
          '60%': { transform: 'translateX(-5px) rotate(-3deg)' },
          '80%': { transform: 'translateX(5px) rotate(3deg)' },
        },
      },
      animation: {
        'float-slow': 'floatSlow 3.6s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 2.2s ease-in-out infinite',
        'pop-in': 'popIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'shake-box': 'shakeBox 0.55s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
