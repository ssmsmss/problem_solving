// 요약 자료 이미지를 올리기 전에 크기를 줄입니다 (브라우저 전용).

const MAX_EDGE = 2000; // 긴 변 (표·도식 글자가 읽힐 만큼)
const KEEP_BYTES = 1_500_000; // 이보다 작고 크기도 작으면 원본 그대로
const MAX_BYTES = 5_000_000; // 보관함 한 파일 상한 (0004 마이그레이션과 같음)
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export async function prepareImage(file: Blob): Promise<Blob> {
  if (!TYPES.includes(file.type)) throw new Error("JPG, PNG, WEBP, GIF 이미지만 넣을 수 있습니다.");
  if (file.type === "image/gif") {
    // 움직이는 GIF 는 다시 그리면 멈추므로 그대로 둡니다.
    if (file.size > MAX_BYTES) throw new Error("GIF 이미지는 5MB까지 넣을 수 있습니다.");
    return file;
  }
  const bitmap = await createImageBitmap(file);
  try {
    const edge = Math.max(bitmap.width, bitmap.height);
    if (edge <= MAX_EDGE && file.size <= KEEP_BYTES) return file;
    const scale = Math.min(1, MAX_EDGE / edge);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("이미지를 처리하지 못했습니다.");
    const encode = (type: string, quality?: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
    let out: Blob | null = null;
    if (file.type === "image/png") {
      // 표·도식 캡처는 PNG 가 글자가 선명합니다. 너무 크면 JPEG 로 바꿉니다.
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      out = await encode("image/png");
      if (out && out.size > 2_000_000) out = null;
    }
    if (!out) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      out = await encode("image/jpeg", 0.9);
    }
    if (!out) throw new Error("이미지를 처리하지 못했습니다.");
    if (out.size > MAX_BYTES) throw new Error("이미지가 너무 큽니다. 더 작은 이미지를 넣어 주세요.");
    return out;
  } finally {
    bitmap.close();
  }
}
