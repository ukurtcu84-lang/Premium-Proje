```react
import React, { useState, useEffect, useRef } from 'react';

type TabType = 'portfolio' | 'report' | 'timesheet';
type PortfolioFilterType = 'all' | 'active' | 'completed';

interface Project {
  id: string;
  name: string;
  location: string;
  status: 'active' | 'completed';
  progress: number;
  dateRange: string;
}

interface Worker {
  id: string;
  name: string;
  role: string;
  company: string;
  team: string;
}

interface AttendanceRecord {
  status: 0 | 0.5 | 1;
  overtime: number;
}

interface DailyReport {
  weather: string;
  tempDay: string;
  tempNight: string;
  done: string;
  planned: string;
  notes: string;
}

interface AppState {
  activeTab: TabType;
  portfolioFilter: PortfolioFilterType;
  activeProjectId: string | null;
  projects: Project[];
  companies: string[];
  teams: string[];
  workers: Worker[];
  attendance: Record<string, Record<string, AttendanceRecord>>;
  reports: Record<string, DailyReport>;
}

const STORAGE_KEY = 'pmpp_ukurtcu_v4';

function getTodayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

const DEFAULT_STATE: AppState = {
  activeTab: 'portfolio',
  portfolioFilter: 'all',
  activeProjectId: 'proj-1',
  projects: [
    {
      id: 'proj-1',
      name: 'Çankaya Vadi Konutları 2. Etap',
      location: 'Çankaya / Ankara',
      status: 'active',
      progress: 68,
      dateRange: 'Eylül 2025 - Devam Ediyor',
    },
    {
      id: 'proj-2',
      name: 'Ostim Endüstriyel Depo & Çelik Konstrüksiyon',
      location: 'Yenimahalle / Ankara',
      status: 'active',
      progress: 42,
      dateRange: 'Ocak 2026 - Devam Ediyor',
    },
    {
      id: 'proj-3',
      name: 'Gölbaşı Villa & İstinat Duvarı İşi (Eski İş)',
      location: 'Gölbaşı / Ankara',
      status: 'completed',
      progress: 100,
      dateRange: 'Mart 2024 - Kasım 2024',
    },
    {
      id: 'proj-4',
      name: 'Eryaman Ticari Plaza Kaba İnşaatı (Eski İş)',
      location: 'Etimesgut / Ankara',
      status: 'completed',
      progress: 100,
      dateRange: 'Haziran 2023 - Şubat 2024',
    },
  ],
  companies: [
    'Ukurtcu İnşaat (Ana Yüklenici)',
    'Kuzey Kalıp & Demir Taşeron',
    'MekanikPro Tesisat Ltd.',
    'Anadolu Elektrik Sistemleri',
  ],
  teams: [
    'Kalıpçı Ekibi',
    'Demirci Ekibi',
    'Beton & Saha Ekibi',
    'Mekanik / Elektrik Ekibi',
    'Teknik Ofis & Yönetim',
  ],
  workers: [
    {
      id: 'w-1',
      name: 'Mehmet Kaya',
      role: 'Kalıpçı Kalfası',
      company: 'Kuzey Kalıp & Demir Taşeron',
      team: 'Kalıpçı Ekibi',
    },
    {
      id: 'w-2',
      name: 'Hasan Demir',
      role: 'Demirci Ustası',
      company: 'Kuzey Kalıp & Demir Taşeron',
      team: 'Demirci Ekibi',
    },
    {
      id: 'w-3',
      name: 'Ali Öztürk',
      role: 'Saha Mühendisi',
      company: 'Ukurtcu İnşaat (Ana Yüklenici)',
      team: 'Teknik Ofis & Yönetim',
    },
    {
      id: 'w-4',
      name: 'Mustafa Şahin',
      role: 'Saha Operatörü',
      company: 'Ukurtcu İnşaat (Ana Yüklenici)',
      team: 'Beton & Saha Ekibi',
    },
    {
      id: 'w-5',
      name: 'Emre Yıldız',
      role: 'Mekanik Ustası',
      company: 'MekanikPro Tesisat Ltd.',
      team: 'Mekanik / Elektrik Ekibi',
    },
  ],
  attendance: {},
  reports: {},
};

interface SwipeableProjectCardProps {
  project: Project;
  isSelected: boolean;
  isOpen: boolean;
  onOpenChange: (id: string | null) => void;
  onSelect: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onRequestDelete: (project: Project) => void;
}

/**
 * Sağa veya sola kaydırıldığında çöp kutusu açılan proje kartı bileşeni
 */
const SwipeableProjectCard: React.FC<SwipeableProjectCardProps> = ({
  project,
  isSelected,
  isOpen,
  onOpenChange,
  onSelect,
  onToggleStatus,
  onRequestDelete,
}) => {
  const [offsetX, setOffsetX] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const startXRef = useRef<number>(0);
  const startYRef = useRef<number>(0);
  const baseOffsetRef = useRef<number>(0);
  const isHorizontalRef = useRef<boolean | null>(null);
  const movedRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen && !isDragging) {
      setOffsetX(0);
    }
  }, [isOpen, isDragging]);

  const handleDragStart = (clientX: number, clientY: number) => {
    startXRef.current = clientX;
    startYRef.current = clientY;
    baseOffsetRef.current = offsetX;
    isHorizontalRef.current = null;
    movedRef.current = 0;
    setIsDragging(true);
  };

  const handleDragMove = (clientX: number, clientY: number) => {
    if (!isDragging) return;
    const dx = clientX - startXRef.current;
    const dy = clientY - startYRef.current;
    movedRef.current = Math.max(movedRef.current, Math.abs(dx));

    if (isHorizontalRef.current === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      isHorizontalRef.current = Math.abs(dx) > Math.abs(dy);
    }

    if (isHorizontalRef.current) {
      const clamped = Math.max(-155, Math.min(155, baseOffsetRef.current + dx));
      setOffsetX(clamped);
    }
  };

  const handleDragEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);

    // Kaydırma yapılmadan tıklandıysa: açıksa kapat, kapalıysa projeyi seç
    if (movedRef.current < 8) {
      if (baseOffsetRef.current !== 0) {
        setOffsetX(0);
        onOpenChange(null);
      } else {
        onSelect(project.id);
      }
      return;
    }

    // Tam kaydırmada doğrudan silme onayını aç
    if (Math.abs(offsetX) >= 135) {
      setOffsetX(0);
      onOpenChange(null);
      onRequestDelete(project);
      return;
    }

    // Yarı kaydırmada çöp kutusu butonunu açık tut
    if (offsetX <= -45) {
      setOffsetX(-88);
      onOpenChange(project.id);
    } else if (offsetX >= 45) {
      setOffsetX(88);
      onOpenChange(project.id);
    } else {
      setOffsetX(0);
      if (isOpen) onOpenChange(null);
    }
  };

  const isCompleted = project.status === 'completed';

  return (
    <div className="relative overflow-hidden rounded-2xl select-none">
      {/* Sağa veya sola çekince açılan kırmızı çöp kutusu katmanı */}
      <div className="absolute inset-0 bg-gradient-to-r from-red-600 via-red-700 to-red-600 flex items-center justify-between px-5 rounded-2xl">
        <button
          type="button"
          onClick={() => onRequestDelete(project)}
          className="flex flex-col items-center justify-center text-white active:scale-90 transition p-2"
          title="Projeyi Sil"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
          <span className="text-[10px] font-bold mt-0.5 uppercase">Sil</span>
        </button>

        <button
          type="button"
          onClick={() => onRequestDelete(project)}
          className="flex flex-col items-center justify-center text-white active:scale-90 transition p-2"
          title="Projeyi Sil"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
          <span className="text-[10px] font-bold mt-0.5 uppercase">Sil</span>
        </button>
      </div>

      {/* Ön yüz proje kartı */}
      <div
        onTouchStart={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          handleDragStart(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchMove={(e) => handleDragMove(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchEnd={handleDragEnd}
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          handleDragStart(e.clientX, e.clientY);
        }}
        onMouseMove={(e) => handleDragMove(e.clientX, e.clientY)}
        onMouseUp={handleDragEnd}
        onMouseLeave={() => {
          if (isDragging) handleDragEnd();
        }}
        style={{
          transform: 'translateX(' + offsetX + 'px)',
          transition: isDragging ? 'none' : 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
          touchAction: 'pan-y',
        }}
        className={
          'relative z-10 bg-gray-800 border ' +
          (isSelected ? 'border-blue-500 ring-1 ring-blue-500/40' : 'border-gray-700/80') +
          ' rounded-2xl p-4 cursor-grab active:cursor-grabbing'
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {isCompleted ? (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-gray-700 text-gray-300 border border-gray-600">
                  Eski İş / Tamamlandı
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Devam Ediyor
                </span>
              )}
              {isSelected && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  ✓ Seçili Şantiye
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-bold text-white truncate">{project.name}</h3>
            <p className="text-xs text-gray-400 truncate">
              {project.location} • {project.dateRange}
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleStatus(project.id);
            }}
            className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-gray-900/90 hover:bg-gray-700 text-gray-300 border border-gray-700 flex-shrink-0 transition"
          >
            {isCompleted ? 'Aktifleştir' : 'Tamamla'}
          </button>
        </div>

        <div className="mt-3 pt-3 border-t border-gray-700/60 flex items-center justify-between gap-4">
          <div className="flex-1">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-gray-400">Fiziki İlerleme</span>
              <span className="font-bold text-gray-200">%{project.progress}</span>
            </div>
            <div className="w-full h-1.5 bg-gray-900 rounded-full overflow-hidden">
              <div
                className={'h-full ' + (isCompleted ? 'bg-gray-500' : 'bg-blue-500') + ' rounded-full'}
                style={{ width: project.progress + '%' }}
              />
            </div>
          </div>
          <span className="text-[10px] text-gray-400 flex-shrink-0">⇄ Silmek için kaydır</span>
        </div>
      </div>
    </div>
  );
};

export function App() {
  const [state, setState] = useState<AppState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...DEFAULT_STATE, ...JSON.parse(saved) };
    } catch {
      // Varsayılan verilerle devam et
    }
    return DEFAULT_STATE;
  });

  const [reportDate, setReportDate] = useState<string>(getTodayISO());
  const [tsDate, setTsDate] = useState<string>(getTodayISO());
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string>('ALL');
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('ALL');

  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [lastDeleted, setLastDeleted] = useState<{ project: Project; index: number } | null>(null);

  const [showProjectModal, setShowProjectModal] = useState<boolean>(false);
  const [newProjName, setNewProjName] = useState<string>('');
  const [newProjLoc, setNewProjLoc] = useState<string>('');
  const [newProjStatus, setNewProjStatus] = useState<'active' | 'completed'>('active');

  const [showWorkerModal, setShowWorkerModal] = useState<boolean>(false);
  const [newWorkerName, setNewWorkerName] = useState<string>('');
  const [newWorkerRole, setNewWorkerRole] = useState<string>('');
  const [newWorkerCompany, setNewWorkerCompany] = useState<string>(DEFAULT_STATE.companies[0]);
  const [newWorkerTeam, setNewWorkerTeam] = useState<string>(DEFAULT_STATE.teams[0]);

  const [categoryModalType, setCategoryModalType] = useState<'company' | 'team' | null>(null);
  const [newCategoryName, setNewCategoryName] = useState<string>('');

  const [toast, setToast] = useState<{ message: string; canUndo: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Depolama doluysa sessizce geç
    }
  }, [state]);

  const showToast = (message: string, canUndo = false) => {
    setToast({ message, canUndo });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), canUndo ? 4500 : 2400);
  };

  const activeProject = state.projects.find((p) => p.id === state.activeProjectId) || null;

  const handleAddProject = () => {
    if (!newProjName.trim()) {
      showToast('Lütfen proje adını girin');
      return;
    }
    const created: Project = {
      id: 'proj-' + Date.now(),
      name: newProjName.trim(),
      location: newProjLoc.trim() || 'Belirtilmedi',
      status: newProjStatus,
      progress: newProjStatus === 'completed' ? 100 : 10,
      dateRange: newProjStatus === 'completed' ? 'Tamamlandı' : 'Yeni Başladı',
    };
    setState((prev) => ({
      ...prev,
      projects: [created, ...prev.projects],
      activeProjectId: newProjStatus === 'active' ? created.id : prev.activeProjectId,
    }));
    setNewProjName('');
    setNewProjLoc('');
    setShowProjectModal(false);
    showToast('Yeni proje eklendi');
  };

  const handleToggleProjectStatus = (id: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== id) return p;
        const nextStatus = p.status === 'active' ? 'completed' : 'active';
        return { ...p, status: nextStatus, progress: nextStatus === 'completed' ? 100 : p.progress };
      }),
    }));
    showToast('Proje durumu güncellendi');
  };

  const handleConfirmDeleteProject = () => {
    if (!projectToDelete) return;
    const idx = state.projects.findIndex((p) => p.id === projectToDelete.id);
    if (idx !== -1) {
      setLastDeleted({ project: projectToDelete, index: idx });
      const remaining = state.projects.filter((p) => p.id !== projectToDelete.id);
      setState((prev) => ({
        ...prev,
        projects: remaining,
        activeProjectId:
          prev.activeProjectId === projectToDelete.id ? remaining[0]?.id || null : prev.activeProjectId,
      }));
      showToast('Proje silindi', true);
    }
    setProjectToDelete(null);
    setOpenSwipeId(null);
  };

  const handleUndoDelete = () => {
    if (!lastDeleted) return;
    setState((prev) => {
      const nextProjects = [...prev.projects];
      nextProjects.splice(lastDeleted.index, 0, lastDeleted.project);
      return {
        ...prev,
        projects: nextProjects,
        activeProjectId: prev.activeProjectId || lastDeleted.project.id,
      };
    });
    setLastDeleted(null);
    showToast('Proje geri yüklendi');
  };

  const filteredProjects = state.projects.filter((p) => {
    if (state.portfolioFilter === 'active') return p.status === 'active';
    if (state.portfolioFilter === 'completed') return p.status === 'completed';
    return true;
  });

  // Günlük Rapor & Eksi Sıcaklık
  const reportKey = (state.activeProjectId || 'default') + '_' + reportDate;
  const currentReport: DailyReport = state.reports[reportKey] || {
    weather: '🥶 Ayaz / Don',
    tempDay: '-2',
    tempNight: '-8',
    done: '',
    planned: '',
    notes: '',
  };

  const updateReportField = (field: keyof DailyReport, value: string) => {
    setState((prev) => ({
      ...prev,
      reports: {
        ...prev.reports,
        [reportKey]: { ...currentReport, [field]: value },
      },
    }));
  };

  const sanitizeTemperatureInput = (raw: string): string => {
    let cleaned = raw.replace(/,/g, '.').replace(/[^0-9.-]/g, '');
    const startsWithMinus = cleaned.startsWith('-');
    cleaned = cleaned.replace(/-/g, '');
    const parts = cleaned.split('.');
    if (parts.length > 2) cleaned = parts[0] + '.' + parts.slice(1).join('');
    return (startsWithMinus ? '-' : '') + cleaned;
  };

  const toggleTemperatureSign = (field: 'tempDay' | 'tempNight') => {
    const val = currentReport[field].trim();
    updateReportField(field, val.startsWith('-') ? val.substring(1) : '-' + val);
  };

  const stepTemperature = (field: 'tempDay' | 'tempNight', delta: number) => {
    const parsed = parseFloat(currentReport[field]);
    const base = Number.isNaN(parsed) ? 0 : parsed;
    updateReportField(field, String(Math.round((base + delta) * 10) / 10));
  };

  const dayTempNum = parseFloat(currentReport.tempDay);
  const nightTempNum = parseFloat(currentReport.tempNight);
  const hasSubZeroRisk =
    (!Number.isNaN(dayTempNum) && dayTempNum < 0) || (!Number.isNaN(nightTempNum) && nightTempNum < 0);

  const handleCopyReport = () => {
    const text = [
      '📋 GÜNLÜK SAHA RAPORU',
      '🏗️ Proje: ' + (activeProject ? activeProject.name : 'Şantiye Raporu'),
      '📅 Tarih: ' + reportDate,
      '🌡️ Hava / Sıcaklık: ' +
        currentReport.weather +
        ' | Gündüz: ' +
        (currentReport.tempDay || '-') +
        '°C / Gece: ' +
        (currentReport.tempNight || '-') +
        '°C',
      '',
      '✅ Yapılan İmalatlar:',
      currentReport.done || 'Belirtilmedi',
      '',
      '📌 Planlanan İşler:',
      currentReport.planned || 'Belirtilmedi',
      currentReport.notes ? '\n⚠️ Notlar: ' + currentReport.notes : '',
    ]
      .filter(Boolean)
      .join('\n');

    const textArea = document.createElement('textarea');
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      showToast('Rapor panoya kopyalandı');
    } catch {
      showToast('Kopyalama başarısız');
    }
    document.body.removeChild(textArea);
  };

  // Puantaj (Firma ve Ekip Ayrı Seçenekler)
  const dayAttendance = state.attendance[tsDate] || {};

  const filteredWorkers = state.workers.filter((w) => {
    const matchCompany = selectedCompanyFilter === 'ALL' || w.company === selectedCompanyFilter;
    const matchTeam = selectedTeamFilter === 'ALL' || w.team === selectedTeamFilter;
    return matchCompany && matchTeam;
  });

  const totalManDays = filteredWorkers.reduce((acc, w) => acc + (dayAttendance[w.id]?.status ?? 1), 0);
  const totalOvertime = filteredWorkers.reduce((acc, w) => acc + (dayAttendance[w.id]?.overtime ?? 0), 0);

  const handleSetAttendance = (workerId: string, status: 0 | 0.5 | 1) => {
    const prevRec = dayAttendance[workerId] || { status: 1, overtime: 0 };
    setState((prev) => ({
      ...prev,
      attendance: {
        ...prev.attendance,
        [tsDate]: { ...dayAttendance, [workerId]: { ...prevRec, status } },
      },
    }));
  };

  const handleChangeOvertime = (workerId: string, delta: number) => {
    const prevRec = dayAttendance[workerId] || { status: 1, overtime: 0 };
    const nextOt = Math.max(0, Math.min(16, prevRec.overtime + delta));
    setState((prev) => ({
      ...prev,
      attendance: {
        ...prev.attendance,
        [tsDate]: { ...dayAttendance, [workerId]: { ...prevRec, overtime: nextOt } },
      },
    }));
  };

  const handleUpdateWorkerAffiliation = (workerId: string, field: 'company' | 'team', value: string) => {
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) => (w.id === workerId ? { ...w, [field]: value } : w)),
    }));
    showToast(field === 'company' ? 'Firma güncellendi' : 'Ekip güncellendi');
  };

  const handleMarkAllFilteredPresent = () => {
    const updatedDay = { ...dayAttendance };
    filteredWorkers.forEach((w) => {
      const prevRec = updatedDay[w.id] || { overtime: 0 };
      updatedDay[w.id] = { ...prevRec, status: 1 };
    });
    setState((prev) => ({
      ...prev,
      attendance: { ...prev.attendance, [tsDate]: updatedDay },
    }));
    showToast('Filtrelenen personel tam gün işaretlendi');
  };

  const handleAddWorker = () => {
    if (!newWorkerName.trim()) {
      showToast('Lütfen personel adını girin');
      return;
    }
    const created: Worker = {
      id: 'w-' + Date.now(),
      name: newWorkerName.trim(),
      role: newWorkerRole.trim() || 'Saha Personeli',
      company: newWorkerCompany || state.companies[0],
      team: newWorkerTeam || state.teams[0],
    };
    setState((prev) => ({ ...prev, workers: [created, ...prev.workers] }));
    setNewWorkerName('');
    setNewWorkerRole('');
    setShowWorkerModal(false);
    showToast('Personel eklendi');
  };

  const handleSaveCategory = () => {
    const val = newCategoryName.trim();
    if (!val) {
      showToast('Lütfen bir isim girin');
      return;
    }
    if (categoryModalType === 'company') {
      if (!state.companies.includes(val)) {
        setState((prev) => ({ ...prev, companies: [...prev.companies, val] }));
      }
      setSelectedCompanyFilter(val);
      showToast('Yeni firma eklendi');
    } else if (categoryModalType === 'team') {
      if (!state.teams.includes(val)) {
        setState((prev) => ({ ...prev, teams: [...prev.teams, val] }));
      }
      setSelectedTeamFilter(val);
      showToast('Yeni ekip eklendi');
    }
    setNewCategoryName('');
    setCategoryModalType(null);
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 antialiased overflow-x-hidden pb-28">
      {/* Üst Başlık */}
      <header className="sticky top-0 z-30 bg-gray-900/95 backdrop-blur-md border-b border-gray-800">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center font-extrabold text-white text-base">
              PM
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white">PMPP Saha</h1>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/20">
                  Ukurtcu
                </span>
              </div>
              <p className="text-xs text-gray-400 truncate max-w-[210px] sm:max-w-xs">
                {activeProject ? activeProject.name : 'Aktif Proje Seçilmedi'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setState(DEFAULT_STATE);
              setSelectedCompanyFilter('ALL');
              setSelectedTeamFilter('ALL');
              showToast('Varsayılan verilere dönüldü');
            }}
            title="Varsayılan Verilere Dön"
            className="p-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white border border-gray-700/70 transition"
          >
            ↺
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* 1. PROJE PORTFÖYÜ */}
        {state.activeTab === 'portfolio' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Proje Portföyü</h2>
                <p className="text-xs text-gray-400">Eski işleri silmek için kartı sağa veya sola çekin</p>
              </div>
              <button
                type="button"
                onClick={() => setShowProjectModal(true)}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl transition"
              >
                + Yeni Proje
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-gray-800/80 p-1 rounded-xl border border-gray-700/60">
              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, portfolioFilter: 'all' }))}
                className={
                  'py-2 text-xs font-semibold rounded-lg transition ' +
                  (state.portfolioFilter === 'all' ? 'bg-gray-700 text-white shadow' : 'text-gray-400')
                }
              >
                Tümü ({state.projects.length})
              </button>
              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, portfolioFilter: 'active' }))}
                className={
                  'py-2 text-xs font-semibold rounded-lg transition ' +
                  (state.portfolioFilter === 'active' ? 'bg-gray-700 text-white shadow' : 'text-gray-400')
                }
              >
                Devam Eden ({state.projects.filter((p) => p.status === 'active').length})
              </button>
              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, portfolioFilter: 'completed' }))}
                className={
                  'py-2 text-xs font-semibold rounded-lg transition ' +
                  (state.portfolioFilter === 'completed' ? 'bg-gray-700 text-white shadow' : 'text-gray-400')
                }
              >
                Eski İşler ({state.projects.filter((p) => p.status === 'completed').length})
              </button>
            </div>

            <div className="space-y-3">
              {filteredProjects.map((project) => (
                <SwipeableProjectCard
                  key={project.id}
                  project={project}
                  isSelected={project.id === state.activeProjectId}
                  isOpen={openSwipeId === project.id}
                  onOpenChange={setOpenSwipeId}
                  onSelect={(id) => {
                    setState((prev) => ({ ...prev, activeProjectId: id }));
                    showToast('Aktif şantiye seçildi');
                  }}
                  onToggleStatus={handleToggleProjectStatus}
                  onRequestDelete={(proj) => setProjectToDelete(proj)}
                />
              ))}
            </div>
          </section>
        )}

        {/* 2. GÜNLÜK RAPOR (EKSİ SICAKLIK DESTEKLİ) */}
        {state.activeTab === 'report' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Günlük Saha Raporu</h2>
                <p className="text-xs text-gray-400">Eksi (-) ve artı sıcaklık girişi destekli</p>
              </div>
              <button
                type="button"
                onClick={handleCopyReport}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl transition"
              >
                Raporu Kopyala
              </button>
            </div>

            <div className="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">Rapor Tarihi</label>
                  <input
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">Hava Durumu</label>
                  <select
                    value={currentReport.weather}
                    onChange={(e) => updateReportField('weather', e.target.value)}
                    className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  >
                    <option value="☀️ Açık / Güneşli">☀️ Açık / Güneşli</option>
                    <option value="⛅ Parçalı Bulutlu">⛅ Parçalı Bulutlu</option>
                    <option value="☁️ Çok Bulutlu">☁️ Çok Bulutlu</option>
                    <option value="🌧️ Yağmurlu">🌧️ Yağmurlu</option>
                    <option value="❄️ Karlı">❄️ Karlı</option>
                    <option value="🥶 Ayaz / Don">🥶 Ayaz / Don</option>
                    <option value="💨 Şiddetli Rüzgar">💨 Şiddetli Rüzgar</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-700/60">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-gray-300">Saha Sıcaklık Değerleri (°C)</label>
                  {hasSubZeroRisk && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                      ❄️ Sıfır Altı / Don Riski
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-gray-900/90 border border-gray-700 rounded-xl p-3">
                    <span className="block text-[11px] text-gray-400 mb-1.5">Gündüz / Ortalama (°C)</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleTemperatureSign('tempDay')}
                        className="px-2.5 py-2 rounded-lg bg-gray-800 text-blue-400 font-bold text-sm border border-gray-700"
                      >
                        ±
                      </button>
                      <button
                        type="button"
                        onClick={() => stepTemperature('tempDay', -1)}
                        className="px-2.5 py-2 rounded-lg bg-gray-800 text-gray-200 font-bold text-sm border border-gray-700"
                      >
                        −
                      </button>
                      <input
                        type="text"
                        inputMode="text"
                        placeholder="-4.5"
                        value={currentReport.tempDay}
                        onChange={(e) => updateReportField('tempDay', sanitizeTemperatureInput(e.target.value))}
                        className="w-full text-center font-bold text-base bg-gray-800/70 border border-gray-600 rounded-lg py-1.5 px-2 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => stepTemperature('tempDay', 1)}
                        className="px-2.5 py-2 rounded-lg bg-gray-800 text-gray-200 font-bold text-sm border border-gray-700"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="bg-gray-900/90 border border-gray-700 rounded-xl p-3">
                    <span className="block text-[11px] text-gray-400 mb-1.5">Gece / En Düşük (°C)</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleTemperatureSign('tempNight')}
                        className="px-2.5 py-2 rounded-lg bg-gray-800 text-blue-400 font-bold text-sm border border-gray-700"
                      >
                        ±
                      </button>
                      <button
                        type="button"
                        onClick={() => stepTemperature('tempNight', -1)}
                        className="px-2.5 py-2 rounded-lg bg-gray-800 text-gray-200 font-bold text-sm border border-gray-700"
                      >
                        −
                      </button>
                      <input
                        type="text"
                        inputMode="text"
                        placeholder="-12"
                        value={currentReport.tempNight}
                        onChange={(e) => updateReportField('tempNight', sanitizeTemperatureInput(e.target.value))}
                        className="w-full text-center font-bold text-base bg-gray-800/70 border border-gray-600 rounded-lg py-1.5 px-2 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => stepTemperature('tempNight', 1)}
                        className="px-2.5 py-2 rounded-lg bg-gray-800 text-gray-200 font-bold text-sm border border-gray-700"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">Bugün Yapılan İşler</label>
                <textarea
                  rows={3}
                  value={currentReport.done}
                  onChange={(e) => updateReportField('done', e.target.value)}
                  placeholder="Yapılan imalatları yazın..."
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">Yarın Planlanan İşler</label>
                <textarea
                  rows={3}
                  value={currentReport.planned}
                  onChange={(e) => updateReportField('planned', e.target.value)}
                  placeholder="Planlanan işleri yazın..."
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">Saha Notları</label>
                <textarea
                  rows={2}
                  value={currentReport.notes}
                  onChange={(e) => updateReportField('notes', e.target.value)}
                  placeholder="Ek notlar..."
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => showToast('Günlük rapor kaydedildi')}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition"
              >
                Raporu Kaydet
              </button>
            </div>
          </section>
        )}

        {/* 3. PUANTAJ (FİRMA VE EKİP AYRI SEÇENEKLER) */}
        {state.activeTab === 'timesheet' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Günlük Puantaj</h2>
                <p className="text-xs text-gray-400">Firma ve ekip ayrı seçenekler</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewWorkerCompany(
                    selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : state.companies[0] || ''
                  );
                  setNewWorkerTeam(selectedTeamFilter !== 'ALL' ? selectedTeamFilter : state.teams[0] || '');
                  setShowWorkerModal(true);
                }}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl transition"
              >
                + Personel Ekle
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-3 text-center">
                <span className="block text-[11px] text-gray-400">Personel</span>
                <span className="text-xl font-extrabold text-white mt-0.5 block">{filteredWorkers.length}</span>
              </div>
              <div className="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-3 text-center">
                <span className="block text-[11px] text-gray-400">Adam-Gün</span>
                <span className="text-xl font-extrabold text-emerald-400 mt-0.5 block">
                  {totalManDays.toFixed(1)}
                </span>
              </div>
              <div className="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-3 text-center">
                <span className="block text-[11px] text-gray-400">Mesai</span>
                <span className="text-xl font-extrabold text-amber-400 mt-0.5 block">{totalOvertime} sa</span>
              </div>
            </div>

            <div className="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1.5">Puantaj Tarihi</label>
                <input
                  type="date"
                  value={tsDate}
                  onChange={(e) => setTsDate(e.target.value)}
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* FİRMA SEÇENEĞİ */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-blue-400">Firma Seçimi</label>
                    <button
                      type="button"
                      onClick={() => {
                        setNewCategoryName('');
                        setCategoryModalType('company');
                      }}
                      className="text-[11px] font-semibold text-blue-400"
                    >
                      + Firma Ekle
                    </button>
                  </div>
                  <select
                    value={selectedCompanyFilter}
                    onChange={(e) => setSelectedCompanyFilter(e.target.value)}
                    className="w-full bg-gray-900 border border-blue-500/40 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    <option value="ALL">Tüm Firmalar ({state.companies.length})</option>
                    {state.companies.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* EKİP SEÇENEĞİ */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-amber-400">Ekip Seçimi</label>
                    <button
                      type="button"
                      onClick={() => {
                        setNewCategoryName('');
                        setCategoryModalType('team');
                      }}
                      className="text-[11px] font-semibold text-amber-400"
                    >
                      + Ekip Ekle
                    </button>
                  </div>
                  <select
                    value={selectedTeamFilter}
                    onChange={(e) => setSelectedTeamFilter(e.target.value)}
                    className="w-full bg-gray-900 border border-amber-500/40 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    <option value="ALL">Tüm Ekipler ({state.teams.length})</option>
                    {state.teams.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-gray-700/60">
                <span className="text-xs text-gray-400">Filtrelenen tüm personele:</span>
                <button
                  type="button"
                  onClick={handleMarkAllFilteredPresent}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                >
                  ✓ Tam Gün İşaretle (1.0)
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {filteredWorkers.map((worker) => {
                const rec = dayAttendance[worker.id] || { status: 1, overtime: 0 };
                return (
                  <div key={worker.id} className="bg-gray-800/95 border border-gray-700/80 rounded-2xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-white">{worker.name}</h4>
                        <p className="text-xs text-gray-400">{worker.role}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setState((prev) => ({
                            ...prev,
                            workers: prev.workers.filter((w) => w.id !== worker.id),
                          }));
                          showToast('Personel çıkarıldı');
                        }}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-red-400"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="bg-blue-500/10 border border-blue-500/25 rounded-xl px-2.5 py-1.5">
                        <span className="block text-[10px] font-semibold uppercase text-blue-400">Firma</span>
                        <select
                          value={worker.company}
                          onChange={(e) => handleUpdateWorkerAffiliation(worker.id, 'company', e.target.value)}
                          className="w-full bg-transparent text-xs font-semibold text-blue-100 focus:outline-none mt-0.5"
                        >
                          {state.companies.map((c) => (
                            <option key={c} value={c} className="bg-gray-900 text-white">
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl px-2.5 py-1.5">
                        <span className="block text-[10px] font-semibold uppercase text-amber-400">Ekip</span>
                        <select
                          value={worker.team}
                          onChange={(e) => handleUpdateWorkerAffiliation(worker.id, 'team', e.target.value)}
                          className="w-full bg-transparent text-xs font-semibold text-amber-100 focus:outline-none mt-0.5"
                        >
                          {state.teams.map((t) => (
                            <option key={t} value={t} className="bg-gray-900 text-white">
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-700/60">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSetAttendance(worker.id, 1)}
                          className={
                            'px-3 py-1.5 rounded-xl text-xs font-bold ' +
                            (rec.status === 1
                              ? 'bg-emerald-600 text-white'
                              : 'bg-gray-900 text-gray-400 border border-gray-700')
                          }
                        >
                          Tam (1.0)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetAttendance(worker.id, 0.5)}
                          className={
                            'px-3 py-1.5 rounded-xl text-xs font-bold ' +
                            (rec.status === 0.5
                              ? 'bg-amber-600 text-white'
                              : 'bg-gray-900 text-gray-400 border border-gray-700')
                          }
                        >
                          Yarım (0.5)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetAttendance(worker.id, 0)}
                          className={
                            'px-3 py-1.5 rounded-xl text-xs font-bold ' +
                            (rec.status === 0
                              ? 'bg-red-600 text-white'
                              : 'bg-gray-900 text-gray-400 border border-gray-700')
                          }
                        >
                          Yok (0)
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 bg-gray-900 border border-gray-700 rounded-xl px-2 py-1">
                        <span className="text-[11px] text-gray-400">Mesai:</span>
                        <button
                          type="button"
                          onClick={() => handleChangeOvertime(worker.id, -1)}
                          className="w-6 h-6 rounded-lg bg-gray-800 text-gray-200 font-bold text-xs"
                        >
                          −
                        </button>
                        <span className="text-xs font-bold text-amber-400 min-w-[32px] text-center">
                          {rec.overtime}s
                        </span>
                        <button
                          type="button"
                          onClick={() => handleChangeOvertime(worker.id, 1)}
                          className="w-6 h-6 rounded-lg bg-gray-800 text-gray-200 font-bold text-xs"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Alt Menü */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-gray-900/95 backdrop-blur-lg border-t border-gray-800">
        <div className="max-w-2xl mx-auto grid grid-cols-3 px-2 py-2">
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, activeTab: 'portfolio' }))}
            className={
              'py-1.5 text-xs font-bold ' +
              (state.activeTab === 'portfolio' ? 'text-blue-400' : 'text-gray-400')
            }
          >
            Portföy
          </button>
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, activeTab: 'report' }))}
            className={
              'py-1.5 text-xs font-bold ' +
              (state.activeTab === 'report' ? 'text-blue-400' : 'text-gray-400')
            }
          >
            Günlük Rapor
          </button>
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, activeTab: 'timesheet' }))}
            className={
              'py-1.5 text-xs font-bold ' +
              (state.activeTab === 'timesheet' ? 'text-blue-400' : 'text-gray-400')
            }
          >
            Puantaj
          </button>
        </div>
      </nav>

      {/* MODAL: Yeni Proje */}
      {showProjectModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-gray-800 border border-gray-700 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Yeni Proje Ekle</h3>
            <input
              type="text"
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="Proje Adı"
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
            <input
              type="text"
              value={newProjLoc}
              onChange={(e) => setNewProjLoc(e.target.value)}
              placeholder="Konum / Şantiye"
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
            <select
              value={newProjStatus}
              onChange={(e) => setNewProjStatus(e.target.value as 'active' | 'completed')}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
            >
              <option value="active">Devam Eden Aktif İş</option>
              <option value="completed">Eski İş / Tamamlandı</option>
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-700 text-sm font-semibold"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleAddProject}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 text-sm font-semibold"
              >
                Ekle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Yeni Personel */}
      {showWorkerModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-gray-800 border border-gray-700 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Yeni Personel Ekle</h3>
            <input
              type="text"
              value={newWorkerName}
              onChange={(e) => setNewWorkerName(e.target.value)}
              placeholder="Ad Soyad"
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
            <input
              type="text"
              value={newWorkerRole}
              onChange={(e) => setNewWorkerRole(e.target.value)}
              placeholder="Görev / Unvan"
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-blue-400 mb-1">Firma</label>
                <select
                  value={newWorkerCompany}
                  onChange={(e) => setNewWorkerCompany(e.target.value)}
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white"
                >
                  {state.companies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-amber-400 mb-1">Ekip</label>
                <select
                  value={newWorkerTeam}
                  onChange={(e) => setNewWorkerTeam(e.target.value)}
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white"
                >
                  {state.teams.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowWorkerModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-700 text-sm font-semibold"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleAddWorker}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 text-sm font-semibold"
              >
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Yeni Firma / Ekip */}
      {categoryModalType && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-gray-800 border border-gray-700 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">
              {categoryModalType === 'company' ? 'Yeni Firma Ekle' : 'Yeni Ekip Ekle'}
            </h3>
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder={categoryModalType === 'company' ? 'Firma Adı' : 'Ekip Adı'}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCategoryModalType(null)}
                className="flex-1 py-2.5 rounded-xl bg-gray-700 text-sm font-semibold"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleSaveCategory}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 text-sm font-semibold"
              >
                Ekle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Proje Silme Onayı */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-gray-800 border border-red-500/30 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Projeyi Sil</h3>
            <p className="text-sm text-gray-200">
              "{projectToDelete.name}" projesini silmek istediğinize emin misiniz?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                className="flex-1 py-2.5 rounded-xl bg-gray-700 text-sm font-semibold"
              >
                İptal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteProject}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-sm font-semibold"
              >
                Evet, Sil
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bildirim Çubuğu */}
      {toast && (
        <div className="fixed top-16 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 bg-gray-800 border border-gray-700 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-2xl max-w-md w-full justify-between">
            <span>{toast.message}</span>
            {toast.canUndo && (
              <button
                type="button"
                onClick={handleUndoDelete}
                className="text-blue-400 font-bold uppercase px-2 py-1 rounded bg-blue-500/10"
              >
                Geri Al
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
```