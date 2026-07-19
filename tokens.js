// Design language: "Lantern Night" — a deep Cairo-night backdrop with a
// warm amber glow standing in for the lantern light of old Cairo streets,
// echoing the brand (Omar Shady) without leaning on cliché neon-terminal green.

export const colors = {
  bg: '#0F1419',        // deep navy-black, the "night sky"
  surface: '#1A2332',   // panel / tab bar
  surfaceRaised: '#212C3D',
  border: '#2A374A',
  accent: '#E8A33D',    // lantern amber — primary signature color
  accentDim: '#8A6526',
  run: '#4FB477',       // muted lantern-glass green, used only for the run action
  danger: '#D9695C',
  textPrimary: '#E8E6E1',
  textSecondary: '#8B95A5',
  textFaint: '#5A6478',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const radii = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 999,
};

export const fonts = {
  ui: 'Cairo_600SemiBold',
  uiRegular: 'Cairo_400Regular',
  code: 'JetBrainsMono_400Regular',
};
