import type { Context, Env } from "hono";

/** 读取路由校验中间件已解析的请求参数（契约 schema 只在校验边界执行）。 */
export function validatedQuery<Output, E extends Env>(context: Context<E>): Output {
    return (context.req as unknown as { valid(target: "query"): Output }).valid("query");
}

export function validatedParam<Output, E extends Env>(context: Context<E>): Output {
    return (context.req as unknown as { valid(target: "param"): Output }).valid("param");
}

/**
 * 静态通配路径（模板与图片）不属于契约请求模型：从 URL 中取出 `prefix` 之后的剩余部分，
 * 交给 `safeRelativePath` 做解码与穿越校验。
 */
export function remainderAfter<E extends Env>(context: Context<E>, prefix: string): string {
    const pathname = new URL(context.req.url).pathname;
    return pathname.startsWith(prefix) ? pathname.slice(prefix.length) : "";
}
