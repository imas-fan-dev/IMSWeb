import { backofficeProtectedHttpErrorSchema } from "@imsweb/contracts/common"
import { adminApiPath, apiPath } from "@imsweb/contracts/paths"
import {
  adminPolicyCreateRequestSchema,
  adminPolicyDeleteRequestSchema,
  adminPolicyDeleteResponseSchema,
  adminPolicyMutationSchema,
  adminPolicyOrderRequestSchema,
  adminPolicyOrderResponseSchema,
  adminPolicyRegistrationRequestSchema,
  adminPolicyRegistrationResponseSchema,
  adminPolicySnapshotSchema,
  adminPolicyUpdateRequestSchema,
  policyErrorResponseSchema,
  publicPolicyListSchema,
  registrationPolicyListSchema,
} from "@imsweb/contracts/policy"
import { adminApiClient } from "../admin-client"
import {
  NO_CLIENT_CACHE,
  PUBLIC_CACHE_INVALIDATION_SOURCE,
} from "../cache-policy"
import { apiClient } from "../client"
import { parsed } from "../parsed"
import { withBackofficeAuth, withBackofficeCsrf } from "../types"

export type * from "@imsweb/contracts/policy"

const publicPolicy = parsed(publicPolicyListSchema, {
  errorSchema: policyErrorResponseSchema,
  cacheFor: NO_CLIENT_CACHE,
  hitSource: PUBLIC_CACHE_INVALIDATION_SOURCE.policy,
})

const registrationPolicy = parsed(registrationPolicyListSchema, {
  errorSchema: policyErrorResponseSchema,
  cacheFor: NO_CLIENT_CACHE,
  hitSource: PUBLIC_CACHE_INVALIDATION_SOURCE.policy,
})

export function getPublicPolicies() {
  return apiClient.Get(apiPath("/policy"), publicPolicy)
}

export function getRegistrationPolicies() {
  return apiClient.Get(apiPath("/policy/registration"), registrationPolicy)
}

export function getAdminPolicies() {
  return adminApiClient.Get(
    adminApiPath("/policy"),
    parsed(adminPolicySnapshotSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeAuth(),
      cacheFor: NO_CLIENT_CACHE,
    })
  )
}

export function createAdminPolicy(
  title: string,
  body: Record<string, unknown>,
  revision: string | null
) {
  return adminApiClient.Post(
    adminApiPath("/policy"),
    adminPolicyCreateRequestSchema.parse({ title, body, revision }),
    parsed(adminPolicyMutationSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
      name: PUBLIC_CACHE_INVALIDATION_SOURCE.policy,
    })
  )
}

export function updateAdminPolicy(
  id: string,
  title: string,
  body: Record<string, unknown>,
  revision: string | null
) {
  return adminApiClient.Put(
    adminApiPath(`/policy/${encodeURIComponent(id)}`),
    adminPolicyUpdateRequestSchema.parse({ title, body, revision }),
    parsed(adminPolicyMutationSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
      name: PUBLIC_CACHE_INVALIDATION_SOURCE.policy,
    })
  )
}

export function deleteAdminPolicy(id: string, revision: string | null) {
  return adminApiClient.Delete(
    adminApiPath(`/policy/${encodeURIComponent(id)}`),
    adminPolicyDeleteRequestSchema.parse({ revision }),
    parsed(adminPolicyDeleteResponseSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
      name: PUBLIC_CACHE_INVALIDATION_SOURCE.policy,
    })
  )
}

export function reorderAdminPolicies(
  policyIds: string[],
  revision: string | null
) {
  return adminApiClient.Put(
    adminApiPath("/policy/order"),
    adminPolicyOrderRequestSchema.parse({ policyIds, revision }),
    parsed(adminPolicyOrderResponseSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
      name: PUBLIC_CACHE_INVALIDATION_SOURCE.policy,
    })
  )
}

export function setRegistrationPolicies(
  policyIds: string[],
  registrationConsentEnabled: boolean,
  revision: string | null
) {
  return adminApiClient.Put(
    adminApiPath("/policy/registration"),
    adminPolicyRegistrationRequestSchema.parse({
      policyIds,
      registrationConsentEnabled,
      revision,
    }),
    parsed(adminPolicyRegistrationResponseSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
      name: PUBLIC_CACHE_INVALIDATION_SOURCE.policy,
    })
  )
}
