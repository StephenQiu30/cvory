"use client";

import { useMemo, useState } from "react";
import {
  ArrowUp,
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
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/shared/icon-button";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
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

interface Props extends Editing {
  mobile: boolean;
  locate: (target: Selection) => void;
  show: (view: "preview" | "edit" | "style" | "trial" | "fit" | "proof" | "add") => void;
  view: string;
}

export function EditorAssistant(props: Props) {
  const { editor, state } = props;
  const { item, section } = editor;
  const html = item?.content_html ?? section?.rich_text_html ?? "";
  const scope = JSON.stringify([
    state.authSession?.user.id,
    state.doc.id,
    section?.id,
    item?.id,
    editor.markdown !== null,
  ]);
  const [cursor, choose] = useWritingCursor(html, scope);
  return (
    <AssistantLauncher dock={props.mobile ? "assistant-dock" : undefined}>
      {(minimize) => (
        <EditorPanel
          key={scope}
          {...props}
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
  html: string;
  cursor: Cursor | number;
  choose: (index: number) => void;
  minimize: () => void;
};

function EditorPanel({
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
  const [text, setText] = useState("");
  const [request, setRequest] = useState("");
  const [message, setMessage] = useState("");
  const [task, setTask] = useState<WritingTask>("rewrite");
  const { section, item, pending, markdown, selection, content } = editor;
  const owner = state.authSession?.user.id;
  const visible = content.sections.filter((s) => s.visible);
  const next = nextPaperAction(content);
  const body = useMemo(() => writingFragments(html), [html]);
  const quote = writingSelection(body, cursor);
  const entry = section?.items.findIndex((i) => i.id === item?.id) ?? -1;
  const writing = markdown === null && !!section;

  function run(command: AssistantCommand) {
    setMessage("");
    setRequest("");
    if (command.type === "message") return setMessage(command.message);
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

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-3 text-sm">
      <div className="grid min-h-0 gap-3 overflow-y-auto overscroll-contain">
        <div className="grid min-w-0 gap-2">
          <FieldSelect
            label="定位简历章节"
            icon={<SectionIcon type={section?.type ?? "basics"} className="size-4" />}
            displayValue={
              (pending ? "试填中" : view) +
              " · " +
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
          {writing && item && (
            <p className="text-muted-foreground truncate text-xs" aria-live="polite">
              第 {entry + 1} 条 · {item.title || "新经历"}
              {item.subtitle && " · " + item.subtitle}
            </p>
          )}
        </div>
        {request ? (
          <div className="grid min-w-0 gap-2">
            <p className="wrap-anywhere whitespace-pre-wrap">{request}</p>
            <p className="text-muted-foreground text-xs">只发送这条指令。识别后由你确认操作。</p>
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
              <Button variant="outline" className="mobile-control" onClick={state.login}>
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
            <div className="bg-muted grid min-w-0 gap-1 rounded-lg px-3 py-2">
              <div className="text-muted-foreground flex items-center gap-1 text-xs">
                <span className="mr-auto">
                  {quote.selected ? "已选文字" : "当前片段"} · {quote.index + 1} /{" "}
                  {body.fragments.length}
                </span>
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
              <p
                data-assistant-quote=""
                className="max-h-24 overflow-y-auto wrap-anywhere whitespace-pre-wrap"
              >
                {quote.source}
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["rewrite", "STAR 改写"],
                  ["evidence", "核对经历"],
                  ["interview", "面试追问"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  variant={task === value ? "secondary" : "ghost"}
                  className="mobile-control"
                  size="sm"
                  aria-pressed={task === value}
                  onClick={() => setTask(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <WritingAssistance
              editor={editor}
              state={state}
              html={html}
              quote={quote}
              task={task}
            />
          </div>
        ) : (
          <div className="grid justify-items-start gap-2">
            <p className="text-muted-foreground">
              {markdown !== null
                ? "回到表单后，可以选择经历原文进行改写。"
                : !section
                  ? "选择一段经历，我可以帮你精简表达、核对事实或练习面试。"
                  : body.fragments.length
                    ? "请在同一段、同一格式的正文中选择文字，或从第一个片段开始。"
                    : "写下你做了什么、怎么做的，以及有哪些结果。选中正文后可以改写或练习面试。"}
            </p>
            {writing && body.fragments.length ? (
              <Button variant="secondary" className="mobile-control" onClick={() => choose(0)}>
                查看第一个片段
              </Button>
            ) : (
              <Button
                variant="secondary"
                className="mobile-control"
                onClick={() =>
                  run({
                    type: "action",
                    action: markdown !== null ? "edit" : section ? "body" : next ? "next" : "proof",
                  })
                }
              >
                {markdown !== null
                  ? "返回表单填写"
                  : section
                    ? "去写正文"
                    : (next?.label ?? "检查成稿")}
              </Button>
            )}
          </div>
        )}
        <div className="flex items-center justify-between gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="mobile-control"
            onClick={() => run({ type: "action", action: view === "预览中" ? "edit" : "preview" })}
          >
            <Eye />
            {view === "预览中" ? "继续填写" : "预览"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="mobile-control"
            onClick={() => run({ type: "action", action: view === "排版中" ? "edit" : "style" })}
          >
            <Settings2 />
            {view === "排版中" ? "继续填写" : "排版"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="mobile-control"
            onClick={() => run({ type: "action", action: "proof" })}
          >
            <FileCheck2 />
            校对
          </Button>
          <MoreActions label="更多助手操作" compact={false}>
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
          </MoreActions>
        </div>
        {message && (
          <p role="status" className="text-muted-foreground">
            {message}
          </p>
        )}
      </div>
      <form
        className="shrink-0"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          const command = editorCommand(text, visible, section);
          setText("");
          run(command);
        }}
      >
        <InputGroup className="h-auto min-h-11">
          <InputGroupInput
            aria-label="助手指令"
            placeholder="试试「带我去项目经历」"
            maxLength={300}
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
            }}
          />
          <InputGroupAddon align="inline-end">
            <IconButton
              label="执行指令"
              type="submit"
              variant={text.trim() ? "default" : "secondary"}
              aria-disabled={!text.trim()}
            >
              <ArrowUp />
            </IconButton>
          </InputGroupAddon>
        </InputGroup>
      </form>
    </div>
  );
}
