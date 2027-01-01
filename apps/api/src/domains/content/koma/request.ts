import {
    adminKomaComicMetadataSchema,
    adminKomaTranslationMetadataSchema,
    type AdminKomaComicMetadata,
    type AdminKomaTranslationMetadata,
} from '@imsweb/contracts/koma';
import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import { services } from '@/middleware/hono-context';
import type { UploadedFile } from '@/ports/http';
import { invalidRequest } from '@/utils/validation/request-data';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export type KomaSaveMode = 'create' | 'update';

export interface KomaUploadRequest<Metadata> {
    metadata: Metadata;
    image: UploadedFile | null;
}

export interface KomaComicUploadRequest
    extends KomaUploadRequest<AdminKomaComicMetadata> {
    mode?: KomaSaveMode;
}

async function parseUploadMultipart(
    c: Context<AppEnvironment>,
    options: { allowMode?: boolean } = {},
): Promise<{
    raw: unknown;
    image: UploadedFile | null;
    mode?: KomaSaveMode;
}> {
    const runtime = services(c);
    if (!runtime.uploads) throw new Error('Upload services unavailable');
    const maxFields = options.allowMode ? 2 : 1;
    const parsed = await runtime.uploads.parse(c.req.raw, {
        maxBytes: MAX_IMAGE_BYTES + 64 * 1024,
        fileFields: ['image'],
        maxFiles: 1,
        maxFields,
        maxParts: maxFields + 1,
    });
    let raw: unknown;
    try {
        raw = JSON.parse(parsed.fields.metadata ?? '');
    } catch {
        invalidRequest('四格资料必须为 JSON');
    }
    let mode: KomaSaveMode | undefined;
    if (options.allowMode && parsed.fields.mode !== undefined) {
        const value = parsed.fields.mode.trim();
        if (value === 'create' || value === 'update') {
            mode = value;
        } else if (value !== '') {
            invalidRequest('保存模式无效');
        }
    }
    const image = parsed.files.image;
    if (Array.isArray(image)) invalidRequest('一次只能传一张图');
    if (image && image.body.byteLength > MAX_IMAGE_BYTES) {
        invalidRequest('图片不能超过 10MB');
    }
    return { raw, image: image ?? null, mode };
}

export async function parseKomaTranslationRequest(
    c: Context<AppEnvironment>,
): Promise<KomaUploadRequest<AdminKomaTranslationMetadata>> {
    const { raw, image } = await parseUploadMultipart(c);
    const result = adminKomaTranslationMetadataSchema.safeParse(raw);
    if (!result.success) invalidRequest('四格资料填写有误');
    return { metadata: result.data, image };
}

export async function parseKomaComicRequest(
    c: Context<AppEnvironment>,
): Promise<KomaComicUploadRequest> {
    const { raw, image, mode } = await parseUploadMultipart(c, {
        allowMode: true,
    });
    const result = adminKomaComicMetadataSchema.safeParse(raw);
    if (!result.success) invalidRequest('四格资料填写有误');
    return { metadata: result.data, image, mode };
}
