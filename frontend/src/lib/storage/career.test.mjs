import test from "node:test";
import assert from "node:assert/strict";
import { datesToCheck, prepareContact, replaceLine, unsupportedNumbers } from "./career.ts";
test("缺少证据时仅询问岗位要求", () => {
  assert.equal(prepareContact("运营", "数据看板", "", false), "");
  assert.ok(!prepareContact("运营", "数据看板", "内部项目", true).includes("内部项目"));
});
test("时间线索只供核对，保留原始写法", () => {
  assert.deepEqual(datesToCheck("三月入职", "旧稿为四月"), ["三月", "四月"]);
  assert.deepEqual(datesToCheck("核实报表", "2025-02 开始，周报写 2025年3月"), [
    "2025-02",
    "2025年3月",
  ]);
  assert.deepEqual(datesToCheck("三月入职", "三月入职"), []);
  assert.deepEqual(datesToCheck("2025年1月至3月", ""), []);
});
test("同名经历仅修改选中行", () => {
  assert.equal(replaceLine("甲\n甲", 1, "乙"), "甲\n乙");
  assert.equal(replaceLine("甲", 1, "乙"), "甲");
  assert.deepEqual(unsupportedNumbers("参与2项", "提升20%"), ["20%"]);
});
