import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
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
