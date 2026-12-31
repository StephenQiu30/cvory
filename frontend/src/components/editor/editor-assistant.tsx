"use client";

import { Text } from "@/components/ui/typeset";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileCheck2,
  Settings2,
  LayoutTemplate,
  Plus,
  ScanLine,
  PenLine,
  ListChecks,
} from "lucide-react";
import { AssistantLauncher } from "@/components/assistant/launcher";
import { Assistance } from "@/components/career/assistance";
import { FieldSelect } from "@/components/shared/form-controls";
import { MoreActions } from "@/components/shared/action-menu";
import { DropdownMenuGroup, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/shared/icon-button";
import { Button } from "@/components/ui/button";
import {
  ChatPanel,
  ChatPanelMessages,
  ChatPanelGreeting,
  ChatPanelAssistantMessage,
  ChatPanelUserMessage,
} from "@/components/assistant-ui/elements/chat-panel";
import {
  Composer,
  ComposerInput,
  ComposerSend,
  ComposerToolbar,
} from "@/components/assistant-ui/elements/composer";
import { SelectItem } from "@/components/ui/select";
import {
  nextPaperAction,
  sameRevision,
  startSelection,
  type Selection,
} from "@/lib/storage/authoring";
import { getLocalDraftById } from "@/lib/storage/local-drafts";
import { resolveEffectiveStyle } from "@/lib/templates/presets";
import { typographyStep } from "@/lib/templates/smart-one-page";
import { writingFragments, writingSelection, type Cursor } from "@/lib/storage/writing-selection";
import {
  editorCommand,
  locateByType,
  locateSection,
  type AssistantCommand,
} from "@/lib/storage/editor-commands";
import { SectionIcon } from "./section-list";
import { useWritingCursor } from "./use-writing-cursor";
import { WritingAssistance, type Editing, type WritingTask } from "./writing-assistance";

function switchesView(command: AssistantCommand) {
  return command.type === "action" && ["edit", "preview", "style"].includes(command.action);
}

interface Props extends Editing {
  mobile: boolean;
  locate: (target: Selection) => void;
  show: (view: "preview" | "edit" | "style" | "trial" | "fit" | "proof" | "add") => void;
  view: string;
}

export function EditorAssistant(props: Props) {
  const { editor } = props;
  const { item, section } = editor;
  const html = item?.content_html ?? section?.rich_text_html ?? "";
  // Keep an unsent command for this document. Sent requests and selections
  // are scoped more narrowly so a suggestion cannot follow a section switch.
  const [text, setText] = useState("");
  const scope = JSON.stringify([section?.id, item?.id, editor.markdown !== null]);
  const [cursor, choose] = useWritingCursor(html, scope);
  return (
    <AssistantLauncher dock={props.mobile ? "assistant-dock" : undefined}>
      {(minimize) => (
        <EditorPanel
          key={scope}
          {...props}
          text={text}
          setText={setText}
          html={html}
          cursor={cursor}
          choose={choose}
          minimize={minimize}
        />
      )}
    </AssistantLauncher>
  );
}

type PanelProps = Props & {
  text: string;
  setText: (value: string) => void;
  html: string;
  cursor: Cursor | number;
  choose: ReturnType<typeof useWritingCursor>[1];
  minimize: () => void;
};

function EditorPanel({
  text,
  setText,
  editor,
  state,
  view,
  html,
  cursor,
  choose,
  minimize,
  show,
  locate,
}: PanelProps) {
  const [request, setRequest] = useState("");
  const [message, setMessage] = useState("");
  const [task, setTask] = useState<WritingTask>();
  const [sent, setSent] = useState("");
  const [active, setActive] = useState(false);
  const handleRunChange = useCallback((running: boolean) => {
    setActive(running);
    if (!running) {
      setMessage("");
      setSent("");
    }
  }, []);
  const { section, item, pending, markdown, selection, content } = editor;
  const owner = state.authSession?.user.id;
  const visible = content.sections.filter((s) => s.visible);
  const next = nextPaperAction(content);
  const body = useMemo(() => writingFragments(html), [html]);
  const quote = writingSelection(body, cursor);
  const entry = section?.items.findIndex((i) => i.id === item?.id) ?? -1;
  const writing = markdown === null && !!section;

  function run(command: AssistantCommand) {
    if (command.type === "message") return setMessage(command.message);
    if (
      active &&
      (command.type === "request" ||
        (command.type === "action" &&
          ["rewrite", "tailor", "evidence", "interview"].includes(command.action)))
    )
      return setMessage("当前任务仍在面板中。请先处理建议或撤回并清理，再开始新任务。");
    setMessage("");
    // A view change leaves the selection intact. Keep the unsubmitted job brief
    // and let WritingAssistance invalidate it if its actual source changes.
    if (!switchesView(command)) setTask(undefined);
    setRequest("");
    if (command.type === "request") return setRequest(command.text);
    if (command.type === "locate") {
      minimize();
      locate(command.target);
      return;
    }
    const { action } = command;
    switch (action) {
      case "clarify":
        return setMessage("请指定一个章节或页面操作。");
      case "rewrite":
      case "tailor":
      case "interview":
      case "evidence":
        setTask(action);
        if (!writing || !quote) setMessage("请先在经历正文中选择一段文字。");
        return;
      case "basics":
        return run({ type: "locate", target: startSelection });
      case "body":
        return run({
          type: "locate",
          target: section ? { ...selection, field: "body" } : startSelection,
        });
      case "next":
        if (!next) return setMessage("暂时没有待补充的必填项，可以进入校对核对成稿。");
        return run({ type: "locate", target: next.target });
      case "font_larger":
      case "font_smaller":
      case "lines_closer":
      case "lines_wider": {
        if (pending || markdown !== null || state.unsaved || state.cloudSyncState === "conflict")
          return setMessage("请先完成试填、返回表单或处理未保存的修改，再调整整份简历。");
        const { doc, toast } = state;
        const overrides = doc.content.style_overrides;
        const step = typographyStep(resolveEffectiveStyle(doc.template_id, overrides), action);
        if (!step) return setMessage("已经是可用范围的边界。可以打开排版查看其他选项。");
        minimize();
        editor.openPrompt({
          kind: "confirm",
          title: "调整整稿" + step.label + "？",
          description:
            step.before + " → " + step.after + "。其他排版和正文保持不变，应用后可以撤销。",
          action: "应用调整",
          proceed: () => {
            const live = getLocalDraftById(doc.id);
            if (
              !live ||
              !sameRevision(live, doc) ||
              live.version !== doc.version ||
              live.updated_at !== doc.updated_at
            ) {
              toast.info("稿件已经变化，请重新检查排版。");
              return;
            }
            editor.setStyle({ ...overrides, ...step.patch });
            toast.success(step.label + "已调整为 " + step.after + "，可撤销。");
          },
        });
        return;
      }
      case "edit":
      case "preview":
      case "style":
      case "proof":
      case "trial":
      case "fit":
      case "add":
        minimize();
        show(action);
        return;
      default:
        return run(locateByType(visible, action));
    }
  }

  function send() {
    if (!text.trim()) return;
    const command = editorCommand(text, visible, section);
    if (!switchesView(command)) setSent(text.trim());
    setText("");
    run(command);
  }

  return (
    <ChatPanel>
      <ChatPanelMessages>
        {sent && (message || (task && !active)) && (
          <ChatPanelUserMessage>{sent}</ChatPanelUserMessage>
        )}
        {message && <ChatPanelAssistantMessage role="status">{message}</ChatPanelAssistantMessage>}
        {writing && item && !request && (
          <Text muted size="xs" className="truncate" aria-live="polite">
            第 {entry + 1} 条 · {item.title || "新经历"}
            {item.subtitle && " · " + item.subtitle}
          </Text>
        )}
        {request ? (
          <div className="flex min-w-0 flex-col gap-2">
            <ChatPanelUserMessage>{request}</ChatPanelUserMessage>
            <ChatPanelAssistantMessage>
              仅把这条指令发给模型，识别后由你确认执行。
            </ChatPanelAssistantMessage>
            {owner ? (
              <Assistance
                owner={owner}
                input={{ capability: "navigate", source: "", context: request }}
                scope={JSON.stringify([
                  view,
                  selection,
                  state.doc.updated_at,
                  state.doc.version,
                  pending?.item,
                  state.unsaved,
                  state.cloudSyncState,
                ])}
                useLabel={(c) => (c.action && c.action !== "clarify" ? "执行页面操作" : undefined)}
                onUse={({ action }) => {
                  if (action) run({ type: "action", action });
                }}
              />
            ) : (
              <Button variant="secondary" className="mobile-control" onClick={state.login}>
                登录后识别指令
              </Button>
            )}
            <Button
              variant="ghost"
              className="mobile-control justify-self-start"
              onClick={() => setRequest("")}
            >
              返回写作辅助
            </Button>
          </div>
        ) : writing && quote ? (
          <div className="grid min-w-0 gap-3">
            <div className="bg-muted/60 grid min-w-0 gap-2 rounded-xl p-3">
              <div className="flex items-center gap-1">
                <Text as="span" size="xs" medium className="mr-auto">
                  {quote.selected ? "已选文字" : "当前片段"} · {quote.index + 1} /{" "}
                  {body.fragments.length}
                </Text>
                {body.fragments.length > 1 && (
                  <>
                    <IconButton
                      size="icon-sm"
                      label="上一个片段"
                      disabled={quote.index === 0}
                      onClick={() => choose(quote.index - 1)}
                    >
                      <ChevronLeft />
                    </IconButton>
                    <IconButton
                      size="icon-sm"
                      label="下一个片段"
                      disabled={quote.index === body.fragments.length - 1}
                      onClick={() => choose(quote.index + 1)}
                    >
                      <ChevronRight />
                    </IconButton>
                  </>
                )}
              </div>
              <Text
                preserve
                data-assistant-quote=""
                className="max-h-28 overflow-y-auto leading-relaxed"
              >
                {quote.source}
              </Text>
            </div>
            <WritingAssistance
              editor={editor}
              state={state}
              html={html}
              quote={quote}
              task={task}
              userPrompt={task && !message ? sent : undefined}
              onRunChange={handleRunChange}
              onReplace={(cursor, nextHtml) => {
                choose(cursor, nextHtml);
                setTask(undefined);
              }}
            />
            {owner && !task && !active && (
              <Button
                className="mobile-control"
                variant="secondary"
                onClick={() => run({ type: "action", action: "tailor" })}
              >
                针对岗位共写
              </Button>
            )}
            {task && !active && (
              <Button
                variant="ghost"
                size="sm"
                className="mobile-control justify-self-start"
                onClick={() => setTask(undefined)}
              >
                查看全部任务
              </Button>
            )}
          </div>
        ) : (
          <ChatPanelGreeting
            title={
              markdown !== null
                ? "继续编辑简历？"
                : !section
                  ? "想先改哪里？"
                  : body.fragments.length
                    ? "选一段文字"
                    : "写下你的经历"
            }
            hint={
              markdown !== null
                ? "回到表单，选中原文即可改写。"
                : !section
                  ? undefined
                  : body.fragments.length
                    ? "选中正文，试试改写或面试练习。"
                    : "做了什么，怎么做的，结果如何？"
            }
          >
            {markdown === null &&
              !section &&
              visible
                .filter((s) => s.type === "work" || s.type === "projects")
                .map((s) => (
                  <Button
                    key={s.id}
                    variant="ghost"
                    className="h-12 min-w-0 justify-start gap-3 rounded-xl"
                    onClick={() => run(locateSection(s))}
                  >
                    <SectionIcon type={s.type} dataIcon="inline-start" />
                    <Text as="span" className="truncate">
                      {s.title}
                    </Text>
                    <ArrowUpRight aria-hidden data-icon="inline-end" className="ml-auto" />
                  </Button>
                ))}
            {writing && body.fragments.length ? (
              <Button
                variant="secondary"
                className="mobile-control justify-self-center"
                onClick={() => choose(0)}
              >
                查看第一个片段
              </Button>
            ) : markdown !== null || section ? (
              <Button
                variant="secondary"
                className="mobile-control justify-self-center"
                onClick={() => run({ type: "action", action: markdown !== null ? "edit" : "body" })}
              >
                <ArrowUpRight data-icon="inline-start" />
                {markdown !== null ? "返回表单填写" : "去写正文"}
              </Button>
            ) : (
              <Button
                variant="ghost"
                className="h-12 justify-start gap-3 rounded-xl"
                onClick={() => run({ type: "action", action: "proof" })}
              >
                <FileCheck2 aria-hidden data-icon="inline-start" />
                检查成稿
                <ArrowUpRight aria-hidden data-icon="inline-end" className="ml-auto" />
              </Button>
            )}
          </ChatPanelGreeting>
        )}
      </ChatPanelMessages>
      <Composer>
        <ComposerInput
          aria-label="助手指令"
          placeholder={writing && quote ? "试试「改写这段」" : "试试「带我去项目经历」"}
          maxLength={300}
          value={text}
          onChange={(event) => setText(event.currentTarget.value)}
          onSubmit={send}
        />
        <ComposerToolbar>
          <FieldSelect
            label="定位简历章节"
            className="w-fit max-w-[65%] min-w-0 border-0"
            icon={<SectionIcon type={section?.type ?? "basics"} className="size-4" />}
            displayValue={
              (pending ? "试填 · " : "") +
              (markdown !== null ? "Markdown" : (section?.title ?? "基本信息"))
            }
            value={selection.sectionId}
            onValueChange={(value) => {
              const target = visible.find((s) => s.id === value);
              run(target ? locateSection(target) : { type: "locate", target: startSelection });
            }}
          >
            <SelectItem value="basics">基本信息</SelectItem>
            {visible.map((s, index) => (
              <SelectItem key={s.id} value={s.id}>
                {index + 1}. {s.title}
              </SelectItem>
            ))}
          </FieldSelect>
          <MoreActions label="更多助手操作" compact={false}>
            <DropdownMenuGroup>
              <DropdownMenuItem
                onSelect={() =>
                  run({ type: "action", action: view === "预览中" ? "edit" : "preview" })
                }
              >
                <Eye />
                {view === "预览中" ? "继续填写" : "预览"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  run({ type: "action", action: view === "排版中" ? "edit" : "style" })
                }
              >
                <Settings2 />
                {view === "排版中" ? "继续填写" : "排版"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => run({ type: "action", action: "proof" })}>
                <FileCheck2 />
                校对
              </DropdownMenuItem>
              {writing && (
                <DropdownMenuItem onSelect={() => run({ type: "action", action: "body" })}>
                  <PenLine />
                  回到正文
                </DropdownMenuItem>
              )}
              {next && (
                <DropdownMenuItem onSelect={() => run({ type: "action", action: "next" })}>
                  <ListChecks />
                  下一处待补充
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => run({ type: "action", action: "add" })}>
                <Plus />
                添加章节
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => run({ type: "action", action: "trial" })}>
                <LayoutTemplate />
                试换模板
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => run({ type: "action", action: "fit" })}>
                <ScanLine />
                一页试排
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </MoreActions>
          <ComposerSend label="执行指令" idle={!text.trim()} onClick={send} />
        </ComposerToolbar>
      </Composer>
    </ChatPanel>
  );
}
