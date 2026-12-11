// Shared with every site through the action bridge.
import { libraryReadAction } from "../../lib/library-actions.js";
export function registerActions(actions) {
  actions.register(libraryReadAction("bridge", ["*"]));
}
