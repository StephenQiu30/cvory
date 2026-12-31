"use client";
import { Disclosure } from "@/components/shared/disclosure";
import { Text } from "@/components/ui/typeset";
import {
  ChatPanelAssistantMessage,
  ChatPanelUserMessage,
} from "@/components/assistant-ui/elements/chat-panel";
import { SectionHeading } from "@/components/layout/headings";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Assistance } from "./assistance";
import { CopyButton, TextField } from "./fields";
import { Reminders, type Opportunities } from "./opportunities";
import type { Materials } from "./use-materials";

export const emptyPreferences = { goal: "", limit: "" };
export const emptyPractice = {
  invite: "",
  question: "",
  answer: "",
  notes: "",
  reflection: "",
  reference: "",
  questionSource: "",
  history: [] as { question: string; answer: string }[],
};
export const offerParts = {
  title: "机会名称",
  fixed: "书面固定条件",
  variable: "浮动项与兑现条件",
  verbal: "口头约定",
  unknown: "仍需确认",
};
export const emptyOffer = { title: "", fixed: "", variable: "", verbal: "", unknown: "" };
export type Offer = typeof emptyOffer;
type Preferences = typeof emptyPreferences;
type Practice = typeof emptyPractice;

export function Direction({
  owner,
  value,
  onChange,
  next,
  pause,
}: {
  owner?: string;
  value: Preferences;
  onChange: (value: Preferences) => void;
  next: () => void;
  pause: () => void;
}) {
  const action = value.limit
    ? `带着“${value.limit}”这项限制，挑一份岗位描述。先找出会影响决定的硬条件，无法核实的直接向招聘方确认。`
    : "挑选两份感兴趣的岗位，标出愿意做、希望了解和不能接受的部分。";
  return (
    <>
      <SectionHeading>下一份工作想改变什么？</SectionHeading>
      <TextField
        label="感兴趣的方向"
        placeholder="可以先留空"
        value={value.goal}
        onChange={(goal) => onChange({ ...value, goal })}
        rows={3}
      />
      <TextField
        label="现有时间或必要条件"
        placeholder="例如，每天只有半小时"
        value={value.limit}
        onChange={(limit) => onChange({ ...value, limit })}
        max={500}
      />
      <Text size="sm" className="wrap-anywhere">
        {action}
      </Text>
      <Assistance
        owner={owner}
        input={{ capability: "direction", source: value.goal, context: value.limit }}
      />
      <div className="flex flex-wrap gap-2">
        <Button onClick={next}>比较岗位</Button>
        <CopyButton text={action} label="复制下一步" />
        <Button variant="ghost" onClick={pause}>
          先暂停
        </Button>
      </div>
    </>
  );
}

