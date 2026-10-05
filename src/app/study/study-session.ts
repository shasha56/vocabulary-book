import type { StudyWord } from "./actions";

export type StudySession =
  | { status: "ready" | "loading" | "empty" }
  | { status: "error"; message: string }
  | { status: "studying"; words: StudyWord[]; index: number; revealed: boolean }
  | { status: "complete"; count: number };

type StudyEvent =
  | { type: "load" }
  | { type: "loaded"; words: StudyWord[] }
  | { type: "failed"; message: string }
  | { type: "click" };

export function studySessionReducer(state: StudySession, event: StudyEvent): StudySession {
  switch (event.type) {
    case "load":
      return { status: "loading" };
    case "loaded":
      return event.words.length === 0
        ? { status: "empty" }
        : { status: "studying", words: event.words, index: 0, revealed: false };
    case "failed":
      return { status: "error", message: event.message };
    case "click":
      if (state.status !== "studying") return state;
      if (!state.revealed) return { ...state, revealed: true };
      if (state.index + 1 === state.words.length) {
        return { status: "complete", count: state.words.length };
      }
      return { ...state, index: state.index + 1, revealed: false };
  }
}
