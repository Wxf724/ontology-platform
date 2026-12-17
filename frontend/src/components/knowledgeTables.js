// 本地演示目录中的表。已有结构快照的目录以其快照为准。
const table = (name, comment, ...columns) => ({
  name, comment, columns: columns.map(([name, comment, data_type], index) =>
    ({ name, comment, data_type, is_primary_key: index === 0 })),
});

const byDirectory = {
  finance: [table('finance_profile', '财务基础信息表', ['org_id','组织编号','string'], ['fiscal_year','会计年度','integer'], ['currency','记账币种','string'])],
  pay: [
    table('pay_request', '付款申请台账', ['pay_id','申请唯一编号','string'], ['req_amt','申请金额（元）','decimal'], ['is_urgent','加急标识','boolean'], ['memo','附言','string']),
    table('pay_receipt', '付款回单', ['receipt_id','回单编号','string'], ['pay_id','关联申请编号','string'], ['paid_at','支付时间','datetime']),
  ],
  inv: [table('invoice_register','发票登记簿', ['invoice_no','发票号码','string'], ['issue_date','开票日期','date'], ['total_amt','价税合计','decimal'])],
  'fin-report': [table('final_accounts','决算明细', ['record_id','记录编号','string'], ['year','年度','integer'], ['amount','决算金额','decimal'])],
  'project-info': [table('project_register','项目清单', ['project_id','项目编号','string'], ['title','项目名称','string'], ['start_date','立项日期','date'])],
  meeting: [table('meeting_minutes','会议纪要', ['meeting_id','会议编号','string'], ['project_id','项目编号','string'], ['held_at','会议时间','datetime'], ['resolution','会议决议','string'])],
  'review-report': [table('review_result','项目审查结果', ['review_id','审查编号','string'], ['project_id','项目编号','string'], ['conclusion','审查结论','string'])],
  org: [table('org_unit','组织清单', ['org_id','组织编号','string'], ['org_name','组织名称','string'], ['parent_id','上级组织编号','string'])],
  vendor: [table('supplier','供应商名录', ['supplier_id','供应商编号','string'], ['company_name','供应商名称','string'], ['is_active','是否启用','boolean'])],
};

// 只有含表的目录及其上级目录进入选择树，表只用于预览。
export function tableDirectoryTree(nodes, prefix = '', ancestors = []) {
  return nodes.flatMap(({ id, name, children = [] }) => {
    const path = prefix ? prefix + ' / ' + name : name;
    const folders = tableDirectoryTree(children, path, [...ancestors, id]);
    const tables = byDirectory[id] || [];
    if (!folders.length && !tables.length) return [];
    const dir = { id, name, path };
    const branch = [dir, ...folders.flatMap(child => child.branch)];
    return [{ dir, folders, tables, ancestors, branch }];
  });
}

// 只保存本次明确选中的最上层目录，子目录的勾选效果由祖先节点决定。
export function directoryCheckState(node, picked) {
  const included = node.ancestors.some(id => picked.has(id));
  return { checked: included || picked.has(node.dir.id), included };
}

export function toggleDirectory(node, selected) {
  const picked = new Set(selected.map(dir => dir.id));
  const { checked, included } = directoryCheckState(node, picked);
  if (included) return selected;
  if (checked) return selected.filter(dir => dir.id !== node.dir.id);
  // 父目录取代该分支的已有选择，保留其他分支。搜索和折叠不改变范围。
  const branch = new Set(node.branch.map(dir => dir.id));
  return [...selected.filter(dir => !branch.has(dir.id)), node.dir];
}

export function directoryTables(nodes, id) {
  const root = nodes.find(n => n.id === id);
  if (!root) return nodes.flatMap(n => directoryTables(n.children || [], id));
  function collect(node, folder) {
    const own = (byDirectory[node.id] || []).map(t => ({ ...t, folder }));
    return own.concat((node.children || []).flatMap(child => collect(child, [...folder, child.name])));
  }
  return collect(root, []);
}

// 目录范围允许重叠，每次新建的数据源都有独立的稳定编码。
export function directorySource({ id, name, path }, sources = []) {
  const base = 'KB-' + id.toUpperCase();
  const codes = new Set(sources.map(s => s.code));
  let code = base;
  for (let n = 2; codes.has(code); n++) code = base + '-' + n;
  return {
    name, code, status: 'active', category: '知识库',
    payload: { source_origin: 'knowledge', kb_id: id, kb_path: path, system_type: '知识库', physical_object: path },
  };
}

export function directorySnapshotId(source) {
  const id = source.schema_snapshot?.id;
  const origin = source.kb_snapshot_origin;
  return origin && origin.id === id && origin.directory !== source.kb_id ? undefined : id;
}

export function changeDirectory(source, dir) {
  const { code, status, category, description } = source;
  const payload = { kb_id: dir.id, kb_path: dir.path, physical_object: dir.path };
  // 已导入的快照属于原目录。保留它，切回原目录时仍可查看。
  const snapshotId = directorySnapshotId(source);
  if (snapshotId) payload.kb_snapshot_origin = { id: snapshotId, directory: source.kb_id };
  return { code, status, category, description, name: dir.name, payload };
}
