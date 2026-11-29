import {
    defaultPolicyDocument,
    newPolicyId,
    parsePolicyDocument,
    policyDraft,
    serializePolicyDocument,
    type SitePolicy,
    type SitePolicyDocument
} from '@/domains/content/policy/data';
import type { ObjectStorage } from '@/ports/object-storage';
import { SITE_POLICY_OBJECT_KEY } from '@/utils/storage/business-object-keys';

const CONTENT_TYPE = 'application/json; charset=utf-8';
const CONFLICT_MESSAGE = '网站政策已被其他管理员更新，请刷新后重试';

export interface PolicySnapshot {
    document: SitePolicyDocument;
    revision: string | null;
    /** True when no object exists yet; the built-in default is being shown. */
    defaults: boolean;
}

export interface SavedPolicySnapshot {
    document: SitePolicyDocument;
    revision: string;
}

export async function readPolicyDocument(storage: ObjectStorage): Promise<PolicySnapshot> {
    const object = await storage.get(SITE_POLICY_OBJECT_KEY);
    return object
        ? {
            document: parsePolicyDocument(object.body),
            revision: object.etag,
            defaults: false
        }
        : { document: defaultPolicyDocument(), revision: null, defaults: true };
}

async function writeDocument(
    storage: ObjectStorage,
    document: SitePolicyDocument,
    expectedRevision: string | null
): Promise<SavedPolicySnapshot> {
    const body = serializePolicyDocument(document);
    const stored = storage.putIfUnchanged
        ? await storage.putIfUnchanged(SITE_POLICY_OBJECT_KEY, expectedRevision, body, {
            contentType: CONTENT_TYPE
        })
        : await storage.put(SITE_POLICY_OBJECT_KEY, body, { contentType: CONTENT_TYPE });
    if (!stored) {
        throw Object.assign(new Error(CONFLICT_MESSAGE), { status: 409 });
    }
    return { document: parsePolicyDocument(body), revision: stored.etag };
}

/**
 * Read → mutate → compare-and-swap the single policy document. Every admin
 * operation saves the whole document, so the object ETag is the revision.
 */
export async function mutatePolicyDocument(
    storage: ObjectStorage,
    expectedRevision: string | null,
    mutate: (document: SitePolicyDocument) => SitePolicyDocument
): Promise<SavedPolicySnapshot> {
    const current = await readPolicyDocument(storage);
    if (current.revision !== expectedRevision) {
        throw Object.assign(new Error(CONFLICT_MESSAGE), { status: 409 });
    }
    return writeDocument(storage, mutate(current.document), expectedRevision);
}

export function createPolicy(
    document: SitePolicyDocument,
    value: unknown
): { document: SitePolicyDocument; policy: SitePolicy } {
    const draft = policyDraft(value);
    const policy: SitePolicy = {
        id: newPolicyId(),
        title: draft.title,
        body: draft.body,
        updatedAt: new Date().toISOString()
    };
    return {
        document: { ...document, policies: [...document.policies, policy] },
        policy
    };
}

export function updatePolicy(
    document: SitePolicyDocument,
    id: string,
    value: unknown
): { document: SitePolicyDocument; policy: SitePolicy } {
    const draft = policyDraft(value);
    const index = document.policies.findIndex((policy) => policy.id === id);
    if (index < 0) throw Object.assign(new Error('条款不存在'), { status: 404 });
    const policy: SitePolicy = {
        ...document.policies[index]!,
        title: draft.title,
        body: draft.body,
        updatedAt: new Date().toISOString()
    };
    const policies = [...document.policies];
    policies[index] = policy;
    return { document: { ...document, policies }, policy };
}

export function deletePolicy(
    document: SitePolicyDocument,
    id: string
): SitePolicyDocument {
    if (!document.policies.some((policy) => policy.id === id)) {
        throw Object.assign(new Error('条款不存在'), { status: 404 });
    }
    return {
        ...document,
        policies: document.policies.filter((policy) => policy.id !== id),
        registrationPolicyIds: document.registrationPolicyIds.filter(
            (policyId) => policyId !== id
        )
    };
}
