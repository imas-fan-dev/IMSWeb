import type {
    AdminPolicyRegistrationRequest,
    AdminPolicyRegistrationResponse
} from '@imsweb/contracts/policy';
import type { AppEnvironment } from '@/app';
import { writeAudit } from '@/domains/admin/audit/write-audit';
import { mutatePolicyDocument } from '@/domains/content/policy/content-store';
import { orderedRegistrationIds } from '@/domains/content/policy/data';
import { policyError } from '@/domains/content/policy/policy-error';
import { services } from '@/middleware/hono-context';
import type { ValidatedRequestContext } from '@/middleware/request-validation';

export async function handleSetRegistrationPolicies(
    c: ValidatedRequestContext<AppEnvironment, 'json', AdminPolicyRegistrationRequest>
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    try {
        const payload = c.req.valid('json');
        const result = await mutatePolicyDocument(storage, payload.revision, (document) => ({
            ...document,
            registrationPolicyIds: orderedRegistrationIds(document, payload.policyIds),
            registrationConsentEnabled: payload.registrationConsentEnabled
        }));
        await writeAudit(
            c,
            '更新注册页必读条款',
            `${payload.registrationConsentEnabled ? '启用' : '关闭'}确认框；${
                result.document.registrationPolicyIds.join(', ') || '无指定条款'
            }`
        );
        return c.json({
            success: true,
            registrationPolicyIds: result.document.registrationPolicyIds,
            registrationConsentEnabled: result.document.registrationConsentEnabled,
            revision: result.revision
        } satisfies AdminPolicyRegistrationResponse);
    } catch (error) {
        return policyError(c, error);
    }
}
