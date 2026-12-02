/* Fitting the whole board leaves room for the toolbar row at the top of the board (two rows on a narrow
   screen), so no card ends up under the buttons. */
export const FIT_PADDING = { top: "104px", right: "40px", bottom: "40px", left: "40px" } as const;
export const fitAll = { padding: FIT_PADDING, maxZoom: 1 };
