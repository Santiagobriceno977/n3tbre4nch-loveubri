import { state } from "./state.js";

const SAVE_KEY = "netbreach_save_v1";

export function saveGame() {
  const data = {
    difficulty: state.difficulty,
    player: state.player,
    mission: state.mission,
    muted: state.muted
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

export function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return false;
  try {
    const data = JSON.parse(raw);
    if (!data || !data.player || !data.mission) return false;
    state.difficulty = data.difficulty || "normal";
    state.player = data.player;
    state.mission = data.mission;
    state.trace = data.trace || 0;
    state.muted = Boolean(data.muted);
    return true;
  } catch {
    return false;
  }
}

export function hasSavedGame() {
  return Boolean(localStorage.getItem(SAVE_KEY));
}

export function clearSave() {
  localStorage.removeItem(SAVE_KEY);
}