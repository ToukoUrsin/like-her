// The page's own copy of the shared action, for the chat on this page.
import { libraryAction } from "../lib/library-actions.js";
export function registerActions(actions) {
  actions.register(libraryAction("local-only"));
}
