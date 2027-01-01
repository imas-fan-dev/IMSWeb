export interface ImageInfo {
    format: string;
    width: number;
    height: number;
    contentType: string;
}

export interface ImageInputOptions {
    maxInputPixels?: number;
}

export interface ImageValidationOptions extends ImageInputOptions {
    fullDecode?: boolean;
}

export interface WebpConversionOptions extends ImageInputOptions {
    maxOutputPixels?: number;
}

export interface ImageRegion {
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface WebpRenderOptions extends ImageInputOptions {
    width: number;
    quality: number;
    region?: ImageRegion;
}

export interface RenderedWebp {
    body: Uint8Array;
    width: number;
    height: number;
}

export class ImagePixelLimitError extends Error {
    constructor(readonly maxPixels: number) {
        super(`Input image exceeds ${maxPixels} pixel limit`);
        this.name = 'ImagePixelLimitError';
    }
}

export interface ImageProcessor {
    validate(
        body: Uint8Array,
        declaredType?: string,
        options?: ImageValidationOptions
    ): Promise<ImageInfo>;
    toWebp(
        body: Uint8Array,
        quality?: number,
        options?: WebpConversionOptions
    ): Promise<Uint8Array>;
    thumbnailPng(body: Uint8Array, width: number, height: number): Promise<Uint8Array>;
    resizeJpeg(
        body: Uint8Array,
        width: number,
        height: number,
        options?: ImageInputOptions
    ): Promise<Uint8Array>;
    /**
     * Mean colour of the artwork's most saturated hue family, as `#rrggbb`.
     * Optional so that lightweight image stand-ins keep working; callers must
     * fall back to the series colour when it is missing or returns null.
     */
    dominantColor?(body: Uint8Array): Promise<string | null>;
    /**
     * Scales the artwork to `width` (never enlarging) and re-encodes it as webp.
     * Optional so lightweight stand-ins keep working; readers that need a sized
     * copy refuse the request when it is missing.
     */
    resizeWebp?(
        body: Uint8Array,
        width: number,
        options?: ImageInputOptions
    ): Promise<Uint8Array>;
    /**
     * Puts the artwork on a white background, optionally cuts out `region`,
     * scales it to at most `width` and reports the resulting size. Optional so
     * lightweight stand-ins keep working; callers refuse the upload when it is
     * missing.
     */
    renderWebp?(body: Uint8Array, options: WebpRenderOptions): Promise<RenderedWebp>;
    /**
     * Turns the artwork by a multiple of 90 degrees and re-encodes it. Optional
     * so lightweight stand-ins keep working; callers refuse the operation when
     * it is missing instead of writing an unrotated object.
     */
    rotate?(body: Uint8Array, degrees: number): Promise<Uint8Array>;
}

export interface MediaServices {
    images: ImageProcessor;
}
