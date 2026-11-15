/** Narrow shim: package typings for Geography `style` omit default/hover/pressed. */
declare module "react-simple-maps" {
  import type { ComponentType, CSSProperties, ReactNode } from "react";

  export const ComposableMap: ComponentType<{
    projectionConfig?: { scale?: number; center?: [number, number] };
    width?: number;
    height?: number;
    style?: CSSProperties;
    children?: ReactNode;
  }>;

  export const ZoomableGroup: ComponentType<{
    center?: [number, number];
    zoom?: number;
    children?: ReactNode;
  }>;

  export const Geographies: ComponentType<{
    geography: string;
    children: (data: {
      geographies: Array<{ rsmKey: string; id?: string | number }>;
    }) => ReactNode;
  }>;

  export const Geography: ComponentType<{
    geography: unknown;
    onMouseEnter?: () => void;
    onMouseLeave?: () => void;
    onClick?: () => void;
    style?: {
      default?: CSSProperties;
      hover?: CSSProperties;
      pressed?: CSSProperties;
    };
  }>;
}
