/// <reference types="vite/client" />

declare module 'utif' {
  export function decode(buffer: ArrayBuffer): Array<{ width: number; height: number }>;
  export function decodeImage(buffer: ArrayBuffer, ifd: { width: number; height: number }): void;
  export function toRGBA8(ifd: { width: number; height: number }): Uint8Array;
  export function encodeImage(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): ArrayBuffer;
}

declare module 'gifenc' {
  export function quantize(rgba: Uint8ClampedArray | Uint8Array, maxColors: number): number[][];
  export function applyPalette(rgba: Uint8ClampedArray | Uint8Array, palette: number[][]): Uint8Array;
  export function GIFEncoder(): {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: { palette?: number[][] }): void;
    finish(): void;
    bytes(): Uint8Array;
  };
}

declare module 'papaparse' {
  const Papa: {
    parse<T = Record<string, unknown>>(
      input: string,
      config?: Record<string, unknown>
    ): { data: T[]; errors: Array<{ message: string }> };
    unparse(data: unknown[], config?: Record<string, unknown>): string;
  };
  export default Papa;
}

declare module 'js-yaml' {
  export function load(str: string): unknown;
  export function dump(obj: unknown, opts?: Record<string, unknown>): string;
}

declare module 'turndown' {
  export default class TurndownService {
    constructor(opts?: Record<string, unknown>);
    turndown(html: string): string;
  }
}

declare module 'pako' {
  export function gzip(data: Uint8Array, opts?: { level?: number }): Uint8Array;
  export function ungzip(data: Uint8Array): Uint8Array;
}

declare module '@breezystack/lamejs' {
  export class Mp3Encoder {
    constructor(channels: number, sampleRate: number, kbps: number);
    encodeBuffer(left: Int16Array, right?: Int16Array): Int8Array;
    flush(): Int8Array;
  }
}
