import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
    adminPolicyDeleteResponseSchema,
    adminPolicyMutationSchema,
    adminPolicyOrderResponseSchema,
    adminPolicyRegistrationResponseSchema,
    adminPolicySnapshotSchema,
    policyErrorResponseSchema,
    publicPolicyListSchema,
    registrationPolicyListSchema
} from '@imsweb/contracts/policy';
import { createHonoApp } from '@/app';
import { DEFAULT_POLICY_DOCUMENT } from '@/domains/content/policy/default-document';
import type {
    ListedObject,
    ObjectStorage,
    PutObjectOptions,
    StoredObject
} from '@/ports/object-storage';
import type { AuditLogInput } from '@/ports/repositories';
import type { RuntimeServices } from '@/ports/runtime-services';
import { assertContractJson } from '../contracts/contract-json';

class MemoryStorage implements ObjectStorage {
    private readonly objects = new Map<string, StoredObject>();
    private revision = 0;

    async get(key: string): Promise<StoredObject | null> {
        const object = this.objects.get(key);
        return object ? { ...object, body: Uint8Array.from(object.body) } : null;
    }

    async put(
        key: string,
        body: Uint8Array,
        options: PutObjectOptions = {}
    ): Promise<StoredObject> {
        this.revision += 1;
        const object = {
            body: Uint8Array.from(body),
            size: body.byteLength,
            contentType: options.contentType || 'application/octet-stream',
            etag: `"revision-${this.revision}"`
        };
        this.objects.set(key, object);
        return { ...object, body: Uint8Array.from(object.body) };
    }

    async putIfUnchanged(
        key: string,
        expectedEtag: string | null,
        body: Uint8Array,
        options: PutObjectOptions = {}
    ): Promise<StoredObject | null> {
        if ((this.objects.get(key)?.etag ?? null) !== expectedEtag) return null;
        return this.put(key, body, options);
    }

    async delete(key: string): Promise<void> { this.objects.delete(key); }
    async exists(key: string): Promise<boolean> { return this.objects.has(key); }
    async copy(sourceKey: string, destinationKey: string): Promise<void> {
        const source = await this.get(sourceKey);
        if (!source) throw new Error('source missing');
        await this.put(destinationKey, source.body, { contentType: source.contentType });
    }
    async move(sourceKey: string, destinationKey: string): Promise<void> {
        await this.copy(sourceKey, destinationKey);
        await this.delete(sourceKey);
    }
    async list(prefix: string): Promise<ListedObject[]> {
        return [...this.objects.entries()]
            .filter(([key]) => key.startsWith(prefix))
            .map(([key, value]) => ({ key, size: value.size, etag: value.etag }));
    }
    async deletePrefix(prefix: string): Promise<void> {
        for (const key of this.objects.keys()) {
            if (key.startsWith(prefix)) this.objects.delete(key);
        }
    }
}

function fixture() {
    const storage = new MemoryStorage();
    const audit: AuditLogInput[] = [];
    const services: RuntimeServices = {
        storage,
        audit: {
            async insertAuditLog(input) { audit.push(input); },
            async listRecentAuditLogs() { return []; }
        },
        backofficeTokens: {
            async sign() { return 'policy-token'; },
            async verify() {
                return {
                    id: 1,
                    username: 'policy-editor',
                    producername: 'Policy Editor',
                    dept: 'op',
                    csrfSecret: 'policy-csrf'
                };
            }
        }
    };
    const app = createHonoApp(() => services);
    const request = (path: string, init?: RequestInit) =>
        app.request(`http://ims.test${path}`, init);
    return { request, audit };
}

const authHeaders = {
    Authorization: 'Bearer policy-token',
    'Content-Type': 'application/json'
};

function document(text: string): Record<string, unknown> {
    return {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
    };
}

const DEFAULT_POLICY_IDS = DEFAULT_POLICY_DOCUMENT.policies.map(
    (policy) => policy.id
);

