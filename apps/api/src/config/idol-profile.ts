import fs from "node:fs";
import path from "node:path";
import type { IdolProfileRuntimeConfig } from "@/ports/runtime-services";
import { PROJECT_ROOT } from "@/config/paths";

const DEFAULT_INFO_HOME_URL = "/";
const DEFAULT_STORY_DETAIL_BASE_URL = "/story";

function optionalValue(env: NodeJS.ProcessEnv, name: string): string | undefined {
    const value = env[name]?.trim();
    return value || undefined;
}

/**
 * 个人介绍模板目录：`IMS_IDOL_PROFILE_WEB_DIR` 优先；否则依次尝试构建产物旁的
 * `assets/idol-profiles/web` 与源码树中的 `apps/api/assets/idol-profiles/web`。
 * 都不存在时返回源码树路径（读取时按缺失处理，返回 404）。
 */
export function resolveIdolProfileWebRoot(env: NodeJS.ProcessEnv = process.env): string {
    const configured = optionalValue(env, "IMS_IDOL_PROFILE_WEB_DIR");
    if (configured) return path.resolve(PROJECT_ROOT, configured);
    const candidates = [
        path.join(__dirname, "../assets/idol-profiles/web"),
        path.join(__dirname, "../../assets/idol-profiles/web"),
        path.join(PROJECT_ROOT, "apps/api/assets/idol-profiles/web"),
    ];
    return candidates.find((candidate) => fs.existsSync(candidate)) ?? candidates[2];
}

export function parseIdolProfileConfig(
    env: NodeJS.ProcessEnv = process.env,
): IdolProfileRuntimeConfig {
    return {
        infoHomeUrl: optionalValue(env, "INFO_HOME_URL") ?? DEFAULT_INFO_HOME_URL,
        storyDetailBaseUrl:
            optionalValue(env, "STORY_DETAIL_BASE_URL") ?? DEFAULT_STORY_DETAIL_BASE_URL,
        disableOutboundNavigation: env.DISABLE_OUTBOUND_NAVIGATION?.trim() === "1",
        namecardWallUrlTemplate: optionalValue(env, "NAMECARD_WALL_URL") ?? "",
    };
}
