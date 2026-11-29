import type {
    AdminCatalogCharacterStatusRequest,
    AdminCatalogMutation,
} from '@imsweb/contracts/catalog';
import type { CatalogJsonContext } from '@/domains/admin/catalog/request';
import { catalogError } from '@/domains/admin/catalog/response';
import { catalogRepository } from '@/middleware/hono-context';
import { writeAudit } from '@/domains/admin/audit/write-audit';

export async function handleSetAdminCatalogCharacterStatus(
    c: CatalogJsonContext<AdminCatalogCharacterStatusRequest>,
): Promise<Response> {
    try {
        const input = c.req.valid('json');
        await catalogRepository(c).setCharacterRetired(input);
        await writeAudit(
            c,
            input.retired
                ? 'catalog_character_retire'
                : 'catalog_character_restore',
            String(input.ownerId),
        );
        return c.json({ success: true } satisfies AdminCatalogMutation);
    } catch (error) {
        return catalogError(c, error);
    }
}
