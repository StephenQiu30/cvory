"use client";
import axios from "axios";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import {
  listAgentRuns,
  previewAgent,
  readAgentRun,
  revokeAgentRun,
  submitAgent,
} from "@/api/agent";
import { getStoredAuthSession } from "@/lib/auth-session";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/shared/dialogs";
import { PendingButton } from "@/components/shared/pending-button";
import { useToast } from "@/components/shared/notifications";
import { CopyButton } from "./fields";

type Goal = API.AgentInput["capability"];
const purposes: Record<Goal, string> = {
  navigate: "识别页面操作",
  direction: "梳理下一步",
  evidence: "核对经历与冲突",
  match: "分析岗位要求",
  rewrite: "用 STAR 改写这句",
  greeting: "拟一条招呼语",
  followup: "起草跟进消息",
  interview: "练习面试问答",
  offer: "核对录用条件",
};
type Props = {
  input: API.AgentInput;
  owner?: string;
  onUse?: (candidate: API.AgentCandidate) => void | Promise<void>;
  useLabel?: string | ((candidate: API.AgentCandidate) => string | undefined);
  prepareInput?: () => Promise<API.AgentInput>;
  disabled?: boolean;
  scope?: string;
  draft?: string;
};

function explanation(error: unknown) {
  const status = axios.isAxiosError(error) ? error.response?.status : null;
  if (status === 409) return "资料、版本或费用已变化，请重新核对。";
  if (status === 401 || status === 403) return "会话已变化，请重新登录。";
  if (status === 410 || status === 404) return "本次授权已失效或任务不存在。";
  if (status === 429) return "今日辅助次数或额度已用完。";
  if (status === 422) return "请核对输入，资料过长时只选择必要的几句。";
  return "辅助服务暂不可用，可以继续手动准备。";
}

