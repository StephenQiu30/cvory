"use client";
import { Disclosure } from "@/components/shared/disclosure";
import { Text } from "@/components/ui/typeset";
import {
  ChatPanelAssistantMessage,
  ChatPanelUserMessage,
  ChatPanelTyping,
} from "@/components/assistant-ui/elements/chat-panel";
import { ModelPicker } from "@/components/assistant/model-picker";
import axios from "axios";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { Item, ItemContent, ItemTitle } from "@/components/ui/item";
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
import { CopyButton, TextField } from "./fields";

type Goal = API.AgentInput["capability"];
const purposes: Record<Goal, string> = {
  navigate: "识别页面操作",
  direction: "梳理下一步",
  evidence: "核对经历与冲突",
  match: "分析岗位要求",
  rewrite: "用 STAR 改写这句",
  tailor: "针对岗位共写",
  greeting: "拟一条招呼语",
  followup: "起草跟进消息",
  interview: "练习面试问答",
  offer: "核对录用条件",
};
const assessmentLabels = {
  direct: "直接依据",
  related: "相邻经验",
  unknown: "缺少依据",
  conflict: "条件冲突",
} as const;

type Props = {
  input: API.AgentInput;
  choices?: readonly { goal: Goal; icon: LucideIcon }[];
  owner?: string;
  onUse?: (candidate: API.AgentCandidate) => void | Promise<void>;
  onRunChange?: (active: boolean) => void;
  onRevoke?: () => void;
  userPrompt?: string;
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
  busy,
  onModelChange,
  onDismiss,
  onConfirm,
}: {
  consent: API.AgentConsent;
  busy: boolean;
  onModelChange: (model: string) => void;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const { input, policy, expires_at: expires } = consent;
  const tailoring = input.capability === "tailor";
  return (
    <FormDialog
      title={purposes[input.capability]}
      description="只发送下方内容。若包含姓名、公司等敏感信息，请取消并修改原文。"
      busy={busy}
      submitLabel={tailoring ? "确认并共写" : "确认并运行一次"}
      onSubmit={onConfirm}
      onDismiss={onDismiss}
    >
      {[
        ["本人材料", input.source],
        ["已核实补充", input.supplement ?? ""],
        [
          tailoring
            ? "岗位要求（仅作参考）"
            : input.capability === "navigate"
              ? "页面指令"
              : "背景资料",
          input.context,
        ],
      ].map(([name, text]) =>
        text ? (
          <Item key={name} variant="muted">
            <ItemContent>
              <ItemTitle>{name}</ItemTitle>
              <Text preserve className="max-h-36 overflow-y-auto">
                {text}
              </Text>
            </ItemContent>
          </Item>
        ) : null
      )}
      {tailoring && (
        <Text size="sm">
          本地模型仅可读取一次本次材料，最多请求两次。改动补充事实或岗位要求后，需要重新确认。
        </Text>
      )}
      <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 text-sm wrap-anywhere">
        <Text muted>模型</Text>
        <div className="min-w-0">
          <ModelPicker policy={policy} disabled={busy} onChange={onModelChange} />
        </div>
        <Text muted>接收方</Text>
        <Text>{policy.recipient}</Text>
        <Text muted>单次费用上限</Text>
        <Text>
          {policy.max_cost_micros === 0
            ? "0 美元"
            : (policy.max_cost_micros / 1000000).toFixed(6) + " 美元"}
        </Text>
      </div>
      <Text muted size="xs" className="leading-relaxed">
        本站加密保存至 {new Date(expires).toLocaleTimeString()}
        ，可撤回授权并清理临时结果。已发送的内容无法收回。建议由你核实，不会自动改稿或投递。
      </Text>
    </FormDialog>
  );
}

