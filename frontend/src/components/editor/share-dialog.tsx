"use client";

import { useRef, useState } from "react";
import { isSharingPaused } from "@/lib/request";
import { DialogPanel } from "@/components/shared/dialogs";
import { ErrorAlert } from "@/components/shared/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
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
    } catch (cause) {
      setError(
        isSharingPaused(cause)
          ? "公开分享已暂停，请稍后重试。"
          : "分享状态更新失败，请检查网络和简历同步状态后重试。"
      );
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
      <DialogPanel
        onOpenAutoFocus={() => {
          setMessage("");
          setError("");
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>在线只读分享</DialogTitle>
          <DialogDescription>持链接者可查看和下载简历。关闭后链接立即失效。</DialogDescription>
        </DialogHeader>
        {signedIn ? (
          <FieldGroup>
            <Field orientation="horizontal" className="justify-between">
              <FieldLabel htmlFor="share-enabled">启用只读分享链接</FieldLabel>
              <Switch
                id="share-enabled"
                checked={!!shareUrl}
                disabled={busy}
                onCheckedChange={(enabled) => void toggle(enabled)}
              />
            </Field>
            {shareUrl && (
              <InputGroup>
                <InputGroupInput
                  ref={linkInput}
                  readOnly
                  value={shareUrl}
                  aria-label="只读分享链接"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton onClick={() => void copy()}>复制</InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            )}
            {error && <ErrorAlert>{error}</ErrorAlert>}
            <p className="text-muted-foreground text-sm empty:hidden" role="status">
              {busy ? "正在更新分享状态…" : message}
            </p>
          </FieldGroup>
        ) : (
          <Button type="button" className="justify-self-start" onClick={onLogin}>
            登录后开启分享
          </Button>
        )}
      </DialogPanel>
    </Dialog>
  );
}
