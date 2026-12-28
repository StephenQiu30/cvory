"use client";
import { ButtonGroup } from "@/components/ui/button-group";

import { cn } from "@/lib/utils";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import LinkExtension from "@tiptap/extension-link";
import { TextStyle } from "@tiptap/extension-text-style";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Palette,
  Underline as UnderlineIcon,
} from "lucide-react";
import { ActionMenuContent } from "@/components/shared/action-menu";
import { FormDialog } from "@/components/shared/dialogs";
import { LoadingState } from "@/components/shared/feedback";
import { LabeledInput } from "@/components/shared/form-controls";
import { ResumeRichText } from "@/components/preview/resume-rich-text";
import { ColorOption } from "./color-swatch";
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
} from "@/components/ui/dropdown-menu";

interface TiptapEditorProps {
  readonly toolbarHost?: HTMLElement | null;
  readonly focusRequest?: number;
  readonly value: string;
  readonly placeholder?: string;
  readonly ariaLabel: string;
  readonly onChange: (html: string) => void;
}

const TEXT_COLOR_SWATCHES = [
  ["", "跟随正文"],
  ["#1e3a5f", "石板蓝"],
  ["#1f4d3a", "深松绿"],
  ["#991b1b", "暗红"],
] as const;

const editorStyle =
  "w-full px-2.5 py-2 text-base outline-none md:text-sm [&_a]:underline [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-0.5 [&_ul]:list-disc [&_ul]:pl-5";

export function TiptapEditor({
  toolbarHost,
  focusRequest,
  value,
  placeholder,
  ariaLabel,
  onChange,
}: TiptapEditorProps) {
  const editorClass = cn(editorStyle, toolbarHost === undefined ? "min-h-40" : "min-h-24");
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState("");
  const isComposingRef = useRef(false);
  const lastEmittedRef = useRef(value);

  const latestChange = useRef(onChange);
  const activeEditor = useRef<Editor | null>(null);
  useLayoutEffect(() => {
    latestChange.current = onChange;
  }, [onChange]);
  function publish(current: Editor) {
    const html = current.getHTML();
    if (lastEmittedRef.current !== html) {
      lastEmittedRef.current = html;
      latestChange.current(html);
    }
  }

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        blockquote: false,
        link: false,
        underline: false,
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      LinkExtension.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: "noopener noreferrer nofollow",
          target: "_blank",
        },
      }),
    ],
    content: value,
    editorProps: {
      attributes: {
        "aria-label": ariaLabel,
        role: "textbox",
        "aria-multiline": "true",
        "data-slot": "input-group-control",
        class: editorClass,
      },
      handleDOMEvents: {
        compositionstart: () => {
          isComposingRef.current = true;
          return false;
        },
        compositionend: () => {
          isComposingRef.current = false;
          requestAnimationFrame(() => {
            const current = activeEditor.current;
            if (current && !current.isDestroyed && !isComposingRef.current) publish(current);
          });
          return false;
        },
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      if (isComposingRef.current) {
        return;
      }
      publish(currentEditor);
    },
  });

  useLayoutEffect(() => {
    activeEditor.current = editor;
    return () => {
      activeEditor.current = null;
    };
  }, [editor]);
  useEffect(() => {
    if (!editor || isComposingRef.current) {
      return;
    }
    if (value !== lastEmittedRef.current && value !== editor.getHTML()) {
      lastEmittedRef.current = value;
      editor.commands.setContent(value, { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => {
    if (editor && focusRequest) editor.commands.focus("end", { scrollIntoView: false });
  }, [editor, focusRequest]);
  if (!editor) {
    // The landing page already has sample content on the server. Match the editable line breaks.
    if (toolbarHost !== undefined)
      return (
        <InputGroup className="h-auto" aria-busy="true" aria-label={ariaLabel}>
          <ResumeRichText html={value} links={false} className={editorClass} />
        </InputGroup>
      );
    return <LoadingState label={placeholder ?? "正在加载富文本编辑器"} />;
  }

  const applyLink = () => {
    setLinkOpen(false);
    const trimmed = url.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
  };

  const marks = [
    {
      label: "加粗",
      mark: "bold",
      Icon: Bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "斜体",
      mark: "italic",
      Icon: Italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "下划线",
      mark: "underline",
      Icon: UnderlineIcon,
      run: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      label: "无序列表",
      mark: "bulletList",
      Icon: List,
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "有序列表",
      mark: "orderedList",
      Icon: ListOrdered,
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "局部高亮",
      mark: "highlight",
      Icon: Highlighter,
      run: () => editor.chain().focus().toggleHighlight({ color: "#fef08a" }).run(),
    },
  ];
  const toolbar = (
    <div
      aria-label={`${ariaLabel}格式工具栏`}
      role="group"
      className={cn(
        "flex items-center",
        toolbarHost === undefined ? "flex-wrap gap-1" : "justify-center sm:gap-1"
      )}
    >
      {marks.map(({ label, mark, Icon, run }) => (
        <Toggle
          key={mark}
          size="sm"
          aria-label={label}
          title={label}
          pressed={editor.isActive(mark)}
          onPressedChange={run}
        >
          <Icon aria-hidden="true" />
        </Toggle>
      ))}
      <ButtonGroup aria-label="链接与颜色">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="插入或移除链接"
          title="插入或移除链接"
          onClick={() => {
            setUrl(String(editor.getAttributes("link").href ?? ""));
            setLinkOpen(true);
          }}
        >
          <Link2 aria-hidden="true" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" title="文字颜色" aria-label="文字颜色">
              <Palette aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <ActionMenuContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              editor.commands.focus();
            }}
          >
            <DropdownMenuRadioGroup
              value={editor.getAttributes("textStyle").color ?? ""}
              onValueChange={(v) => {
                const command = editor.chain().focus();
                if (v) command.setColor(v).run();
                else command.unsetColor().run();
              }}
            >
              {TEXT_COLOR_SWATCHES.map(([v, name]) => (
                <ColorOption key={name} value={v} name={name} />
              ))}
            </DropdownMenuRadioGroup>
          </ActionMenuContent>
        </DropdownMenu>
      </ButtonGroup>
    </div>
  );
  return (
    <>
      <InputGroup className="h-auto" aria-label={ariaLabel}>
        {toolbarHost === undefined ? (
          <InputGroupAddon align="block-start" className="border-b py-1.5">
            {toolbar}
          </InputGroupAddon>
        ) : (
          toolbarHost && createPortal(toolbar, toolbarHost)
        )}
        <EditorContent editor={editor} className="w-full" />
      </InputGroup>
      {linkOpen && (
        <FormDialog
          title="编辑链接"
          description="输入网址，或清空地址以移除链接。"
          submitLabel="保存"
          onSubmit={applyLink}
          onDismiss={() => setLinkOpen(false)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            editor.commands.focus();
          }}
        >
          <LabeledInput
            label="链接地址"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            inputMode="url"
          />
        </FormDialog>
      )}
    </>
  );
}
