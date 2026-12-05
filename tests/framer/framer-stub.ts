// Test stand-in for Framer's runtime module, wired in through vitest's `framer` alias.
export const ControlType = {
  String: 'string',
  Number: 'number',
  Boolean: 'boolean',
  Enum: 'enum',
  Color: 'color',
  Font: 'font',
  ResponsiveImage: 'responsiveimage',
} as const;

let target = 'PREVIEW';

export const RenderTarget = {
  canvas: 'CANVAS',
  export: 'EXPORT',
  thumbnail: 'THUMBNAIL',
  preview: 'PREVIEW',
  current: () => target,
} as const;

/** Test helper: choose what RenderTarget.current() returns. */
export function setRenderTarget(value: string): void {
  target = value;
}

export const registeredControls = new Map<unknown, Record<string, unknown>>();

export function addPropertyControls(component: unknown, controls: Record<string, unknown>): void {
  registeredControls.set(component, controls);
}
