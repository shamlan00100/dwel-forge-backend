export const BAHRAIN_AREAS = [
  "Saar", "Seef", "Juffair", "Amwaj", "Riffa", "Budaiya",
  "Manama", "Adliya", "Hidd", "Muharraq", "Sanad", "Hamala",
  "Janabiya", "Zinj", "Hamad Town", "Isa Town", "Sitra",
  "Tubli", "Aali", "Jidhafs", "Salmabad", "Galali", "Diraz",
] as const;

export type BahrainArea = (typeof BAHRAIN_AREAS)[number];
