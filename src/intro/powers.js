// The powers he can catch in the endless swing. No drawing in here: the page, the rules and the pictures all read this list.
// path: a 20 by 20 icon. secs 0: kept until it is needed
export const POWERS = {
  glide: { name: 'Glide', say: 'Web wings: let go and float', secs: 9, ink: [0.3, 0.75, 1], path: 'M10 4 C7 1.500 3 3 0.500 7 C3.500 6.500 5 8 5.500 10.500 C7 9 8.500 9.500 9 12 L10 18 L11 12 C11.500 9.500 13 9 14.500 10.500 C15 8 16.500 6.500 19.500 7 C17 3 13 1.500 10 4Z' },
  fly: { name: 'Flight', say: 'Flight: up above the traffic', secs: 5.5, ink: [1, 0.66, 0.2], path: 'M10 0.500 L16.500 9 L12.500 8 L12.500 13 L7.500 13 L7.500 8 L3.500 9Z M7.500 14.800 L12.500 14.800 L10 19.500Z' },
  boost: { name: 'Boost', say: 'Swing boost: faster, further', secs: 8, ink: [1, 0.25, 0.28], path: 'M2 3 L9.500 10 L2 17 L2 12.500 L4.700 10 L2 7.500Z M10 3 L17.500 10 L10 17 L10 12.500 L12.700 10 L10 7.500Z' },
  magnet: { name: 'Magnet', say: 'Star magnet: they come to you', secs: 10, ink: [0.75, 0.4, 1], path: 'M2.500 2 L7 2 L7 10 A3 3 0 0 0 13 10 L13 2 L17.500 2 L17.500 10 A7.500 7.500 0 0 1 2.500 10Z' },
  shield: { name: 'Shield', say: 'Shield: smash through one thing', secs: 0, ink: [0.3, 1, 0.6], path: 'M10 0.800 L17.800 3.500 L17.800 9.500 C17.800 14 14.500 17.500 10 19.300 C5.500 17.500 2.200 14 2.200 9.500 L2.200 3.500Z' },
};
export const KINDS = Object.keys(POWERS);
