import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  collection, doc, onSnapshot, setDoc, deleteDoc, getDocs, query, where
} from 'firebase/firestore';
import {
  Upload, Download, FileDown, Activity,
  ChevronDown, ChevronRight, AlertTriangle, X,
  Link as LinkIcon, Search, Filter, Maximize2, Minimize2,
  CalendarDays, Clock, Flag, CheckCircle2, FolderOpen,
  BarChart2, List, Table2, Trash2, ZoomIn, ZoomOut,
  Info, Layers, Target, ArrowRight, Eye, EyeOff,
  Loader2, RefreshCw, Compass, Users
} from 'lucide-react';

// ==========================================
// SABİTLER VE TARİH / METİN YARDIMCILARI
// ==========================================

const CHUNK_SIZE = 250;          // Firestore 1MB doküman sınırını aşmamak için parça başına görev sayısı
const INITIAL_VISIBLE_ROWS = 120; // Mobil akıcılık için ilk render'da gösterilen satır sayısı
const SCALE_OPTIONS = [
  { key: 0.8, label: '%80', short: 'Sıkı' },
  { key: 0.9, label: '%90', short: 'Küçük' },
  { key: 1, label: '%100', short: 'Orta' },
  { key: 1.15, label: '%115', short: 'Büyük' },
  { key: 1.3, label: '%130', short: 'Geniş' }
];

/**
 * PDF HTML şablonuna basılacak kullanıcı metinlerini güvenli hale getirir.
 */
const escapeHtml = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Yazdırma penceresini güvenli şekilde açıp PDF çıktısını başlatır.
 */
const openPrintWindowWithHtml = (htmlContent, onPopupBlocked) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    onPopupBlocked?.();
    return;
  }
  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();

  setTimeout(() => {
    try {
      printWindow.focus();
      printWindow.print();
    } catch (err) {
      console.error('Yazdırma başlatılamadı:', err);
    }
  }, 250);
};

/**
 * Yerel saat dilimine göre bugünün tarihini YYYY-MM-DD formatında döndürür.
 */
const getTodayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/**
 * Tarih metnini (YYYY-MM-DD, ISO, DD.MM.YYYY, DD/MM/YYYY) güvenli şekilde YYYY-MM-DD biçimine çevirir.
 */
const normalizeDateStr = (raw) => {
  if (!raw) return '';
  const str = String(raw).trim();
  if (!str) return '';

  // ISO veya P6 tarih biçimi: 2026-12-20 veya 2026-12-20 08:00 / 2026-12-20T08:00:00
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // Türkçe / Avrupa tarih biçimi: 20.12.2026 veya 20/12/2026
  const trMatch = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (trMatch) {
    const [, d, m, y] = trMatch;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  return '';
};

/**
 * YYYY-MM-DD metnini UTC kayması olmadan yerel Date nesnesine dönüştürür.
 */
const parseLocalDate = (dateStr) => {
  const norm = normalizeDateStr(dateStr);
  if (!norm) return null;
  const [y, m, d] = norm.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  return isNaN(dt.getTime()) ? null : dt;
};

/**
 * İki tarih arasındaki takvim günü farkını (dahil değil: diff) veya süreyi (dahil: +1) döndürür.
 */
const diffCalendarDays = (startStr, endStr) => {
  const s = parseLocalDate(startStr);
  const e = parseLocalDate(endStr);
  if (!s || !e) return null;
  return Math.round((e.getTime() - s.getTime()) / 86400000);
};

const calculateDurationDays = (startStr, finishStr, isMilestone = false) => {
  if (isMilestone) return 0;
  const diff = diffCalendarDays(startStr, finishStr);
  if (diff === null) return 0;
  return Math.max(1, diff + 1);
};

const addDaysToDate = (dateObj, days) => {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  d.setDate(d.getDate() + days);
  return d;
};

const formatDateShort = (dateStr) => {
  const dt = parseLocalDate(dateStr);
  if (!dt) return '-';
  return dt.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: '2-digit' });
};

const formatDateCompact = (dateStr) => {
  const dt = parseLocalDate(dateStr);
  if (!dt) return '-';
  return dt.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' });
};

const formatDateLong = (dateStr) => {
  const dt = parseLocalDate(dateStr);
  if (!dt) return '-';
  return dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
};

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const safeFloat = (val, fallback = null) => {
  if (val === null || val === undefined || val === '') return fallback;
  const num = parseFloat(String(val).replace(',', '.'));
  return Number.isFinite(num) ? num : fallback;
};

const formatFloatDays = (val) => {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  const rounded = Math.round(val * 10) / 10;
  return `${rounded} g`;
};

const formatPercent = (val) => `${Math.round(clamp(Number(val) || 0, 0, 100))}%`;

const formatFileSize = (bytes) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

/**
 * Görev durumunu ve tarihine göre beklenen (lineer planlanan) ilerlemeyi hesaplar.
 */
const computeExpectedProgress = (task, refDateStr) => {
  if (!task || !refDateStr) return null;
  const start = parseLocalDate(task.start);
  const finish = parseLocalDate(task.finish);
  const ref = parseLocalDate(refDateStr);
  if (!start || !finish || !ref) return null;
  if (ref < start) return 0;
  if (ref >= finish) return 100;
  const total = Math.max(1, finish.getTime() - start.getTime());
  const elapsed = ref.getTime() - start.getTime();
  return Math.round(clamp((elapsed / total) * 100, 0, 100));
};

/**
 * Görevin referans tarihine (Bugün veya Dosya Veri Tarihi) göre gecikme durumunu belirler.
 */
const isTaskDelayed = (task, refDateStr) => {
  if (!task || task.isSummary || task.status === 'completed' || task.progress >= 100) return false;
  if (!task.finish || !refDateStr) return false;
  return task.finish < refDateStr;
};

/**
 * Görevin önümüzdeki X gün içinde başlayıp başlamayacağını veya bitip bitmeyeceğini kontrol eder.
 */
const isTaskInLookahead = (task, refDateStr, days) => {
  if (!task || task.isSummary || task.status === 'completed' || task.progress >= 100) return false;
  const ref = parseLocalDate(refDateStr);
  if (!ref) return false;
  const endWindow = addDaysToDate(ref, days);
  const s = parseLocalDate(task.start);
  const f = parseLocalDate(task.finish);
  if (!s && !f) return false;
  const taskStart = s || f;
  const taskFinish = f || s;
  return taskStart <= endWindow && taskFinish >= ref;
};

/**
 * Özet (executive) WBS seviyesini belirler:
 * En üstte tek bir proje kök satırı varsa ve altında WBS fazları bulunuyorsa bir alt seviyeyi ana faz kabul eder.
 */
const detectExecutiveLevel = (tasks) => {
  const summaryRows = tasks.filter(t => t.isSummary);
  if (summaryRows.length === 0) return 0;
  const minLevel = Math.min(...summaryRows.map(s => s.level));
  const atMin = summaryRows.filter(s => s.level === minLevel);
  const hasNextLevel = summaryRows.some(s => s.level === minLevel + 1);
  return (atMin.length === 1 && hasNextLevel) ? minLevel + 1 : minLevel;
};

/**
 * Türkçe destekli dosya kodlama çözücü:
 * Önce BOM ve katı UTF-8 dener; başarısız olursa Primavera P6 Türkçe export'ları için windows-1254 kullanır.
 */
const decodeFileBuffer = async (file) => {
  let buffer;
  if (typeof file.arrayBuffer === 'function') {
    buffer = await file.arrayBuffer();
  } else {
    buffer = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Dosya okunamadı.'));
      reader.readAsArrayBuffer(file);
    });
  }

  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(buffer);
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(buffer);
    }
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    try {
      return new TextDecoder('windows-1254').decode(buffer);
    } catch {
      return new TextDecoder('iso-8859-9').decode(buffer);
    }
  }
};

/**
 * ISO-8601 süre biçimini (ör: PT80H0M0S veya P5DT4H) saate dönüştürür.
 */
const parseIsoDurationToHours = (iso) => {
  if (!iso || typeof iso !== 'string') return null;
  const match = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (!match) return null;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const mins = Number(match[3] || 0);
  const secs = Number(match[4] || 0);
  return days * 24 + hours + mins / 60 + secs / 3600;
};

/**
 * Namespace'den bağımsız olarak doğrudan alt element metnini okur.
 */
const getDirectChild = (parent, localName) => {
  if (!parent || !parent.children) return null;
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if ((child.localName || child.nodeName.split(':').pop()) === localName) {
      return child;
    }
  }
  return null;
};

const getDirectChildText = (parent, localName) => {
  const el = getDirectChild(parent, localName);
  return el ? (el.textContent || '').trim() : '';
};

const getDirectChildren = (parent, localName) => {
  const list = [];
  if (!parent || !parent.children) return list;
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if ((child.localName || child.nodeName.split(':').pop()) === localName) {
      list.push(child);
    }
  }
  return list;
};

const getAllByLocalName = (root, localName) => {
  if (!root || !root.getElementsByTagName) return [];
  const all = root.getElementsByTagName('*');
  const out = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if ((el.localName || el.nodeName.split(':').pop()) === localName) {
      out.push(el);
    }
  }
  return out;
};

/**
 * Firestore kaydı öncesi tüm görev alanlarını `undefined` olmadan temizler.
 */
const sanitizeTaskRecord = (task, idx) => ({
  uid: String(task.uid ?? `t_${idx}`),
  parentUid: task.parentUid ? String(task.parentUid) : null,
  code: String(task.code || ''),
  wbs: String(task.wbs || `${idx + 1}`),
  wbsCode: String(task.wbsCode || ''),
  name: String(task.name || 'İsimsiz Aktivite'),
  level: Number.isFinite(task.level) ? task.level : 0,
  order: idx,
  isSummary: Boolean(task.isSummary),
  isMilestone: Boolean(task.isMilestone),
  isCritical: Boolean(task.isCritical),
  taskType: String(task.taskType || 'task'),
  status: task.status === 'completed' || task.status === 'active' ? task.status : 'not_started',
  start: normalizeDateStr(task.start) || '',
  finish: normalizeDateStr(task.finish) || '',
  actualStart: normalizeDateStr(task.actualStart) || '',
  actualFinish: normalizeDateStr(task.actualFinish) || '',
  baselineStart: normalizeDateStr(task.baselineStart) || '',
  baselineFinish: normalizeDateStr(task.baselineFinish) || '',
  duration: Number.isFinite(task.duration) ? Math.max(0, Math.round(task.duration * 10) / 10) : 0,
  remainingDuration: Number.isFinite(task.remainingDuration) ? Math.max(0, Math.round(task.remainingDuration * 10) / 10) : 0,
  progress: Math.round(clamp(Number(task.progress) || 0, 0, 100)),
  totalFloatDays: Number.isFinite(task.totalFloatDays) ? Math.round(task.totalFloatDays * 10) / 10 : null,
  predecessors: Array.isArray(task.predecessors)
    ? task.predecessors.slice(0, 40).map(r => ({
        uid: String(r.uid || ''),
        code: String(r.code || ''),
        name: String(r.name || ''),
        type: String(r.type || 'FS'),
        lag: Number.isFinite(r.lag) ? Math.round(r.lag * 10) / 10 : 0
      }))
    : [],
  successors: Array.isArray(task.successors)
    ? task.successors.slice(0, 40).map(r => ({
        uid: String(r.uid || ''),
        code: String(r.code || ''),
        name: String(r.name || ''),
        type: String(r.type || 'FS'),
        lag: Number.isFinite(r.lag) ? Math.round(r.lag * 10) / 10 : 0
      }))
    : [],
  resources: Array.isArray(task.resources)
    ? task.resources.slice(0, 20).map(r => String(r))
    : []
});

/**
 * Özet (WBS) satırlarının tarihlerini, ilerlemesini ve kritiklik bilgisini alt görevlerden türetir.
 */
const rollupTreeMetrics = (tasks) => {
  if (tasks.length === 0) return tasks;

  const copy = tasks.map(t => ({ ...t }));
  const childMap = new Map();
  copy.forEach((t, idx) => {
    if (t.parentUid) {
      if (!childMap.has(t.parentUid)) childMap.set(t.parentUid, []);
      childMap.get(t.parentUid).push(idx);
    }
  });

  const indicesByDepthDesc = copy
    .map((t, idx) => ({ idx, level: t.level }))
    .sort((a, b) => b.level - a.level);

  indicesByDepthDesc.forEach(({ idx }) => {
    const node = copy[idx];
    const childrenIdxs = childMap.get(node.uid);
    if (!childrenIdxs || childrenIdxs.length === 0) return;

    node.isSummary = true;
    const children = childrenIdxs.map(ci => copy[ci]);

    const starts = children.map(c => c.start).filter(Boolean).sort();
    const finishes = children.map(c => c.finish).filter(Boolean).sort();
    const bStarts = children.map(c => c.baselineStart).filter(Boolean).sort();
    const bFinishes = children.map(c => c.baselineFinish).filter(Boolean).sort();
    const aStarts = children.map(c => c.actualStart).filter(Boolean).sort();
    const aFinishes = children.map(c => c.actualFinish).filter(Boolean).sort();

    if (starts.length > 0) node.start = starts[0];
    if (finishes.length > 0) node.finish = finishes[finishes.length - 1];
    if (bStarts.length > 0) node.baselineStart = bStarts[0];
    if (bFinishes.length > 0) node.baselineFinish = bFinishes[bFinishes.length - 1];
    if (aStarts.length > 0) node.actualStart = aStarts[0];

    node.duration = calculateDurationDays(node.start, node.finish, false);

    let weightedSum = 0;
    let totalWeight = 0;
    let allCompleted = true;
    let anyStarted = false;
    let anyCritical = false;
    let minFloat = null;

    children.forEach(c => {
      const w = Math.max(1, c.duration || 1);
      weightedSum += (c.progress || 0) * w;
      totalWeight += w;
      if (c.status !== 'completed' && c.progress < 100) {
        allCompleted = false;
        if (c.isCritical) anyCritical = true;
        if (c.totalFloatDays !== null && (minFloat === null || c.totalFloatDays < minFloat)) {
          minFloat = c.totalFloatDays;
        }
      }
      if (c.status === 'active' || c.status === 'completed' || c.progress > 0) {
        anyStarted = true;
      }
    });

    if (totalWeight > 0) {
      node.progress = Math.round(weightedSum / totalWeight);
    }
    node.status = allCompleted ? 'completed' : anyStarted ? 'active' : 'not_started';
    if (allCompleted && aFinishes.length > 0) node.actualFinish = aFinishes[aFinishes.length - 1];
    node.isCritical = anyCritical;
    node.totalFloatDays = minFloat;
    node.remainingDuration = allCompleted ? 0 : Math.round(node.duration * (1 - node.progress / 100) * 10) / 10;
  });

  return copy;
};

/**
 * Birleşik meta veriyi (proje başlangıcı, bitişi, veri tarihi) görevlerden çıkarır.
 */
const buildScheduleMeta = (tasks, baseMeta) => {
  const leafTasks = tasks.filter(t => !t.isSummary);
  const starts = leafTasks.map(t => t.start).filter(Boolean).sort();
  const finishes = leafTasks.map(t => t.finish).filter(Boolean).sort();

  const projectStart = baseMeta.projectStart || starts[0] || '';
  const projectFinish = baseMeta.projectFinish || finishes[finishes.length - 1] || '';

  return {
    format: baseMeta.format || 'XML',
    fileName: baseMeta.fileName || '',
    projectName: baseMeta.projectName || '',
    dataDate: normalizeDateStr(baseMeta.dataDate) || '',
    projectStart: normalizeDateStr(projectStart) || '',
    projectFinish: normalizeDateStr(projectFinish) || '',
    taskCount: tasks.length,
    activityCount: leafTasks.length
  };
};

// ==========================================
// 1. PRIMAVERA P6 (.XER) AYRIŞTIRICI
// ==========================================

