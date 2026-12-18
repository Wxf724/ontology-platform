import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSources, sourceOrigin, sourceStatus } from '../src/components/sourceDirectoryFilters.js';

const folder = { id: 'a', kb_id: 'pay', name: '采购付款', kb_path: '财务共享 / 采购付款', code: 'KB-PAY', status: 'active' };
const repeated = { ...folder, id: 'b', code: 'KB-PAY-2' };
const erp = { id: 'c', name: '财务系统', code: 'ERP', system_type: '业务系统', status: 'active' };
const offline = { id: 'd', name: '仓库', code: 'STOCK', status: 'active', connection_check: { status: 'failed' } };
const sources = [folder, repeated, erp, offline];

test('按来源筛选时保留原排序和重复登记的目录', () => {
  assert.deepEqual(filterSources(sources, '', 'all', 'all'), sources);
  assert.deepEqual(filterSources(sources, '', 'all', 'knowledge'), [folder, repeated]);
  assert.deepEqual(filterSources(sources, '', 'all', 'external'), [erp, offline]);
  assert.equal(sourceOrigin({ ...erp, system_type: '知识库' }), 'external');
});

test('来源与搜索词、状态组合筛选，目录路径与编码均可匹配', () => {
  assert.deepEqual(filterSources(sources, '财务', '已启用', 'knowledge'), [folder, repeated]);
  assert.deepEqual(filterSources(sources, '财务', '已启用', 'external'), [erp]);
  assert.deepEqual(filterSources(sources, '财务', '已启用', 'all'), [folder, repeated, erp]);
  assert.deepEqual(filterSources(sources, '  kb-pay-2 ', 'all', 'knowledge'), [repeated]);
  assert.deepEqual(filterSources(sources, '业务系统', 'all', 'external'), [erp]);
  assert.equal(sourceStatus(offline), '连接异常');
  assert.deepEqual(filterSources(sources, '', '连接异常', 'external'), [offline]);
  assert.deepEqual(filterSources(sources, '', '连接异常', 'knowledge'), []);
});

test('来源筛选覆盖分页前的全部记录，支持零结果', () => {
  const rows = [...Array.from({ length: 25 }, (_, id) => ({...folder, id})), erp];
  assert.equal(filterSources(rows, '', 'all', 'knowledge').length, 25);
  assert.deepEqual(filterSources(rows, '', 'all', 'external'), [erp]);
  assert.deepEqual(filterSources(rows, '无匹配结果', 'all', 'all'), []);
});
