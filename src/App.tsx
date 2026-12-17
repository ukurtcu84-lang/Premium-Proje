react
import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';

/* ============================================================================
 * 1. DEPOLAMA ANAHTARLARI (Hata sınırından önce tanımlanır)
 * ============================================================================ */

const STORAGE_KEY = 'pmpp_ukurtcu_v5';
const LEGACY_STORAGE_KEY = 'pmpp_ukurtcu_v4';

/* ============================================================================
 * 2. HATA SINIRI (ERROR BOUNDARY) VE MOBİL HATA GÖSTERİCİ
 * ============================================================================ */

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  runtimeError: string | null;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '', runtimeError: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Beklenmeyen bir hata oluştu.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('PMPP Saha ErrorBoundary:', error, info);
  }

  componentDidMount(): void {
    window.addEventListener('error', this.handleWindowError);
    window.addEventListener('unhandledrejection', this.handleUnhandledRejection);
  }

  componentWillUnmount(): void {
    window.removeEventListener('error', this.handleWindowError);
    window.removeEventListener('unhandledrejection', this.handleUnhandledRejection);
  }

  handleWindowError = (event: ErrorEvent): void => {
    const msg = event?.message || '';
    if (!msg || msg.includes('ResizeObserver loop')) return;
    this.setState({ runtimeError: msg });
  };

  handleUnhandledRejection = (event: PromiseRejectionEvent): void => {
    const reason = event?.reason;
    const msg = typeof reason === 'string' ? reason : reason?.message || '';
    if (!msg) return;
    this.setState({ runtimeError: msg });
  };

  handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '', runtimeError: null });
  };

  // Bozuk eski (v4) kaydın tekrar yüklenip döngüye girmemesi için her iki anahtar da silinir
  handleClearAndReset = (): void => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Depolama erişim hatası yoksayılır
    }
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gray-900 text-gray-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-gray-800 border border-red-500/40 rounded-2xl p-6 space-y-4 shadow-2xl">
            <h1 className="text-lg font-bold text-white">Bir sorun oluştu</h1>
            <p className="text-sm text-gray-300">
              Uygulama beklenmeyen bir hata ile karşılaştı. Kayıtlarınız yerel bellekte korunur.
            </p>
            <div className="text-xs font-mono text-red-200 bg-red-900/40 border border-red-700/50 rounded-xl p-3 break-words">
              {this.state.errorMessage}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
              >
                Tekrar Dene
              </button>
              <button
                type="button"
                onClick={this.handleClearAndReset}
                className="flex-1 py-2.5 rounded-xl bg-gray-700 hover:bg-gray-600 text-white text-sm font-semibold"
              >
                Verileri Sıfırla
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <>
        {this.state.runtimeError && (
          <div className="fixed top-2 inset-x-2 z-[60] max-w-2xl mx-auto bg-red-900/95 border border-red-500 text-white text-xs rounded-xl p-3 flex items-start justify-between gap-2 shadow-xl">
            <span className="break-words font-mono">Hata: {this.state.runtimeError}</span>
            <button
              type="button"
              onClick={() => this.setState({ runtimeError: null })}
              className="px-2 py-0.5 rounded bg-red-800 font-bold flex-shrink-0"
            >
              Kapat
            </button>
          </div>
        )}
        {this.props.children}
      </>
    );
  }
}

/* ============================================================================
 * 3. VERİ TİPLERİ
 * ============================================================================ */

type TabType = 'portfolio' | 'report' | 'timesheet';
type PortfolioFilterType = 'all' | 'active' | 'completed';
type TimesheetViewMode = 'daily' | 'monthly';
type AttendanceStatus = 0 | 0.5 | 1 | null;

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
  status: AttendanceStatus;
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
  /** Anahtar formatı: projectId_YYYY-MM-DD */
  attendance: Record<string, Record<string, AttendanceRecord>>;
  /** Anahtar formatı: projectId_YYYY-MM-DD */
  reports: Record<string, DailyReport>;
}

type DeletedSnapshot =
  | {
      type: 'project';
      project: Project;
      index: number;
      reports: Record<string, DailyReport>;
      attendance: Record<string, Record<string, AttendanceRecord>>;
      wasActive: boolean;
    }
  | {
      type: 'worker';
      worker: Worker;
      index: number;
      attendanceEntries: Record<string, AttendanceRecord>;
    };

type ConfirmDialogState =
  | { type: 'delete-project'; project: Project }
  | { type: 'delete-worker'; worker: Worker }
  | { type: 'reset-all' }
  | null;

/* ============================================================================
 * 4. SABİTLER VE VARSAYILAN VERİLER
 * ============================================================================ */

const EMPTY_REPORT: DailyReport = {
  weather: '⛅ Parçalı Bulutlu',
  tempDay: '',
  tempNight: '',
  done: '',
  planned: '',
  notes: '',
};

const WEATHER_OPTIONS = [
  '☀️ Açık / Güneşli',
  '⛅ Parçalı Bulutlu',
  '☁️ Çok Bulutlu',
  '🌧️ Yağmurlu',
  '❄️ Karlı',
  '🥶 Ayaz / Don',
  '💨 Şiddetli Rüzgar',
];

function getTodayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().split('T')[0];
}

function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

function formatMonthYearTR(date = new Date()): string {
  try {
    const formatted = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(date);
    return formatted.charAt(0).toLocaleUpperCase('tr-TR') + formatted.slice(1);
  } catch {
    return date.toISOString().slice(0, 7);
  }
}

function formatDateTR(isoDate: string): string {
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : isoDate;
}

function normalizeTR(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}

function makeProjectDateKey(projectId: string | null, isoDate: string): string {
  return `${projectId || 'default'}_${isoDate}`;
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
    { id: 'w-1', name: 'Mehmet Kaya', role: 'Kalıpçı Kalfası', company: 'Kuzey Kalıp & Demir Taşeron', team: 'Kalıpçı Ekibi' },
    { id: 'w-2', name: 'Hasan Demir', role: 'Demirci Ustası', company: 'Kuzey Kalıp & Demir Taşeron', team: 'Demirci Ekibi' },
    { id: 'w-3', name: 'Ali Öztürk', role: 'Saha Mühendisi', company: 'Ukurtcu İnşaat (Ana Yüklenici)', team: 'Teknik Ofis & Yönetim' },
    { id: 'w-4', name: 'Mustafa Şahin', role: 'Saha Operatörü', company: 'Ukurtcu İnşaat (Ana Yüklenici)', team: 'Beton & Saha Ekibi' },
    { id: 'w-5', name: 'Emre Yıldız', role: 'Mekanik Ustası', company: 'MekanikPro Tesisat Ltd.', team: 'Mekanik / Elektrik Ekibi' },
  ],
  attendance: {},
  reports: {},
};

/* ============================================================================
 * 5. YARDIMCI FONKSİYONLAR
 * ============================================================================ */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Dışarıdan yüklenen JSON dosyasının gerçekten bir PMPP Saha yedeği olduğunu doğrular.
 * İlgisiz JSON dosyalarının mevcut kullanıcı verisini ezmesini önler.
 */
function isValidBackupObject(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  return Array.isArray(value.projects) && Array.isArray(value.workers);
}

function validateAndNormalizeState(raw: unknown): AppState | null {
  if (!isPlainObject(raw)) return null;

  const validTabs: TabType[] = ['portfolio', 'report', 'timesheet'];
  const validFilters: PortfolioFilterType[] = ['all', 'active', 'completed'];

  const activeTab: TabType = validTabs.includes(raw.activeTab as TabType)
    ? (raw.activeTab as TabType)
    : DEFAULT_STATE.activeTab;
  const portfolioFilter: PortfolioFilterType = validFilters.includes(raw.portfolioFilter as PortfolioFilterType)
    ? (raw.portfolioFilter as PortfolioFilterType)
    : DEFAULT_STATE.portfolioFilter;

  const rawProjects = Array.isArray(raw.projects) ? raw.projects : DEFAULT_STATE.projects;
  const projects: Project[] = rawProjects.filter(isPlainObject).map((p, idx) => {
    const status: 'active' | 'completed' = p.status === 'completed' ? 'completed' : 'active';
    const progress =
      typeof p.progress === 'number' && Number.isFinite(p.progress)
        ? Math.max(0, Math.min(100, Math.round(p.progress)))
        : status === 'completed'
          ? 100
          : 0;
    return {
      id: typeof p.id === 'string' && p.id.trim() ? p.id : `proj-restored-${idx}-${Date.now()}`,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'İsimsiz Proje',
      location: typeof p.location === 'string' && p.location.trim() ? p.location.trim() : 'Belirtilmedi',
      status,
      progress,
      dateRange:
        typeof p.dateRange === 'string' && p.dateRange.trim()
          ? p.dateRange.trim()
          : status === 'completed'
            ? 'Tamamlandı'
            : 'Devam Ediyor',
    };
  });

  const rawActiveId = typeof raw.activeProjectId === 'string' ? raw.activeProjectId : null;
  const activeProjectId =
    rawActiveId && projects.some((p) => p.id === rawActiveId) ? rawActiveId : projects[0]?.id || null;

  const companies = Array.from(
    new Set(
      (Array.isArray(raw.companies) ? raw.companies : DEFAULT_STATE.companies)
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim())
    )
  );
  if (companies.length === 0) companies.push('Ana Yüklenici');

  const teams = Array.from(
    new Set(
      (Array.isArray(raw.teams) ? raw.teams : DEFAULT_STATE.teams)
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
    )
  );
  if (teams.length === 0) teams.push('Genel Ekip');

  const rawWorkers = Array.isArray(raw.workers) ? raw.workers : DEFAULT_STATE.workers;
  const workers: Worker[] = rawWorkers.filter(isPlainObject).map((w, idx) => {
    const company = typeof w.company === 'string' && w.company.trim() ? w.company.trim() : companies[0];
    const team = typeof w.team === 'string' && w.team.trim() ? w.team.trim() : teams[0];
    if (!companies.includes(company)) companies.push(company);
    if (!teams.includes(team)) teams.push(team);
    return {
      id: typeof w.id === 'string' && w.id.trim() ? w.id : `w-restored-${idx}-${Date.now()}`,
      name: typeof w.name === 'string' && w.name.trim() ? w.name.trim() : 'İsimsiz Personel',
      role: typeof w.role === 'string' && w.role.trim() ? w.role.trim() : 'Saha Personeli',
      company,
      team,
    };
  });

  const attendance: Record<string, Record<string, AttendanceRecord>> = {};
  const isoDateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (isPlainObject(raw.attendance)) {
    for (const [key, dayObj] of Object.entries(raw.attendance)) {
      if (!isPlainObject(dayObj)) continue;
      // Eski v4 sürümlerindeki sadece tarih içeren anahtarları aktif projeye taşı
      const targetKey = isoDateOnlyRegex.test(key) ? makeProjectDateKey(activeProjectId, key) : key;
      const normalizedDay: Record<string, AttendanceRecord> = attendance[targetKey] ? { ...attendance[targetKey] } : {};
      for (const [workerId, rec] of Object.entries(dayObj)) {
        if (!isPlainObject(rec)) continue;
        const st = rec.status;
        const status: AttendanceStatus = st === 0 || st === 0.5 || st === 1 || st === null ? st : null;
        const ot =
          typeof rec.overtime === 'number' && Number.isFinite(rec.overtime)
            ? Math.max(0, Math.min(16, rec.overtime))
            : 0;
        if (status !== null || ot > 0) {
          normalizedDay[workerId] = { status, overtime: ot };
        }
      }
      if (Object.keys(normalizedDay).length > 0) {
        attendance[targetKey] = normalizedDay;
      }
    }
  }

  const reports: Record<string, DailyReport> = {};
  if (isPlainObject(raw.reports)) {
    for (const [key, rep] of Object.entries(raw.reports)) {
      if (!isPlainObject(rep)) continue;
      reports[key] = {
        weather: typeof rep.weather === 'string' && rep.weather.trim() ? rep.weather : EMPTY_REPORT.weather,
        tempDay: typeof rep.tempDay === 'string' ? rep.tempDay : '',
        tempNight: typeof rep.tempNight === 'string' ? rep.tempNight : '',
        done: typeof rep.done === 'string' ? rep.done : '',
        planned: typeof rep.planned === 'string' ? rep.planned : '',
        notes: typeof rep.notes === 'string' ? rep.notes : '',
      };
    }
  }

  return { activeTab, portfolioFilter, activeProjectId, projects, companies, teams, workers, attendance, reports };
}

