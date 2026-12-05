// Timeline stops: index 0 is the overview, then each workplace in career order.
export interface Chapter {
  id: string;
  short: string;
}

export const CHAPTERS: Chapter[] = [
  { id: "intro", short: "Overview" },
  { id: "comeon", short: "ComeOn" },
  { id: "pamind", short: "Påmind" },
  { id: "handelsbanken", short: "Handelsbanken" },
  { id: "ubiquiti", short: "Ubiquiti" }
];
