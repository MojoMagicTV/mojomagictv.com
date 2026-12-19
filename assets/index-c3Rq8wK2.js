/* myride fix (push256): compatibility shim. The My Ride / screenplay / white-room lazy chunks import
   index-c3Rq8wK2.js; re-export the shared bindings from the current live entry bundle index-783b4004.js
   (already loaded by index.html), so nothing runs twice and zero 404s occur. */
/* push275: import the entry WITH the same ?v=271 query that index.html uses, so the lazy
   My Ride / screenplay / white-room chunks share the already-loaded module instance instead of
   evaluating a second copy of the whole app (second AudioContext = second Soaring; rebuilt Off Camera). */
export { a, i, n, r, t } from "./index-783b4004.js?v=275";
