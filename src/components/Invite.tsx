import { Copy, Play, Share } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { encode } from "uqr";
import { useReducedMotion } from "../lib/hooks";
import { Button } from "./Glass";
import { Sheet } from "./Sheet";
import { Sk } from "./Skeleton";
import { toast } from "./Toast";

/** アプリの入口（このページの origin）。QR とリンクはここを指す */
export const appUrl = () => location.origin;

/** QR コードを SVG のパス1本で描く。ブラウザ内で作るので通信は発生しない */
function QrCode({ text, size = 220 }: { text: string; size?: number }) {
  const { d, n } = useMemo(() => {
    const qr = encode(text, { ecc: "M", border: 0 });
    let path = "";
    qr.data.forEach((row, y) => {
      row.forEach((on, x) => {
        if (on) path += `M${x} ${y}h1v1h-1z`;
      });
    });
    return { d: path, n: qr.size };
  }, [text]);
  const pad = 2;
  return (
    <svg
      viewBox={`${-pad} ${-pad} ${n + pad * 2} ${n + pad * 2}`}
      width={size}
      height={size}
      role="img"
      aria-label={text}
      shapeRendering="crispEdges"
      data-testid="invite-qr"
    >
      <rect x={-pad} y={-pad} width={n + pad * 2} height={n + pad * 2} fill="#fff" />
      <path d={d} fill="#0B0B0F" />
    </svg>
  );
}

/** 紹介動画（30秒・音声つき）。ポスター画像が出るまで後ろのスケルトンが見える */
export function VideoSheet({ onClose }: { onClose: () => void }) {
  const reduced = useReducedMotion();
  return (
    <Sheet onClose={onClose} label="紹介動画" zIndex={60}>
      <div className="px-4 pt-1">
        <div className="relative aspect-video w-full overflow-hidden rounded-[20px]">
          <Sk className="absolute inset-0 rounded-[20px]" />
          {/* biome-ignore lint/a11y/useMediaCaption: 字幕は映像に焼き込み済み */}
          <video
            src="/video/demo.mp4"
            poster="/video/poster.jpg"
            controls
            autoPlay={!reduced}
            playsInline
            preload="metadata"
            className="relative h-full w-full"
            data-testid="invite-video"
          />
        </div>
        <div className="mt-2 text-right text-[11px] text-ink-3">VOICEVOX:No.7</div>
      </div>
    </Sheet>
  );
}

/** 紹介：QR・リンク・紹介動画 */
export function InviteSheet({ onClose }: { onClose: () => void }) {
  const url = appUrl();
  const [video, setVideo] = useState(false);
  const canShare = typeof navigator.share === "function";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast("リンクをコピー");
    } catch {
      toast("コピーできません");
    }
  };
  return (
    <>
      <Sheet onClose={onClose} label="紹介">
        <div className="flex flex-col items-center px-5 pt-1">
          <div className="self-start text-[17px] font-bold">紹介</div>
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="mt-4 rounded-[24px] bg-white p-4 shadow-[0_8px_30px_rgb(11_11_15/0.08)]"
          >
            <QrCode text={url} />
          </motion.div>
          <div className="mt-3 max-w-full truncate text-[12px] text-ink-2">
            {url.replace(/^https?:\/\//, "")}
          </div>
          <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
            {canShare ? (
              <Button
                className="h-12"
                onClick={() => navigator.share({ title: "Motteinai", url }).catch(() => {})}
              >
                <Share size={17} /> 共有
              </Button>
            ) : (
              <Button className="h-12" onClick={copy}>
                <Copy size={17} /> コピー
              </Button>
            )}
            <Button className="h-12" onClick={() => setVideo(true)} data-testid="invite-play">
              <Play size={17} /> 紹介動画
            </Button>
          </div>
          {canShare && (
            <button
              type="button"
              onClick={copy}
              className="mt-3 flex items-center gap-1.5 text-[13px] text-ink-2"
            >
              <Copy size={14} /> リンクをコピー
            </button>
          )}
        </div>
      </Sheet>
      <AnimatePresence>{video && <VideoSheet onClose={() => setVideo(false)} />}</AnimatePresence>
    </>
  );
}
