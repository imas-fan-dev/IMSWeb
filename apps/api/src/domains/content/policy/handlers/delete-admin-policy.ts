import type { AdminPolicyDeleteRequest, AdminPolicyDeleteResponse } from '@imsweb/contracts/policy';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import { deletePolicy, mutatePolicyDocument } from '@/domains/content/policy/content-store';
import { policyError } from '@/domains/content/policy/policy-error';
import { services } from '@/middleware/hono-context';
import type { AdminPolicyDeleteRequestContext } from '@/domains/content/policy/request';

export async function handleDeleteAdminPolicy(
    c: AdminPolicyDeleteRequestContext
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    try {
        const id = c.req.valid('param').id;
        const payload = c.req.valid('json');
        let deletedTitle = '';
        const result = await mutatePolicyDocument(storage, payload.revision, (document) => {
            deletedTitle = document.policies.find((policy) => policy.id === id)?.title ?? id;
            return deletePolicy(document, id);
        });
        await writeAudit(c, '删除网站政策条款', deletedTitle);
        return c.json({
            success: true,
            revision: result.revision
        } satisfies AdminPolicyDeleteResponse);
    } catch (error) {
        return policyError(c, error);
    }
}
