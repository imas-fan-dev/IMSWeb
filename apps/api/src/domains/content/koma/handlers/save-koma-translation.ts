import type { AdminKomaTranslationParams } from '@imsweb/contracts/koma';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import {
    readKomaDocument,
    updateKomaDocument,
} from '@/domains/content/koma/content-store';
import {
    adminKomaEntry,
    isAddedKomaId,
    type StoredKomaTranslation,
} from '@/domains/content/koma/data';
import {
    deleteKomaImage,
    storeKomaImage,
    type StoredKomaImage,
} from '@/domains/content/koma/image-store';
import { komaPreview } from '@/domains/content/koma/preview';
import { parseKomaTranslationRequest } from '@/domains/content/koma/request';
import {
    komaMutationError,
    type KomaTranslationSaveResponse,
} from '@/domains/content/koma/response';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';
import { invalidRequest } from '@/utils/validation/request-data';

/** 给一话上传或更换译文；不带图片时只改中文标题。 */
export async function handleSaveKomaTranslation(
    c: ValidatedRequestContext<
        AppEnvironment,
        'param',
        AdminKomaTranslationParams
    >,
): Promise<Response> {
    const runtime = services(c);
    const { storage } = runtime;
    if (!storage) throw new Error('Object storage unavailable');
    const { series, comicId } = c.req.valid('param');
    let uploaded: StoredKomaImage | null = null;
    try {
        const { metadata, image } = await parseKomaTranslationRequest(c);
        komaPreview(series, metadata.kind);
        if (isAddedKomaId(comicId)) {
            const snapshot = await readKomaDocument(storage, series);
            if (!snapshot.comics.some((comic) => comic.id === comicId)) {
                invalidRequest('这一话已经删掉了，不能再传译文');
            }
        }
        if (image) {
            uploaded = await storeKomaImage(
                runtime,
                series,
                metadata.kind,
                comicId,
                image,
            );
        }
        const { saved, replaced } = await updateKomaDocument(
            storage,
            series,
            (document, now) => {
                if (
                    isAddedKomaId(comicId) &&
                    !document.comics.some((comic) => comic.id === comicId)
                ) {
                    invalidRequest('这一话已经删掉了，不能再传译文');
                }
                const at = document.translations.findIndex(
                    (entry) => entry.id === comicId,
                );
                const old = document.translations[at];
                const picture = uploaded ?? old;
                if (!picture) invalidRequest('还没有译文，请选一张图');
                const entry: StoredKomaTranslation = {
                    id: comicId,
                    title: metadata.title,
                    file: picture.file,
                    width: picture.width,
                    height: picture.height,
                    sourceHash: picture.sourceHash,
                    updatedAt: now,
                };
                if (old) document.translations[at] = entry;
                else document.translations.push(entry);
                document.withdrawn = document.withdrawn.filter(
                    (id) => id !== comicId,
                );
                return {
                    saved: entry,
                    replaced: uploaded ? old?.file : undefined,
                };
            },
        );
        uploaded = null;
        await deleteKomaImage(runtime, replaced);
        await writeAudit(
            c,
            '更新四格译文',
            `${series}/${comicId} ${saved.title}`.trim(),
        );
        return c.json({
            success: true,
            translation: adminKomaEntry(saved),
        } satisfies KomaTranslationSaveResponse);
    } catch (error) {
        await deleteKomaImage(runtime, uploaded?.file);
        return komaMutationError(c, error, '译文保存失败');
    }
}
