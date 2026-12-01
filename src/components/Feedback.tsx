import { Send, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { ApiError, deleteFeedback, markFeedbackRead, sendFeedback, useFeedbackInbox } from "../lib/api";
import { useWardrobe } from "../lib/hooks";
import { Button } from "./Glass";
import { Sheet } from "./Sheet";
import { Sk } from "./Skeleton";
import { toast } from "./Toast";

const MAX = 2000;

/** フィードバックを送る。本文のほかに、着数と端末の情報が運営者に届く */
export function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const { items } = useWardrobe();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const send = async () => {
    if (!body.trim()) return;
    setSending(true);
    try {
      await sendFeedback(body.trim(), `${items.length}着`);
      toast("送信しました");
      onClose();
    } catch (e) {
      toast(e instanceof ApiError && e.status === 429 ? "今日はこれ以上送れません" : "送信できません");
      setSending(false);
    }
  };
  return (
    <Sheet onClose={onClose} label="フィードバック">
      <div className="px-5 pt-1">
        <div className="text-[17px] font-bold">フィードバック</div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, MAX))}
          rows={6}
          aria-label="フィードバック"
          className="glass mt-4 w-full resize-none rounded-[22px] px-4 py-3 text-[15px] leading-relaxed outline-none"
          data-testid="feedback-body"
        />
        <div className="mt-3 flex items-center justify-between">
          <span className="num text-[12px] text-ink-3">
            {body.length}/{MAX}
          </span>
          <Button
            variant="ink"
            className="h-11 px-6 text-[14px]"
            disabled={!body.trim() || sending}
            onClick={send}
            data-testid="feedback-send"
          >
            <Send size={16} /> 送信
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("ja-JP", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** 運営者だけ：届いたフィードバック。開くと既読になる */
export function FeedbackInbox({ onClose }: { onClose: () => void }) {
  const inbox = useFeedbackInbox(true);
  useEffect(() => {
    markFeedbackRead().catch(() => {});
  }, []);
  return (
    <Sheet onClose={onClose} label="届いたフィードバック">
      <div className="px-5 pt-1">
        <div className="flex items-baseline justify-between">
          <div className="text-[17px] font-bold">届いたフィードバック</div>
          {inbox.data && <span className="num text-[12px] text-ink-2">{inbox.data.length}件</span>}
        </div>
        <div className="mt-4 space-y-2.5" data-testid="feedback-inbox">
          {inbox.isLoading && [0, 1, 2].map((i) => <Sk key={i} className="h-24 w-full rounded-[22px]" />)}
          {inbox.isError && <div className="py-6 text-center text-[13px] text-ink-2">読み込めません</div>}
          {inbox.data?.length === 0 && <div className="num py-6 text-center text-[13px] text-ink-2">0件</div>}
          {inbox.data?.map((f, i) => (
            <motion.div
              key={f.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i, 8) * 0.03 }}
              className="glass rounded-[22px] px-4 py-3"
            >
              <div className="flex items-center gap-2 text-[12px] text-ink-2">
                {!f.read && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-buy)]" />}
                <span className="min-w-0 flex-1 truncate">
                  {f.userName} · {f.userEmail}
                </span>
                <span className="num shrink-0">{fmt(f.createdAt)}</span>
                <button
                  type="button"
                  aria-label="削除"
                  className="-mr-1 shrink-0 p-1"
                  onClick={() => deleteFeedback(f.id).catch(() => toast("削除できません"))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="selectable mt-1.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed">
                {f.body}
              </div>
              {f.context && (
                <div className="selectable mt-1.5 truncate text-[11px] text-ink-3">{f.context}</div>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
