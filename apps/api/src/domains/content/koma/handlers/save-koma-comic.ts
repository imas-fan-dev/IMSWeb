import type { AdminKomaComicParams } from '@imsweb/contracts/koma';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import {
    readKomaDocument,
    updateKomaDocument,
} from '@/domains/content/koma/content-store';
import {
    addedKomaId,
    adminKomaEntry,
    type StoredKomaComic,
} from '@/domains/content/koma/data';
import {
    deleteKomaImage,
    storeKomaImage,
    type StoredKomaImage,
} from '@/domains/content/koma/image-store';
import { komaPreview } from '@/domains/content/koma/preview';
import { parseKomaComicRequest } from '@/domains/content/koma/request';
import {
    komaMutationError,
    type KomaComicSaveResponse,
} from '@/domains/content/koma/response';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';
import { invalidRequest } from '@/utils/validation/request-data';

/** 新增一话，或修改后台新增过的一话；不带图片时只改资料。 */
export async function handleSaveKomaComic(
    c: ValidatedRequestContext<AppEnvironment, 'param', AdminKomaComicParams>,
): Promise<Response> {
    const runtime = services(c);
    const { storage } = runtime;
    if (!storage) throw new Error('Object storage unavailable');
    const { series, kind, number } = c.req.valid('param');
    const id = addedKomaId(kind, number);
    let uploaded: StoredKomaImage | null = null;
    try {
        const { metadata, image, mode } = await parseKomaComicRequest(c);
        komaPreview(series, kind);
        if (mode) {
            const snapshot = await readKomaDocument(storage, series);
            const exists = snapshot.comics.some((entry) => entry.id === id);
            if (mode === 'create' && exists) {
                throw Object.assign(
                    new Error('这一话已经有了，请刷新列表后再编辑'),
                    { status: 409 },
                );
            }
            if (mode === 'update' && !exists) {
                throw Object.assign(
                    new Error('这一话已经不存在，可能已被其他人删除'),
                    { status: 404 },
                );
            }
        }
        if (image) {
            uploaded = await storeKomaImage(runtime, series, kind, id, image);
        }
        const { saved, replaced } = await updateKomaDocument(
            storage,
            series,
            (document, now) => {
                const at = document.comics.findIndex((entry) => entry.id === id);
                const old = document.comics[at];
                if (mode === 'create' && old) {
                    throw Object.assign(
                        new Error('这一话已经有了，请刷新列表后再编辑'),
                        { status: 409 },
                    );
                }
                if (mode === 'update' && !old) {
                    throw Object.assign(
                        new Error('这一话已经不存在，可能已被其他人删除'),
                        { status: 404 },
                    );
                }
                const picture = uploaded ?? old;
                if (!picture) invalidRequest('新增四格要选一张图');
                const entry: StoredKomaComic = {
                    id,
                    kind,
                    number,
                    title: metadata.title,
                    cast: [...new Set(metadata.cast)],
                    date: metadata.date,
                    file: picture.file,
                    width: picture.width,
                    height: picture.height,
                    sourceHash: picture.sourceHash,
                    updatedAt: now,
                };
                if (old) document.comics[at] = entry;
                else document.comics.push(entry);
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
            '更新四格漫画',
            `${series}/${id} ${saved.title}`.trim(),
        );
        return c.json({
            success: true,
            comic: adminKomaEntry(saved),
        } satisfies KomaComicSaveResponse);
    } catch (error) {
        await deleteKomaImage(runtime, uploaded?.file);
        return komaMutationError(c, error, '四格保存失败');
    }
}
