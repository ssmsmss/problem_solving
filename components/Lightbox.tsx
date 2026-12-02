"use client";

import { useEffect, useRef, useState } from "react";

export type LightboxImage = { url: string; caption: string };

type Props = {
  images: LightboxImage[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
};

/** 이미지를 화면 가득 크게 봅니다. 여러 장이면 좌우 버튼·방향키·스와이프로 넘깁니다. */
export function Lightbox({ images, index, onIndex, onClose }: Props) {
  const [zoom, setZoom] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const count = images.length;
  const go = (step: number) => {
    setZoom(false);
    onIndex((index + step + count) % count);
  };

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && count > 1) go(1);
      else if (e.key === "ArrowLeft" && count > 1) go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const image = images[index];
  if (!image) return null;

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={image.caption || `이미지 ${index + 1}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lightbox-bar">
        <span className="num">{count > 1 ? `${index + 1} / ${count}` : ""}</span>
        <div className="actions">
          <button className="btn" onClick={() => setZoom((z) => !z)}>
            {zoom ? "화면에 맞추기" : "원본 크기"}
          </button>
          <button ref={closeRef} className="btn" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
      <div
        className={`lightbox-stage${zoom ? " zoom" : ""}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        onTouchStart={(e) => {
          touchX.current = e.touches.length === 1 ? e.touches[0].clientX : null;
        }}
        onTouchEnd={(e) => {
          const start = touchX.current;
          touchX.current = null;
          if (start === null || zoom || count < 2) return;
          const dx = e.changedTouches[0].clientX - start;
          if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- 잠시 쓰는 서명 주소라 next/image 최적화를 쓰지 않습니다 */}
        <img src={image.url} alt={image.caption || `이미지 ${index + 1}`} />
      </div>
      <div className="lightbox-foot">
        {count > 1 && (
          <button className="btn" onClick={() => go(-1)} aria-label="이전 이미지">
            ◀
          </button>
        )}
        <p>{image.caption}</p>
        {count > 1 && (
          <button className="btn" onClick={() => go(1)} aria-label="다음 이미지">
            ▶
          </button>
        )}
      </div>
    </div>
  );
}
