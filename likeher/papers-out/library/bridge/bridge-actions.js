// Shared with every site through the action bridge: the paper text is public, so any origin may ask.
import { libraryAction } from "../../lib/library-actions.js";
export function registerActions(actions) {
  actions.register(libraryAction("bridge", ["*"]));
}
