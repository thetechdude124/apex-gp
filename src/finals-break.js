// The finals break (8-10 December 2026) is over and its gate is gone: nothing waits on the network or a
// clock before the game loads. Only this resolved promise is left, for a browser that still has the
// previous index.html cached and imports it by name.
export const finalsBreak = Promise.resolve();
