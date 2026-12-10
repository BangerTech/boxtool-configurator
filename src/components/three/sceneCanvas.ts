/** Canvas element of the editor, used for the PDF and the link preview. Kept outside Scene so the 3D chunk stays lazy. */
export const sceneCanvas: { current: HTMLCanvasElement | null } = { current: null };

/** Last link preview (JPEG data URL), taken when the 3D view closes so later steps without a canvas still have one. */
export const scenePreview: { current: string | null } = { current: null };
