// The reads this site shares with every other agent site through its action bridge. Public trial data only: no patient data.
import { READS } from "../peer-data.js";
export function registerActions(actions) {
  for (const r of READS) actions.register({ ...r, effect: "read", availability: "bridge", callerOrigins: ["*"] });
}
