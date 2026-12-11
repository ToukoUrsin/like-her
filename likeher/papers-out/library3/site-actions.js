// The page's own copy of the shared action.
import { libraryReadAction } from "../lib/library-actions.js";
export function registerActions(actions) {
  actions.register(libraryReadAction("local-only"));
}