export function PracticePanel({
  m,
  value,
  onChange,
}: {
  m: Materials;
  value: Practice;
  onChange: (value: Practice) => void;
}) {
  const { invite, answer, notes, reflection, history } = value;
  const selection =
    m.allowed && m.fact
      ? JSON.stringify([
          m.document?.resume_id,
          m.document?.version,
          m.target,
          m.publicationRevision,
          m.fact,
        ])
      : "";
  const reference = !!selection && value.reference === selection;
  const source = reference ? selection : "";
  const question =
    value.question ||
    (reference
      ? `关于“${m.fact}”，你亲自做了什么？`
      : "请介绍一件与本轮面试相关的事，你当时做了什么？");
  const changed = !!value.question && value.questionSource !== source;
  function next(prompt: string) {
    onChange({
      ...value,
      question: prompt,
      questionSource: source,
      answer: "",
      history: answer.trim() ? [...history, { question, answer }] : history,
    });
  }
  const context = [invite, answer.trim() ? "上个问题：" + question + "\n本人回答：" + answer : ""]
    .filter(Boolean)
    .join("\n");
  return (
    <>
      <SectionHeading>一题一答</SectionHeading>
      <TextField
        label="面试邀请或轮次"
        value={invite}
        rows={3}
        onChange={(invite) => onChange({ ...value, invite })}
        placeholder="只给出面试邀请也可以开始"
      />
      {m.allowed && m.fact && (
        <Label>
          <Switch
            checked={reference}
            onCheckedChange={(checked) =>
              onChange({ ...value, reference: checked ? selection : "" })
            }
          />
          引用已选经历
        </Label>
      )}
      <Text size="sm" medium className="wrap-anywhere">
        {question}
      </Text>
      <TextField
        label="我的回答"
        value={answer}
        rows={5}
        onChange={(answer) =>
          onChange({
            ...value,
            answer,
            question,
            questionSource: value.question ? value.questionSource : source,
          })
        }
      />
      {changed && (
        <div className="grid justify-items-start gap-2">
          <Text role="status">经历引用已变化。原题和回答留在本页，不会带入新经历。</Text>
          <Button variant="outline" onClick={() => next("")}>
            {answer.trim() ? "记录原题回答并换题" : "根据当前选择换题"}
          </Button>
        </div>
      )}
      {context.length > 4000 && (
        <Text role="alert">邀请、问题和回答合计超过 4,000 字，请精简后再请求建议。</Text>
      )}
      {!changed && !m.isPrivate(context) && (
        <Assistance
          owner={m.agentOwner}
          input={{
            capability: "interview",
            source: reference ? m.fact : "",
            context,
            ...(reference ? m.anchor : undefined),
          }}
          disabled={context.length > 4000}
          draft={JSON.stringify(value)}
          useLabel={answer.trim() ? "记录回答并追问" : "练习这一题"}
          onUse={(candidate) => next(candidate.question)}
        />
      )}
      {!changed && !!answer.trim() && (
        <Button
          className="w-fit"
          variant="outline"
          onClick={() => next("当时还考虑过哪些方案？怎样核对最后的结果？")}
        >
          记录回答并继续
        </Button>
      )}
      {!!history.length && (
        <Disclosure title={<>本次练习 · {history.length} 题</>}>
          {history.map((item, i) => (
            <div className="flex min-w-0 flex-col gap-2 py-2 text-sm" key={i}>
              <ChatPanelAssistantMessage>{item.question}</ChatPanelAssistantMessage>
              <ChatPanelUserMessage>{item.answer}</ChatPanelUserMessage>
            </div>
          ))}
        </Disclosure>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="面试官原话"
          value={notes}
          rows={3}
          onChange={(notes) => onChange({ ...value, notes })}
        />
        <TextField
          label="我的判断与待核实项"
          value={reflection}
          rows={3}
          onChange={(reflection) => onChange({ ...value, reflection })}
        />
      </div>
      <Text muted size="sm">
        回答与复盘仅在本页展示，不会写进简历。
      </Text>
      <div className="flex flex-wrap gap-2">
        <CopyButton
          label="复制练习与复盘"
          text={[
            ...history.map((x) => x.question + "\n" + x.answer),
            answer ? question + "\n" + answer : "",
            notes && "面试官原话　" + notes,
            reflection && "本人判断　" + reflection,
          ]
            .filter(Boolean)
            .join("\n\n")}
        />
        <Button variant="ghost" onClick={() => onChange(emptyPractice)}>
          结束并清空练习
        </Button>
      </div>
    </>
  );
}

function describe(value: Offer) {
  return (Object.keys(offerParts) as (keyof Offer)[])
    .map((k) => value[k] && offerParts[k] + "　" + value[k])
    .filter(Boolean)
    .join("\n");
}

export function Offers({
  store,
  offers,
  onChange,
  limit,
}: {
  store: Opportunities;
  offers: Offer[];
  onChange: (offers: Offer[]) => void;
  limit: string;
}) {
  const text = offers
    .map((offer, i) => describe(offer) && `机会 ${i + 1}\n${describe(offer)}`)
    .filter(Boolean)
    .join("\n\n");
  return (
    <>
      <SectionHeading>并排核对录用条件</SectionHeading>
      <Text muted size="sm">
        未确认的项目可以留空。口头承诺和浮动收入单列，不计入固定条件。
      </Text>
      <div className="grid min-w-0 grid-cols-2 gap-4">
        {(Object.keys(offerParts) as (keyof Offer)[]).flatMap((part) =>
          offers.map((offer, i) => (
            <TextField
              key={part + i}
              label={`${i + 1} · ${offerParts[part]}`}
              value={offer[part]}
              max={part === "title" ? 80 : 380}
              rows={part === "title" ? undefined : 3}
              onChange={(v) =>
                onChange(offers.map((item, n) => (i === n ? { ...item, [part]: v } : item)))
              }
            />
          ))
        )}
      </div>
      {limit && (
        <Text size="sm" className="wrap-anywhere">
          我的必要条件　{limit}
        </Text>
      )}
      <Assistance
        owner={store.agentOwner}
        input={{ capability: "offer", source: limit, context: text }}
        disabled={!text}
      />
      <div className="flex flex-wrap gap-2">
        <CopyButton text={text} label="复制比较表" />
        <Button variant="ghost" onClick={() => onChange([emptyOffer, emptyOffer])}>
          清空比较
        </Button>
      </div>
      <Reminders store={store} />
    </>
  );
}
