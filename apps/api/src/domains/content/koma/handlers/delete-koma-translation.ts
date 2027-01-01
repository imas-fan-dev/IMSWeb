import type { AdminKomaTranslationParams } from '@imsweb/contracts/koma';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import { updateKomaDocument } from '@/domains/content/koma/content-store';
import { isAddedKomaId } from '@/domains/content/koma/data';
import { deleteKomaImage } from '@/domains/content/koma/image-store';
import {
    komaMutationError,
    type KomaDeleteResponse,
} from '@/domains/content/koma/response';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';

/** 撤下一话的译文，包括静态页面自带的；原版照常显示。 */
export async function handleDeleteKomaTranslation(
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
    try {
        const file = await updateKomaDocument(storage, series, (document) => {
            const old = document.translations.find(
                (entry) => entry.id === comicId,
            );
            document.translations = document.translations.filter(
                (entry) => entry !== old,
            );
            if (!isAddedKomaId(comicId)) {
                document.withdrawn = [
                    ...new Set([...document.withdrawn, comicId]),
                ];
            }
            return old?.file;
        });
        await deleteKomaImage(runtime, file);
        await writeAudit(c, '撤下四格译文', `${series}/${comicId}`);
        return c.json({ success: true } satisfies KomaDeleteResponse);
    } catch (error) {
        return komaMutationError(c, error, '译文撤下失败');
    }
}
