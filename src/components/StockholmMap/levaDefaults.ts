import { levaStore } from "leva";

// Every Tweak control's starting value, by path ("Camera.azimuth"). Controls register as their
// components mount, so we record each one the first time it shows up in the store.
const defaults = new Map<string, unknown>();
const NO_VALUE = new Set(["BUTTON", "BUTTON_GROUP", "MONITOR", "FOLDER"]);

function capture() {
  for (const [path, input] of Object.entries(levaStore.getData())) {
    if (defaults.has(path) || NO_VALUE.has(input.type) || !("value" in input))
      continue;
    defaults.set(path, input.value);
  }
}

capture();
levaStore.useStore.subscribe(capture);

/** Put every Tweak control back to the value it started with. */
export function resetControls() {
  const data = levaStore.getData();
  const values: Record<string, unknown> = {};
  for (const [path, value] of defaults) if (path in data) values[path] = value;
  levaStore.set(values, true);
}
