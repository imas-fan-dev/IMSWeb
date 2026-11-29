import type { AdminPolicyMutation, AdminPolicyUpdateRequest } from '@imsweb/contracts/policy';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import {
    mutatePolicyDocument,
    updatePolicy
} from '@/domains/content/policy/content-store';
import { policyError } from '@/domains/content/policy/policy-error';
import { toAdminPolicy } from '@/domains/content/policy/response';
import { services } from '@/middleware/hono-context';
import type { AdminPolicyUpdateRequestContext } from '@/domains/content/policy/request';

export async function handleUpdateAdminPolicy(
    c: AdminPolicyUpdateRequestContext
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    try {
        const id = c.req.valid('param').id;
        const payload = c.req.valid('json');
        let updatedTitle = '';
        const result = await mutatePolicyDocument(storage, payload.revision, (document) => {
            const updated = updatePolicy(document, id, payload);
            updatedTitle = updated.policy.title;
            return updated.document;
        });
        const policy = result.document.policies.find((item) => item.id === id);
        if (!policy) throw new Error('Updated policy missing from document');
        await writeAudit(c, '更新网站政策条款', updatedTitle);
        return c.json({
            success: true,
            policy: toAdminPolicy(policy),
            revision: result.revision
        } satisfies AdminPolicyMutation);
    } catch (error) {
        return policyError(c, error);
    }
}
