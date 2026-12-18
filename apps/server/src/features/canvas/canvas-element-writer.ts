// apps/server/src/features/canvas/canvas-element-writer.ts

import type { CanvasContent, Json } from "@loomic/shared";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type CanvasElement = Record<string, unknown>;

type ImageInsertOpts = {
  canvasId: string;
  objectPath: string;       // Storage path for oss:// marker (already uploaded by worker)
  width: number;
  height: number;
  mimeType: string;
  title?: string;
  prompt?: string;
  model?: string;
  aspectRatio?: string;
  quality?: string;
  storageUrl?: string;
};

type VideoInsertOpts = {
  canvasId: string;
  signedUrl: string;        // Public URL for embeddable link
  width: number;
  height: number;
  mimeType: string;
  durationSeconds?: number;
  title?: string;
  prompt?: string;
};

type Placement = { x: number; y: number; width: number; height: number };

type InsertResult = { elementId: string };

// ---------------------------------------------------------------------------
// Placement calculation (ported from apps/web/src/lib/canvas-elements.ts)
// ---------------------------------------------------------------------------

function scaleToFit(
  width: number,
  height: number,
  maxSize: number,
): { width: number; height: number } {
  if (width <= maxSize && height <= maxSize) return { width, height };
  const ratio = Math.min(maxSize / width, maxSize / height);
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

// ---------------------------------------------------------------------------
// Per-canvas write lock — prevents parallel image/video insertions from racing
// on read-modify-write or colliding at the exact same coordinates.
// ---------------------------------------------------------------------------

const canvasWriteLocks = new Map<string, Promise<unknown>>();

async function withCanvasLock<T>(canvasId: string, fn: () => Promise<T>): Promise<T> {
  const prev = canvasWriteLocks.get(canvasId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  canvasWriteLocks.set(canvasId, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (canvasWriteLocks.get(canvasId) === chained) {
      canvasWriteLocks.delete(canvasId);
    }
  }
}

// ---------------------------------------------------------------------------
// Collision-free placement calculation
// ---------------------------------------------------------------------------

const PLACEMENT_GAP = 48;

type Rect = { x: number; y: number; width: number; height: number };

function rectsOverlap(a: Rect, b: Rect, pad = 16): boolean {
  return !(
    a.x + a.width + pad <= b.x ||
    b.x + b.width + pad <= a.x ||
    a.y + a.height + pad <= b.y ||
    b.y + b.height + pad <= a.y
  );
}

/**
 * Filter active elements that should NOT be overlapped by newly placed media.
 * Large decorative background container frames (e.g. >900x700 low-opacity rects)
 * are skipped so media can sit cleanly inside a board frame if intended.
 */
function getBlockingRects(elements: CanvasElement[]): Array<Rect & { type: string }> {
  const rects: Array<Rect & { type: string }> = [];
  for (const el of elements) {
    if (el.isDeleted) continue;
    const w = Number(el.width) || 0;
    const h = Number(el.height) || 0;
    if (w <= 0 || h <= 0) continue;
    const type = String(el.type ?? "");
    // Ignore giant background frames that act as board backdrops
    if (
      type === "rectangle" &&
      w >= 900 &&
      h >= 600 &&
      (Number(el.opacity ?? 100) < 60 || el.backgroundColor === "transparent")
    ) {
      continue;
    }
    rects.push({
      x: Number(el.x) || 0,
      y: Number(el.y) || 0,
      width: w,
      height: h,
      type,
    });
  }
  return rects;
}

function hasCollision(candidate: Rect, blockers: Rect[], pad = 16): boolean {
  return blockers.some((b) => rectsOverlap(candidate, b, pad));
}

/**
 * Resolve a non-overlapping placement for a new image or video.
 * - If explicitPlacement is supplied and collision-free, honors it directly.
 * - If explicitPlacement collides with existing text/images, nudges below the
 *   colliding element (e.g. under a section heading) or into the nearest clean slot.
 * - If no explicitPlacement is given, lays out new media cleanly in a neat
 *   positive-coordinate grid zone beside or below existing content with zero overlap.
 */
function resolveSafePlacement(
  elements: CanvasElement[],
  assetWidth: number,
  assetHeight: number,
  maxSize: number,
  explicitPlacement?: Placement,
): Placement {
  const scaled = scaleToFit(assetWidth, assetHeight, maxSize);
  const blockers = getBlockingRects(elements);

  if (explicitPlacement) {
    // Preserve natural aspect ratio if caller passed default square 512x512 for non-square image
    let width = explicitPlacement.width;
    let height = explicitPlacement.height;
    const assetRatio = assetWidth / Math.max(assetHeight, 1);
    const boxRatio = width / Math.max(height, 1);
    if (Math.abs(assetRatio - boxRatio) > 0.25 && width === 512 && height === 512) {
      width = scaled.width;
      height = scaled.height;
    }

    const desired: Placement = {
      x: explicitPlacement.x,
      y: explicitPlacement.y,
      width,
      height,
    };

    if (!hasCollision(desired, blockers, 12)) {
      return desired;
    }

    // Check if colliding with a text heading/label above -> push cleanly below it
    const colliding = blockers.filter((b) => rectsOverlap(desired, b, 12));
    const maxCollidingBottom = Math.max(
      ...colliding.map((b) => b.y + b.height),
    );
    const nudgedBelow: Placement = {
      x: desired.x,
      y: maxCollidingBottom + 28,
      width,
      height,
    };
    if (!hasCollision(nudgedBelow, blockers, 12)) {
      return nudgedBelow;
    }

    // Try nudging right of the colliding cluster
    const maxCollidingRight = Math.max(
      ...colliding.map((b) => b.x + b.width),
    );
    const nudgedRight: Placement = {
      x: maxCollidingRight + PLACEMENT_GAP,
      y: desired.y,
      width,
      height,
    };
    if (!hasCollision(nudgedRight, blockers, 12)) {
      return nudgedRight;
    }
  }

  // Auto-placement: start at clean positive origin (0, 0) if canvas is empty
  if (blockers.length === 0) {
    return {
      x: 0,
      y: 0,
      width: scaled.width,
      height: scaled.height,
    };
  }

  // If there are already images/videos on canvas, place in a neat 3-column gallery row
  const existingMedia = blockers.filter(
    (b) => b.type === "image" || b.type === "embeddable",
  );
  if (existingMedia.length > 0) {
    // Group around the lowest media row
    const maxMediaY = Math.max(...existingMedia.map((m) => m.y));
    const lastRow = existingMedia.filter((m) => Math.abs(m.y - maxMediaY) < 120);
    if (lastRow.length < 3) {
      const rightmostInRow = lastRow.reduce((a, b) =>
        a.x + a.width > b.x + b.width ? a : b,
      );
      const nextInRow: Placement = {
        x: rightmostInRow.x + rightmostInRow.width + PLACEMENT_GAP,
        y: rightmostInRow.y,
        width: scaled.width,
        height: scaled.height,
      };
      if (!hasCollision(nextInRow, blockers, 16)) {
        return nextInRow;
      }
    }

    // Start a new gallery row aligned with the leftmost existing media item
    const minMediaX = Math.min(...existingMedia.map((m) => m.x));
    const maxMediaBottom = Math.max(
      ...existingMedia.map((m) => m.y + m.height),
    );
    const newRowCandidate: Placement = {
      x: minMediaX,
      y: maxMediaBottom + PLACEMENT_GAP,
      width: scaled.width,
      height: scaled.height,
    };
    if (!hasCollision(newRowCandidate, blockers, 16)) {
      return newRowCandidate;
    }
  }

  // Otherwise place cleanly to the right of all existing content (aligned with top edge)
  const maxRight = Math.max(...blockers.map((b) => b.x + b.width));
  const minTop = Math.min(...blockers.map((b) => b.y));
  const rightCandidate: Placement = {
    x: maxRight + PLACEMENT_GAP + 24,
    y: Math.max(0, minTop),
    width: scaled.width,
    height: scaled.height,
  };
  if (!hasCollision(rightCandidate, blockers, 16)) {
    return rightCandidate;
  }

  // Ultimate fallback: cleanly below everything on canvas
  const maxBottom = Math.max(...blockers.map((b) => b.y + b.height));
  const minLeft = Math.min(...blockers.map((b) => b.x));
  return {
    x: Math.max(0, minLeft),
    y: maxBottom + PLACEMENT_GAP + 24,
    width: scaled.width,
    height: scaled.height,
  };
}

// ---------------------------------------------------------------------------
// Element builders
// ---------------------------------------------------------------------------

function generateId(): string {
  return (
    Math.random().toString(36).slice(2) +
    Math.random().toString(36).slice(2)
  ).slice(0, 20);
}

function buildImageElement(
  fileId: string,
  placement: Placement,
  opts: ImageInsertOpts,
): CanvasElement {
  return {
    type: "image",
    id: generateId(),
    x: placement.x,
    y: placement.y,
    width: placement.width,
    height: placement.height,
    angle: 0,
    fileId,
    strokeColor: "#000000",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    roundness: null,
    boundElements: null,
    frameId: null,
    index: null,
    seed: Math.floor(Math.random() * 2_000_000_000),
    version: 1,
    versionNonce: Math.floor(Math.random() * 2_000_000_000),
    isDeleted: false,
    updated: Date.now(),
    link: null,
    locked: false,
    status: "saved",
    scale: [1, 1],
    crop: null,
    customData: {
      ...(opts.title ? { title: opts.title } : {}),
      ...(opts.prompt ? { prompt: opts.prompt } : {}),
      ...(opts.model ? { model: opts.model } : {}),
      ...(opts.aspectRatio ? { aspectRatio: opts.aspectRatio } : {}),
      ...(opts.quality ? { quality: opts.quality } : {}),
      ...(opts.storageUrl ? { storageUrl: opts.storageUrl } : {}),
      source: "generated" as const,
    },
  };
}

function buildVideoElement(
  placement: Placement,
  opts: VideoInsertOpts,
): CanvasElement {
  return {
    type: "embeddable",
    id: generateId(),
    x: placement.x,
    y: placement.y,
    width: placement.width,
    height: placement.height,
    angle: 0,
    strokeColor: "#000000",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    roundness: null,
    boundElements: null,
    frameId: null,
    index: null,
    seed: Math.floor(Math.random() * 2_000_000_000),
    version: 1,
    versionNonce: Math.floor(Math.random() * 2_000_000_000),
    isDeleted: false,
    updated: Date.now(),
    link: opts.signedUrl,
    locked: false,
    customData: {
      isVideo: true,
      mimeType: opts.mimeType,
      ...(opts.durationSeconds != null ? { durationSeconds: opts.durationSeconds } : {}),
      ...(opts.title ? { title: opts.title } : {}),
      ...(opts.prompt ? { prompt: opts.prompt } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Public API — Read-Modify-Write canvas content
// ---------------------------------------------------------------------------

const CANVAS_FILES_BUCKET = "project-assets";
const IMAGE_MAX_SIZE = 600;
const VIDEO_MAX_SIZE = 800;

/**
 * Insert an image element into a canvas. Reads current content, appends element
 * with auto-placement (or explicit placement), writes it back.
 *
 * The image file is already in Supabase Storage (uploaded by worker executor).
 * We download it and embed as base64 dataURL in the canvas files map so
 * Excalidraw can render it natively (consistent with frontend-inserted images).
 */
export async function insertImageElement(
  client: { from: (table: string) => any; storage: { from: (bucket: string) => any } },
  opts: ImageInsertOpts,
  explicitPlacement?: Placement,
): Promise<InsertResult> {
  // 1. Download image from storage and convert to base64 dataURL
  const { data: blob, error: dlError } = await client
    .storage.from(CANVAS_FILES_BUCKET)
    .download(opts.objectPath);

  if (dlError || !blob) {
    throw new Error(`Failed to download image from storage: ${dlError?.message ?? "no data"}`);
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  const base64 = buffer.toString("base64");
  const dataURL = `data:${opts.mimeType};base64,${base64}`;

  // 2–5. Serialized per-canvas read-modify-write so parallel image generations
  // never overwrite each other or collide on identical coordinates.
  return withCanvasLock(opts.canvasId, async () => {
    const { data, error } = await client
      .from("canvases")
      .select("content")
      .eq("id", opts.canvasId)
      .single();

    if (error || !data) {
      throw new Error(`Canvas not found: ${opts.canvasId}`);
    }

    const content = (data.content as CanvasContent) ?? { elements: [], appState: {} };
    const elements: CanvasElement[] = (content.elements as CanvasElement[]) ?? [];
    const files = ((content as any).files as Record<string, Record<string, unknown>>) ?? {};

    // 3. Collision-free placement
    const placement = resolveSafePlacement(
      elements,
      opts.width,
      opts.height,
      IMAGE_MAX_SIZE,
      explicitPlacement,
    );

    // 4. Build element + files entry with base64 dataURL & public storageUrl
    const fileId = generateId();
    const publicUrl =
      opts.storageUrl ??
      client.storage.from(CANVAS_FILES_BUCKET).getPublicUrl?.(opts.objectPath)?.data?.publicUrl;
    const element = buildImageElement(fileId, placement, {
      ...opts,
      ...(publicUrl ? { storageUrl: publicUrl } : {}),
    });

    const updatedFiles = {
      ...files,
      [fileId]: {
        id: fileId,
        dataURL,
        ...(publicUrl ? { storageUrl: publicUrl } : {}),
        mimeType: opts.mimeType,
        created: Date.now(),
      },
    };

    // 5. Write
    const updatedContent = {
      ...content,
      elements: [...elements, element],
      files: updatedFiles,
    };

    const { error: writeError } = await client
      .from("canvases")
      .update({ content: updatedContent as unknown as Json })
      .eq("id", opts.canvasId);

    if (writeError) {
      throw new Error(`Failed to write canvas: ${writeError.message}`);
    }

    console.log(
      `[canvas-element-writer] image inserted canvasId=${opts.canvasId} elementId=${element.id} at (${placement.x},${placement.y}) ${placement.width}x${placement.height}`,
    );
    return { elementId: element.id as string };
  });
}

/**
 * Insert a video element into a canvas. Videos use Excalidraw's `embeddable`
 * type with a link URL — no files map entry needed.
 */
export async function insertVideoElement(
  client: { from: (table: string) => any; storage: { from: (bucket: string) => any } },
  opts: VideoInsertOpts,
  explicitPlacement?: Placement,
): Promise<InsertResult> {
  return withCanvasLock(opts.canvasId, async () => {
    const { data, error } = await client
      .from("canvases")
      .select("content")
      .eq("id", opts.canvasId)
      .single();

    if (error || !data) {
      throw new Error(`Canvas not found: ${opts.canvasId}`);
    }

    const content = (data.content as CanvasContent) ?? { elements: [], appState: {} };
    const elements: CanvasElement[] = (content.elements as CanvasElement[]) ?? [];

    // 2. Collision-free placement
    const placement = resolveSafePlacement(
      elements,
      opts.width,
      opts.height,
      VIDEO_MAX_SIZE,
      explicitPlacement,
    );

    // 3. Build element
    const element = buildVideoElement(placement, opts);

    // 4. Write
    const updatedContent = {
      ...content,
      elements: [...elements, element],
    };

    const { error: writeError } = await client
      .from("canvases")
      .update({ content: updatedContent as unknown as Json })
      .eq("id", opts.canvasId);

    if (writeError) {
      throw new Error(`Failed to write canvas: ${writeError.message}`);
    }

    console.log(
      `[canvas-element-writer] video inserted canvasId=${opts.canvasId} elementId=${element.id} at (${placement.x},${placement.y})`,
    );
    return { elementId: element.id as string };
  });
}
