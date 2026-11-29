import type { AdminPolicy } from '@imsweb/contracts/policy';
import type { SitePolicy } from '@/domains/content/policy/data';
import { renderArticleBody } from '@/utils/content/article-document';

/** Admin payload keeps the editable TipTap document and adds rendered HTML for previews. */
export function toAdminPolicy(policy: SitePolicy): AdminPolicy {
    return {
        ...policy,
        html: renderArticleBody(policy.body)
    };
}