function Authorization({
  consent,
  onDismiss,
  onConfirm,
}: {
  consent: API.AgentConsent;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const { input, policy, expires_at: expires } = consent;
  return (
    <FormDialog
      title={purposes[input.capability]}
      description="仅本次授权。请先删除不希望提供的姓名、公司或其他敏感信息。"
      submitLabel="确认并运行一次"
      onSubmit={onConfirm}
      onDismiss={onDismiss}
    >
      {[
        ["本人材料", input.source],
        [input.capability === "navigate" ? "页面指令" : "背景资料", input.context],
      ].map(([name, text]) =>
        text ? (
          <div key={name} className="grid gap-1 text-sm">
            <strong>{name}</strong>
            <p className="max-h-40 overflow-y-auto wrap-anywhere whitespace-pre-wrap">{text}</p>
          </div>
        ) : null
      )}
      <div className="text-muted-foreground grid gap-1 text-sm wrap-anywhere">
        <p>
          接收方 {policy.recipient} · {policy.model}
        </p>
        <p>
          单次费用上限{" "}
          {policy.max_cost_micros === 0
            ? "0 美元"
            : (policy.max_cost_micros / 1000000).toFixed(6) + " 美元"}
        </p>
        <p>
          本站临时内容加密保存至 {new Date(expires).toLocaleTimeString()}
          ，可随时撤回。已传给接收方的内容无法收回。
        </p>
        <p>建议需本人核实，不会自动改稿或投递。</p>
      </div>
    </FormDialog>
  );
}

function Result({
  id,
  owner,
  onClear,
  onUse,
  useLabel: actionLabel,
  draft,
  disabled,
}: Pick<Props, "onUse" | "useLabel" | "draft" | "disabled"> & {
  id: string;
  owner: string;
  onClear: () => void;
}) {
  const toast = useToast();
  const [run, setRun] = useState<API.AgentRun>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [clearing, setClearing] = useState(false);
  const valid = useRef(false);
  const revision = useRef(0);
  // A late authorization response must never overwrite new keystrokes.
  useLayoutEffect(() => {
    revision.current += 1;
  }, [draft, disabled]);
  useLayoutEffect(() => {
    valid.current = true;
    return () => {
      valid.current = false;
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      if (getStoredAuthSession()?.user.id !== owner) return;
      try {
        const current = await readAgentRun({ run_id: id }, { signal: controller.signal });
        if (controller.signal.aborted || getStoredAuthSession()?.user.id !== owner) return;
        setRun(current);
        setError("");
        const remaining = Date.parse(current.expires_at) - Date.now();
        if (remaining <= 0) {
          setRun(undefined);
          setError("授权已过期。");
          return;
        }
        if (
          current.status === "running" ||
          current.status === "queued" ||
          current.status === "succeeded"
        ) {
          timer = setTimeout(
            () => void read(),
            Math.min(remaining, current.status === "succeeded" ? 6000 : 850)
          );
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setRun(undefined);
          setError(explanation(err));
        }
      }
    }
    void read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, owner, retry]);
  async function take() {
    const started = revision.current;
    setBusy(true);
    try {
      const current = await readAgentRun({ run_id: id });
      if (
        valid.current &&
        getStoredAuthSession()?.user.id === owner &&
        current.candidate &&
        current.status === "succeeded"
      ) {
        if (
          started !== revision.current ||
          JSON.stringify(run?.candidate) !== JSON.stringify(current.candidate)
        ) {
          toast.info("已保留你的新输入", "如需替换，请再次核对建议。");
          return;
        }
        await onUse?.(current.candidate);
      }
    } catch (err) {
      setRun(undefined);
      setError(explanation(err));
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    setClearing(true);
    try {
      await revokeAgentRun({ run_id: id });
      onClear();
      toast.success("授权已撤回", "临时结果已关闭。");
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        onClear();
        return;
      }
      setRun(undefined);
      setError("撤回尚未确认，请重试。");
    } finally {
      setClearing(false);
    }
  }
  const item = run?.candidate;
  const label =
    typeof actionLabel === "function" ? item && actionLabel(item) : (actionLabel ?? "放入草稿");
  return (
    <div className="grid min-w-0 gap-3 text-sm wrap-anywhere">
      {error ? (
        <p role="alert">{error}</p>
      ) : item ? (
        <div className="grid gap-2 whitespace-pre-wrap">
          <p className="text-muted-foreground">{item.summary}</p>
          <p data-career-suggestion="">{item.suggestion}</p>
          <p>
            <strong>待确认</strong>　{item.question}
          </p>
        </div>
      ) : (
        <p role="status">
          {!run || run.status === "queued"
            ? "任务已提交，等待处理…"
            : run.status === "running"
              ? "正在整理建议，可随时撤回。"
              : run.status === "execution_unknown"
                ? "模型请求结果未知，不会自动重发。"
                : run.status === "cancelled"
                  ? "任务已取消。"
                  : "未取得可核实的结果，请保留原文。"}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {item && onUse && label && (
          <PendingButton
            className="mobile-control"
            busy={busy}
            disabled={clearing || disabled}
            onClick={take}
          >
            {label}
          </PendingButton>
        )}
        {item && !item.action && <CopyButton text={item.suggestion} label="复制建议" />}
        {error && (
          <Button variant="outline" onClick={() => setRetry((n) => n + 1)}>
            重新查询
          </Button>
        )}
        <PendingButton
          className="mobile-control"
          variant="ghost"
          busy={clearing}
          disabled={busy}
          onClick={revoke}
        >
          撤回并清理
        </PendingButton>
      </div>
    </div>
  );
}

export function Assistance(props: Props) {
  if (!props.owner) return null;
  return (
    <SingleRequest
      key={JSON.stringify([props.input, props.scope, props.owner])}
      {...props}
      owner={props.owner}
    />
  );
}

function SingleRequest({
  input,
  prepareInput,
  owner,
  onUse,
  useLabel,
  disabled,
  draft,
}: Props & { owner: string }) {
  const [preview, setPreview] = useState<API.AgentConsent>();
  const [runId, setRunId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<string>("");
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => {
      controller.abort();
      if (current.current && getStoredAuthSession()?.user.id === owner)
        void revokeAgentRun({ run_id: current.current }).catch(() => undefined);
    };
  }, [owner]);
  async function prepare() {
    if (getStoredAuthSession()?.user.id !== owner) return;
    setBusy(true);
    setError("");
    try {
      const selected = prepareInput ? await prepareInput() : input;
      if (lifetime.current?.signal.aborted || getStoredAuthSession()?.user.id !== owner) return;
      const result = await previewAgent(selected, { signal: lifetime.current?.signal });
      if (lifetime.current?.signal.aborted) return;
      current.current = result.consent_id;
      if (prepareInput && input.capability === "rewrite" && result.input.source !== input.source) {
        decline();
        setError("原句包含会被遮盖的资料，请另选一段不含联系方式的文字。");
        return;
      }
      setPreview(result);
    } catch (err) {
      setError(explanation(err));
    } finally {
      setBusy(false);
    }
  }
  function decline() {
    const id = current.current;
    current.current = "";
    setPreview(undefined);
    if (id) void revokeAgentRun({ run_id: id }).catch(() => undefined);
  }
  async function confirm() {
    if (!preview || getStoredAuthSession()?.user.id !== owner) return;
    setBusy(true);
    setPreview(undefined);
    const id = preview.consent_id;
    try {
      await submitAgent(
        { input: preview.input, confirmed: true, consent_id: id },
        { signal: lifetime.current?.signal }
      );
      setRunId(id);
    } catch (err) {
      if (!lifetime.current?.signal.aborted) {
        if (axios.isAxiosError(err) && [409, 410, 422, 429].includes(err.response?.status ?? 0)) {
          setError(explanation(err));
          decline();
        } else setRunId(id);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid min-w-0 justify-items-start gap-3">
      {runId ? (
        <Result
          id={runId}
          owner={owner}
          onUse={onUse}
          useLabel={useLabel}
          draft={draft}
          disabled={disabled}
          onClear={() => {
            current.current = "";
            setRunId("");
          }}
        />
      ) : (
        <PendingButton
          variant="outline"
          className="mobile-control"
          busy={busy}
          disabled={disabled || !(input.source.trim() || input.context.trim())}
          onClick={prepare}
          icon={<Sparkles data-icon="inline-start" />}
        >
          预览 · {purposes[input.capability]}
        </PendingButton>
      )}
      {preview && <Authorization consent={preview} onConfirm={confirm} onDismiss={decline} />}
      {error && (
        <p role="alert" className="text-muted-foreground text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

export function TemporaryRuns({ owner }: { owner: string }) {
  const [runs, setRuns] = useState<API.AgentActiveRun[]>();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function load() {
    setBusy(true);
    try {
      setRuns((await listAgentRuns()).items);
    } catch {
      toast.error("未能读取临时任务", "请稍后重试。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="grid gap-3 text-sm">
      <summary className="cursor-pointer font-medium">找回或撤回临时任务</summary>
      <p className="text-muted-foreground">只显示本人未过期的任务。找回的结果仅供核对。</p>
      <PendingButton variant="outline" busy={busy} onClick={load}>
        查询临时任务
      </PendingButton>
      {runs?.length === 0 && <p>暂无未过期任务。</p>}
      {runs?.map((run) => (
        <details key={run.run_id} className="grid gap-2 border-t py-2">
          <summary className="cursor-pointer">
            {purposes[run.capability]} · {new Date(run.expires_at).toLocaleTimeString()} 到期
          </summary>
          <Result
            owner={owner}
            id={run.run_id}
            onClear={() => setRuns((old) => old?.filter((r) => r.run_id !== run.run_id))}
          />
        </details>
      ))}
    </details>
  );
}
