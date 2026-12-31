"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/shared/disclosure";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/typeset";
import { Assistance } from "./assistance";
import { TextField } from "./fields";

type Props = {
  owner: string;
  input: API.AgentInput;
  requirement?: string;
  prepareInput?: () => Promise<API.AgentInput>;
  draft?: string;
  useLabel: string;
  onApply: (candidate: API.AgentCandidate, supplement: string) => void | Promise<void>;
  disabled?: boolean;
  expanded?: boolean;
  isPrivate?: (value: string) => boolean;
  onRunChange?: (active: boolean) => void;
  onInvalidate?: () => void;
};

/** Parent keys this form by the current document, revision, selection and job. */
export function RoleWriting(props: Props) {
  if (props.expanded) return <WritingBrief {...props} />;
  return (
    <Disclosure title="针对岗位共写" keepMounted>
      <WritingBrief {...props} />
    </Disclosure>
  );
}

function WritingBrief({
  owner,
  input,
  requirement,
  prepareInput,
  draft,
  useLabel,
  onApply,
  disabled,
  isPrivate,
  onRunChange,
  onInvalidate,
}: Props) {
  const [folded, setFolded] = useState(false);
  const handleRunChange = useCallback(
    (active: boolean) => {
      setFolded(active);
      onRunChange?.(active);
    },
    [onRunChange]
  );
  const [jd, setJd] = useState(requirement ?? "");
  const [addition, setAddition] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const supplement = addition.trim();
  const blocked = isPrivate?.(supplement) || isPrivate?.(jd);
  const long = input.source.length + supplement.length > 598 || jd.trim().length > 600;
  const brief = {
    capability: "tailor" as const,
    context: jd.trim(),
    ...(supplement && confirmed ? { supplement } : {}),
  };
  return (
    <div className="grid min-w-0 gap-3">
      {folded ? (
        <div className="grid gap-2">
          <Text muted size="sm" preserve className="max-h-20 overflow-y-auto">
            岗位要求 · {jd.trim()}
          </Text>
          <Button
            type="button"
            className="mobile-control"
            variant="ghost"
            onClick={() => setFolded(false)}
          >
            补充事实或修改岗位要求
          </Button>
        </div>
      ) : (
        <>
          <TextField
            label="本次岗位要求"
            rows={3}
            value={jd}
            onChange={(text) => {
              onInvalidate?.();
              setJd(text);
            }}
            max={600}
            placeholder="粘贴最相关的一条 JD，仅用于判断侧重点"
          />
          <TextField
            label="补充本人事实（可选）"
            value={addition}
            onChange={(text) => {
              onInvalidate?.();
              setAddition(text);
              setConfirmed(false);
            }}
            max={300}
            placeholder="例如，与店长逐项确认差异原因"
          />
          {supplement && (
            <Label>
              <Switch
                checked={confirmed}
                onCheckedChange={(checked) => {
                  onInvalidate?.();
                  setConfirmed(checked);
                }}
              />
              补充内容已核实，属于本人且可以公开
            </Label>
          )}
          <Text muted size="sm">
            对照岗位整理原句、联系草稿和面试题。可以先跳过补充，再根据追问完善事实。
          </Text>
          {blocked && <Text role="alert">输入包含已标记的保密内容，请移除后继续。</Text>}
          {long && (
            <Text role="alert">请将选段与补充合计精简至 598 字以内，岗位要求不超过 600 字。</Text>
          )}
        </>
      )}
      <Assistance
        owner={owner}
        input={{ ...input, ...brief }}
        scope={addition}
        prepareInput={
          prepareInput ? async () => ({ ...(await prepareInput()), ...brief }) : undefined
        }
        draft={draft}
        onRunChange={handleRunChange}
        onRevoke={onInvalidate}
        disabled={disabled || blocked || long || !jd.trim() || (!!supplement && !confirmed)}
        useLabel={(item) => (item.suggestion === input.source ? undefined : useLabel)}
        onUse={(item) => onApply(item, supplement)}
      />
    </div>
  );
}
