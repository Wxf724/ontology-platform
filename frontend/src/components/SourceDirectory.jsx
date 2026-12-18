import { useRef } from 'react';
import { Plus, Search } from 'lucide-react';
import { sourceStatus } from './sourceDirectoryFilters';
import PaginationBar from './PaginationBar';
import './sourceDirectory.css';

export default function SourceDirectory({ rows, sources, query, setQuery, origin, setOrigin, filter, setFilter, selectedId,
  busy, onNew, onDetail, onSchema, onTest, page, pageSize, total, setPage, setPageSize }) {
  const search = useRef(null);
  const states = new Set(['已启用', '草稿', '已停用', ...sources.map(sourceStatus)]);
  return <div className="sd-directory">
    <div className="sd-toolbar">
      <div className="sd-search">
        <input type="search" ref={search} value={query} onChange={e => setQuery(e.target.value)}
          aria-label="搜索系统名称或数据源编码" placeholder="搜索系统名称或数据源编码"/>
        <button type="button" aria-label="搜索" onClick={() => search.current?.focus()}><Search size={17}/></button>
      </div>
      <select className="sd-origin-filter" aria-label="数据来源" value={origin} onChange={e => setOrigin(e.target.value)}>
        <option value="all">全部来源</option>
        <option value="knowledge">知识库</option>
        <option value="external">外部系统</option>
      </select>
      <select aria-label="资源使用状态" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">全部资源使用状态</option>
        {[...states].map(s => <option key={s} value={s}>{s}</option>)}
      </select>
      <button className="sd-new" type="button" onClick={onNew}><Plus size={17}/>新建数据源</button>
    </div>

    <section className="sd-panel" aria-label="数据源目录">
      <header><h2>数据源目录</h2><span>选择一行，在右侧查看详情</span></header>
      <div className="sd-scroll">
        <table aria-label="数据源列表">
          <colgroup><col/><col className="sd-type"/><col className="sd-status"/><col className="sd-actions"/></colgroup>
          <thead><tr><th>系统名称 / 编码</th><th>系统类型</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            {rows.map(item => {
              const state = sourceStatus(item);
              const tone = state === '已启用' ? 'ok' : state === '连接异常' ? 'error' : 'idle';
              return <tr key={item.id} className={selectedId === item.id ? 'sd-selected' : ''} onClick={() => onDetail(item)}>
                <td>
                  <button type="button" className="sd-name" title={item.name}>{item.name}</button>
                  <small title={item.kb_path || item.code}><code>{item.code}</code>{item.kb_id && <span> · {item.kb_path}</span>}</small>
                </td>
                <td>{item.kb_id ? '知识库' : item.system_type || '—'}</td>
                <td><span className={'sd-indicator ' + tone}><i/>{state}</span></td>
                <td><div className="sd-links" onClick={e => e.stopPropagation()}>
                  {!item.kb_id && <button type="button" disabled={!!busy} onClick={() => onTest(item)}>联通测试</button>}
                  <button type="button" onClick={() => onSchema(item)}>表结构</button>
                </div></td>
              </tr>;
            })}
          </tbody>
        </table>
        {!rows.length && <div className="sd-empty">
          {sources.length ? <>没有匹配的数据源<button type="button" onClick={() => {setQuery(''); setFilter('all'); setOrigin('all');}}>清空筛选</button></> : '暂无数据源'}
        </div>}
      </div>
      <PaginationBar page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize}/>
    </section>
  </div>;
}
