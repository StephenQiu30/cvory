"use client";

import { QRCodeSVG } from "qrcode.react";
import { useRef, useState } from "react";
import { isSharingPaused } from "@/lib/request";
import { DialogPanel } from "@/components/shared/dialogs";
import { useToast } from "@/components/shared/notifications";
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
  const toast = useToast();
  const linkInput = useRef<HTMLInputElement>(null);

  async function toggle(enabled: boolean) {
    setBusy(true);
    toast.dismiss();
    try {
      await onToggle(enabled);
      toast.success(enabled ? "已开启只读分享" : "已关闭只读分享");
    } catch (cause) {
      toast.error(
        "未能更新分享状态",
        isSharingPaused(cause) ? "公开分享已暂停，请稍后重试。" : "请检查网络和简历同步状态后重试。"
      );
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("分享链接已复制");
    } catch {
      linkInput.current?.focus();
      linkInput.current?.select();
      toast.info("请手动复制已选中的链接");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) toast.dismiss();
        onOpenChange(next);
      }}
    >
      <DialogPanel onCloseAutoFocus={onCloseAutoFocus}>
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
                aria-busy={busy}
                onCheckedChange={(enabled) => void toggle(enabled)}
              />
            </Field>
            {shareUrl && (
              <>
                <QRCodeSVG
                  role="img"
                  aria-label="只读分享二维码"
                  value={shareUrl}
                  level="M"
                  marginSize={4}
                  size={176}
                  className="mx-auto rounded-lg"
                />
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
              </>
            )}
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
