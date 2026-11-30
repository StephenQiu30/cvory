"use client";

import { useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

interface ShareDialogProps {
  open: boolean;
  signedIn: boolean;
  shareUrl: string;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  onLogin: () => void;
  onToggle: (enabled: boolean) => Promise<void>;
}

export function ShareDialog({
  open,
  signedIn,
  shareUrl,
  onOpenChange,
  onCloseAutoFocus,
  onLogin,
  onToggle,
}: ShareDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const linkInput = useRef<HTMLInputElement>(null);

  async function toggle(enabled: boolean) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await onToggle(enabled);
      setMessage(enabled ? "只读链接已开启。" : "只读链接已关闭。");
    } catch {
      setError("分享状态更新失败，请检查网络和简历同步状态后重试。");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setMessage("分享链接已复制。");
    } catch {
      linkInput.current?.focus();
      linkInput.current?.select();
      setMessage("请复制已选中的分享链接。");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={() => {
          setMessage("");
          setError("");
        }}
        onCloseAutoFocus={onCloseAutoFocus}
        className="sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle>在线只读分享</DialogTitle>
          <DialogDescription>
            开启后，任何拥有链接的人均可查看和下载这份简历。关闭分享后链接立即失效。
          </DialogDescription>
        </DialogHeader>
        {signedIn ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="share-enabled">启用只读分享链接</FieldLabel>
              <Switch
                id="share-enabled"
                checked={!!shareUrl}
                disabled={busy}
                onCheckedChange={(enabled) => void toggle(enabled)}
              />
            </div>
            {shareUrl && (
              <div className="flex items-center gap-2">
                <Input ref={linkInput} readOnly value={shareUrl} aria-label="只读分享链接" />
                <Button type="button" variant="secondary" size="sm" onClick={() => void copy()}>
                  复制
                </Button>
              </div>
            )}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <p className="text-muted-foreground text-sm empty:hidden" role="status">
              {busy ? "正在更新分享状态…" : message}
            </p>
          </>
        ) : (
          <Button type="button" className="justify-self-start" onClick={onLogin}>
            登录后开启分享
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
