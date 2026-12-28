"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Toast } from "radix-ui";
import { CircleAlert, CircleCheck, Info, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";

const icons = { error: CircleAlert, success: CircleCheck, info: Info };
type Message = {
  id: string;
  source: string;
  kind: keyof typeof icons;
  title: string;
  description?: string;
  background: boolean;
  container: HTMLElement;
};

const Notifications = createContext<Dispatch<SetStateAction<Message | null>> | null>(null);

export function useToast() {
  const update = useContext(Notifications);
  const source = useId();
  const sequence = useRef(0);
  if (!update) throw new Error("Missing ToastProvider");

  const toast = useMemo(() => {
    const show = (
      kind: Message["kind"],
      title: string,
      description?: string,
      background = false
    ) => {
      // Keep F8 and the live region in the active Radix focus scope.
      // Submitting disables the focused button, so activeElement can be body.
      const modal = document.querySelector<HTMLElement>(
        ':is([data-slot="dialog-content"], [data-slot="alert-dialog-content"], [data-slot="sheet-content"])[data-state="open"]:not([aria-hidden="true"])'
      );
      update({
        id: source + "-" + ++sequence.current,
        source,
        kind,
        title,
        description,
        background,
        container: modal ?? document.body,
      });
    };
    return {
      error: (title: string, description?: string) => show("error", title, description),
      backgroundError: (title: string, description?: string) =>
        show("error", title, description, true),
      success: (title: string, description?: string) => show("success", title, description),
      info: (title: string, description?: string) => show("info", title, description),
      dismiss: () => update((current) => (current?.source === source ? null : current)),
    };
  }, [source, update]);
  useEffect(() => toast.dismiss, [toast]);
  return toast;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);

  return (
    <Notifications.Provider value={setMessage}>
      {children}
      {message &&
        createPortal(
          <Notification
            key={message.id}
            message={message}
            dismiss={() => setMessage((current) => (current === message ? null : current))}
          />,
          message.container
        )}
    </Notifications.Provider>
  );
}

// Native top-layer positioning keeps the viewport clear of transformed, scrolling dialogs.
function openViewport(node: HTMLDivElement | null) {
  if (node?.isConnected) node.showPopover?.();
}

function Notification({ message, dismiss }: { message: Message; dismiss: () => void }) {
  const { kind, title, description, background, container } = message;
  const Icon = icons[kind];
  return (
    <Toast.Provider label="简序通知" swipeDirection="right" announcerContainer={container}>
      <Item variant="outline" asChild>
        <Toast.Root
          data-slot="toast"
          data-kind={kind}
          type={background ? "background" : "foreground"}
          duration={kind === "error" ? 8000 : 3500}
          onOpenChange={(open) => {
            if (!open) dismiss();
          }}
          className="bg-popover text-popover-foreground motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0 pointer-events-auto flex-nowrap shadow-md data-[swipe=end]:translate-x-full data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x)"
        >
          <ItemMedia variant="icon">
            <Icon aria-hidden className={kind === "error" ? "text-destructive" : undefined} />
          </ItemMedia>
          <ItemContent className="min-w-0 wrap-anywhere">
            <Toast.Title asChild>
              <ItemTitle className="line-clamp-none">{title}</ItemTitle>
            </Toast.Title>
            {description && (
              <Toast.Description asChild>
                <ItemDescription className="line-clamp-none">{description}</ItemDescription>
              </Toast.Description>
            )}
          </ItemContent>
          <Toast.Close asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="关闭提示"
              className="max-[821px]:size-11"
            >
              <X aria-hidden />
            </Button>
          </Toast.Close>
        </Toast.Root>
      </Item>
      <div
        ref={openViewport}
        popover="manual"
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-auto mx-auto my-0 w-[calc(100%-1.5rem)] max-w-sm overflow-visible border-0 bg-transparent p-0 print:hidden",
          container === document.body
            ? "top-[calc(4rem+env(safe-area-inset-top))]"
            : "top-[max(0.75rem,env(safe-area-inset-top))]",
          // Short dialogs with space below their actions can keep the close button clear.
          container.dataset.compactToast === "bottom" &&
            "[@media(max-height:32rem)]:top-auto [@media(max-height:32rem)]:bottom-[max(0.5rem,env(safe-area-inset-bottom))]"
        )}
      >
        <Toast.Viewport
          data-slot="toast-viewport"
          label="消息通知（{hotkey}）"
          className="focus-visible:ring-ring list-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        />
      </div>
    </Toast.Provider>
  );
}

// The recovery action remains available after the spoken notification expires.
export function ReloadAction({ subject, onRetry }: { subject: string; onRetry: () => void }) {
  const toast = useToast();
  useEffect(() => {
    toast.backgroundError(subject + "暂时无法加载", "请检查网络后重试。");
  }, [subject, toast]);
  return (
    <Button variant="outline" className="w-fit max-[821px]:min-h-11" onClick={onRetry}>
      <RefreshCw data-icon="inline-start" />
      重新加载{subject}
    </Button>
  );
}
