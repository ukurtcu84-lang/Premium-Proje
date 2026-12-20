import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  collection, doc, onSnapshot, setDoc, addDoc, updateDoc, deleteDoc, query, where
} from 'firebase/firestore';
import {
  CalendarDays, CloudSun, Users, Tractor, FileText,
  Save, Lock, Plus, Trash2, CheckCircle2, FileDown,
  ChevronLeft, ChevronRight, RotateCcw, AlertTriangle,
  HardHat, Zap, Wrench, Image as ImageIcon, X,
  BarChart3, Loader2, Maximize2, Thermometer, Archive,
  Building2, Check, Edit3
} from 'lucide-react';

// ==========================================
// GENEL YARDIMCILAR (HTML ESCAPE, STORAGE, SICAKLIK, PUANTAJ, GÖRSEL)
// ==========================================

/**
 * Yerel saat dilimine göre bugünün tarihini YYYY-MM-DD formatında döndürür.
 */
const getTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Yerel saat dilimine göre aktif ayı YYYY-MM formatında döndürür.
 */
const getCurrentMonthStr = () => getTodayStr().slice(0, 7);

/**
 * YYYY-MM-DD formatındaki tarihi yerel tarih nesnesine çevirir (UTC kaymasını önler).
 */
const parseLocalDate = (dateStr) => {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

/**
 * YYYY-MM-DD tarihini gün sayısı kadar ileri/geri kaydırır.
 */
const shiftDate = (dateStr, deltaDays) => {
  const dt = parseLocalDate(dateStr) || new Date();
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * YYYY-MM ayını ay sayısı kadar ileri/geri kaydırır.
 */
const shiftMonth = (monthStr, deltaMonths) => {
  const [y, m] = (monthStr || getCurrentMonthStr()).split('-').map(Number);
  const dt = new Date(y, m - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
};

/**
 * Uzun Türkçe tarih metni döndürür (Örn: 20 Aralık 2026).
 */
const formatDisplayDate = (dateStr) => {
  const dt = parseLocalDate(dateStr);
  if (!dt) return '';
  return dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
};

/**
 * Ay başlığını döndürür (Örn: Aralık 2026).
 */
const formatMonthLabel = (monthStr) => {
  const [y, m] = (monthStr || getCurrentMonthStr()).split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
};

/**
 * Seçilen aydaki tüm günlerin listesini üretir.
 */
const getMonthDays = (monthStr) => {
  const [y, m] = (monthStr || getCurrentMonthStr()).split('-').map(Number);
  const totalDays = new Date(y, m, 0).getDate();
  const list = [];
  for (let day = 1; day <= totalDays; day++) {
    const dt = new Date(y, m - 1, day);
    const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const weekdayShort = dt.toLocaleDateString('tr-TR', { weekday: 'short' });
    const isWeekend = dt.getDay() === 0 || dt.getDay() === 6;
    list.push({ day, dateStr, weekdayShort, isWeekend });
  }
  return list;
};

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
 * Benzersiz kısa kimlik üretir.
 */
const genId = (prefix = 'id') => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Karşılaştırmalar için metni normalize eder.
 */
const normalizeName = (str) => (str || '').trim().toLocaleLowerCase('tr-TR');

/**
 * localStorage güvenli okuma/yazma yardımcıları (çevrimdışı mod desteği).
 */
const readLocal = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    console.error(`localStorage okuma hatası (${key}):`, err);
    return fallback;
  }
};

const writeLocal = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(`localStorage yazma hatası (${key}):`, err);
    return false;
  }
};

/**
 * Kullanıcı sıcaklık girdisini temizler: eksi işareti ve ondalık nokta/virgülü destekler.
 */
const sanitizeTemperature = (raw) => {
  if (raw === null || raw === undefined) return '';
  let val = String(raw).replace(',', '.');
  const isNegative = val.startsWith('-');
  val = val.replace(/[^0-9.]/g, '');
  const dotIdx = val.indexOf('.');
  if (dotIdx !== -1) {
    val = val.slice(0, dotIdx + 1) + val.slice(dotIdx + 1).replace(/\./g, '');
  }
  return (isNegative ? '-' : '') + val;
};

/**
 * Sıcaklık string değerini sayısal değere çevirir (geçersizse null döner, 0 geçerlidir).
 */
const parseTemperature = (temp) => {
  if (temp === '' || temp === '-' || temp === null || temp === undefined) return null;
  const num = parseFloat(String(temp).replace(',', '.'));
  return Number.isFinite(num) ? num : null;
};

/**
 * Puantaj satırındaki direkt ve indirekt personel sayılarını çıkarır.
 * (Önceki yalnızca tek "count" alanı içeren kayıtları geriye dönük uyumlu olarak Direkt sayar.)
 */
const extractPersonnelCounts = (p) => {
  if (!p) {
    return { direct: '', indirect: '', directNum: 0, indirectNum: 0, totalNum: 0 };
  }
  const hasSplit = p.direct !== undefined || p.indirect !== undefined;
  if (hasSplit) {
    const directClean = p.direct === null || p.direct === undefined ? '' : String(p.direct).replace(/[^0-9]/g, '');
    const indirectClean = p.indirect === null || p.indirect === undefined ? '' : String(p.indirect).replace(/[^0-9]/g, '');
    const directNum = directClean === '' ? 0 : (parseInt(directClean, 10) || 0);
    const indirectNum = indirectClean === '' ? 0 : (parseInt(indirectClean, 10) || 0);
    return {
      direct: directClean === '' ? '' : String(directNum),
      indirect: indirectClean === '' ? '' : String(indirectNum),
      directNum,
      indirectNum,
      totalNum: directNum + indirectNum
    };
  }
  // Eski tekil "count" kaydını Direkt personel olarak yorumla
  const legacyClean = p.count === null || p.count === undefined ? '' : String(p.count).replace(/[^0-9]/g, '');
  const legacyNum = legacyClean === '' ? 0 : (parseInt(legacyClean, 10) || 0);
  return {
    direct: legacyClean === '' ? '' : String(legacyNum),
    indirect: '',
    directNum: legacyNum,
    indirectNum: 0,
    totalNum: legacyNum
  };
};

/**
 * Bir rapor kaydındaki en düşük, en yüksek ve ortalama sıcaklığı (eski tekil kayıtlarla uyumlu) çıkarır.
 */
const extractReportTemps = (rep) => {
  if (!rep) return { minNum: null, maxNum: null, avgNum: null, minStr: '', maxStr: '', isLegacy: false };
  const minRaw = rep.tempMin;
  const maxRaw = rep.tempMax;
  const minNum = parseTemperature(minRaw);
  const maxNum = parseTemperature(maxRaw);

  if (minNum === null && maxNum === null) {
    const legacyNum = parseTemperature(rep.temperature);
    if (legacyNum !== null) {
      const legacyStr = String(rep.temperature).replace(',', '.');
      return { minNum: legacyNum, maxNum: legacyNum, avgNum: legacyNum, minStr: legacyStr, maxStr: legacyStr, isLegacy: true };
    }
    return { minNum: null, maxNum: null, avgNum: null, minStr: '', maxStr: '', isLegacy: false };
  }

  const avgNum = (minNum !== null && maxNum !== null)
    ? (minNum + maxNum) / 2
    : (minNum !== null ? minNum : maxNum);

  return {
    minNum,
    maxNum,
    avgNum,
    minStr: minNum !== null ? String(minRaw).replace(',', '.') : '',
    maxStr: maxNum !== null ? String(maxRaw).replace(',', '.') : '',
    isLegacy: false
  };
};

/**
 * Hava durumu seçenekleri ve ikon/etiket eşlemesi.
 */
const WEATHER_OPTIONS = [
  { value: 'Güneşli', label: '☀️ Güneşli', short: '☀️' },
  { value: 'Parçalı Bulutlu', label: '⛅ Parçalı Bulutlu', short: '⛅' },
  { value: 'Bulutlu', label: '☁️ Bulutlu', short: '☁️' },
  { value: 'Rüzgarlı', label: '💨 Rüzgarlı', short: '💨' },
  { value: 'Yağmurlu', label: '🌧️ Yağmurlu', short: '🌧️' },
  { value: 'Fırtınalı', label: '⛈️ Fırtınalı', short: '⛈️' },
  { value: 'Karlı', label: '❄️ Karlı', short: '❄️' },
  { value: 'Sisli', label: '🌫️ Sisli', short: '🌫️' }
];

const getWeatherEmoji = (weather) => {
  return WEATHER_OPTIONS.find(w => w.value === weather)?.short || '☀️';
};

/**
 * Galeriden seçilen fotoğrafı A4 baskıya uygun netlikte sıkıştırır.
 * (Firestore 1MB doküman sınırını ve localStorage kotasını korumak için optimize edilmiştir.)
 */
const compressImageFile = (file, maxDimension = 1000, quality = 0.68) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width >= height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        } catch (err) {
          reject(err);
        }
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
};

