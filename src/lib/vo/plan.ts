// The admins' duties, as the PLAN tab describes them.

import type { AdminDuty } from "@/lib/vo/types";

export const DUTY_INFO: Record<AdminDuty, { title: string; jobs: string[] }> = {
  logistics: {
    title: "LOGISTICS",
    jobs: [
      "Put players in their Discord channels",
      "Check everyone's in Discord 15 min and the lobby 10 min before",
      "Keep order, and call lates and no-shows",
      "Keep track of the points in your games",
    ],
  },
  broadcast: {
    title: "BROADCAST + POINTS",
    jobs: [
      "Run the broadcast and everyone's POVs",
      "Enter results and bonus points as games finish",
      "Keep track of the points in your games",
    ],
  },
};

export const DUTY_LABEL: Record<AdminDuty | "both", string> = {
  logistics: "LOGISTICS",
  broadcast: "BROADCAST",
  both: "BOTH",
};
