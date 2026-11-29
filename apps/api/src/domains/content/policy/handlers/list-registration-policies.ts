import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import type { RegistrationPolicyList } from '@imsweb/contracts/policy';
import { readPolicyDocument } from '@/domains/content/policy/content-store';
import { renderArticleBody } from '@/utils/content/article-document';
import { services } from '@/middleware/hono-context';

export async function handleListRegistrationPolicies(
    c: Context<AppEnvironment>
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    const snapshot = await readPolicyDocument(storage);
    const selected = new Set(snapshot.document.registrationPolicyIds);
    c.header('Cache-Control', 'no-cache');
    return c.json({
        registrationConsentEnabled: snapshot.document.registrationConsentEnabled,
        policies: snapshot.document.policies
            .filter((policy) => selected.has(policy.id))
            .map((policy) => ({
                id: policy.id,
                title: policy.title,
                html: renderArticleBody(policy.body),
                updatedAt: policy.updatedAt
            }))
    } satisfies RegistrationPolicyList);
}
