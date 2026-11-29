import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import type { AdminPolicySnapshot } from '@imsweb/contracts/policy';
import { readPolicyDocument } from '@/domains/content/policy/content-store';
import { toAdminPolicy } from '@/domains/content/policy/response';
import { services } from '@/middleware/hono-context';

export async function handleGetAdminPolicies(
    c: Context<AppEnvironment>
): Promise<Response> {
    const storage = services(c).storage;
    if (!storage) throw new Error('Object storage unavailable');
    const snapshot = await readPolicyDocument(storage);
    c.header('Cache-Control', 'no-store');
    return c.json({
        policies: snapshot.document.policies.map(toAdminPolicy),
        registrationPolicyIds: snapshot.document.registrationPolicyIds,
        registrationConsentEnabled: snapshot.document.registrationConsentEnabled,
        revision: snapshot.revision
    } satisfies AdminPolicySnapshot);
}
