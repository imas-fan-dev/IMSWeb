import {
    DEFAULT_PRIVACY_POLICY_BODY,
    DEFAULT_PRIVACY_POLICY_TITLE
} from '@/domains/content/policy/default-content';
import { DEFAULT_POLICY_DOCUMENT } from '@/domains/content/policy/default-document';
import { validateArticleBody } from '@/utils/content/article-document';

export const POLICY_TITLE_MAX_LENGTH = 120;
export const LEGACY_POLICY_ID = 'privacy-policy';
const POLICY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export interface SitePolicy {
    id: string;
    title: string;
    /** TipTap document, already checked against the shared allowlist. */
    body: Record<string, unknown>;
    updatedAt: string | null;
}

export interface SitePolicyDocument {
    version: 2;
    policies: SitePolicy[];
    registrationPolicyIds: string[];
    registrationConsentEnabled: boolean;
}

export interface SitePolicyDraft {
    title: string;
    body: Record<string, unknown>;
}

function invalid(message: string): never {
    throw Object.assign(new Error(message), { status: 400 });
}

function record(value: unknown, message: string): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(message);
    return value as Record<string, unknown>;
}

export function normalizedPolicyId(value: unknown): string {
    if (typeof value !== 'string' || !POLICY_ID_PATTERN.test(value)) {
        invalid('条款 ID 无效');
    }
    return value;
}

export function normalizedPolicyTitle(value: unknown): string {
    const title = typeof value === 'string'
        ? value.replace(/\r\n/g, '\n').trim()
        : '';
    if (!title || title.length > POLICY_TITLE_MAX_LENGTH) {
        invalid(`条款标题必须为1-${POLICY_TITLE_MAX_LENGTH}个字符`);
    }
    return title;
}

export function normalizedPolicyBody(value: unknown): Record<string, unknown> {
    try {
        return validateArticleBody(value, { allowImages: false }).document;
    } catch (error) {
        if (error && typeof error === 'object' && 'status' in error) throw error;
        invalid('条款正文格式无效');
    }
}

function normalizedUpdatedAt(value: unknown): string | null {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
        throw new Error('Stored policy update time is invalid');
    }
    return value;
}

/** Plain-text legacy body → one paragraph per non-empty line. */
export function textPolicyBody(value: string): Record<string, unknown> {
    const lines = value.replace(/\r\n/g, '\n').split('\n');
    const content = lines.flatMap((line) => {
        const text = line.trim();
        return text
            ? [{ type: 'paragraph', content: [{ type: 'text', text }] }]
            : [];
    });
    return { type: 'doc', content };
}

function legacyDocument(source: Record<string, unknown>): SitePolicyDocument {
    const enabled = source.enabled === true;
    const title = normalizedPolicyTitle(source.title ?? DEFAULT_PRIVACY_POLICY_TITLE);
    const bodyText = typeof source.body === 'string' && source.body.trim()
        ? source.body
        : DEFAULT_PRIVACY_POLICY_BODY;
    return {
        version: 2,
        policies: [
            {
                id: LEGACY_POLICY_ID,
                title,
                body: textPolicyBody(bodyText),
                updatedAt: normalizedUpdatedAt(source.updatedAt)
            }
        ],
        registrationPolicyIds: enabled ? [LEGACY_POLICY_ID] : [],
        registrationConsentEnabled: enabled
    };
}

export function defaultPolicyDocument(): SitePolicyDocument {
    return structuredClone(DEFAULT_POLICY_DOCUMENT);
}

function validateDocument(value: unknown): SitePolicyDocument {
    const source = record(value, 'Stored policy document is invalid');
    if (!Array.isArray(source.policies)) {
        throw new Error('Stored policy document has no policies');
    }
    const seen = new Set<string>();
    const policies = source.policies.map((item) => {
        const policy = record(item, 'Stored policy is invalid');
        const id = normalizedPolicyId(policy.id);
        if (seen.has(id)) throw new Error(`Duplicate stored policy id: ${id}`);
        seen.add(id);
        return {
            id,
            title: normalizedPolicyTitle(policy.title),
            body: normalizedPolicyBody(policy.body),
            updatedAt: normalizedUpdatedAt(policy.updatedAt)
        };
    });
    const registrationSource = source.registrationPolicyIds;
    if (!Array.isArray(registrationSource)) {
        throw new Error('Stored policy registration list is invalid');
    }
    const registrationPolicyIds: string[] = [];
    for (const item of registrationSource) {
        const id = normalizedPolicyId(item);
        if (!seen.has(id) || registrationPolicyIds.includes(id)) {
            throw new Error('Stored policy registration list is invalid');
        }
        registrationPolicyIds.push(id);
    }
    const registrationConsentEnabled =
        source.registrationConsentEnabled === undefined
            ? true
            : source.registrationConsentEnabled;
    if (typeof registrationConsentEnabled !== 'boolean') {
        throw new Error('Stored policy registration consent flag is invalid');
    }
    return {
        version: 2,
        policies,
        registrationPolicyIds,
        registrationConsentEnabled
    };
}

export function parsePolicyDocument(body: Uint8Array): SitePolicyDocument {
    let value: unknown;
    try {
        value = JSON.parse(new TextDecoder().decode(body));
    } catch {
        throw new Error('Stored policy document is not valid JSON');
    }
    const source = record(value, 'Stored policy document is invalid');
    if (source.version !== 2) return legacyDocument(source);
    return validateDocument(source);
}

export function serializePolicyDocument(document: SitePolicyDocument): Uint8Array {
    return new TextEncoder().encode(JSON.stringify(validateDocument(document)));
}

export function newPolicyId(): string {
    return crypto.randomUUID();
}

export function policyDraft(value: unknown): SitePolicyDraft {
    const source = record(value, '条款内容无效');
    return {
        title: normalizedPolicyTitle(source.title),
        body: normalizedPolicyBody(source.body)
    };
}

export function orderedRegistrationIds(
    document: SitePolicyDocument,
    requested: readonly string[]
): string[] {
    const requestedSet = new Set(requested);
    if (requestedSet.size !== requested.length) invalid('注册条款列表包含重复项');
    const known = new Set(document.policies.map((policy) => policy.id));
    for (const id of requestedSet) {
        if (!known.has(id)) invalid('注册条款包含不存在的条款');
    }
    // Registration display follows the public document order for stable copy.
    return document.policies
        .map((policy) => policy.id)
        .filter((id) => requestedSet.has(id));
}

export function orderedPolicyIds(
    document: SitePolicyDocument,
    requested: readonly string[]
): string[] {
    if (requested.length !== document.policies.length) invalid('条款顺序列表不完整');
    const requestedSet = new Set(requested);
    if (requestedSet.size !== requested.length) invalid('条款顺序列表包含重复项');
    for (const policy of document.policies) {
        if (!requestedSet.has(policy.id)) invalid('条款顺序列表缺少条款');
    }
    return [...requested];
}