const parsePrimaveraXer = (text, fileName) => {
  const lines = text.split(/\r?\n|\r/);
  const wantedTables = new Set(['PROJECT', 'PROJWBS', 'TASK', 'TASKPRED', 'CALENDAR', 'RSRC', 'TASKRSRC']);
  const tables = {};

  let currentTable = null;
  let currentFields = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    if (line.startsWith('%T\t')) {
      const name = line.slice(3).trim();
      currentTable = wantedTables.has(name) ? name : null;
      currentFields = null;
      if (currentTable && !tables[currentTable]) {
        tables[currentTable] = [];
      }
      continue;
    }

    if (!currentTable) continue;

    if (line.startsWith('%F\t')) {
      currentFields = line.slice(3).split('\t').map(f => f.trim());
      continue;
    }

    if (line.startsWith('%R\t') && currentFields) {
      const values = line.slice(3).split('\t');
      const obj = {};
      for (let c = 0; c < currentFields.length; c++) {
        obj[currentFields[c]] = values[c] !== undefined ? values[c] : '';
      }
      tables[currentTable].push(obj);
      continue;
    }

    if (line.startsWith('%E')) {
      break;
    }
  }

  const rawTasks = tables.TASK || [];
  if (rawTasks.length === 0) {
    throw new Error('XER dosyasında TASK (aktivite) tablosu bulunamadı. Lütfen geçerli bir Primavera P6 .xer dosyası seçin.');
  }

  const taskCountsByProj = {};
  rawTasks.forEach(t => {
    const pid = t.proj_id;
    taskCountsByProj[pid] = (taskCountsByProj[pid] || 0) + 1;
  });

  const projects = tables.PROJECT || [];
  let selectedProjId = Object.keys(taskCountsByProj).sort((a, b) => taskCountsByProj[b] - taskCountsByProj[a])[0];
  const projectObj = projects.find(p => p.proj_id === selectedProjId) || projects[0] || {};
  if (!selectedProjId && projectObj.proj_id) selectedProjId = projectObj.proj_id;

  const calHoursMap = {};
  (tables.CALENDAR || []).forEach(c => {
    const h = safeFloat(c.day_hr_cnt, 8);
    calHoursMap[c.clndr_id] = h > 0 && h <= 24 ? h : 8;
  });

  const rsrcNameMap = {};
  (tables.RSRC || []).forEach(r => {
    rsrcNameMap[r.rsrc_id] = r.rsrc_name || r.rsrc_short_name || '';
  });

  const taskResourcesMap = {};
  (tables.TASKRSRC || []).forEach(tr => {
    const rName = rsrcNameMap[tr.rsrc_id];
    if (!rName) return;
    if (!taskResourcesMap[tr.task_id]) taskResourcesMap[tr.task_id] = new Set();
    taskResourcesMap[tr.task_id].add(rName);
  });

  const taskById = {};
  const filteredTasks = rawTasks.filter(t => !selectedProjId || t.proj_id === selectedProjId);
  filteredTasks.forEach(t => { taskById[t.task_id] = t; });

  const predTypeMap = { PR_FS: 'FS', PR_SS: 'SS', PR_FF: 'FF', PR_SF: 'SF' };
  const predsByTaskId = {};
  const succsByTaskId = {};

  (tables.TASKPRED || []).forEach(rel => {
    const succTask = taskById[rel.task_id];
    const predTask = taskById[rel.pred_task_id];
    if (!succTask || !predTask) return;

    const hoursPerDay = calHoursMap[succTask.clndr_id] || 8;
    const lagHours = safeFloat(rel.lag_hr_cnt, 0) || 0;
    const lagDays = Math.round((lagHours / hoursPerDay) * 10) / 10;
    const type = predTypeMap[rel.pred_type] || 'FS';

    if (!predsByTaskId[succTask.task_id]) predsByTaskId[succTask.task_id] = [];
    predsByTaskId[succTask.task_id].push({
      uid: `p6_t_${predTask.task_id}`,
      code: predTask.task_code || '',
      name: predTask.task_name || '',
      type,
      lag: lagDays
    });

    if (!succsByTaskId[predTask.task_id]) succsByTaskId[predTask.task_id] = [];
    succsByTaskId[predTask.task_id].push({
      uid: `p6_t_${succTask.task_id}`,
      code: succTask.task_code || '',
      name: succTask.task_name || '',
      type,
      lag: lagDays
    });
  });

  const tasksByWbs = {};
  filteredTasks.forEach(t => {
    const wid = t.wbs_id || '__ROOT__';
    if (!tasksByWbs[wid]) tasksByWbs[wid] = [];
    tasksByWbs[wid].push(t);
  });

  const rawWbs = (tables.PROJWBS || []).filter(w => !selectedProjId || w.proj_id === selectedProjId);
  const wbsById = {};
  const wbsChildrenMap = {};
  rawWbs.forEach(w => { wbsById[w.wbs_id] = w; });

  rawWbs.forEach(w => {
    const pid = w.parent_wbs_id && wbsById[w.parent_wbs_id] ? w.parent_wbs_id : '__ROOT__';
    if (!wbsChildrenMap[pid]) wbsChildrenMap[pid] = [];
    wbsChildrenMap[pid].push(w);
  });

  Object.values(wbsChildrenMap).forEach(arr => {
    arr.sort((a, b) => (Number(a.seq_num) || 0) - (Number(b.seq_num) || 0) || (a.wbs_short_name || '').localeCompare(b.wbs_short_name || ''));
  });

  const convertP6Task = (t, level, parentUid, wbsPath) => {
    const hoursPerDay = calHoursMap[t.clndr_id] || 8;
    const isMilestone = t.task_type === 'TT_Mile' || t.task_type === 'TT_FinMile';
    const isLOE = t.task_type === 'TT_LOE';

    const actStart = normalizeDateStr(t.act_start_date);
    const actEnd = normalizeDateStr(t.act_end_date);
    const earlyStart = normalizeDateStr(t.early_start_date);
    const earlyEnd = normalizeDateStr(t.early_end_date);
    const restartDate = normalizeDateStr(t.restart_date);
    const reendDate = normalizeDateStr(t.reend_date);
    const targetStart = normalizeDateStr(t.target_start_date);
    const targetEnd = normalizeDateStr(t.target_end_date);

    let start = actStart || restartDate || earlyStart || targetStart;
    let finish = actEnd || reendDate || earlyEnd || targetEnd;
    if (isMilestone) {
      start = start || finish;
      finish = finish || start;
    }

    const origDrtnHours = safeFloat(t.target_drtn_hr_cnt, null);
    const remDrtnHours = safeFloat(t.remain_drtn_hr_cnt, null);
    const duration = isMilestone
      ? 0
      : origDrtnHours !== null
        ? Math.round((origDrtnHours / hoursPerDay) * 10) / 10
        : calculateDurationDays(start, finish, false);

    const remainingDuration = isMilestone
      ? 0
      : remDrtnHours !== null
        ? Math.round((remDrtnHours / hoursPerDay) * 10) / 10
        : duration;

    const status =
      t.status_code === 'TK_Complete'
        ? 'completed'
        : t.status_code === 'TK_Active'
          ? 'active'
          : 'not_started';

    let progress = 0;
    if (status === 'completed') {
      progress = 100;
    } else if (status === 'active') {
      const phys = safeFloat(t.phys_complete_pct, null);
      const pctType = t.complete_pct_type;
      if (pctType === 'CP_Phys' && phys !== null) {
        progress = phys;
      } else if (origDrtnHours && origDrtnHours > 0 && remDrtnHours !== null) {
        progress = ((origDrtnHours - remDrtnHours) / origDrtnHours) * 100;
      } else if (phys !== null) {
        progress = phys;
      }
    }

    const floatHours = safeFloat(t.total_float_hr_cnt, null);
    const totalFloatDays = floatHours !== null ? Math.round((floatHours / hoursPerDay) * 10) / 10 : null;
    const isCritical =
      status !== 'completed' &&
      (t.driving_path_flag === 'Y' || (totalFloatDays !== null && totalFloatDays <= 0));

    return {
      uid: `p6_t_${t.task_id}`,
      parentUid,
      code: t.task_code || '',
      wbs: wbsPath,
      wbsCode: '',
      name: t.task_name || 'İsimsiz Aktivite',
      level,
      isSummary: false,
      isMilestone,
      isCritical,
      taskType: isMilestone ? 'milestone' : isLOE ? 'loe' : 'task',
      status,
      start,
      finish,
      actualStart: actStart,
      actualFinish: actEnd,
      baselineStart: targetStart,
      baselineFinish: targetEnd,
      duration,
      remainingDuration,
      progress: Math.round(clamp(progress, 0, 100)),
      totalFloatDays,
      predecessors: predsByTaskId[t.task_id] || [],
      successors: succsByTaskId[t.task_id] || [],
      resources: taskResourcesMap[t.task_id] ? Array.from(taskResourcesMap[t.task_id]) : []
    };
  };

  const visitedCheck = new Set();
  const hasTasksInSubtree = (wbsId) => {
    if (visitedCheck.has(wbsId)) return false;
    visitedCheck.add(wbsId);
    if ((tasksByWbs[wbsId] || []).length > 0) return true;
    const kids = wbsChildrenMap[wbsId] || [];
    return kids.some(k => hasTasksInSubtree(k.wbs_id));
  };

  const flattened = [];
  const visitedWalk = new Set();

  const walkWbs = (wbsNode, level, parentUid, pathPrefix) => {
    if (visitedWalk.has(wbsNode.wbs_id)) return;
    visitedWalk.add(wbsNode.wbs_id);

    const isProjectRootNode = wbsNode.proj_node_flag === 'Y' && level === 0;
    const directTasks = tasksByWbs[wbsNode.wbs_id] || [];
    const childWbsList = (wbsChildrenMap[wbsNode.wbs_id] || []).filter(k => {
      visitedCheck.clear();
      return hasTasksInSubtree(k.wbs_id);
    });

    if (directTasks.length === 0 && childWbsList.length === 0) return;

    let currentParentUid = parentUid;
    let nextLevel = level;
    let currentPath = pathPrefix;

    if (!isProjectRootNode || directTasks.length > 0) {
      const uid = `p6_w_${wbsNode.wbs_id}`;
      flattened.push({
        uid,
        parentUid,
        code: '',
        wbs: pathPrefix || '1',
        wbsCode: wbsNode.wbs_short_name || '',
        name: wbsNode.wbs_name || wbsNode.wbs_short_name || 'WBS',
        level,
        isSummary: true,
        isMilestone: false,
        isCritical: false,
        taskType: 'summary',
        status: 'not_started',
        start: '',
        finish: '',
        actualStart: '',
        actualFinish: '',
        baselineStart: '',
        baselineFinish: '',
        duration: 0,
        remainingDuration: 0,
        progress: 0,
        totalFloatDays: null,
        predecessors: [],
        successors: [],
        resources: []
      });
      currentParentUid = uid;
      nextLevel = level + 1;
      currentPath = pathPrefix || '1';
    }

    let childCounter = 0;
    childWbsList.forEach(cw => {
      childCounter += 1;
      const cwPath = currentPath ? `${currentPath}.${childCounter}` : `${childCounter}`;
      walkWbs(cw, nextLevel, currentParentUid, cwPath);
    });

    const sortedTasks = [...directTasks].sort((a, b) => {
      const sa = normalizeDateStr(a.act_start_date || a.early_start_date || a.target_start_date);
      const sb = normalizeDateStr(b.act_start_date || b.early_start_date || b.target_start_date);
      return sa.localeCompare(sb) || (a.task_code || '').localeCompare(b.task_code || '');
    });

    sortedTasks.forEach(t => {
      childCounter += 1;
      const tPath = currentPath ? `${currentPath}.${childCounter}` : `${childCounter}`;
      flattened.push(convertP6Task(t, nextLevel, currentParentUid, tPath));
    });
  };

  const rootWbsList = wbsChildrenMap.__ROOT__ || [];
  let rootCounter = 0;
  rootWbsList.forEach(rw => {
    rootCounter += 1;
    walkWbs(rw, 0, null, `${rootCounter}`);
  });

  const orphanTasks = filteredTasks.filter(t => !t.wbs_id || !wbsById[t.wbs_id]);
  orphanTasks.forEach((t, idx) => {
    flattened.push(convertP6Task(t, 0, null, `${rootCounter + idx + 1}`));
  });

  const finalRaw = flattened.length > 0
    ? flattened
    : filteredTasks.map((t, i) => convertP6Task(t, 0, null, `${i + 1}`));

  const rolled = rollupTreeMetrics(finalRaw).map(sanitizeTaskRecord);
  const meta = buildScheduleMeta(rolled, {
    format: 'Primavera P6 (.XER)',
    fileName,
    projectName: projectObj.proj_short_name || projectObj.proj_name || fileName.replace(/\.[^.]+$/, ''),
    dataDate: projectObj.last_recalc_date || '',
    projectStart: projectObj.plan_start_date || '',
    projectFinish: projectObj.scd_end_date || projectObj.target_end_date || ''
  });

  return { meta, tasks: rolled };
};

// ==========================================
// 2. PRIMAVERA P6 XML (.XML) AYRIŞTIRICI
// ==========================================

const parsePrimaveraXml = (xmlDoc, fileName) => {
  const projectNodes = getAllByLocalName(xmlDoc, 'Project');
  const projectEl = projectNodes[0] || null;
  const projectName = projectEl ? (getDirectChildText(projectEl, 'Name') || getDirectChildText(projectEl, 'Id')) : '';
  const dataDate = projectEl ? getDirectChildText(projectEl, 'DataDate') : '';
  const projPlanStart = projectEl ? getDirectChildText(projectEl, 'PlannedStartDate') : '';
  const projFinish = projectEl ? (getDirectChildText(projectEl, 'FinishDate') || getDirectChildText(projectEl, 'ScheduledFinishDate')) : '';

  const wbsEls = getAllByLocalName(xmlDoc, 'WBS');
  const activityEls = getAllByLocalName(xmlDoc, 'Activity');
  if (activityEls.length === 0) {
    throw new Error('Primavera P6 XML dosyasında <Activity> kaydı bulunamadı.');
  }

  const relEls = getAllByLocalName(xmlDoc, 'Relationship');
  const rsrcEls = getAllByLocalName(xmlDoc, 'Resource');
  const assignEls = getAllByLocalName(xmlDoc, 'ResourceAssignment');

  const rsrcNameMap = {};
  rsrcEls.forEach(r => {
    const oid = getDirectChildText(r, 'ObjectId');
    const name = getDirectChildText(r, 'Name') || getDirectChildText(r, 'Id');
    if (oid && name) rsrcNameMap[oid] = name;
  });

  const actResourcesMap = {};
  assignEls.forEach(a => {
    const aOid = getDirectChildText(a, 'ActivityObjectId');
    const rOid = getDirectChildText(a, 'ResourceObjectId');
    const rName = rsrcNameMap[rOid];
    if (!aOid || !rName) return;
    if (!actResourcesMap[aOid]) actResourcesMap[aOid] = new Set();
    actResourcesMap[aOid].add(rName);
  });

  let maxPct = 0;
  const rawActs = activityEls.map(el => {
    const oid = getDirectChildText(el, 'ObjectId') || getDirectChildText(el, 'Id');
    const pctStr =
      getDirectChildText(el, 'PhysicalPercentComplete') ||
      getDirectChildText(el, 'PercentComplete') ||
      getDirectChildText(el, 'DurationPercentComplete') ||
      getDirectChildText(el, 'ActivityPercentComplete');
    const pctNum = safeFloat(pctStr, 0) || 0;
    if (pctNum > maxPct) maxPct = pctNum;
    return { el, oid, pctNum };
  });
  const pctScale = maxPct > 0 && maxPct <= 1 ? 100 : 1;

  const actMetaMap = {};
  rawActs.forEach(({ el, oid }) => {
    actMetaMap[oid] = {
      code: getDirectChildText(el, 'Id'),
      name: getDirectChildText(el, 'Name')
    };
  });

  const relTypeMap = {
    'Finish to Start': 'FS',
    'Start to Start': 'SS',
    'Finish to Finish': 'FF',
    'Start to Finish': 'SF',
    FS: 'FS',
    SS: 'SS',
    FF: 'FF',
    SF: 'SF'
  };

  const predsMap = {};
  const succsMap = {};

  relEls.forEach(r => {
    const predOid = getDirectChildText(r, 'PredecessorActivityObjectId');
    const succOid = getDirectChildText(r, 'SuccessorActivityObjectId');
    if (!predOid || !succOid || !actMetaMap[predOid] || !actMetaMap[succOid]) return;

    const rawType = getDirectChildText(r, 'Type');
    const type = relTypeMap[rawType] || 'FS';
    const lagHours = safeFloat(getDirectChildText(r, 'Lag'), 0) || 0;
    const lagDays = Math.round((lagHours / 8) * 10) / 10;

    if (!predsMap[succOid]) predsMap[succOid] = [];
    predsMap[succOid].push({
      uid: `p6x_t_${predOid}`,
      code: actMetaMap[predOid].code,
      name: actMetaMap[predOid].name,
      type,
      lag: lagDays
    });

    if (!succsMap[predOid]) succsMap[predOid] = [];
    succsMap[predOid].push({
      uid: `p6x_t_${succOid}`,
      code: actMetaMap[succOid].code,
      name: actMetaMap[succOid].name,
      type,
      lag: lagDays
    });
  });

  const actsByWbs = {};
  rawActs.forEach(item => {
    const wid = getDirectChildText(item.el, 'WBSObjectId') || '__ROOT__';
    if (!actsByWbs[wid]) actsByWbs[wid] = [];
    actsByWbs[wid].push(item);
  });

  const wbsById = {};
  const wbsKidsMap = {};
  wbsEls.forEach(w => {
    const oid = getDirectChildText(w, 'ObjectId');
    if (oid) {
      wbsById[oid] = {
        oid,
        parentOid: getDirectChildText(w, 'ParentObjectId'),
        code: getDirectChildText(w, 'Code'),
        name: getDirectChildText(w, 'Name'),
        seq: Number(getDirectChildText(w, 'SequenceNumber')) || 0
      };
    }
  });

  Object.values(wbsById).forEach(w => {
    const pid = w.parentOid && wbsById[w.parentOid] ? w.parentOid : '__ROOT__';
    if (!wbsKidsMap[pid]) wbsKidsMap[pid] = [];
    wbsKidsMap[pid].push(w);
  });

  Object.values(wbsKidsMap).forEach(arr => {
    arr.sort((a, b) => a.seq - b.seq || a.code.localeCompare(b.code));
  });

  const convertAct = ({ el, oid, pctNum }, level, parentUid, wbsPath) => {
    const typeText = getDirectChildText(el, 'Type');
    const isMilestone = typeText.toLowerCase().includes('milestone');
    const statusText = getDirectChildText(el, 'Status');
    const status =
      statusText === 'Completed'
        ? 'completed'
        : statusText === 'In Progress'
          ? 'active'
          : 'not_started';

    const actStart = normalizeDateStr(getDirectChildText(el, 'ActualStartDate'));
    const actFinish = normalizeDateStr(getDirectChildText(el, 'ActualFinishDate'));
    const startRaw = actStart || getDirectChildText(el, 'StartDate') || getDirectChildText(el, 'EarlyStartDate') || getDirectChildText(el, 'PlannedStartDate');
    const finishRaw = actFinish || getDirectChildText(el, 'FinishDate') || getDirectChildText(el, 'EarlyFinishDate') || getDirectChildText(el, 'PlannedFinishDate');
    const bStart = normalizeDateStr(getDirectChildText(el, 'BaselineStartDate') || getDirectChildText(el, 'PlannedStartDate'));
    const bFinish = normalizeDateStr(getDirectChildText(el, 'BaselineFinishDate') || getDirectChildText(el, 'PlannedFinishDate'));

    let start = normalizeDateStr(startRaw);
    let finish = normalizeDateStr(finishRaw);
    if (isMilestone) {
      start = start || finish;
      finish = finish || start;
    }

    const plannedDrtnHrs = safeFloat(getDirectChildText(el, 'PlannedDuration'), null);
    const remDrtnHrs = safeFloat(getDirectChildText(el, 'RemainingDuration'), null);
    const duration = isMilestone
      ? 0
      : plannedDrtnHrs !== null
        ? Math.round((plannedDrtnHrs / 8) * 10) / 10
        : calculateDurationDays(start, finish, false);
    const remainingDuration = isMilestone
      ? 0
      : remDrtnHrs !== null
        ? Math.round((remDrtnHrs / 8) * 10) / 10
        : duration;

    const floatHrs = safeFloat(getDirectChildText(el, 'TotalFloat'), null);
    const totalFloatDays = floatHrs !== null ? Math.round((floatHrs / 8) * 10) / 10 : null;
    const critFlag = getDirectChildText(el, 'IsCritical').toLowerCase() === 'true' ||
      getDirectChildText(el, 'IsLongestPath').toLowerCase() === 'true';
    const isCritical = status !== 'completed' && (critFlag || (totalFloatDays !== null && totalFloatDays <= 0));

    let progress = status === 'completed' ? 100 : status === 'not_started' ? 0 : pctNum * pctScale;
    if (status === 'active' && progress === 0 && plannedDrtnHrs && remDrtnHrs !== null && plannedDrtnHrs > 0) {
      progress = ((plannedDrtnHrs - remDrtnHrs) / plannedDrtnHrs) * 100;
    }

    return {
      uid: `p6x_t_${oid}`,
      parentUid,
      code: getDirectChildText(el, 'Id'),
      wbs: wbsPath,
      wbsCode: '',
      name: getDirectChildText(el, 'Name') || 'İsimsiz Aktivite',
      level,
      isSummary: false,
      isMilestone,
      isCritical,
      taskType: isMilestone ? 'milestone' : 'task',
      status,
      start,
      finish,
      actualStart: actStart,
      actualFinish: actFinish,
      baselineStart: bStart,
      baselineFinish: bFinish,
      duration,
      remainingDuration,
      progress: Math.round(clamp(progress, 0, 100)),
      totalFloatDays,
      predecessors: predsMap[oid] || [],
      successors: succsMap[oid] || [],
      resources: actResourcesMap[oid] ? Array.from(actResourcesMap[oid]) : []
    };
  };

  const visitedCheck = new Set();
  const hasActsInSubtree = (wid) => {
    if (visitedCheck.has(wid)) return false;
    visitedCheck.add(wid);
    if ((actsByWbs[wid] || []).length > 0) return true;
    return (wbsKidsMap[wid] || []).some(k => hasActsInSubtree(k.oid));
  };

  const flattened = [];
  const visitedWalk = new Set();

  const walk = (node, level, parentUid, pathPrefix) => {
    if (visitedWalk.has(node.oid)) return;
    visitedWalk.add(node.oid);

    const directActs = actsByWbs[node.oid] || [];
    const childWbs = (wbsKidsMap[node.oid] || []).filter(k => {
      visitedCheck.clear();
      return hasActsInSubtree(k.oid);
    });

    if (directActs.length === 0 && childWbs.length === 0) return;

    const uid = `p6x_w_${node.oid}`;
    flattened.push({
      uid,
      parentUid,
      code: '',
      wbs: pathPrefix || '1',
      wbsCode: node.code,
      name: node.name || node.code || 'WBS',
      level,
      isSummary: true,
      isMilestone: false,
      isCritical: false,
      taskType: 'summary',
      status: 'not_started',
      start: '',
      finish: '',
      actualStart: '',
      actualFinish: '',
      baselineStart: '',
      baselineFinish: '',
      duration: 0,
      remainingDuration: 0,
      progress: 0,
      totalFloatDays: null,
      predecessors: [],
      successors: [],
      resources: []
    });

    let counter = 0;
    childWbs.forEach(cw => {
      counter += 1;
      walk(cw, level + 1, uid, `${pathPrefix}.${counter}`);
    });
    directActs.forEach(item => {
      counter += 1;
      flattened.push(convertAct(item, level + 1, uid, `${pathPrefix}.${counter}`));
    });
  };

  let rootCounter = 0;
  (wbsKidsMap.__ROOT__ || []).forEach(rw => {
    rootCounter += 1;
    walk(rw, 0, null, `${rootCounter}`);
  });

  const orphanActs = rawActs.filter(item => {
    const wid = getDirectChildText(item.el, 'WBSObjectId');
    return !wid || !wbsById[wid];
  });
  orphanActs.forEach((item, idx) => {
    flattened.push(convertAct(item, 0, null, `${rootCounter + idx + 1}`));
  });

  const finalRaw = flattened.length > 0
    ? flattened
    : rawActs.map((item, i) => convertAct(item, 0, null, `${i + 1}`));

  const rolled = rollupTreeMetrics(finalRaw).map(sanitizeTaskRecord);
  const meta = buildScheduleMeta(rolled, {
    format: 'Primavera P6 (XML)',
    fileName,
    projectName: projectName || fileName.replace(/\.[^.]+$/, ''),
    dataDate,
    projectStart: projPlanStart,
    projectFinish: projFinish
  });

  return { meta, tasks: rolled };
};

// ==========================================
// 3. MS PROJECT XML (MSPDI) AYRIŞTIRICI
// ==========================================

