import { MAX_PICTURE, StudioError } from "./shared/lessons.ts";

/** Twice the width of the reading column, which is as sharp as a screen shows it. */
const MAX_WIDTH = 1800;
const QUALITY = 0.85;

async function drawn(image: ImageBitmap, scale: number, type: string): Promise<Blob> {
    const canvas = new OffscreenCanvas(image.width * scale, image.height * scale);

    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);

    return canvas.convertToBlob({ type, quality: QUALITY });
}

/**
 * Draws a picture again, which leaves out where and with what it was taken, and makes a large one
 * smaller. A GIF stays as it is, because it would stop moving.
 */
export async function readyPicture(picture: File): Promise<File> {
    // A file that is no picture would stop every later build of the site.
    const image = await createImageBitmap(picture).catch(() => {
        throw new StudioError("picture");
    });

    if (picture.type === "image/gif") {
        return picture;
    }

    let blob = await drawn(image, 1, picture.type);

    if (blob.size > MAX_PICTURE) {
        blob = await drawn(image, Math.min(1, MAX_WIDTH / image.width), "image/webp");
    }

    return new File([blob], picture.name, { type: blob.type });
}
