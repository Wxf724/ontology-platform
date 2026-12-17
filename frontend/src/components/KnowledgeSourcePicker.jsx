import { useEffect, useState } from 'react';
import { ChevronRight, Database, Folder, FolderOpen, Info, Search, TableProperties, Trash2 } from 'lucide-react';
import { api } from '../api';
import { directoryCheckState, directorySnapshotId, directoryTables, tableDirectoryTree, toggleDirectory } from './knowledgeTables';
import Modal from './Modal';
import './knowledgeSources.css';

// 原型只模拟目录元数据。节点 ID 与层级相互独立，路径只用于展示和搜索。
const directories = [
  { id: 'finance', name: '财务共享', children: [
    { id: 'pay', name: '采购付款' },
    { id: 'inv', name: '发票管理' },
    { id: 'fin-report', name: '企业决算文档' },
  ] },
  { id: 'review', name: '三重一大项目审查', children: [
    { id: 'project-data', name: '项目审查数据', children: [
      { id: 'project-info', name: '项目资料' },
      { id: 'meeting', name: '会议记录' },
    ] },
    { id: 'review-report', name: '审查报告' },
  ] },
  { id: 'policy', name: '制度中心', children: [
    { id: 'policies', name: '付款管理' },
    { id: 'contracts', name: '合同管理' },
    { id: 'policy-invoice', name: '发票管理' },
  ] },
  { id: 'master', name: '主数据', children: [
    { id: 'org', name: '组织机构' },
    { id: 'vendor', name: '供应商' },
  ] },
];

export function SourceMethod({ knowledge, onChange, disabled }) {
  return <div className="kb-method" role="radiogroup" aria-label="数据来源">
    <label>
      <input type="radio" name="sourceMethod" disabled={disabled} checked={!knowledge} onChange={() => onChange(false)}/>
      <Database size={17} aria-hidden="true"/>外部数据系统
    </label>
    <label>
      <input type="radio" name="sourceMethod" disabled={disabled} checked={knowledge} onChange={() => onChange(true)}/>
      <FolderOpen size={18} aria-hidden="true"/>知识库
    </label>
  </div>;
}

function parentFolders(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return [];
    const parents = node.children && parentFolders(node.children, id);
    if (parents) return [node.id, ...parents];
  }
}

const foldersWithTables = tableDirectoryTree(directories);

export function KnowledgePicker({ selected, onChange, error, disabled, hidden, currentId }) {
  const single = Boolean(currentId);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(() => single
    ? [...(parentFolders(directories, currentId) || []), currentId]
    : ['finance', 'pay']);
  const picked = new Set(selected.map(d => d.id));
  const terms = query.trim().toLowerCase().split(/[，,\s]+/).filter(Boolean);

  function choose(node) {
    const { dir, branch } = node;
    if (!picked.has(dir.id)) {
      const reveal = single ? [dir.id] : branch.map(d => d.id);
      setExpanded(old => [...new Set([...old, ...reveal])]);
    }
    onChange(single ? [dir] : toggleDirectory(node, selected));
  }

  function rows(nodes, depth = 0) {
    return nodes.flatMap(node => {
      const { dir: { id, name, path }, folders, tables } = node;
      const nested = rows(folders, depth + 1);
      const visibleTables = tables.filter(table => {
        const text = [path, table.comment, table.name].join(' ').toLowerCase();
        return terms.every(term => text.includes(term));
      });
      if (!nested.length && !visibleTables.length) return [];
      const open = terms.length > 0 || expanded.includes(id);
      const { checked, included } = single
        ? { checked: picked.has(id), included: false }
        : directoryCheckState(node, picked);
      const Icon = open ? FolderOpen : Folder;
      return <li key={id}>
        <div className={'kb-row' + (included ? ' included' : checked ? ' chosen' : '')}
          style={{ paddingLeft: 8 + depth * 22 }}>
          <button type="button" aria-label={(open ? '收起' : '展开') + name}
            aria-expanded={open} disabled={terms.length > 0}
            onClick={() => setExpanded(open ? expanded.filter(v => v !== id) : [...expanded, id])}>
            <ChevronRight size={15}/>
          </button>
          <label title={path}>
            <input type={single ? 'radio' : 'checkbox'} name={single ? 'kbPath' : undefined}
              aria-label={path} checked={checked} disabled={included}
              onChange={() => choose(node)}/>
            <Icon size={17}/><span>{name}</span>{included && <small>已包含</small>}
            {currentId === id && <small>当前目录</small>}
          </label>
        </div>
        {open && <ul>
          {visibleTables.map(table => <li key={table.name} className="kb-tree-table"
            style={{ paddingLeft: 84 + depth * 22 }} title={table.name}>
            <TableProperties size={15} aria-hidden="true"/>
            <span>{table.comment || table.name}</span>{table.comment && <code>{table.name}</code>}
          </li>)}
          {nested}
        </ul>}
      </li>;
    });
  }

  const tree = rows(foldersWithTables);
  return <fieldset className="kb-picker" hidden={hidden} disabled={disabled || hidden}>
    {!single && <strong className="kb-caption">选择目录</strong>}
    <div className="kb-search"><Search size={16}/>
      <input type="search" placeholder="搜索目录、路径或表名" aria-label="搜索目录或表名" value={query} onChange={e => setQuery(e.target.value)}/>
    </div>
    <div className="kb-scroll">
      {tree.length ? <ul aria-label="知识库目录">{tree}</ul> : <p>没有匹配的目录或数据表</p>}
    </div>
    {error && <p className="kb-error" role="alert">{error}</p>}
    {!single && <p className="kb-note"><Info size={14} aria-hidden="true"/>可多选。每个分支仅按选中的最上级目录建立数据源，包含该目录及子目录下的所有表。</p>}
  </fieldset>;
}

