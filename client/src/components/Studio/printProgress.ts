/**
 * One count for the whole of preparing the print view.
 *
 * Loading the photos and baking them are two passes over the same pictures, and
 * counting each from nothing showed a number that reached 1099, fell to 0 and
 * climbed to 1099 again. Here the second pass carries on from where the first
 * stopped, so the number only ever goes up.
 *
 * The total is not known until the photos are in and it is clear how many need
 * baking, so until then it is taken to be twice the photos, and it settles to
 * the real figure when the second pass starts.
 */
export function preparingCount(show: (done: number, total: number) => void) {
  let loaded = 0;
  return {
    load: (done: number, total: number) => {
      loaded = total;
      show(done, total * 2);
    },
    bake: (done: number, total: number) => show(loaded + done, loaded + total),
  };
}
