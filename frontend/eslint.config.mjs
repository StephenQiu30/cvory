import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettierConfig from "eslint-config-prettier";

const sharedControls = [
  ["dialog", "DialogContent", "dialogs", "DialogPanel 或 FormDialog"],
  ["alert-dialog", "AlertDialogContent", "dialogs", "ConfirmDialog"],
  ["dropdown-menu", "DropdownMenuContent", "action-menu", "ActionMenuContent 或 MoreActions"],
  ["empty", "Empty", "feedback", "EmptyState"],
  ["alert", "Alert", "feedback", "StatusAlert"],
  ["select", "SelectTrigger", "form-controls", "FieldSelect"],
  ["input", "Input", "form-controls", "FieldInput 或 LabeledInput"],
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettierConfig,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      eqeqeq: ["error", "always"],
    },
  },
  {
    files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
    ignores: ["src/components/ui/**", "src/components/shared/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: sharedControls.map(([source, name, module, replacement]) => ({
            regex: `/ui/${source}$`,
            importNames: [name],
            message: `请复用 @/components/shared/${module} 中的 ${replacement}。`,
          })),
        },
      ],
    },
  },
  {
    files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
    ignores: [
      "src/components/ui/**",
      "src/components/preview/**",
      "src/components/react-bits/**",
      "src/components/assistant-ui/**",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name=/^(p|h[1-6]|strong|small)$/]",
          message: "请使用 ui/typeset 中的 Text、Heading 或 layout/headings 中的标题组件。",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "src/api/**"]),
]);

export default eslintConfig;
