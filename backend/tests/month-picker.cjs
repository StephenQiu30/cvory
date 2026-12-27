const assert = require('node:assert/strict');

module.exports = async function pickMonth(page, label, date) {
  const [year, month] = date.split('-');
  const trigger = page.getByRole('button', {
    name: new RegExp('^' + label + ' '),
  });
  await trigger.click();
  const picker = page.getByRole('dialog', {
    name: '选择' + label,
    exact: true,
  });
  const years = picker.getByRole('combobox', { name: '年份' });
  if ((await years.textContent()).trim() !== year + ' 年') {
    await years.click();
    await page.getByRole('option', { name: year + ' 年', exact: true }).click();
  }
  await picker
    .getByRole('radio', { name: Number(month) + ' 月', exact: true })
    .click();
  await picker.waitFor({ state: 'hidden' });
  assert.equal(
    (await trigger.textContent()).trim(),
    year + ' 年 ' + month + ' 月'
  );
};
