// The v3 agent's action: read the whole paper (text.json one folder up).
import { readPaperAction } from "../../lib/paper-actions.js";
export function registerActions(actions) {
  actions.register(readPaperAction(new URL("../", import.meta.url).href, "local-only"));
}
