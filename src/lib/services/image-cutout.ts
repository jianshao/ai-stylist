function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

type CropRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

function resolveCropRect(input: {
  imageWidth: number;
  imageHeight: number;
  bbox?: Record<string, unknown> | null;
}): CropRect {
  const width = input.imageWidth;
  const height = input.imageHeight;
  const b = input.bbox;

  if (b === null || b === undefined || typeof b !== "object") {
    return { left: 0, top: 0, width, height };
  }

  const xRaw = Number((b as Record<string, unknown>).x ?? 0);
  const yRaw = Number((b as Record<string, unknown>).y ?? 0);
  const wRaw = Number((b as Record<string, unknown>).w ?? width);
  const hRaw = Number((b as Record<string, unknown>).h ?? height);

  const normalized =
    xRaw >= 0 &&
    xRaw <= 1 &&
    yRaw >= 0 &&
    yRaw <= 1 &&
    wRaw > 0 &&
    wRaw <= 1 &&
    hRaw > 0 &&
    hRaw <= 1;

  const left = normalized ? Math.floor(xRaw * width) : Math.floor(xRaw);
  const top = normalized ? Math.floor(yRaw * height) : Math.floor(yRaw);
  const cropWidth = normalized ? Math.floor(wRaw * width) : Math.floor(wRaw);
  const cropHeight = normalized ? Math.floor(hRaw * height) : Math.floor(hRaw);

  const safeLeft = clamp(left, 0, Math.max(0, width - 1));
  const safeTop = clamp(top, 0, Math.max(0, height - 1));
  const safeWidth = clamp(cropWidth, 1, Math.max(1, width - safeLeft));
  const safeHeight = clamp(cropHeight, 1, Math.max(1, height - safeTop));

  return {
    left: safeLeft,
    top: safeTop,
    width: safeWidth,
    height: safeHeight,
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = typeof reader.result === "string" ? reader.result : "";
      resolve(value);
    };
    reader.onerror = () => reject(new Error("Read blob failed"));
    reader.readAsDataURL(blob);
  });
}

export async function cutoutByBbox(input: {
  imageFile: File;
  bbox?: Record<string, unknown> | null;
}): Promise<Blob> {
  const fileUrl = URL.createObjectURL(input.imageFile);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Load image failed"));
      img.src = fileUrl;
    });

    const rect = resolveCropRect({
      imageWidth: image.naturalWidth,
      imageHeight: image.naturalHeight,
      bbox: input.bbox,
    });

    const canvas = document.createElement("canvas");
    canvas.width = rect.width;
    canvas.height = rect.height;
    const context = canvas.getContext("2d");

    if (context === null) {
      throw new Error("Canvas context unavailable");
    }

    context.drawImage(
      image,
      rect.left,
      rect.top,
      rect.width,
      rect.height,
      0,
      0,
      rect.width,
      rect.height,
    );

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => {
        if (value) {
          resolve(value);
        } else {
          reject(new Error("Export cropped image failed"));
        }
      }, "image/png");
    });

    return blob;
  } finally {
    URL.revokeObjectURL(fileUrl);
  }
}

export async function fileToDataUri(file: File): Promise<string> {
  return blobToDataUrl(file);
}

export async function blobToDataUri(blob: Blob): Promise<string> {
  return blobToDataUrl(blob);
}
