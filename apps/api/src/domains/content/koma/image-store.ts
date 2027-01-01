import type { KomaSeries } from '@imsweb/contracts/koma';
import { createHash } from 'node:crypto';
import { komaPreview, previewRegion } from '@/domains/content/koma/preview';
import type { UploadedFile } from '@/ports/http';
import type { RuntimeServices } from '@/ports/runtime-services';
import { randomHex } from '@/utils/crypto/random';
import { validateUploadedImage } from '@/utils/media/image-upload';
import {
    komaImageObjectKey,
    komaThumbnailObjectKey,
} from '@/utils/storage/business-object-keys';
import { deleteObjectWithCompensation } from '@/utils/storage/delete-object';
import { invalidRequest } from '@/utils/validation/request-data';

const MAX_WIDTH = 1000;
const MAX_WEBP_SIDE = 16_383;

export interface StoredKomaImage {
    file: string;
    width: number;
    height: number;
    sourceHash: string;
}

/** 存一张成品：整条等比缩到 1000 宽以内，不裁；另存一张列表用的小图。 */
export async function storeKomaImage(
    runtime: RuntimeServices,
    series: KomaSeries,
    kind: string,
    comicId: string,
    image: UploadedFile,
): Promise<StoredKomaImage> {
    const { images, storage } = runtime;
    if (!images?.renderWebp || !storage) {
        throw new Error('Koma image services unavailable');
    }
    const preview = komaPreview(series, kind);
    const info = await validateUploadedImage(image, images, {
        fullDecode: false,
    });
    const scale = Math.min(1, MAX_WIDTH / info.width);
    if (info.height * scale > MAX_WEBP_SIDE) invalidRequest('图片太长，存不下');
    const page = await images
        .renderWebp(image.body, { width: MAX_WIDTH, quality: 80 })
        .catch(() => invalidRequest('图片内容损坏或无法解码'));
    const thumb = await images
        .renderWebp(image.body, {
            width: preview.width,
            quality: 60,
            region: previewRegion(preview, info.width, info.height),
        })
        .catch(() => invalidRequest('缩略图生成失败，请检查图片内容'));
    const file = `${series}-${comicId}-${Date.now()}-${randomHex(6)}.webp`;
    try {
        await storage.put(komaImageObjectKey(file), page.body, {
            contentType: 'image/webp',
            metadata: { kind: 'koma-image' },
        });
        await storage.put(komaThumbnailObjectKey(file), thumb.body, {
            contentType: 'image/webp',
            metadata: { kind: 'koma-thumbnail' },
        });
    } catch (error) {
        await deleteKomaImage(runtime, file);
        throw error;
    }
    return {
        file,
        width: page.width,
        height: page.height,
        sourceHash: createHash('sha256').update(image.body).digest('hex'),
    };
}

/** 清掉不再用到的图。目录这时已经存好，清理失败只记日志，不影响结果。 */
export async function deleteKomaImage(
    runtime: RuntimeServices,
    file: string | undefined,
): Promise<void> {
    if (!file) return;
    for (const key of [komaImageObjectKey(file), komaThumbnailObjectKey(file)]) {
        await deleteObjectWithCompensation(runtime, key).catch((error) =>
            console.warn(error),
        );
    }
}