function PreparationNotes({ greeting, interview_question: question }: API.AgentCandidate) {
  const [answer, setAnswer] = useState("");
  if (!greeting || !question) return null;
  return (
    <Disclosure title="联系草稿与面试练习" keepMounted>
      <Text medium>给招聘方的消息</Text>
      <Text preserve>{greeting}</Text>
      <CopyButton text={greeting} label="复制联系草稿" />
      <Text medium>面试官可能会问</Text>
      <Text preserve>{question}</Text>
      <TextField label="试答（仅留在本次建议中）" rows={3} value={answer} onChange={setAnswer} />
      <CopyButton text={answer && [question, answer].join("\n")} label="复制问答" />
      <Text muted size="sm">
        试答不会发给模型。更换选段、修改材料、采纳或清理前，请复制需要保留的内容。
      </Text>
    </Disclosure>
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
        <Text role="alert">{error}</Text>
      ) : item ? (
        <ChatPanelAssistantMessage role="status">
          {item.assessment && <Text medium>建议判断 · {assessmentLabels[item.assessment]}</Text>}
          <Text medium>{item.summary}</Text>
          <Text data-career-suggestion="">{item.suggestion}</Text>
          {item.question !== item.suggestion && (
            <Text data-career-question="" muted size="sm" className="border-l-2 pl-3">
              {item.question}
            </Text>
          )}
        </ChatPanelAssistantMessage>
      ) : (
        <div className="flex items-center gap-1" role="status">
          {run?.status === "running" && <ChatPanelTyping aria-hidden />}
          {!run || run.status === "queued"
            ? "任务已提交，等待处理…"
            : run.status === "running"
              ? "正在整理建议，可随时撤回。"
              : run.status === "execution_unknown"
                ? "模型请求结果未知，不会自动重发。"
                : run.status === "cancelled"
                  ? "任务已取消。"
                  : run.error_code === "invalid_response"
                    ? "模型回复未通过校验。请撤回并清理后，精简材料再试。"
                    : "未取得可核实的结果，请保留原文。"}
        </div>
      )}
      {item?.interview_question && <PreparationNotes key={id} {...item} />}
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
  choices,
  onRunChange,
  onRevoke,
  userPrompt,
  prepareInput,
  owner,
  onUse,
  useLabel,
  disabled,
  draft,
}: Props & { owner: string }) {
  const [preview, setPreview] = useState<API.AgentConsent>();
  const [run, setRun] = useState<{ id: string; goal: Goal; prompt?: string }>();
  useLayoutEffect(() => {
    if (!run || !onRunChange) return;
    onRunChange(true);
    return () => onRunChange(false);
  }, [run, onRunChange]);
  const [pending, setPending] = useState<Goal>();
  const busy = !!pending;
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
  async function prepare(goal: Goal, model?: string) {
    if (getStoredAuthSession()?.user.id !== owner) return;
    setPending(goal);
    setError("");
    try {
      const selected = { ...(prepareInput ? await prepareInput() : input), capability: goal };
      if (lifetime.current?.signal.aborted || getStoredAuthSession()?.user.id !== owner) return;
      const result = await previewAgent(model ? { ...selected, model } : selected, {
        signal: lifetime.current?.signal,
      });
      if (lifetime.current?.signal.aborted) return;
      const previous = current.current;
      current.current = result.consent_id;
      if (previous) void revokeAgentRun({ run_id: previous }).catch(() => undefined);
      if (
        result.input.capability !== goal ||
        (model && (result.input.model !== model || result.policy.model !== model))
      ) {
        decline();
        setError("模型已变化，请重新预览。");
        return;
      }
      if (
        (goal === "tailor" || goal === "rewrite") &&
        (result.input.source !== input.source.trim() ||
          result.input.supplement !== input.supplement)
      ) {
        decline();
        setError("本人材料包含会被遮盖的资料，请移除联系方式或另选一段。");
        return;
      }
      setPreview(result);
    } catch (err) {
      if (model) decline();
      setError(explanation(err));
    } finally {
      setPending(undefined);
    }
  }
  function decline() {
    const id = current.current;
    current.current = "";
    setPreview(undefined);
    if (id) void revokeAgentRun({ run_id: id }).catch(() => undefined);
  }
  async function confirm() {
    if (busy || !preview || getStoredAuthSession()?.user.id !== owner) return;
    const goal = preview.input.capability;
    setPending(goal);
    setPreview(undefined);
    const id = preview.consent_id;
    try {
      await submitAgent(
        { input: preview.input, confirmed: true, consent_id: id },
        { signal: lifetime.current?.signal }
      );
      setRun({ id, goal, prompt: userPrompt });
    } catch (err) {
      if (!lifetime.current?.signal.aborted) {
        if (axios.isAxiosError(err) && [409, 410, 422, 429].includes(err.response?.status ?? 0)) {
          setError(explanation(err));
          decline();
        } else setRun({ id, goal, prompt: userPrompt });
      }
    } finally {
      setPending(undefined);
    }
  }
  return (
    <div className="grid min-w-0 gap-3">
      {run ? (
        <>
          {choices && (
            <ChatPanelUserMessage className="justify-self-end">
              {run.prompt || purposes[run.goal]}
            </ChatPanelUserMessage>
          )}
          <Result
            id={run.id}
            owner={owner}
            onUse={run.goal === input.capability ? onUse : undefined}
            useLabel={useLabel}
            draft={draft}
            disabled={disabled}
            onClear={() => {
              current.current = "";
              setRun(undefined);
              onRevoke?.();
            }}
          />
        </>
      ) : choices ? (
        <div className="grid gap-1" role="group" aria-label="写作任务">
          <Text muted size="xs" className="mb-1">
            选择任务，预览后再发送
          </Text>
          {choices.map(({ goal, icon: Icon }) => (
            <PendingButton
              key={goal}
              aria-label={"预览 · " + purposes[goal]}
              variant="ghost"
              className="h-11 justify-start gap-3"
              busy={pending === goal}
              disabled={disabled || busy || !input.source.trim()}
              onClick={() => prepare(goal)}
              icon={<Icon aria-hidden />}
            >
              {purposes[goal]}
              <ChevronRight className="text-muted-foreground ml-auto" aria-hidden />
            </PendingButton>
          ))}
        </div>
      ) : (
        <PendingButton
          variant="outline"
          className="mobile-control justify-self-start"
          busy={busy}
          disabled={disabled || !(input.source.trim() || input.context.trim())}
          onClick={() => prepare(input.capability)}
          icon={<BrandMark />}
        >
          预览 · {purposes[input.capability]}
        </PendingButton>
      )}
      {preview && (
        <Authorization
          busy={busy}
          onModelChange={(model) => prepare(preview.input.capability, model)}
          consent={preview}
          onConfirm={confirm}
          onDismiss={decline}
        />
      )}
      {error && (
        <Text muted size="sm" role="alert">
          {error}
        </Text>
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
    <Disclosure title="找回或撤回临时任务">
      <Text muted>只显示本人未过期的任务。找回的结果仅供核对。</Text>
      <PendingButton variant="outline" busy={busy} onClick={load}>
        查询临时任务
      </PendingButton>
      {runs?.length === 0 && <Text>暂无未过期任务。</Text>}
      {runs?.map((run) => (
        <Disclosure
          key={run.run_id}
          title={
            <>
              {purposes[run.capability]} · {new Date(run.expires_at).toLocaleTimeString()} 到期
            </>
          }
        >
          <Result
            owner={owner}
            id={run.run_id}
            onClear={() => setRuns((old) => old?.filter((r) => r.run_id !== run.run_id))}
          />
        </Disclosure>
      ))}
    </Disclosure>
  );
}
