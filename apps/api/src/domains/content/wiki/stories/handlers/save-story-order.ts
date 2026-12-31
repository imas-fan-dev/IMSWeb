import type { Env } from 'hono';
import {
    authorizeWikiWrite,
    wikiErrorBody,
    wikiJson,
    wikiMessageOf,
    wikiStatusOf,
    writeWikiAudit,
    type WikiServicesResolver
} from '@/domains/content/wiki/handler-support';
import { requireWikiServices } from '@/domains/content/wiki/service';
import type {
    WikiCategoryCreateParams,
    WikiStoryOrderRequest,
    WikiValidatedInput
} from '@/domains/content/wiki/request';
import type { WikiRouteHandler } from '@/domains/content/wiki/response';

export function createHandleSaveWikiStoryOrder<E extends Env>(
    resolveServices: WikiServicesResolver<E>
): WikiRouteHandler<E,
    WikiValidatedInput<'param', WikiCategoryCreateParams> &
    WikiValidatedInput<'json', WikiStoryOrderRequest>
> {
    return async (context) => {
        const services = await resolveServices(context);
        const unauthorized = await authorizeWikiWrite(context, services);
        if (unauthorized) return unauthorized;
        requireWikiServices(services, ['story']);
        try {
            const { agencyId, idolId } = context.req.valid('param');
            const { categoryId, ids, expectedIds } = context.req.valid('json');
            const idol = await services.story!.findIdolById(idolId);
            if (!idol || idol.agency_id !== agencyId) {
                throw Object.assign(new Error('内容页不属于所选企划'), { status: 404 });
            }
            const result = await services.story!.saveWikiStoryOrder({
                agencyId,
                idolId,
                categoryId,
                ids,
                expectedIds
            });
            if (result.status === 'conflict') {
                return wikiJson(
                    wikiErrorBody('分类或卡片已被其他操作更新，请按最新内容重新排序'),
                    409
                );
            }
            await writeWikiAudit(
                context,
                services,
                categoryId === null ? '调整 Wiki 分类顺序' : '调整 Wiki 卡片顺序',
                `agency_id=${agencyId};idol_id=${idolId}` +
                    (categoryId === null ? '' : `;category_id=${categoryId}`)
            );
            return wikiJson({ status: 'success' });
        } catch (error) {
            return wikiJson(
                wikiErrorBody(wikiMessageOf(error, '保存顺序失败')),
                wikiStatusOf(error)
            );
        }
    };
}
