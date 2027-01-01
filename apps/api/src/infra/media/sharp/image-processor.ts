import sharp from 'sharp';
import { pickAccentFromPixels } from '@/infra/media/sharp/accent';
import {
    ImagePixelLimitError,
    type ImageInfo,
    type ImageInputOptions,
    type ImageProcessor,
    type ImageValidationOptions,
    type RenderedWebp,
    type WebpConversionOptions,
    type WebpRenderOptions
} from '@/ports/media';
import { mimeMatchesImageInfo } from '@/utils/media/image-upload';

const MIME_BY_FORMAT: Record<string, string> = {
    avif: 'image/avif', bmp: 'image/bmp', gif: 'image/gif',
    heif: 'image/heif', jpeg: 'image/jpeg', jpg: 'image/jpeg',
    png: 'image/png', tiff: 'image/tiff', webp: 'image/webp'
};

const DEFAULT_MAX_INPUT_PIXELS = 40_000_000;

function maxInputPixels(options?: ImageInputOptions): number {
    const limit = options?.maxInputPixels ?? DEFAULT_MAX_INPUT_PIXELS;
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Invalid input pixel limit');
    return limit;
}

function inputOptions(limitInputPixels: number) {
    return { failOn: 'error' as const, limitInputPixels };
}

function throwImageError(error: unknown, limit: number): never {
    if (error instanceof Error && error.message.includes('Input image exceeds pixel limit')) {
        throw new ImagePixelLimitError(limit);
    }
    throw error;
}

function scaledDimensions(
    width: number,
    height: number,
    maxOutputPixels: number
): { width: number; height: number } | null {
    if (!Number.isSafeInteger(maxOutputPixels) || maxOutputPixels < 1) {
        throw new Error('Invalid output pixel limit');
    }
    const pixels = width * height;
    if (pixels <= maxOutputPixels) return null;
    const scale = Math.sqrt(maxOutputPixels / pixels);
    return {
        width: Math.max(1, Math.floor(width * scale)),
        height: Math.max(1, Math.floor(height * scale))
    };
}

export class SharpImageProcessor implements ImageProcessor {
    async validate(
        body: Uint8Array,
        declaredType?: string,
        options?: ImageValidationOptions
    ): Promise<ImageInfo> {
        const limit = maxInputPixels(options);
        try {
            const image = sharp(body, inputOptions(limit));
            const metadata = await image.metadata();
            if (!metadata.format || !metadata.width || !metadata.height) throw new Error('无效图片');
            if (options?.fullDecode !== false) await image.clone().toBuffer();
            const contentType = MIME_BY_FORMAT[metadata.format];
            if (!contentType) throw new Error('不支持的图片格式');
            const info = {
                format: metadata.format,
                width: metadata.autoOrient?.width ?? metadata.width,
                height: metadata.autoOrient?.height ?? metadata.height,
                contentType
            };
            if (declaredType && !mimeMatchesImageInfo(declaredType, info)) {
                throw new Error('图片类型与内容不匹配');
            }
            return info;
        } catch (error) {
            throwImageError(error, limit);
        }
    }

    async toWebp(
        body: Uint8Array,
        quality = 85,
        options?: WebpConversionOptions
    ): Promise<Uint8Array> {
        const limit = maxInputPixels(options);
        try {
            const probe = sharp(body, inputOptions(limit));
            const metadata = await probe.metadata();
            const animated = (metadata.pages ?? 1) > 1;
            const image = animated
                ? sharp(body, { ...inputOptions(limit), animated: true })
                : probe;
            let dimensions: { width: number; height: number } | null = null;
            if (options?.maxOutputPixels !== undefined) {
                dimensions = scaledDimensions(
                    metadata.autoOrient.width,
                    metadata.autoOrient.height,
                    options.maxOutputPixels
                );
            }
            // sharp refuses rotate() on multi-page images; autoOrient() applies
            // the same EXIF orientation while keeping every animation frame.
            const oriented = animated ? image.autoOrient() : image.rotate();
            const output = dimensions
                ? oriented.resize(dimensions.width, dimensions.height, {
                    fit: 'inside',
                    withoutEnlargement: true
                })
                : oriented;
            return new Uint8Array(await output.webp({ quality }).toBuffer());
        } catch (error) {
            throwImageError(error, limit);
        }
    }

    async rotate(body: Uint8Array, degrees: number): Promise<Uint8Array> {
        if (!Number.isInteger(degrees) || degrees % 90 !== 0) {
            throw new Error('旋转角度必须是 90 的倍数');
        }
        return sharp(body, { failOn: 'error' })
            .rotate(degrees)
            .webp({ quality: 92 })
            .toBuffer();
    }

    async thumbnailPng(body: Uint8Array, width: number, height: number): Promise<Uint8Array> {
        return new Uint8Array(await sharp(body, inputOptions(DEFAULT_MAX_INPUT_PIXELS))
            .resize(width, height, { fit: 'cover', position: 'center' })
            .png({ quality: 80 }).toBuffer());
    }

    async resizeJpeg(
        body: Uint8Array,
        width: number,
        height: number,
        options?: ImageInputOptions
    ): Promise<Uint8Array> {
        return new Uint8Array(await sharp(body, inputOptions(maxInputPixels(options)))
            .resize({ width, height, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 80 }).toBuffer());
    }

    async resizeWebp(
        body: Uint8Array,
        width: number,
        options?: ImageInputOptions
    ): Promise<Uint8Array> {
        const limit = maxInputPixels(options);
        const probe = sharp(body, inputOptions(limit));
        const metadata = await probe.metadata();
        const animated = (metadata.pages ?? 1) > 1;
        const image = animated
            ? sharp(body, { ...inputOptions(limit), animated: true })
            : probe;
        return new Uint8Array(await image
            .resize({ width, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 82 }).toBuffer());
    }

    async renderWebp(
        body: Uint8Array,
        { width, quality, region, ...input }: WebpRenderOptions
    ): Promise<RenderedWebp> {
        const image = sharp(body, inputOptions(maxInputPixels(input))).rotate();
        if (region) image.extract(region);
        const { data, info } = await image
            .flatten({ background: '#ffffff' })
            .resize({ width, withoutEnlargement: true })
            .webp({ quality })
            .toBuffer({ resolveWithObject: true });
        return { body: new Uint8Array(data), width: info.width, height: info.height };
    }

    async dominantColor(body: Uint8Array): Promise<string | null> {
        // Downsampling first keeps a 40 MP upload cheap: the hue histogram of a
        // 48x48 thumbnail is the same colour family as the original artwork.
        const { data, info } = await sharp(body, inputOptions(maxInputPixels()))
            .resize({ width: 48, height: 48, fit: 'inside', withoutEnlargement: true })
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
        return pickAccentFromPixels(new Uint8Array(data), info.channels);
    }
}