function KnowledgeSidebar({ source, status, tableCount, onClose, onDelete }) {
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  function cancel() {
    setDeleting(false);
    setMessage('');
  }
  async function confirm() {
    if (saving || !deleting) return;
    setSaving(true);
    setMessage('');
    try {
      await onDelete();
      cancel();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSaving(false);
    }
  }

  return <Modal title="数据源详情"
    onClose={() => { if (!saving) deleting ? cancel() : onClose(); }}
    headerActions={!deleting && <div className="kb-detail-actions">
      <button type="button" onClick={() => setDeleting(true)}><Trash2 size={15}/>删除</button>
    </div>}>
    <section className="kb-details">
      <h3>{source.name}</h3>
      {deleting && <div className="kb-delete-confirm" role="alert">
        <strong>确认删除这条数据源登记？</strong>
        <p>知识库中的目录、文件和数据表都会保留。</p>
        {message && <p className="kb-error">{message}</p>}
        <div>
          <button type="button" className="btn secondary" disabled={saving} onClick={cancel}>取消</button>
          <button type="button" className="btn kb-delete-btn" disabled={saving} onClick={confirm}>{saving ? '删除中…' : '确认删除'}</button>
        </div>
      </div>}
      <h4>来源登记信息</h4>
      <dl>
        <div><dt>编码</dt><dd>{source.code}</dd></div>
        <div><dt>系统类型</dt><dd>知识库</dd></div>
        <div><dt>目录路径</dt><dd>{source.kb_path}</dd></div>
        <div><dt>资源使用状态</dt><dd><span className={'kb-state' + (status === '已启用' ? ' active' : '')}>{status}</span></dd></div>
      </dl>
      <h4>目录数据</h4>
      <dl>
        <div><dt>目录下的表</dt><dd>{tableCount}</dd></div>
      </dl>
    </section>
  </Modal>;
}

const tableKey = table => JSON.stringify([table.folder || [], table.name]);

export function KnowledgeDetail({ source, activeId, status, tab, onClose, onDelete }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const snapshotId = directorySnapshotId(source);

  useEffect(() => {
    if (!snapshotId) return;
    let alive = true;
    api(`/api/ontologies/${activeId}/enterprise/data-sources/${source.id}/schema`)
      .then(data => { if (alive) setSnapshot(data.schema.tables); })
      .catch(err => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [activeId, source.id, snapshotId]);

  const tables = snapshotId ? snapshot || [] : directoryTables(directories, source.kb_id);
  const loading = snapshotId && !snapshot && !error;
  const term = query.trim().toLowerCase();
  const matches = text => text.toLowerCase().includes(term);
  const filtered = tables.filter(t => matches([t.name, t.comment, ...(t.folder || []), ...t.columns.flatMap(c => [c.name, c.comment])].join(' ')));
  const current = filtered.find(t => tableKey(t) === selected) || filtered[0];

  if (tab !== 'schema') return <KnowledgeSidebar source={source} status={status}
    tableCount={error ? '读取失败' : loading ? '读取中…' : tables.length + ' 张'}
    onClose={onClose} onDelete={onDelete}/>;

  return <Modal wide title="表结构" subtitle={'知识库 / ' + source.kb_path} onClose={onClose}>
    {error ? <p role="alert">读取表结构失败，{error}</p> : loading ? <p>读取表结构中…</p>
      : !tables.length ? <div className="kb-no-tables"><FolderOpen size={30}/>此目录下暂无数据表</div>
      : <section className="kb-schema">
        <div className="kb-table-nav">
          <div className="kb-search"><Search size={16}/>
            <input type="search" value={query} aria-label="搜索表或字段" placeholder="搜索表或字段" onChange={e => setQuery(e.target.value)}/>
          </div>
          <h3>目录下的表 <small>{filtered.length}</small></h3>
          <div className="kb-table-list">{filtered.map(t =>
            <button key={tableKey(t)} type="button" aria-pressed={current === t} onClick={() => setSelected(tableKey(t))}>
              <TableProperties size={16}/><span>{t.comment || t.name}<small>{t.name}</small></span>
              <small>{t.columns.length} 列</small>
            </button>)}
          </div>
        </div>
        {current ? <div className="kb-columns">
          <header><strong>{current.comment || current.name}</strong><code>{current.name}</code>
            <small>所属目录　{[source.kb_path, ...(current.folder || [])].join(' / ')}</small>
          </header>
          <table aria-label="字段结构">
            <thead><tr><th>字段名称</th><th>字段类型</th><th>字段说明</th></tr></thead>
            <tbody>{current.columns.map(c =>
              <tr key={c.name}><td><code>{c.name}</code>
                {(c.key === 'PRI' || c.is_primary_key || c.primary_key) && <em>主键</em>}
              </td><td>{c.column_type || c.data_type}</td><td>{c.comment || '—'}</td></tr>)}
            </tbody>
          </table>
        </div> : <div className="kb-no-tables">没有匹配的表或字段</div>}
      </section>}
  </Modal>;
}