/**
 * Yazdırma penceresindeki tüm görsellerin yüklenmesini bekler ve print diyaloğunu açar.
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

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      printWindow.focus();
      printWindow.print();
    } catch (err) {
      console.error('Yazdırma başlatılamadı:', err);
    }
  };

  setTimeout(() => {
    try {
      const imgs = Array.from(printWindow.document.images || []);
      if (imgs.length === 0) {
        triggerPrint();
        return;
      }
      let loadedCount = 0;
      const done = () => {
        loadedCount += 1;
        if (loadedCount >= imgs.length) triggerPrint();
      };
      imgs.forEach(img => {
        if (img.complete) done();
        else {
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        }
      });
      setTimeout(triggerPrint, 1800);
    } catch {
      triggerPrint();
    }
  }, 200);
};

// ==========================================
// ANA BİLEŞEN
// ==========================================

export default function DailyReportModule({ activeProject, appId, user, db, isOfflineMode, t }) {
  const projectId = activeProject?.id;
  const useLocal = !user || !db || isOfflineMode;

  // Görünüm sekmeleri
  const [viewMode, setViewMode] = useState('daily'); // 'daily' | 'monthly'
  const [monthlyTab, setMonthlyTab] = useState('weather'); // 'weather' | 'personnel'
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr());
  const [showAllWeatherDays, setShowAllWeatherDays] = useState(false);

  // Temel veri state'leri
  const [reports, setReports] = useState([]);
  const [reportsLoaded, setReportsLoaded] = useState(false);
  const [masterConfig, setMasterConfig] = useState({ personnelMaster: [], equipmentMaster: [] });
  const [configLoaded, setConfigLoaded] = useState(false);
  const [photos, setPhotos] = useState([]);

  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [isLoading, setIsLoading] = useState(false);
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);

  // Bildirim (Toast) ve Özel Onay Modalı
  const [toast, setToast] = useState({ message: '', type: 'success' });
  const toastTimerRef = useRef(null);
  const [confirmModal, setConfirmModal] = useState(null);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  // Form state'leri (seçili gün)
  const [weather, setWeather] = useState('Güneşli');
  const [tempMin, setTempMin] = useState('');
  const [tempMax, setTempMax] = useState('');
  const [personnel, setPersonnel] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [worksCivil, setWorksCivil] = useState('');
  const [worksElectrical, setWorksElectrical] = useState('');
  const [worksMechanical, setWorksMechanical] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState('all'); // 'all' | 'civil' | 'electrical' | 'mechanical' | 'general'
  const [isClosed, setIsClosed] = useState(false);

  // Kalıcı liste (Master) yeni öğe giriş state'leri
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newEquipmentName, setNewEquipmentName] = useState('');
  const [newEquipmentCompany, setNewEquipmentCompany] = useState('');
  const [editingEqCompanyId, setEditingEqCompanyId] = useState(null);
  const [editingEqCompanyValue, setEditingEqCompanyValue] = useState('');
  const [showArchivedPersonnel, setShowArchivedPersonnel] = useState(false);
  const [showArchivedEquipment, setShowArchivedEquipment] = useState(false);

  // Form kirli/başlatıldı takibi
  const initializedKeyRef = useRef('');
  const isDirtyRef = useRef(false);
  const photoInputRef = useRef(null);

  // localStorage anahtarları
  const lsReportsKey = projectId ? `dr_reports_${projectId}` : null;
  const lsConfigKey = projectId ? `dr_config_${projectId}` : null;
  const lsPhotosKey = (projectId && selectedDate) ? `dr_photos_${projectId}_${selectedDate}` : null;
  const currentReportKey = (projectId && selectedDate) ? `${projectId}_${selectedDate}` : null;

  // Toast yardımcısı
  const showToast = useCallback((message, type = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast({ message: '', type: 'success' });
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // ==========================================
  // VERİ DİNLEME (FIRESTORE / ÇEVRİMDIŞI LOCALSTORAGE)
  // ==========================================

  // 1. Günlük raporları dinle
  useEffect(() => {
    if (!projectId) return;
    setReportsLoaded(false);

    if (useLocal) {
      setReports(readLocal(lsReportsKey, []));
      setReportsLoaded(true);
      return;
    }

    const reportsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'dailyReports');
    const unsub = onSnapshot(
      reportsRef,
      (snapshot) => {
        const allData = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        setReports(allData.filter(r => r.projectId === projectId));
        setReportsLoaded(true);
      },
      (err) => {
        console.error('Günlük rapor okuma hatası:', err);
        setReportsLoaded(true);
        showToast('Raporlar yüklenirken hata oluştu.', 'error');
      }
    );
    return () => unsub();
  }, [projectId, useLocal, appId, db, user, lsReportsKey, showToast]);

  // 2. Kalıcı firma/ekip ve makine/ekipman listesini (master config) dinle
  useEffect(() => {
    if (!projectId) return;
    setConfigLoaded(false);

    if (useLocal) {
      setMasterConfig(readLocal(lsConfigKey, { personnelMaster: [], equipmentMaster: [] }));
      setConfigLoaded(true);
      return;
    }

    const configRef = doc(db, 'artifacts', appId, 'users', user.uid, 'dailyReportConfigs', projectId);
    const unsub = onSnapshot(
      configRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setMasterConfig({
            personnelMaster: Array.isArray(data.personnelMaster) ? data.personnelMaster : [],
            equipmentMaster: Array.isArray(data.equipmentMaster) ? data.equipmentMaster : []
          });
        } else {
          setMasterConfig({ personnelMaster: [], equipmentMaster: [] });
        }
        setConfigLoaded(true);
      },
      (err) => {
        console.error('Kalıcı liste okuma hatası:', err);
        setConfigLoaded(true);
      }
    );
    return () => unsub();
  }, [projectId, useLocal, appId, db, user, lsConfigKey]);

  // 3. Seçili günün fotoğraflarını dinle
  useEffect(() => {
    if (!projectId || !selectedDate || !currentReportKey) return;

    if (useLocal) {
      setPhotos(readLocal(lsPhotosKey, []));
      return;
    }

    const photosRef = collection(db, 'artifacts', appId, 'users', user.uid, 'dailyReportPhotos');
    const q = query(photosRef, where('reportKey', '==', currentReportKey));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setPhotos(list);
      },
      (err) => {
        console.error('Fotoğraf okuma hatası:', err);
        showToast('Fotoğraflar yüklenemedi.', 'error');
      }
    );
    return () => unsub();
  }, [projectId, selectedDate, currentReportKey, useLocal, appId, db, user, lsPhotosKey, showToast]);

  // ==========================================
  // SEÇİLİ TARİHE GÖRE FORMU DOLDURMA & OTOMATİK LİSTE SENKRONİZASYONU
  // ==========================================

  useEffect(() => {
    initializedKeyRef.current = '';
    isDirtyRef.current = false;
    setEditingEqCompanyId(null);
  }, [projectId, selectedDate]);

  useEffect(() => {
    if (!projectId || !reportsLoaded || !configLoaded) return;

    const formKey = `${projectId}_${selectedDate}`;
    if (initializedKeyRef.current === formKey && isDirtyRef.current) return;

    const currentReport = reports.find(r => r.date === selectedDate);
    const activePersonnelMaster = (masterConfig.personnelMaster || []).filter(item => item.active !== false);
    const activeEquipmentMaster = (masterConfig.equipmentMaster || []).filter(item => item.active !== false);

    if (currentReport) {
      const closed = Boolean(currentReport.isClosed);
      setWeather(currentReport.weather || 'Güneşli');
      const temps = extractReportTemps(currentReport);
      setTempMin(temps.minStr);
      setTempMax(temps.maxStr);

      // Puantaj satırlarını yükle (Direkt / İndirekt ayrımı ve eski kayıtlarla uyumlu)
      const savedPersonnel = (currentReport.personnel || []).map(p => {
        const counts = extractPersonnelCounts(p);
        return {
          id: p.id || genId('p'),
          masterId: p.masterId || null,
          company: p.company || '',
          direct: counts.direct,
          indirect: counts.indirect
        };
      });

      if (!closed) {
        activePersonnelMaster.forEach(masterItem => {
          const exists = savedPersonnel.some(
            p => (p.masterId && p.masterId === masterItem.id) || normalizeName(p.company) === normalizeName(masterItem.company)
          );
          if (!exists) {
            savedPersonnel.push({
              id: genId('p'),
              masterId: masterItem.id,
              company: masterItem.company,
              direct: '',
              indirect: ''
            });
          }
        });
      }
      setPersonnel(savedPersonnel);

      // Makine satırlarını yükle (firma bilgisi ve durum dahil)
      const savedEquipment = (currentReport.equipment || []).map(e => {
        const masterMatch = activeEquipmentMaster.find(
          m => (e.masterId && m.id === e.masterId) || normalizeName(m.name) === normalizeName(e.name)
        );
        return {
          id: e.id || genId('e'),
          masterId: e.masterId || masterMatch?.id || null,
          name: e.name || '',
          company: e.company !== undefined && e.company !== '' ? e.company : (masterMatch?.company || ''),
          count: e.count !== undefined && e.count !== null && e.count !== '' ? String(e.count) : '1',
          status: e.status || 'active',
          faultNote: e.faultNote || ''
        };
      });

      if (!closed) {
        activeEquipmentMaster.forEach(masterItem => {
          const exists = savedEquipment.some(e => {
            if (e.masterId && e.masterId === masterItem.id) return true;
            return (
              normalizeName(e.name) === normalizeName(masterItem.name) &&
              normalizeName(e.company) === normalizeName(masterItem.company)
            );
          });
          if (!exists) {
            savedEquipment.push({
              id: genId('e'),
              masterId: masterItem.id,
              name: masterItem.name,
              company: masterItem.company || '',
              count: '1',
              status: 'active',
              faultNote: ''
            });
          }
        });
      }
      setEquipment(savedEquipment);

      // Disiplin bazlı imalatlar
      setWorksCivil(currentReport.worksCivil || '');
      setWorksElectrical(currentReport.worksElectrical || '');
      setWorksMechanical(currentReport.worksMechanical || '');
      setGeneralNotes(
        currentReport.generalNotes !== undefined
          ? currentReport.generalNotes
          : (currentReport.notes || '')
      );
      setIsClosed(closed);
    } else {
      setWeather('Güneşli');
      setTempMin('');
      setTempMax('');
      setPersonnel(
        activePersonnelMaster.map(m => ({
          id: genId('p'),
          masterId: m.id,
          company: m.company,
          direct: '',
          indirect: ''
        }))
      );
      setEquipment(
        activeEquipmentMaster.map(m => ({
          id: genId('e'),
          masterId: m.id,
          name: m.name,
          company: m.company || '',
          count: '1',
          status: 'active',
          faultNote: ''
        }))
      );
      setWorksCivil('');
      setWorksElectrical('');
      setWorksMechanical('');
      setGeneralNotes('');
      setIsClosed(false);
    }

    initializedKeyRef.current = formKey;
  }, [projectId, selectedDate, reports, masterConfig, reportsLoaded, configLoaded]);

  // ==========================================
  // MASTER LİSTE KAYDETME (FİRMA/EKİP & MAKİNE/EKİPMAN)
  // ==========================================

  const persistMasterConfig = async (nextConfig) => {
    setMasterConfig(nextConfig);
    if (useLocal) {
      writeLocal(lsConfigKey, nextConfig);
      return true;
    }
    try {
      const configRef = doc(db, 'artifacts', appId, 'users', user.uid, 'dailyReportConfigs', projectId);
      await setDoc(configRef, { ...nextConfig, updatedAt: Date.now() }, { merge: true });
      return true;
    } catch (err) {
      console.error('Kalıcı liste kaydedilemedi:', err);
      showToast('Liste güncellenirken hata oluştu.', 'error');
      return false;
    }
  };

  // --- Puantaj Firma/Ekip Master İşlemleri ---
  const handleAddMasterCompany = async () => {
    const trimmed = newCompanyName.trim();
    if (!trimmed) return;
    if (isClosed) return showToast('Günü kapatılmış rapor değiştirilemez.', 'warning');

    const existing = masterConfig.personnelMaster.find(m => normalizeName(m.company) === normalizeName(trimmed));
    let targetItem;
    let nextMaster;

    if (existing) {
      if (existing.active !== false) {
        showToast('Bu firma/ekip zaten aktif listede bulunuyor.', 'warning');
        return;
      }
      targetItem = { ...existing, company: trimmed, active: true };
      nextMaster = masterConfig.personnelMaster.map(m => m.id === existing.id ? targetItem : m);
    } else {
      targetItem = { id: genId('pm'), company: trimmed, active: true, createdAt: Date.now() };
      nextMaster = [...masterConfig.personnelMaster, targetItem];
    }

    const ok = await persistMasterConfig({ ...masterConfig, personnelMaster: nextMaster });
    if (ok) {
      setNewCompanyName('');
      isDirtyRef.current = true;
      setPersonnel(prev => {
        if (prev.some(p => (p.masterId && p.masterId === targetItem.id) || normalizeName(p.company) === normalizeName(targetItem.company))) {
          return prev;
        }
        return [...prev, { id: genId('p'), masterId: targetItem.id, company: targetItem.company, direct: '', indirect: '' }];
      });
      showToast(`"${trimmed}" eklendi. Artık her gün otomatik gelecek.`);
    }
  };

  const requestRemoveCompany = (row) => {
    if (isClosed) return;
    setConfirmModal({
      title: 'Firma / Ekibi Kaldır',
      message: `"${row.company}" kalıcı listeden kaldırılsın mı? Geçmiş tarihli raporlardaki puantaj kayıtları korunur; bugünden itibaren yeni günlerde otomatik gelmez.`,
      confirmLabel: 'Evet, Kaldır',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmModal(null);
        isDirtyRef.current = true;
        setPersonnel(prev => prev.filter(p => p.id !== row.id));
        const nextMaster = masterConfig.personnelMaster.map(m => {
          if ((row.masterId && m.id === row.masterId) || normalizeName(m.company) === normalizeName(row.company)) {
            return { ...m, active: false, removedAt: Date.now() };
          }
          return m;
        });
        await persistMasterConfig({ ...masterConfig, personnelMaster: nextMaster });
        showToast(`"${row.company}" aktif listeden kaldırıldı.`, 'info');
      }
    });
  };

  const handleRestoreCompany = async (masterItem) => {
    const nextMaster = masterConfig.personnelMaster.map(m =>
      m.id === masterItem.id ? { ...m, active: true } : m
    );
    const ok = await persistMasterConfig({ ...masterConfig, personnelMaster: nextMaster });
    if (ok && !isClosed) {
      isDirtyRef.current = true;
      setPersonnel(prev => {
        if (prev.some(p => (p.masterId && p.masterId === masterItem.id) || normalizeName(p.company) === normalizeName(masterItem.company))) {
          return prev;
        }
        return [...prev, { id: genId('p'), masterId: masterItem.id, company: masterItem.company, direct: '', indirect: '' }];
      });
      showToast(`"${masterItem.company}" tekrar aktif edildi.`);
    }
  };

  // --- Makine / Ekipman Master İşlemleri (Firma Bilgisi Dahil) ---
  const handleAddMasterEquipment = async () => {
    const trimmedName = newEquipmentName.trim();
    const trimmedCompany = newEquipmentCompany.trim();
    if (!trimmedName) return;
    if (isClosed) return showToast('Günü kapatılmış rapor değiştirilemez.', 'warning');

    // Aynı makine adı farklı firmalara ait olabileceği için (ad + firma) bazında kontrol yapılır
    const existing = masterConfig.equipmentMaster.find(
      m => normalizeName(m.name) === normalizeName(trimmedName) &&
           normalizeName(m.company) === normalizeName(trimmedCompany)
    );
    let targetItem;
    let nextMaster;

    if (existing) {
      if (existing.active !== false) {
        showToast('Bu makine/ekipman (aynı firma için) zaten aktif listede bulunuyor.', 'warning');
        return;
      }
      targetItem = { ...existing, name: trimmedName, company: trimmedCompany, active: true };
      nextMaster = masterConfig.equipmentMaster.map(m => m.id === existing.id ? targetItem : m);
    } else {
      targetItem = {
        id: genId('em'),
        name: trimmedName,
        company: trimmedCompany,
        active: true,
        createdAt: Date.now()
      };
      nextMaster = [...masterConfig.equipmentMaster, targetItem];
    }

    const ok = await persistMasterConfig({ ...masterConfig, equipmentMaster: nextMaster });
    if (ok) {
      setNewEquipmentName('');
      setNewEquipmentCompany('');
      isDirtyRef.current = true;
      setEquipment(prev => {
        if (prev.some(e =>
          (e.masterId && e.masterId === targetItem.id) ||
          (normalizeName(e.name) === normalizeName(targetItem.name) &&
           normalizeName(e.company) === normalizeName(targetItem.company))
        )) {
          return prev;
        }
        return [
          ...prev,
          {
            id: genId('e'),
            masterId: targetItem.id,
            name: targetItem.name,
            company: targetItem.company || '',
            count: '1',
            status: 'active',
            faultNote: ''
          }
        ];
      });
      showToast(`"${trimmedName}" eklendi. Artık her gün otomatik listelenecek.`);
    }
  };

  /**
   * Mevcut bir makinenin ait olduğu firma bilgisini satır içinden günceller
   * (hem seçili günün satırında hem de kalıcı listede güncellenir).
   */
  const saveEquipmentCompany = async (row) => {
    if (isClosed) return;
    const nextCompany = editingEqCompanyValue.trim();
    isDirtyRef.current = true;
    setEquipment(prev => prev.map(e => e.id === row.id ? { ...e, company: nextCompany } : e));
    setEditingEqCompanyId(null);
    setEditingEqCompanyValue('');

    const hasMasterMatch = masterConfig.equipmentMaster.some(
      m => (row.masterId && m.id === row.masterId) ||
           (normalizeName(m.name) === normalizeName(row.name) &&
            normalizeName(m.company) === normalizeName(row.company))
    );

    if (hasMasterMatch) {
      const nextMaster = masterConfig.equipmentMaster.map(m => {
        if ((row.masterId && m.id === row.masterId) ||
            (normalizeName(m.name) === normalizeName(row.name) &&
             normalizeName(m.company) === normalizeName(row.company))) {
          return { ...m, company: nextCompany };
        }
        return m;
      });
      await persistMasterConfig({ ...masterConfig, equipmentMaster: nextMaster });
    }
    showToast('Firma bilgisi güncellendi.', 'info');
  };

  const requestRemoveEquipment = (row) => {
    if (isClosed) return;
    const desc = row.company ? `${row.name} (${row.company})` : row.name;
    setConfirmModal({
      title: 'Makine / Ekipmanı Kaldır',
      message: `"${desc}" kalıcı listeden kaldırılsın mı? Geçmiş raporlar korunur; yeni günlerde otomatik gelmez.`,
      confirmLabel: 'Evet, Kaldır',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmModal(null);
        isDirtyRef.current = true;
        setEquipment(prev => prev.filter(e => e.id !== row.id));
        const nextMaster = masterConfig.equipmentMaster.map(m => {
          if ((row.masterId && m.id === row.masterId) ||
              (normalizeName(m.name) === normalizeName(row.name) &&
               normalizeName(m.company) === normalizeName(row.company))) {
            return { ...m, active: false, removedAt: Date.now() };
          }
          return m;
        });
        await persistMasterConfig({ ...masterConfig, equipmentMaster: nextMaster });
        showToast(`"${desc}" aktif listeden kaldırıldı.`, 'info');
      }
    });
  };

  const handleRestoreEquipment = async (masterItem) => {
    const nextMaster = masterConfig.equipmentMaster.map(m =>
      m.id === masterItem.id ? { ...m, active: true } : m
    );
    const ok = await persistMasterConfig({ ...masterConfig, equipmentMaster: nextMaster });
    if (ok && !isClosed) {
      isDirtyRef.current = true;
      setEquipment(prev => {
        if (prev.some(e =>
          (e.masterId && e.masterId === masterItem.id) ||
          (normalizeName(e.name) === normalizeName(masterItem.name) &&
           normalizeName(e.company) === normalizeName(masterItem.company))
        )) {
          return prev;
        }
        return [
          ...prev,
          {
            id: genId('e'),
            masterId: masterItem.id,
            name: masterItem.name,
            company: masterItem.company || '',
            count: '1',
            status: 'active',
            faultNote: ''
          }
        ];
      });
      showToast(`"${masterItem.name}" tekrar aktif edildi.`);
    }
  };

  // ==========================================
  // GÜNLÜK SATIR GÜNCELLEME İŞLEMLERİ
  // ==========================================

  const toggleTempSign = (setter) => {
    if (isClosed) return;
    isDirtyRef.current = true;
    setter(prev => {
      if (!prev) return '-';
      if (prev === '-') return '';
      return prev.startsWith('-') ? prev.slice(1) : `-${prev}`;
    });
  };

  const updatePersonnelField = (id, field, val) => {
    const cleaned = val === '' ? '' : String(val).replace(/[^0-9]/g, '');
    isDirtyRef.current = true;
    setPersonnel(prev => prev.map(p => p.id === id ? { ...p, [field]: cleaned } : p));
  };

  const updateEquipmentField = (id, field, value) => {
    isDirtyRef.current = true;
    setEquipment(prev => prev.map(e => {
      if (e.id !== id) return e;
      if (field === 'status' && value !== 'fault') {
        return { ...e, status: value, faultNote: '' };
      }
      return { ...e, [field]: value };
    }));
  };

  // ==========================================
  // FOTOĞRAF EKLEME / AÇIKLAMA / SİLME İŞLEMLERİ
  // ==========================================

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || !projectId || !currentReportKey) return;
    if (isClosed) {
      showToast('Günü kapatılmış rapora fotoğraf eklenemez.', 'warning');
      return;
    }

    setIsUploadingPhotos(true);
    let addedCount = 0;

    try {
      const prepared = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        try {
          const dataUrl = await compressImageFile(file, 1000, 0.68);
          prepared.push({
            projectId,
            date: selectedDate,
            reportKey: currentReportKey,
            dataUrl,
            caption: '',
            createdAt: Date.now() + prepared.length
          });
        } catch (err) {
          console.error('Görsel sıkıştırma hatası:', err);
        }
      }

      if (prepared.length === 0) {
        showToast('Eklenebilecek geçerli bir görsel bulunamadı.', 'warning');
        return;
      }

      if (useLocal) {
        const existing = readLocal(lsPhotosKey, []);
        const newItems = prepared.map(item => ({ id: genId('ph'), ...item }));
        const nextList = [...existing, ...newItems];
        const ok = writeLocal(lsPhotosKey, nextList);
        if (!ok) {
          showToast('Cihaz depolama alanı dolu. Daha az veya küçük fotoğraf deneyin.', 'error');
          return;
        }
        setPhotos(nextList);
        addedCount = newItems.length;
      } else {
        const photosRef = collection(db, 'artifacts', appId, 'users', user.uid, 'dailyReportPhotos');
        for (const item of prepared) {
          await addDoc(photosRef, item);
          addedCount += 1;
        }
      }

      if (addedCount > 0) {
        showToast(`${addedCount} fotoğraf eklendi.`);
      }
    } catch (err) {
      console.error('Fotoğraf yükleme hatası:', err);
      showToast('Fotoğraf yüklenirken bir hata oluştu.', 'error');
    } finally {
      setIsUploadingPhotos(false);
    }
  };

  const handlePhotoCaptionChange = (photoId, value) => {
    setPhotos(prev => prev.map(ph => ph.id === photoId ? { ...ph, caption: value } : ph));
  };

  const persistPhotoCaption = async (photoId, value) => {
    if (isClosed) return;
    if (useLocal) {
      const existing = readLocal(lsPhotosKey, []);
      const nextList = existing.map(ph => ph.id === photoId ? { ...ph, caption: value } : ph);
      writeLocal(lsPhotosKey, nextList);
      return;
    }
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'dailyReportPhotos', photoId), {
        caption: value
      });
    } catch (err) {
      console.error('Fotoğraf açıklaması kaydedilemedi:', err);
      showToast('Açıklama güncellenemedi.', 'error');
    }
  };

  const requestDeletePhoto = (photo) => {
    if (isClosed || !photo) return;
    setConfirmModal({
      title: 'Fotoğrafı Sil',
      message: 'Bu fotoğraf günlük rapordan kalıcı olarak silinsin mi?',
      confirmLabel: 'Evet, Sil',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmModal(null);
        if (useLocal) {
          const existing = readLocal(lsPhotosKey, []);
          const nextList = existing.filter(ph => ph.id !== photo.id);
          writeLocal(lsPhotosKey, nextList);
          setPhotos(nextList);
          showToast('Fotoğraf silindi.', 'info');
          return;
        }
        try {
          await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'dailyReportPhotos', photo.id));
          showToast('Fotoğraf silindi.', 'info');
        } catch (err) {
          console.error('Fotoğraf silme hatası:', err);
          showToast('Fotoğraf silinirken hata oluştu.', 'error');
        }
      }
    });
  };

  // ==========================================
  // RAPOR KAYDETME & GÜNÜ KAPATMA
  // ==========================================

  const handleSaveReport = async (closeDay = false) => {
    if (isClosed) {
      showToast(t?.dayClosedMsg || 'Günü kapatılmış rapor değiştirilemez.', 'warning');
      return;
    }
    if (!projectId) return;

    const minNum = parseTemperature(tempMin);
    const maxNum = parseTemperature(tempMax);
    if (minNum !== null && maxNum !== null && minNum > maxNum) {
      showToast(`En düşük sıcaklık (${minNum}°C), en yüksek sıcaklıktan (${maxNum}°C) büyük olamaz.`, 'warning');
      return;
    }

    setIsLoading(true);
    const reportId = `${projectId}_${selectedDate}`;
    const cleanedMin = tempMin === '-' ? '' : sanitizeTemperature(tempMin);
    const cleanedMax = tempMax === '-' ? '' : sanitizeTemperature(tempMax);
    const avgCompat = (minNum !== null && maxNum !== null)
      ? String(Math.round(((minNum + maxNum) / 2) * 10) / 10)
      : (cleanedMax || cleanedMin);

    const combinedSummary = [
      worksCivil.trim() && `[İnşaat]\n${worksCivil.trim()}`,
      worksElectrical.trim() && `[Elektrik]\n${worksElectrical.trim()}`,
      worksMechanical.trim() && `[Mekanik]\n${worksMechanical.trim()}`,
      generalNotes.trim() && `[Genel Notlar]\n${generalNotes.trim()}`
    ].filter(Boolean).join('\n\n');

    const reportData = {
      id: reportId,
      projectId,
      date: selectedDate,
      weather,
      tempMin: cleanedMin,
      tempMax: cleanedMax,
      temperature: avgCompat, // Geriye dönük uyumluluk alanı
      personnel: personnel.map(p => {
        const counts = extractPersonnelCounts(p);
        return {
          id: p.id,
          masterId: p.masterId || null,
          company: p.company,
          direct: counts.direct,
          indirect: counts.indirect,
          // Geriye dönük uyumluluk için toplam değer
          count: (counts.totalNum > 0 || counts.direct !== '' || counts.indirect !== '')
            ? String(counts.totalNum)
            : ''
        };
      }),
      equipment: equipment.map(e => ({
        id: e.id,
        masterId: e.masterId || null,
        name: e.name,
        company: (e.company || '').trim(),
        count: e.count === '' ? '1' : String(Math.max(0, parseInt(e.count, 10) || 0)),
        status: e.status || 'active',
        faultNote: e.status === 'fault' ? (e.faultNote || '') : ''
      })),
      worksCivil,
      worksElectrical,
      worksMechanical,
      generalNotes,
      notes: combinedSummary,
      photoCount: photos.length,
      isClosed: closeDay,
      updatedAt: Date.now()
    };

    try {
      if (useLocal) {
        const existing = readLocal(lsReportsKey, []);
        const existsIdx = existing.findIndex(r => r.date === selectedDate);
        const updatedList = existsIdx >= 0
          ? existing.map((r, i) => i === existsIdx ? reportData : r)
          : [...existing, reportData];
        const ok = writeLocal(lsReportsKey, updatedList);
        if (!ok) {
          showToast('Cihaz hafızası dolu, rapor kaydedilemedi.', 'error');
          return;
        }
        setReports(updatedList);
        setIsClosed(closeDay);
        isDirtyRef.current = false;
        showToast(closeDay ? 'Gün kapatıldı ve kilitlendi (Çevrimdışı).' : 'Rapor çevrimdışı kaydedildi.');
      } else {
        await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'dailyReports', reportId), reportData);
        setIsClosed(closeDay);
        isDirtyRef.current = false;
        showToast(closeDay ? 'Gün kapatıldı ve kilitlendi.' : 'Rapor başarıyla kaydedildi.');
      }
    } catch (error) {
      console.error('Rapor kaydetme hatası:', error);
      showToast('Kayıt sırasında hata oluştu!', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const requestCloseDay = () => {
    setConfirmModal({
      title: 'Günü Kapat (Kilitle)',
      message: `${formatDisplayDate(selectedDate)} tarihli raporu kapattıktan sonra üzerinde düzenleme yapılamaz ve fotoğraf eklenemez. Onaylıyor musunuz?`,
      confirmLabel: 'Evet, Kilitle',
      cancelLabel: 'Vazgeç',
      tone: 'dark',
      onConfirm: () => {
        setConfirmModal(null);
        handleSaveReport(true);
      }
    });
  };

  // ==========================================
  // ÖZET HESAPLAMALAR (GÜNLÜK & AYLIK)
  // ==========================================

  const personnelTotals = useMemo(() => {
    let direct = 0;
    let indirect = 0;
    personnel.forEach(p => {
      const counts = extractPersonnelCounts(p);
      direct += counts.directNum;
      indirect += counts.indirectNum;
    });
    return { direct, indirect, total: direct + indirect };
  }, [personnel]);

  const equipmentStats = useMemo(() => {
    let active = 0;
    let fault = 0;
    let idle = 0;
    equipment.forEach(e => {
      const c = Math.max(1, parseInt(e.count, 10) || 1);
      if (e.status === 'fault') fault += c;
      else if (e.status === 'idle') idle += c;
      else active += c;
    });
    return { active, fault, idle };
  }, [equipment]);

  // Firma otomatik tamamlama önerileri (puantaj firmaları + makine firmaları)
  const companySuggestions = useMemo(() => {
    const map = new Map();
    const push = (raw) => {
      const clean = (raw || '').trim();
      if (!clean) return;
      const key = normalizeName(clean);
      if (!map.has(key)) map.set(key, clean);
    };
    (masterConfig.personnelMaster || []).forEach(m => push(m.company));
    (masterConfig.equipmentMaster || []).forEach(m => push(m.company));
    personnel.forEach(p => push(p.company));
    equipment.forEach(e => push(e.company));
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [masterConfig, personnel, equipment]);

  const archivedPersonnelList = useMemo(
    () => (masterConfig.personnelMaster || []).filter(m => m.active === false),
    [masterConfig.personnelMaster]
  );

  const archivedEquipmentList = useMemo(
    () => (masterConfig.equipmentMaster || []).filter(m => m.active === false),
    [masterConfig.equipmentMaster]
  );

  const archivedCompanyNames = useMemo(
    () => new Set(archivedPersonnelList.map(m => normalizeName(m.company))),
    [archivedPersonnelList]
  );

  const archivedEquipmentKeys = useMemo(
    () => new Set(archivedEquipmentList.map(m => `${normalizeName(m.name)}||${normalizeName(m.company)}`)),
    [archivedEquipmentList]
  );

  // Seçilen ayın günleri ve raporları
  const monthDays = useMemo(() => getMonthDays(selectedMonth), [selectedMonth]);

  const monthReportsMap = useMemo(() => {
    const map = {};
    reports.forEach(r => {
      if (r.date && r.date.startsWith(selectedMonth)) {
        map[r.date] = r;
      }
    });
    return map;
  }, [reports, selectedMonth]);

  // Aylık Hava Durumu İstatistikleri (En Düşük / En Yüksek destekli)
  const monthlyWeatherData = useMemo(() => {
    const rows = monthDays.map(d => {
      const rep = monthReportsMap[d.dateStr];
      const temps = extractReportTemps(rep);
      return {
        ...d,
        hasReport: Boolean(rep),
        weather: rep?.weather || '',
        minStr: temps.minStr,
        maxStr: temps.maxStr,
        minNum: temps.minNum,
        maxNum: temps.maxNum,
        avgNum: temps.avgNum,
        isLegacy: temps.isLegacy,
        isClosed: Boolean(rep?.isClosed)
      };
    });

    const recorded = rows.filter(r => r.hasReport);
    const avgs = recorded.map(r => r.avgNum).filter(v => v !== null);
    const mins = recorded.map(r => r.minNum).filter(v => v !== null);
    const maxs = recorded.map(r => r.maxNum).filter(v => v !== null);

    const avgTemp = avgs.length > 0 ? (avgs.reduce((a, b) => a + b, 0) / avgs.length) : null;
    const avgMinTemp = mins.length > 0 ? (mins.reduce((a, b) => a + b, 0) / mins.length) : null;
    const avgMaxTemp = maxs.length > 0 ? (maxs.reduce((a, b) => a + b, 0) / maxs.length) : null;
    const lowestTemp = mins.length > 0 ? Math.min(...mins) : null;
    const highestTemp = maxs.length > 0 ? Math.max(...maxs) : null;
    const rainyDays = recorded.filter(r => r.weather === 'Yağmurlu' || r.weather === 'Fırtınalı').length;
    const snowyDays = recorded.filter(r => r.weather === 'Karlı').length;
    const freezingDays = recorded.filter(r =>
      (r.minNum !== null && r.minNum <= 0) || (r.minNum === null && r.maxNum !== null && r.maxNum <= 0)
    ).length;

    return {
      rows,
      recordedCount: recorded.length,
      avgTemp,
      avgMinTemp,
      avgMaxTemp,
      lowestTemp,
      highestTemp,
      rainyDays,
      snowyDays,
      freezingDays
    };
  }, [monthDays, monthReportsMap]);

  // Aylık Puantaj Matrisi (Direkt / İndirekt Ayrımı ile)
  const monthlyPersonnelData = useMemo(() => {
    const companyMap = new Map();

    monthDays.forEach(d => {
      const rep = monthReportsMap[d.dateStr];
      if (!rep || !Array.isArray(rep.personnel)) return;
      rep.personnel.forEach(p => {
        const name = (p.company || '').trim();
        if (!name) return;
        const key = normalizeName(name);
        const counts = extractPersonnelCounts(p);
        if (!companyMap.has(key)) {
          companyMap.set(key, {
            key,
            label: name,
            isArchived: archivedCompanyNames.has(key),
            byDate: {},
            totalDirect: 0,
            totalIndirect: 0,
            total: 0,
            daysWorked: 0
          });
        }
        const entry = companyMap.get(key);
        if (!entry.byDate[d.dateStr]) {
          entry.byDate[d.dateStr] = { direct: 0, indirect: 0, total: 0 };
        }
        entry.byDate[d.dateStr].direct += counts.directNum;
        entry.byDate[d.dateStr].indirect += counts.indirectNum;
        entry.byDate[d.dateStr].total += counts.totalNum;
      });
    });

    (masterConfig.personnelMaster || [])
      .filter(m => m.active !== false)
      .forEach(m => {
        const key = normalizeName(m.company);
        if (!companyMap.has(key)) {
          companyMap.set(key, {
            key,
            label: m.company,
            isArchived: false,
            byDate: {},
            totalDirect: 0,
            totalIndirect: 0,
            total: 0,
            daysWorked: 0
          });
        }
      });

    const dailyTotals = {};
    let grandDirect = 0;
    let grandIndirect = 0;
    let grandTotal = 0;
    let peakDay = null;

    const companies = Array.from(companyMap.values()).map(entry => {
      let totalDirect = 0;
      let totalIndirect = 0;
      let total = 0;
      let daysWorked = 0;
      monthDays.forEach(d => {
        const cell = entry.byDate[d.dateStr];
        if (cell && cell.total > 0) {
          totalDirect += cell.direct;
          totalIndirect += cell.indirect;
          total += cell.total;
          daysWorked += 1;
          if (!dailyTotals[d.dateStr]) {
            dailyTotals[d.dateStr] = { direct: 0, indirect: 0, total: 0 };
          }
          dailyTotals[d.dateStr].direct += cell.direct;
          dailyTotals[d.dateStr].indirect += cell.indirect;
          dailyTotals[d.dateStr].total += cell.total;
        }
      });
      grandDirect += totalDirect;
      grandIndirect += totalIndirect;
      grandTotal += total;
      return { ...entry, totalDirect, totalIndirect, total, daysWorked };
    });

    companies.sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'tr'));

    let workedDaysCount = 0;
    monthDays.forEach(d => {
      const dt = dailyTotals[d.dateStr]?.total || 0;
      if (dt > 0) {
        workedDaysCount += 1;
        if (!peakDay || dt > peakDay.count) {
          peakDay = { day: d.day, dateStr: d.dateStr, count: dt };
        }
      }
    });

    const avgDaily = workedDaysCount > 0 ? grandTotal / workedDaysCount : 0;

    return {
      companies,
      dailyTotals,
      grandDirect,
      grandIndirect,
      grandTotal,
      workedDaysCount,
      avgDaily,
      peakDay
    };
  }, [monthDays, monthReportsMap, masterConfig.personnelMaster, archivedCompanyNames]);

  // ==========================================
  // PDF MOTORU 1: GÜNLÜK ŞANTİYE RAPORU (4 FOTO / A4 SAYFA)
  // ==========================================

  const handleExportDailyPDF = () => {
    const projectName = escapeHtml(activeProject?.name || 'Proje');
    const photoChunks = [];
    for (let i = 0; i < photos.length; i += 4) {
      photoChunks.push(photos.slice(i, i + 4));
    }

    const minNum = parseTemperature(tempMin);
    const maxNum = parseTemperature(tempMax);
    const minText = minNum !== null ? `${String(tempMin).replace(',', '.')} °C` : '-';
    const maxText = maxNum !== null ? `${String(tempMax).replace(',', '.')} °C` : '-';

    const equipmentStatusLabel = (status) => {
      if (status === 'fault') return '<span class="badge-fault">Arızalı</span>';
      if (status === 'idle') return '<span class="badge-idle">Pasif</span>';
      return '<span class="badge-active">Faal</span>';
    };

    const photoPagesHtml = photoChunks.map((chunk, pageIdx) => {
      const slots = [0, 1, 2, 3].map(slotIdx => {
        const photo = chunk[slotIdx];
        if (!photo) {
          return `<div class="photo-card photo-empty"></div>`;
        }
        const photoNumber = pageIdx * 4 + slotIdx + 1;
        return `
          <div class="photo-card">
            <div class="photo-frame">
              <img src="${photo.dataUrl}" alt="Foto ${photoNumber}" />
            </div>
            <div class="photo-caption">
              <strong>Foto #${photoNumber}</strong>${photo.caption ? ` — ${escapeHtml(photo.caption)}` : ''}
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="photo-page">
          <div class="photo-page-header">
            <div>
              <h2>${projectName}</h2>
              <p>GÜNLÜK RAPOR FOTOĞRAF EKİ — ${escapeHtml(formatDisplayDate(selectedDate))}</p>
            </div>
            <div class="page-tag">Ek Sayfa ${pageIdx + 1} / ${photoChunks.length}</div>
          </div>
          <div class="photo-grid">
            ${slots}
          </div>
        </div>
      `;
    }).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8" />
        <title>Günlük Rapor - ${escapeHtml(selectedDate)}</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; line-height: 1.45; margin: 0; padding: 0; }
          .report-page { padding: 4mm 2mm; }
          .header { text-align: center; border-bottom: 3px solid #1d4ed8; padding-bottom: 10px; margin-bottom: 14px; }
          .header h1 { margin: 0; color: #1e3a8a; font-size: 20px; text-transform: uppercase; letter-spacing: 0.4px; }
          .header p { margin: 4px 0 0 0; color: #64748b; font-size: 12px; font-weight: bold; letter-spacing: 1px; }

          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
          .info-table td { padding: 6px 10px; border: 1px solid #cbd5e1; font-size: 11.5px; }
          .bg-light { background-color: #f8fafc; color: #334155; }
          .temp-neg { color: #1d4ed8; font-weight: bold; }

          .section-title { font-size: 12.5px; font-weight: bold; color: #1e40af; border-bottom: 2px solid #cbd5e1; margin: 16px 0 7px 0; padding-bottom: 3px; text-transform: uppercase; }

          .data-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
          .data-table th, .data-table td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-size: 11px; vertical-align: top; }
          .data-table th { background-color: #f1f5f9; color: #334155; font-weight: bold; text-transform: uppercase; font-size: 10px; }
          .center { text-align: center !important; }
          .right { text-align: right !important; }
          .totals td { font-weight: bold; background-color: #e2e8f0; }

          .badge-active { display: inline-block; background: #dcfce7; color: #166534; padding: 2px 7px; border-radius: 99px; font-weight: bold; font-size: 9.5px; }
          .badge-fault { display: inline-block; background: #fee2e2; color: #991b1b; padding: 2px 7px; border-radius: 99px; font-weight: bold; font-size: 9.5px; }
          .badge-idle { display: inline-block; background: #f1f5f9; color: #475569; padding: 2px 7px; border-radius: 99px; font-weight: bold; font-size: 9.5px; }

          .discipline-grid { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
          .discipline-grid th { width: 135px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; font-size: 10.5px; text-transform: uppercase; vertical-align: top; }
          .discipline-grid td { border: 1px solid #cbd5e1; padding: 7px 9px; font-size: 11px; white-space: pre-wrap; min-height: 30px; }
          .d-civil { color: #1d4ed8; border-left: 4px solid #2563eb !important; }
          .d-elec { color: #b45309; border-left: 4px solid #f59e0b !important; }
          .d-mech { color: #0f766e; border-left: 4px solid #14b8a6 !important; }
          .d-gen { color: #334155; border-left: 4px solid #64748b !important; }

          .footer { margin-top: 32px; display: flex; justify-content: space-between; page-break-inside: avoid; break-inside: avoid; }
          .signature-box { width: 200px; text-align: center; }
          .signature-line { border-top: 1px solid #0f172a; margin-top: 40px; padding-top: 6px; font-size: 11.5px; font-weight: bold; }

          /* A4 SAYFASINA TAM 4 FOTOĞRAF SIĞACAK DÜZEN (2x2 GRID) */
          .photo-page {
            page-break-before: always;
            break-before: page;
            page-break-inside: avoid;
            break-inside: avoid;
            width: 100%;
            height: 274mm;
            display: flex;
            flex-direction: column;
            padding-top: 2mm;
          }
          .photo-page-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #1d4ed8;
            padding-bottom: 6px;
            margin-bottom: 6mm;
            flex-shrink: 0;
          }
          .photo-page-header h2 { margin: 0; font-size: 14px; color: #1e3a8a; text-transform: uppercase; }
          .photo-page-header p { margin: 2px 0 0 0; font-size: 10px; color: #64748b; font-weight: bold; }
          .page-tag { font-size: 10px; font-weight: bold; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; padding: 3px 8px; border-radius: 6px; }

          .photo-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            grid-template-rows: 1fr 1fr;
            gap: 5mm;
            flex: 1;
            min-height: 0;
          }
          .photo-card {
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            background: #ffffff;
            height: 121mm;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .photo-empty { border: 1px dashed #e2e8f0; background: #f8fafc; }
          .photo-frame {
            flex: 1;
            min-height: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #f8fafc;
            padding: 3px;
            overflow: hidden;
          }
          .photo-frame img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            display: block;
          }
          .photo-caption {
            border-top: 1px solid #e2e8f0;
            background: #f1f5f9;
            padding: 5px 8px;
            font-size: 10px;
            color: #1e293b;
            line-height: 1.3;
            min-height: 24px;
            flex-shrink: 0;
          }

          @media print {
            @page { size: A4 portrait; margin: 10mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="report-page">
          <div class="header">
            <h1>${projectName}</h1>
            <p>GÜNLÜK ŞANTİYE RAPORU</p>
          </div>

          <table class="info-table">
            <tr>
              <td class="bg-light" width="18%"><strong>Tarih:</strong></td>
              <td width="32%">${escapeHtml(formatDisplayDate(selectedDate))}</td>
              <td class="bg-light" width="18%"><strong>Rapor Durumu:</strong></td>
              <td width="32%">${isClosed ? 'Kapalı (Kilitli)' : 'Taslak'}</td>
            </tr>
            <tr>
              <td class="bg-light"><strong>Hava Durumu:</strong></td>
              <td>${getWeatherEmoji(weather)} ${escapeHtml(weather)}</td>
              <td class="bg-light"><strong>En Düşük / Yüksek:</strong></td>
              <td>
                <span class="${minNum !== null && minNum < 0 ? 'temp-neg' : ''}">${escapeHtml(minText)}</span>
                &nbsp;/&nbsp;
                <span class="${maxNum !== null && maxNum < 0 ? 'temp-neg' : ''}">${escapeHtml(maxText)}</span>
              </td>
            </tr>
          </table>

          <div class="section-title">1. Puantaj (Personel Mevcudu)</div>
          ${personnel.length > 0 ? `
            <table class="data-table">
              <thead>
                <tr>
                  <th>Taşeron / Firma / Ekip Adı</th>
                  <th class="center" style="width: 90px;">Direkt</th>
                  <th class="center" style="width: 90px;">İndirekt</th>
                  <th class="center" style="width: 95px;">Toplam</th>
                </tr>
              </thead>
              <tbody>
                ${personnel.map(p => {
                  const counts = extractPersonnelCounts(p);
                  return `
                    <tr>
                      <td>${escapeHtml(p.company || '-')}</td>
                      <td class="center">${counts.directNum}</td>
                      <td class="center">${counts.indirectNum}</td>
                      <td class="center"><strong>${counts.totalNum}</strong></td>
                    </tr>
                  `;
                }).join('')}
                <tr class="totals">
                  <td>TOPLAM PERSONEL</td>
                  <td class="center">${personnelTotals.direct}</td>
                  <td class="center">${personnelTotals.indirect}</td>
                  <td class="center">${personnelTotals.total}</td>
                </tr>
              </tbody>
            </table>
          ` : '<p style="font-size: 11px; color: #64748b;">Personel kaydı girilmemiş.</p>'}

          <div class="section-title">2. Makine ve Ekipman Durumu</div>
          ${equipment.length > 0 ? `
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 26%;">Makine / Ekipman</th>
                  <th style="width: 22%;">Ait Olduğu Firma</th>
                  <th class="center" style="width: 55px;">Adet</th>
                  <th class="center" style="width: 80px;">Durum</th>
                  <th>Arıza Bilgisi / Açıklama</th>
                </tr>
              </thead>
              <tbody>
                ${equipment.map(e => `
                  <tr>
                    <td>${escapeHtml(e.name || '-')}</td>
                    <td>${escapeHtml(e.company || '-')}</td>
                    <td class="center">${escapeHtml(e.count || '1')}</td>
                    <td class="center">${equipmentStatusLabel(e.status)}</td>
                    <td>${e.status === 'fault' ? escapeHtml(e.faultNote || 'Arıza detayı girilmedi.') : '-'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : '<p style="font-size: 11px; color: #64748b;">Makine/ekipman kaydı girilmemiş.</p>'}

          <div class="section-title">3. Günün İmalatları (Disiplin Bazında) ve Notlar</div>
          <table class="discipline-grid">
            <tr>
              <th class="d-civil">İnşaat İşleri</th>
              <td>${worksCivil.trim() ? escapeHtml(worksCivil) : '<span style="color:#94a3b8;">Kayıt girilmedi.</span>'}</td>
            </tr>
            <tr>
              <th class="d-elec">Elektrik İşleri</th>
              <td>${worksElectrical.trim() ? escapeHtml(worksElectrical) : '<span style="color:#94a3b8;">Kayıt girilmedi.</span>'}</td>
            </tr>
            <tr>
              <th class="d-mech">Mekanik İşler</th>
              <td>${worksMechanical.trim() ? escapeHtml(worksMechanical) : '<span style="color:#94a3b8;">Kayıt girilmedi.</span>'}</td>
            </tr>
            <tr>
              <th class="d-gen">Genel Notlar</th>
              <td>${generalNotes.trim() ? escapeHtml(generalNotes) : '<span style="color:#94a3b8;">Kayıt girilmedi.</span>'}</td>
            </tr>
          </table>

          ${photos.length > 0 ? `<p style="font-size: 10.5px; color: #475569; margin-top: 8px;"><em>Ek: ${photos.length} adet şantiye fotoğrafı.</em></p>` : ''}

          <div class="footer">
            <div class="signature-box">
              <div class="signature-line">Raporu Hazırlayan<br/><span style="font-size: 10px; font-weight: normal;">(Ad, Soyad, İmza)</span></div>
            </div>
            <div class="signature-box">
              <div class="signature-line">Şantiye Şefi / Yetkili<br/><span style="font-size: 10px; font-weight: normal;">(Ad, Soyad, İmza)</span></div>
            </div>
          </div>
        </div>

        ${photoPagesHtml}
      </body>
      </html>
    `;

    openPrintWindowWithHtml(htmlContent, () =>
      showToast('Lütfen tarayıcıda açılır pencere (pop-up) engelleyiciyi kapatın.', 'warning')
    );
  };

  // ==========================================
  // PDF MOTORU 2: AYLIK HAVA DURUMU RAPORU (A4 DİKEY - EN DÜŞÜK / YÜKSEK)
  // ==========================================

  const handleExportMonthlyWeatherPDF = () => {
    const projectName = escapeHtml(activeProject?.name || 'Proje');
    const monthTitle = escapeHtml(formatMonthLabel(selectedMonth).toLocaleUpperCase('tr-TR'));
    const stats = monthlyWeatherData;

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8" />
        <title>Aylık Hava Durumu Raporu - ${escapeHtml(selectedMonth)}</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; padding: 0; }
          .header { text-align: center; border-bottom: 3px solid #1d4ed8; padding-bottom: 8px; margin-bottom: 12px; }
          .header h1 { margin: 0; color: #1e3a8a; font-size: 18px; text-transform: uppercase; }
          .header p { margin: 3px 0 0 0; color: #475569; font-size: 11px; font-weight: bold; }

          .kpi-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-bottom: 12px; }
          .kpi-box { border: 1px solid #cbd5e1; background: #f8fafc; padding: 6px; text-align: center; border-radius: 5px; }
          .kpi-label { font-size: 8.5px; color: #64748b; text-transform: uppercase; font-weight: bold; margin-bottom: 2px; }
          .kpi-value { font-size: 12.5px; color: #0f172a; font-weight: bold; }
          .blue { color: #1d4ed8; }

          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #cbd5e1; padding: 4px 6px; font-size: 9.8px; }
          th { background: #f1f5f9; color: #334155; text-transform: uppercase; font-size: 8.8px; }
          .center { text-align: center; }
          .weekend { background: #f8fafc; }
          .neg { color: #1d4ed8; font-weight: bold; }
          .empty { color: #94a3b8; }

          .footer { margin-top: 18px; display: flex; justify-content: space-between; font-size: 10px; }
          .sig { width: 180px; text-align: center; border-top: 1px solid #000; padding-top: 5px; margin-top: 28px; font-weight: bold; }

          @media print {
            @page { size: A4 portrait; margin: 10mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${projectName}</h1>
          <p>AYLIK HAVA DURUMU RAPORU — ${monthTitle}</p>
        </div>

        <div class="kpi-row">
          <div class="kpi-box">
            <div class="kpi-label">Kayıtlı Gün</div>
            <div class="kpi-value">${stats.recordedCount} / ${stats.rows.length}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Ort. Min / Max</div>
            <div class="kpi-value">${stats.avgMinTemp !== null ? `${stats.avgMinTemp.toFixed(1)}°` : '-'} / ${stats.avgMaxTemp !== null ? `${stats.avgMaxTemp.toFixed(1)}°` : '-'}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Uç Değerler</div>
            <div class="kpi-value">${stats.lowestTemp !== null ? `${stats.lowestTemp}°` : '-'} / ${stats.highestTemp !== null ? `${stats.highestTemp}°` : '-'}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Yağışlı / Karlı</div>
            <div class="kpi-value">${stats.rainyDays} / ${stats.snowyDays} gün</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">≤ 0 °C (Don Riski)</div>
            <div class="kpi-value blue">${stats.freezingDays} gün</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 108px;">Tarih</th>
              <th class="center" style="width: 55px;">Gün</th>
              <th>Hava Durumu</th>
              <th class="center" style="width: 82px;">En Düşük (°C)</th>
              <th class="center" style="width: 82px;">En Yüksek (°C)</th>
              <th class="center" style="width: 72px;">Durum</th>
            </tr>
          </thead>
          <tbody>
            ${stats.rows.map(r => `
              <tr class="${r.isWeekend ? 'weekend' : ''}">
                <td>${escapeHtml(formatDisplayDate(r.dateStr))}</td>
                <td class="center">${escapeHtml(r.weekdayShort)}</td>
                <td class="${r.hasReport ? '' : 'empty'}">
                  ${r.hasReport ? `${getWeatherEmoji(r.weather)} ${escapeHtml(r.weather)}` : 'Kayıt yok'}
                </td>
                <td class="center ${r.minNum !== null && r.minNum < 0 ? 'neg' : r.minNum === null ? 'empty' : ''}">
                  ${r.minNum !== null ? `${escapeHtml(r.minStr)} °C` : '-'}
                </td>
                <td class="center ${r.maxNum !== null && r.maxNum < 0 ? 'neg' : r.maxNum === null ? 'empty' : ''}">
                  ${r.maxNum !== null ? `${escapeHtml(r.maxStr)} °C` : '-'}
                </td>
                <td class="center ${r.hasReport ? '' : 'empty'}">
                  ${r.hasReport ? (r.isClosed ? 'Kapalı' : 'Taslak') : '-'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="footer">
          <div class="sig">Raporu Hazırlayan</div>
          <div class="sig">Şantiye Şefi / Yetkili</div>
        </div>
      </body>
      </html>
    `;

    openPrintWindowWithHtml(htmlContent, () =>
      showToast('Lütfen tarayıcıda açılır pencere (pop-up) engelleyiciyi kapatın.', 'warning')
    );
  };

  // ==========================================
  // PDF MOTORU 3: AYLIK PUANTAJ CETVELİ (A4 YATAY)
  // ==========================================

  const handleExportMonthlyPersonnelPDF = () => {
    const projectName = escapeHtml(activeProject?.name || 'Proje');
    const monthTitle = escapeHtml(formatMonthLabel(selectedMonth).toLocaleUpperCase('tr-TR'));
    const data = monthlyPersonnelData;

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8" />
        <title>Aylık Puantaj Cetveli - ${escapeHtml(selectedMonth)}</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; padding: 0; }
          .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #047857; padding-bottom: 6px; margin-bottom: 10px; }
          .header h1 { margin: 0; color: #064e3b; font-size: 17px; text-transform: uppercase; }
          .header p { margin: 2px 0 0 0; color: #475569; font-size: 11px; font-weight: bold; }
          .header-stats { text-align: right; font-size: 9.5px; color: #065f46; font-weight: bold; line-height: 1.45; }
          table { width: 100%; border-collapse: collapse; table-layout: fixed; }
          th, td { border: 1px solid #cbd5e1; padding: 3px 1px; text-align: center; font-size: 8px; }
          th { background: #f1f5f9; color: #334155; font-weight: bold; font-size: 8px; }
          .col-name { width: 138px; text-align: left; padding-left: 6px; padding-right: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 9px; }
          .col-stat { width: 38px; background: #f8fafc; font-weight: bold; font-size: 8.5px; }
          .col-direct { background: #ecfdf5; color: #047857; }
          .col-indirect { background: #f0f9ff; color: #0369a1; }
          .col-total { width: 42px; background: #d1fae5; color: #064e3b; font-weight: bold; font-size: 9px; }
          .wk { background: #f1f5f9; color: #64748b; }
          .zero { color: #cbd5e1; }
          .subtotal-direct td { background: #ecfdf5 !important; font-weight: bold; color: #065f46; font-size: 8.2px; }
          .subtotal-indirect td { background: #f0f9ff !important; font-weight: bold; color: #075985; font-size: 8.2px; }
          .totals-row td { background: #d1fae5 !important; font-weight: bold; color: #064e3b; font-size: 9px; }

          .footer { margin-top: 20px; display: flex; justify-content: space-between; }
          .sig { width: 190px; text-align: center; border-top: 1px solid #0f172a; margin-top: 32px; padding-top: 5px; font-size: 10px; font-weight: bold; }

          @media print {
            @page { size: A4 landscape; margin: 8mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>${projectName}</h1>
            <p>AYLIK PUANTAJ CETVELİ — ${monthTitle}</p>
          </div>
          <div class="header-stats">
            Toplam Adam-Gün: ${data.grandTotal} (Direkt: ${data.grandDirect} | İndirekt: ${data.grandIndirect})<br/>
            Çalışılan Gün: ${data.workedDaysCount} | Günlük Ort.: ${data.avgDaily.toFixed(1)}
          </div>
        </div>

        ${data.companies.length > 0 ? `
          <table>
            <thead>
              <tr>
                <th class="col-name">Firma / Ekip Adı</th>
                ${monthDays.map(d => `<th class="${d.isWeekend ? 'wk' : ''}">${d.day}</th>`).join('')}
                <th class="col-stat col-direct">DİR.</th>
                <th class="col-stat col-indirect">İND.</th>
                <th class="col-total">TOP.</th>
              </tr>
            </thead>
            <tbody>
              ${data.companies.map(c => `
                <tr>
                  <td class="col-name"><strong>${escapeHtml(c.label)}</strong>${c.isArchived ? ' <span style="font-size:7px;color:#64748b;">(Arşiv)</span>' : ''}</td>
                  ${monthDays.map(d => {
                    const val = c.byDate[d.dateStr]?.total || 0;
                    return `<td class="${d.isWeekend ? 'wk' : ''} ${val === 0 ? 'zero' : ''}">${val > 0 ? val : ''}</td>`;
                  }).join('')}
                  <td class="col-stat col-direct">${c.totalDirect}</td>
                  <td class="col-stat col-indirect">${c.totalIndirect}</td>
                  <td class="col-total">${c.total}</td>
                </tr>
              `).join('')}
              <tr class="subtotal-direct">
                <td class="col-name">DİREKT TOPLAM</td>
                ${monthDays.map(d => {
                  const val = data.dailyTotals[d.dateStr]?.direct || 0;
                  return `<td>${val > 0 ? val : ''}</td>`;
                }).join('')}
                <td>${data.grandDirect}</td>
                <td>-</td>
                <td>${data.grandDirect}</td>
              </tr>
              <tr class="subtotal-indirect">
                <td class="col-name">İNDİREKT TOPLAM</td>
                ${monthDays.map(d => {
                  const val = data.dailyTotals[d.dateStr]?.indirect || 0;
                  return `<td>${val > 0 ? val : ''}</td>`;
                }).join('')}
                <td>-</td>
                <td>${data.grandIndirect}</td>
                <td>${data.grandIndirect}</td>
              </tr>
              <tr class="totals-row">
                <td class="col-name">GENEL TOPLAM</td>
                ${monthDays.map(d => {
                  const val = data.dailyTotals[d.dateStr]?.total || 0;
                  return `<td>${val > 0 ? val : ''}</td>`;
                }).join('')}
                <td>${data.grandDirect}</td>
                <td>${data.grandIndirect}</td>
                <td>${data.grandTotal}</td>
              </tr>
            </tbody>
          </table>
        ` : '<p style="font-size:12px;color:#64748b;margin-top:20px;">Bu ay için kayıtlı puantaj verisi bulunamadı.</p>'}

        <div class="footer">
          <div class="sig">Raporu Hazırlayan<br/><span style="font-weight:normal;font-size:8.5px;">(Ad, Soyad, İmza)</span></div>
          <div class="sig">Şantiye Şefi / Proje Müdürü<br/><span style="font-weight:normal;font-size:8.5px;">(Ad, Soyad, İmza)</span></div>
        </div>
      </body>
      </html>
    `;

    openPrintWindowWithHtml(htmlContent, () =>
      showToast('Lütfen tarayıcıda açılır pencere (pop-up) engelleyiciyi kapatın.', 'warning')
    );
  };

  // ==========================================
  // RENDER
  // ==========================================

  const minTempNumeric = parseTemperature(tempMin);
  const maxTempNumeric = parseTemperature(tempMax);
  const hasTempRangeError = minTempNumeric !== null && maxTempNumeric !== null && minTempNumeric > maxTempNumeric;
  const directRatio = monthlyPersonnelData.grandTotal > 0
    ? Math.round((monthlyPersonnelData.grandDirect / monthlyPersonnelData.grandTotal) * 100)
    : 0;
  const indirectRatio = monthlyPersonnelData.grandTotal > 0 ? 100 - directRatio : 0;
  const photoPageCount = Math.ceil(photos.length / 4);
  const visibleWeatherRows = showAllWeatherDays
    ? monthlyWeatherData.rows
    : monthlyWeatherData.rows.filter(r => r.hasReport);

  return (
    <div className="pb-28 animate-in fade-in duration-300 relative">

      {/* Firma Önerileri (Makine Sahibi Otomatik Tamamlama) */}
      <datalist id="equipment-company-suggestions">
        {companySuggestions.map(name => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* TOAST BİLDİRİMİ */}
      {toast.message && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2.5rem)] max-w-sm animate-in slide-in-from-top-3 duration-200">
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
            <button onClick={() => setToast({ message: '', type: 'success' })} className="opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ÜST MOD SEÇİCİ: GÜNLÜK RAPOR / AYLIK RAPORLAR */}
      <div className="px-5 pt-5 pb-1">
        <div className="flex bg-gray-200/80 p-1 rounded-2xl">
          <button
            onClick={() => setViewMode('daily')}
            className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
              viewMode === 'daily' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <CalendarDays className="w-4 h-4" /> Günlük Rapor
          </button>
          <button
            onClick={() => setViewMode('monthly')}
            className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
              viewMode === 'monthly' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <BarChart3 className="w-4 h-4" /> Aylık Raporlar
          </button>
        </div>
      </div>

      {/* =========================================
          GÖRÜNÜM 1: GÜNLÜK RAPOR
          ========================================= */}
      {viewMode === 'daily' && (
        <>
          {/* TARİH SEÇİCİ VE PDF AL */}
          <div className="px-5 pt-4 pb-2">
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200 flex flex-col gap-3 relative overflow-hidden">
              {isClosed && (
                <div className="absolute top-0 right-0 bg-red-500 text-white px-3 py-1 rounded-bl-xl text-[10px] font-extrabold flex items-center gap-1 shadow-sm">
                  <Lock className="w-3 h-3" /> GÜN KAPALI
                </div>
              )}

              <div className="flex justify-between items-center">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4" /> {t?.reportDate || 'Rapor Tarihi'}
                </label>
                <button
                  onClick={handleExportDailyPDF}
                  className="bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 px-3 py-1.5 rounded-lg text-[11px] font-extrabold tracking-wide flex items-center gap-1.5 transition-colors border border-red-100"
                  style={isClosed ? { marginRight: '86px' } : undefined}
                >
                  <FileDown className="w-3.5 h-3.5" /> PDF AL
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedDate(prev => shiftDate(prev, -1))}
                  className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-100 active:scale-95 transition-all"
                  aria-label="Önceki gün"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="flex-1 min-w-0 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-bold text-blue-700 focus:outline-none focus:border-blue-500 text-center"
                />
                <button
                  onClick={() => setSelectedDate(prev => shiftDate(prev, 1))}
                  className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-100 active:scale-95 transition-all"
                  aria-label="Sonraki gün"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 1. HAVA DURUMU (EN DÜŞÜK & EN YÜKSEK + EKSİ DERECE DESTEKLİ) */}
          <div className="px-5 mt-4 space-y-2.5">
            <h3 className="text-[11px] font-bold text-blue-700 uppercase tracking-widest flex items-center gap-1.5">
              <CloudSun className="w-4 h-4" /> {t?.weather || 'Hava Durumu'}
            </h3>

            <select
              disabled={isClosed}
              value={weather}
              onChange={(e) => { isDirtyRef.current = true; setWeather(e.target.value); }}
              className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-3 text-sm font-semibold text-gray-700 shadow-sm disabled:opacity-60 focus:outline-none focus:border-blue-500"
            >
              {WEATHER_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2.5">
              {/* En Düşük Sıcaklık */}
              <div className={`bg-white border rounded-xl p-2 shadow-sm transition-colors ${
                minTempNumeric !== null && minTempNumeric < 0 ? 'border-blue-400 bg-blue-50/30' : 'border-gray-200'
              } ${isClosed ? 'opacity-60' : ''}`}>
                <label className="block text-[9.5px] font-extrabold text-blue-600 uppercase tracking-wider mb-1.5 px-0.5">
                  En Düşük (°C)
                </label>
                <div className="flex items-center border border-gray-200 bg-gray-50/70 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    disabled={isClosed}
                    onClick={() => toggleTempSign(setTempMin)}
                    title="Artı / Eksi değiştir"
                    className={`px-2 py-2 text-[11px] font-extrabold border-r transition-colors flex-shrink-0 ${
                      tempMin.startsWith('-')
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    +/-
                  </button>
                  <input
                    disabled={isClosed}
                    type="text"
                    inputMode="decimal"
                    value={tempMin}
                    onChange={(e) => {
                      isDirtyRef.current = true;
                      setTempMin(sanitizeTemperature(e.target.value));
                    }}
                    placeholder="-3"
                    className={`w-full min-w-0 bg-transparent px-1 py-2 text-sm font-extrabold text-center focus:outline-none ${
                      minTempNumeric !== null && minTempNumeric < 0 ? 'text-blue-700' : 'text-gray-800'
                    }`}
                  />
                  <span className="pr-2 text-gray-400 font-bold text-[11px] flex-shrink-0">°C</span>
                </div>
              </div>

              {/* En Yüksek Sıcaklık */}
              <div className={`bg-white border rounded-xl p-2 shadow-sm transition-colors ${
                maxTempNumeric !== null && maxTempNumeric < 0 ? 'border-blue-400 bg-blue-50/30' : 'border-gray-200'
              } ${isClosed ? 'opacity-60' : ''}`}>
                <label className="block text-[9.5px] font-extrabold text-orange-600 uppercase tracking-wider mb-1.5 px-0.5">
                  En Yüksek (°C)
                </label>
                <div className="flex items-center border border-gray-200 bg-gray-50/70 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    disabled={isClosed}
                    onClick={() => toggleTempSign(setTempMax)}
                    title="Artı / Eksi değiştir"
                    className={`px-2 py-2 text-[11px] font-extrabold border-r transition-colors flex-shrink-0 ${
                      tempMax.startsWith('-')
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    +/-
                  </button>
                  <input
                    disabled={isClosed}
                    type="text"
                    inputMode="decimal"
                    value={tempMax}
                    onChange={(e) => {
                      isDirtyRef.current = true;
                      setTempMax(sanitizeTemperature(e.target.value));
                    }}
                    placeholder="6"
                    className={`w-full min-w-0 bg-transparent px-1 py-2 text-sm font-extrabold text-center focus:outline-none ${
                      maxTempNumeric !== null && maxTempNumeric < 0 ? 'text-blue-700' : 'text-gray-800'
                    }`}
                  />
                  <span className="pr-2 text-gray-400 font-bold text-[11px] flex-shrink-0">°C</span>
                </div>
              </div>
            </div>

            {hasTempRangeError && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-[11px] font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                En düşük sıcaklık ({minTempNumeric}°C), en yüksek sıcaklıktan ({maxTempNumeric}°C) büyük olamaz.
              </div>
            )}
          </div>

          {/* 2. PUANTAJ (OTOMATİK GELEN KALICI FİRMA / EKİP LİSTESİ - DİREKT / İNDİREKT) */}
          <div className="px-5 mt-6">
            <div className="flex justify-between items-center mb-2 gap-2">
              <h3 className="text-[11px] font-bold text-emerald-700 uppercase tracking-widest flex items-center gap-1.5">
                <Users className="w-4 h-4" /> {t?.personnelTracker || 'Puantaj (Personel)'}
              </h3>
              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-md font-extrabold flex-shrink-0">
                Toplam: {personnelTotals.total}
              </span>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-3 shadow-sm space-y-2.5">
              {/* Direkt / İndirekt / Toplam Özet Şeridi */}
              <div className="grid grid-cols-3 gap-1.5">
                <div className="bg-emerald-50/80 border border-emerald-100 rounded-xl px-2 py-1.5 text-center">
                  <p className="text-[9px] font-bold text-emerald-700 uppercase tracking-wider">Direkt</p>
                  <p className="text-sm font-black text-emerald-900">{personnelTotals.direct}</p>
                </div>
                <div className="bg-sky-50/80 border border-sky-100 rounded-xl px-2 py-1.5 text-center">
                  <p className="text-[9px] font-bold text-sky-700 uppercase tracking-wider">İndirekt</p>
                  <p className="text-sm font-black text-sky-900">{personnelTotals.indirect}</p>
                </div>
                <div className="bg-gray-100 border border-gray-200 rounded-xl px-2 py-1.5 text-center">
                  <p className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Toplam</p>
                  <p className="text-sm font-black text-gray-900">{personnelTotals.total}</p>
                </div>
              </div>

              {personnel.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-3 font-medium">
                  Aşağıdan firma veya ekip ekleyin. Eklenenler her gün otomatik listelenir.
                </p>
              )}

              {personnel.map((p) => {
                const isArchivedRow = archivedCompanyNames.has(normalizeName(p.company));
                const counts = extractPersonnelCounts(p);
                return (
                  <div key={p.id} className="bg-gray-50/80 border border-gray-100 rounded-xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-bold text-gray-800 truncate">{p.company || '-'}</p>
                        {isArchivedRow && (
                          <span className="inline-block text-[9px] font-bold text-gray-500 bg-gray-200 px-1.5 py-0.5 rounded mt-0.5">
                            Arşiv (İşi bitti)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span className="text-[10px] font-extrabold text-gray-700 bg-white border border-gray-200 px-2 py-1 rounded-lg">
                          Top: {counts.totalNum}
                        </span>
                        {!isClosed && (
                          <button
                            type="button"
                            onClick={() => requestRemoveCompany(p)}
                            title="İşi bitti / Listeden kaldır"
                            className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center justify-between gap-1.5 bg-white border border-emerald-200 rounded-lg pl-2.5 pr-1 py-1 focus-within:border-emerald-500 transition-colors">
                        <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wide flex-shrink-0">
                          Direkt
                        </span>
                        <input
                          disabled={isClosed}
                          type="number"
                          min="0"
                          inputMode="numeric"
                          placeholder="0"
                          value={p.direct ?? ''}
                          onChange={(e) => updatePersonnelField(p.id, 'direct', e.target.value)}
                          className="w-full min-w-0 bg-emerald-50/40 rounded-md px-1 py-1 text-[13px] font-extrabold text-emerald-800 text-center disabled:opacity-60 focus:outline-none"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-1.5 bg-white border border-sky-200 rounded-lg pl-2.5 pr-1 py-1 focus-within:border-sky-500 transition-colors">
                        <span className="text-[10px] font-extrabold text-sky-700 uppercase tracking-wide flex-shrink-0">
                          İndirekt
                        </span>
                        <input
                          disabled={isClosed}
                          type="number"
                          min="0"
                          inputMode="numeric"
                          placeholder="0"
                          value={p.indirect ?? ''}
                          onChange={(e) => updatePersonnelField(p.id, 'indirect', e.target.value)}
                          className="w-full min-w-0 bg-sky-50/40 rounded-md px-1 py-1 text-[13px] font-extrabold text-sky-800 text-center disabled:opacity-60 focus:outline-none"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}

              {!isClosed && (
                <div className="flex gap-1.5 pt-2 border-t border-gray-100">
                  <input
                    type="text"
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddMasterCompany(); } }}
                    placeholder="Yeni firma / ekip adı..."
                    className="flex-1 min-w-0 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddMasterCompany}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1 active:scale-95 transition-all flex-shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ekle
                  </button>
                </div>
              )}

              {!isClosed && archivedPersonnelList.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowArchivedPersonnel(prev => !prev)}
                    className="text-[10px] font-bold text-gray-500 hover:text-gray-700 flex items-center gap-1 px-1"
                  >
                    <Archive className="w-3 h-3" />
                    Kaldırılan ekipler ({archivedPersonnelList.length})
                  </button>
                  {showArchivedPersonnel && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {archivedPersonnelList.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleRestoreCompany(item)}
                          className="inline-flex items-center gap-1 bg-gray-100 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 border border-gray-200 px-2.5 py-1 rounded-lg text-[10px] font-bold text-gray-600 transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" /> {item.company}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 3. MAKİNE & EKİPMAN (OTOMATİK LİSTE + FİRMA BİLGİSİ + FAAL / ARIZALI / PASİF) */}
          <div className="px-5 mt-6">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-[11px] font-bold text-amber-600 uppercase tracking-widest flex items-center gap-1.5">
                <Tractor className="w-4 h-4" /> {t?.equipmentTracker || 'Makine & Ekipman'}
              </h3>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md font-bold">
                  {equipmentStats.active} Faal
                </span>
                {equipmentStats.fault > 0 && (
                  <span className="text-[10px] bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-md font-bold">
                    {equipmentStats.fault} Arıza
                  </span>
                )}
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-3 shadow-sm space-y-2.5">
              {equipment.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-3 font-medium">
                  Makine ve ait olduğu firmayı eklediğinizde her gün otomatik listelenir.
                </p>
              )}

              {equipment.map((e) => {
                const isFault = e.status === 'fault';
                const isIdle = e.status === 'idle';
                const isArchivedEq = archivedEquipmentKeys.has(`${normalizeName(e.name)}||${normalizeName(e.company)}`);
                const isEditingCompany = editingEqCompanyId === e.id;

                return (
                  <div
                    key={e.id}
                    className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                      isFault
                        ? 'bg-red-50/60 border-red-200'
                        : isIdle
                          ? 'bg-gray-50 border-gray-200'
                          : 'bg-gray-50/70 border-gray-100'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-bold text-gray-800 truncate">{e.name || '-'}</p>

                        {/* Makinenin ait olduğu firma bilgisi (görüntüleme / satır içi düzenleme) */}
                        {isEditingCompany ? (
                          <div className="flex items-center gap-1 mt-1">
                            <input
                              autoFocus
                              type="text"
                              list="equipment-company-suggestions"
                              value={editingEqCompanyValue}
                              onChange={(evt) => setEditingEqCompanyValue(evt.target.value)}
                              onKeyDown={(evt) => {
                                if (evt.key === 'Enter') { evt.preventDefault(); saveEquipmentCompany(e); }
                                if (evt.key === 'Escape') { setEditingEqCompanyId(null); setEditingEqCompanyValue(''); }
                              }}
                              placeholder="Firma adı..."
                              className="flex-1 min-w-0 bg-white border border-amber-400 rounded-md px-2 py-1 text-[11px] font-semibold text-gray-800 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => saveEquipmentCompany(e)}
                              className="p-1 bg-amber-500 text-white rounded-md hover:bg-amber-600"
                              aria-label="Kaydet"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => { setEditingEqCompanyId(null); setEditingEqCompanyValue(''); }}
                              className="p-1 bg-gray-200 text-gray-600 rounded-md hover:bg-gray-300"
                              aria-label="İptal"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center flex-wrap gap-1.5 mt-1">
                            <button
                              type="button"
                              disabled={isClosed}
                              onClick={() => {
                                setEditingEqCompanyId(e.id);
                                setEditingEqCompanyValue(e.company || '');
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                                e.company
                                  ? 'bg-white text-gray-600 border-gray-200 hover:border-amber-300 hover:text-amber-700'
                                  : 'bg-amber-50/60 text-amber-700 border-dashed border-amber-300 hover:bg-amber-50'
                              } disabled:cursor-default`}
                              title={!isClosed ? 'Firma bilgisini düzenle' : undefined}
                            >
                              <Building2 className="w-2.5 h-2.5 flex-shrink-0" />
                              <span className="truncate max-w-[130px]">{e.company || 'Firma ekle'}</span>
                              {!isClosed && <Edit3 className="w-2.5 h-2.5 opacity-60" />}
                            </button>
                            {isArchivedEq && (
                              <span className="inline-block text-[9px] font-bold text-gray-500 bg-gray-200 px-1.5 py-0.5 rounded">
                                Arşiv
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <span className="text-[9px] font-bold text-gray-400 uppercase">Adet</span>
                        <input
                          disabled={isClosed}
                          type="number"
                          min="1"
                          inputMode="numeric"
                          value={e.count}
                          onChange={(evt) => updateEquipmentField(e.id, 'count', evt.target.value)}
                          className="w-12 bg-white border border-gray-300 rounded-lg py-1 text-xs font-extrabold text-center text-gray-800 focus:outline-none focus:border-amber-500 disabled:opacity-60"
                        />
                      </div>
                      {!isClosed && (
                        <button
                          type="button"
                          onClick={() => requestRemoveEquipment(e)}
                          title="Listeden kaldır"
                          className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors flex-shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Durum Seçimi */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={isClosed}
                        onClick={() => updateEquipmentField(e.id, 'status', 'active')}
                        className={`py-1.5 rounded-lg text-[11px] font-extrabold border transition-all disabled:opacity-70 ${
                          e.status === 'active' || !e.status
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-gray-500 border-gray-200 hover:bg-emerald-50'
                        }`}
                      >
                        Faal
                      </button>
                      <button
                        type="button"
                        disabled={isClosed}
                        onClick={() => updateEquipmentField(e.id, 'status', 'fault')}
                        className={`py-1.5 rounded-lg text-[11px] font-extrabold border transition-all disabled:opacity-70 ${
                          isFault
                            ? 'bg-red-600 text-white border-red-600 shadow-sm'
                            : 'bg-white text-gray-500 border-gray-200 hover:bg-red-50'
                        }`}
                      >
                        Arızalı
                      </button>
                      <button
                        type="button"
                        disabled={isClosed}
                        onClick={() => updateEquipmentField(e.id, 'status', 'idle')}
                        className={`py-1.5 rounded-lg text-[11px] font-extrabold border transition-all disabled:opacity-70 ${
                          isIdle
                            ? 'bg-gray-600 text-white border-gray-600 shadow-sm'
                            : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        Pasif
                      </button>
                    </div>

                    {isFault && (
                      <div className="pt-0.5">
                        <input
                          disabled={isClosed}
                          type="text"
                          value={e.faultNote || ''}
                          onChange={(evt) => updateEquipmentField(e.id, 'faultNote', evt.target.value)}
                          placeholder="Arıza bilgisi / nedeni (örn. hidrolik hortum patladı)..."
                          className="w-full bg-white border border-red-300 rounded-lg px-3 py-2 text-xs font-semibold text-red-900 placeholder-red-300 focus:outline-none focus:border-red-500 disabled:opacity-70"
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Yeni Kalıcı Makine + Firma Ekleme Alanı */}
              {!isClosed && (
                <div className="space-y-1.5 pt-2 border-t border-gray-100">
                  <input
                    type="text"
                    value={newEquipmentName}
                    onChange={(e) => setNewEquipmentName(e.target.value)}
                    placeholder="Yeni makine / ekipman adı..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      list="equipment-company-suggestions"
                      value={newEquipmentCompany}
                      onChange={(e) => setNewEquipmentCompany(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddMasterEquipment(); } }}
                      placeholder="Ait olduğu firma (opsiyonel)"
                      className="flex-1 min-w-0 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-gray-800 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddMasterEquipment}
                      className="bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1 active:scale-95 transition-all flex-shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ekle
                    </button>
                  </div>
                </div>
              )}

              {!isClosed && archivedEquipmentList.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowArchivedEquipment(prev => !prev)}
                    className="text-[10px] font-bold text-gray-500 hover:text-gray-700 flex items-center gap-1 px-1"
                  >
                    <Archive className="w-3 h-3" />
                    Kaldırılan makineler ({archivedEquipmentList.length})
                  </button>
                  {showArchivedEquipment && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {archivedEquipmentList.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleRestoreEquipment(item)}
                          className="inline-flex items-center gap-1 bg-gray-100 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 border border-gray-200 px-2.5 py-1 rounded-lg text-[10px] font-bold text-gray-600 transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" /> {item.name}{item.company ? ` (${item.company})` : ''}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 4. GÜNÜN İMALATLARI (DİSİPLİN BAZINDA: İNŞAAT / ELEKTRİK / MEKANİK) */}
          <div className="px-5 mt-6 space-y-3">
            <h3 className="text-[11px] font-bold text-gray-600 uppercase tracking-widest flex items-center gap-1.5">
              <FileText className="w-4 h-4" /> Günün İmalatları (Disiplin Bazında)
            </h3>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {[
                { key: 'all', label: 'Tümü', hasDot: false },
                { key: 'civil', label: 'İnşaat', hasDot: Boolean(worksCivil.trim()), dot: 'bg-blue-500' },
                { key: 'electrical', label: 'Elektrik', hasDot: Boolean(worksElectrical.trim()), dot: 'bg-amber-500' },
                { key: 'mechanical', label: 'Mekanik', hasDot: Boolean(worksMechanical.trim()), dot: 'bg-teal-500' },
                { key: 'general', label: 'Genel', hasDot: Boolean(generalNotes.trim()), dot: 'bg-gray-500' }
              ].map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setDisciplineFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 border transition-colors ${
                    disciplineFilter === tab.key
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {tab.hasDot && <span className={`w-1.5 h-1.5 rounded-full ${tab.dot}`} />}
                  {tab.label}
                </button>
              ))}
            </div>

            {(disciplineFilter === 'all' || disciplineFilter === 'civil') && (
              <div className="bg-white border border-blue-200 rounded-2xl p-3 shadow-sm">
                <label className="text-[11px] font-extrabold text-blue-700 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <HardHat className="w-3.5 h-3.5" /> İnşaat İşleri
                </label>
                <textarea
                  disabled={isClosed}
                  value={worksCivil}
                  onChange={(e) => { isDirtyRef.current = true; setWorksCivil(e.target.value); }}
                  placeholder="Kalıp, demir, beton, duvar, sıva, kazı vb. imalatlar..."
                  className="w-full bg-blue-50/30 border border-blue-100 rounded-xl p-3 text-[13px] font-medium text-gray-800 h-24 resize-none focus:outline-none focus:border-blue-400 disabled:opacity-60 leading-relaxed"
                />
              </div>
            )}

            {(disciplineFilter === 'all' || disciplineFilter === 'electrical') && (
              <div className="bg-white border border-amber-200 rounded-2xl p-3 shadow-sm">
                <label className="text-[11px] font-extrabold text-amber-700 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <Zap className="w-3.5 h-3.5" /> Elektrik İşleri
                </label>
                <textarea
                  disabled={isClosed}
                  value={worksElectrical}
                  onChange={(e) => { isDirtyRef.current = true; setWorksElectrical(e.target.value); }}
                  placeholder="Kablo çekimi, tava, pano montajı, aydınlatma, topraklama..."
                  className="w-full bg-amber-50/30 border border-amber-100 rounded-xl p-3 text-[13px] font-medium text-gray-800 h-24 resize-none focus:outline-none focus:border-amber-400 disabled:opacity-60 leading-relaxed"
                />
              </div>
            )}

            {(disciplineFilter === 'all' || disciplineFilter === 'mechanical') && (
              <div className="bg-white border border-teal-200 rounded-2xl p-3 shadow-sm">
                <label className="text-[11px] font-extrabold text-teal-700 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <Wrench className="w-3.5 h-3.5" /> Mekanik İşler
                </label>
                <textarea
                  disabled={isClosed}
                  value={worksMechanical}
                  onChange={(e) => { isDirtyRef.current = true; setWorksMechanical(e.target.value); }}
                  placeholder="Sıhhi tesisat, HVAC, yangın hattı, havalandırma, borulama..."
                  className="w-full bg-teal-50/30 border border-teal-100 rounded-xl p-3 text-[13px] font-medium text-gray-800 h-24 resize-none focus:outline-none focus:border-teal-400 disabled:opacity-60 leading-relaxed"
                />
              </div>
            )}

            {(disciplineFilter === 'all' || disciplineFilter === 'general') && (
              <div className="bg-white border border-gray-200 rounded-2xl p-3 shadow-sm">
                <label className="text-[11px] font-extrabold text-gray-600 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <FileText className="w-3.5 h-3.5" /> Genel Notlar / Aksaklıklar / Malzeme
                </label>
                <textarea
                  disabled={isClosed}
                  value={generalNotes}
                  onChange={(e) => { isDirtyRef.current = true; setGeneralNotes(e.target.value); }}
                  placeholder="Gelen malzemeler, İSG notları, hava kaynaklı duruşlar..."
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-[13px] font-medium text-gray-800 h-20 resize-none focus:outline-none focus:border-gray-400 disabled:opacity-60 leading-relaxed"
                />
              </div>
            )}
          </div>

          {/* 5. GÜNLÜK RAPOR FOTOĞRAFLARI (GALERİDEN EKLE / A4'TE 4 FOTO) */}
          <div className="px-5 mt-6">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-[11px] font-bold text-indigo-700 uppercase tracking-widest flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4" /> Rapor Fotoğrafları
              </h3>
              <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-md font-bold">
                {photos.length} Foto {photoPageCount > 0 ? `• ${photoPageCount} Ek Sayfa` : ''}
              </span>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-3 shadow-sm space-y-3">
              {!isClosed && (
                <>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingPhotos}
                    onClick={() => photoInputRef.current?.click()}
                    className="w-full py-3 border-2 border-dashed border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50 text-indigo-700 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {isUploadingPhotos ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Fotoğraflar sıkıştırılıp ekleniyor...
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-4 h-4" /> Galeriden Fotoğraf Ekle (Çoklu)
                      </>
                    )}
                  </button>
                </>
              )}

              {photos.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-2">Henüz fotoğraf eklenmedi.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {photos.map((photo, idx) => {
                    const a4PageNo = Math.floor(idx / 4) + 1;
                    return (
                      <div key={photo.id} className="rounded-xl border border-gray-200 overflow-hidden bg-gray-50 flex flex-col">
                        <div className="relative h-28 bg-gray-100 group">
                          <img
                            src={photo.dataUrl}
                            alt={`Foto ${idx + 1}`}
                            onClick={() => setLightboxPhoto({ ...photo, number: idx + 1 })}
                            className="w-full h-full object-cover cursor-pointer"
                          />
                          <span className="absolute top-1.5 left-1.5 bg-gray-900/75 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded">
                            #{idx + 1} • S{a4PageNo}
                          </span>
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto({ ...photo, number: idx + 1 })}
                            className="absolute bottom-1.5 right-1.5 bg-gray-900/60 text-white p-1 rounded-md"
                            aria-label="Büyüt"
                          >
                            <Maximize2 className="w-3 h-3" />
                          </button>
                          {!isClosed && (
                            <button
                              type="button"
                              onClick={() => requestDeletePhoto(photo)}
                              className="absolute top-1.5 right-1.5 bg-red-600/90 hover:bg-red-700 text-white p-1 rounded-md shadow"
                              aria-label="Fotoğrafı sil"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <input
                          disabled={isClosed}
                          type="text"
                          value={photo.caption || ''}
                          onChange={(e) => handlePhotoCaptionChange(photo.id, e.target.value)}
                          onBlur={(e) => persistPhotoCaption(photo.id, e.target.value)}
                          placeholder="Açıklama (opsiyonel)"
                          className="w-full bg-white border-t border-gray-200 px-2 py-1.5 text-[11px] font-medium text-gray-700 focus:outline-none focus:bg-indigo-50/30 disabled:opacity-70"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* KAYDET VE GÜNÜ KAPAT BUTONLARI */}
          <div className="px-5 mt-8 space-y-3">
            {!isClosed ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSaveReport(false)}
                  disabled={isLoading}
                  className="w-full bg-blue-600 text-white py-3.5 rounded-xl font-bold shadow-md hover:bg-blue-500 active:scale-95 transition-transform text-sm tracking-wide flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  <Save className="w-4 h-4" /> {isLoading ? 'Kaydediliyor...' : (t?.saveReport || 'Taslak Olarak Kaydet')}
                </button>
                <button
                  type="button"
                  onClick={requestCloseDay}
                  disabled={isLoading}
                  className="w-full bg-gray-900 text-white py-3.5 rounded-xl font-bold shadow-md hover:bg-gray-800 active:scale-95 transition-transform text-sm tracking-wide flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  <Lock className="w-4 h-4 text-amber-400" /> {t?.closeDay || 'Günü Kapat (Kilitle)'}
                </button>
              </>
            ) : (
              <div className="bg-red-50 border border-red-200 p-4 rounded-xl flex items-start gap-3">
                <Lock className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs font-bold text-red-800 leading-relaxed">
                  Bu günün raporu yetkili tarafından kapatılmış ve kilitlenmiştir. Düzenleme yapılamaz; yukarıdaki PDF AL butonuyla çıktısını alabilirsiniz.
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {/* =========================================
          GÖRÜNÜM 2: AYLIK RAPORLAR (HAVA DURUMU / PUANTAJ)
          ========================================= */}
      {viewMode === 'monthly' && (
        <div className="px-5 pt-4 space-y-4">
          {/* AY SEÇİCİ */}
          <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedMonth(prev => shiftMonth(prev, -1))}
                className="p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-100 active:scale-95 transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="flex-1 min-w-0 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-extrabold text-blue-700 text-center focus:outline-none focus:border-blue-500"
              />
              <button
                onClick={() => setSelectedMonth(prev => shiftMonth(prev, 1))}
                className="p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-100 active:scale-95 transition-all"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* ALT SEKME: HAVA DURUMU / PUANTAJ */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setMonthlyTab('weather')}
                className={`py-2.5 px-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-all ${
                  monthlyTab === 'weather'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <CloudSun className="w-4 h-4 flex-shrink-0" /> Hava Durumu
              </button>
              <button
                onClick={() => setMonthlyTab('personnel')}
                className={`py-2.5 px-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-all ${
                  monthlyTab === 'personnel'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <Users className="w-4 h-4 flex-shrink-0" /> Puantaj
              </button>
            </div>
          </div>

          {/* --- AYLIK HAVA DURUMU RAPORU --- */}
          {monthlyTab === 'weather' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Kayıtlı Gün</p>
                  <p className="text-xl font-black text-gray-900 mt-0.5">
                    {monthlyWeatherData.recordedCount}
                    <span className="text-xs font-bold text-gray-400"> / {monthlyWeatherData.rows.length}</span>
                  </p>
                </div>
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                    <Thermometer className="w-3 h-3" /> Ort. Min / Max
                  </p>
                  <p className="text-base font-black text-gray-900 mt-1">
                    {monthlyWeatherData.avgMinTemp !== null ? `${monthlyWeatherData.avgMinTemp.toFixed(1)}°` : '-'}
                    <span className="text-gray-300 font-bold"> / </span>
                    {monthlyWeatherData.avgMaxTemp !== null ? `${monthlyWeatherData.avgMaxTemp.toFixed(1)}°` : '-'}
                  </p>
                </div>
                <div className="bg-blue-50/70 p-3.5 rounded-2xl border border-blue-100">
                  <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">En Düşük / Yüksek</p>
                  <p className="text-base font-black text-blue-900 mt-1">
                    {monthlyWeatherData.lowestTemp !== null ? `${monthlyWeatherData.lowestTemp}°` : '-'}
                    {' / '}
                    {monthlyWeatherData.highestTemp !== null ? `${monthlyWeatherData.highestTemp}°` : '-'}
                  </p>
                </div>
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Yağış / Kar / ≤0°C</p>
                  <p className="text-base font-black text-gray-800 mt-1">
                    {monthlyWeatherData.rainyDays} / {monthlyWeatherData.snowyDays} / <span className="text-blue-700">{monthlyWeatherData.freezingDays}</span>
                  </p>
                </div>
              </div>

              <button
                onClick={handleExportMonthlyWeatherPDF}
                className="w-full bg-red-600 hover:bg-red-700 text-white py-3.5 rounded-2xl font-extrabold text-xs tracking-wide shadow-md flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <FileDown className="w-4 h-4" /> AYLIK HAVA DURUMU PDF AL (A4)
              </button>

              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="px-3.5 py-2.5 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
                  <span className="text-[11px] font-extrabold text-gray-700 uppercase tracking-wider">
                    {formatMonthLabel(selectedMonth)}
                  </span>
                  <button
                    onClick={() => setShowAllWeatherDays(prev => !prev)}
                    className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded-md border border-blue-100"
                  >
                    {showAllWeatherDays ? 'Sadece Kayıtlı' : 'Tüm Ayı Göster'}
                  </button>
                </div>

                {visibleWeatherRows.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-8 font-medium">
                    Bu ay için kayıtlı hava durumu verisi bulunamadı.
                  </p>
                ) : (
                  <div className="divide-y divide-gray-100 max-h-[380px] overflow-y-auto">
                    {visibleWeatherRows.map(r => (
                      <div
                        key={r.dateStr}
                        onClick={() => { setSelectedDate(r.dateStr); setViewMode('daily'); }}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-blue-50/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-gray-800 truncate">{formatDisplayDate(r.dateStr)}</p>
                          <p className="text-[10px] font-semibold text-gray-400">
                            {r.weekdayShort}{r.hasReport ? ` • ${getWeatherEmoji(r.weather)} ${r.weather}` : ''}
                          </p>
                        </div>
                        {r.hasReport ? (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className={`px-2 py-1 rounded-lg text-[11px] font-extrabold ${
                              r.minNum !== null && r.minNum < 0
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-gray-100 text-gray-700'
                            }`}>
                              {r.minNum !== null ? `${r.minStr}°` : '-'}
                            </span>
                            <span className="text-gray-300 text-xs font-bold">/</span>
                            <span className={`px-2 py-1 rounded-lg text-[11px] font-extrabold ${
                              r.maxNum !== null && r.maxNum < 0
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-orange-50 text-orange-700'
                            }`}>
                              {r.maxNum !== null ? `${r.maxStr}°` : '-'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-gray-300 flex-shrink-0">Kayıt yok</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* --- AYLIK PUANTAJ RAPORU --- */}
          {monthlyTab === 'personnel' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Toplam Adam-Gün</p>
                  <p className="text-2xl font-black text-emerald-900 mt-0.5">{monthlyPersonnelData.grandTotal}</p>
                  <p className="text-[10px] font-bold text-emerald-700/80 mt-0.5">
                    {monthlyPersonnelData.companies.length} firma / ekip
                  </p>
                </div>
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Direkt / İndirekt</p>
                  <p className="text-lg font-black text-gray-900 mt-1">
                    <span className="text-emerald-700">{monthlyPersonnelData.grandDirect}</span>
                    <span className="text-gray-300 font-bold"> / </span>
                    <span className="text-sky-700">{monthlyPersonnelData.grandIndirect}</span>
                  </p>
                  <p className="text-[10px] font-bold text-gray-400 mt-0.5">
                    %{directRatio} D • %{indirectRatio} İ
                  </p>
                </div>
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Günlük Ort.</p>
                  <p className="text-lg font-black text-gray-900 mt-0.5">{monthlyPersonnelData.avgDaily.toFixed(1)}</p>
                </div>
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Zirve Gün</p>
                  <p className="text-sm font-black text-gray-900 mt-1">
                    {monthlyPersonnelData.peakDay
                      ? `${monthlyPersonnelData.peakDay.day}. gün (${monthlyPersonnelData.peakDay.count})`
                      : '-'}
                  </p>
                </div>
              </div>

              <button
                onClick={handleExportMonthlyPersonnelPDF}
                className="w-full bg-red-600 hover:bg-red-700 text-white py-3.5 rounded-2xl font-extrabold text-xs tracking-wide shadow-md flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <FileDown className="w-4 h-4" /> AYLIK PUANTAJ PDF AL (A4 YATAY)
              </button>

              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="px-3.5 py-2.5 bg-gray-50 border-b border-gray-200">
                  <span className="text-[11px] font-extrabold text-gray-700 uppercase tracking-wider">
                    Firma / Ekip Özeti
                  </span>
                </div>
                {monthlyPersonnelData.companies.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-8 font-medium">
                    Bu ay için kayıtlı puantaj verisi bulunamadı.
                  </p>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {monthlyPersonnelData.companies.map(c => (
                      <div key={c.key} className="px-3.5 py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-gray-900 truncate">
                            {c.label}
                            {c.isArchived && (
                              <span className="ml-1.5 text-[9px] font-bold text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                                Arşiv
                              </span>
                            )}
                          </p>
                          <p className="text-[10px] font-semibold text-gray-500 mt-0.5">
                            {c.daysWorked} gün çalıştı • Ort: {c.daysWorked > 0 ? (c.total / c.daysWorked).toFixed(1) : '0'} kişi/gün
                          </p>
                          <div className="flex items-center gap-1.5 mt-1.5">
                            <span className="text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                              Direkt: {c.totalDirect}
                            </span>
                            <span className="text-[9.5px] font-bold bg-sky-50 text-sky-700 border border-sky-200 px-1.5 py-0.5 rounded-md">
                              İndirekt: {c.totalIndirect}
                            </span>
                          </div>
                        </div>
                        <span className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-2.5 py-1.5 rounded-xl text-xs font-black flex-shrink-0">
                          {c.total}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {monthlyPersonnelData.companies.length > 0 && (
                <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                  <div className="px-3.5 py-2 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
                    <span className="text-[10px] font-extrabold text-gray-600 uppercase tracking-wider">
                      Günlük Matris Önizleme
                    </span>
                    <span className="text-[9px] font-bold text-gray-400">← Sağa kaydırın →</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[10px]">
                      <thead>
                        <tr className="bg-gray-100 text-gray-700">
                          <th className="sticky left-0 z-10 bg-gray-100 border-b border-r border-gray-200 px-2.5 py-2 text-left min-w-[115px] font-extrabold">
                            Firma / Ekip
                          </th>
                          {monthDays.map(d => (
                            <th
                              key={d.dateStr}
                              className={`border-b border-r border-gray-200 min-w-[26px] py-2 font-bold ${d.isWeekend ? 'bg-gray-200/60 text-gray-500' : ''}`}
                            >
                              {d.day}
                            </th>
                          ))}
                          <th className="border-b border-r border-gray-200 bg-emerald-50/80 text-emerald-700 px-1.5 py-2 font-extrabold min-w-[38px]">
                            DİR
                          </th>
                          <th className="border-b border-r border-gray-200 bg-sky-50/80 text-sky-700 px-1.5 py-2 font-extrabold min-w-[38px]">
                            İND
                          </th>
                          <th className="border-b border-gray-200 bg-emerald-100 text-emerald-900 px-2 py-2 font-black min-w-[44px]">
                            TOP
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthlyPersonnelData.companies.map(c => (
                          <tr key={c.key} className="hover:bg-gray-50">
                            <td className="sticky left-0 z-10 bg-white border-b border-r border-gray-200 px-2.5 py-1.5 font-bold text-gray-800 truncate max-w-[125px]">
                              {c.label}
                            </td>
                            {monthDays.map(d => {
                              const cell = c.byDate[d.dateStr];
                              const val = cell?.total || 0;
                              return (
                                <td
                                  key={d.dateStr}
                                  title={val > 0 ? `Direkt: ${cell.direct} | İndirekt: ${cell.indirect}` : undefined}
                                  className={`border-b border-r border-gray-100 text-center py-1.5 font-semibold ${
                                    d.isWeekend ? 'bg-gray-50' : ''
                                  } ${val > 0 ? 'text-gray-900' : 'text-gray-300'}`}
                                >
                                  {val > 0 ? val : '·'}
                                </td>
                              );
                            })}
                            <td className="border-b border-r border-gray-100 bg-emerald-50/40 text-emerald-700 text-center font-bold">
                              {c.totalDirect}
                            </td>
                            <td className="border-b border-r border-gray-100 bg-sky-50/40 text-sky-700 text-center font-bold">
                              {c.totalIndirect}
                            </td>
                            <td className="border-b border-gray-200 bg-emerald-50/80 text-emerald-900 text-center font-black">
                              {c.total}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-emerald-50/70 text-emerald-800 font-bold text-[9.5px]">
                          <td className="sticky left-0 z-10 bg-emerald-50 border-b border-r border-emerald-200 px-2.5 py-1.5">
                            DİREKT TOP.
                          </td>
                          {monthDays.map(d => {
                            const val = monthlyPersonnelData.dailyTotals[d.dateStr]?.direct || 0;
                            return (
                              <td key={d.dateStr} className="border-b border-r border-emerald-100 text-center py-1.5">
                                {val > 0 ? val : ''}
                              </td>
                            );
                          })}
                          <td className="border-b border-r border-emerald-100 text-center py-1.5">{monthlyPersonnelData.grandDirect}</td>
                          <td className="border-b border-r border-emerald-100 text-center py-1.5 text-gray-400">-</td>
                          <td className="border-b border-emerald-100 text-center py-1.5">{monthlyPersonnelData.grandDirect}</td>
                        </tr>
                        <tr className="bg-sky-50/70 text-sky-800 font-bold text-[9.5px]">
                          <td className="sticky left-0 z-10 bg-sky-50 border-b border-r border-sky-200 px-2.5 py-1.5">
                            İNDİREKT TOP.
                          </td>
                          {monthDays.map(d => {
                            const val = monthlyPersonnelData.dailyTotals[d.dateStr]?.indirect || 0;
                            return (
                              <td key={d.dateStr} className="border-b border-r border-sky-100 text-center py-1.5">
                                {val > 0 ? val : ''}
                              </td>
                            );
                          })}
                          <td className="border-b border-r border-sky-100 text-center py-1.5 text-gray-400">-</td>
                          <td className="border-b border-r border-sky-100 text-center py-1.5">{monthlyPersonnelData.grandIndirect}</td>
                          <td className="border-b border-sky-100 text-center py-1.5">{monthlyPersonnelData.grandIndirect}</td>
                        </tr>
                        <tr className="bg-emerald-100/80 text-emerald-900 font-black">
                          <td className="sticky left-0 z-10 bg-emerald-100 border-r border-emerald-200 px-2.5 py-2">
                            GÜNLÜK TOP.
                          </td>
                          {monthDays.map(d => {
                            const val = monthlyPersonnelData.dailyTotals[d.dateStr]?.total || 0;
                            return (
                              <td key={d.dateStr} className="border-r border-emerald-200/60 text-center py-2">
                                {val > 0 ? val : ''}
                              </td>
                            );
                          })}
                          <td className="border-r border-emerald-200/60 text-center py-2">{monthlyPersonnelData.grandDirect}</td>
                          <td className="border-r border-emerald-200/60 text-center py-2">{monthlyPersonnelData.grandIndirect}</td>
                          <td className="text-center py-2">{monthlyPersonnelData.grandTotal}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* FOTOĞRAF BÜYÜTME (LIGHTBOX) */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-[80] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <button
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-5 right-5 bg-white/15 hover:bg-white/25 text-white p-2.5 rounded-full"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhoto.dataUrl}
            alt={`Foto ${lightboxPhoto.number}`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-2xl"
          />
          <p className="text-white text-xs font-bold mt-4 text-center max-w-sm">
            Foto #{lightboxPhoto.number}{lightboxPhoto.caption ? ` — ${lightboxPhoto.caption}` : ''}
          </p>
        </div>
      )}

      {/* ÖZEL ONAY MODALI */}
      {confirmModal && (
        <div className="fixed inset-0 bg-gray-900/75 backdrop-blur-sm z-[75] flex items-center justify-center p-5 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-xs p-6 shadow-2xl border border-gray-100">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 border ${
              confirmModal.tone === 'danger'
                ? 'bg-red-50 border-red-100 text-red-600'
                : 'bg-amber-50 border-amber-100 text-amber-600'
            }`}>
              {confirmModal.tone === 'danger' ? <Trash2 className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
            </div>
            <h3 className="text-lg font-extrabold text-gray-900 tracking-tight mb-2">{confirmModal.title}</h3>
            <p className="text-sm text-gray-600 font-medium leading-relaxed mb-6">{confirmModal.message}</p>
            <div className="flex gap-2.5">
              <button
                onClick={() => setConfirmModal(null)}
                className="flex-1 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition-colors"
              >
                {confirmModal.cancelLabel}
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className={`flex-1 py-3 rounded-xl text-white text-sm font-bold shadow-md active:scale-95 transition-all ${
                  confirmModal.tone === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-gray-900 hover:bg-gray-800'
                }`}
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}