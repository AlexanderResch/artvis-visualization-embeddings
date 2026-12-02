import html2canvas from "html2canvas";
import type { MicroEntryContext } from "../types/microEntry";

export type ApplicationSnapshot = {
    dataUrl: string;
    capturedAt: string;
    context: MicroEntryContext;
};

const EXCLUDED_UI = "[data-micro-entry-ui], .micro-entry-widget__tooltip";

function snapshotChipLabels(document: Document, scale: number) {
    return [...document.querySelectorAll<HTMLElement>(".MuiChip-label")].map((label) => {
        const text = label.textContent ?? "";
        if (!text || label.children.length) return;
        const style = document.defaultView!.getComputedStyle(label);
        const bounds = label.getBoundingClientRect();
        const width = bounds.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const height = bounds.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
        if (width <= 0 || height <= 0) return;
        const bitmap = document.createElement("canvas");
        bitmap.width = Math.ceil(width * scale);
        bitmap.height = Math.ceil(height * scale);
        const drawing = bitmap.getContext("2d")!;
        drawing.scale(scale, scale);
        drawing.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        drawing.fillStyle = style.color;
        drawing.textBaseline = "middle";
        if ("letterSpacing" in drawing) drawing.letterSpacing = style.letterSpacing;
        let visibleText = text;
        if (style.textOverflow === "ellipsis" && drawing.measureText(visibleText).width > width) {
            const characters = Array.from(text);
            while (characters.length && drawing.measureText(characters.join("") + "…").width > width) characters.pop();
            visibleText = characters.join("") + "…";
        }
        drawing.fillText(visibleText, 0, height / 2);
        return { dataUrl: bitmap.toDataURL("image/png"), width, height };
    });
}

export async function captureApplication(
    context: MicroEntryContext,
    scale = Math.min(window.devicePixelRatio || 1, 1.5),
): Promise<ApplicationSnapshot> {
    const capturedAt = new Date().toISOString();
    const viewport = {
        width: window.innerWidth,
        height: window.innerHeight,
        scroll_x: window.scrollX,
        scroll_y: window.scrollY,
        scale,
    };
    const capturedContext = {
        ...structuredClone(context),
        page_url: window.location.href,
        screenshot_viewport: viewport,
        screenshot_renderer: "canvas-with-embedded-assets",
    };
    const isVisible = (element: Element) => {
        const bounds = element.getBoundingClientRect();
        return !element.closest(EXCLUDED_UI)
            && bounds.width > 0 && bounds.height > 0
            && bounds.bottom > 0 && bounds.right > 0
            && bounds.top < viewport.height && bounds.left < viewport.width
            && getComputedStyle(element).visibility === "visible";
    };

    document.querySelectorAll("canvas").forEach((canvas) => {
        if (!isVisible(canvas)) return;
        const drawing = canvas.getContext("2d");
        if (!drawing || !canvas.width || !canvas.height) {
            throw new Error("A visible visualization is not ready to be captured.");
        }
        drawing.getImageData(0, 0, 1, 1);
    });

    const imageSnapshots = new Map<string, string>();
    [...document.images].filter(isVisible).forEach((image) => {
        if (!image.complete || !image.naturalWidth || !image.naturalHeight) {
            throw new Error("A visible image is not ready to be captured.");
        }
        const bitmap = document.createElement("canvas");
        bitmap.width = image.naturalWidth;
        bitmap.height = image.naturalHeight;
        const drawing = bitmap.getContext("2d");
        if (!drawing) throw new Error("The application image could not be captured.");
        drawing.drawImage(image, 0, 0);
        imageSnapshots.set(image.currentSrc || image.src, bitmap.toDataURL("image/png"));
    });

    const chipSnapshots = snapshotChipLabels(document, viewport.scale);
    const canvas = await html2canvas(document.body, {
        backgroundColor: "#f7f8fa",
        logging: false,
        useCORS: true,
        scale: viewport.scale,
        width: viewport.width,
        height: viewport.height,
        windowWidth: viewport.width,
        windowHeight: viewport.height,
        x: viewport.scroll_x,
        y: viewport.scroll_y,
        scrollX: viewport.scroll_x,
        scrollY: viewport.scroll_y,
        ignoreElements: (element) => element.matches(`${EXCLUDED_UI}, .MuiSlider-root input[type='range']`),
        onclone: async (clonedDocument) => {
            const cloneWindow = clonedDocument.defaultView!;
            clonedDocument.querySelectorAll<HTMLInputElement>("input[placeholder]").forEach((input) => {
                if (!input.value
                    && (input.closest(".MuiFormControl-root")?.querySelector("label[data-shrink='false']")
                        || cloneWindow.getComputedStyle(input, "::placeholder").opacity === "0")) {
                    input.removeAttribute("placeholder");
                }
            });
            clonedDocument.querySelectorAll<HTMLElement>(".MuiChip-label").forEach((label, index) => {
                const snapshot = chipSnapshots[index];
                if (!snapshot) return;
                const chip = label.parentElement!;
                chip.style.backgroundImage = `url("${snapshot.dataUrl}")`;
                chip.style.backgroundRepeat = "no-repeat";
                chip.style.backgroundPosition = "center";
                chip.style.backgroundSize = `${snapshot.width}px ${snapshot.height}px`;
                label.style.color = "transparent";
            });
            const images = [...clonedDocument.images];
            images.forEach((image) => {
                const bitmap = imageSnapshots.get(image.currentSrc || image.src);
                if (bitmap) {
                    image.removeAttribute("srcset");
                    image.src = bitmap;
                }
            });
            await Promise.all(images.filter((image) => image.src.startsWith("data:")).map((image) => image.decode()));
        },
    });
    return { dataUrl: canvas.toDataURL("image/jpeg", 0.9), capturedAt, context: capturedContext };
}
