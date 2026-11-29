import type { AdminPolicyCreateRequest, AdminPolicyMutation } from '@imsweb/contracts/policy';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import {
    createPolicy,
    mutatePolicyDocument
} from '@/domains/content/policy/content-store';
import { policyError } from '@/domains/content/policy/policy-error';
import { toAdminPolicy } from '@/domains/content/policy/response';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';

export async function handleCreateAdminPolicy(
    c: ValidatedRequestContext<AppEnvironment, 'json', AdminPolicyCreateRequest>
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    try {
        const payload = c.req.valid('json');
        let createdId = '';
        const result = await mutatePolicyDocument(storage, payload.revision, (document) => {
            const created = createPolicy(document, payload);
            createdId = created.policy.id;
            return created.document;
        });
        const policy = result.document.policies.find((item) => item.id === createdId);
        if (!policy) throw new Error('Created policy missing from document');
        await writeAudit(c, '新增网站政策条款', policy.title);
        return c.json({
            success: true,
            policy: toAdminPolicy(policy),
            revision: result.revision
        } satisfies AdminPolicyMutation);
    } catch (error) {
        return policyError(c, error);
    }
}
