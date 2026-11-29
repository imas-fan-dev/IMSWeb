import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import type { PublicPolicyList } from '@imsweb/contracts/policy';
import { readPolicyDocument } from '@/domains/content/policy/content-store';
import { renderArticleBody } from '@/utils/content/article-document';
import { services } from '@/middleware/hono-context';

export async function handleListPublicPolicies(
    c: Context<AppEnvironment>
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    const snapshot = await readPolicyDocument(storage);
    c.header('Cache-Control', 'no-cache');
    return c.json({
        policies: snapshot.document.policies.map((policy) => ({
            id: policy.id,
            title: policy.title,
            html: renderArticleBody(policy.body),
            updatedAt: policy.updatedAt
        }))
    } satisfies PublicPolicyList);
}
