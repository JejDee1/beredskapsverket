// Geografi för Mölndalsscenariot. Koordinater i WGS84 omräknade till km på en schematisk karta.
// Kommungränserna är kraftigt förenklade och endast till för översikt – inte en officiell gräns.

export const LON0 = 11.9, LAT0 = 57.71;
export const KM_PER_LON = 59.6, KM_PER_LAT = 111.2;
export const KARTA_KM_B = 24.4, KARTA_KM_H = 20;
export function km(lon: number, lat: number): [number, number] { return [(lon - LON0) * KM_PER_LON, (LAT0 - lat) * KM_PER_LAT]; }

// Förenklade kommungränser (lon, lat).
export const MOLNDAL: [number, number][] = [
  [11.955, 57.676], [11.99, 57.684], [12.03, 57.685], [12.07, 57.672], [12.085, 57.648], [12.12, 57.628], [12.2, 57.632], [12.28, 57.615],
  [12.285, 57.578], [12.2, 57.556], [12.12, 57.549], [12.065, 57.553], [12.035, 57.572], [11.998, 57.6], [11.968, 57.628], [11.952, 57.652],
];
export const GRANNAR: { namn: string; lon: number; lat: number }[] = [
  { namn: "GÖTEBORG", lon: 11.93, lat: 57.697 },
  { namn: "HÄRRYDA", lon: 12.16, lat: 57.672 },
  { namn: "KUNGSBACKA", lon: 12.03, lat: 57.54 },
];

// Ungefärliga större vägar (för orientering).
export const STORVAGAR: { namn: string; pts: [number, number][] }[] = [
  { namn: "E6", pts: [[11.995, 57.705], [12.008, 57.675], [12.02, 57.655], [12.0356, 57.6312], [12.055, 57.6], [12.068, 57.56], [12.075, 57.53]] },
  { namn: "Väg 40", pts: [[11.995, 57.69], [12.05, 57.668], [12.11, 57.66], [12.2, 57.665], [12.3, 57.67]] },
];
export const VATTEN: { namn: string; pts: [number, number][]; bred: number }[] = [
  { namn: "Mölndalsån", pts: [[12.08, 57.655], [12.05, 57.657], [12.025, 57.656], [12.016, 57.66], [12.006, 57.68], [11.995, 57.7]], bred: 3 },
];

export const ORTER: { namn: string; lon: number; lat: number }[] = [
  { namn: "Mölndal C", lon: 12.016, lat: 57.664 }, { namn: "Fässberg", lon: 11.982, lat: 57.649 }, { namn: "Toltorpsdalen", lon: 11.975, lat: 57.668 },
  { namn: "Åby", lon: 12.03, lat: 57.646 }, { namn: "Balltorp", lon: 12.012, lat: 57.625 }, { namn: "Kikås", lon: 12.05, lat: 57.646 },
  { namn: "Gunnebo", lon: 12.064, lat: 57.661 }, { namn: "Rävekärr", lon: 12.035, lat: 57.639 }, { namn: "Kållered", lon: 12.05, lat: 57.612 },
  { namn: "Lindome", lon: 12.075, lat: 57.571 }, { namn: "Hällesåker", lon: 12.19, lat: 57.592 }, { namn: "Tulebo", lon: 12.095, lat: 57.604 },
];