const parseMsProjectXml = (xmlDoc, fileName) => {
  const projectEl = xmlDoc.documentElement;
  const projectTitle = getDirectChildText(projectEl, 'Title') || getDirectChildText(projectEl, 'Name');
  const statusDate = getDirectChildText(projectEl, 'StatusDate');
  const projStart = getDirectChildText(projectEl, 'StartDate');
  const projFinish = getDirectChildText(projectEl, 'FinishDate');
  const minutesPerDay = safeFloat(getDirectChildText(projectEl, 'MinutesPerDay'), 480) || 480;
  const hoursPerDay = minutesPerDay / 60;

  const tasksContainer = getDirectChild(projectEl, 'Tasks');
  const taskEls = tasksContainer ? getDirectChildren(tasksContainer, 'Task') : getAllByLocalName(xmlDoc, 'Task');

  if (taskEls.length === 0) {
    throw new Error('MS Project XML dosyasında <Task> kaydı bulunamadı.');
  }

  const rsrcContainer = getDirectChild(projectEl, 'Resources');
  const rsrcNameMap = {};
  if (rsrcContainer) {
    getDirectChildren(rsrcContainer, 'Resource').forEach(r => {
      const uid = getDirectChildText(r, 'UID');
      const name = getDirectChildText(r, 'Name');
      if (uid && name) rsrcNameMap[uid] = name;
    });
  }

  const assignContainer = getDirectChild(projectEl, 'Assignments');
  const taskResourcesMap = {};
  if (assignContainer) {
    getDirectChildren(assignContainer, 'Assignment').forEach(a => {
      const tUid = getDirectChildText(a, 'TaskUID');
      const rUid = getDirectChildText(a, 'ResourceUID');
      const rName = rsrcNameMap[rUid];
      if (!tUid || !rName) return;
      if (!taskResourcesMap[tUid]) taskResourcesMap[tUid] = new Set();
      taskResourcesMap[tUid].add(rName);
    });
  }

  const taskMetaMap = {};
  const validEls = [];
  let rootTaskTitle = '';

  taskEls.forEach(node => {
    const isNull = getDirectChildText(node, 'IsNull') === '1';
    if (isNull) return;
    const uid = getDirectChildText(node, 'UID');
    const name = getDirectChildText(node, 'Name');
    if (uid === '0') {
      rootTaskTitle = name;
      return;
    }
    if (!name && !uid) return;
    validEls.push(node);
    taskMetaMap[uid] = {
      uid: `msp_${uid}`,
      code: getDirectChildText(node, 'WBS') || getDirectChildText(node, 'OutlineNumber') || getDirectChildText(node, 'ID') || uid,
      name: name || 'İsimsiz Görev'
    };
  });

  if (validEls.length === 0) {
    throw new Error('MS Project XML dosyasında geçerli görev bulunamadı.');
  }

  const mspLinkTypeMap = { '0': 'FF', '1': 'FS', '2': 'SF', '3': 'SS' };
  const predsMap = {};
  const succsMap = {};

  validEls.forEach(node => {
    const succUid = getDirectChildText(node, 'UID');
    const predLinks = getDirectChildren(node, 'PredecessorLink');
    predLinks.forEach(link => {
      const predUid = getDirectChildText(link, 'PredecessorUID');
      if (!predUid || !taskMetaMap[predUid] || !taskMetaMap[succUid]) return;

      const type = mspLinkTypeMap[getDirectChildText(link, 'Type')] || 'FS';
      const lagRaw = safeFloat(getDirectChildText(link, 'LinkLag'), 0) || 0;
      const lagDays = Math.round((lagRaw / (minutesPerDay * 10)) * 10) / 10;

      if (!predsMap[succUid]) predsMap[succUid] = [];
      predsMap[succUid].push({
        uid: taskMetaMap[predUid].uid,
        code: taskMetaMap[predUid].code,
        name: taskMetaMap[predUid].name,
        type,
        lag: lagDays
      });

      if (!succsMap[predUid]) succsMap[predUid] = [];
      succsMap[predUid].push({
        uid: taskMetaMap[succUid].uid,
        code: taskMetaMap[succUid].code,
        name: taskMetaMap[succUid].name,
        type,
        lag: lagDays
      });
    });
  });

  const minOutline = Math.min(...validEls.map(el => Number(getDirectChildText(el, 'OutlineLevel')) || 1));
  const parentStack = [];
  const levelCounters = [];

  const parsed = validEls.map((node, i) => {
    const rawUid = getDirectChildText(node, 'UID') || `${i + 1}`;
    const uid = `msp_${rawUid}`;
    const rawLevel = Number(getDirectChildText(node, 'OutlineLevel')) || 1;
    const level = Math.max(0, rawLevel - minOutline);

    parentStack.length = level;
    const parentUid = level > 0 ? (parentStack[level - 1] || null) : null;
    parentStack[level] = uid;

    levelCounters.length = level + 1;
    levelCounters[level] = (levelCounters[level] || 0) + 1;
    const autoWbs = levelCounters.join('.');

    const isSummary = getDirectChildText(node, 'Summary') === '1';
    const isMilestone = getDirectChildText(node, 'Milestone') === '1';
    const critFlag = getDirectChildText(node, 'Critical') === '1';

    let start = normalizeDateStr(getDirectChildText(node, 'Start'));
    let finish = normalizeDateStr(getDirectChildText(node, 'Finish'));
    const actualStart = normalizeDateStr(getDirectChildText(node, 'ActualStart'));
    const actualFinish = normalizeDateStr(getDirectChildText(node, 'ActualFinish'));
    if (isMilestone) {
      start = start || finish;
      finish = finish || start;
    }

    const baselineEl = getDirectChild(node, 'Baseline');
    const baselineStart = baselineEl ? normalizeDateStr(getDirectChildText(baselineEl, 'Start')) : '';
    const baselineFinish = baselineEl ? normalizeDateStr(getDirectChildText(baselineEl, 'Finish')) : '';

    const durHrs = parseIsoDurationToHours(getDirectChildText(node, 'Duration'));
    const remHrs = parseIsoDurationToHours(getDirectChildText(node, 'RemainingDuration'));
    const duration = isMilestone
      ? 0
      : durHrs !== null
        ? Math.round((durHrs / hoursPerDay) * 10) / 10
        : calculateDurationDays(start, finish, false);
    const remainingDuration = isMilestone
      ? 0
      : remHrs !== null
        ? Math.round((remHrs / hoursPerDay) * 10) / 10
        : duration;

    const pctRaw =
      safeFloat(getDirectChildText(node, 'PercentComplete'), null) ??
      safeFloat(getDirectChildText(node, 'PhysicalPercentComplete'), 0);
    const progress = Math.round(clamp(pctRaw || 0, 0, 100));
    const status = progress >= 100 ? 'completed' : progress > 0 ? 'active' : 'not_started';

    const slackRaw = safeFloat(getDirectChildText(node, 'TotalSlack'), null);
    const totalFloatDays = slackRaw !== null ? Math.round((slackRaw / (minutesPerDay * 10)) * 10) / 10 : null;
    const isCritical = status !== 'completed' && (critFlag || (totalFloatDays !== null && totalFloatDays <= 0));

    const fileWbs = getDirectChildText(node, 'WBS') || getDirectChildText(node, 'OutlineNumber') || autoWbs;

    return {
      uid,
      parentUid,
      code: getDirectChildText(node, 'ID') || rawUid,
      wbs: fileWbs,
      wbsCode: fileWbs,
      name: getDirectChildText(node, 'Name') || 'İsimsiz Görev',
      level,
      isSummary,
      isMilestone,
      isCritical,
      taskType: isSummary ? 'summary' : isMilestone ? 'milestone' : 'task',
      status,
      start,
      finish,
      actualStart,
      actualFinish,
      baselineStart,
      baselineFinish,
      duration,
      remainingDuration,
      progress,
      totalFloatDays,
      predecessors: predsMap[rawUid] || [],
      successors: succsMap[rawUid] || [],
      resources: taskResourcesMap[rawUid] ? Array.from(taskResourcesMap[rawUid]) : []
    };
  });

  const rolled = rollupTreeMetrics(parsed).map(sanitizeTaskRecord);
  const meta = buildScheduleMeta(rolled, {
    format: 'MS Project (XML)',
    fileName,
    projectName: projectTitle || rootTaskTitle || fileName.replace(/\.[^.]+$/, ''),
    dataDate: statusDate,
    projectStart: projStart,
    projectFinish: projFinish
  });

  return { meta, tasks: rolled };
};

// ==========================================
// 4. CSV / TSV AYRIŞTIRICI (P6 / MSP / EXCEL DIŞA AKTARIMLARI)
// ==========================================

const parseDelimitedLine = (line, delimiter) => {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

const parseCsvSchedule = (text, fileName) => {
  const lines = text.split(/\r?\n|\r/).filter(l => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV dosyası boş veya başlık satırı içermiyor.');
  }

  const headerLine = lines[0];
  const counts = {
    ';': (headerLine.match(/;/g) || []).length,
    '\t': (headerLine.match(/\t/g) || []).length,
    ',': (headerLine.match(/,/g) || []).length
  };
  const delimiter = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] || ',';

  const headers = parseDelimitedLine(headerLine, delimiter).map(h =>
    h.replace(/^\uFEFF/, '').trim().toLocaleLowerCase('tr-TR')
  );

  const findCol = (patterns) => headers.findIndex(h => patterns.some(p => h.includes(p)));

  const colWbs = findCol(['wbs']);
  const colCode = findCol(['activity id', 'aktivite id', 'task id', 'kod', 'id']);
  const colName = findCol(['activity name', 'task name', 'görev', 'gorev', 'name', 'isim', 'iş kalemi', 'is kalemi', 'aktivite']);
  const colStart = findCol(['start', 'başlangıç', 'baslangic', 'başl']);
  const colFinish = findCol(['finish', 'end', 'bitiş', 'bitis']);
  const colProgress = findCol(['complete', 'progress', 'ilerleme', '%']);
  const colFloat = findCol(['total float', 'float', 'slack', 'bolluk']);
  const colPred = findCol(['predecessor', 'öncül', 'oncul']);
  const colDur = findCol(['duration', 'süre', 'sure']);
  const colCrit = findCol(['critical', 'kritik']);

  if (colName === -1) {
    throw new Error('CSV dosyasında Görev Adı / Activity Name sütunu bulunamadı.');
  }

  const rawRows = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseDelimitedLine(lines[i], delimiter);
    const name = vals[colName] || '';
    if (!name) continue;

    const wbs = colWbs >= 0 ? (vals[colWbs] || `${i}`) : `${i}`;
    const code = colCode >= 0 ? (vals[colCode] || '') : '';
    const start = colStart >= 0 ? normalizeDateStr(vals[colStart]) : '';
    const finish = colFinish >= 0 ? normalizeDateStr(vals[colFinish]) : '';
    const progRaw = colProgress >= 0 ? safeFloat(String(vals[colProgress] || '').replace('%', ''), 0) : 0;
    const progress = Math.round(clamp(progRaw || 0, 0, 100));
    const floatDays = colFloat >= 0 ? safeFloat(vals[colFloat], null) : null;
    const durVal = colDur >= 0 ? safeFloat(String(vals[colDur] || '').replace(/[^\d.,-]/g, ''), null) : null;
    const predText = colPred >= 0 ? (vals[colPred] || '') : '';
    const critRaw = colCrit >= 0 ? String(vals[colCrit] || '').toLocaleLowerCase('tr-TR') : '';
    const isCritical =
      critRaw === 'yes' || critRaw === 'true' || critRaw === 'evet' || critRaw === 'y' || critRaw === '1' ||
      (floatDays !== null && floatDays <= 0 && progress < 100);

    const level = Math.max(0, wbs.split('.').length - 1);
    const duration = durVal !== null ? Math.max(0, durVal) : calculateDurationDays(start, finish, false);

    rawRows.push({
      uid: `csv_${i}`,
      parentUid: null,
      code,
      wbs,
      wbsCode: wbs,
      name,
      level,
      isSummary: false,
      isMilestone: duration === 0 && Boolean(start && start === finish),
      isCritical,
      taskType: duration === 0 && Boolean(start && start === finish) ? 'milestone' : 'task',
      status: progress >= 100 ? 'completed' : progress > 0 ? 'active' : 'not_started',
      start,
      finish,
      actualStart: '',
      actualFinish: '',
      baselineStart: '',
      baselineFinish: '',
      duration,
      remainingDuration: progress >= 100 ? 0 : Math.round(duration * (1 - progress / 100) * 10) / 10,
      progress,
      totalFloatDays: floatDays,
      predecessors: predText
        ? predText.split(/[,;]/).map(p => p.trim()).filter(Boolean).map(p => ({
            uid: '',
            code: p,
            name: '',
            type: 'FS',
            lag: 0
          }))
        : [],
      successors: [],
      resources: []
    });
  }

  if (rawRows.length === 0) {
    throw new Error('CSV dosyasından okunabilir görev satırı elde edilemedi.');
  }

  const wbsToUid = {};
  rawRows.forEach(r => { wbsToUid[r.wbs] = r.uid; });
  rawRows.forEach(r => {
    const parts = r.wbs.split('.');
    if (parts.length > 1) {
      parts.pop();
      const parentWbs = parts.join('.');
      if (wbsToUid[parentWbs]) r.parentUid = wbsToUid[parentWbs];
    }
  });

  const rolled = rollupTreeMetrics(rawRows).map(sanitizeTaskRecord);
  const meta = buildScheduleMeta(rolled, {
    format: 'CSV / Excel',
    fileName,
    projectName: fileName.replace(/\.[^.]+$/, ''),
    dataDate: '',
    projectStart: '',
    projectFinish: ''
  });

  return { meta, tasks: rolled };
};

/**
 * Dosya uzantısı ve içeriğine göre uygun ayrıştırıcıyı otomatik seçer.
 */
const parseScheduleFile = async (file) => {
  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.mpp')) {
    throw new Error(
      'MS Project ikili (.mpp) dosyaları doğrudan tarayıcıda okunamaz. Lütfen MS Project içinde "Farklı Kaydet → XML Biçimi (.xml)" olarak kaydedip yükleyin.'
    );
  }

  const text = await decodeFileBuffer(file);
  const trimmed = text.trim();

  if (lowerName.endsWith('.xer') || trimmed.startsWith('ERMHDR') || text.includes('\n%T\tTASK')) {
    return parsePrimaveraXer(text, file.name);
  }

  if (lowerName.endsWith('.xml') || trimmed.startsWith('<?xml') || trimmed.startsWith('<')) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(text, 'application/xml');
    if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
      throw new Error('XML dosyası bozuk veya geçersiz biçimde. Lütfen dosyayı tekrar dışa aktarın.');
    }

    const hasP6Activities = getAllByLocalName(xmlDoc, 'Activity').length > 0;
    const hasMspTasks = getAllByLocalName(xmlDoc, 'Task').length > 0;

    if (hasP6Activities && !hasMspTasks) {
      return parsePrimaveraXml(xmlDoc, file.name);
    }
    if (hasMspTasks) {
      return parseMsProjectXml(xmlDoc, file.name);
    }
    throw new Error('XML dosyası Primavera P6 (<Activity>) veya MS Project (<Task>) şemasıyla eşleşmiyor.');
  }

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
    return parseCsvSchedule(text, file.name);
  }

  throw new Error('Desteklenmeyen dosya türü. Lütfen .xer, .xml (P6 / MS Project) veya .csv dosyası seçin.');
};

// ==========================================
// ANA BİLEŞEN
// ==========================================

