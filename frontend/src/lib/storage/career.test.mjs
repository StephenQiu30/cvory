import test from "node:test";
import assert from "node:assert/strict";
import {
  disclosureFor,
  markPrivate,
  datesToCheck,
  prepareContact,
  replaceLine,
  unsupportedNumbers,
} from "./career.ts";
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

test("保密选择跟随稿件，拆分、加粗、换标点和重载都不能自动解锁", () => {
  const marks = markPrivate(new Map(), "original", "客户甲项目", true);
  const split = [{ text: "客户甲" }, { text: "项目" }];
  for (const material of ["original", "copied"]) {
    const check = disclosureFor(marks, material, split);
    assert.ok(check.containsPrivate);
    assert.ok(check.isPrivate("客户甲"));
  }
  const changed = disclosureFor(marks, "original", [{ text: "已经改写过" }]);
  assert.ok(changed.needsReview);
  assert.ok(changed.containsPrivate);
  assert.equal(disclosureFor(marks, "other", [{ text: "门店汇总" }]).containsPrivate, false);
  const pasted = markPrivate(marks, "manual", "核对；周报", true);
  assert.ok(disclosureFor(pasted, "manual", [{ text: "核对，周报。" }]).containsPrivate);
  const reviewed = markPrivate(pasted, "manual", "核对；周报", false);
  assert.equal(
    disclosureFor(reviewed, "manual", [{ text: "核对，周报。" }]).containsPrivate,
    false
  );
  assert.ok(disclosureFor(reviewed, "original", split).containsPrivate);
});
