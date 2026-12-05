// Types for the parts of Framer's runtime the entry files use.
// Framer supplies the real module when the component runs in a Framer project.
declare module 'framer' {
  export const ControlType: {
    readonly String: 'string';
    readonly Number: 'number';
    readonly Boolean: 'boolean';
    readonly Enum: 'enum';
    readonly Color: 'color';
    readonly Font: 'font';
    readonly ResponsiveImage: 'responsiveimage';
  };

  export const RenderTarget: {
    readonly canvas: 'CANVAS';
    readonly export: 'EXPORT';
    readonly thumbnail: 'THUMBNAIL';
    readonly preview: 'PREVIEW';
    current(): string;
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export function addPropertyControls(component: any, controls: Record<string, unknown>): void;
}