test.describe('website policies', () => {
    test('publishes the built-in policies and registers them by default', async () => {
        const { request } = fixture();
        const response = await request('/api/policy');
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), 'no-cache');
        const body = await assertContractJson(response, 200, publicPolicyListSchema);
        assert.deepEqual(
            body.policies.map((policy) => policy.id),
            DEFAULT_POLICY_IDS
        );
        assert.equal(body.policies[0]?.title, '免责声明');
        assert.match(body.policies[0]?.html ?? '', /偶像大师系列的权利人/);
        assert.equal(body.policies[0]?.updatedAt, null);

        const registration = await request('/api/policy/registration');
        const registered = await assertContractJson(
            registration,
            200,
            registrationPolicyListSchema
        );
        assert.equal(registered.registrationConsentEnabled, true);
        assert.deepEqual(
            registered.policies.map((policy) => policy.id),
            DEFAULT_POLICY_DOCUMENT.registrationPolicyIds
        );
    });

    test('admin reads require authentication and return the built-in document', async () => {
        const { request } = fixture();
        assert.equal((await request('/api/admin/policy')).status, 401);

        const response = await request('/api/admin/policy', { headers: authHeaders });
        const snapshot = await assertContractJson(
            response,
            200,
            adminPolicySnapshotSchema
        );
        assert.equal(snapshot.revision, null);
        assert.deepEqual(
            snapshot.registrationPolicyIds,
            DEFAULT_POLICY_DOCUMENT.registrationPolicyIds
        );
        assert.equal(snapshot.registrationConsentEnabled, true);
        assert.deepEqual(
            snapshot.policies.map((policy) => policy.id),
            DEFAULT_POLICY_IDS
        );
        assert.equal(snapshot.policies[0]?.title, '免责声明');
        assert.match(snapshot.policies[0]?.html ?? '', /偶像大师系列的权利人/);
    });

    test('saving, creating, ordering, registering and deleting are revision-guarded', async () => {
        const { request, audit } = fixture();
        const savedResponse = await request('/api/admin/policy/privacy-policy', {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({
                title: '测试网站政策',
                body: document('第一段'),
                revision: null
            })
        });
        const saved = await assertContractJson(
            savedResponse,
            200,
            adminPolicyMutationSchema
        );
        assert.match(saved.revision, /revision-1/);
        assert.equal(saved.policy.title, '测试网站政策');
        assert.match(saved.policy.html, /第一段/);
        assert.ok(saved.policy.updatedAt);
        assert.equal(audit.at(-1)?.action, '更新网站政策条款');

        const createdResponse = await request('/api/admin/policy', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
                title: '第二条款',
                body: document('第二段'),
                revision: saved.revision
            })
        });
        const created = await assertContractJson(
            createdResponse,
            200,
            adminPolicyMutationSchema
        );
        assert.equal(created.policy.title, '第二条款');
        const secondId = created.policy.id;

        const reorderedResponse = await request('/api/admin/policy/order', {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({
                policyIds: [secondId, ...DEFAULT_POLICY_IDS],
                revision: created.revision
            })
        });
        const reordered = await assertContractJson(
            reorderedResponse,
            200,
            adminPolicyOrderResponseSchema
        );
        assert.deepEqual(reordered.policyIds, [
            secondId,
            ...DEFAULT_POLICY_IDS
        ]);

        const registrationResponse = await request('/api/admin/policy/registration', {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({
                policyIds: [secondId],
                registrationConsentEnabled: true,
                revision: reordered.revision
            })
        });
        const registered = await assertContractJson(
            registrationResponse,
            200,
            adminPolicyRegistrationResponseSchema
        );
        assert.deepEqual(registered.registrationPolicyIds, [secondId]);
        assert.equal(registered.registrationConsentEnabled, true);

        const publicResponse = await request('/api/policy');
        const publicBody = await assertContractJson(
            publicResponse,
            200,
            publicPolicyListSchema
        );
        assert.deepEqual(publicBody.policies.map((policy) => policy.id), [
            secondId,
            ...DEFAULT_POLICY_IDS
        ]);

        const deleteResponse = await request(`/api/admin/policy/${secondId}`, {
            method: 'DELETE',
            headers: authHeaders,
            body: JSON.stringify({ revision: registered.revision })
        });
        const deleted = await assertContractJson(
            deleteResponse,
            200,
            adminPolicyDeleteResponseSchema
        );
        assert.match(deleted.revision, /revision-/);

        const registrationAfter = await request('/api/policy/registration');
        const registeredAfter = await assertContractJson(
            registrationAfter,
            200,
            registrationPolicyListSchema
        );
        assert.deepEqual(registeredAfter.policies, []);
        assert.equal(audit.at(-1)?.action, '删除网站政策条款');

        const staleResponse = await request('/api/admin/policy/privacy-policy', {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({
                title: '过期写入',
                body: document('过期'),
                revision: saved.revision
            })
        });
        assert.equal(staleResponse.status, 409);
        const stale = await assertContractJson(
            staleResponse,
            409,
            policyErrorResponseSchema
        );
        assert.match(stale.error, /刷新后重试/);
    });

    test('global registration consent flag is persisted', async () => {
        const { request } = fixture();
        const response = await request('/api/admin/policy/registration', {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({
                policyIds: ['privacy-policy'],
                registrationConsentEnabled: false,
                revision: null
            })
        });
        const saved = await assertContractJson(
            response,
            200,
            adminPolicyRegistrationResponseSchema
        );
        assert.equal(saved.registrationConsentEnabled, false);
        assert.deepEqual(saved.registrationPolicyIds, ['privacy-policy']);

        const registration = await request('/api/policy/registration');
        const publicRegistration = await assertContractJson(
            registration,
            200,
            registrationPolicyListSchema
        );
        assert.equal(publicRegistration.registrationConsentEnabled, false);
    });

    test('rejects unsupported bodies and unknown registration ids', async () => {
        const { request } = fixture();
        const imageBody = {
            type: 'doc',
            content: [{
                type: 'image',
                attrs: { assetId: 1, src: '/uploads/articles/a.webp' }
            }]
        };
        const imageResponse = await request('/api/admin/policy/privacy-policy', {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({
                title: '图片条款',
                body: imageBody,
                revision: null
            })
        });
        assert.equal(imageResponse.status, 400);

        const unknownResponse = await request('/api/admin/policy/registration', {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({
                policyIds: ['missing'],
                registrationConsentEnabled: true,
                revision: null
            })
        });
        assert.equal(unknownResponse.status, 400);
    });
});