export default function ScheduleModule({ activeProject, appId, user, db, isOfflineMode }) {
  const projectId = activeProject?.id;
  const useLocal = !user || !db || isOfflineMode;

  // Veri state'leri
  const [scheduleMeta, setScheduleMeta] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isInMemoryOnly, setIsInMemoryOnly] = useState(false);

  // Görüntüleme ve mobil ölçeklendirme state'leri
  const [viewMode, setViewMode] = useState('cards');       // 'cards' | 'gantt' | 'table'
  const [scale, setScale] = useState(() => {
    try {
      const saved = parseFloat(localStorage.getItem('sched_viewer_scale'));
      return Number.isFinite(saved) ? saved : 1;
    } catch { return 1; }
  });
  const [ganttZoom, setGanttZoom] = useState('month');     // 'fit' | 'week' | 'month' | 'quarter' | 'year'
  const [ganttScope, setGanttScope] = useState('all');     // 'all' | 'phase' | 'subphase' | 'critical' | 'milestone'
  const [showGanttSummary, setShowGanttSummary] = useState(true);
  const [selectedPhaseUid, setSelectedPhaseUid] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [showSummaryRows, setShowSummaryRows] = useState(true);
  const [ganttLabelWide, setGanttLabelWide] = useState(false);

  // Takip ve filtre state'leri
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'critical' | 'delayed' | 'active' | 'completed' | 'not_started' | 'lookahead' | 'milestone'
  const [lookaheadDays, setLookaheadDays] = useState(14);
  const [refDateMode, setRefDateMode] = useState('today'); // 'today' | 'dataDate'
  const [collapsedNodes, setCollapsedNodes] = useState({});
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_ROWS);

  // Detay ve bildirim state'leri
  const [selectedTask, setSelectedTask] = useState(null);
  const [toast, setToast] = useState({ message: '', type: 'success' });
  const [confirmModal, setConfirmModal] = useState(null);

  const fileInputRef = useRef(null);
  const ganttWrapRef = useRef(null);
  const [ganttContainerWidth, setGanttContainerWidth] = useState(320);
  const toastTimerRef = useRef(null);

  const lsKey = projectId ? `sched_v2_${projectId}` : null;

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast({ message: '', type: 'success' });
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try { localStorage.setItem('sched_viewer_scale', String(scale)); } catch { /* sessiz geç */ }
  }, [scale]);

  // Gantt kapsayıcı genişliğini izle ("Sığdır" modu için)
  useEffect(() => {
    if (viewMode !== 'gantt' || !ganttWrapRef.current) return;
    const measure = () => {
      if (ganttWrapRef.current) {
        setGanttContainerWidth(Math.max(220, ganttWrapRef.current.clientWidth));
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(ganttWrapRef.current);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [viewMode, isFullscreen, ganttLabelWide, ganttScope, showGanttSummary, tasks.length]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prevOverflow; };
  }, [isFullscreen]);

  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_ROWS);
  }, [searchQuery, statusFilter, showSummaryRows, ganttScope, selectedPhaseUid, projectId]);

  // ==========================================
  // VERİ YÜKLEME (V2 PARÇALI FIRESTORE + GERİYE DÖNÜK OKUMA + ÇEVRİMDIŞI)
  // ==========================================

  const applyInitialCollapse = useCallback((taskList) => {
    if (taskList.length > 200) {
      const init = {};
      taskList.forEach(t => {
        if (t.isSummary && t.level >= 1) init[t.uid] = true;
      });
      setCollapsedNodes(init);
    } else {
      setCollapsedNodes({});
    }
  }, []);

  const loadLegacyScheduleIfAny = useCallback(async () => {
    if (!projectId) return;
    try {
      if (useLocal) {
        const legacyLocal = JSON.parse(localStorage.getItem('premium_schedules') || '[]');
        const projItems = legacyLocal
          .filter(s => s.projectId === projectId)
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        if (projItems.length > 0) {
          const converted = projItems.map((s, idx) => sanitizeTaskRecord({
            uid: s.uid || s.id || `legacy_${idx}`,
            wbs: s.wbs || `${idx + 1}`,
            code: s.wbs || '',
            name: s.name || '',
            level: Number(s.level) || 0,
            start: s.start || '',
            finish: s.finish || '',
            progress: Number(s.progress) || 0,
            duration: calculateDurationDays(s.start, s.finish, false),
            status: (Number(s.progress) || 0) >= 100 ? 'completed' : (Number(s.progress) || 0) > 0 ? 'active' : 'not_started',
            predecessors: s.predecessors
              ? String(s.predecessors).split(',').map(p => p.trim()).filter(Boolean).map(p => ({ uid: '', code: p, name: '', type: 'FS', lag: 0 }))
              : []
          }, idx));
          setTasks(converted);
          setScheduleMeta(buildScheduleMeta(converted, {
            format: 'Önceki Kayıt',
            fileName: 'Mevcut İş Programı',
            projectName: activeProject?.name || ''
          }));
          applyInitialCollapse(converted);
        }
        return;
      }

      const snap = await getDocs(collection(db, 'artifacts', appId, 'users', user.uid, 'schedules'));
      const projItems = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(s => s.projectId === projectId)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      if (projItems.length > 0) {
        const converted = projItems.map((s, idx) => sanitizeTaskRecord({
          uid: s.uid || s.id || `legacy_${idx}`,
          wbs: s.wbs || `${idx + 1}`,
          code: s.wbs || '',
          name: s.name || '',
          level: Number(s.level) || 0,
          start: s.start || '',
          finish: s.finish || '',
          progress: Number(s.progress) || 0,
          duration: calculateDurationDays(s.start, s.finish, false),
          status: (Number(s.progress) || 0) >= 100 ? 'completed' : (Number(s.progress) || 0) > 0 ? 'active' : 'not_started',
          predecessors: s.predecessors
            ? String(s.predecessors).split(',').map(p => p.trim()).filter(Boolean).map(p => ({ uid: '', code: p, name: '', type: 'FS', lag: 0 }))
            : []
        }, idx));
        setTasks(converted);
        setScheduleMeta(buildScheduleMeta(converted, {
          format: 'Önceki Kayıt',
          fileName: 'Mevcut İş Programı',
          projectName: activeProject?.name || ''
        }));
        applyInitialCollapse(converted);
      }
    } catch (err) {
      console.error('Önceki iş programı okunamadı:', err);
    }
  }, [projectId, useLocal, appId, db, user, activeProject?.name, applyInitialCollapse]);

  useEffect(() => {
    if (!projectId) return;
    setIsLoading(true);
    setSelectedTask(null);
    setSelectedPhaseUid(null);
    setGanttScope('all');
    setIsInMemoryOnly(false);

    if (useLocal) {
      try {
        const saved = JSON.parse(localStorage.getItem(lsKey) || 'null');
        if (saved && saved.meta && Array.isArray(saved.tasks)) {
          setScheduleMeta(saved.meta);
          setTasks(saved.tasks);
          applyInitialCollapse(saved.tasks);
        } else {
          setScheduleMeta(null);
          setTasks([]);
          loadLegacyScheduleIfAny();
        }
      } catch {
        setScheduleMeta(null);
        setTasks([]);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const metaRef = doc(db, 'artifacts', appId, 'users', user.uid, 'projectSchedules', projectId);
    const unsub = onSnapshot(
      metaRef,
      async (snap) => {
        if (!snap.exists()) {
          setScheduleMeta(null);
          setTasks([]);
          await loadLegacyScheduleIfAny();
          setIsLoading(false);
          return;
        }
        const meta = snap.data();
        setScheduleMeta(meta);

        try {
          const chunksRef = collection(db, 'artifacts', appId, 'users', user.uid, 'projectScheduleChunks');
          const q = query(chunksRef, where('projectId', '==', projectId));
          const chunkSnap = await getDocs(q);
          const allTasks = chunkSnap.docs
            .map(d => d.data())
            .sort((a, b) => (a.chunkIndex || 0) - (b.chunkIndex || 0))
            .flatMap(c => Array.isArray(c.tasks) ? c.tasks : []);

          setTasks(allTasks);
          applyInitialCollapse(allTasks);
        } catch (err) {
          console.error('İş programı parçaları okunamadı:', err);
          showToast('İş programı detayları yüklenemedi.', 'error');
        } finally {
          setIsLoading(false);
        }
      },
      (err) => {
        console.error('İş programı dinleme hatası:', err);
        setIsLoading(false);
        showToast('İş programı yüklenirken hata oluştu.', 'error');
      }
    );

    return () => unsub();
  }, [projectId, useLocal, appId, db, user, lsKey, applyInitialCollapse, loadLegacyScheduleIfAny, showToast]);

  // ==========================================
  // DOSYA İÇE AKTARMA & TEMİZLEME
  // ==========================================

  const saveImportedSchedule = async (meta, parsedTasks) => {
    const chunkCount = Math.ceil(parsedTasks.length / CHUNK_SIZE);
    const finalMeta = {
      ...meta,
      projectId,
      chunkCount,
      importedAt: Date.now()
    };

    setScheduleMeta(finalMeta);
    setTasks(parsedTasks);
    setSelectedTask(null);
    setSelectedPhaseUid(null);
    setGanttScope('all');
    setStatusFilter('all');
    setSearchQuery('');
    applyInitialCollapse(parsedTasks);
    if (finalMeta.dataDate) setRefDateMode('dataDate');
    else setRefDateMode('today');

    if (useLocal) {
      try {
        localStorage.setItem(lsKey, JSON.stringify({ meta: finalMeta, tasks: parsedTasks }));
        setIsInMemoryOnly(false);
        showToast(`${parsedTasks.length} satır (${meta.format}) başarıyla içe aktarıldı.`);
      } catch {
        setIsInMemoryOnly(true);
        showToast('Program açıldı ancak dosya boyutu nedeniyle cihaz hafızasına sığmadı (oturum boyunca görüntülenebilir).', 'warning');
      }
      return;
    }

    try {
      const chunksRef = collection(db, 'artifacts', appId, 'users', user.uid, 'projectScheduleChunks');
      const existingSnap = await getDocs(query(chunksRef, where('projectId', '==', projectId)));
      if (!existingSnap.empty) {
        await Promise.all(existingSnap.docs.map(d => deleteDoc(d.ref)));
      }

      const writePromises = [];
      for (let i = 0; i < chunkCount; i++) {
        const slice = parsedTasks.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        const chunkRef = doc(db, 'artifacts', appId, 'users', user.uid, 'projectScheduleChunks', `${projectId}_${i}`);
        writePromises.push(setDoc(chunkRef, { projectId, chunkIndex: i, tasks: slice }));
      }
      await Promise.all(writePromises);

      await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'projectSchedules', projectId), finalMeta);
      setIsInMemoryOnly(false);
      showToast(`${parsedTasks.length} satır (${meta.format}) başarıyla kaydedildi.`);
    } catch (err) {
      console.error('İş programı bulut kayıt hatası:', err);
      setIsInMemoryOnly(true);
      showToast('Dosya görüntülendi ancak buluta kaydedilemedi. Boyut sınırı veya bağlantı sorunu olabilir.', 'warning');
    }
  };

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !projectId) return;

    setIsImporting(true);
    try {
      const { meta, tasks: parsedTasks } = await parseScheduleFile(file);
      meta.fileSize = file.size || 0;
      await saveImportedSchedule(meta, parsedTasks);
    } catch (err) {
      console.error('Dosya okuma hatası:', err);
      showToast(err.message || 'Dosya okunurken beklenmeyen bir hata oluştu.', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const requestClearSchedule = () => {
    setConfirmModal({
      title: 'Yüklü İş Programını Kaldır',
      message: `"${scheduleMeta?.fileName || 'Mevcut iş programı'}" bu projeden kaldırılsın mı? Orijinal dosyanız telefonunuzda silinmez.`,
      confirmLabel: 'Kaldır',
      cancelLabel: 'Vazgeç',
      onConfirm: async () => {
        setConfirmModal(null);
        setScheduleMeta(null);
        setTasks([]);
        setSelectedTask(null);
        setSelectedPhaseUid(null);
        setIsInMemoryOnly(false);

        if (useLocal) {
          try {
            localStorage.removeItem(lsKey);
            const legacyLocal = JSON.parse(localStorage.getItem('premium_schedules') || '[]');
            localStorage.setItem('premium_schedules', JSON.stringify(legacyLocal.filter(s => s.projectId !== projectId)));
          } catch { /* sessiz */ }
          showToast('İş programı kaldırıldı.', 'info');
          return;
        }

        try {
          const chunksRef = collection(db, 'artifacts', appId, 'users', user.uid, 'projectScheduleChunks');
          const snap = await getDocs(query(chunksRef, where('projectId', '==', projectId)));
          await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
          await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'projectSchedules', projectId));
          showToast('İş programı kaldırıldı.', 'info');
        } catch (err) {
          console.error('Kaldırma hatası:', err);
          showToast('Kaldırılırken hata oluştu.', 'error');
        }
      }
    });
  };

  // ==========================================
  // TAKİP, HESAPLAMA VE FİLTRELEME
  // ==========================================

  const referenceDate = (refDateMode === 'dataDate' && scheduleMeta?.dataDate)
    ? scheduleMeta.dataDate
    : getTodayStr();

  const taskByUid = useMemo(() => {
    const map = {};
    tasks.forEach(t => { map[t.uid] = t; });
    return map;
  }, [tasks]);

  const executiveLevel = useMemo(() => detectExecutiveLevel(tasks), [tasks]);

  // Genel KPI İstatistikleri
  const stats = useMemo(() => {
    const leaves = tasks.filter(t => !t.isSummary);
    const totalActivities = leaves.length;
    if (totalActivities === 0) {
      return {
        overallProgress: 0,
        plannedOverallProgress: 0,
        totalActivities: 0,
        completedCount: 0,
        activeCount: 0,
        notStartedCount: 0,
        criticalCount: 0,
        delayedCount: 0,
        milestoneCount: 0,
        lookaheadCount: 0,
        remainingDays: null
      };
    }

    let wSum = 0;
    let pSum = 0;
    let wTotal = 0;
    let completedCount = 0;
    let activeCount = 0;
    let notStartedCount = 0;
    let criticalCount = 0;
    let delayedCount = 0;
    let milestoneCount = 0;
    let lookaheadCount = 0;

    leaves.forEach(t => {
      const w = Math.max(1, t.duration || 1);
      wSum += (t.progress || 0) * w;
      const exp = computeExpectedProgress(t, referenceDate);
      if (exp !== null) pSum += exp * w;
      wTotal += w;

      if (t.status === 'completed' || t.progress >= 100) completedCount += 1;
      else if (t.status === 'active' || t.progress > 0) activeCount += 1;
      else notStartedCount += 1;

      if (t.isCritical) criticalCount += 1;
      if (isTaskDelayed(t, referenceDate)) delayedCount += 1;
      if (t.isMilestone) milestoneCount += 1;
      if (isTaskInLookahead(t, referenceDate, lookaheadDays)) lookaheadCount += 1;
    });

    const overallProgress = wTotal > 0 ? Math.round(wSum / wTotal) : 0;
    const plannedOverallProgress = wTotal > 0 ? Math.round(pSum / wTotal) : 0;
    const remainingDays = scheduleMeta?.projectFinish
      ? diffCalendarDays(referenceDate, scheduleMeta.projectFinish)
      : null;

    return {
      overallProgress,
      plannedOverallProgress,
      totalActivities,
      completedCount,
      activeCount,
      notStartedCount,
      criticalCount,
      delayedCount,
      milestoneCount,
      lookaheadCount,
      remainingDays
    };
  }, [tasks, referenceDate, lookaheadDays, scheduleMeta?.projectFinish]);

  // GANTT ÖZETİ VERİLERİ (Üst düzey faz çubukları, zaman dağılımı, sapma ve kilometre taşları)
  const ganttSummary = useMemo(() => {
    const leaves = tasks.filter(t => !t.isSummary);
    if (leaves.length === 0) return null;

    // 1. Birbirinden bağımsız (toplamı %100 eden) aktivite dağılımı ve aktif gün sayacı
    let completed = 0;
    let delayed = 0;
    let onTrackActive = 0;
    let notStarted = 0;
    let runningOnRefCount = 0;
    let upcoming7Count = 0;
    let criticalIncompleteCount = 0;

    const refDt = parseLocalDate(referenceDate);
    const plus7Str = refDt ? (() => {
      const d = addDaysToDate(refDt, 7);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })() : '';

    leaves.forEach(t => {
      const isDone = t.status === 'completed' || t.progress >= 100;
      const isDel = isTaskDelayed(t, referenceDate);
      const isAct = !isDone && (t.status === 'active' || t.progress > 0);

      if (isDone) completed += 1;
      else if (isDel) delayed += 1;
      else if (isAct) onTrackActive += 1;
      else notStarted += 1;

      if (!isDone) {
        if (t.isCritical) criticalIncompleteCount += 1;
        if (t.start && t.finish && t.start <= referenceDate && t.finish >= referenceDate) {
          runningOnRefCount += 1;
        }
        if (t.start && !isAct && t.start > referenceDate && plus7Str && t.start <= plus7Str) {
          upcoming7Count += 1;
        }
      }
    });

    // 2. Ana WBS fazları (özet satır yoksa düz listeden tek sanal faz üret)
    const execPhaseNodes = tasks.filter(t => t.isSummary && t.level === executiveLevel);
    const hasRealPhases = execPhaseNodes.length > 0;
    const execPhaseUids = new Set(execPhaseNodes.map(p => p.uid));

    const descendantsByPhase = new Map();
    if (hasRealPhases) {
      leaves.forEach(t => {
        let cur = t;
        let guard = 0;
        while (cur && guard < 25) {
          if (execPhaseUids.has(cur.uid)) {
            if (!descendantsByPhase.has(cur.uid)) descendantsByPhase.set(cur.uid, []);
            descendantsByPhase.get(cur.uid).push(t);
            break;
          }
          cur = cur.parentUid ? taskByUid[cur.parentUid] : null;
          guard += 1;
        }
      });
    }

    // 3. Genel zaman aralığı (baseline dahil)
    const allBaselineStarts = tasks.map(t => t.baselineStart).filter(Boolean).sort();
    const allBaselineFinishes = tasks.map(t => t.baselineFinish).filter(Boolean).sort();
    const allStarts = leaves.map(t => t.start).filter(Boolean).sort();
    const allFinishes = leaves.map(t => t.finish).filter(Boolean).sort();

    const projectStart = scheduleMeta?.projectStart || allStarts[0] || '';
    const projectFinish = scheduleMeta?.projectFinish || allFinishes[allFinishes.length - 1] || '';
    const baselineStart = allBaselineStarts[0] || '';
    const baselineFinish = allBaselineFinishes[allBaselineFinishes.length - 1] || '';

    const finishVarianceDays = (baselineFinish && projectFinish)
      ? diffCalendarDays(baselineFinish, projectFinish)
      : null;

    const totalDurationDays = (projectStart && projectFinish)
      ? calculateDurationDays(projectStart, projectFinish, false)
      : 0;

    let elapsedDays = 0;
    let remainingDays = null;
    let timeElapsedPct = 0;
    if (projectStart && projectFinish && refDt) {
      const diffFromStart = diffCalendarDays(projectStart, referenceDate);
      const diffToEnd = diffCalendarDays(referenceDate, projectFinish);
      elapsedDays = clamp(diffFromStart ?? 0, 0, totalDurationDays);
      remainingDays = diffToEnd;
      timeElapsedPct = totalDurationDays > 0
        ? Math.round(clamp((elapsedDays / totalDurationDays) * 100, 0, 100))
        : 0;
    }

    // Mini zaman çizelgesi sınırları
    const boundCandidates = [projectStart, projectFinish, baselineStart, baselineFinish];
    execPhaseNodes.forEach(p => {
      boundCandidates.push(p.start, p.finish, p.baselineStart, p.baselineFinish);
    });
    const parsedBounds = boundCandidates.map(parseLocalDate).filter(Boolean);

    let minDt = null;
    let maxDt = null;
    let endExclusive = null;
    let spanMs = 86400000;
    let refLinePct = null;
    let refPosition = 'inside'; // 'before' | 'inside' | 'after'
    let timelineTicks = [];

    if (parsedBounds.length > 0) {
      minDt = new Date(Math.min(...parsedBounds.map(d => d.getTime())));
      maxDt = new Date(Math.max(...parsedBounds.map(d => d.getTime())));
      endExclusive = addDaysToDate(maxDt, 1);
      spanMs = Math.max(86400000, endExclusive.getTime() - minDt.getTime());

      if (refDt) {
        if (refDt < minDt) refPosition = 'before';
        else if (refDt > endExclusive) refPosition = 'after';
        else {
          refPosition = 'inside';
          refLinePct = clamp(((refDt.getTime() - minDt.getTime()) / spanMs) * 100, 0, 100);
        }
      }

      // 4-5 adet temiz tarih etiketi üret
      const tickCount = 4;
      for (let i = 0; i <= tickCount; i++) {
        const ratio = i / tickCount;
        const dt = new Date(minDt.getTime() + spanMs * ratio);
        timelineTicks.push({
          pct: ratio * 100,
          label: dt.toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' })
        });
      }
    }

    const computeBarPct = (startStr, finishStr) => {
      if (!minDt || !endExclusive) return null;
      const s = parseLocalDate(startStr || finishStr);
      const f = parseLocalDate(finishStr || startStr);
      if (!s || !f) return null;
      const fNext = addDaysToDate(f, 1);
      const left = clamp(((s.getTime() - minDt.getTime()) / spanMs) * 100, 0, 100);
      const rawWidth = ((fNext.getTime() - s.getTime()) / spanMs) * 100;
      const width = clamp(Math.max(1.8, rawWidth), 0, 100 - left);
      return { left, width };
    };

    const projectBarPct = computeBarPct(projectStart, projectFinish);
    const projectBaseBarPct = (baselineStart && baselineFinish)
      ? computeBarPct(baselineStart, baselineFinish)
      : null;

    // 4. Ana Faz satırları
    const rawPhaseList = hasRealPhases
      ? execPhaseNodes
      : [{
          uid: '__virtual_all__',
          name: scheduleMeta?.projectName || activeProject?.name || 'Genel İş Programı',
          code: '1',
          wbs: '1',
          start: projectStart,
          finish: projectFinish,
          baselineStart,
          baselineFinish,
          duration: totalDurationDays,
          progress: stats.overallProgress,
          isCritical: criticalIncompleteCount > 0,
          isVirtual: true
        }];

    const phases = rawPhaseList.map(p => {
      const desc = hasRealPhases ? (descendantsByPhase.get(p.uid) || []) : leaves;
      const completedLeafCount = desc.filter(d => d.status === 'completed' || d.progress >= 100).length;
      const delayedLeafCount = desc.filter(d => isTaskDelayed(d, referenceDate)).length;
      const criticalLeafCount = desc.filter(d => d.isCritical && d.status !== 'completed' && d.progress < 100).length;
      const expected = computeExpectedProgress(p, referenceDate);
      const variancePct = expected !== null ? p.progress - expected : null;
      const phaseFinishVar = (p.baselineFinish && p.finish)
        ? diffCalendarDays(p.baselineFinish, p.finish)
        : null;

      return {
        uid: p.uid,
        rawNode: p.isVirtual ? null : p,
        isVirtual: Boolean(p.isVirtual),
        name: p.name,
        code: p.code || p.wbsCode || p.wbs,
        start: p.start,
        finish: p.finish,
        duration: p.duration || calculateDurationDays(p.start, p.finish, false),
        progress: p.progress || 0,
        expected,
        variancePct,
        isCritical: Boolean(p.isCritical),
        leafCount: desc.length,
        completedLeafCount,
        delayedLeafCount,
        criticalLeafCount,
        finishVarianceDays: phaseFinishVar,
        barPct: computeBarPct(p.start, p.finish),
        baseBarPct: (p.baselineStart && p.baselineFinish) ? computeBarPct(p.baselineStart, p.baselineFinish) : null
      };
    });

    // 5. Kilometre Taşları özeti
    const allMilestones = leaves
      .filter(t => t.isMilestone && (t.finish || t.start))
      .sort((a, b) => (a.finish || a.start).localeCompare(b.finish || b.start));

    const completedMilestonesCount = allMilestones.filter(m => m.status === 'completed' || m.progress >= 100).length;
    const keyMilestones = allMilestones
      .filter(m => m.status !== 'completed' && m.progress < 100)
      .map(m => {
        const targetDate = m.finish || m.start;
        const deltaDays = diffCalendarDays(referenceDate, targetDate);
        return {
          uid: m.uid,
          name: m.name,
          code: m.code || m.wbs,
          date: targetDate,
          deltaDays,
          isCritical: m.isCritical,
          rawNode: m
        };
      });

    return {
      totalActivities: leaves.length,
      completed,
      delayed,
      onTrackActive,
      notStarted,
      runningOnRefCount,
      upcoming7Count,
      criticalIncompleteCount,
      projectStart,
      projectFinish,
      baselineStart,
      baselineFinish,
      finishVarianceDays,
      totalDurationDays,
      elapsedDays,
      remainingDays,
      timeElapsedPct,
      hasTimeline: Boolean(minDt && maxDt),
      refLinePct,
      refPosition,
      timelineTicks,
      projectBarPct,
      projectBaseBarPct,
      phases,
      totalMilestones: allMilestones.length,
      completedMilestonesCount,
      keyMilestones
    };
  }, [tasks, taskByUid, executiveLevel, scheduleMeta, referenceDate, activeProject?.name, stats.overallProgress]);

  // Seçili faz kontrolü
  const isInSelectedPhase = useCallback((task) => {
    if (!selectedPhaseUid) return true;
    let cur = task;
    let guard = 0;
    while (cur && guard < 25) {
      if (cur.uid === selectedPhaseUid) return true;
      cur = cur.parentUid ? taskByUid[cur.parentUid] : null;
      guard += 1;
    }
    return false;
  }, [selectedPhaseUid, taskByUid]);

  // Filtre ve daraltma uygulanmış görünür satırlar (Kart / Tablo / Gantt Tümü)
  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    const isFlatFilter = Boolean(q) || statusFilter !== 'all';

    if (isFlatFilter) {
      return tasks.filter(t => {
        if (!isInSelectedPhase(t)) return false;
        if (!showSummaryRows && t.isSummary) return false;
        if (q) {
          const hay = `${t.wbs} ${t.wbsCode} ${t.code} ${t.name} ${(t.resources || []).join(' ')}`.toLocaleLowerCase('tr-TR');
          if (!hay.includes(q)) return false;
        }
        if (statusFilter !== 'all' && t.isSummary) return false;
        if (statusFilter === 'critical') return t.isCritical;
        if (statusFilter === 'delayed') return isTaskDelayed(t, referenceDate);
        if (statusFilter === 'active') return t.status === 'active';
        if (statusFilter === 'completed') return t.status === 'completed' || t.progress >= 100;
        if (statusFilter === 'not_started') return t.status === 'not_started' && t.progress === 0;
        if (statusFilter === 'lookahead') return isTaskInLookahead(t, referenceDate, lookaheadDays);
        if (statusFilter === 'milestone') return t.isMilestone;
        return true;
      });
    }

    const hasCollapsedAncestor = (task) => {
      if (selectedPhaseUid && task.uid === selectedPhaseUid) return false;
      let curParent = task.parentUid;
      let guard = 0;
      while (curParent && guard < 20) {
        if (selectedPhaseUid && curParent === selectedPhaseUid) return false;
        if (collapsedNodes[curParent]) return true;
        curParent = taskByUid[curParent]?.parentUid || null;
        guard += 1;
      }
      return false;
    };

    return tasks.filter(t => {
      if (!isInSelectedPhase(t)) return false;
      if (!showSummaryRows && t.isSummary) return false;
      return !hasCollapsedAncestor(t);
    });
  }, [tasks, searchQuery, statusFilter, showSummaryRows, collapsedNodes, taskByUid, referenceDate, lookaheadDays, isInSelectedPhase, selectedPhaseUid]);

  // Gantt görünümü kapsamına (Faz Özeti / Alt Faz / Kritik / KM Taşı / Tümü) göre satırlar
  const ganttRows = useMemo(() => {
    if (ganttScope === 'all') return filteredTasks;

    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    const matchesSearch = (t) => {
      if (!q) return true;
      const hay = `${t.wbs} ${t.wbsCode} ${t.code} ${t.name} ${(t.resources || []).join(' ')}`.toLocaleLowerCase('tr-TR');
      return hay.includes(q);
    };

    if (ganttScope === 'phase') {
      const summaries = tasks.filter(t => t.isSummary && t.level === executiveLevel && isInSelectedPhase(t) && matchesSearch(t));
      return summaries.length > 0 ? summaries : filteredTasks;
    }

    if (ganttScope === 'subphase') {
      const summaries = tasks.filter(t => t.isSummary && t.level <= executiveLevel + 1 && t.level >= executiveLevel && isInSelectedPhase(t) && matchesSearch(t));
      return summaries.length > 0 ? summaries : filteredTasks;
    }

    if (ganttScope === 'critical') {
      return tasks.filter(t => !t.isSummary && t.isCritical && t.status !== 'completed' && t.progress < 100 && isInSelectedPhase(t) && matchesSearch(t));
    }

    if (ganttScope === 'milestone') {
      return tasks
        .filter(t => !t.isSummary && t.isMilestone && isInSelectedPhase(t) && matchesSearch(t))
        .sort((a, b) => (a.finish || a.start).localeCompare(b.finish || b.start));
    }

    return filteredTasks;
  }, [ganttScope, filteredTasks, tasks, executiveLevel, searchQuery, isInSelectedPhase]);

  const activeRows = viewMode === 'gantt' ? ganttRows : filteredTasks;
  const visibleTasks = useMemo(
    () => activeRows.slice(0, visibleLimit),
    [activeRows, visibleLimit]
  );

  const hasChildrenSet = useMemo(() => {
    const s = new Set();
    tasks.forEach(t => { if (t.parentUid) s.add(t.parentUid); });
    return s;
  }, [tasks]);

  const toggleNode = (uid, e) => {
    e?.stopPropagation();
    setCollapsedNodes(prev => ({ ...prev, [uid]: !prev[uid] }));
  };

  const expandAll = () => setCollapsedNodes({});
  const collapseToTop = () => {
    const next = {};
    tasks.forEach(t => {
      if (t.isSummary && t.level >= 0) next[t.uid] = true;
    });
    setCollapsedNodes(next);
  };

  const handlePhaseDrillToggle = (phaseUid) => {
    if (!phaseUid || phaseUid === '__virtual_all__') return;
    setSelectedPhaseUid(prev => {
      const next = prev === phaseUid ? null : phaseUid;
      if (next && ganttScope === 'phase') {
        setGanttScope('all');
      }
      return next;
    });
  };

  const handleSelectGanttScope = (nextScope) => {
    setGanttScope(nextScope);
    if (nextScope === 'phase' || nextScope === 'subphase') {
      setGanttZoom('fit');
    }
  };

  // Excel uyumlu UTF-8 BOM CSV dışa aktarımı
  const handleExportCSV = () => {
    if (activeRows.length === 0) {
      showToast('Dışa aktarılacak satır bulunamadı.', 'warning');
      return;
    }
    const headers = ['WBS', 'Aktivite ID', 'Tür', 'Görev Adı', 'Durum', 'Süre (Gün)', 'Başlangıç', 'Bitiş', 'İlerleme (%)', 'Bolluk (Gün)', 'Kritik', 'Öncüller'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = activeRows.map(t => {
      const predStr = (t.predecessors || []).map(p => `${p.code || p.name}${p.type}${p.lag ? (p.lag > 0 ? `+${p.lag}` : p.lag) : ''}`).join(' | ');
      const statusLabel = t.status === 'completed' ? 'Tamamlandı' : isTaskDelayed(t, referenceDate) ? 'Gecikti' : t.status === 'active' ? 'Devam' : 'Başlamadı';
      const typeLabel = t.isSummary ? 'WBS' : t.isMilestone ? 'Kilometre Taşı' : 'Aktivite';
      return [
        t.wbs, t.code, typeLabel, t.name, statusLabel, t.duration, t.start, t.finish,
        t.progress, t.totalFloatDays ?? '', t.isCritical ? 'Evet' : 'Hayır', predStr
      ].map(esc).join(';');
    });

    const csv = '\uFEFF' + [headers.map(esc).join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Is_Programi_${(activeProject?.name || 'Proje').replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // A4 Yatay Yönetici Gantt Özeti PDF Çıktısı
  const handleExportGanttSummaryPDF = () => {
    if (!ganttSummary) {
      showToast('Yazdırılacak iş programı verisi bulunamadı.', 'warning');
      return;
    }

    const projectName = escapeHtml(scheduleMeta?.projectName || activeProject?.name || 'Proje');
    const fileLabel = escapeHtml(scheduleMeta?.fileName || '-');
    const refLabel = refDateMode === 'dataDate' ? `Veri Tarihi (${formatDateShort(referenceDate)})` : `Bugün (${formatDateShort(referenceDate)})`;
    const varianceBadge = ganttSummary.finishVarianceDays === null
      ? '-'
      : ganttSummary.finishVarianceDays > 0
        ? `+${ganttSummary.finishVarianceDays} gün kayma`
        : ganttSummary.finishVarianceDays < 0
          ? `${Math.abs(ganttSummary.finishVarianceDays)} gün erken`
          : 'Hedefle aynı';

    const refLineHtml = ganttSummary.refLinePct !== null
      ? `<div class="ref-line" style="left: ${ganttSummary.refLinePct}%;"></div>`
      : '';

    const ticksHtml = ganttSummary.timelineTicks.map((tk, idx) => {
      const align = idx === 0 ? 'translateX(0)' : idx === ganttSummary.timelineTicks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)';
      return `<span class="tick" style="left:${tk.pct}%; transform:${align};">${escapeHtml(tk.label)}</span>`;
    }).join('');

    const phaseRowsHtml = ganttSummary.phases.map(p => {
      const fillColor = p.progress >= 100
        ? '#10b981'
        : p.delayedLeafCount > 0 || p.isCritical
          ? '#ef4444'
          : '#2563eb';
      const baseHtml = p.baseBarPct
        ? `<div class="base-bar" style="left:${p.baseBarPct.left}%; width:${p.baseBarPct.width}%;"></div>`
        : '';
      const barHtml = p.barPct
        ? `<div class="bar-bg" style="left:${p.barPct.left}%; width:${p.barPct.width}%;">
             <div class="bar-fill" style="width:${Math.max(p.progress > 0 ? 3 : 0, p.progress)}%; background:${fillColor};"></div>
           </div>`
        : '';

      return `
        <tr>
          <td class="col-name">
            <strong>${escapeHtml(p.name)}</strong>
            <div class="sub">${escapeHtml(p.code || '')} • ${p.completedLeafCount}/${p.leafCount} aktivite</div>
          </td>
          <td class="center">${escapeHtml(formatDateShort(p.start))}</td>
          <td class="center">${escapeHtml(formatDateShort(p.finish))}</td>
          <td class="center">${p.duration}g</td>
          <td class="center"><strong>%${p.progress}</strong></td>
          <td class="col-gantt">
            <div class="track">
              ${refLineHtml}
              ${baseHtml}
              ${barHtml}
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const milestonesHtml = ganttSummary.keyMilestones.length > 0 ? `
      <div class="section-title">Yaklaşan / Kritik Kilometre Taşları (${ganttSummary.completedMilestonesCount}/${ganttSummary.totalMilestones} Tamamlandı)</div>
      <table class="ms-table">
        <thead>
          <tr>
            <th style="width:90px;">Kod</th>
            <th>Kilometre Taşı</th>
            <th class="center" style="width:105px;">Tarih</th>
            <th class="center" style="width:110px;">Durum</th>
          </tr>
        </thead>
        <tbody>
          ${ganttSummary.keyMilestones.slice(0, 12).map(m => {
            const statusText = m.deltaDays === null
              ? '-'
              : m.deltaDays < 0
                ? `${Math.abs(m.deltaDays)} gün gecikti`
                : m.deltaDays === 0
                  ? 'Bugün'
                  : `${m.deltaDays} gün kaldı`;
            const cls = m.deltaDays !== null && m.deltaDays < 0 ? 'neg' : m.isCritical ? 'warn' : '';
            return `
              <tr>
                <td>${escapeHtml(m.code || '-')}</td>
                <td>◆ ${escapeHtml(m.name)}</td>
                <td class="center">${escapeHtml(formatDateShort(m.date))}</td>
                <td class="center ${cls}"><strong>${escapeHtml(statusText)}</strong></td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    ` : '';

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8" />
        <title>Gantt Özeti - ${projectName}</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 0; }
          .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #1d4ed8; padding-bottom: 8px; margin-bottom: 12px; }
          .header h1 { margin: 0; font-size: 18px; color: #1e3a8a; text-transform: uppercase; }
          .header p { margin: 3px 0 0 0; font-size: 10.5px; color: #64748b; font-weight: bold; }
          .header-meta { text-align: right; font-size: 9.5px; color: #334155; line-height: 1.4; }
          .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px; margin-bottom: 12px; }
          .kpi { border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 7px 8px; text-align: center; }
          .kpi-l { font-size: 8.5px; color: #64748b; text-transform: uppercase; font-weight: bold; margin-bottom: 2px; }
          .kpi-v { font-size: 13px; font-weight: bold; color: #0f172a; }
          .kpi-s { font-size: 8.5px; color: #475569; margin-top: 2px; }
          .red { color: #b91c1c; }
          .green { color: #047857; }
          .section-title { font-size: 11px; font-weight: bold; color: #1e40af; text-transform: uppercase; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 3px; margin: 12px 0 6px 0; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #cbd5e1; padding: 5px 6px; font-size: 9.5px; }
          th { background: #f1f5f9; color: #334155; font-size: 8.5px; text-transform: uppercase; }
          .center { text-align: center; }
          .col-name { width: 220px; }
          .col-name .sub { font-size: 8px; color: #64748b; margin-top: 1px; }
          .col-gantt { width: 46%; padding: 4px 6px; }
          .ticks-row { position: relative; height: 14px; }
          .tick { position: absolute; top: 1px; font-size: 8px; color: #475569; white-space: nowrap; }
          .track { position: relative; height: 22px; background: #f8fafc; border-radius: 4px; overflow: hidden; }
          .bar-bg { position: absolute; top: 4px; height: 11px; background: #cbd5e1; border-radius: 3px; overflow: hidden; }
          .bar-fill { height: 100%; border-radius: 3px; }
          .base-bar { position: absolute; bottom: 2px; height: 3px; background: #94a3b8; border-radius: 2px; }
          .ref-line { position: absolute; top: 0; bottom: 0; width: 1.5px; background: #f97316; z-index: 3; }
          .legend { display: flex; gap: 14px; font-size: 8.5px; color: #475569; margin: 6px 0 10px 0; }
          .dot { display: inline-block; width: 9px; height: 6px; border-radius: 2px; margin-right: 4px; vertical-align: middle; }
          .ms-table td.neg { color: #b91c1c; }
          .ms-table td.warn { color: #b45309; }
          @media print {
            @page { size: A4 landscape; margin: 9mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>${projectName}</h1>
            <p>İŞ PROGRAMI — YÖNETİCİ GANTT ÖZETİ</p>
          </div>
          <div class="header-meta">
            <strong>Dosya:</strong> ${fileLabel}<br/>
            <strong>Takip Referansı:</strong> ${escapeHtml(refLabel)}
          </div>
        </div>

        <div class="kpis">
          <div class="kpi">
            <div class="kpi-l">Genel İlerleme</div>
            <div class="kpi-v">%${stats.overallProgress}</div>
            <div class="kpi-s">Planlanan: %${stats.plannedOverallProgress}</div>
          </div>
          <div class="kpi">
            <div class="kpi-l">Tarih Aralığı</div>
            <div class="kpi-v" style="font-size:11px;">${escapeHtml(formatDateShort(ganttSummary.projectStart))} – ${escapeHtml(formatDateShort(ganttSummary.projectFinish))}</div>
            <div class="kpi-s">${ganttSummary.totalDurationDays} takvim günü</div>
          </div>
          <div class="kpi">
            <div class="kpi-l">Kalan / Durum</div>
            <div class="kpi-v ${ganttSummary.remainingDays !== null && ganttSummary.remainingDays < 0 ? 'red' : ''}">
              ${ganttSummary.remainingDays === null ? '-' : ganttSummary.remainingDays < 0 ? `${Math.abs(ganttSummary.remainingDays)}g geçti` : `${ganttSummary.remainingDays} gün`}
            </div>
            <div class="kpi-s">Geçen: ${ganttSummary.elapsedDays}g (%${ganttSummary.timeElapsedPct})</div>
          </div>
          <div class="kpi">
            <div class="kpi-l">Aktivite Özeti</div>
            <div class="kpi-v">${ganttSummary.completed} / ${ganttSummary.totalActivities}</div>
            <div class="kpi-s">Geciken: ${ganttSummary.delayed} • Kritik: ${ganttSummary.criticalIncompleteCount}</div>
          </div>
          <div class="kpi">
            <div class="kpi-l">Hedef (Baseline) Sapma</div>
            <div class="kpi-v ${ganttSummary.finishVarianceDays > 0 ? 'red' : ganttSummary.finishVarianceDays !== null ? 'green' : ''}" style="font-size:11.5px;">${escapeHtml(varianceBadge)}</div>
            <div class="kpi-s">${ganttSummary.baselineFinish ? `Hedef: ${escapeHtml(formatDateShort(ganttSummary.baselineFinish))}` : 'Hedef tarih yok'}</div>
          </div>
        </div>

        <div class="section-title">Ana Fazlar Özet Gantt Çizelgesi</div>
        <table>
          <thead>
            <tr>
              <th class="col-name">Faz / WBS Adı</th>
              <th class="center" style="width:66px;">Başlangıç</th>
              <th class="center" style="width:66px;">Bitiş</th>
              <th class="center" style="width:48px;">Süre</th>
              <th class="center" style="width:48px;">%</th>
              <th class="col-gantt"><div class="ticks-row">${ticksHtml}</div></th>
            </tr>
          </thead>
          <tbody>
            ${phaseRowsHtml}
          </tbody>
        </table>

        <div class="legend">
          <span><span class="dot" style="background:#2563eb;"></span>Devam / Planlanan</span>
          <span><span class="dot" style="background:#ef4444;"></span>Kritik / Gecikme Var</span>
          <span><span class="dot" style="background:#10b981;"></span>Tamamlandı</span>
          <span><span class="dot" style="background:#94a3b8; height:3px;"></span>Hedef (Baseline)</span>
          <span><span class="dot" style="background:#f97316; width:2px; height:9px;"></span>${escapeHtml(refLabel)}</span>
        </div>

        ${milestonesHtml}
      </body>
      </html>
    `;

    openPrintWindowWithHtml(htmlContent, () =>
      showToast('Lütfen tarayıcıda açılır pencere (pop-up) engelleyiciyi kapatın.', 'warning')
    );
  };

  // İçerik ölçeği yardımcıları
  const stepScale = (dir) => {
    const idx = SCALE_OPTIONS.findIndex(o => o.key === scale);
    const nextIdx = clamp((idx === -1 ? 2 : idx) + dir, 0, SCALE_OPTIONS.length - 1);
    setScale(SCALE_OPTIONS[nextIdx].key);
  };

  const titleFontPx = Math.round(13 * scale);
  const subFontPx = Math.round(10.5 * scale);
  const badgeFontPx = Math.round(9 * scale);
  const rowHeightPx = Math.round(38 * scale);

  // ==========================================
  // GANTT ZAMAN ÇİZELGESİ HESAPLAMALARI
  // ==========================================

  const ganttConfig = useMemo(() => {
    const dated = ganttRows.filter(t => t.start || t.finish);
    if (dated.length === 0) return null;

    let minDt = null;
    let maxDt = null;
    dated.forEach(t => {
      [t.start, t.finish, t.baselineStart, t.baselineFinish].forEach(ds => {
        const d = parseLocalDate(ds);
        if (!d) return;
        if (!minDt || d < minDt) minDt = d;
        if (!maxDt || d > maxDt) maxDt = d;
      });
    });
    if (!minDt || !maxDt) return null;

    const paddedStart = addDaysToDate(minDt, -4);
    const paddedEnd = addDaysToDate(maxDt, 10);
    const totalDays = Math.max(7, Math.round((paddedEnd.getTime() - paddedStart.getTime()) / 86400000));

    let pxPerDay;
    if (ganttZoom === 'fit') pxPerDay = Math.max(0.25, ganttContainerWidth / totalDays);
    else if (ganttZoom === 'week') pxPerDay = 24 * scale;
    else if (ganttZoom === 'month') pxPerDay = 7.5 * scale;
    else if (ganttZoom === 'quarter') pxPerDay = 3.2 * scale;
    else pxPerDay = 1.4 * scale;

    let timelineWidth = Math.max(ganttContainerWidth, totalDays * pxPerDay);
    if (timelineWidth > 6000 && ganttZoom !== 'fit') {
      timelineWidth = 6000;
      pxPerDay = timelineWidth / totalDays;
    }

    const ticks = [];
    if (ganttZoom === 'week') {
      let cur = new Date(paddedStart.getFullYear(), paddedStart.getMonth(), paddedStart.getDate());
      while (cur <= paddedEnd) {
        const offsetDays = (cur.getTime() - paddedStart.getTime()) / 86400000;
        const left = offsetDays * pxPerDay;
        ticks.push({
          key: `w_${cur.toISOString()}`,
          left,
          width: 7 * pxPerDay,
          label: cur.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' })
        });
        cur = addDaysToDate(cur, 7);
      }
    } else if (pxPerDay < 1.6) {
      let yr = paddedStart.getFullYear();
      while (yr <= paddedEnd.getFullYear()) {
        const s = new Date(yr, 0, 1);
        const e = new Date(yr + 1, 0, 1);
        const left = Math.max(0, (s.getTime() - paddedStart.getTime()) / 86400000 * pxPerDay);
        const right = Math.min(timelineWidth, (e.getTime() - paddedStart.getTime()) / 86400000 * pxPerDay);
        if (right - left > 18) {
          ticks.push({ key: `y_${yr}`, left, width: right - left, label: String(yr) });
        }
        yr += 1;
      }
    } else {
      let cur = new Date(paddedStart.getFullYear(), paddedStart.getMonth(), 1);
      while (cur <= paddedEnd) {
        const nextMonth = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
        const left = Math.max(0, (cur.getTime() - paddedStart.getTime()) / 86400000 * pxPerDay);
        const right = Math.min(timelineWidth, (nextMonth.getTime() - paddedStart.getTime()) / 86400000 * pxPerDay);
        if (right - left > 22) {
          const shortYear = String(cur.getFullYear()).slice(-2);
          ticks.push({
            key: `m_${cur.getFullYear()}_${cur.getMonth()}`,
            left,
            width: right - left,
            label: right - left > 58
              ? cur.toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' })
              : `${cur.toLocaleDateString('tr-TR', { month: 'short' })} '${shortYear}`
          });
        }
        cur = nextMonth;
      }
    }

    const refDt = parseLocalDate(referenceDate);
    const refOffsetX = refDt ? ((refDt.getTime() - paddedStart.getTime()) / 86400000) * pxPerDay : null;

    return {
      paddedStart,
      totalDays,
      pxPerDay,
      timelineWidth,
      ticks,
      refOffsetX
    };
  }, [ganttRows, ganttZoom, ganttContainerWidth, scale, referenceDate]);

  const getBarRect = (startStr, finishStr, isMilestone = false) => {
    if (!ganttConfig) return null;
    const s = parseLocalDate(startStr || finishStr);
    const f = parseLocalDate(finishStr || startStr);
    if (!s || !f) return null;
    const left = ((s.getTime() - ganttConfig.paddedStart.getTime()) / 86400000) * ganttConfig.pxPerDay;
    if (isMilestone) {
      return { left, width: 10, isMilestone: true };
    }
    const spanDays = Math.max(1, Math.round((f.getTime() - s.getTime()) / 86400000) + 1);
    const width = Math.max(5, spanDays * ganttConfig.pxPerDay);
    return { left, width, isMilestone: false };
  };

  const getTaskBadge = (task) => {
    if (task.status === 'completed' || task.progress >= 100) {
      return { label: 'Tamamlandı', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (isTaskDelayed(task, referenceDate)) {
      return { label: 'Gecikti', cls: 'bg-red-50 text-red-700 border-red-200' };
    }
    if (task.status === 'active' || task.progress > 0) {
      return { label: 'Devam', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    return { label: 'Başlamadı', cls: 'bg-gray-100 text-gray-600 border-gray-200' };
  };

  // ==========================================
  // RENDER YARDIMCILARI
  // ==========================================

  const renderEmptyState = () => (
    <div className="px-5 pt-6 pb-8">
      <div className="bg-white rounded-3xl border-2 border-dashed border-blue-200 p-6 text-center shadow-sm space-y-4">
        <div className="w-16 h-16 bg-blue-50 rounded-2xl border border-blue-100 flex items-center justify-center mx-auto">
          <FolderOpen className="w-8 h-8 text-blue-600" />
        </div>
        <div>
          <h3 className="text-base font-extrabold text-gray-900">İş Programı Dosyası Yükleyin</h3>
          <p className="text-xs text-gray-500 font-medium mt-1.5 leading-relaxed">
            Telefondaki veya bulut sürücünüzdeki mevcut iş programını açıp mobil uyumlu kart, Gantt özeti ve tablo görünümünde takip edin.
          </p>
        </div>

        <button
          type="button"
          disabled={isImporting}
          onClick={() => fileInputRef.current?.click()}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-2xl text-sm font-extrabold shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {isImporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Dosya Okunuyor...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4" /> Telefondan Dosya Seç
            </>
          )}
        </button>

        <div className="grid grid-cols-3 gap-2 pt-1 text-left">
          <div className="bg-gray-50 rounded-xl p-2.5 border border-gray-100">
            <p className="text-[10px] font-extrabold text-blue-700 uppercase">Primavera P6</p>
            <p className="text-[10px] font-semibold text-gray-500 mt-0.5">.XER / .XML</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-2.5 border border-gray-100">
            <p className="text-[10px] font-extrabold text-emerald-700 uppercase">MS Project</p>
            <p className="text-[10px] font-semibold text-gray-500 mt-0.5">.XML (MSPDI)</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-2.5 border border-gray-100">
            <p className="text-[10px] font-extrabold text-gray-700 uppercase">Excel / Liste</p>
            <p className="text-[10px] font-semibold text-gray-500 mt-0.5">.CSV / .TSV</p>
          </div>
        </div>

        <p className="text-[10px] text-gray-400 font-medium leading-relaxed px-2">
          Not: MS Project (.mpp) dosyaları doğrudan tarayıcıda açılamadığı için MS Project üzerinden <strong>Farklı Kaydet → XML</strong> formatında dışa aktarılması önerilir.
        </p>
      </div>
    </div>
  );

  // Gantt Özeti Paneli (Yönetici özeti, Faz Rollup mini-Gantt, Kilometre Taşları ve PDF çıktısı)
  const renderGanttSummaryPanel = () => {
    if (!ganttSummary) return null;

    const total = Math.max(1, ganttSummary.totalActivities);
    const pctDone = (ganttSummary.completed / total) * 100;
    const pctDel = (ganttSummary.delayed / total) * 100;
    const pctAct = (ganttSummary.onTrackActive / total) * 100;
    const pctNot = Math.max(0, 100 - pctDone - pctDel - pctAct);
    const varianceDiff = stats.overallProgress - stats.plannedOverallProgress;
    const maxVisiblePhases = isFullscreen ? 20 : 10;

    return (
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Başlık Şeridi */}
        <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowGanttSummary(prev => !prev)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left"
          >
            <div className="bg-blue-500/20 border border-blue-400/30 p-1.5 rounded-lg flex-shrink-0">
              <Layers className="w-3.5 h-3.5 text-blue-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h4 className="text-xs font-extrabold tracking-wide">Gantt Özeti</h4>
                <span className="text-[9px] font-bold bg-white/10 text-slate-200 px-1.5 py-0.5 rounded">
                  {ganttSummary.phases.length} faz
                </span>
              </div>
              <p className="text-[9.5px] font-semibold text-slate-300 truncate">
                {ganttSummary.totalDurationDays > 0 ? `${ganttSummary.totalDurationDays} gün` : '-'}
                {' • '}
                {refDateMode === 'dataDate' ? `Veri: ${formatDateShort(referenceDate)}` : `Bugün: ${formatDateShort(referenceDate)}`}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={handleExportGanttSummaryPDF}
              className="bg-red-500 hover:bg-red-400 text-white px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1 active:scale-95 transition-all"
              title="A4 Yatay Gantt Özeti PDF İndir"
            >
              <FileDown className="w-3 h-3" /> PDF
            </button>
            <button
              type="button"
              onClick={() => setShowGanttSummary(prev => !prev)}
              className="p-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-slate-200 transition-colors"
              aria-label={showGanttSummary ? 'Özeti daralt' : 'Özeti genişlet'}
            >
              <ChevronDown className={`w-4 h-4 transition-transform ${showGanttSummary ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        {showGanttSummary && (
          <div className="p-3.5 space-y-3.5">
            {/* 1. Proje Ana Zaman Çubuğu */}
            <div className="bg-gray-50 border border-gray-200/80 rounded-xl p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[9.5px] font-extrabold text-gray-400 uppercase tracking-wider">
                    Proje Ana Zaman Çizelgesi
                  </p>
                  <p className="text-[11px] font-extrabold text-gray-800 mt-0.5">
                    {formatDateShort(ganttSummary.projectStart)} → {formatDateShort(ganttSummary.projectFinish)}
                    {ganttSummary.totalDurationDays > 0 && (
                      <span className="text-gray-400 font-bold"> ({ganttSummary.totalDurationDays}g)</span>
                    )}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  {ganttSummary.finishVarianceDays !== null ? (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-extrabold border ${
                      ganttSummary.finishVarianceDays > 0
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : ganttSummary.finishVarianceDays < 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-white text-gray-600 border-gray-200'
                    }`}>
                      <Target className="w-2.5 h-2.5" />
                      {ganttSummary.finishVarianceDays > 0
                        ? `+${ganttSummary.finishVarianceDays}g kayma`
                        : ganttSummary.finishVarianceDays < 0
                          ? `${Math.abs(ganttSummary.finishVarianceDays)}g erken`
                          : 'Hedefle aynı'}
                    </span>
                  ) : (
                    <span className={`text-[10px] font-extrabold ${varianceDiff >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {varianceDiff > 0 ? `+${varianceDiff}%` : `${varianceDiff}%`} sapma
                    </span>
                  )}
                </div>
              </div>

              {ganttSummary.hasTimeline && ganttSummary.projectBarPct && (
                <div className="relative pt-1 pb-1">
                  <div className="relative h-5 bg-gray-200/80 rounded-lg overflow-hidden border border-gray-200">
                    {/* Baseline gölge çizgisi */}
                    {ganttSummary.projectBaseBarPct && (
                      <div
                        style={{
                          left: `${ganttSummary.projectBaseBarPct.left}%`,
                          width: `${ganttSummary.projectBaseBarPct.width}%`
                        }}
                        className="absolute bottom-0 h-1 bg-slate-400/70"
                        title={`Hedef: ${formatDateShort(ganttSummary.baselineStart)} - ${formatDateShort(ganttSummary.baselineFinish)}`}
                      />
                    )}
                    {/* Planlanan zaman dilimi */}
                    <div
                      style={{
                        left: `${ganttSummary.projectBarPct.left}%`,
                        width: `${ganttSummary.projectBarPct.width}%`
                      }}
                      className="absolute inset-y-0 bg-blue-100/80"
                    >
                      <div
                        style={{ width: `${stats.overallProgress}%` }}
                        className={`h-full transition-all ${
                          stats.overallProgress >= 100
                            ? 'bg-emerald-500'
                            : varianceDiff < 0
                              ? 'bg-red-500'
                              : 'bg-blue-600'
                        }`}
                      />
                    </div>
                    {/* Referans (Bugün/Veri Tarihi) çizgisi */}
                    {ganttSummary.refLinePct !== null && (
                      <div
                        style={{ left: `${ganttSummary.refLinePct}%` }}
                        className="absolute top-0 bottom-0 w-0.5 bg-orange-500 z-10"
                      />
                    )}
                    <div className="absolute inset-0 flex items-center justify-between px-2 text-[9.5px] font-black pointer-events-none">
                      <span className="text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                        %{stats.overallProgress}
                      </span>
                      <span className="text-gray-700 bg-white/75 px-1.5 rounded">
                        Plan: %{stats.plannedOverallProgress}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-[10px] font-bold text-gray-500">
                <span>Geçen süre: <strong className="text-gray-800">{ganttSummary.elapsedDays}g</strong> (%{ganttSummary.timeElapsedPct})</span>
                <span>
                  {ganttSummary.remainingDays === null ? '-' : ganttSummary.remainingDays < 0
                    ? <strong className="text-red-600">{Math.abs(ganttSummary.remainingDays)}g gecikti</strong>
                    : <>Kalan: <strong className="text-blue-700">{ganttSummary.remainingDays}g</strong></>}
                </span>
              </div>
            </div>

            {/* 2. Hızlı Gantt Durum Kartları */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => { setStatusFilter('active'); handleSelectGanttScope('all'); }}
                className="bg-blue-50/70 hover:bg-blue-50 border border-blue-100 rounded-xl p-2 text-center transition-colors"
              >
                <p className="text-sm font-black text-blue-800">{ganttSummary.runningOnRefCount}</p>
                <p className="text-[8.5px] font-bold text-blue-700 leading-tight mt-0.5">Bugün Aktif</p>
              </button>
              <button
                type="button"
                onClick={() => { setStatusFilter('delayed'); handleSelectGanttScope('all'); }}
                className="bg-amber-50/70 hover:bg-amber-50 border border-amber-100 rounded-xl p-2 text-center transition-colors"
              >
                <p className="text-sm font-black text-amber-800">{ganttSummary.delayed}</p>
                <p className="text-[8.5px] font-bold text-amber-700 leading-tight mt-0.5">Geciken</p>
              </button>
              <button
                type="button"
                onClick={() => { setStatusFilter('all'); handleSelectGanttScope('critical'); }}
                className="bg-red-50/70 hover:bg-red-50 border border-red-100 rounded-xl p-2 text-center transition-colors"
              >
                <p className="text-sm font-black text-red-700">{ganttSummary.criticalIncompleteCount}</p>
                <p className="text-[8.5px] font-bold text-red-600 leading-tight mt-0.5">Kritik Yol</p>
              </button>
              <button
                type="button"
                onClick={() => { setStatusFilter('completed'); handleSelectGanttScope('all'); }}
                className="bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-100 rounded-xl p-2 text-center transition-colors"
              >
                <p className="text-sm font-black text-emerald-700">{ganttSummary.completed}</p>
                <p className="text-[8.5px] font-bold text-emerald-600 leading-tight mt-0.5">Tamamlanan</p>
              </button>
            </div>

            {/* 3. Aktivite Durum Dağılım Çubuğu */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[9.5px] font-bold text-gray-500">
                <span className="uppercase tracking-wider">Aktivite Dağılımı ({ganttSummary.totalActivities})</span>
                {ganttSummary.upcoming7Count > 0 && (
                  <span className="text-blue-600">7g içinde +{ganttSummary.upcoming7Count} başlıyor</span>
                )}
              </div>
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-gray-100">
                {pctDone > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${pctDone}%` }} />}
                {pctDel > 0 && <div className="bg-red-500 h-full" style={{ width: `${pctDel}%` }} />}
                {pctAct > 0 && <div className="bg-blue-500 h-full" style={{ width: `${pctAct}%` }} />}
                {pctNot > 0 && <div className="bg-gray-300/80 h-full" style={{ width: `${pctNot}%` }} />}
              </div>
              <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[9px] font-bold text-gray-600">
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Biten: {ganttSummary.completed}</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> Geciken: {ganttSummary.delayed}</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500" /> Yolunda: {ganttSummary.onTrackActive}</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-gray-300" /> Başlamadı: {ganttSummary.notStarted}</span>
              </div>
            </div>

            {/* 4. Ana Fazlar Mini Gantt Özeti (Tek ekranda tüm proje görünümü) */}
            {ganttSummary.phases.length > 0 && ganttSummary.hasTimeline && (
              <div className="space-y-1.5 pt-1 border-t border-gray-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9.5px] font-extrabold text-gray-500 uppercase tracking-wider flex items-center gap-1">
                    <BarChart2 className="w-3 h-3 text-blue-600" /> Ana Fazlar Mini Gantt
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectGanttScope(ganttScope === 'phase' ? 'all' : 'phase')}
                    className="text-[9.5px] font-extrabold text-blue-700 hover:underline"
                  >
                    {ganttScope === 'phase' ? 'Tüm Aktiviteler' : 'Faz Gantt\'ına Geç →'}
                  </button>
                </div>

                {/* Mini Tarih Cetveli */}
                <div className="relative h-3.5 mt-1">
                  {ganttSummary.timelineTicks.map((tk, idx) => (
                    <span
                      key={idx}
                      style={{
                        left: `${tk.pct}%`,
                        transform: idx === 0 ? 'translateX(0)' : idx === ganttSummary.timelineTicks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)'
                      }}
                      className="absolute top-0 text-[8px] font-bold text-gray-400 whitespace-nowrap"
                    >
                      {tk.label}
                    </span>
                  ))}
                </div>

                {/* Faz Çubukları */}
                <div className="space-y-1.5">
                  {ganttSummary.phases.slice(0, maxVisiblePhases).map(phase => {
                    const isSelectedPhase = selectedPhaseUid === phase.uid;
                    const barColor = phase.progress >= 100
                      ? 'bg-emerald-500'
                      : phase.delayedLeafCount > 0 || phase.isCritical
                        ? 'bg-red-500'
                        : 'bg-blue-600';

                    return (
                      <div
                        key={phase.uid}
                        onClick={() => handlePhaseDrillToggle(phase.uid)}
                        className={`rounded-xl p-2 border transition-all cursor-pointer ${
                          isSelectedPhase
                            ? 'bg-blue-50 border-blue-400 shadow-sm'
                            : 'bg-gray-50/70 border-gray-100 hover:border-blue-200 hover:bg-blue-50/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span className="text-[10.5px] font-extrabold text-gray-800 truncate">{phase.name}</span>
                            {phase.delayedLeafCount > 0 && (
                              <span className="text-[8px] font-extrabold bg-red-100 text-red-700 px-1 py-0.2 rounded flex-shrink-0">
                                {phase.delayedLeafCount} gec.
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className="text-[9px] font-semibold text-gray-400">
                              {formatDateShort(phase.start)}–{formatDateShort(phase.finish)}
                            </span>
                            <span className={`text-[10px] font-black w-8 text-right ${
                              phase.progress >= 100 ? 'text-emerald-600' : phase.isCritical ? 'text-red-600' : 'text-gray-800'
                            }`}>
                              %{phase.progress}
                            </span>
                            {phase.rawNode && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setSelectedTask(phase.rawNode); }}
                                className="p-0.5 text-gray-400 hover:text-blue-600"
                                aria-label="Faz detayı"
                              >
                                <Info className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="relative h-3 bg-gray-200/80 rounded-md overflow-hidden">
                          {ganttSummary.refLinePct !== null && (
                            <div
                              style={{ left: `${ganttSummary.refLinePct}%` }}
                              className="absolute top-0 bottom-0 w-0.5 bg-orange-500/85 z-20"
                            />
                          )}
                          {phase.baseBarPct && (
                            <div
                              style={{ left: `${phase.baseBarPct.left}%`, width: `${phase.baseBarPct.width}%` }}
                              className="absolute bottom-0 h-1 bg-slate-400/70 rounded-full"
                            />
                          )}
                          {phase.barPct && (
                            <div
                              style={{ left: `${phase.barPct.left}%`, width: `${phase.barPct.width}%` }}
                              className="absolute top-0 bottom-0 bg-slate-300/90 rounded-md overflow-hidden"
                            >
                              <div
                                style={{ width: `${Math.max(phase.progress > 0 ? 4 : 0, phase.progress)}%` }}
                                className={`h-full ${barColor}`}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {ganttSummary.phases.length > maxVisiblePhases && (
                    <button
                      type="button"
                      onClick={() => handleSelectGanttScope('phase')}
                      className="w-full py-1.5 text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-100 transition-colors"
                    >
                      +{ganttSummary.phases.length - maxVisiblePhases} faz daha — tümünü Faz Gantt görünümünde aç
                    </button>
                  )}
                </div>
                <p className="text-[9px] font-semibold text-gray-400 text-center">
                  Alt aktivitelerini filtrelemek için bir faza dokunun.
                </p>
              </div>
            )}

            {/* 5. Yaklaşan Kilometre Taşları */}
            {ganttSummary.totalMilestones > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-gray-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9.5px] font-extrabold text-amber-700 uppercase tracking-wider flex items-center gap-1">
                    <Flag className="w-3 h-3" /> Kilometre Taşları ({ganttSummary.completedMilestonesCount}/{ganttSummary.totalMilestones})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectGanttScope('milestone')}
                    className="text-[9.5px] font-extrabold text-amber-700 hover:underline"
                  >
                    Tümü →
                  </button>
                </div>

                {ganttSummary.keyMilestones.length === 0 ? (
                  <p className="text-[10.5px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 text-center">
                    Tüm kilometre taşları tamamlandı!
                  </p>
                ) : (
                  <div className="space-y-1">
                    {ganttSummary.keyMilestones.slice(0, 4).map(ms => {
                      const overdue = ms.deltaDays !== null && ms.deltaDays < 0;
                      const isToday = ms.deltaDays === 0;
                      return (
                        <button
                          key={ms.uid}
                          type="button"
                          onClick={() => setSelectedTask(ms.rawNode)}
                          className="w-full flex items-center justify-between gap-2 bg-amber-50/40 hover:bg-amber-50 border border-amber-100 rounded-xl px-2.5 py-2 text-left transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className={`w-2 h-2 rotate-45 flex-shrink-0 ${overdue ? 'bg-red-500' : 'bg-amber-500'}`} />
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-extrabold text-gray-800 truncate">{ms.name}</p>
                              <p className="text-[9px] font-semibold text-gray-500">{formatDateShort(ms.date)}</p>
                            </div>
                          </div>
                          <span className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded-md flex-shrink-0 ${
                            overdue
                              ? 'bg-red-100 text-red-700'
                              : isToday
                                ? 'bg-orange-100 text-orange-800'
                                : 'bg-white text-amber-800 border border-amber-200'
                          }`}>
                            {ms.deltaDays === null ? '-' : overdue ? `${Math.abs(ms.deltaDays)}g geçti` : isToday ? 'Bugün' : `${ms.deltaDays}g`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // Kart / WBS Listesi (Mobil için yatay kaydırmasız görünüm)
  const renderCardView = () => (
    <div className="space-y-2">
      {visibleTasks.map(task => {
        const isSummary = task.isSummary;
        const hasKids = hasChildrenSet.has(task.uid);
        const isCollapsed = Boolean(collapsedNodes[task.uid]);
        const delayed = isTaskDelayed(task, referenceDate);
        const expected = !isSummary ? computeExpectedProgress(task, referenceDate) : null;
        const badge = getTaskBadge(task);
        const indentPx = showSummaryRows && statusFilter === 'all' && !searchQuery.trim()
          ? Math.min(task.level * 12, 42)
          : 0;

        return (
          <div
            key={task.uid}
            onClick={() => setSelectedTask(task)}
            style={{ marginLeft: `${indentPx}px` }}
            className={`rounded-2xl border p-3 transition-all cursor-pointer active:scale-[0.99] shadow-sm ${
              isSummary
                ? 'bg-slate-50 border-slate-300'
                : task.isCritical && task.status !== 'completed'
                  ? 'bg-white border-red-200 hover:border-red-300'
                  : delayed
                    ? 'bg-red-50/30 border-red-200'
                    : 'bg-white border-gray-200 hover:border-blue-300'
            }`}
          >
            <div className="flex items-start gap-2">
              {isSummary && hasKids && (
                <button
                  type="button"
                  onClick={(e) => toggleNode(task.uid, e)}
                  className="p-0.5 mt-0.5 rounded-md bg-white border border-slate-200 text-slate-600 flex-shrink-0"
                  aria-label={isCollapsed ? 'Genişlet' : 'Daralt'}
                >
                  {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center flex-wrap gap-1.5 mb-1">
                  <span
                    style={{ fontSize: `${badgeFontPx}px` }}
                    className={`font-extrabold px-1.5 py-0.5 rounded border ${
                      isSummary
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}
                  >
                    {task.code || task.wbs}
                  </span>
                  {task.isMilestone && (
                    <span style={{ fontSize: `${badgeFontPx}px` }} className="inline-flex items-center gap-0.5 font-extrabold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                      <Flag className="w-2.5 h-2.5" /> KM Taşı
                    </span>
                  )}
                  {task.isCritical && task.status !== 'completed' && !isSummary && (
                    <span style={{ fontSize: `${badgeFontPx}px` }} className="font-extrabold px-1.5 py-0.5 rounded bg-red-600 text-white">
                      Kritik
                    </span>
                  )}
                  {!isSummary && (
                    <span style={{ fontSize: `${badgeFontPx}px` }} className={`font-bold px-1.5 py-0.5 rounded border ${badge.cls}`}>
                      {badge.label}
                    </span>
                  )}
                </div>

                <p
                  style={{ fontSize: `${titleFontPx}px` }}
                  className={`leading-snug break-words ${isSummary ? 'font-extrabold text-slate-900' : 'font-bold text-gray-900'}`}
                >
                  {task.name}
                </p>

                <div
                  style={{ fontSize: `${subFontPx}px` }}
                  className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-2 text-gray-500 font-semibold"
                >
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="w-3 h-3 flex-shrink-0 text-gray-400" />
                    {formatDateShort(task.start)} → {formatDateShort(task.finish)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 flex-shrink-0 text-gray-400" />
                    {task.isMilestone ? '0 g' : `${task.duration} g`}
                  </span>
                  {task.totalFloatDays !== null && !isSummary && (
                    <span className={`font-extrabold ${task.totalFloatDays <= 0 ? 'text-red-600' : 'text-gray-500'}`}>
                      Bolluk: {task.totalFloatDays}g
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <div className="relative flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        task.progress >= 100
                          ? 'bg-emerald-500'
                          : task.isCritical
                            ? 'bg-red-500'
                            : isSummary
                              ? 'bg-slate-700'
                              : 'bg-blue-600'
                      }`}
                      style={{ width: `${task.progress}%` }}
                    />
                    {expected !== null && expected > 0 && expected < 100 && !isSummary && (
                      <div
                        title={`Planlanan: %${expected}`}
                        className="absolute top-0 bottom-0 w-0.5 bg-gray-900/70 z-10"
                        style={{ left: `${expected}%` }}
                      />
                    )}
                  </div>
                  <span
                    style={{ fontSize: `${subFontPx}px` }}
                    className={`font-black w-9 text-right ${
                      task.progress >= 100 ? 'text-emerald-600' : task.isCritical ? 'text-red-600' : 'text-gray-800'
                    }`}
                  >
                    {formatPercent(task.progress)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  // Mobil Gantt Zaman Çizelgesi Görünümü (+ Entegre Gantt Özeti)
  const renderGanttView = () => {
    const labelWidth = ganttLabelWide ? Math.round(168 * Math.min(1.15, scale)) : Math.round(124 * Math.min(1.15, scale));

    return (
      <div className="space-y-3">
        {/* ENTEGRE GANTT ÖZETİ PANELİ */}
        {renderGanttSummaryPanel()}

        {/* AKTİF FAZ FİLTRESİ ROZETİ */}
        {selectedPhaseUid && taskByUid[selectedPhaseUid] && (
          <div className="flex items-center justify-between gap-2 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
            <p className="text-[11px] font-bold text-blue-800 truncate">
              Faz Filtresi: <span className="font-black">{taskByUid[selectedPhaseUid].name}</span>
            </p>
            <button
              type="button"
              onClick={() => setSelectedPhaseUid(null)}
              className="inline-flex items-center gap-1 text-[10px] font-extrabold text-blue-700 bg-white border border-blue-200 px-2 py-1 rounded-lg flex-shrink-0"
            >
              <X className="w-3 h-3" /> Temizle
            </button>
          </div>
        )}

        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
          {/* Gantt Kapsam (Detay / Faz Özeti / Alt Faz / Kritik / KM Taşı) Şeridi */}
          <div className="px-3 py-2 bg-slate-50 border-b border-gray-200 flex items-center gap-1 overflow-x-auto">
            {[
              { key: 'all', label: 'Tümü' },
              { key: 'phase', label: 'Faz Özeti' },
              { key: 'subphase', label: 'Alt Faz' },
              { key: 'critical', label: 'Kritik' },
              { key: 'milestone', label: 'KM Taşları' }
            ].map(sc => (
              <button
                key={sc.key}
                type="button"
                onClick={() => handleSelectGanttScope(sc.key)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border whitespace-nowrap transition-colors ${
                  ganttScope === sc.key
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>

          {/* Gantt Zoom Araç Şeridi */}
          <div className="px-3 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 overflow-x-auto">
              {[
                { key: 'fit', label: 'Sığdır' },
                { key: 'week', label: 'Hafta' },
                { key: 'month', label: 'Ay' },
                { key: 'quarter', label: 'Çeyrek' },
                { key: 'year', label: 'Yıl' }
              ].map(z => (
                <button
                  key={z.key}
                  type="button"
                  onClick={() => setGanttZoom(z.key)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border whitespace-nowrap transition-colors ${
                    ganttZoom === z.key
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {z.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setGanttLabelWide(prev => !prev)}
              className="text-[10px] font-bold text-gray-600 bg-white border border-gray-200 px-2 py-1 rounded-lg whitespace-nowrap"
            >
              {ganttLabelWide ? 'Dar İsim' : 'Geniş İsim'}
            </button>
          </div>

          {/* Renk Açıklaması */}
          <div className="px-3 py-1.5 border-b border-gray-100 flex items-center gap-3 text-[9px] font-bold text-gray-500 overflow-x-auto">
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="w-2.5 h-2 rounded-sm bg-blue-600" /> Devam/Plan</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="w-2.5 h-2 rounded-sm bg-red-500" /> Kritik/Geciken</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="w-2.5 h-2 rounded-sm bg-emerald-500" /> Tamam</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="w-2.5 h-2 rounded-sm bg-slate-700" /> WBS</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="w-2 h-2 rotate-45 bg-amber-500 inline-block" /> KM Taşı</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="w-0.5 h-2.5 bg-orange-500 inline-block" /> {refDateMode === 'dataDate' ? 'Veri Tarihi' : 'Bugün'}</span>
          </div>

          {!ganttConfig ? (
            <p className="text-xs text-gray-400 text-center py-10 font-medium">Seçili kapsamda tarih bilgisi olan aktivite bulunamadı.</p>
          ) : (
            <div className="flex overflow-hidden">
              {/* Sabit Sol Etiket Sütunu */}
              <div style={{ width: `${labelWidth}px` }} className="flex-shrink-0 border-r border-gray-200 bg-white z-10">
                <div className="h-8 px-2 flex items-center bg-gray-100 border-b border-gray-200 text-[10px] font-extrabold text-gray-600 uppercase">
                  {ganttScope === 'phase' ? 'Ana Faz' : 'Aktivite'}
                </div>
                {visibleTasks.map(task => {
                  const hasKids = hasChildrenSet.has(task.uid);
                  const isCollapsed = Boolean(collapsedNodes[task.uid]);
                  const showExpandBtn = ganttScope === 'all' && task.isSummary && hasKids;
                  return (
                    <div
                      key={`gl_${task.uid}`}
                      onClick={() => setSelectedTask(task)}
                      style={{
                        height: `${rowHeightPx}px`,
                        paddingLeft: `${ganttScope === 'all' ? Math.min(task.level * 6, 18) + 6 : ganttScope === 'subphase' ? (task.level > executiveLevel ? 16 : 6) : 6}px`
                      }}
                      className={`pr-1.5 flex items-center gap-1 border-b border-gray-100 cursor-pointer hover:bg-blue-50/40 ${
                        task.isSummary ? 'bg-slate-50 font-extrabold text-slate-900' : 'text-gray-800 font-semibold'
                      }`}
                    >
                      {showExpandBtn && (
                        <button
                          type="button"
                          onClick={(e) => toggleNode(task.uid, e)}
                          className="p-0.5 text-slate-500 flex-shrink-0"
                        >
                          {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      )}
                      <span
                        style={{ fontSize: `${Math.max(9, Math.round(10.5 * scale))}px` }}
                        className="truncate flex-1"
                      >
                        {task.name}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Kaydırılabilir Sağ Zaman Çizelgesi */}
              <div ref={ganttWrapRef} className="flex-1 overflow-x-auto relative bg-white">
                <div style={{ width: `${ganttConfig.timelineWidth}px` }} className="relative">
                  {/* Zaman Cetveli */}
                  <div className="h-8 relative bg-gray-100 border-b border-gray-200">
                    {ganttConfig.ticks.map(tk => (
                      <div
                        key={tk.key}
                        style={{ left: `${tk.left}px`, width: `${tk.width}px` }}
                        className="absolute top-0 bottom-0 border-l border-gray-300/70 px-1 flex items-center text-[9.5px] font-bold text-gray-600 truncate"
                      >
                        {tk.label}
                      </div>
                    ))}
                  </div>

                  {/* Dikey Referans Çizgisi (Bugün / Veri Tarihi) */}
                  {ganttConfig.refOffsetX !== null && ganttConfig.refOffsetX >= 0 && ganttConfig.refOffsetX <= ganttConfig.timelineWidth && (
                    <div
                      style={{ left: `${ganttConfig.refOffsetX}px` }}
                      className="absolute top-8 bottom-0 w-0.5 bg-orange-500/80 z-20 pointer-events-none"
                    />
                  )}

                  {/* Gantt Satırları */}
                  {visibleTasks.map(task => {
                    const bar = getBarRect(task.start, task.finish, task.isMilestone);
                    const baseBar = (task.baselineStart && task.baselineFinish && !task.isMilestone)
                      ? getBarRect(task.baselineStart, task.baselineFinish, false)
                      : null;
                    const delayed = isTaskDelayed(task, referenceDate);

                    let barColor = 'bg-blue-500';
                    if (task.progress >= 100 || task.status === 'completed') barColor = 'bg-emerald-500';
                    else if (task.isCritical || delayed) barColor = 'bg-red-500';
                    else if (task.isSummary) barColor = 'bg-slate-700';

                    const isPhaseBar = ganttScope === 'phase' || ganttScope === 'subphase';

                    return (
                      <div
                        key={`gb_${task.uid}`}
                        onClick={() => setSelectedTask(task)}
                        style={{ height: `${rowHeightPx}px` }}
                        className={`relative border-b border-gray-100 cursor-pointer hover:bg-blue-50/30 ${
                          task.isSummary ? 'bg-slate-50/60' : ''
                        }`}
                      >
                        {baseBar && !baseBar.isMilestone && (
                          <div
                            style={{ left: `${baseBar.left}px`, width: `${baseBar.width}px` }}
                            className="absolute bottom-1 h-1 bg-gray-300 rounded-full"
                          />
                        )}

                        {bar && bar.isMilestone && (
                          <div
                            style={{ left: `${bar.left - 5}px` }}
                            className={`absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border border-white shadow-sm ${
                              task.progress >= 100 ? 'bg-emerald-600' : 'bg-amber-500'
                            }`}
                          />
                        )}
                        {bar && !bar.isMilestone && (
                          <div
                            style={{ left: `${bar.left}px`, width: `${bar.width}px` }}
                            className={`absolute top-1/2 -translate-y-1/2 rounded-md overflow-hidden shadow-sm ${
                              isPhaseBar
                                ? 'h-4 bg-slate-200 border border-white/60'
                                : task.isSummary
                                  ? 'h-2.5 bg-slate-300'
                                  : 'h-4 bg-gray-200 border border-white/60'
                            }`}
                          >
                            <div
                              className={`h-full ${barColor}`}
                              style={{ width: `${Math.max(task.progress > 0 ? 4 : 100, task.progress)}%`, opacity: task.progress > 0 ? 1 : 0.45 }}
                            />
                            {(!task.isSummary || isPhaseBar) && bar.width >= 42 && (
                              <span className="absolute inset-0 flex items-center px-1.5 text-[8.5px] font-extrabold text-gray-900 drop-shadow-[0_1px_0_rgba(255,255,255,0.75)] truncate">
                                %{task.progress}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Klasik Tablo Görünümü (Zoom / Ölçek kontrollü + sabit ilk sütun)
  const renderTableView = () => {
    const padCls = scale <= 0.85 ? 'px-2 py-1.5' : scale >= 1.15 ? 'px-3.5 py-3' : 'px-2.5 py-2';
    return (
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-gray-100 text-gray-600 font-extrabold uppercase tracking-wider border-b border-gray-200" style={{ fontSize: `${Math.max(8.5, Math.round(9.5 * scale))}px` }}>
                <th className={`sticky left-0 z-20 bg-gray-100 border-r border-gray-200 shadow-[1px_0_0_rgba(0,0,0,0.06)] ${padCls} min-w-[140px]`}>Görev / WBS</th>
                <th className={`${padCls} text-center`}>ID</th>
                <th className={`${padCls} text-center`}>Süre</th>
                <th className={`${padCls} text-center`}>Başlangıç</th>
                <th className={`${padCls} text-center`}>Bitiş</th>
                <th className={`${padCls} text-center min-w-[78px]`}>İlerleme</th>
                <th className={`${padCls} text-center`}>Bolluk</th>
                <th className={`${padCls} text-center`}>Durum</th>
                <th className={`${padCls} text-center`}>Öncül</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visibleTasks.map(task => {
                const hasKids = hasChildrenSet.has(task.uid);
                const isCollapsed = Boolean(collapsedNodes[task.uid]);
                const badge = getTaskBadge(task);
                const predsText = (task.predecessors || []).map(p => `${p.code}${p.type !== 'FS' ? p.type : ''}`).filter(Boolean).join(', ');
                return (
                  <tr
                    key={`tbl_${task.uid}`}
                    onClick={() => setSelectedTask(task)}
                    style={{ fontSize: `${Math.max(9.5, Math.round(11 * scale))}px` }}
                    className={`cursor-pointer hover:bg-blue-50/40 ${
                      task.isSummary ? 'bg-slate-50 font-extrabold text-slate-900' : task.isCritical && task.status !== 'completed' ? 'bg-red-50/20 text-gray-900 font-semibold' : 'text-gray-700 font-medium'
                    }`}
                  >
                    <td
                      className={`sticky left-0 z-10 border-r border-gray-200 shadow-[1px_0_0_rgba(0,0,0,0.04)] max-w-[195px] truncate ${padCls} ${
                        task.isSummary ? 'bg-slate-50' : 'bg-white'
                      }`}
                      style={{ paddingLeft: `${Math.min(task.level * 10, 28) + 8}px` }}
                    >
                      <div className="flex items-center gap-1">
                        {task.isSummary && hasKids && (
                          <button type="button" onClick={(e) => toggleNode(task.uid, e)} className="text-slate-500 flex-shrink-0">
                            {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        <span className="truncate">{task.name}</span>
                      </div>
                    </td>
                    <td className={`${padCls} text-center font-bold text-blue-600`}>{task.code || task.wbs}</td>
                    <td className={`${padCls} text-center`}>{task.isMilestone ? '0g' : `${task.duration}g`}</td>
                    <td className={`${padCls} text-center`}>{formatDateShort(task.start)}</td>
                    <td className={`${padCls} text-center`}>{formatDateShort(task.finish)}</td>
                    <td className={`${padCls}`}>
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                          <div className={`h-full ${task.progress >= 100 ? 'bg-emerald-500' : task.isCritical ? 'bg-red-500' : 'bg-blue-600'}`} style={{ width: `${task.progress}%` }} />
                        </div>
                        <span className="font-bold w-8 text-right">%{task.progress}</span>
                      </div>
                    </td>
                    <td className={`${padCls} text-center font-bold ${task.totalFloatDays !== null && task.totalFloatDays <= 0 ? 'text-red-600' : 'text-gray-500'}`}>
                      {task.isSummary ? '-' : formatFloatDays(task.totalFloatDays)}
                    </td>
                    <td className={`${padCls} text-center`}>
                      <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${badge.cls}`}>{badge.label}</span>
                    </td>
                    <td className={`${padCls} text-center text-blue-600 font-bold max-w-[120px] truncate`}>
                      {predsText || '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // ==========================================
  // ANA İÇERİK (NORMAL VE TAM EKRAN MODU)
  // ==========================================

  const viewerContent = (
    <div className={`${isFullscreen ? 'fixed inset-0 z-[60] bg-gray-50 flex flex-col' : 'pb-28 animate-in fade-in duration-300'}`}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".xer,.xml,.csv,.tsv,.txt,.mpp"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* TAM EKRAN ÜST ŞERİT */}
      {isFullscreen && (
        <div className="bg-gray-900 text-white px-4 py-3 flex items-center justify-between gap-2 shadow-md flex-shrink-0">
          <div className="min-w-0">
            <p className="text-[9px] font-bold text-blue-400 uppercase tracking-widest">
              {scheduleMeta?.format || 'İş Programı'} • Tam Ekran
            </p>
            <h2 className="text-sm font-extrabold truncate">
              {scheduleMeta?.projectName || activeProject?.name || 'İş Programı'}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => stepScale(-1)}
              className="p-2 bg-gray-800 hover:bg-gray-700 rounded-lg border border-gray-700"
              aria-label="Küçült"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-extrabold w-10 text-center">{Math.round(scale * 100)}%</span>
            <button
              type="button"
              onClick={() => stepScale(1)}
              className="p-2 bg-gray-800 hover:bg-gray-700 rounded-lg border border-gray-700"
              aria-label="Büyüt"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="ml-1 px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-extrabold flex items-center gap-1"
            >
              <Minimize2 className="w-4 h-4" /> Çık
            </button>
          </div>
        </div>
      )}

      <div className={`${isFullscreen ? 'flex-1 overflow-y-auto px-3 py-3 space-y-3' : 'px-4 pt-5 space-y-3.5'}`}>
        {/* DOSYA YÖNETİM BAŞLIĞI */}
        {!isFullscreen && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center flex-wrap gap-1.5 mb-1">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                    {scheduleMeta?.format || 'P6 / MS Project'}
                  </span>
                  {isInMemoryOnly && (
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                      Geçici Görünüm
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-extrabold text-gray-900 truncate">
                  {scheduleMeta ? (scheduleMeta.projectName || scheduleMeta.fileName) : 'İş Programı İzleyici'}
                </h3>
                {scheduleMeta?.fileName && (
                  <p className="text-[10px] font-semibold text-gray-400 truncate mt-0.5">
                    {scheduleMeta.fileName}
                    {scheduleMeta.fileSize ? ` • ${formatFileSize(scheduleMeta.fileSize)}` : ''}
                  </p>
                )}
              </div>

              {scheduleMeta && (
                <button
                  type="button"
                  onClick={requestClearSchedule}
                  title="Yüklü dosyayı kaldır"
                  className="p-2 text-red-500 hover:bg-red-50 rounded-xl border border-red-100 transition-colors flex-shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={isImporting}
                onClick={() => fileInputRef.current?.click()}
                className="flex-[2] bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all disabled:opacity-60"
              >
                {isImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {scheduleMeta ? 'Yeni Dosya Çağır' : 'Dosya Çağır (.xer/.xml)'}
              </button>
              {tasks.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="flex-1 bg-gray-900 hover:bg-gray-800 text-white py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 shadow-sm active:scale-95 transition-all"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFullscreen(true)}
                    className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center border border-gray-200 active:scale-95 transition-all"
                    title="Tam Ekran Görüntüle"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* YÜKLENİYOR / BOŞ DURUM */}
        {isLoading && (
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600 mx-auto mb-2" />
            <p className="text-xs font-bold text-gray-500">İş programı yükleniyor...</p>
          </div>
        )}

        {!isLoading && tasks.length === 0 && renderEmptyState()}

        {/* PROGRAM YÜKLÜYSE: ÖZET + KONTROLLER + GÖRÜNÜM */}
        {!isLoading && tasks.length > 0 && (
          <>
            {/* KPI ÖZET KARTI */}
            {!isFullscreen && (
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      Genel İlerleme (Gerçek / Plan)
                    </p>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-3xl font-black text-blue-700">%{stats.overallProgress}</span>
                      <span className="text-xs font-bold text-gray-400">/ %{stats.plannedOverallProgress}</span>
                      {stats.overallProgress - stats.plannedOverallProgress !== 0 && (
                        <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                          stats.overallProgress >= stats.plannedOverallProgress
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}>
                          {stats.overallProgress > stats.plannedOverallProgress ? '+' : ''}
                          {stats.overallProgress - stats.plannedOverallProgress}%
                        </span>
                      )}
                    </div>
                    <div className="relative h-2 bg-gray-100 rounded-full mt-2 overflow-hidden">
                      <div className="absolute inset-y-0 left-0 bg-gray-300 rounded-full" style={{ width: `${stats.plannedOverallProgress}%` }} />
                      <div
                        className={`relative h-full rounded-full ${stats.overallProgress < stats.plannedOverallProgress ? 'bg-red-500' : 'bg-blue-600'}`}
                        style={{ width: `${stats.overallProgress}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-[9px] font-bold text-gray-400 uppercase">Tarih Aralığı</p>
                    <p className="text-[11px] font-extrabold text-gray-800 mt-0.5">{formatDateCompact(scheduleMeta?.projectStart)}</p>
                    <p className="text-[11px] font-extrabold text-gray-800">{formatDateCompact(scheduleMeta?.projectFinish)}</p>
                    {stats.remainingDays !== null && (
                      <p className={`text-[10px] font-extrabold mt-0.5 ${stats.remainingDays < 0 ? 'text-red-600' : 'text-blue-600'}`}>
                        {stats.remainingDays < 0 ? `${Math.abs(stats.remainingDays)}g geçti` : `${stats.remainingDays}g kaldı`}
                      </p>
                    )}
                  </div>
                </div>

                {/* Hızlı Sayaçlar */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`rounded-xl p-2 border text-center transition-colors ${statusFilter === 'all' ? 'bg-gray-900 text-white border-gray-900' : 'bg-gray-50 text-gray-700 border-gray-100'}`}
                  >
                    <p className="text-[14px] font-black">{stats.totalActivities}</p>
                    <p className="text-[9px] font-bold opacity-80">Aktivite</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'critical' ? 'all' : 'critical')}
                    className={`rounded-xl p-2 border text-center transition-colors ${statusFilter === 'critical' ? 'bg-red-600 text-white border-red-600' : 'bg-red-50 text-red-700 border-red-100'}`}
                  >
                    <p className="text-[14px] font-black">{stats.criticalCount}</p>
                    <p className="text-[9px] font-bold">Kritik</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'delayed' ? 'all' : 'delayed')}
                    className={`rounded-xl p-2 border text-center transition-colors ${statusFilter === 'delayed' ? 'bg-amber-600 text-white border-amber-600' : 'bg-amber-50 text-amber-800 border-amber-100'}`}
                  >
                    <p className="text-[14px] font-black">{stats.delayedCount}</p>
                    <p className="text-[9px] font-bold">Geciken</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter(statusFilter === 'completed' ? 'all' : 'completed')}
                    className={`rounded-xl p-2 border text-center transition-colors ${statusFilter === 'completed' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-emerald-50 text-emerald-700 border-emerald-100'}`}
                  >
                    <p className="text-[14px] font-black">{stats.completedCount}</p>
                    <p className="text-[9px] font-bold">Biten</p>
                  </button>
                </div>

                {/* Referans Tarihi Seçici */}
                {scheduleMeta?.dataDate && (
                  <div className="flex items-center justify-between bg-gray-50 rounded-xl px-2.5 py-1.5 border border-gray-100 text-[10px]">
                    <span className="font-bold text-gray-500 flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5 text-orange-500" /> Takip Referansı:
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setRefDateMode('dataDate')}
                        className={`px-2 py-0.5 rounded-md font-bold ${refDateMode === 'dataDate' ? 'bg-orange-500 text-white' : 'text-gray-600 hover:bg-gray-200'}`}
                      >
                        Veri Tarihi ({formatDateShort(scheduleMeta.dataDate)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefDateMode('today')}
                        className={`px-2 py-0.5 rounded-md font-bold ${refDateMode === 'today' ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-200'}`}
                      >
                        Bugün
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* GÖRÜNÜM MODU + EKRAN ÖLÇEĞİ (ZOOM) + FİLTRE ÇUBUĞU */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <div className="flex flex-1 bg-gray-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all ${viewMode === 'cards' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}
                  >
                    <List className="w-3.5 h-3.5" /> Kart
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('gantt')}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all ${viewMode === 'gantt' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}
                  >
                    <BarChart2 className="w-3.5 h-3.5" /> Gantt
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all ${viewMode === 'table' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500'}`}
                  >
                    <Table2 className="w-3.5 h-3.5" /> Tablo
                  </button>
                </div>

                {/* Mobil İçerik Boyutu Ayarı */}
                <div className="flex items-center bg-gray-100 rounded-xl p-1 border border-gray-200/70">
                  <button
                    type="button"
                    onClick={() => stepScale(-1)}
                    className="p-1.5 rounded-lg text-gray-600 hover:bg-white transition-colors"
                    aria-label="İçeriği küçült"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[10px] font-extrabold text-gray-700 w-9 text-center">
                    {Math.round(scale * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => stepScale(1)}
                    className="p-1.5 rounded-lg text-gray-600 hover:bg-white transition-colors"
                    aria-label="İçeriği büyüt"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Arama + Filtre Aç/Kapat */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Aktivite, ID, WBS veya kaynak ara..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-8 pr-7 py-2 text-xs font-semibold text-gray-800 focus:outline-none focus:border-blue-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowFiltersPanel(prev => !prev)}
                  className={`p-2 rounded-xl border transition-colors flex items-center gap-1 text-[11px] font-bold ${
                    showFiltersPanel || statusFilter !== 'all'
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-gray-50 text-gray-600 border-gray-200'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Gelişmiş Filtre Çipleri */}
              {showFiltersPanel && (
                <div className="pt-1.5 border-t border-gray-100 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: 'all', label: 'Tümü' },
                      { key: 'critical', label: `Kritik (${stats.criticalCount})` },
                      { key: 'delayed', label: `Geciken (${stats.delayedCount})` },
                      { key: 'active', label: `Devam (${stats.activeCount})` },
                      { key: 'lookahead', label: `Yaklaşan ${lookaheadDays}G (${stats.lookaheadCount})` },
                      { key: 'not_started', label: `Başlamadı (${stats.notStartedCount})` },
                      { key: 'completed', label: `Tamamlandı (${stats.completedCount})` },
                      { key: 'milestone', label: `KM Taşı (${stats.milestoneCount})` }
                    ].map(f => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setStatusFilter(f.key)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border transition-colors ${
                          statusFilter === f.key
                            ? 'bg-gray-900 text-white border-gray-900'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {statusFilter === 'lookahead' && (
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-600">
                      <span>Bakış penceresi:</span>
                      {[7, 14, 30].map(d => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setLookaheadDays(d)}
                          className={`px-2 py-0.5 rounded-md border ${lookaheadDays === d ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-200'}`}
                        >
                          {d} gün
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSummaryRows(prev => !prev)}
                      className="text-[10px] font-bold text-gray-600 flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-50 border border-gray-200"
                    >
                      {showSummaryRows ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      {showSummaryRows ? 'WBS Başlıkları Açık' : 'Sadece Aktiviteler'}
                    </button>
                    <div className="flex gap-1">
                      <button type="button" onClick={expandAll} className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded-lg">
                        Tümünü Aç
                      </button>
                      <button type="button" onClick={collapseToTop} className="text-[10px] font-bold text-gray-600 bg-gray-100 px-2 py-1 rounded-lg">
                        Daralt
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* SONUÇ SAYISI & GÖRÜNÜM */}
            <div className="flex items-center justify-between px-1 text-[10px] font-bold text-gray-500">
              <span>{activeRows.length} satır görüntüleniyor</span>
              {(statusFilter !== 'all' || searchQuery || selectedPhaseUid || ganttScope !== 'all') ? (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setSearchQuery('');
                    setSelectedPhaseUid(null);
                    setGanttScope('all');
                  }}
                  className="text-blue-600 hover:underline flex items-center gap-0.5"
                >
                  <RefreshCw className="w-3 h-3" /> Filtreyi temizle
                </button>
              ) : (
                <span className="flex items-center gap-1 text-gray-400">
                  <Info className="w-3 h-3" /> Detay için satıra dokunun
                </span>
              )}
            </div>

            {activeRows.length === 0 ? (
              <div className="space-y-3">
                {viewMode === 'gantt' && renderGanttSummaryPanel()}
                <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-8 text-center">
                  <Search className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-xs font-bold text-gray-600">Seçili kritere uyan aktivite bulunamadı.</p>
                </div>
              </div>
            ) : (
              <>
                {viewMode === 'cards' && renderCardView()}
                {viewMode === 'gantt' && renderGanttView()}
                {viewMode === 'table' && renderTableView()}

                {activeRows.length > visibleLimit && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit(prev => prev + 150)}
                      className="flex-1 py-2.5 bg-white border border-gray-300 rounded-xl text-xs font-extrabold text-gray-700 hover:bg-gray-50"
                    >
                      +150 satır daha göster ({activeRows.length - visibleLimit} kaldı)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleLimit(activeRows.length)}
                      className="px-3 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-bold"
                    >
                      Tümü
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* TOAST BİLDİRİMİ */}
      {toast.message && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2.5rem)] max-w-sm animate-in slide-in-from-top-3 duration-200">
          <div className={`px-4 py-2.5 rounded-2xl shadow-2xl text-xs font-bold flex items-center gap-2 border ${
            toast.type === 'error'
              ? 'bg-red-900 text-red-50 border-red-700'
              : toast.type === 'warning'
                ? 'bg-amber-900 text-amber-50 border-amber-700'
                : toast.type === 'info'
                  ? 'bg-gray-900 text-gray-100 border-gray-700'
                  : 'bg-emerald-900 text-emerald-50 border-emerald-700'
          }`}>
            {toast.type === 'success'
              ? <CheckCircle2 className="w-4 h-4 text-emerald-300 flex-shrink-0" />
              : <AlertTriangle className="w-4 h-4 text-amber-300 flex-shrink-0" />}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button type="button" onClick={() => setToast({ message: '', type: 'success' })}>
              <X className="w-3.5 h-3.5 opacity-75" />
            </button>
          </div>
        </div>
      )}

      {/* AKTİVİTE DETAY PENCERESİ (BOTTOM SHEET) */}
      {selectedTask && (
        <div
          onClick={() => setSelectedTask(null)}
          className="fixed inset-0 bg-gray-900/75 backdrop-blur-sm z-[80] flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-gray-200 flex items-start justify-between gap-3 bg-gray-50">
              <div className="min-w-0">
                <div className="flex items-center flex-wrap gap-1.5 mb-1">
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-gray-900 text-white">
                    {selectedTask.isSummary ? 'WBS ÖZET' : selectedTask.isMilestone ? 'KİLOMETRE TAŞI' : 'AKTİVİTE'}
                  </span>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    {selectedTask.code || selectedTask.wbs}
                  </span>
                  {selectedTask.isCritical && selectedTask.status !== 'completed' && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-red-600 text-white">
                      Kritik Yol
                    </span>
                  )}
                </div>
                <h3 className="text-base font-extrabold text-gray-900 leading-snug">{selectedTask.name}</h3>
                {selectedTask.wbs && (
                  <p className="text-[10px] font-bold text-gray-400 mt-0.5 flex items-center gap-1">
                    <Layers className="w-3 h-3" /> WBS: {selectedTask.wbs}
                    {selectedTask.wbsCode && selectedTask.wbsCode !== selectedTask.wbs ? ` (${selectedTask.wbsCode})` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="p-2 bg-white border border-gray-200 rounded-xl text-gray-500 hover:bg-gray-100 flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="bg-gray-50 border border-gray-200 rounded-2xl p-3.5 space-y-2">
                <div className="flex justify-between items-center text-xs font-extrabold">
                  <span className="text-gray-600">Gerçekleşen İlerleme</span>
                  <span className={selectedTask.progress >= 100 ? 'text-emerald-600' : 'text-blue-700'}>
                    %{selectedTask.progress}
                  </span>
                </div>
                <div className="relative h-2.5 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${selectedTask.progress >= 100 ? 'bg-emerald-500' : selectedTask.isCritical ? 'bg-red-500' : 'bg-blue-600'}`}
                    style={{ width: `${selectedTask.progress}%` }}
                  />
                </div>
                {(() => {
                  const exp = computeExpectedProgress(selectedTask, referenceDate);
                  if (exp === null) return null;
                  const diff = selectedTask.progress - exp;
                  return (
                    <div className="flex justify-between items-center text-[10px] font-bold pt-0.5">
                      <span className="text-gray-500">Planlanan ({formatDateShort(referenceDate)}): %{exp}</span>
                      <span className={diff >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                        Sapma: {diff > 0 ? '+' : ''}{diff}%
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-white border border-gray-200 rounded-xl p-2.5">
                  <p className="text-[9px] font-bold text-gray-400 uppercase">Başlangıç</p>
                  <p className="text-xs font-extrabold text-gray-900 mt-0.5">{formatDateLong(selectedTask.start)}</p>
                </div>
                <div className="bg-white border border-gray-200 rounded-xl p-2.5">
                  <p className="text-[9px] font-bold text-gray-400 uppercase">Bitiş</p>
                  <p className={`text-xs font-extrabold mt-0.5 ${isTaskDelayed(selectedTask, referenceDate) ? 'text-red-600' : 'text-gray-900'}`}>
                    {formatDateLong(selectedTask.finish)}
                  </p>
                </div>
                {(selectedTask.actualStart || selectedTask.actualFinish) && (
                  <>
                    <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-2.5">
                      <p className="text-[9px] font-bold text-emerald-700 uppercase">Fiili Başlangıç</p>
                      <p className="text-xs font-extrabold text-emerald-900 mt-0.5">{formatDateShort(selectedTask.actualStart)}</p>
                    </div>
                    <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-2.5">
                      <p className="text-[9px] font-bold text-emerald-700 uppercase">Fiili Bitiş</p>
                      <p className="text-xs font-extrabold text-emerald-900 mt-0.5">{formatDateShort(selectedTask.actualFinish)}</p>
                    </div>
                  </>
                )}
                {(selectedTask.baselineStart || selectedTask.baselineFinish) && (
                  <>
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-2.5">
                      <p className="text-[9px] font-bold text-gray-500 uppercase flex items-center gap-1"><Target className="w-2.5 h-2.5" /> Hedef Başlangıç</p>
                      <p className="text-xs font-bold text-gray-700 mt-0.5">{formatDateShort(selectedTask.baselineStart)}</p>
                    </div>
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-2.5">
                      <p className="text-[9px] font-bold text-gray-500 uppercase flex items-center gap-1"><Target className="w-2.5 h-2.5" /> Hedef Bitiş</p>
                      <p className="text-xs font-bold text-gray-700 mt-0.5">{formatDateShort(selectedTask.baselineFinish)}</p>
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="bg-white border border-gray-200 rounded-xl p-2.5 text-center">
                  <p className="text-[9px] font-bold text-gray-400 uppercase">Süre</p>
                  <p className="text-xs font-black text-gray-900 mt-0.5">{selectedTask.isMilestone ? '0 g' : `${selectedTask.duration} g`}</p>
                </div>
                <div className="bg-white border border-gray-200 rounded-xl p-2.5 text-center">
                  <p className="text-[9px] font-bold text-gray-400 uppercase">Kalan</p>
                  <p className="text-xs font-black text-gray-900 mt-0.5">{selectedTask.isMilestone ? '0 g' : `${selectedTask.remainingDuration} g`}</p>
                </div>
                <div className={`border rounded-xl p-2.5 text-center ${
                  selectedTask.totalFloatDays !== null && selectedTask.totalFloatDays <= 0
                    ? 'bg-red-50 border-red-200'
                    : 'bg-white border-gray-200'
                }`}>
                  <p className="text-[9px] font-bold text-gray-400 uppercase">Toplam Bolluk</p>
                  <p className={`text-xs font-black mt-0.5 ${
                    selectedTask.totalFloatDays !== null && selectedTask.totalFloatDays <= 0 ? 'text-red-700' : 'text-gray-900'
                  }`}>
                    {formatFloatDays(selectedTask.totalFloatDays)}
                  </p>
                </div>
              </div>

              {selectedTask.resources && selectedTask.resources.length > 0 && (
                <div>
                  <p className="text-[10px] font-extrabold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> Atanan Kaynaklar
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTask.resources.map((r, i) => (
                      <span key={i} className="text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-lg">
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedTask.predecessors && selectedTask.predecessors.length > 0 && (
                <div>
                  <p className="text-[10px] font-extrabold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                    <LinkIcon className="w-3.5 h-3.5" /> Öncül Bağlantılar ({selectedTask.predecessors.length})
                  </p>
                  <div className="space-y-1.5">
                    {selectedTask.predecessors.map((rel, i) => {
                      const target = rel.uid ? taskByUid[rel.uid] : null;
                      return (
                        <button
                          key={i}
                          type="button"
                          disabled={!target}
                          onClick={() => target && setSelectedTask(target)}
                          className="w-full flex items-center justify-between gap-2 bg-gray-50 hover:bg-blue-50 border border-gray-200 rounded-xl px-3 py-2 text-left transition-colors disabled:opacity-80"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold text-blue-700">
                              {rel.code || '-'}
                              <span className="ml-1.5 text-[9px] font-bold bg-white border border-gray-200 text-gray-600 px-1.5 py-0.5 rounded">
                                {rel.type}{rel.lag ? (rel.lag > 0 ? `+${rel.lag}g` : `${rel.lag}g`) : ''}
                              </span>
                            </p>
                            {rel.name && <p className="text-[11px] font-semibold text-gray-700 truncate mt-0.5">{rel.name}</p>}
                          </div>
                          {target && <ArrowRight className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedTask.successors && selectedTask.successors.length > 0 && (
                <div>
                  <p className="text-[10px] font-extrabold text-gray-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                    <ArrowRight className="w-3.5 h-3.5" /> Ardıl Bağlantılar ({selectedTask.successors.length})
                  </p>
                  <div className="space-y-1.5">
                    {selectedTask.successors.map((rel, i) => {
                      const target = rel.uid ? taskByUid[rel.uid] : null;
                      return (
                        <button
                          key={i}
                          type="button"
                          disabled={!target}
                          onClick={() => target && setSelectedTask(target)}
                          className="w-full flex items-center justify-between gap-2 bg-gray-50 hover:bg-blue-50 border border-gray-200 rounded-xl px-3 py-2 text-left transition-colors disabled:opacity-80"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold text-emerald-700">
                              {rel.code || '-'}
                              <span className="ml-1.5 text-[9px] font-bold bg-white border border-gray-200 text-gray-600 px-1.5 py-0.5 rounded">
                                {rel.type}{rel.lag ? (rel.lag > 0 ? `+${rel.lag}g` : `${rel.lag}g`) : ''}
                              </span>
                            </p>
                            {rel.name && <p className="text-[11px] font-semibold text-gray-700 truncate mt-0.5">{rel.name}</p>}
                          </div>
                          {target && <ArrowRight className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ÖZEL ONAY MODALI */}
      {confirmModal && (
        <div className="fixed inset-0 bg-gray-900/75 backdrop-blur-sm z-[85] flex items-center justify-center p-5 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-xs p-6 shadow-2xl border border-gray-100">
            <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6 text-red-600" />
            </div>
            <h3 className="text-lg font-extrabold text-gray-900 mb-2">{confirmModal.title}</h3>
            <p className="text-sm text-gray-600 font-medium leading-relaxed mb-6">{confirmModal.message}</p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="flex-1 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold"
              >
                {confirmModal.cancelLabel}
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold shadow-md"
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return viewerContent;
}