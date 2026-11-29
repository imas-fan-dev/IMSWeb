import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import type { EditorialRepository } from '@/ports/repositories';
import { services } from '@/middleware/hono-context';
import { deleteObjectWithCompensation } from '@/utils/storage/delete-object';

/**
 * Removes the stored files behind article assets after the article row (and its
 * article_assets cascade) has been deleted. Cleanup is best effort so a storage
 * failure cannot turn a committed deletion into an error response.
 */
export async function deleteArticleAssetObjects(
    c: Context<AppEnvironment>,
    assets: readonly Record<string, unknown>[]
): Promise<void> {
    for (const asset of assets) {
        const key = asset.object_key;
        if (!key) continue;
        try {
            await deleteObjectWithCompensation(services(c), String(key));
        } catch (error) {
            console.error('Failed to clean article asset for committed deletion', {
                key,
                error
            });
        }
    }
}

/**
 * Recycles the previous cover asset after a committed article update. The
 * asset row is deleted first; the stored object is then removed with the same
 * compensation path used by article deletion. Best effort, because the update
 * has already committed and a cleanup failure must not fail the response.
 */
export async function deleteReplacedCoverAsset(
    c: Context<AppEnvironment>,
    repository: Pick<EditorialRepository, 'listArticleAssets' | 'deleteArticleAsset'>,
    articleId: number,
    previousCoverUrl: unknown,
    nextCoverUrl: unknown,
    bodyJson: unknown
): Promise<void> {
    const previous = typeof previousCoverUrl === 'string' ? previousCoverUrl : null;
    const next = typeof nextCoverUrl === 'string' ? nextCoverUrl : null;
    if (!previous || previous === next) return;
    // A cover asset may also be embedded in the body; keep it in that case.
    if (JSON.stringify(bodyJson ?? null).includes(previous)) return;
    try {
        const assets = await repository.listArticleAssets(articleId);
        const asset = assets.find(
            (item) => item.asset_usage === 'cover' && item.public_path === previous
        );
        if (!asset) return;
        const deleted = await repository.deleteArticleAsset(articleId, Number(asset.id));
        const key = deleted?.object_key ?? asset.object_key;
        if (key) await deleteObjectWithCompensation(services(c), String(key));
    } catch (error) {
        console.error('Failed to recycle replaced cover asset', {
            articleId,
            previous,
            error
        });
    }
}
