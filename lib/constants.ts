export const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

export const TRACKED_PLAYER_EVENT_TYPES = new Set([
  "SHOT_2_MADE",
  "SHOT_2_MISS",
  "SHOT_3_MADE",
  "SHOT_3_MISS",
  "FT_MADE",
  "FT_MISS",
  "REBOUND_OFF",
  "REBOUND_DEF",
  "ASSIST",
  "STEAL",
  "BLOCK",
  "TURNOVER",
  "FOUL",
]);

export const EVENT_TYPES = [
  "SHOT_2_MADE",
  "SHOT_2_MISS",
  "SHOT_3_MADE",
  "SHOT_3_MISS",
  "FT_MADE",
  "FT_MISS",
  "REBOUND_OFF",
  "REBOUND_DEF",
  "ASSIST",
  "STEAL",
  "BLOCK",
  "TURNOVER",
  "FOUL",
  "SUBSTITUTION",
] as const;

export const GAME_SIDES = ["TRACKED", "OPPONENT"] as const;

export const PERIOD_SECONDS = 10 * 60;
export const MAX_PERIOD = 4;

export const SHOT_EVENT_OPTIONS = [
  { label: "2PT Made", value: "SHOT_2_MADE" },
  { label: "2PT Miss", value: "SHOT_2_MISS" },
  { label: "3PT Made", value: "SHOT_3_MADE" },
  { label: "3PT Miss", value: "SHOT_3_MISS" },
  { label: "FT Made", value: "FT_MADE" },
  { label: "FT Miss", value: "FT_MISS" },
  { label: "Off Reb", value: "REBOUND_OFF" },
  { label: "Def Reb", value: "REBOUND_DEF" },
  { label: "Assist", value: "ASSIST" },
  { label: "Steal", value: "STEAL" },
  { label: "Block", value: "BLOCK" },
  { label: "Turnover", value: "TURNOVER" },
  { label: "Foul", value: "FOUL" },
  { label: "Substitution", value: "SUBSTITUTION" },
] as const;
