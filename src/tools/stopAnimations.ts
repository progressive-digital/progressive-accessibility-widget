import { injectToolCSS } from "../utils/cssGenerator";
import IToolConfig from "../types/IToolConfig";
import { withinContentRoots } from "../enum/Selectors";

export const stopAnimationsConfig: IToolConfig = {
    id: "stop-animations",
    selector: `html`,
    childrenSelector: withinContentRoots(['', '*']),
    styles: {
        'transition': 'none',
        'animation-fill-mode': 'forwards',
        'animation-iteration-count': '1',
        'animation-duration': '.01s'
    }
}

interface MotionState {
    reducedMotion: boolean;
    widgetEnabled: boolean;
    systemReducedMotion: boolean;
}

let media: MediaQueryList | undefined;
let current: MotionState | undefined;

function publish(widgetEnabled: boolean) {
    const systemReducedMotion = media?.matches ?? false;
    const reducedMotion = widgetEnabled || systemReducedMotion;
    document.documentElement.toggleAttribute("data-asw-reduced-motion", reducedMotion);

    if (
        current?.widgetEnabled === widgetEnabled &&
        current.systemReducedMotion === systemReducedMotion
    ) {
        return;
    }

    current = { reducedMotion, widgetEnabled, systemReducedMotion };
    document.dispatchEvent(new CustomEvent("asw:reduced-motion-change", {
        detail: { ...current }
    }));
}

export default function stopAnimations(enable = false) {
    if (!media && typeof window.matchMedia === "function") {
        media = window.matchMedia("(prefers-reduced-motion: reduce)");
        const onChange = () => publish(current?.widgetEnabled ?? false);
        if (typeof media.addEventListener === "function") {
            media.addEventListener("change", onChange);
        } else {
            media.addListener(onChange);
        }
    }

    const widgetEnabled = Boolean(enable);
    if (current?.widgetEnabled !== widgetEnabled) {
        injectToolCSS({ ...stopAnimationsConfig, enable: widgetEnabled });
    }
    publish(widgetEnabled);
}
