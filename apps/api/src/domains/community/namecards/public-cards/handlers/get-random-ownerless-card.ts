import type { AppEnvironment } from "@/app";
import type {
    RandomOwnerlessCardErrorResponse,
    RandomOwnerlessCardResponse,
} from "@/domains/community/namecards/response";
import { services } from "@/middleware/hono-context";
import type { Context } from "hono";

/**
 * 抽一张仍有缺失信息的无主名片：按缺失字段的权重随机。
 * 前端拿编号走 `?card=` 深链，认领/补充按钮就在那张卡的详情里。
 */
export async function handleGetRandomOwnerlessCard(
    c: Context<AppEnvironment>,
): Promise<Response> {
    const repository = services(c).fudaba;
    const cardNumber = repository
        ? await repository.randomOwnerlessCardMissingInfo(
              c.get("platformUser")?.id ?? null,
          )
        : null;
    if (cardNumber === null) {
        return c.json(
            { success: false, code: "FUDABA_NO_OWNERLESS_CARD" } satisfies RandomOwnerlessCardErrorResponse,
            404,
        );
    }
    return c.json({ cardNumber } satisfies RandomOwnerlessCardResponse);
}
