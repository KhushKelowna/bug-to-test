/** The ways a bug gets past the tests (REQ-ESC-001). */
export const ESCAPE_REASONS = {
  untested_behaviour: { label: "Nothing tested this", meaning: "No existing test exercises this behaviour at all." },
  untested_input: { label: "Tested, but not with this input", meaning: "The code has tests, but none uses this kind of input." },
  untested_wiring: { label: "The parts were tested, not the whole", meaning: "Each part has tests, but nothing tests the code that joins them." },
  requirement_gap: { label: "Nobody had decided what should happen", meaning: "The written requirements do not say what should happen here, so no test could expect it." },
  wrong_expectation: { label: "A test expected the wrong thing", meaning: "An existing test or requirement asks for the wrong behaviour." },
  environment_gap: { label: "It only happens with real data or settings", meaning: "It depends on data, services or settings that differ between the tests and production." },
} as const;

export type EscapeReason = keyof typeof ESCAPE_REASONS;
export const ESCAPE_REASON_IDS = Object.keys(ESCAPE_REASONS) as [EscapeReason, ...EscapeReason[]];