function loadInitialState(): AppState {
  try {
    const savedV5 = localStorage.getItem(STORAGE_KEY);
    if (savedV5) {
      const parsed = validateAndNormalizeState(JSON.parse(savedV5));
      if (parsed) return parsed;
    }
    const savedV4 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (savedV4) {
      const migrated = validateAndNormalizeState(JSON.parse(savedV4));
      if (migrated) return migrated;
    }
  } catch {
    // Bozuk veri veya erişim hatasında varsayılanlara dön
  }
  return DEFAULT_STATE;
}

/**
 * Sıcaklık değerini temizler; Unicode eksi işaretini (−) ASCII '-' karakterine çevirir.
 */
function sanitizeTemperatureInput(raw: string): string {
  let cleaned = raw.replace(/\u2212/g, '-').replace(/,/g, '.').replace(/[^0-9.-]/g, '');
  const startsWithMinus = cleaned.startsWith('-');
  cleaned = cleaned.replace(/-/g, '');
  const parts = cleaned.split('.');
  if (parts.length > 2) cleaned = `${parts[0]}.${parts.slice(1).join('')}`;
  return (startsWithMinus ? '-' : '') + cleaned;
}

/**
 * Yalnızca '-' veya '.' gibi tamamlanmamış sıcaklık değerlerinin raporda '°C' ile çıkmasını engeller.
 */
function parseFiniteTempText(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = parseFloat(trimmed);
  return Number.isFinite(num) ? trimmed : null;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Yedek yönteme düş
    }
  }
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.setAttribute('readonly', 'true');
    textArea.style.position = 'fixed';
    textArea.style.top = '-9999px';
    document.body.appendChild(textArea);
    textArea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textArea);
    return ok;
  } catch {
    return false;
  }
}

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Mobil Safari'nin indirmeyi tamamlaması için yeterli süre bırak
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function csvEscape(value: string | number): string {
  const str = String(value).replace(/\r?\n/g, ' ');
  return str.includes(';') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
}

function getAttendanceLabel(status: AttendanceStatus): string {
  if (status === 1) return 'Tam Gün (1.0)';
  if (status === 0.5) return 'Yarım Gün (0.5)';
  if (status === 0) return 'Yok (0)';
  return 'İşaretlenmedi';
}

/* ============================================================================
 * 6. ORTAK MODAL BİLEŞENİ
 * ============================================================================ */

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  borderClass?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  borderClass = 'border-gray-700',
  maxWidthClass = 'max-w-md',
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidthClass} bg-gray-800 border ${borderClass} rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden pb-safe`}>
        <div className="flex items-start justify-between gap-2 px-5 pt-4 pb-3 border-b border-gray-700">
          <div>
            <h3 className="text-base font-bold text-white">{title}</h3>
            {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="px-2 py-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700 text-sm font-bold"
          >
            ✕
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. SAĞA / SOLA KAYDIRILABİLİR PROJE KARTI (POINTER EVENTS)
 * ============================================================================ */

interface SwipeableProjectCardProps {
  project: Project;
  isSelected: boolean;
  isOpen: boolean;
  onOpenChange: (id: string | null) => void;
  onSelect: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onEdit: (project: Project) => void;
  onRequestDelete: (project: Project) => void;
}

const MAX_OFFSET = 160;
const DELETE_THRESHOLD = 128;
const OPEN_THRESHOLD = 46;
const OPEN_SNAP = 88;

const SwipeableProjectCard: React.FC<SwipeableProjectCardProps> = ({
  project,
  isSelected,
  isOpen,
  onOpenChange,
  onSelect,
  onToggleStatus,
  onEdit,
  onRequestDelete,
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const baseOffsetRef = useRef(0);
  const lastOffsetRef = useRef(0);
  const isHorizontalRef = useRef<boolean | null>(null);
  const movedRef = useRef(0);
  const vibratedRef = useRef(false);

  useEffect(() => {
    if (!isOpen && !isDragging) {
      setOffsetX(0);
      lastOffsetRef.current = 0;
    }
  }, [isOpen, isDragging]);

  const finishDrag = useCallback(
    (target: HTMLElement | null, pointerId: number, cancelled: boolean) => {
      // Kart üzerindeki butonlara basıldığında bubble olan pointerup/cancel olayını yoksay
      if (pointerIdRef.current === null || pointerIdRef.current !== pointerId) return;

      if (target) {
        try {
          if (target.hasPointerCapture(pointerId)) target.releasePointerCapture(pointerId);
        } catch {
          // Zaten serbest
        }
      }
      const wasHorizontal = isHorizontalRef.current;
      const finalOffset = lastOffsetRef.current;
      const moved = movedRef.current;
      const baseOffset = baseOffsetRef.current;

      pointerIdRef.current = null;
      isHorizontalRef.current = null;
      vibratedRef.current = false;
      setIsDragging(false);

      if (cancelled) {
        const snap = isOpen ? (baseOffset >= 0 ? OPEN_SNAP : -OPEN_SNAP) : 0;
        lastOffsetRef.current = snap;
        setOffsetX(snap);
        return;
      }

      if (moved < 8) {
        if (Math.abs(baseOffset) > 10) {
          lastOffsetRef.current = 0;
          setOffsetX(0);
          onOpenChange(null);
        } else {
          onSelect(project.id);
        }
        return;
      }

      if (!wasHorizontal) {
        const snap = isOpen ? (baseOffset >= 0 ? OPEN_SNAP : -OPEN_SNAP) : 0;
        lastOffsetRef.current = snap;
        setOffsetX(snap);
        return;
      }

      if (Math.abs(finalOffset) >= DELETE_THRESHOLD) {
        lastOffsetRef.current = 0;
        setOffsetX(0);
        onOpenChange(null);
        onRequestDelete(project);
      } else if (finalOffset <= -OPEN_THRESHOLD) {
        lastOffsetRef.current = -OPEN_SNAP;
        setOffsetX(-OPEN_SNAP);
        onOpenChange(project.id);
      } else if (finalOffset >= OPEN_THRESHOLD) {
        lastOffsetRef.current = OPEN_SNAP;
        setOffsetX(OPEN_SNAP);
        onOpenChange(project.id);
      } else {
        lastOffsetRef.current = 0;
        setOffsetX(0);
        if (isOpen) onOpenChange(null);
      }
    },
    [isOpen, onOpenChange, onRequestDelete, onSelect, project]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;

    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    baseOffsetRef.current = lastOffsetRef.current;
    isHorizontalRef.current = null;
    movedRef.current = 0;
    vibratedRef.current = false;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Desteklenmeyen ortam
    }
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;
    movedRef.current = Math.max(movedRef.current, Math.abs(dx));

    if (isHorizontalRef.current === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      isHorizontalRef.current = Math.abs(dx) > Math.abs(dy);
    }
    if (!isHorizontalRef.current) return;

    if (e.cancelable) e.preventDefault();
    const clamped = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, baseOffsetRef.current + dx));
    lastOffsetRef.current = clamped;
    setOffsetX(clamped);

    if (Math.abs(clamped) >= DELETE_THRESHOLD && !vibratedRef.current) {
      vibratedRef.current = true;
      try {
        navigator.vibrate?.(15);
      } catch {
        // Desteklenmiyor
      }
    } else if (Math.abs(clamped) < DELETE_THRESHOLD - 12) {
      vibratedRef.current = false;
    }
  };

  const isCompleted = project.status === 'completed';
  const willDelete = Math.abs(offsetX) >= DELETE_THRESHOLD;

  const trashSvg = (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
      />
    </svg>
  );

  return (
    <div className="relative overflow-hidden rounded-2xl select-none bg-gray-900">
      <div
        aria-hidden={!isOpen}
        className={
          'absolute inset-0 flex items-center justify-between px-4 rounded-2xl transition-colors ' +
          (willDelete ? 'bg-red-500' : 'bg-red-700')
        }
      >
        <button
          type="button"
          tabIndex={isOpen ? 0 : -1}
          onClick={() => {
            onOpenChange(null);
            onRequestDelete(project);
          }}
          aria-label={`${project.name} projesini sil`}
          className={
            'flex flex-col items-center justify-center text-white p-2 transition-transform ' +
            (offsetX > 0 && willDelete ? 'scale-110' : '')
          }
        >
          {trashSvg}
          <span className="text-[10px] font-bold mt-0.5 uppercase">
            {offsetX > 0 && willDelete ? 'Bırak & Sil' : 'Sil'}
          </span>
        </button>

        <button
          type="button"
          tabIndex={isOpen ? 0 : -1}
          onClick={() => {
            onOpenChange(null);
            onRequestDelete(project);
          }}
          aria-label={`${project.name} projesini sil`}
          className={
            'flex flex-col items-center justify-center text-white p-2 transition-transform ' +
            (offsetX < 0 && willDelete ? 'scale-110' : '')
          }
        >
          {trashSvg}
          <span className="text-[10px] font-bold mt-0.5 uppercase">
            {offsetX < 0 && willDelete ? 'Bırak & Sil' : 'Sil'}
          </span>
        </button>
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e.currentTarget, e.pointerId, false)}
        onPointerCancel={(e) => finishDrag(e.currentTarget, e.pointerId, true)}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging ? 'none' : 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
          touchAction: 'pan-y',
        }}
        className={
          'relative z-10 bg-gray-800 border ' +
          (isSelected ? 'border-blue-500 ring-1 ring-blue-500/40' : 'border-gray-700/80') +
          ' rounded-2xl p-4 cursor-grab active:cursor-grabbing'
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {isCompleted ? (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-gray-700 text-gray-200 border border-gray-600">
                  Eski İş / Tamamlandı
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Devam Ediyor
                </span>
              )}
              {isSelected && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  ✓ Seçili
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-bold text-white truncate">{project.name}</h3>
            <p className="text-xs text-gray-400 truncate">
              {project.location} • {project.dateRange}
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(project);
              }}
              aria-label={`${project.name} projesini düzenle`}
              className="px-2 py-1.5 rounded-xl text-[11px] font-semibold bg-gray-900 hover:bg-gray-700 text-gray-300 border border-gray-700"
            >
              Düzenle
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleStatus(project.id);
              }}
              className="px-2 py-1.5 rounded-xl text-[11px] font-semibold bg-gray-900 hover:bg-gray-700 text-gray-200 border border-gray-700"
            >
              {isCompleted ? 'Aktifleştir' : 'Tamamla'}
            </button>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-gray-700/60 flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-gray-400">Fiziki İlerleme</span>
              <span className="font-bold text-gray-200">%{project.progress}</span>
            </div>
            <div className="w-full h-1.5 bg-gray-900 rounded-full overflow-hidden">
              <div
                className={'h-full rounded-full ' + (isCompleted ? 'bg-gray-400' : 'bg-blue-500')}
                style={{ width: `${project.progress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="text-[10px] text-gray-400">⇄ Kaydır</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequestDelete(project);
              }}
              aria-label={`${project.name} projesini sil`}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-red-400 hover:bg-red-900/40"
            >
              Sil
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 8. ANA UYGULAMA BİLEŞENİ
 * ============================================================================ */

