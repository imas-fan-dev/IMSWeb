import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import type { PolicyErrorResponse } from '@imsweb/contracts/policy';
import { messageFromError, statusFromError } from '@/utils/http/error-response';

export function policyError(c: Context<AppEnvironment>, error: unknown): Response {
    const status = statusFromError(error);
    if (status >= 500) console.error('Website policy operation failed', error);
    return c.json({
        error: status >= 500 ? '网站政策操作失败' : messageFromError(error)
    } satisfies PolicyErrorResponse, status as 400 | 404 | 409 | 500);
}
