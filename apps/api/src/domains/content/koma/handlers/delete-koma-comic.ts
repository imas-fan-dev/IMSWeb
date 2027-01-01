import type { AdminKomaComicParams } from '@imsweb/contracts/koma';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import { updateKomaDocument } from '@/domains/content/koma/content-store';
import { addedKomaId, isAddedKomaId } from '@/domains/content/koma/data';
import { deleteKomaImage } from '@/domains/content/koma/image-store';
import {
    komaMutationError,
    type KomaDeleteResponse,
} from '@/domains/content/koma/response';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';
import { invalidRequest } from '@/utils/validation/request-data';

const MIGRATE_HEADER = 'x-koma-migrate-translation-to';
const COMIC_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function parseMigrateTarget(raw: string | undefined): string | null {
    const value = raw?.trim();
    if (!value) return null;
    if (
        value.length > 80 ||
        !COMIC_ID_PATTERN.test(value) ||
        isAddedKomaId(value)
    ) {
        invalidRequest('译文迁移目标编号无效');
    }
    return value;
}

/**
 * 删掉后台新增的一话，连同它的译文；若指定了静态目录目标，则把译文原子迁移保留。
 * 目标已有后台译文或译文已撤下时不迁移：删除不能顶掉现行译文，也不能让下架的译文重新公开。
 */
export async function handleDeleteKomaComic(
    c: ValidatedRequestContext<AppEnvironment, 'param', AdminKomaComicParams>,
): Promise<Response> {
    const runtime = services(c);
    const { storage } = runtime;
    if (!storage) throw new Error('Object storage unavailable');
    const { series, kind, number } = c.req.valid('param');
    const id = addedKomaId(kind, number);
    try {
        const migrateTo = parseMigrateTarget(c.req.header(MIGRATE_HEADER));
        const { files, migrated } = await updateKomaDocument(
            storage,
            series,
            (document, now) => {
                const goneComics = document.comics.filter(
                    (entry) => entry.id === id,
                );
                const oldTranslation = document.translations.find(
                    (entry) => entry.id === id,
                );
                document.comics = document.comics.filter(
                    (entry) => entry.id !== id,
                );
                document.translations = document.translations.filter(
                    (entry) => entry.id !== id,
                );
                let didMigrate = false;
                if (migrateTo && oldTranslation) {
                    const targetSettled =
                        document.withdrawn.includes(migrateTo) ||
                        document.translations.some(
                            (entry) => entry.id === migrateTo,
                        );
                    if (!targetSettled) {
                        document.translations.push({
                            ...oldTranslation,
                            id: migrateTo,
                            updatedAt: now,
                        });
                        didMigrate = true;
                    }
                }
                const keptFiles = new Set([
                    ...document.comics.map((entry) => entry.file),
                    ...document.translations.map((entry) => entry.file),
                ]);
                const candidates = [
                    ...goneComics.map((entry) => entry.file),
                    ...(!didMigrate && oldTranslation
                        ? [oldTranslation.file]
                        : []),
                ];
                return {
                    files: candidates.filter((file) => !keptFiles.has(file)),
                    migrated: didMigrate,
                };
            },
        );
        for (const file of files) await deleteKomaImage(runtime, file);
        await writeAudit(
            c,
            '删除四格漫画',
            migrated
                ? `${series}/${id}（译文迁至 ${migrateTo}）`
                : `${series}/${id}`,
        );
        return c.json({ success: true } satisfies KomaDeleteResponse);
    } catch (error) {
        return komaMutationError(c, error, '四格删除失败');
    }
}
