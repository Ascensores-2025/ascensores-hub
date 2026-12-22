/** Category palette for analytical series; operational states use statusTokens. */
export const chartTokens = {
  blue: '#16549A',
  columnContext: '#7FA7CC',
  lightBlue: '#39A5DD',
  purple: '#7963BC',
  orange: '#E55934',
  gold: '#D9AD3B',
  teal: '#2B8A82',
  border: '#D9E4EF',
  grid: '#EAF0F6',
  text: '#4D6278',
  ink: '#23394F',
  muted: '#DDE7F1',
} as const;
export const categoryColors = [
  chartTokens.blue,
  chartTokens.lightBlue,
  chartTokens.purple,
  chartTokens.orange,
  chartTokens.gold,
  chartTokens.teal,
];
export const chartAxisTick = {
  fontSize: 13,
  fill: chartTokens.text,
  fontFamily: 'DM Sans, sans-serif',
};
export const chartTooltipStyle = {
  border: `1px solid ${chartTokens.border}`,
  borderRadius: 8,
  fontSize: 14,
  fontFamily: 'DM Sans, sans-serif',
  boxShadow: '0 4px 14px #23394F12',
};
