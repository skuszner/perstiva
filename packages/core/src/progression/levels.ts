import { PROGRESSION } from './config';

const { first, step } = PROGRESSION.levels;

/** Total XP needed to reach a level (level 1 = 0 XP). */
export function xpForLevel(level: number): number {
  const n = level - 1;
  return n * first + (step * n * (n - 1)) / 2;
}
export interface LevelInfo {
  level: number;
  xp: number;
  into: number;
  needed: number;
  progress: number;
}

export function levelFor(xp: number): LevelInfo {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const into = xp - xpForLevel(level);
  const needed = xpForLevel(level + 1) - xpForLevel(level);
  return { level, xp, into, needed, progress: into / needed };
}
