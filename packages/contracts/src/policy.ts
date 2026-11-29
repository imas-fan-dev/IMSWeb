import { z } from "zod"

import {
  errorResponseSchema,
  exactJsonResponse,
  strictRequestObject,
  successEnvelope,
} from "./common.js"

export const policyIdSchema = z.string().trim().min(1).max(128)
export const policyTitleMaxLength = 120

export const adminPolicyParamsSchema = z.object({ id: policyIdSchema })

const policyTitleSchema = z.string().trim().min(1).max(policyTitleMaxLength)
/** TipTap document; the API validates the node allowlist. */
const policyBodySchema = z.unknown()
const policyUpdatedAtSchema = z.string().datetime().nullable()
const policyRevisionSchema = z.string().min(1)

/** 公开政策列表：条款按后台文档顺序排列，正文为服务端 sanitize 后的 HTML。 */
export const publicPolicySchema = exactJsonResponse({
  id: policyIdSchema,
  title: policyTitleSchema,
  html: z.string(),
  updatedAt: policyUpdatedAtSchema,
})

export const publicPolicyListSchema = exactJsonResponse({
  policies: z.array(publicPolicySchema),
})

/** 注册页条款：全局确认框开关与当前指定条款。 */
export const registrationPolicyListSchema = exactJsonResponse({
  registrationConsentEnabled: z.boolean(),
  policies: z.array(publicPolicySchema),
})

/** 管理端单条政策：正文保留编辑器 JSON，供再次编辑。 */
export const adminPolicySchema = exactJsonResponse({
  id: policyIdSchema,
  title: policyTitleSchema,
  body: policyBodySchema,
  html: z.string(),
  updatedAt: policyUpdatedAtSchema,
})

export const adminPolicySnapshotSchema = exactJsonResponse({
  policies: z.array(adminPolicySchema),
  registrationPolicyIds: z.array(policyIdSchema),
  registrationConsentEnabled: z.boolean(),
  revision: policyRevisionSchema.nullable(),
})

export const adminPolicyCreateRequestSchema = strictRequestObject({
  title: policyTitleSchema,
  body: policyBodySchema,
  revision: policyRevisionSchema.nullable(),
})

export const adminPolicyUpdateRequestSchema = strictRequestObject({
  title: policyTitleSchema,
  body: policyBodySchema,
  revision: policyRevisionSchema.nullable(),
})

export const adminPolicyDeleteRequestSchema = strictRequestObject({
  revision: policyRevisionSchema.nullable(),
})

export const adminPolicyOrderRequestSchema = strictRequestObject({
  policyIds: z.array(policyIdSchema).min(1),
  revision: policyRevisionSchema.nullable(),
})

export const adminPolicyRegistrationRequestSchema = strictRequestObject({
  policyIds: z.array(policyIdSchema),
  registrationConsentEnabled: z.boolean(),
  revision: policyRevisionSchema.nullable(),
})

export const adminPolicyMutationSchema = successEnvelope({
  policy: adminPolicySchema,
  revision: policyRevisionSchema,
})

export const adminPolicyDeleteResponseSchema = successEnvelope({
  revision: policyRevisionSchema,
})

export const adminPolicyOrderResponseSchema = successEnvelope({
  policyIds: z.array(policyIdSchema),
  revision: policyRevisionSchema,
})

export const adminPolicyRegistrationResponseSchema = successEnvelope({
  registrationPolicyIds: z.array(policyIdSchema),
  registrationConsentEnabled: z.boolean(),
  revision: policyRevisionSchema,
})

export const policyErrorResponseSchema = errorResponseSchema

export type AdminPolicyParams = z.infer<typeof adminPolicyParamsSchema>
export type PublicPolicy = z.infer<typeof publicPolicySchema>
export type PublicPolicyList = z.infer<typeof publicPolicyListSchema>
export type RegistrationPolicyList = z.infer<typeof registrationPolicyListSchema>
export type AdminPolicy = z.infer<typeof adminPolicySchema>
export type AdminPolicySnapshot = z.infer<typeof adminPolicySnapshotSchema>
export type AdminPolicyCreateRequest = z.infer<
  typeof adminPolicyCreateRequestSchema
>
export type AdminPolicyUpdateRequest = z.infer<
  typeof adminPolicyUpdateRequestSchema
>
export type AdminPolicyDeleteRequest = z.infer<
  typeof adminPolicyDeleteRequestSchema
>
export type AdminPolicyOrderRequest = z.infer<
  typeof adminPolicyOrderRequestSchema
>
export type AdminPolicyRegistrationRequest = z.infer<
  typeof adminPolicyRegistrationRequestSchema
>
export type AdminPolicyMutation = z.infer<typeof adminPolicyMutationSchema>
export type AdminPolicyDeleteResponse = z.infer<
  typeof adminPolicyDeleteResponseSchema
>
export type AdminPolicyOrderResponse = z.infer<
  typeof adminPolicyOrderResponseSchema
>
export type AdminPolicyRegistrationResponse = z.infer<
  typeof adminPolicyRegistrationResponseSchema
>
export type PolicyErrorResponse = z.infer<typeof policyErrorResponseSchema>
