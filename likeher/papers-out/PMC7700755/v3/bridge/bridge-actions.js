// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { readPaperAction } from "../../../lib/paper-actions.js";
export function registerActions(actions) {
  actions.register(readPaperAction(new URL("../../", import.meta.url).href, "bridge", ["*"]));
}
