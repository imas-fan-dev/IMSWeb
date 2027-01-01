import type {
    AdminKomaComicSave,
    AdminKomaDelete,
    AdminKomaOverlay,
    AdminKomaTranslationSave,
    KomaErrorResponse,
    KomaOverlay,
} from '@imsweb/contracts/koma';
import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import { messageFromError, statusFromError } from '@/utils/http/error-response';

export type KomaPublicReadResponse = KomaOverlay;
export type KomaAdminReadResponse = AdminKomaOverlay;
export type KomaTranslationSaveResponse = AdminKomaTranslationSave;
export type KomaComicSaveResponse = AdminKomaComicSave;
export type KomaDeleteResponse = AdminKomaDelete;

export function komaMutationError(
    c: Context<AppEnvironment>,
    error: unknown,
    fallback: string,
): Response {
    const status = statusFromError(error);
    if (status >= 500) {
        console.error('Failed to update koma', error);
        return c.json({ error: fallback } satisfies KomaErrorResponse, 500);
    }
    return c.json(
        { error: messageFromError(error) } satisfies KomaErrorResponse,
        status as 400 | 404 | 409 | 413,
    );
}
