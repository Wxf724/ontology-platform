import test from 'node:test';
import assert from 'node:assert/strict';
import { changeDirectory, directoryCheckState, directorySnapshotId, directorySource, directoryTables, tableDirectoryTree, toggleDirectory } from '../src/components/knowledgeTables.js';

const pay = { id: 'pay', name: '采购付款', path: '财务共享 / 采购付款' };
const invoice = { id: 'inv', name: '发票管理', path: '财务共享 / 发票管理' };
const dirs = [{ id: 'finance', children: [pay, invoice] }];
const source = { ...directorySource(pay), ...directorySource(pay).payload, status: 'draft', description: '保留原备注' };

test('换目录保留数据源的稳定编码、状态及备注，只更新目录信息与显示名称', () => {
  const changed = changeDirectory(source, invoice);
  assert.equal(changed.code, source.code);
  assert.equal(changed.status, source.status);
  assert.equal(changed.description, source.description);
  assert.equal(changed.name, invoice.name);
  assert.deepEqual(changed.payload, { kb_id: invoice.id, kb_path: invoice.path, physical_object: invoice.path });
  assert.equal(directoryTables(dirs, changed.payload.kb_id).length, 1);
  assert.equal(directoryTables(dirs, 'pay').length, 2);
});

test('改绑后原目录可以再次添加，不占用已有数据源编码', () => {
  const changed = changeDirectory(source, invoice);
  const again = directorySource(pay, [changed]);
  assert.equal(again.code, 'KB-PAY-2');
  assert.equal(directorySource(pay, [again, changed]).code, 'KB-PAY-3');
  assert.equal(again.payload.kb_id, pay.id);
});

test('快照仅在所属目录显示，改回原目录仍可查看', () => {
  const before = { ...source, schema_snapshot: { id: 'snapshot-1' } };
  const moved = { ...before, ...changeDirectory(before, invoice).payload };
  assert.equal(directorySnapshotId(moved), undefined);
  assert.equal(directorySnapshotId({ ...moved, ...changeDirectory(moved, pay).payload }), 'snapshot-1');
  assert.equal(directorySnapshotId({ ...moved, schema_snapshot: { id: 'snapshot-2' } }), 'snapshot-2');
});

test('上层目录包含下属表，空目录没有其他目录的表', () => {
  const all = directoryTables(dirs, 'finance');
  assert.deepEqual(all.map(t => t.folder), [[], [pay.name], [pay.name], [invoice.name]]);
  assert.deepEqual(directoryTables([...dirs, { id: 'empty' }], 'empty'), []);
});

const nested = tableDirectoryTree([{
  id: 'finance', name: '财务共享',
  children: [{ id: 'purchase', name: '采购', children: [pay, invoice] }, { id: 'notes', name: '说明文档' }],
}, { id: 'no-tables', name: '仅有文件' }]);

test('选择树只保留含表的分支，表名只作预览', () => {
  assert.equal(nested.length, 1);
  assert.deepEqual(nested[0].branch.map(d => d.id), ['finance', 'purchase', 'pay', 'inv']);
  const payNode = nested[0].folders[0].folders[0];
  assert.deepEqual(payNode.tables.map(t => t.name), ['pay_request', 'pay_receipt']);
  assert.deepEqual(payNode.ancestors, ['finance', 'purchase']);
  assert.equal(payNode.dir.path, '财务共享 / 采购 / 采购付款');
});

test('选择上级只提交一条数据源，多层子目录显示已包含', () => {
  const root = nested[0];
  const selected = toggleDirectory(root, []);
  assert.deepEqual(selected.map(dir => dir.id), ['finance']);
  const picked = new Set(selected.map(dir => dir.id));
  assert.deepEqual(directoryCheckState(root, picked), { checked: true, included: false });
  for (const child of [root.folders[0], ...root.folders[0].folders]) {
    assert.deepEqual(directoryCheckState(child, picked), { checked: true, included: true });
    assert.deepEqual(toggleDirectory(child, selected), selected);
  }
  assert.deepEqual(toggleDirectory(root, selected), []);
});

test('全部子目录分别勾选也不选中上级及祖先', () => {
  const root = nested[0];
  const parent = root.folders[0];
  let selected = [];
  for (const child of parent.folders) selected = toggleDirectory(child, selected);
  const ids = new Set(selected.map(dir => dir.id));
  assert.equal(directoryCheckState(parent, ids).checked, false);
  assert.equal(directoryCheckState(root, ids).checked, false);
  assert.deepEqual(selected.map(dir => dir.id), ['pay', 'inv']);
});

test('后选父目录只归并本分支，其他分支照常独立登记', () => {
  const root = nested[0];
  const [other] = tableDirectoryTree([{ id: 'org', name: '组织机构' }]);
  const selected = toggleDirectory(root.folders[0].folders[0], [other.dir]);
  const grouped = toggleDirectory(root, selected);
  assert.deepEqual(grouped.map(dir => dir.id), ['org', 'finance']);
  assert.deepEqual(toggleDirectory(root, grouped), [other.dir]);
});

test('跨批次允许源范围重叠，同一张表可以归属多条独立登记', () => {
  const root = nested[0];
  const child = root.folders[0].folders[0];
  const first = directorySource(child.dir);
  const parent = directorySource(root.dir, [first]);
  const again = directorySource(child.dir, [first, parent]);
  assert.deepEqual([first.code, parent.code, again.code], ['KB-PAY', 'KB-FINANCE', 'KB-PAY-2']);
  for (const item of [first, parent, again]) {
    assert.ok(directoryTables(dirs, item.payload.kb_id).some(t => t.name === 'pay_request'));
  }
});

test('直属表和多个下级目录中的表一并展示并保留所属路径', () => {
  const rows = directoryTables([{id:'finance', children:[{id:'purchase',name:'采购',children:[pay,invoice]}]}], 'finance');
  assert.deepEqual(rows.map(t => t.name), ['finance_profile', 'pay_request', 'pay_receipt', 'invoice_register']);
  assert.deepEqual(rows[0].folder, []);
  assert.deepEqual(rows[1].folder, ['采购', '采购付款']);
  assert.deepEqual(rows[3].folder, ['采购', '发票管理']);
});
