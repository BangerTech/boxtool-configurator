/** Canvas element of the editor, used for the print snapshot. Kept outside Scene so the 3D chunk stays lazy. */
export const sceneCanvas: { current: HTMLCanvasElement | null } = { current: null };
