export interface PersonColor {
  dot: string;
  bg: string;
  border: string;
  text: string;
  activeBg: string;
  activeText: string;
}

export const PERSON_COLORS: PersonColor[] = [
  {
    dot: '#4f46e5',
    bg: '#eef2ff',
    border: '#c7d2fe',
    text: '#3730a3',
    activeBg: '#4f46e5',
    activeText: '#ffffff',
  },
  {
    dot: '#0d9488',
    bg: '#f0fdfa',
    border: '#99f6e4',
    text: '#115e59',
    activeBg: '#0d9488',
    activeText: '#ffffff',
  },
  {
    dot: '#d97706',
    bg: '#fffbeb',
    border: '#fde68a',
    text: '#92400e',
    activeBg: '#d97706',
    activeText: '#ffffff',
  },
  {
    dot: '#e11d48',
    bg: '#fff1f2',
    border: '#fecdd3',
    text: '#9f1239',
    activeBg: '#e11d48',
    activeText: '#ffffff',
  },
  {
    dot: '#0284c7',
    bg: '#f0f9ff',
    border: '#bae6fd',
    text: '#075985',
    activeBg: '#0284c7',
    activeText: '#ffffff',
  },
  {
    dot: '#7c3aed',
    bg: '#f5f3ff',
    border: '#ddd6fe',
    text: '#5b21b6',
    activeBg: '#7c3aed',
    activeText: '#ffffff',
  },
  {
    dot: '#16a34a',
    bg: '#f0fdf4',
    border: '#bbf7d0',
    text: '#166534',
    activeBg: '#16a34a',
    activeText: '#ffffff',
  },
  {
    dot: '#ea580c',
    bg: '#fff7ed',
    border: '#fed7aa',
    text: '#9a3412',
    activeBg: '#ea580c',
    activeText: '#ffffff',
  },
];

export function getPersonColor(colorIndex: number): PersonColor {
  const safeIndex =
    ((colorIndex % PERSON_COLORS.length) + PERSON_COLORS.length) %
    PERSON_COLORS.length;
  return PERSON_COLORS[safeIndex]!;
}
