import type { EditorialIdRequestContext } from '@/domains/content/editorial/request';
import type {
    EditorialErrorResponse,
    EditorialMutationResponse
} from '@/domains/content/editorial/response';
import { deleteArticleAssetObjects } from '@/domains/content/editorial/assets/cleanup-article-assets';
import { editorialRepository } from '@/middleware/hono-context';

export async function handleDeleteChronicleEntry(
    c: EditorialIdRequestContext
): Promise<Response> {
    const { id } = c.req.valid('param');
    const repository = editorialRepository(c);
    const assets = await repository.listArticleAssets(id);
    const deleted = await repository.deleteEditorialChronicle(id);
    if (!deleted) return c.json({ error: '编年史不存在' } satisfies EditorialErrorResponse, 404);
    await deleteArticleAssetObjects(c, assets);
    return c.json({ success: true } satisfies EditorialMutationResponse);
}
