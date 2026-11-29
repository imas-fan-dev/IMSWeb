import type { AdminPolicyOrderRequest, AdminPolicyOrderResponse } from '@imsweb/contracts/policy';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import { mutatePolicyDocument } from '@/domains/content/policy/content-store';
import { orderedPolicyIds } from '@/domains/content/policy/data';
import { policyError } from '@/domains/content/policy/policy-error';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';

export async function handleReorderAdminPolicies(
    c: ValidatedRequestContext<AppEnvironment, 'json', AdminPolicyOrderRequest>
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    try {
        const payload = c.req.valid('json');
        const result = await mutatePolicyDocument(storage, payload.revision, (document) => {
            const policyIds = orderedPolicyIds(document, payload.policyIds);
            const byId = new Map(document.policies.map((policy) => [policy.id, policy]));
            return {
                ...document,
                policies: policyIds.map((id) => byId.get(id)!)
            };
        });
        await writeAudit(c, '调整网站政策顺序', result.document.policies.map((policy) => policy.title).join(' / '));
        return c.json({
            success: true,
            policyIds: result.document.policies.map((policy) => policy.id),
            revision: result.revision
        } satisfies AdminPolicyOrderResponse);
    } catch (error) {
        return policyError(c, error);
    }
}
