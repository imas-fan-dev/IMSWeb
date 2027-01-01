import type { KomaSeries } from '@imsweb/contracts/koma';
import type { ImageRegion } from '@/ports/media';
import { invalidRequest } from '@/utils/validation/request-data';

/** 列表小图：输出宽度，以及在多宽的原图上取哪一块；不写 box 就是整张。 */
interface Preview {
    width: number;
    from?: { width: number; box: readonly [number, number, number, number] };
}

const whole = (width: number): Preview => ({ width });
const first = (
    width: number,
    sourceWidth: number,
    ...box: [number, number, number, number]
): Preview => ({ width, from: { width: sourceWidth, box } });

// 数值和静态页面的生成脚本（四格漫画/tools/build.py 的 SMALL）相同。
// moba剧场 每话取景高度不同，这里用中间值。
const ML_STRIP = first(480, 640, 29, 142, 611, 572);
const SC_STRIP = first(480, 744, 72, 68, 670, 510);
const GK_STRIP = first(480, 680, 80, 175, 595, 559);
const PREVIEWS: Record<KomaSeries, Record<string, Preview>> = {
    cg: {
        orin: first(480, 480, 0, 105, 480, 375),
        wide: first(640, 1000, 0, 0, 1000, 562),
        one: whole(408),
    },
    ml: { '4koma': ML_STRIP, special: ML_STRIP, one: whole(433) },
    sc: { web: SC_STRIP, special: SC_STRIP, limited: SC_STRIP },
    gk: { '4koma': GK_STRIP, radio: GK_STRIP, single: whole(640) },
};

export function komaPreview(series: KomaSeries, kind: string): Preview {
    const previews = PREVIEWS[series];
    if (!Object.hasOwn(previews, kind)) invalidRequest('这个企划没有这种类型');
    return previews[kind]!;
}

/** 取景框按宽度换算；图比预期短时往上挪，保证不出界。 */
export function previewRegion(
    preview: Preview,
    width: number,
    height: number,
): ImageRegion | undefined {
    if (!preview.from) return undefined;
    const scale = width / preview.from.width;
    const [x0, y0, x1, y1] = preview.from.box.map((v) =>
        Math.round(v * scale),
    ) as [number, number, number, number];
    const left = Math.max(0, Math.min(x0, width - 1));
    const regionHeight = Math.max(1, Math.min(y1 - y0, height));
    return {
        left,
        top: Math.max(0, Math.min(y0, height - regionHeight)),
        width: Math.max(1, Math.min(x1, width) - left),
        height: regionHeight,
    };
}
