export interface Star {
  id: number;
  left: `${number}%`;
  top: `${number}%`;
  size: number;
  opacity: number;
  duration: number;
  delay: number;
}

export const STARS: Star[] = Array.from({ length: 60 }).map((_, i) => ({
  id: i,
  left: `${Math.floor(Math.random() * 100)}%` as const,
  top: `${Math.floor(Math.random() * 100)}%` as const,
  size: Math.random() > 0.8 ? 2 : 1,
  opacity: Math.random() * 0.5 + 0.15,
  duration: Math.random() * 3000 + 2000,
  delay: Math.random() * 3000,
}));
