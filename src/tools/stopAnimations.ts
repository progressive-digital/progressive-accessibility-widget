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
    const root = document.documentElement;

    // The legacy class describes the stored widget choice, not the OS setting.
    root.classList.toggle("asw-stop-animations", widgetEnabled);
    root.toggleAttribute("data-asw-reduced-motion", reducedMotion);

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

    publish(Boolean(enable));
}
