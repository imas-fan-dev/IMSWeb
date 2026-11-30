import { z } from "zod"
import { cursorPageInfoSchema, exactJsonResponse, strictRequestObject } from "../common.js"
import { namecardCharacterCategorySchema } from "./admin-characters.js"

import {
  NAMECARD_CHARACTER_CANDIDATE_PAGE_SIZE,
  NAMECARD_CHARACTER_MAX_QUERY_LENGTH,
} from "./namecard-runtime.js"

export {
  NAMECARD_CHARACTER_CANDIDATE_PAGE_SIZE,
  NAMECARD_CHARACTER_MAX_QUERY_LENGTH,
  NAMECARD_FAVORITE_CHARACTER_LIMIT,
} from "./namecard-runtime.js"

const catalogIdSchema = z.number().int().safe().positive()

/**
 * Legacy full catalog for consumers that need local matching.
 *
 * One payload carries everything a keystroke needs so the picker never waits on
 * the network: the agencies that file characters, the ordered category
 * vocabulary, every live character, and every live unit.
 *
 * `units` are search shortcuts. Choosing one expands into its `memberIds`; a
 * unit is never itself attached to a card, which is why it may span several
 * agencies. `categories` is ordered as the picker presents it.
 */
export const namecardCharacterCatalogAgencySchema = exactJsonResponse({
  id: catalogIdSchema,
  code: z.string().min(1),
  name: z.string().min(1),
  color: z.string().min(1),
})

export const namecardCharacterCatalogEntrySchema = exactJsonResponse({
  id: catalogIdSchema,
  agencyId: catalogIdSchema,
  agencyCode: z.string().min(1),
  agencyName: z.string().min(1),
  agencyColor: z.string().min(1),
  category: namecardCharacterCategorySchema,
  isFallback: z.boolean(),
  nameCn: z.string().min(1),
  nameJa: z.string().min(1).nullable(),
  nameEn: z.string().min(1).nullable(),
  aliases: z.string().nullable(),
})

export const namecardCharacterCatalogUnitSchema = exactJsonResponse({
  id: catalogIdSchema,
  nameCn: z.string().min(1),
  nameJa: z.string().min(1).nullable(),
  nameEn: z.string().min(1).nullable(),
  aliases: z.string().nullable(),
  agencyIds: z.array(catalogIdSchema),
  memberIds: z.array(catalogIdSchema),
})

export const namecardCharacterCatalogSchema = exactJsonResponse({
  agencies: z.array(namecardCharacterCatalogAgencySchema),
  categories: z.array(namecardCharacterCategorySchema),
  characters: z.array(namecardCharacterCatalogEntrySchema),
  units: z.array(namecardCharacterCatalogUnitSchema),
})

const candidateOffsetSchema = z.string().regex(/^[1-9]\d{0,8}$/)

export const namecardCharacterCandidatesQuerySchema = strictRequestObject({
  query: z.string().trim().min(1).max(NAMECARD_CHARACTER_MAX_QUERY_LENGTH).optional(),
  agencyCode: z.string().min(1).max(128).optional(),
  category: namecardCharacterCategorySchema.optional(),
  after: candidateOffsetSchema.optional(),
})

const candidateCharacterSchema = namecardCharacterCatalogEntrySchema.pick({
  id: true,
  nameCn: true,
  agencyCode: true,
  agencyName: true,
  isFallback: true,
})
const candidateUnitSchema = exactJsonResponse({
  id: catalogIdSchema,
  nameCn: z.string().min(1),
  nameJa: z.string().min(1).nullable(),
  members: z.array(candidateCharacterSchema.pick({ id: true, nameCn: true, agencyCode: true })),
})

const candidateItemSchema = z.discriminatedUnion("kind", [
  exactJsonResponse({ kind: z.literal("character"), character: candidateCharacterSchema }),
  exactJsonResponse({ kind: z.literal("unit"), unit: candidateUnitSchema }),
])

export const namecardCharacterCandidatesSchema = exactJsonResponse({
  agencies: z.array(namecardCharacterCatalogAgencySchema),
  categories: z.array(namecardCharacterCategorySchema),
  items: z.array(candidateItemSchema).max(NAMECARD_CHARACTER_CANDIDATE_PAGE_SIZE),
  pageInfo: cursorPageInfoSchema,
})

export type NamecardCharacterCandidatesQuery = z.infer<typeof namecardCharacterCandidatesQuerySchema>
export type NamecardCharacterCandidates = z.infer<typeof namecardCharacterCandidatesSchema>
export type NamecardCharacterCandidate = z.infer<typeof candidateItemSchema>

export type NamecardCharacterCatalog = z.infer<
  typeof namecardCharacterCatalogSchema
>
export type NamecardCharacterCatalogAgency = z.infer<
  typeof namecardCharacterCatalogAgencySchema
>
export type NamecardCharacterCatalogEntry = z.infer<
  typeof namecardCharacterCatalogEntrySchema
>
export type NamecardCharacterCatalogUnit = z.infer<
  typeof namecardCharacterCatalogUnitSchema
>
