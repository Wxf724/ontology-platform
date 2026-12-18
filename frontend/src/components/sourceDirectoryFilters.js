import { statusLabel } from '../labels.js';

export function sourceOrigin(item) {
  return item.kb_id ? 'knowledge' : 'external';
}

export function sourceStatus(item) {
  if (item.status === 'deprecated') return '已停用';
  if (item.status !== 'active') return statusLabel(item.status) || '未启用';
  return !item.kb_id && ['failed', 'error'].includes(item.connection_check?.status) ? '连接异常' : '已启用';
}

export function filterSources(sources, query, usage, origin) {
  const term = query.trim().toLowerCase();
  return sources.filter(item => {
    if (origin !== 'all' && sourceOrigin(item) !== origin) return false;
    if (usage !== 'all' && sourceStatus(item) !== usage) return false;
    return !term || [item.name, item.code, item.kb_path, item.system_type].join(' ').toLowerCase().includes(term);
  });
}
