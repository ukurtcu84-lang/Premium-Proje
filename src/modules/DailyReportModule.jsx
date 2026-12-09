```react
import React, { useState, useEffect, useMemo } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { 
  CalendarDays, CloudSun, Users, Tractor, FileText, 
  Save, Lock, Plus, Trash2, CheckCircle2, FileDown, AlertTriangle, X
} from 'lucide-react';

const getTodayStr = () => new Date().toISOString().split('T')[0];

// Puantaj için standart şantiye ekip seçenekleri
const TEAM_OPTIONS = [
  'Kaba Yapı Ekibi',
  'Kalıpçı Ekibi',
  'Demirci Ekibi',
  'Beton Ekibi',
  'Duvar & Sıva Ekibi',
  'İnce İşler Ekibi',
  'Boya & Alçı Ekibi',
  'Seramik & Kaplama Ekibi',
  'Elektrik Ekibi',
  'Mekanik / Tesisat Ekibi',
  'Altyapı & Hafriyat Ekibi',
  'İzolasyon Ekibi',
  'Çelik Konstrüksiyon Ekibi',
  'Saha / Genel İşçi',
  'Diğer'
];

export default function DailyReportModule({ activeProject, appId, user, db, isOfflineMode, t }) {
  const [reports, setReports] = useState([]);
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [isLoading, setIsLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // Form State
  const [weather, setWeather] = useState('Güneşli');
  const [temperature, setTemperature] = useState('');
  const [personnel, setPersonnel] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [notes, setNotes] = useState('');
  const [isClosed, setIsClosed] = useState(false);

  // Önceki raporlarda girilen firma isimlerini otomatik öneri olarak topla
  const savedCompanies = useMemo(() => {
    const companySet = new Set();
    reports.forEach(r => {
      (r.personnel || []).forEach(p => {
        if (p.company && p.company.trim()) {
          companySet.add(p.company.trim());
        }
      });
    });
    return Array.from(companySet);
  }, [reports]);

  // Veritabanı Dinleme
  useEffect(() => {
    if (!user || !db || isOfflineMode || !activeProject) return;
    const reportsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'dailyReports');
    const unsub = onSnapshot(reportsRef, (snapshot) => {
      const allData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setReports(allData.filter(r => r.projectId === activeProject.id));
    });
    return () => unsub();
  }, [user, isOfflineMode, activeProject, appId, db]);

  // Seçilen tarihe göre formu doldur
  useEffect(() => {
    const currentReport = reports.find(r => r.date === selectedDate);
    if (currentReport) {
      setWeather(currentReport.weather || 'Güneşli');
      setTemperature(currentReport.temperature !== undefined && currentReport.temperature !== null ? String(currentReport.temperature) : '');
      // Eski kayıtlarda 'team' alanı yoksa boş string ile uyumlu hale getir
      setPersonnel((currentReport.personnel || []).map(p => ({
        id: p.id || Date.now() + Math.random(),
        company: p.company || '',
        team: p.team || '',
        customTeam: p.customTeam || '',
        count: p.count || ''
      })));
      setEquipment(currentReport.equipment || []);
      setNotes(currentReport.notes || '');
      setIsClosed(currentReport.isClosed || false);
    } else {
      setWeather('Güneşli');
      setTemperature('');
      setPersonnel([]);
      setEquipment([]);
      setNotes('');
      setIsClosed(false);
    }
  }, [selectedDate, reports]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Eksi (-) ve ondalıklı değerleri mobilde sorunsuz kabul eden sıcaklık kontrolü
  const handleTemperatureChange = (val) => {
    // Sadece başta opsiyonel '-', rakamlar ve tek bir '.' veya ',' karakterine izin ver
    if (/^-?\d*([.,]\d*)?$/.test(val)) {
      setTemperature(val);
    }
  };

  // Tek dokunuşla artı/eksi (+/-) işaretini değiştirme yardımcısı
  const toggleTemperatureSign = () => {
    if (isClosed) return;
    if (!temperature) {
      setTemperature('-');
    } else if (temperature.startsWith('-')) {
      setTemperature(temperature.slice(1));
    } else {
      setTemperature(`-${temperature}`);
    }
  };

  const handleSaveReport = async (closeDay = false) => {
    if (isClosed) return showToast(t?.dayClosedMsg || "Günü kapatılmış rapor değiştirilemez.");
    
    setIsLoading(true);
    setShowCloseConfirm(false);
    const reportId = `${activeProject.id}_${selectedDate}`;
    
    // Sıcaklık sadece "-" bırakıldıysa boş kaydet
    const cleanTemperature = temperature === '-' ? '' : temperature.replace(',', '.');

    const reportData = {
      projectId: activeProject.id,
      date: selectedDate,
      weather,
      temperature: cleanTemperature,
      personnel,
      equipment,
      notes,
      isClosed: closeDay,
      updatedAt: Date.now()
    };

    try {
      if (!user || !db || isOfflineMode) {
        showToast("Çevrimdışı modda kaydedildi (Simülasyon).");
      } else {
        await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'dailyReports', reportId), reportData);
        showToast(closeDay ? "Gün kapatıldı ve kilitlendi." : "Rapor başarıyla kaydedildi.");
      }
    } catch (error) {
      console.error(error);
      showToast("Kayıt sırasında hata oluştu!");
    } finally {
      setIsLoading(false);
    }
  };

  // Dinamik Liste İşlemleri
  const addPersonnelRow = () => setPersonnel([
    ...personnel, 
    { id: Date.now(), company: '', team: '', customTeam: '', count: '' }
  ]);

  const updatePersonnel = (id, field, value) => {
    setPersonnel(personnel.map(p => p.id === id ? { ...p, [field]: value } : p));
  };

  const removePersonnel = (id) => setPersonnel(personnel.filter(p => p.id !== id));

  const addEquipmentRow = () => setEquipment([...equipment, { id: Date.now(), name: '', count: '' }]);
  const updateEquipment = (id, field, value) => setEquipment(equipment.map(e => e.id === id ? { ...e, [field]: value } : e));
  const removeEquipment = (id) => setEquipment(equipment.filter(e => e.id !== id));

  const totalPersonnel = personnel.reduce((sum, p) => sum + (parseInt(p.count, 10) || 0), 0);

  // Ekip adını PDF ve özetler için çözümle
  const getDisplayTeamName = (p) => {
    if (p.team === 'Diğer') {
      return p.customTeam?.trim() || 'Diğer';
    }
    return p.team || '-';
  };

  // ==========================================
  // PROFESYONEL PDF (YAZDIRMA) MOTORU
  // ==========================================
  const handleExportPDF = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast("Lütfen pop-up engelleyiciyi kapatın veya izin verin.");
      return;
    }

    const displayTemp = temperature && temperature !== '-' ? `${temperature} °C` : 'Belirtilmedi';

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8">
        <title>Günlük Rapor - ${selectedDate}</title>
        <style>
          body { font-family: 'Arial', sans-serif; color: #1e293b; line-height: 1.5; padding: 20px 40px; margin: 0; }
          .header { text-align: center; border-bottom: 3px solid #2563eb; padding-bottom: 15px; margin-bottom: 20px; }
          .header h1 { margin: 0; color: #1e3a8a; font-size: 24px; text-transform: uppercase; }
          .header p { margin: 5px 0 0 0; color: #64748b; font-size: 14px; font-weight: bold; }
          
          .info-table { width: 100%; border-collapse: collapse; margin-bottom: 25px; }
          .info-table td { padding: 8px 12px; border: 1px solid #cbd5e1; font-size: 14px; }
          .info-table td strong { color: #334155; }
          .bg-light { background-color: #f8fafc; }

          .section-title { font-size: 16px; font-weight: bold; color: #1e40af; border-bottom: 2px solid #cbd5e1; margin-bottom: 10px; padding-bottom: 5px; margin-top: 25px; }
          
          .data-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          .data-table th, .data-table td { border: 1px solid #cbd5e1; padding: 10px; text-align: left; font-size: 13px; }
          .data-table th { background-color: #f1f5f9; color: #475569; font-weight: bold; text-transform: uppercase; }
          .data-table .center { text-align: center; }
          .totals { font-weight: bold; background-color: #e2e8f0 !important; }

          .notes-box { background-color: #ffffff; padding: 15px; min-height: 100px; border: 1px solid #cbd5e1; white-space: pre-wrap; font-size: 13px; border-radius: 4px; }

          .footer { margin-top: 60px; display: flex; justify-content: space-between; }
          .signature-box { width: 200px; text-align: center; }
          .signature-line { border-top: 1px solid #000; margin-top: 50px; padding-top: 8px; font-size: 14px; font-weight: bold; }
          
          @media print {
            body { padding: 0; }
            @page { margin: 1cm; size: A4 portrait; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${activeProject.name}</h1>
          <p>GÜNLÜK ŞANTİYE RAPORU</p>
        </div>
        
        <table class="info-table">
          <tr>
            <td class="bg-light" width="20%"><strong>Tarih:</strong></td>
            <td width="30%">${formatDisplayDate(selectedDate)}</td>
            <td class="bg-light" width="20%"><strong>Durum:</strong></td>
            <td width="30%">${isClosed ? 'Kapalı (Kilitli)' : 'Taslak'}</td>
          </tr>
          <tr>
            <td class="bg-light"><strong>Hava Durumu:</strong></td>
            <td>${weather}</td>
            <td class="bg-light"><strong>Sıcaklık:</strong></td>
            <td>${displayTemp}</td>
          </tr>
        </table>

        <div class="section-title">1. PUANTAJ (PERSONEL MEVCUDU)</div>
        ${personnel.length > 0 ? `
          <table class="data-table">
            <thead>
              <tr>
                <th>Firma Adı</th>
                <th>Ekip</th>
                <th class="center" style="width: 110px;">Kişi Sayısı</th>
              </tr>
            </thead>
            <tbody>
              ${personnel.map(p => `
                <tr>
                  <td>${p.company || '-'}</td>
                  <td>${getDisplayTeamName(p)}</td>
                  <td class="center">${p.count || '0'}</td>
                </tr>
              `).join('')}
              <tr class="totals">
                <td colspan="2">TOPLAM PERSONEL</td>
                <td class="center">${totalPersonnel}</td>
              </tr>
            </tbody>
          </table>
        ` : '<p style="font-size: 13px; color: #64748b;">Personel kaydı girilmemiş.</p>'}

        <div class="section-title">2. MAKİNE VE EKİPMAN DURUMU</div>
        ${equipment.length > 0 ? `
          <table class="data-table">
            <thead><tr><th>Makine Adı</th><th class="center" style="width: 120px;">Adet / Saat</th></tr></thead>
            <tbody>
              ${equipment.map(e => `<tr><td>${e.name || '-'}</td><td class="center">${e.count || '0'}</td></tr>`).join('')}
            </tbody>
          </table>
        ` : '<p style="font-size: 13px; color: #64748b;">Makine kaydı girilmemiş.</p>'}

        <div class="section-title">3. GÜNÜN İMALATLARI VE NOTLAR</div>
        <div class="notes-box">${notes ? notes.replace(/\n/g, '<br>') : 'Not girilmemiş.'}</div>

        <div class="footer">
          <div class="signature-box">
            <div class="signature-line">Raporu Hazırlayan<br/><span style="font-size: 11px; font-weight: normal;">(Ad, Soyad, İmza)</span></div>
          </div>
          <div class="signature-box">
            <div class="signature-line">Şantiye Şefi / Yetkili<br/><span style="font-size: 11px; font-weight: normal;">(Ad, Soyad, İmza)</span></div>
          </div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    
    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <div className="pb-28 animate-in fade-in duration-300">
      
      {/* TOAST MESAJI */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 transform -translate-x-1/2 z-50 bg-gray-900 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in slide-in-from-top-4 whitespace-nowrap">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" /> {toastMessage}
        </div>
      )}

      {/* GÜNÜ KAPATMA ONAY MODALI */}
      {showCloseConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-5 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <button 
                onClick={() => setShowCloseConfirm(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <h4 className="text-base font-extrabold text-gray-900 mb-1">Günü Kapat ve Kilitle</h4>
            <p className="text-xs text-gray-600 leading-relaxed mb-5">
              Günü kapattıktan sonra bu rapor üzerinde değişiklik yapılamaz. Onaylıyor musunuz?
            </p>
            <div className="flex gap-2.5">
              <button
                onClick={() => setShowCloseConfirm(false)}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-bold text-xs hover:bg-gray-50"
              >
                Vazgeç
              </button>
              <button
                onClick={() => handleSaveReport(true)}
                className="flex-1 py-2.5 rounded-xl bg-gray-900 text-white font-bold text-xs hover:bg-gray-800 flex items-center justify-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" /> Onayla ve Kilitle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ÜST BİLGİ VE TARİH SEÇİCİ */}
      <div className="px-5 pt-6 pb-2">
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
              onClick={handleExportPDF} 
              className="bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 px-3 py-1.5 rounded-lg text-[11px] font-extrabold tracking-wide flex items-center gap-1.5 transition-colors border border-red-100"
            >
              <FileDown className="w-3.5 h-3.5" /> PDF AL
            </button>
          </div>

          <input 
            type="date" 
            value={selectedDate} 
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-base font-bold text-blue-700 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* HAVA DURUMU VE NEGATİF DESTEKLİ SICAKLIK */}
      <div className="px-5 mt-4">
        <h3 className="text-[11px] font-bold text-blue-700 uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <CloudSun className="w-4 h-4"/> {t?.weather || 'Hava Durumu'}
        </h3>
        <div className="flex gap-2.5">
          <select 
            disabled={isClosed}
            value={weather} 
            onChange={(e) => setWeather(e.target.value)}
            className="flex-[1.6] bg-white border border-gray-200 rounded-xl px-3 py-3 text-sm font-semibold text-gray-700 shadow-sm disabled:opacity-60 focus:outline-none focus:border-blue-500"
          >
            <option value="Güneşli">☀️ Güneşli</option>
            <option value="Bulutlu">☁️ Bulutlu</option>
            <option value="Yağmurlu">🌧️ Yağmurlu</option>
            <option value="Karlı">❄️ Karlı</option>
          </select>

          <div className="flex-[1.2] flex items-center bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden focus-within:border-blue-500">
            <button
              type="button"
              disabled={isClosed}
              onClick={toggleTemperatureSign}
              title="Artı / Eksi Değiştir"
              className="px-2.5 py-3 bg-gray-50 hover:bg-gray-100 active:bg-gray-200 text-blue-600 font-extrabold text-xs border-r border-gray-200 disabled:opacity-50 transition-colors"
            >
              ±
            </button>
            <input 
              disabled={isClosed}
              type="text"
              inputMode="numbersAndPunctuation"
              value={temperature} 
              onChange={(e) => handleTemperatureChange(e.target.value)}
              placeholder="-5" 
              className="w-full min-w-0 bg-transparent pl-2 pr-1 py-3 text-sm font-bold text-gray-700 focus:outline-none disabled:opacity-60"
            />
            <span className="pr-2.5 text-gray-400 font-bold text-xs select-none">°C</span>
          </div>
        </div>
      </div>

      {/* PUANTAJ (FİRMA VE EKİP AYRI SEÇENEKLER) */}
      <div className="px-5 mt-6">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-[11px] font-bold text-emerald-700 uppercase tracking-widest flex items-center gap-1.5">
            <Users className="w-4 h-4"/> {t?.personnelTracker || 'Puantaj (Personel)'}
          </h3>
          <span className="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-md font-bold">
            Toplam: {totalPersonnel}
          </span>
        </div>

        {/* Geçmiş Firma İsimleri Otomatik Tamamlama Listesi */}
        <datalist id="saved-companies-list">
          {savedCompanies.map((comp, idx) => (
            <option key={idx} value={comp} />
          ))}
        </datalist>
        
        <div className="bg-white border border-gray-200 rounded-2xl p-3 shadow-sm space-y-2.5">
          {personnel.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-2">Henüz personel eklenmedi.</p>
          )}
          
          {personnel.map((p) => (
            <div 
              key={p.id} 
              className="bg-gray-50/80 border border-gray-200/80 rounded-xl p-2.5 space-y-2"
            >
              {/* Üst Satır: Firma ve Ekip Ayrı Alanlar */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5 ml-0.5">
                    Firma
                  </label>
                  <input 
                    disabled={isClosed}
                    type="text"
                    list="saved-companies-list"
                    placeholder="Firma adı..." 
                    value={p.company} 
                    onChange={(e) => updatePersonnel(p.id, 'company', e.target.value)}
                    className="w-full min-w-0 bg-white border border-gray-200 rounded-lg px-2.5 py-2 text-[12px] font-semibold text-gray-800 disabled:opacity-60 focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5 ml-0.5">
                    Ekip
                  </label>
                  <select
                    disabled={isClosed}
                    value={p.team}
                    onChange={(e) => updatePersonnel(p.id, 'team', e.target.value)}
                    className="w-full min-w-0 bg-white border border-gray-200 rounded-lg px-2 py-2 text-[12px] font-semibold text-gray-800 disabled:opacity-60 focus:outline-none focus:border-emerald-400"
                  >
                    <option value="">Ekip Seçin...</option>
                    {TEAM_OPTIONS.map((teamOpt) => (
                      <option key={teamOpt} value={teamOpt}>
                        {teamOpt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Eğer 'Diğer' seçildiyse özel ekip adı girişi */}
              {p.team === 'Diğer' && (
                <div>
                  <input
                    disabled={isClosed}
                    type="text"
                    placeholder="Özel ekip adını yazın..."
                    value={p.customTeam || ''}
                    onChange={(e) => updatePersonnel(p.id, 'customTeam', e.target.value)}
                    className="w-full bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-gray-800 disabled:opacity-60 focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}

              {/* Alt Satır: Kişi Sayısı ve Silme Butonu */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2 flex-1">
                  <span className="text-[11px] font-bold text-gray-500">Kişi Sayısı:</span>
                  <input 
                    disabled={isClosed}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    placeholder="0" 
                    value={p.count} 
                    onChange={(e) => updatePersonnel(p.id, 'count', e.target.value)}
                    className="w-24 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-[13px] font-extrabold text-center text-emerald-700 disabled:opacity-60 focus:outline-none focus:border-emerald-400"
                  />
                </div>

                {!isClosed && (
                  <button 
                    type="button"
                    onClick={() => removePersonnel(p.id)} 
                    className="px-2.5 py-1.5 text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5"/> Sil
                  </button>
                )}
              </div>
            </div>
          ))}

          {!isClosed && (
            <button 
              type="button"
              onClick={addPersonnelRow} 
              className="w-full py-2.5 mt-1 border-2 border-dashed border-emerald-200 text-emerald-600 rounded-xl text-xs font-bold flex items-center justify-center gap-1 hover:bg-emerald-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Personel Ekle
            </button>
          )}
        </div>
      </div>

      {/* MAKİNE & EKİPMAN */}
      <div className="px-5 mt-6">
        <h3 className="text-[11px] font-bold text-amber-600 uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <Tractor className="w-4 h-4"/> {t?.equipmentTracker || 'Makine & Ekipman'}
        </h3>
        
        <div className="bg-white border border-gray-200 rounded-2xl p-3 shadow-sm space-y-2">
          {equipment.length === 0 && <p className="text-xs text-gray-400 text-center py-2">Henüz makine eklenmedi.</p>}
          {equipment.map((e) => (
            <div key={e.id} className="flex items-center gap-1.5 w-full">
              <input 
                disabled={isClosed}
                type="text" 
                placeholder="Makine Adı" 
                value={e.name} 
                onChange={(evt) => updateEquipment(e.id, 'name', evt.target.value)}
                className="w-[60%] min-w-0 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-2.5 text-[13px] font-medium text-gray-800 disabled:opacity-60 focus:outline-none focus:border-amber-400"
              />
              <input 
                disabled={isClosed}
                type="number" 
                placeholder="Adet" 
                value={e.count} 
                onChange={(evt) => updateEquipment(e.id, 'count', evt.target.value)}
                className="w-[25%] min-w-0 bg-gray-50 border border-gray-200 rounded-lg px-1 py-2.5 text-[13px] font-bold text-center text-gray-800 disabled:opacity-60 focus:outline-none focus:border-amber-400"
              />
              {!isClosed ? (
                <button 
                  type="button"
                  onClick={() => removeEquipment(e.id)} 
                  className="w-[15%] flex items-center justify-center py-2 text-red-400 hover:text-red-600 bg-red-50 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4"/>
                </button>
              ) : (
                <div className="w-[15%]"></div>
              )}
            </div>
          ))}
          {!isClosed && (
            <button 
              type="button"
              onClick={addEquipmentRow} 
              className="w-full py-2.5 mt-1 border-2 border-dashed border-amber-200 text-amber-600 rounded-xl text-xs font-bold flex items-center justify-center gap-1 hover:bg-amber-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Makine Ekle
            </button>
          )}
        </div>
      </div>

      {/* GÜNLÜK İMALAT VE NOTLAR */}
      <div className="px-5 mt-6">
        <h3 className="text-[11px] font-bold text-gray-600 uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <FileText className="w-4 h-4"/> {t?.dailyNotes || 'Günün İmalatları ve Notlar'}
        </h3>
        <textarea 
          disabled={isClosed}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Bugün sahada neler yapıldı? Aksaklıklar, gelen malzemeler..."
          className="w-full bg-white border border-gray-200 rounded-2xl p-4 text-[13px] font-medium text-gray-800 shadow-sm h-32 resize-none focus:outline-none focus:border-blue-500 disabled:opacity-60 leading-relaxed"
        ></textarea>
      </div>

      {/* KAYDET VE KAPAT BUTONLARI */}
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
              onClick={() => setShowCloseConfirm(true)} 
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
              Bu günün raporu yetkili tarafından kapatılmış ve kilitlenmiştir. Düzenleme yapılamaz.
            </p>
          </div>
        )}
      </div>

    </div>
  );
}
```