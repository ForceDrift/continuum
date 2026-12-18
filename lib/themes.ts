// Name, color scheme, canvas, text, highlight, primary button.
const palettes = [
  ["Default", "light", "#ffffff", "#111111", "#caffbf", "#000000"],
  ["System", "light", "#ffffff", "#111111", "#caffbf", "#000000"],
  ["Light", "light", "#fafafa", "#202020", "#9fc4fa", "#202020"],
  ["Dark", "dark", "#161618", "#ededef", "#caffbf", "#ededef"],
  ["Catppuccin Latte", "light", "#eff1f5", "#4c4f69", "#8839ef", "#4c4f69"],
  ["Catppuccin Frappé", "dark", "#303446", "#c6d0f5", "#ca9ee6", "#c6d0f5"],
  ["Catppuccin Macchiato", "dark", "#24273a", "#cad3f5", "#c6a0f6", "#cad3f5"],
  ["Catppuccin Mocha", "dark", "#1e1e2e", "#cdd6f4", "#cba6f7", "#cdd6f4"],
  ["Tokyo Night", "dark", "#1a1b26", "#c0caf5", "#7aa2f7", "#c0caf5"],
  ["Tokyo Night Storm", "dark", "#24283b", "#c0caf5", "#7dcfff", "#c0caf5"],
  ["Tokyo Night Moon", "dark", "#222436", "#c8d3f5", "#82aaff", "#c8d3f5"],
  ["Tokyo Night Day", "light", "#e1e2e7", "#3760bf", "#9854f1", "#3760bf"],
  ["Gruvbox Dark", "dark", "#282828", "#ebdbb2", "#fabd2f", "#ebdbb2"],
  ["Gruvbox Light", "light", "#fbf1c7", "#3c3836", "#9d0006", "#3c3836"],
  ["Nord", "dark", "#2e3440", "#eceff4", "#88c0d0", "#eceff4"],
  ["Dracula", "dark", "#282a36", "#f8f8f2", "#bd93f9", "#f8f8f2"],
  ["One Dark", "dark", "#282c34", "#abb2bf", "#61afef", "#abb2bf"],
  ["One Light", "light", "#fafafa", "#383a42", "#4078f2", "#383a42"],
  ["Monokai", "dark", "#272822", "#f8f8f2", "#a6e22e", "#f8f8f2"],
  ["Solarized Dark", "dark", "#002b36", "#93a1a1", "#2aa198", "#93a1a1"],
  ["Solarized Light", "light", "#fdf6e3", "#586e75", "#268bd2", "#586e75"],
  ["Everforest Dark", "dark", "#2d353b", "#d3c6aa", "#a7c080", "#d3c6aa"],
  ["Everforest Light", "light", "#fdf6e3", "#5c6a72", "#79740e", "#5c6a72"],
  ["Kanagawa Wave", "dark", "#1f1f28", "#dcd7ba", "#7e9cd8", "#dcd7ba"],
  ["Kanagawa Dragon", "dark", "#181616", "#c5c9c5", "#c4746e", "#c5c9c5"],
  ["Kanagawa Lotus", "light", "#f2ecbc", "#545464", "#4d699b", "#545464"],
  ["Rosé Pine", "dark", "#191724", "#e0def4", "#eb6f92", "#e0def4"],
  ["Rosé Pine Moon", "dark", "#232136", "#e0def4", "#c4a7e7", "#e0def4"],
  ["Rosé Pine Dawn", "light", "#faf4ed", "#575279", "#b4637a", "#575279"],
  ["Nightfox", "dark", "#192330", "#cdcecf", "#719cd6", "#cdcecf"],
  ["Dayfox", "light", "#f6f2ee", "#3d2b5a", "#2848a9", "#3d2b5a"],
  ["Material Ocean", "dark", "#0f111a", "#a6accd", "#89ddff", "#a6accd"],
  ["Ayu Mirage", "dark", "#1f2430", "#cbccc6", "#ffcc66", "#cbccc6"],
  ["Ayu Dark", "dark", "#0b0e14", "#bfbdb6", "#e6b450", "#bfbdb6"],
  ["Ayu Light", "light", "#fafafa", "#575f66", "#ff9940", "#575f66"],
  ["GitHub Dark", "dark", "#0d1117", "#e6edf3", "#58a6ff", "#e6edf3"],
  ["GitHub Light", "light", "#ffffff", "#24292f", "#0969da", "#24292f"],
  ["Neovim Dark", "dark", "#14161b", "#e0e2ea", "#8cf8f7", "#e0e2ea"],
  ["Neovim Light", "light", "#e0e2ea", "#14161b", "#005523", "#14161b"],
] as const;
export const themes = palettes.map(([name]) => name);
export type Theme = (typeof themes)[number];
export const themeCSS = palettes
  .map(([name, scheme, bg, fg, highlight, primary]) => {
    const syntax =
      scheme === "dark"
        ? "--syn-kw:#c4b5fd;--syn-str:#5eead4;--syn-num:#fcd34d;--syn-com:#9ca3af;--syn-fn:#93c5fd;--syn-type:#f9a8d4;--syn-attr:#7dd3fc;"
        : "--syn-kw:#7c3aed;--syn-str:#0f766e;--syn-num:#b45309;--syn-com:#6b7280;--syn-fn:#1d4ed8;--syn-type:#9d174d;--syn-attr:#0369a1;";
    const rules = `color-scheme:${scheme};--canvas:${bg};--ink:${fg};--highlight:${highlight};--accent:${primary};${syntax}`;
    return (
      `[data-theme="${name}"]{${rules}}` +
      (name === "Dark"
        ? `@media (prefers-color-scheme:dark){[data-theme="System"]{${rules}}}`
        : "")
    );
  })
  .join("");