function PmppSahaApp() {
  const [state, setState] = useState<AppState>(() => loadInitialState());

  const [reportDate, setReportDate] = useState<string>(getTodayISO);
  const [tsDate, setTsDate] = useState<string>(getTodayISO);
  const [tsMonth, setTsMonth] = useState<string>(getCurrentMonthISO);
  const [tsViewMode, setTsViewMode] = useState<TimesheetViewMode>('daily');
  const [selectedCompanyFilter, setSelectedCompanyFilter] = useState<string>('ALL');
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('ALL');

  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [lastDeleted, setLastDeleted] = useState<DeletedSnapshot | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>(null);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projName, setProjName] = useState('');
  const [projLoc, setProjLoc] = useState('');
  const [projDateRange, setProjDateRange] = useState('');
  const [projStatus, setProjStatus] = useState<'active' | 'completed'>('active');
  const [projProgress, setProjProgress] = useState(10);

  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [editingWorkerId, setEditingWorkerId] = useState<string | null>(null);
  const [workerName, setWorkerName] = useState('');
  const [workerRole, setWorkerRole] = useState('');
  const [workerCompany, setWorkerCompany] = useState(DEFAULT_STATE.companies[0]);
  const [workerTeam, setWorkerTeam] = useState(DEFAULT_STATE.teams[0]);

  const [categoryModalType, setCategoryModalType] = useState<'company' | 'team' | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [renamingOld, setRenamingOld] = useState<string | null>(null);
  const [renamingVal, setRenamingVal] = useState('');
  const [deletingCat, setDeletingCat] = useState<string | null>(null);
  const [reassignTarget, setReassignTarget] = useState('');

  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [toast, setToast] = useState<{ message: string; canUndo: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, canUndo = false) => {
    setToast({ message, canUndo });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), canUndo ? 5000 : 2500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Uyarı: Tarayıcı depolama alanı dolu olabilir');
    }
  }, [state, showToast]);

  const activeProject = useMemo(
    () => state.projects.find((p) => p.id === state.activeProjectId) || null,
    [state.projects, state.activeProjectId]
  );

  const reportKey = makeProjectDateKey(state.activeProjectId, reportDate);
  const attendanceKey = makeProjectDateKey(state.activeProjectId, tsDate);
  const currentReport: DailyReport = state.reports[reportKey] || EMPTY_REPORT;
  const dayAttendance = useMemo(() => state.attendance[attendanceKey] || {}, [state.attendance, attendanceKey]);

  const projectCounts = useMemo(() => {
    const active = state.projects.filter((p) => p.status === 'active').length;
    return { all: state.projects.length, active, completed: state.projects.length - active };
  }, [state.projects]);

  const filteredProjects = useMemo(() => {
    if (state.portfolioFilter === 'active') return state.projects.filter((p) => p.status === 'active');
    if (state.portfolioFilter === 'completed') return state.projects.filter((p) => p.status === 'completed');
    return state.projects;
  }, [state.projects, state.portfolioFilter]);

  const filteredWorkers = useMemo(() => {
    return state.workers.filter((w) => {
      const mc = selectedCompanyFilter === 'ALL' || w.company === selectedCompanyFilter;
      const mt = selectedTeamFilter === 'ALL' || w.team === selectedTeamFilter;
      return mc && mt;
    });
  }, [state.workers, selectedCompanyFilter, selectedTeamFilter]);

  const dailyStats = useMemo(() => {
    let totalManDays = 0;
    let totalOvertime = 0;
    let markedCount = 0;
    for (const w of filteredWorkers) {
      const rec = dayAttendance[w.id];
      if (rec && rec.status !== null) {
        totalManDays += rec.status;
        markedCount += 1;
      }
      if (rec) totalOvertime += rec.overtime;
    }
    return {
      totalWorkers: filteredWorkers.length,
      markedCount,
      unmarkedCount: filteredWorkers.length - markedCount,
      totalManDays,
      totalOvertime,
    };
  }, [filteredWorkers, dayAttendance]);

  const monthlySummary = useMemo(() => {
    const prefix = `${state.activeProjectId || 'default'}_${tsMonth}-`;
    const keys = Object.keys(state.attendance).filter((k) => k.startsWith(prefix));
    let recordedDayCount = 0;
    for (const k of keys) {
      const dayObj = state.attendance[k];
      if (!dayObj) continue;
      if (Object.values(dayObj).some((rec) => rec && (rec.status !== null || rec.overtime > 0))) {
        recordedDayCount += 1;
      }
    }

    const rows = filteredWorkers.map((worker) => {
      let fullDays = 0;
      let halfDays = 0;
      let absentDays = 0;
      let totalManDays = 0;
      let totalOvertime = 0;
      for (const k of keys) {
        const rec = state.attendance[k]?.[worker.id];
        if (!rec) continue;
        if (rec.status === 1) {
          fullDays += 1;
          totalManDays += 1;
        } else if (rec.status === 0.5) {
          halfDays += 1;
          totalManDays += 0.5;
        } else if (rec.status === 0) {
          absentDays += 1;
        }
        totalOvertime += rec.overtime;
      }
      return { worker, fullDays, halfDays, absentDays, totalManDays, totalOvertime };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        manDays: acc.manDays + r.totalManDays,
        overtime: acc.overtime + r.totalOvertime,
        fullDays: acc.fullDays + r.fullDays,
        halfDays: acc.halfDays + r.halfDays,
        absentDays: acc.absentDays + r.absentDays,
      }),
      { manDays: 0, overtime: 0, fullDays: 0, halfDays: 0, absentDays: 0 }
    );
    return { recordedDayCount, rows, totals };
  }, [state.activeProjectId, state.attendance, tsMonth, filteredWorkers]);

  const handleTsDateChange = (nextDate: string) => {
    if (!nextDate) return;
    setTsDate(nextDate);
    const nextMonth = nextDate.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(nextMonth)) {
      setTsMonth(nextMonth);
    }
  };

  /* --- Proje İşlemleri --- */

  const openNewProjectModal = () => {
    setEditingProjectId(null);
    setProjName('');
    setProjLoc('');
    setProjDateRange(`${formatMonthYearTR()} - Devam Ediyor`);
    setProjStatus('active');
    setProjProgress(10);
    setProjectModalOpen(true);
  };

  const openEditProjectModal = (project: Project) => {
    setEditingProjectId(project.id);
    setProjName(project.name);
    setProjLoc(project.location);
    setProjDateRange(project.dateRange);
    setProjStatus(project.status);
    setProjProgress(project.progress);
    setProjectModalOpen(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) {
      showToast('Lütfen proje adını girin');
      return;
    }
    const progress = projStatus === 'completed' ? 100 : Math.max(0, Math.min(100, Math.round(projProgress)));
    const fallbackRange =
      projStatus === 'completed' ? `Tamamlandı (${formatMonthYearTR()})` : `${formatMonthYearTR()} - Devam Ediyor`;

    if (editingProjectId) {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === editingProjectId
            ? {
                ...p,
                name: projName.trim(),
                location: projLoc.trim() || 'Belirtilmedi',
                status: projStatus,
                progress,
                dateRange: projDateRange.trim() || fallbackRange,
              }
            : p
        ),
      }));
      showToast('Proje güncellendi');
    } else {
      const created: Project = {
        id: `proj-${Date.now()}`,
        name: projName.trim(),
        location: projLoc.trim() || 'Belirtilmedi',
        status: projStatus,
        progress,
        dateRange: projDateRange.trim() || fallbackRange,
      };
      setState((prev) => ({
        ...prev,
        projects: [created, ...prev.projects],
        activeProjectId: projStatus === 'active' ? created.id : prev.activeProjectId || created.id,
      }));
      showToast('Yeni proje eklendi');
    }
    setProjectModalOpen(false);
    setEditingProjectId(null);
    setProjStatus('active');
    setProjProgress(10);
  };

  const handleToggleProjectStatus = (id: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== id) return p;
        const nowLabel = formatMonthYearTR();
        if (p.status === 'active') {
          const dateRange = p.dateRange.includes('Devam Ediyor')
            ? p.dateRange.replace('Devam Ediyor', nowLabel)
            : p.dateRange;
          return { ...p, status: 'completed', progress: 100, dateRange };
        }
        let dateRange = p.dateRange;
        if (dateRange.startsWith('Tamamlandı')) {
          dateRange = `${nowLabel} - Devam Ediyor`;
        } else if (dateRange.includes(' - ')) {
          const startPart = dateRange.split(' - ')[0].trim();
          dateRange = `${startPart || nowLabel} - Devam Ediyor`;
        } else {
          dateRange = `${nowLabel} - Devam Ediyor`;
        }
        return { ...p, status: 'active', progress: p.progress === 100 ? 90 : p.progress, dateRange };
      }),
    }));
    showToast('Proje durumu güncellendi');
  };

  // StrictMode uyumluluğu: setLastDeleted, setState updater dışına taşındı
  const executeDeleteProject = (project: Project) => {
    const idx = state.projects.findIndex((p) => p.id === project.id);
    if (idx === -1) return;

    const prefix = `${project.id}_`;
    const removedReports: Record<string, DailyReport> = {};
    for (const [k, v] of Object.entries(state.reports)) {
      if (k.startsWith(prefix)) removedReports[k] = v;
    }
    const removedAtt: Record<string, Record<string, AttendanceRecord>> = {};
    for (const [k, v] of Object.entries(state.attendance)) {
      if (k.startsWith(prefix)) removedAtt[k] = v;
    }
    const wasActive = state.activeProjectId === project.id;

    setLastDeleted({
      type: 'project',
      project,
      index: idx,
      reports: removedReports,
      attendance: removedAtt,
      wasActive,
    });

    setState((prev) => {
      const keptReports: Record<string, DailyReport> = {};
      for (const [k, v] of Object.entries(prev.reports)) {
        if (!k.startsWith(prefix)) keptReports[k] = v;
      }
      const keptAtt: Record<string, Record<string, AttendanceRecord>> = {};
      for (const [k, v] of Object.entries(prev.attendance)) {
        if (!k.startsWith(prefix)) keptAtt[k] = v;
      }
      const remaining = prev.projects.filter((p) => p.id !== project.id);
      return {
        ...prev,
        projects: remaining,
        reports: keptReports,
        attendance: keptAtt,
        activeProjectId: prev.activeProjectId === project.id ? remaining[0]?.id || null : prev.activeProjectId,
      };
    });

    setOpenSwipeId(null);
    showToast(`"${project.name}" silindi`, true);
  };

  /* --- Günlük Rapor --- */

  const updateReportField = (field: keyof DailyReport, value: string) => {
    setState((prev) => ({
      ...prev,
      reports: {
        ...prev.reports,
        [reportKey]: { ...(prev.reports[reportKey] || EMPTY_REPORT), [field]: value },
      },
    }));
  };

  const toggleTempSign = (field: 'tempDay' | 'tempNight') => {
    setState((prev) => {
      const rep = prev.reports[reportKey] || EMPTY_REPORT;
      const val = rep[field].trim();
      return {
        ...prev,
        reports: {
          ...prev.reports,
          [reportKey]: { ...rep, [field]: val.startsWith('-') ? val.slice(1) : `-${val}` },
        },
      };
    });
  };

  const stepTemp = (field: 'tempDay' | 'tempNight', delta: number) => {
    setState((prev) => {
      const rep = prev.reports[reportKey] || EMPTY_REPORT;
      const parsed = parseFloat(rep[field]);
      const next = Math.round(((Number.isNaN(parsed) ? 0 : parsed) + delta) * 10) / 10;
      return {
        ...prev,
        reports: { ...prev.reports, [reportKey]: { ...rep, [field]: String(next) } },
      };
    });
  };

  const dayTempNum = parseFloat(currentReport.tempDay);
  const nightTempNum = parseFloat(currentReport.tempNight);
  const hasSubZeroRisk =
    (!Number.isNaN(dayTempNum) && dayTempNum < 0) || (!Number.isNaN(nightTempNum) && nightTempNum < 0);

  const buildReportText = (): string => {
    const repAtt = state.attendance[makeProjectDateKey(state.activeProjectId, reportDate)] || {};
    let repAG = 0;
    let repOT = 0;
    let repCount = 0;
    for (const w of state.workers) {
      const rec = repAtt[w.id];
      if (rec && rec.status !== null) {
        repAG += rec.status;
        if (rec.status > 0) repCount += 1;
      }
      if (rec) repOT += rec.overtime;
    }

    const dayTempText = parseFiniteTempText(currentReport.tempDay);
    const nightTempText = parseFiniteTempText(currentReport.tempNight);
    const temps = [
      dayTempText !== null ? `Gündüz: ${dayTempText}°C` : null,
      nightTempText !== null ? `Gece: ${nightTempText}°C` : null,
    ]
      .filter(Boolean)
      .join(' / ');

    const lines = [
      '📋 GÜNLÜK SAHA RAPORU',
      `🏗️ Proje: ${activeProject ? activeProject.name : 'Seçili Proje Yok'}`,
      ...(activeProject?.location ? [`📍 Konum: ${activeProject.location}`] : []),
      `📅 Tarih: ${formatDateTR(reportDate)}`,
      `🌡️ Hava: ${currentReport.weather}${temps ? ` | ${temps}` : ''}`,
      ...(hasSubZeroRisk ? ['❄️ Uyarı: Sıfır altı / don riski mevcut.'] : []),
      ...(repCount > 0 || repOT > 0 ? [`👷 Saha Mevcudu: ${repCount} kişi | ${repAG.toFixed(1)} AG | ${repOT}s mesai`] : []),
      '',
      '✅ Yapılan İşler:',
      currentReport.done.trim() || 'Belirtilmedi',
      '',
      '📌 Planlanan İşler:',
      currentReport.planned.trim() || 'Belirtilmedi',
    ];
    if (currentReport.notes.trim()) {
      lines.push('', `⚠️ Saha Notları:\n${currentReport.notes.trim()}`);
    }
    return lines.join('\n');
  };

  const handleShareText = async (title: string, text: string) => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    const ok = await copyTextToClipboard(text);
    showToast(ok ? 'Metin panoya kopyalandı' : 'Paylaşım başarısız');
  };

  /* --- Puantaj --- */

  const handleSetAttendance = (workerId: string, status: 0 | 0.5 | 1) => {
    setState((prev) => {
      const prevDay = prev.attendance[attendanceKey] || {};
      const prevRec = prevDay[workerId] || { status: null, overtime: 0 };
      const nextStatus: AttendanceStatus = prevRec.status === status ? null : status;
      const nextDay = { ...prevDay };

      if (nextStatus === null && prevRec.overtime === 0) {
        delete nextDay[workerId];
      } else {
        nextDay[workerId] = { ...prevRec, status: nextStatus };
      }

      const nextAttendance = { ...prev.attendance };
      if (Object.keys(nextDay).length === 0) {
        delete nextAttendance[attendanceKey];
      } else {
        nextAttendance[attendanceKey] = nextDay;
      }
      return { ...prev, attendance: nextAttendance };
    });
  };

  const handleChangeOvertime = (workerId: string, delta: number) => {
    setState((prev) => {
      const prevDay = prev.attendance[attendanceKey] || {};
      const prevRec = prevDay[workerId] || { status: null, overtime: 0 };
      const overtime = Math.max(0, Math.min(16, prevRec.overtime + delta));
      const nextDay = { ...prevDay };

      if (overtime === 0 && prevRec.status === null) {
        delete nextDay[workerId];
      } else {
        nextDay[workerId] = { ...prevRec, overtime };
      }

      const nextAttendance = { ...prev.attendance };
      if (Object.keys(nextDay).length === 0) {
        delete nextAttendance[attendanceKey];
      } else {
        nextAttendance[attendanceKey] = nextDay;
      }
      return { ...prev, attendance: nextAttendance };
    });
  };

  const handleMarkAllPresent = () => {
    if (filteredWorkers.length === 0) {
      showToast('İşaretlenecek personel yok');
      return;
    }
    const ids = filteredWorkers.map((w) => w.id);
    setState((prev) => {
      const nextDay = { ...(prev.attendance[attendanceKey] || {}) };
      for (const id of ids) {
        nextDay[id] = { ...(nextDay[id] || { overtime: 0 }), status: 1 };
      }
      return { ...prev, attendance: { ...prev.attendance, [attendanceKey]: nextDay } };
    });
    showToast(`${filteredWorkers.length} personel tam gün işaretlendi`);
  };

  const handleClearFilteredDay = () => {
    if (filteredWorkers.length === 0) {
      showToast('Temizlenecek personel yok');
      return;
    }
    const idSet = new Set(filteredWorkers.map((w) => w.id));
    if (!Object.keys(dayAttendance).some((id) => idSet.has(id))) {
      showToast('Temizlenecek kayıt yok');
      return;
    }
    setState((prev) => {
      const prevDay = prev.attendance[attendanceKey] || {};
      const nextDay: Record<string, AttendanceRecord> = {};
      for (const [id, rec] of Object.entries(prevDay)) {
        if (!idSet.has(id)) nextDay[id] = rec;
      }
      const nextAttendance = { ...prev.attendance };
      if (Object.keys(nextDay).length === 0) {
        delete nextAttendance[attendanceKey];
      } else {
        nextAttendance[attendanceKey] = nextDay;
      }
      return { ...prev, attendance: nextAttendance };
    });
    showToast('Günlük işaretler temizlendi');
  };

  const handleUpdateAffiliation = (workerId: string, field: 'company' | 'team', value: string) => {
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) => (w.id === workerId ? { ...w, [field]: value } : w)),
    }));
    showToast(field === 'company' ? 'Firma güncellendi' : 'Ekip güncellendi');
  };

  const buildTimesheetText = (): string => {
    if (tsViewMode === 'monthly') {
      return [
        '📆 AYLIK PUANTAJ ÖZETİ',
        `🏗️ Proje: ${activeProject?.name || 'Seçili Proje Yok'}`,
        `🗓️ Dönem: ${tsMonth}`,
        `📊 Toplam: ${monthlySummary.totals.manDays.toFixed(1)} AG | ${monthlySummary.totals.overtime}s mesai (${monthlySummary.recordedDayCount} gün)`,
        '',
        ...monthlySummary.rows.map(
          (r, i) =>
            `${i + 1}. ${r.worker.name} — ${r.totalManDays.toFixed(1)} AG (T:${r.fullDays}/Y:${r.halfDays}/Yok:${r.absentDays}) | ${r.totalOvertime}s`
        ),
      ].join('\n');
    }
    return [
      '👷 GÜNLÜK PUANTAJ',
      `🏗️ Proje: ${activeProject?.name || 'Seçili Proje Yok'}`,
      `📅 Tarih: ${formatDateTR(tsDate)}`,
      `📊 Özet: ${dailyStats.totalManDays.toFixed(1)} AG | ${dailyStats.totalOvertime}s mesai`,
      '',
      ...filteredWorkers.map((w, i) => {
        const rec = dayAttendance[w.id] || { status: null, overtime: 0 };
        return `${i + 1}. ${w.name} — ${getAttendanceLabel(rec.status)}${rec.overtime > 0 ? ` + ${rec.overtime}s` : ''}`;
      }),
    ].join('\n');
  };

  const handleExportCSV = () => {
    const safeProject = (activeProject?.name || 'proje')
      .toLocaleLowerCase('tr-TR')
      .replace(/[^a-z0-9çğıöşü]+/g, '-');

    if (tsViewMode === 'monthly') {
      const header = ['Dönem', 'Proje', 'Ad Soyad', 'Görev', 'Firma', 'Ekip', 'Tam', 'Yarım', 'Yok', 'Toplam AG', 'Mesai'];
      const rows = monthlySummary.rows.map((r) =>
        [
          tsMonth,
          activeProject?.name || '-',
          r.worker.name,
          r.worker.role,
          r.worker.company,
          r.worker.team,
          r.fullDays,
          r.halfDays,
          r.absentDays,
          r.totalManDays.toFixed(1).replace('.', ','),
          r.totalOvertime,
        ]
          .map(csvEscape)
          .join(';')
      );
      downloadTextFile(
        `aylik-puantaj-${safeProject}-${tsMonth}.csv`,
        `\uFEFF${header.join(';')}\n${rows.join('\n')}`,
        'text/csv;charset=utf-8;'
      );
    } else {
      const header = ['Tarih', 'Proje', 'Ad Soyad', 'Görev', 'Firma', 'Ekip', 'Durum', 'Yevmiye', 'Mesai'];
      const rows = filteredWorkers.map((w) => {
        const rec = dayAttendance[w.id] || { status: null, overtime: 0 };
        return [
          formatDateTR(tsDate),
          activeProject?.name || '-',
          w.name,
          w.role,
          w.company,
          w.team,
          getAttendanceLabel(rec.status),
          rec.status === null ? '' : String(rec.status).replace('.', ','),
          rec.overtime,
        ]
          .map(csvEscape)
          .join(';');
      });
      downloadTextFile(
        `puantaj-${safeProject}-${tsDate}.csv`,
        `\uFEFF${header.join(';')}\n${rows.join('\n')}`,
        'text/csv;charset=utf-8;'
      );
    }
    showToast('Excel (CSV) dosyası indirildi');
  };

  /* --- Personel --- */

  const openNewWorkerModal = () => {
    setEditingWorkerId(null);
    setWorkerName('');
    setWorkerRole('');
    setWorkerCompany(selectedCompanyFilter !== 'ALL' ? selectedCompanyFilter : state.companies[0] || '');
    setWorkerTeam(selectedTeamFilter !== 'ALL' ? selectedTeamFilter : state.teams[0] || '');
    setWorkerModalOpen(true);
  };

  const openEditWorkerModal = (w: Worker) => {
    setEditingWorkerId(w.id);
    setWorkerName(w.name);
    setWorkerRole(w.role);
    setWorkerCompany(w.company);
    setWorkerTeam(w.team);
    setWorkerModalOpen(true);
  };

  const handleSaveWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerName.trim()) {
      showToast('Lütfen personel adını girin');
      return;
    }
    if (editingWorkerId) {
      setState((prev) => ({
        ...prev,
        workers: prev.workers.map((w) =>
          w.id === editingWorkerId
            ? {
                ...w,
                name: workerName.trim(),
                role: workerRole.trim() || 'Saha Personeli',
                company: workerCompany || prev.companies[0],
                team: workerTeam || prev.teams[0],
              }
            : w
        ),
      }));
      showToast('Personel güncellendi');
    } else {
      const created: Worker = {
        id: `w-${Date.now()}`,
        name: workerName.trim(),
        role: workerRole.trim() || 'Saha Personeli',
        company: workerCompany || state.companies[0],
        team: workerTeam || state.teams[0],
      };
      setState((prev) => ({ ...prev, workers: [created, ...prev.workers] }));
      showToast('Personel eklendi');
    }
    setWorkerModalOpen(false);
    setEditingWorkerId(null);
  };

  // StrictMode uyumluluğu: setLastDeleted, setState updater dışına taşındı; boş gün anahtarı temizlenir
  const executeDeleteWorker = (worker: Worker) => {
    const idx = state.workers.findIndex((w) => w.id === worker.id);
    if (idx === -1) return;

    const entries: Record<string, AttendanceRecord> = {};
    for (const [k, dayObj] of Object.entries(state.attendance)) {
      if (dayObj[worker.id]) entries[k] = dayObj[worker.id];
    }

    setLastDeleted({ type: 'worker', worker, index: idx, attendanceEntries: entries });

    setState((prev) => {
      const nextAttendance: Record<string, Record<string, AttendanceRecord>> = {};
      for (const [k, dayObj] of Object.entries(prev.attendance)) {
        if (dayObj[worker.id]) {
          const copyDay = { ...dayObj };
          delete copyDay[worker.id];
          if (Object.keys(copyDay).length > 0) {
            nextAttendance[k] = copyDay;
          }
        } else {
          nextAttendance[k] = dayObj;
        }
      }
      return {
        ...prev,
        workers: prev.workers.filter((w) => w.id !== worker.id),
        attendance: nextAttendance,
      };
    });

    showToast(`"${worker.name}" çıkarıldı`, true);
  };

  /* --- Geri Al & Onay --- */

  const handleUndo = () => {
    const snap = lastDeleted;
    if (!snap) return;
    setLastDeleted(null);

    if (snap.type === 'project') {
      const projectSnap = snap;
      setState((prev) => {
        if (prev.projects.some((p) => p.id === projectSnap.project.id)) return prev;
        const nextProjects = [...prev.projects];
        nextProjects.splice(Math.min(projectSnap.index, nextProjects.length), 0, projectSnap.project);
        return {
          ...prev,
          projects: nextProjects,
          reports: { ...prev.reports, ...projectSnap.reports },
          attendance: { ...prev.attendance, ...projectSnap.attendance },
          activeProjectId: projectSnap.wasActive
            ? projectSnap.project.id
            : prev.activeProjectId || projectSnap.project.id,
        };
      });
      showToast('Proje geri yüklendi');
    } else {
      const workerSnap = snap;
      setState((prev) => {
        if (prev.workers.some((w) => w.id === workerSnap.worker.id)) return prev;
        const restoredWorker: Worker = {
          ...workerSnap.worker,
          company: prev.companies.includes(workerSnap.worker.company)
            ? workerSnap.worker.company
            : prev.companies[0] || workerSnap.worker.company,
          team: prev.teams.includes(workerSnap.worker.team)
            ? workerSnap.worker.team
            : prev.teams[0] || workerSnap.worker.team,
        };
        const nextWorkers = [...prev.workers];
        nextWorkers.splice(Math.min(workerSnap.index, nextWorkers.length), 0, restoredWorker);
        const nextAtt = { ...prev.attendance };
        for (const [k, rec] of Object.entries(workerSnap.attendanceEntries)) {
          nextAtt[k] = { ...(nextAtt[k] || {}), [workerSnap.worker.id]: rec };
        }
        return { ...prev, workers: nextWorkers, attendance: nextAtt };
      });
      showToast('Personel geri yüklendi');
    }
  };

  const handleConfirmAccept = () => {
    if (!confirmDialog) return;
    if (confirmDialog.type === 'delete-project') executeDeleteProject(confirmDialog.project);
    else if (confirmDialog.type === 'delete-worker') executeDeleteWorker(confirmDialog.worker);
    else {
      setState(DEFAULT_STATE);
      setSelectedCompanyFilter('ALL');
      setSelectedTeamFilter('ALL');
      setLastDeleted(null);
      setBackupModalOpen(false);
      showToast('Varsayılan verilere sıfırlandı');
    }
    setConfirmDialog(null);
  };

  /* --- Firma / Ekip Yönetimi --- */

  const openCategoryManager = (type: 'company' | 'team') => {
    setCategoryModalType(type);
    setNewCategoryName('');
    setRenamingOld(null);
    setRenamingVal('');
    setDeletingCat(null);
    setReassignTarget('');
  };

  const categoryList = categoryModalType === 'company' ? state.companies : state.teams;

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newCategoryName.trim();
    if (!val || !categoryModalType) return;
    if (categoryList.some((x) => normalizeTR(x) === normalizeTR(val))) {
      showToast('Bu isim zaten kayıtlı');
      return;
    }
    if (categoryModalType === 'company') {
      setState((prev) => ({ ...prev, companies: [...prev.companies, val] }));
      setSelectedCompanyFilter(val);
    } else {
      setState((prev) => ({ ...prev, teams: [...prev.teams, val] }));
      setSelectedTeamFilter(val);
    }
    setNewCategoryName('');
    showToast('Eklendi');
  };

  const handleSaveRenameCategory = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!categoryModalType || !renamingOld) return;
    const val = renamingVal.trim();
    if (!val) {
      showToast('İsim boş bırakılamaz');
      return;
    }
    if (val === renamingOld) {
      setRenamingOld(null);
      setRenamingVal('');
      return;
    }
    if (categoryList.some((x) => normalizeTR(x) !== normalizeTR(renamingOld) && normalizeTR(x) === normalizeTR(val))) {
      showToast('Bu isim zaten mevcut');
      return;
    }
    if (categoryModalType === 'company') {
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) => (c === renamingOld ? val : c)),
        workers: prev.workers.map((w) => (w.company === renamingOld ? { ...w, company: val } : w)),
      }));
      if (selectedCompanyFilter === renamingOld) setSelectedCompanyFilter(val);
    } else {
      setState((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => (t === renamingOld ? val : t)),
        workers: prev.workers.map((w) => (w.team === renamingOld ? { ...w, team: val } : w)),
      }));
      if (selectedTeamFilter === renamingOld) setSelectedTeamFilter(val);
    }
    setRenamingOld(null);
    setRenamingVal('');
    showToast('İsim güncellendi');
  };

  const handleConfirmDeleteCategory = () => {
    if (!categoryModalType || !deletingCat) return;
    const fallbackTarget = categoryList.find((x) => x !== deletingCat);
    const target =
      reassignTarget && reassignTarget !== deletingCat && categoryList.includes(reassignTarget)
        ? reassignTarget
        : fallbackTarget;
    if (!target) {
      showToast('En az bir kayıt kalmalıdır');
      return;
    }
    if (categoryModalType === 'company') {
      setState((prev) => ({
        ...prev,
        companies: prev.companies.filter((c) => c !== deletingCat),
        workers: prev.workers.map((w) => (w.company === deletingCat ? { ...w, company: target } : w)),
      }));
      if (selectedCompanyFilter === deletingCat) setSelectedCompanyFilter('ALL');
    } else {
      setState((prev) => ({
        ...prev,
        teams: prev.teams.filter((t) => t !== deletingCat),
        workers: prev.workers.map((w) => (w.team === deletingCat ? { ...w, team: target } : w)),
      }));
      if (selectedTeamFilter === deletingCat) setSelectedTeamFilter('ALL');
    }
    setDeletingCat(null);
    setReassignTarget('');
    showToast('Silindi ve personeller aktarıldı');
  };

  /* --- JSON Yedek --- */

  const handleExportJSON = () => {
    const payload = JSON.stringify({ app: 'PMPP Saha', version: 5, exportedAt: new Date().toISOString(), data: state }, null, 2);
    downloadTextFile(`pmpp-saha-yedek-${getTodayISO()}.json`, payload, 'application/json;charset=utf-8;');
    showToast('JSON yedek indirildi');
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => {
      showToast('Yedek dosyası okunamadı');
    };
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result));
        const candidate = isPlainObject(parsed) && 'data' in parsed ? parsed.data : parsed;
        if (!isValidBackupObject(candidate)) {
          showToast('Geçersiz yedek dosyası');
          return;
        }
        const normalized = validateAndNormalizeState(candidate);
        if (!normalized) {
          showToast('Geçersiz yedek dosyası');
          return;
        }
        setState(normalized);
        setSelectedCompanyFilter('ALL');
        setSelectedTeamFilter('ALL');
        setLastDeleted(null);
        setBackupModalOpen(false);
        showToast('Yedek geri yüklendi');
      } catch {
        showToast('JSON dosyası okunamadı');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  /* --- Render --- */

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 antialiased overflow-x-hidden pb-28">
      <header className="sticky top-0 z-30 bg-gray-900/95 backdrop-blur-md border-b border-gray-800">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center font-extrabold text-white text-sm flex-shrink-0">
              PM
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white">PMPP Saha</h1>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/25">
                  Ukurtcu
                </span>
              </div>
              <p className="text-xs text-gray-400 truncate max-w-[180px] sm:max-w-xs">
                {activeProject ? activeProject.name : 'Aktif Proje Seçilmedi'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              aria-label="Yedekleme ve veri yönetimi"
              className="px-2.5 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-gray-200 border border-gray-700"
            >
              Yedek
            </button>
            <button
              type="button"
              onClick={() => setConfirmDialog({ type: 'reset-all' })}
              aria-label="Tüm verileri sıfırla"
              className="p-2 rounded-xl bg-gray-800 hover:bg-red-900/50 text-gray-300 hover:text-red-300 border border-gray-700"
            >
              ↺
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* 1. PROJE PORTFÖYÜ */}
        {state.activeTab === 'portfolio' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white">Proje Portföyü</h2>
                <p className="text-xs text-gray-400">Silmek için kartı sağa veya sola kaydırın</p>
              </div>
              <button
                type="button"
                onClick={openNewProjectModal}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl flex-shrink-0"
              >
                + Yeni Proje
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-gray-800/80 p-1 rounded-xl border border-gray-700/60">
              <button
                type="button"
                onClick={() => {
                  setOpenSwipeId(null);
                  setState((prev) => ({ ...prev, portfolioFilter: 'all' }));
                }}
                className={
                  'py-2 text-xs font-semibold rounded-lg ' +
                  (state.portfolioFilter === 'all' ? 'bg-gray-700 text-white shadow' : 'text-gray-400')
                }
              >
                Tümü ({projectCounts.all})
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenSwipeId(null);
                  setState((prev) => ({ ...prev, portfolioFilter: 'active' }));
                }}
                className={
                  'py-2 text-xs font-semibold rounded-lg ' +
                  (state.portfolioFilter === 'active' ? 'bg-gray-700 text-white shadow' : 'text-gray-400')
                }
              >
                Aktif ({projectCounts.active})
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenSwipeId(null);
                  setState((prev) => ({ ...prev, portfolioFilter: 'completed' }));
                }}
                className={
                  'py-2 text-xs font-semibold rounded-lg ' +
                  (state.portfolioFilter === 'completed' ? 'bg-gray-700 text-white shadow' : 'text-gray-400')
                }
              >
                Eski ({projectCounts.completed})
              </button>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="bg-gray-800 border border-dashed border-gray-700 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm text-gray-300">Bu filtrede proje yok.</p>
                <button
                  type="button"
                  onClick={openNewProjectModal}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white"
                >
                  + Yeni Proje Ekle
                </button>
              </div>
            ) : (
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
                    onEdit={openEditProjectModal}
                    onRequestDelete={(proj) => setConfirmDialog({ type: 'delete-project', project: proj })}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* 2. GÜNLÜK RAPOR */}
        {state.activeTab === 'report' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-lg font-bold text-white">Günlük Saha Raporu</h2>
                <p className="text-xs text-gray-400">{activeProject ? activeProject.name : 'Aktif proje seçilmedi'}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(buildReportText());
                    showToast(ok ? 'Rapor kopyalandı' : 'Kopyalama başarısız');
                  }}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-xl"
                >
                  Kopyala
                </button>
                <button
                  type="button"
                  onClick={() => handleShareText(`Günlük Rapor - ${formatDateTR(reportDate)}`, buildReportText())}
                  className="bg-gray-800 hover:bg-gray-700 text-gray-100 border border-gray-700 text-xs font-semibold px-3 py-2 rounded-xl"
                >
                  Paylaş
                </button>
              </div>
            </div>

            {!activeProject && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-200">
                <span>Aktif proje seçili değil. Kayıtlar &quot;Genel&quot; altında tutulur.</span>
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeTab: 'portfolio' }))}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 font-semibold whitespace-nowrap"
                >
                  Portföye Git
                </button>
              </div>
            )}

            <div className="bg-gray-800 border border-gray-700/80 rounded-2xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">Rapor Tarihi</label>
                  <input
                    type="date"
                    value={reportDate}
                    onChange={(e) => {
                      if (e.target.value) setReportDate(e.target.value);
                    }}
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
                    {WEATHER_OPTIONS.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-700/60">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-gray-300">Sıcaklık (°C)</label>
                  {hasSubZeroRisk && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                      ❄️ Don Riski
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['tempDay', 'tempNight'] as const).map((field) => (
                    <div key={field} className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                      <span className="block text-[11px] text-gray-400 mb-1.5">
                        {field === 'tempDay' ? 'Gündüz / Ortalama (°C)' : 'Gece / En Düşük (°C)'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleTempSign(field)}
                          aria-label="İşaret değiştir"
                          className="px-2.5 py-2 rounded-lg bg-gray-800 text-blue-400 font-bold text-sm border border-gray-700"
                        >
                          ±
                        </button>
                        <button
                          type="button"
                          onClick={() => stepTemp(field, -1)}
                          aria-label="1 derece azalt"
                          className="px-2.5 py-2 rounded-lg bg-gray-800 text-gray-200 font-bold text-sm border border-gray-700"
                        >
                          −
                        </button>
                        <input
                          type="text"
                          inputMode="text"
                          placeholder={field === 'tempDay' ? '-4.5' : '-12'}
                          value={currentReport[field]}
                          onChange={(e) => updateReportField(field, sanitizeTemperatureInput(e.target.value))}
                          className="w-full text-center font-bold text-base bg-gray-800 border border-gray-600 rounded-lg py-1.5 px-2 text-white"
                        />
                        <button
                          type="button"
                          onClick={() => stepTemp(field, 1)}
                          aria-label="1 derece artır"
                          className="px-2.5 py-2 rounded-lg bg-gray-800 text-gray-200 font-bold text-sm border border-gray-700"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-gray-800 border border-gray-700/80 rounded-2xl p-4 space-y-4">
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
                onClick={() => showToast('Rapor kaydedildi')}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm"
              >
                Raporu Kaydet
              </button>
            </div>
          </section>
        )}

        {/* 3. PUANTAJ */}
        {state.activeTab === 'timesheet' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white">Puantaj</h2>
                <p className="text-xs text-gray-400 truncate max-w-[210px] sm:max-w-sm">
                  {activeProject ? `Proje: ${activeProject.name}` : 'Aktif proje seçilmedi'}
                </p>
              </div>
              <button
                type="button"
                onClick={openNewWorkerModal}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl flex-shrink-0"
              >
                + Personel Ekle
              </button>
            </div>

            {!activeProject && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-amber-200">
                <span>Aktif proje seçili değil. Puantaj &quot;Genel&quot; altında tutulur.</span>
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeTab: 'portfolio' }))}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 font-semibold whitespace-nowrap"
                >
                  Portföye Git
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 bg-gray-800/80 p-1 rounded-xl border border-gray-700/60">
              <button
                type="button"
                onClick={() => setTsViewMode('daily')}
                className={
                  'py-2 text-xs font-semibold rounded-lg ' +
                  (tsViewMode === 'daily' ? 'bg-gray-700 text-white shadow' : 'text-gray-400')
                }
              >
                Günlük Giriş
              </button>
              <button
                type="button"
                onClick={() => setTsViewMode('monthly')}
                className={
                  'py-2 text-xs font-semibold rounded-lg ' +
                  (tsViewMode === 'monthly' ? 'bg-gray-700 text-white shadow' : 'text-gray-400')
                }
              >
                Aylık Özet
              </button>
            </div>

            <div className="bg-gray-800 border border-gray-700/80 rounded-2xl p-4 space-y-3">
              {tsViewMode === 'daily' ? (
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">Puantaj Tarihi</label>
                  <input
                    type="date"
                    value={tsDate}
                    onChange={(e) => handleTsDateChange(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1.5">Özet Ayı</label>
                  <input
                    type="month"
                    value={tsMonth}
                    onChange={(e) => {
                      if (e.target.value) setTsMonth(e.target.value);
                    }}
                    className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-blue-400">Firma</label>
                    <button
                      type="button"
                      onClick={() => openCategoryManager('company')}
                      className="text-[11px] font-semibold text-blue-400"
                    >
                      Yönet / Ekle
                    </button>
                  </div>
                  <select
                    value={selectedCompanyFilter}
                    onChange={(e) => setSelectedCompanyFilter(e.target.value)}
                    className="w-full bg-gray-900 border border-blue-500/40 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    <option value="ALL">Tüm Firmalar ({state.companies.length})</option>
                    {state.companies.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-amber-400">Ekip</label>
                    <button
                      type="button"
                      onClick={() => openCategoryManager('team')}
                      className="text-[11px] font-semibold text-amber-400"
                    >
                      Yönet / Ekle
                    </button>
                  </div>
                  <select
                    value={selectedTeamFilter}
                    onChange={(e) => setSelectedTeamFilter(e.target.value)}
                    className="w-full bg-gray-900 border border-amber-500/40 rounded-xl px-3 py-2.5 text-sm text-white"
                  >
                    <option value="ALL">Tüm Ekipler ({state.teams.length})</option>
                    {state.teams.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-700/60">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(buildTimesheetText());
                    showToast(ok ? 'Puantaj kopyalandı' : 'Kopyalama başarısız');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-900 hover:bg-gray-700 text-gray-200 border border-gray-700"
                >
                  Kopyala
                </button>
                <button
                  type="button"
                  onClick={() => handleShareText('Puantaj Özeti', buildTimesheetText())}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-900 hover:bg-gray-700 text-gray-200 border border-gray-700"
                >
                  Paylaş
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                >
                  Excel (CSV)
                </button>
              </div>
            </div>

            {tsViewMode === 'daily' ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-gray-800 border border-gray-700/70 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">İşaretli</span>
                    <span className="text-lg font-extrabold text-white block">
                      {dailyStats.markedCount}/{dailyStats.totalWorkers}
                    </span>
                  </div>
                  <div className="bg-gray-800 border border-gray-700/70 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">Adam-Gün</span>
                    <span className="text-lg font-extrabold text-emerald-400 block">
                      {dailyStats.totalManDays.toFixed(1)}
                    </span>
                  </div>
                  <div className="bg-gray-800 border border-gray-700/70 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">Mesai</span>
                    <span className="text-lg font-extrabold text-amber-400 block">
                      {dailyStats.totalOvertime} sa
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 bg-gray-800 border border-gray-700/70 rounded-xl px-3 py-2">
                  <span className="text-xs text-gray-400">
                    {dailyStats.totalWorkers === 0
                      ? 'Personel yok'
                      : dailyStats.unmarkedCount > 0
                        ? `${dailyStats.unmarkedCount} kişi işaretlenmedi`
                        : 'Tümü işaretli'}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearFilteredDay}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-gray-900 text-gray-300 border border-gray-700"
                    >
                      Temizle
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkAllPresent}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    >
                      ✓ Tam (1.0)
                    </button>
                  </div>
                </div>

                {filteredWorkers.length === 0 ? (
                  <div className="bg-gray-800 border border-dashed border-gray-700 rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm text-gray-300">Bu filtreye uyan personel bulunamadı.</p>
                    <div className="flex justify-center gap-2">
                      {(selectedCompanyFilter !== 'ALL' || selectedTeamFilter !== 'ALL') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCompanyFilter('ALL');
                            setSelectedTeamFilter('ALL');
                          }}
                          className="px-3.5 py-2 rounded-xl bg-gray-700 text-xs font-semibold text-white"
                        >
                          Filtreleri Temizle
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openNewWorkerModal}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white"
                      >
                        + Personel Ekle
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredWorkers.map((worker) => {
                      const rec = dayAttendance[worker.id] || { status: null, overtime: 0 };
                      return (
                        <div key={worker.id} className="bg-gray-800 border border-gray-700/80 rounded-2xl p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-sm font-bold text-white truncate">{worker.name}</h4>
                                {rec.status === null && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-700 text-gray-300">
                                    İşaretlenmedi
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-400">{worker.role}</p>
                            </div>
                            <div className="flex gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditWorkerModal(worker)}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-gray-300 bg-gray-900 border border-gray-700"
                              >
                                Düzenle
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDialog({ type: 'delete-worker', worker })}
                                aria-label={`${worker.name} personelini sil`}
                                className="px-2 py-1 rounded-lg text-xs font-bold text-gray-400 hover:text-red-400"
                              >
                                ✕
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="bg-blue-500/10 border border-blue-500/25 rounded-xl px-2.5 py-1.5">
                              <span className="block text-[10px] font-semibold uppercase text-blue-400">Firma</span>
                              <select
                                value={worker.company}
                                onChange={(e) => handleUpdateAffiliation(worker.id, 'company', e.target.value)}
                                className="w-full bg-transparent text-xs font-semibold text-blue-100 focus:outline-none mt-0.5"
                              >
                                {state.companies.map((c) => (
                                  <option key={c} value={c} className="bg-gray-900 text-white">{c}</option>
                                ))}
                              </select>
                            </div>
                            <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl px-2.5 py-1.5">
                              <span className="block text-[10px] font-semibold uppercase text-amber-400">Ekip</span>
                              <select
                                value={worker.team}
                                onChange={(e) => handleUpdateAffiliation(worker.id, 'team', e.target.value)}
                                className="w-full bg-transparent text-xs font-semibold text-amber-100 focus:outline-none mt-0.5"
                              >
                                {state.teams.map((t) => (
                                  <option key={t} value={t} className="bg-gray-900 text-white">{t}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-700/60">
                            <div className="flex items-center gap-1.5">
                              {([1, 0.5, 0] as const).map((val) => (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() => handleSetAttendance(worker.id, val)}
                                  className={
                                    'px-3 py-1.5 rounded-xl text-xs font-bold ' +
                                    (rec.status === val
                                      ? val === 1
                                        ? 'bg-emerald-600 text-white'
                                        : val === 0.5
                                          ? 'bg-amber-600 text-white'
                                          : 'bg-red-600 text-white'
                                      : 'bg-gray-900 text-gray-400 border border-gray-700')
                                  }
                                >
                                  {val === 1 ? 'Tam (1.0)' : val === 0.5 ? 'Yarım (0.5)' : 'Yok (0)'}
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-1.5 bg-gray-900 border border-gray-700 rounded-xl px-2 py-1">
                              <span className="text-[11px] text-gray-400">Mesai:</span>
                              <button
                                type="button"
                                onClick={() => handleChangeOvertime(worker.id, -1)}
                                aria-label="Mesai azalt"
                                className="w-6 h-6 rounded-lg bg-gray-800 text-gray-200 font-bold text-xs"
                              >
                                −
                              </button>
                              <span className="text-xs font-bold text-amber-400 min-w-[28px] text-center">
                                {rec.overtime}s
                              </span>
                              <button
                                type="button"
                                onClick={() => handleChangeOvertime(worker.id, 1)}
                                aria-label="Mesai artır"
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
                )}
              </>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-gray-800 border border-gray-700/70 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">Kayıtlı Gün</span>
                    <span className="text-lg font-extrabold text-white block">{monthlySummary.recordedDayCount}</span>
                  </div>
                  <div className="bg-gray-800 border border-gray-700/70 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">Toplam AG</span>
                    <span className="text-lg font-extrabold text-emerald-400 block">
                      {monthlySummary.totals.manDays.toFixed(1)}
                    </span>
                  </div>
                  <div className="bg-gray-800 border border-gray-700/70 rounded-2xl p-3 text-center">
                    <span className="block text-[11px] text-gray-400">Mesai</span>
                    <span className="text-lg font-extrabold text-amber-400 block">
                      {monthlySummary.totals.overtime} sa
                    </span>
                  </div>
                </div>

                {monthlySummary.rows.length === 0 ? (
                  <div className="bg-gray-800 border border-dashed border-gray-700 rounded-2xl p-8 text-center text-sm text-gray-300">
                    Bu filtrede listelenecek personel yok.
                  </div>
                ) : (
                  <div className="bg-gray-800 border border-gray-700/80 rounded-2xl overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-gray-900 border-b border-gray-700 text-[11px] text-gray-400 uppercase">
                          <th className="py-2.5 px-3">Personel</th>
                          <th className="py-2.5 px-2 text-center">T</th>
                          <th className="py-2.5 px-2 text-center">Y</th>
                          <th className="py-2.5 px-2 text-center">Yok</th>
                          <th className="py-2.5 px-2 text-right">AG</th>
                          <th className="py-2.5 px-3 text-right">Mesai</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-700/60">
                        {monthlySummary.rows.map((r) => (
                          <tr key={r.worker.id}>
                            <td className="py-2.5 px-3 font-semibold text-white whitespace-nowrap">{r.worker.name}</td>
                            <td className="py-2.5 px-2 text-center text-emerald-400 font-semibold">{r.fullDays}</td>
                            <td className="py-2.5 px-2 text-center text-amber-400 font-semibold">{r.halfDays}</td>
                            <td className="py-2.5 px-2 text-center text-red-400 font-semibold">{r.absentDays}</td>
                            <td className="py-2.5 px-2 text-right text-white font-bold">{r.totalManDays.toFixed(1)}</td>
                            <td className="py-2.5 px-3 text-right text-amber-300 font-bold">{r.totalOvertime}s</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Alt Menü */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-gray-900/95 backdrop-blur-md border-t border-gray-800 pb-safe">
        <div className="max-w-2xl mx-auto grid grid-cols-3 px-2 py-2.5">
          {([
            ['portfolio', 'Portföy'],
            ['report', 'Günlük Rapor'],
            ['timesheet', 'Puantaj'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setOpenSwipeId(null);
                setState((prev) => ({ ...prev, activeTab: key }));
              }}
              className={'py-1.5 text-xs font-bold ' + (state.activeTab === key ? 'text-blue-400' : 'text-gray-400')}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      {/* MODAL: Proje Ekle / Düzenle */}
      <Modal
        isOpen={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title={editingProjectId ? 'Projeyi Düzenle' : 'Yeni Proje Ekle'}
      >
        <form onSubmit={handleSaveProject} className="space-y-3">
          <input
            type="text"
            value={projName}
            onChange={(e) => setProjName(e.target.value)}
            placeholder="Proje Adı"
            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
          />
          <input
            type="text"
            value={projLoc}
            onChange={(e) => setProjLoc(e.target.value)}
            placeholder="Konum / Şantiye"
            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
          />
          <input
            type="text"
            value={projDateRange}
            onChange={(e) => setProjDateRange(e.target.value)}
            placeholder="Tarih Aralığı"
            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
          />
          <select
            value={projStatus}
            onChange={(e) => {
              const next = e.target.value as 'active' | 'completed';
              setProjStatus(next);
              if (next === 'completed') setProjProgress(100);
              else if (projProgress === 100) setProjProgress(90);
            }}
            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
          >
            <option value="active">Devam Eden Aktif İş</option>
            <option value="completed">Eski İş / Tamamlandı</option>
          </select>
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-3 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-gray-300 font-semibold">Fiziki İlerleme</span>
              <span className="text-blue-400 font-bold">%{projStatus === 'completed' ? 100 : projProgress}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              disabled={projStatus === 'completed'}
              value={projStatus === 'completed' ? 100 : projProgress}
              onChange={(e) => setProjProgress(Number(e.target.value))}
              className="w-full accent-blue-500"
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setProjectModalOpen(false)}
              className="flex-1 py-2.5 rounded-xl bg-gray-700 text-sm font-semibold"
            >
              Vazgeç
            </button>
            <button type="submit" className="flex-1 py-2.5 rounded-xl bg-blue-600 text-sm font-semibold text-white">
              {editingProjectId ? 'Güncelle' : 'Ekle'}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Personel Ekle / Düzenle */}
      <Modal
        isOpen={workerModalOpen}
        onClose={() => setWorkerModalOpen(false)}
        title={editingWorkerId ? 'Personeli Düzenle' : 'Yeni Personel Ekle'}
      >
        <form onSubmit={handleSaveWorker} className="space-y-3">
          <input
            type="text"
            value={workerName}
            onChange={(e) => setWorkerName(e.target.value)}
            placeholder="Ad Soyad"
            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
          />
          <input
            type="text"
            value={workerRole}
            onChange={(e) => setWorkerRole(e.target.value)}
            placeholder="Görev / Unvan"
            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={workerCompany}
              onChange={(e) => setWorkerCompany(e.target.value)}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white"
            >
              {state.companies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={workerTeam}
              onChange={(e) => setWorkerTeam(e.target.value)}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white"
            >
              {state.teams.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setWorkerModalOpen(false)}
              className="flex-1 py-2.5 rounded-xl bg-gray-700 text-sm font-semibold"
            >
              Vazgeç
            </button>
            <button type="submit" className="flex-1 py-2.5 rounded-xl bg-blue-600 text-sm font-semibold text-white">
              Kaydet
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL: Firma / Ekip Yönetimi */}
      <Modal
        isOpen={categoryModalType !== null}
        onClose={() => setCategoryModalType(null)}
        title={categoryModalType === 'company' ? 'Firma Yönetimi' : 'Ekip Yönetimi'}
      >
        <div className="space-y-3">
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder={categoryModalType === 'company' ? 'Yeni Firma Adı' : 'Yeni Ekip Adı'}
              className="flex-1 bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold">
              Ekle
            </button>
          </form>

          {deletingCat && (
            <div className="bg-red-900/40 border border-red-500/40 rounded-xl p-3 space-y-2">
              <p className="text-xs text-red-200">
                &quot;{deletingCat}&quot; silinsin mi? Personellerin aktarılacağı grup:
              </p>
              <select
                value={reassignTarget}
                onChange={(e) => setReassignTarget(e.target.value)}
                className="w-full bg-gray-900 border border-red-500/40 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                {categoryList
                  .filter((x) => x !== deletingCat)
                  .map((x) => (
                    <option key={x} value={x}>{x}</option>
                  ))}
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingCat(null)}
                  className="flex-1 py-1.5 rounded-lg bg-gray-700 text-xs font-semibold"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteCategory}
                  className="flex-1 py-1.5 rounded-lg bg-red-600 text-xs font-semibold text-white"
                >
                  Aktar &amp; Sil
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {categoryList.map((item) => (
              <div
                key={item}
                className="bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
              >
                {renamingOld === item ? (
                  <form onSubmit={handleSaveRenameCategory} className="flex items-center gap-2 w-full">
                    <input
                      type="text"
                      value={renamingVal}
                      onChange={(e) => setRenamingVal(e.target.value)}
                      className="flex-1 bg-gray-800 border border-blue-500 rounded-lg px-2 py-1 text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 rounded bg-emerald-600 text-xs font-semibold text-white"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingOld(null)}
                      className="px-2 py-1 rounded bg-gray-700 text-xs"
                    >
                      İptal
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="text-xs font-semibold text-white truncate">{item}</span>
                    <div className="flex gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setDeletingCat(null);
                          setRenamingOld(item);
                          setRenamingVal(item);
                        }}
                        className="px-2 py-1 rounded text-[11px] bg-gray-800 text-gray-300"
                      >
                        Ad
                      </button>
                      <button
                        type="button"
                        disabled={categoryList.length <= 1}
                        onClick={() => {
                          const others = categoryList.filter((x) => x !== item);
                          setRenamingOld(null);
                          setDeletingCat(item);
                          setReassignTarget(others[0] || '');
                        }}
                        className="px-2 py-1 rounded text-[11px] bg-gray-800 text-red-400 disabled:opacity-30"
                      >
                        Sil
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* MODAL: JSON Yedek */}
      <Modal isOpen={backupModalOpen} onClose={() => setBackupModalOpen(false)} title="Veri Yedekleme">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-center text-xs">
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-2.5">
              <div className="text-base font-bold text-white">{state.projects.length}</div>
              <div className="text-gray-400">Proje</div>
            </div>
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-2.5">
              <div className="text-base font-bold text-white">{state.workers.length}</div>
              <div className="text-gray-400">Personel</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportJSON}
            className="w-full py-2.5 rounded-xl bg-blue-600 text-sm font-semibold text-white"
          >
            JSON Yedek İndir
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJSON}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 rounded-xl bg-gray-700 text-sm font-semibold text-white"
          >
            JSON Yedek Yükle
          </button>
          <button
            type="button"
            onClick={() => {
              setBackupModalOpen(false);
              setConfirmDialog({ type: 'reset-all' });
            }}
            className="w-full py-2 rounded-xl bg-red-900/40 border border-red-700/60 text-xs font-semibold text-red-200"
          >
            Tüm Verileri Sıfırla
          </button>
        </div>
      </Modal>

      {/* MODAL: Onay */}
      <Modal
        isOpen={confirmDialog !== null}
        onClose={() => setConfirmDialog(null)}
        maxWidthClass="max-w-sm"
        borderClass="border-red-500/40"
        title={
          confirmDialog?.type === 'delete-project'
            ? 'Projeyi Sil'
            : confirmDialog?.type === 'delete-worker'
              ? 'Personeli Çıkar'
              : 'Tüm Verileri Sıfırla'
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-200">
            {confirmDialog?.type === 'delete-project' &&
              `"${confirmDialog.project.name}" projesini silmek istediğinize emin misiniz?`}
            {confirmDialog?.type === 'delete-worker' &&
              `"${confirmDialog.worker.name}" personelini çıkarmak istediğinize emin misiniz?`}
            {confirmDialog?.type === 'reset-all' &&
              'Tüm kayıtlar silinerek varsayılan örneklere dönülecektir. Emin misiniz?'}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmDialog(null)}
              className="flex-1 py-2.5 rounded-xl bg-gray-700 text-sm font-semibold"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={handleConfirmAccept}
              className="flex-1 py-2.5 rounded-xl bg-red-600 text-sm font-semibold text-white"
            >
              Evet
            </button>
          </div>
        </div>
      </Modal>

      {/* Bildirim Çubuğu */}
      {toast && (
        <div className="fixed top-16 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 bg-gray-800 border border-gray-600 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-2xl max-w-md w-full justify-between">
            <span>{toast.message}</span>
            {toast.canUndo && lastDeleted && (
              <button
                type="button"
                onClick={handleUndo}
                className="text-blue-400 font-bold uppercase px-2 py-1 rounded bg-blue-500/15"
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

export function App() {
  return (
    <AppErrorBoundary>
      <PmppSahaApp />
    </AppErrorBoundary>
  );
}