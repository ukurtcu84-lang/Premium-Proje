```html
<!doctype html>
<html lang="tr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
    <title>PMPP</title>
    
    <meta name="theme-color" content="#111827">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="Ukurtcu">
    <meta name="mobile-web-app-capable" content="yes">
    
    <script src="https://cdn.tailwindcss.com"></script>

    <style>
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

      body {
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        -webkit-tap-highlight-color: transparent;
        overscroll-behavior-y: none;
        -webkit-user-select: none;
        user-select: none;
        background-color: #111827;
        color: #f9fafb;
      }

      input, textarea, select {
        -webkit-user-select: auto;
        user-select: auto;
      }

      .pb-safe { padding-bottom: env(safe-area-inset-bottom, 20px); }
      .mb-safe { margin-bottom: env(safe-area-inset-bottom, 20px); }
      .pt-safe { padding-top: env(safe-area-inset-top, 12px); }

      /* Özel kaydırma çubuğu gizleme */
      .no-scrollbar::-webkit-scrollbar {
        display: none;
      }
      .no-scrollbar {
        -ms-overflow-style: none;
        scrollbar-width: none;
      }

      /* Kaydırılabilir kart geçiş animasyonu */
      .swipe-card-surface {
        touch-action: pan-y;
        will-change: transform;
      }
      .swipe-card-animate {
        transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
      }

      /* Modal animasyonu */
      @keyframes modalSlideUp {
        from { opacity: 0; transform: translateY(24px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .modal-enter {
        animation: modalSlideUp 0.2s ease-out forwards;
      }
    </style>
  </head>
  <body class="bg-gray-900 text-gray-100 selection:bg-blue-500 selection:text-white antialiased overflow-x-hidden">
    
    <!-- Üst Başlık (Header) -->
    <header class="sticky top-0 z-30 bg-gray-900/95 backdrop-blur-md border-b border-gray-800 pt-safe">
      <div class="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-900/30 font-extrabold text-white tracking-tight text-base">
            PM
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h1 class="text-base font-bold text-white tracking-tight">PMPP Saha</h1>
              <span class="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/20">Ukurtcu</span>
            </div>
            <p id="active-project-subtitle" class="text-xs text-gray-400 truncate max-w-[210px] sm:max-w-xs">
              Aktif Proje Seçilmedi
            </p>
          </div>
        </div>

        <button onclick="resetDemoData()" title="Varsayılan Verilere Dön" class="p-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white border border-gray-700/70 transition active:scale-95">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </button>
      </div>
    </header>

    <!-- Ana İçerik Alanı -->
    <main class="max-w-2xl mx-auto px-4 pt-4 pb-28">
      
      <!-- 1. SEKME: PROJE PORTFÖYÜ -->
      <section id="view-portfolio" class="space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-lg font-bold text-white">Proje Portföyü</h2>
            <p class="text-xs text-gray-400">Eski işleri silmek için kartı sağa veya sola çekin</p>
          </div>
          <button onclick="openProjectModal()" class="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-lg shadow-blue-900/30 transition">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Yeni Proje
          </button>
        </div>

        <!-- Filtre Sekmeleri -->
        <div class="grid grid-cols-3 gap-1.5 bg-gray-800/80 p-1 rounded-xl border border-gray-700/60">
          <button onclick="setPortfolioFilter('all')" id="pfilter-all" class="pfilter-btn py-2 text-xs font-semibold rounded-lg transition bg-gray-700 text-white shadow">
            Tümü (<span id="count-all">0</span>)
          </button>
          <button onclick="setPortfolioFilter('active')" id="pfilter-active" class="pfilter-btn py-2 text-xs font-semibold rounded-lg transition text-gray-400 hover:text-white">
            Devam Eden (<span id="count-active">0</span>)
          </button>
          <button onclick="setPortfolioFilter('completed')" id="pfilter-completed" class="pfilter-btn py-2 text-xs font-semibold rounded-lg transition text-gray-400 hover:text-white">
            Eski İşler (<span id="count-completed">0</span>)
          </button>
        </div>

        <!-- Kaydırma İpucu Kartı -->
        <div class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-gray-800/60 border border-gray-700/60 text-xs text-gray-300">
          <span class="text-red-400 flex-shrink-0">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
            </svg>
          </span>
          <span>İpucu: Listeden bir projeyi <strong class="text-white">sağa veya sola kaydırarak</strong> çöp kutusunu açabilir ve silebilirsiniz.</span>
        </div>

        <!-- Proje Kartları Listesi -->
        <div id="portfolio-list" class="space-y-3">
          <!-- JS ile doldurulacak -->
        </div>
      </section>

      <!-- 2. SEKME: GÜNLÜK SAHA RAPORU -->
      <section id="view-report" class="hidden space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-lg font-bold text-white">Günlük Saha Raporu</h2>
            <p class="text-xs text-gray-400">Hava durumu, eksi/artı sıcaklık ve imalat özeti</p>
          </div>
          <button onclick="copyReportToClipboard()" class="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-lg shadow-emerald-900/30 transition">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
            </svg>
            Raporu Kopyala
          </button>
        </div>

        <!-- Tarih ve Hava Durumu Kartı -->
        <div class="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-4 space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-gray-400 mb-1.5">Rapor Tarihi</label>
              <input type="date" id="report-date" onchange="saveCurrentReport()" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-gray-400 mb-1.5">Hava Durumu</label>
              <select id="report-weather" onchange="saveCurrentReport()" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500">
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

          <!-- Sıcaklık Giriş Alanları (Eksi Değer Tam Destekli) -->
          <div class="pt-2 border-t border-gray-700/60">
            <div class="flex items-center justify-between mb-2">
              <label class="text-xs font-semibold text-gray-300">Saha Sıcaklık Değerleri (°C)</label>
              <span id="frost-warning-badge" class="hidden items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                ❄️ Sıfır Altı / Don Riski
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <!-- Gündüz / Anlık Sıcaklık -->
              <div class="bg-gray-900/90 border border-gray-700 rounded-xl p-3">
                <span class="block text-[11px] font-medium text-gray-400 mb-1.5">Gündüz / Ortalama (°C)</span>
                <div class="flex items-center gap-1.5">
                  <button type="button" onclick="toggleTempSign('report-temp-day')" title="Eksi / Artı İşareti Değiştir" class="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 active:scale-95 text-blue-400 font-bold text-sm border border-gray-700">
                    ±
                  </button>
                  <button type="button" onclick="stepTemp('report-temp-day', -1)" class="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 active:scale-95 text-gray-200 font-bold text-sm border border-gray-700">
                    −
                  </button>
                  <input 
                    type="text" 
                    id="report-temp-day" 
                    inputmode="text"
                    placeholder="Örn: -4.5"
                    oninput="handleTempInput(this)"
                    class="w-full text-center font-bold text-base bg-gray-800/70 border border-gray-600 rounded-lg py-1.5 px-2 text-white focus:outline-none focus:border-blue-500"
                  />
                  <button type="button" onclick="stepTemp('report-temp-day', 1)" class="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 active:scale-95 text-gray-200 font-bold text-sm border border-gray-700">
                    +
                  </button>
                </div>
              </div>

              <!-- Gece / En Düşük Sıcaklık -->
              <div class="bg-gray-900/90 border border-gray-700 rounded-xl p-3">
                <span class="block text-[11px] font-medium text-gray-400 mb-1.5">Gece / En Düşük (°C)</span>
                <div class="flex items-center gap-1.5">
                  <button type="button" onclick="toggleTempSign('report-temp-night')" title="Eksi / Artı İşareti Değiştir" class="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 active:scale-95 text-blue-400 font-bold text-sm border border-gray-700">
                    ±
                  </button>
                  <button type="button" onclick="stepTemp('report-temp-night', -1)" class="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 active:scale-95 text-gray-200 font-bold text-sm border border-gray-700">
                    −
                  </button>
                  <input 
                    type="text" 
                    id="report-temp-night" 
                    inputmode="text"
                    placeholder="Örn: -12"
                    oninput="handleTempInput(this)"
                    class="w-full text-center font-bold text-base bg-gray-800/70 border border-gray-600 rounded-lg py-1.5 px-2 text-white focus:outline-none focus:border-blue-500"
                  />
                  <button type="button" onclick="stepTemp('report-temp-night', 1)" class="px-2.5 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 active:scale-95 text-gray-200 font-bold text-sm border border-gray-700">
                    +
                  </button>
                </div>
              </div>
            </div>
            <p class="text-[11px] text-gray-500 mt-2">Klavyeden doğrudan <code class="text-gray-300">-</code> tuşuyla veya <code class="text-blue-400">±</code> / <code class="text-gray-300">−</code> butonlarıyla eksi sıcaklık girebilirsiniz.</p>
          </div>
        </div>

        <!-- Yapılan İşler & Planlama -->
        <div class="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-4 space-y-4">
          <div>
            <label class="block text-xs font-semibold text-gray-300 mb-1.5">Bugün Yapılan İmalatlar / İşler</label>
            <textarea id="report-done" rows="4" oninput="saveCurrentReport()" placeholder="Örn: B Blok temel kalıp montajı tamamlandı, soğuk hava nedeniyle beton priz koruma örtüleri serildi..." class="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"></textarea>
          </div>

          <div>
            <label class="block text-xs font-semibold text-gray-300 mb-1.5">Yarın Planlanan İşler</label>
            <textarea id="report-planned" rows="3" oninput="saveCurrentReport()" placeholder="Örn: C25/30 antifriz katkılı beton dökümü ve saha drenaj kazısı..." class="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"></textarea>
          </div>

          <div>
            <label class="block text-xs font-semibold text-gray-300 mb-1.5">İSG & Saha Notları</label>
            <textarea id="report-notes" rows="2" oninput="saveCurrentReport()" placeholder="Ekipman durumu, malzeme talebi veya hava muhalefeti notları..." class="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"></textarea>
          </div>

          <button onclick="saveCurrentReport(true)" class="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-semibold text-sm shadow-lg shadow-blue-900/30 transition">
            Raporu Kaydet
          </button>
        </div>
      </section>

      <!-- 3. SEKME: PUANTAJ (FİRMA VE EKİP AYRI SEÇENEKLER) -->
      <section id="view-timesheet" class="hidden space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-lg font-bold text-white">Günlük Puantaj</h2>
            <p class="text-xs text-gray-400">Firma ve ekip bazlı ayrı personel takibi</p>
          </div>
          <button onclick="openWorkerModal()" class="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-lg shadow-blue-900/30 transition">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Personel Ekle
          </button>
        </div>

        <!-- Özet İstatistik Kartları -->
        <div class="grid grid-cols-3 gap-2.5">
          <div class="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-3 text-center">
            <span class="block text-[11px] text-gray-400 font-medium">Listelenen</span>
            <span id="ts-stat-count" class="text-xl font-extrabold text-white mt-0.5 block">0</span>
          </div>
          <div class="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-3 text-center">
            <span class="block text-[11px] text-gray-400 font-medium">Adam-Gün</span>
            <span id="ts-stat-mandays" class="text-xl font-extrabold text-emerald-400 mt-0.5 block">0.0</span>
          </div>
          <div class="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-3 text-center">
            <span class="block text-[11px] text-gray-400 font-medium">Fazla Mesai</span>
            <span id="ts-stat-overtime" class="text-xl font-extrabold text-amber-400 mt-0.5 block">0 sa</span>
          </div>
        </div>

        <!-- Tarih, Firma ve Ekip Ayrı Seçim Paneli -->
        <div class="bg-gray-800/90 border border-gray-700/70 rounded-2xl p-4 space-y-3">
          <div>
            <label class="block text-xs font-semibold text-gray-400 mb-1.5">Puantaj Tarihi</label>
            <input type="date" id="ts-date" onchange="renderTimesheet()" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <!-- 1. Ayrı Seçenek: FİRMA -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-xs font-semibold text-blue-400 flex items-center gap-1">
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  Firma Seçimi
                </label>
                <button type="button" onclick="openCategoryModal('company')" class="text-[11px] font-semibold text-blue-400 hover:text-blue-300">
                  + Firma Ekle
                </button>
              </div>
              <select id="ts-filter-company" onchange="renderTimesheet()" class="w-full bg-gray-900 border border-blue-500/40 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500">
                <!-- JS ile doldurulacak -->
              </select>
            </div>

            <!-- 2. Ayrı Seçenek: EKİP -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-xs font-semibold text-amber-400 flex items-center gap-1">
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  Ekip Seçimi
                </label>
                <button type="button" onclick="openCategoryModal('team')" class="text-[11px] font-semibold text-amber-400 hover:text-amber-300">
                  + Ekip Ekle
                </button>
              </div>
              <select id="ts-filter-team" onchange="renderTimesheet()" class="w-full bg-gray-900 border border-amber-500/40 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500">
                <!-- JS ile doldurulacak -->
              </select>
            </div>
          </div>

          <!-- Toplu İşlem Butonu -->
          <div class="flex items-center justify-between pt-2 border-t border-gray-700/60">
            <span class="text-xs text-gray-400">Filtrelenen tüm personele:</span>
            <button type="button" onclick="markAllFilteredPresent()" class="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition">
              ✓ Tam Gün İşaretle (1.0)
            </button>
          </div>
        </div>

        <!-- Personel Puantaj Listesi -->
        <div id="timesheet-list" class="space-y-3">
          <!-- JS ile doldurulacak -->
        </div>
      </section>
    </main>

    <!-- Alt Navigasyon Çubuğu (Bottom Tab Bar) -->
    <nav class="fixed bottom-0 inset-x-0 z-30 bg-gray-900/95 backdrop-blur-lg border-t border-gray-800 pb-safe">
      <div class="max-w-2xl mx-auto grid grid-cols-3 px-2 py-1.5">
        <button onclick="switchTab('portfolio')" id="nav-portfolio" class="nav-btn flex flex-col items-center justify-center py-2 rounded-xl text-blue-400 transition">
          <svg class="w-6 h-6 mb-0.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <span class="text-[11px] font-semibold">Portföy</span>
        </button>

        <button onclick="switchTab('report')" id="nav-report" class="nav-btn flex flex-col items-center justify-center py-2 rounded-xl text-gray-400 hover:text-gray-200 transition">
          <svg class="w-6 h-6 mb-0.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span class="text-[11px] font-semibold">Günlük Rapor</span>
        </button>

        <button onclick="switchTab('timesheet')" id="nav-timesheet" class="nav-btn flex flex-col items-center justify-center py-2 rounded-xl text-gray-400 hover:text-gray-200 transition">
          <svg class="w-6 h-6 mb-0.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span class="text-[11px] font-semibold">Puantaj</span>
        </button>
      </div>
    </nav>

    <!-- MODAL 1: Yeni Proje Ekleme -->
    <div id="modal-project" class="hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div class="modal-enter w-full max-w-md bg-gray-800 border border-gray-700 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-white">Yeni Proje Ekle</h3>
          <button onclick="closeModal('modal-project')" class="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700">✕</button>
        </div>
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-semibold text-gray-400 mb-1">Proje Adı</label>
            <input type="text" id="new-project-name" placeholder="Örn: Ankara Çankaya Konut Projesi" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-400 mb-1">Konum / Şantiye</label>
            <input type="text" id="new-project-location" placeholder="Örn: Çankaya / Ankara" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-400 mb-1">Proje Durumu</label>
            <select id="new-project-status" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500">
              <option value="active">Devam Eden Aktif İş</option>
              <option value="completed">Eski İş / Tamamlandı</option>
            </select>
          </div>
        </div>
        <div class="flex gap-2 pt-2">
          <button onclick="closeModal('modal-project')" class="flex-1 py-2.5 rounded-xl bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm font-semibold">Vazgeç</button>
          <button onclick="addProject()" class="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">Projeyi Ekle</button>
        </div>
      </div>
    </div>

    <!-- MODAL 2: Yeni Personel Ekleme (Firma ve Ekip Ayrı Dropdown) -->
    <div id="modal-worker" class="hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div class="modal-enter w-full max-w-md bg-gray-800 border border-gray-700 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-white">Yeni Personel Ekle</h3>
          <button onclick="closeModal('modal-worker')" class="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700">✕</button>
        </div>
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-semibold text-gray-400 mb-1">Ad Soyad</label>
            <input type="text" id="new-worker-name" placeholder="Örn: Ahmet Yılmaz" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-400 mb-1">Görev / Unvan</label>
            <input type="text" id="new-worker-role" placeholder="Örn: Kalıpçı Ustası, Saha Mühendisi..." class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-blue-400 mb-1">Bağlı Olduğu Firma</label>
              <select id="new-worker-company" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"></select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-amber-400 mb-1">Çalıştığı Ekip</label>
              <select id="new-worker-team" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"></select>
            </div>
          </div>
        </div>
        <div class="flex gap-2 pt-2">
          <button onclick="closeModal('modal-worker')" class="flex-1 py-2.5 rounded-xl bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm font-semibold">Vazgeç</button>
          <button onclick="addWorker()" class="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">Personeli Kaydet</button>
        </div>
      </div>
    </div>

    <!-- MODAL 3: Yeni Firma veya Yeni Ekip Ekleme -->
    <div id="modal-category" class="hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div class="modal-enter w-full max-w-md bg-gray-800 border border-gray-700 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 id="modal-category-title" class="text-base font-bold text-white">Yeni Ekle</h3>
          <button onclick="closeModal('modal-category')" class="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700">✕</button>
        </div>
        <div>
          <label id="modal-category-label" class="block text-xs font-semibold text-gray-400 mb-1.5">Adı</label>
          <input type="text" id="new-category-name" placeholder="" class="w-full bg-gray-900 border border-gray-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500" />
        </div>
        <div class="flex gap-2 pt-1">
          <button onclick="closeModal('modal-category')" class="flex-1 py-2.5 rounded-xl bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm font-semibold">Vazgeç</button>
          <button onclick="saveCategory()" class="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">Ekle</button>
        </div>
      </div>
    </div>

    <!-- MODAL 4: Proje Silme Onayı (alert/confirm yerine özel arayüz) -->
    <div id="modal-delete-confirm" class="hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div class="modal-enter w-full max-w-sm bg-gray-800 border border-red-500/30 rounded-2xl p-5 space-y-4 shadow-2xl">
        <div class="flex items-center gap-3">
          <div class="w-11 h-11 rounded-xl bg-red-500/20 text-red-400 flex items-center justify-center flex-shrink-0">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
          <div>
            <h3 class="text-base font-bold text-white">Projeyi Sil</h3>
            <p class="text-xs text-gray-400">Bu işlem projeyi portföyden kaldıracaktır.</p>
          </div>
        </div>
        <p id="delete-project-message" class="text-sm text-gray-200 bg-gray-900/80 p-3 rounded-xl border border-gray-700/70"></p>
        <div class="flex gap-2">
          <button onclick="cancelDeleteProject()" class="flex-1 py-2.5 rounded-xl bg-gray-700 hover:bg-gray-600 text-gray-200 text-sm font-semibold">İptal</button>
          <button onclick="confirmDeleteProject()" class="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold shadow-lg shadow-red-900/30">Evet, Sil</button>
        </div>
      </div>
    </div>

    <!-- Bildirim Çubuğu (Toast + Geri Al Desteği) -->
    <div id="toast-container" class="fixed top-16 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
      <div id="toast-box" class="hidden pointer-events-auto flex items-center gap-3 bg-gray-800 border border-gray-700 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-2xl max-w-md w-full justify-between">
        <span id="toast-text">İşlem tamamlandı</span>
        <button id="toast-undo-btn" onclick="undoLastDelete()" class="hidden text-blue-400 hover:text-blue-300 font-bold uppercase tracking-wider px-2 py-1 rounded bg-blue-500/10">
          Geri Al
        </button>
      </div>
    </div>

    <script>
      // ==========================================
      // 1. UYGULAMA DURUMU (STATE) VE VARSAYILAN VERİ
      // ==========================================
      const STORAGE_KEY = 'pmpp_ukurtcu_v1';

      function getTodayISO() {
        const now = new Date();
        const offset = now.getTimezoneOffset() * 60000;
        return new Date(now - offset).toISOString().split('T')[0];
      }

      const defaultState = {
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
            dateRange: 'Eylül 2025 - Devam Ediyor'
          },
          {
            id: 'proj-2',
            name: 'Ostim Endüstriyel Depo & Çelik Konstrüksiyon',
            location: 'Yenimahalle / Ankara',
            status: 'active',
            progress: 42,
            dateRange: 'Ocak 2026 - Devam Ediyor'
          },
          {
            id: 'proj-3',
            name: 'Gölbaşı Villa & İstinat Duvarı İşi (Eski İş)',
            location: 'Gölbaşı / Ankara',
            status: 'completed',
            progress: 100,
            dateRange: 'Mart 2024 - Kasım 2024'
          },
          {
            id: 'proj-4',
            name: 'Eryaman Ticari Plaza Kaba İnşaatı (Eski İş)',
            location: 'Etimesgut / Ankara',
            status: 'completed',
            progress: 100,
            dateRange: 'Haziran 2023 - Şubat 2024'
          }
        ],
        // Firma ve Ekip tamamen ayrı listeler olarak tutulur
        companies: [
          'Ukurtcu İnşaat (Ana Yüklenici)',
          'Kuzey Kalıp & Demir Taşeron',
          'MekanikPro Tesisat Ltd.',
          'Anadolu Elektrik Sistemleri'
        ],
        teams: [
          'Kalıpçı Ekibi',
          'Demirci Ekibi',
          'Beton & Saha Ekibi',
          'Mekanik / Elektrik Ekibi',
          'Teknik Ofis & Yönetim'
        ],
        workers: [
          { id: 'w-1', name: 'Mehmet Kaya', role: 'Kalıpçı Kalfası', company: 'Kuzey Kalıp & Demir Taşeron', team: 'Kalıpçı Ekibi' },
          { id: 'w-2', name: 'Hasan Demir', role: 'Demirci Ustası', company: 'Kuzey Kalıp & Demir Taşeron', team: 'Demirci Ekibi' },
          { id: 'w-3', name: 'Ali Öztürk', role: 'Saha Mühendisi', company: 'Ukurtcu İnşaat (Ana Yüklenici)', team: 'Teknik Ofis & Yönetim' },
          { id: 'w-4', name: 'Mustafa Şahin', role: 'Saha Operatörü', company: 'Ukurtcu İnşaat (Ana Yüklenici)', team: 'Beton & Saha Ekibi' },
          { id: 'w-5', name: 'Emre Yıldız', role: 'Mekanik Ustası', company: 'MekanikPro Tesisat Ltd.', team: 'Mekanik / Elektrik Ekibi' }
        ],
        // Tarihe göre puantaj kayıtları: { "2026-12-09": { "w-1": { status: 1, overtime: 2 } } }
        attendance: {},
        // Proje ve tarihe göre raporlar: { "proj-1_2026-12-09": { weather, tempDay, tempNight, done, planned, notes } }
        reports: {}
      };

      let appState = loadState();
      let pendingDeleteProjectId = null;
      let lastDeletedProject = null;
      let currentCategoryType = 'company'; // 'company' veya 'team'
      let toastTimer = null;

      function loadState() {
        try {
          const saved = localStorage.getItem(STORAGE_KEY);
          if (saved) {
            const parsed = JSON.parse(saved);
            return { ...defaultState, ...parsed };
          }
        } catch (err) {
          console.error('Veri okuma hatası:', err);
        }
        return JSON.parse(JSON.stringify(defaultState));
      }

      function saveState() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
        } catch (err) {
          console.error('Veri kaydetme hatası:', err);
        }
      }

      function resetDemoData() {
        appState = JSON.parse(JSON.stringify(defaultState));
        saveState();
        initUI();
        showToast('Örnek veriler sıfırlandı');
      }

      // ==========================================
      // 2. SEKME GEÇİŞLERİ VE ÜST BAŞLIK
      // ==========================================
      function switchTab(tabName) {
        appState.activeTab = tabName;
        saveState();

        ['portfolio', 'report', 'timesheet'].forEach(t => {
          const section = document.getElementById(`view-${t}`);
          const navBtn = document.getElementById(`nav-${t}`);
          if (t === tabName) {
            section.classList.remove('hidden');
            navBtn.classList.add('text-blue-400');
            navBtn.classList.remove('text-gray-400');
          } else {
            section.classList.add('hidden');
            navBtn.classList.remove('text-blue-400');
            navBtn.classList.add('text-gray-400');
          }
        });

        if (tabName === 'portfolio') renderPortfolio();
        if (tabName === 'report') loadCurrentReport();
        if (tabName === 'timesheet') renderTimesheet();
      }

      function updateHeaderSubtitle() {
        const activeProj = appState.projects.find(p => p.id === appState.activeProjectId);
        const el = document.getElementById('active-project-subtitle');
        el.textContent = activeProj ? activeProj.name : 'Aktif Proje Seçilmedi';
      }

      // ==========================================
      // 3. PROJE PORTFÖYÜ & SAĞA/SOLA KAYDIRARAK SİLME
      // ==========================================
      function setPortfolioFilter(filter) {
        appState.portfolioFilter = filter;
        saveState();
        renderPortfolio();
      }

      function selectActiveProject(id) {
        appState.activeProjectId = id;
        saveState();
        updateHeaderSubtitle();
        renderPortfolio();
        showToast('Aktif şantiye değiştirildi');
      }

      function toggleProjectStatus(id, event) {
        event.stopPropagation();
        const proj = appState.projects.find(p => p.id === id);
        if (!proj) return;
        proj.status = proj.status === 'active' ? 'completed' : 'active';
        if (proj.status === 'completed') proj.progress = 100;
        saveState();
        renderPortfolio();
        showToast(proj.status === 'completed' ? 'Proje eski işlere taşındı' : 'Proje aktif yapıldı');
      }

      function renderPortfolio() {
        const listEl = document.getElementById('portfolio-list');
        const allCount = appState.projects.length;
        const activeCount = appState.projects.filter(p => p.status === 'active').length;
        const completedCount = appState.projects.filter(p => p.status === 'completed').length;

        document.getElementById('count-all').textContent = allCount;
        document.getElementById('count-active').textContent = activeCount;
        document.getElementById('count-completed').textContent = completedCount;

        // Filtre buton stilleri
        ['all', 'active', 'completed'].forEach(f => {
          const btn = document.getElementById(`pfilter-${f}`);
          if (appState.portfolioFilter === f) {
            btn.className = 'pfilter-btn py-2 text-xs font-semibold rounded-lg transition bg-gray-700 text-white shadow';
          } else {
            btn.className = 'pfilter-btn py-2 text-xs font-semibold rounded-lg transition text-gray-400 hover:text-white';
          }
        });

        const filtered = appState.projects.filter(p => {
          if (appState.portfolioFilter === 'active') return p.status === 'active';
          if (appState.portfolioFilter === 'completed') return p.status === 'completed';
          return true;
        });

        if (filtered.length === 0) {
          listEl.innerHTML = `
            <div class="text-center py-10 bg-gray-800/50 border border-dashed border-gray-700 rounded-2xl">
              <p class="text-sm text-gray-400">Bu kategoride proje bulunmuyor.</p>
            </div>
          `;
          return;
        }

        listEl.innerHTML = filtered.map(proj => {
          const isSelected = proj.id === appState.activeProjectId;
          const isCompleted = proj.status === 'completed';

          return `
            <div class="relative overflow-hidden rounded-2xl select-none" data-swipe-wrapper="${proj.id}">
              <!-- Arka Plan: Hem Sola Hem Sağa Çekince Görünecek Çöp Kutusu Katmanı -->
              <div class="absolute inset-0 bg-gradient-to-r from-red-600 via-red-700 to-red-600 flex items-center justify-between px-5 rounded-2xl">
                <!-- Sola/Sağa çekince solda açılan çöp kutusu -->
                <button type="button" onclick="promptDeleteProject('${proj.id}')" class="flex flex-col items-center justify-center text-white active:scale-90 transition p-2" title="Projeyi Sil">
                  <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  <span class="text-[10px] font-bold mt-0.5 uppercase">Sil</span>
                </button>

                <!-- Sola çekince sağda açılan çöp kutusu -->
                <button type="button" onclick="promptDeleteProject('${proj.id}')" class="flex flex-col items-center justify-center text-white active:scale-90 transition p-2" title="Projeyi Sil">
                  <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  <span class="text-[10px] font-bold mt-0.5 uppercase">Sil</span>
                </button>
              </div>

              <!-- Ön Yüz: Kaydırılabilir Proje Kartı -->
              <div 
                data-swipe-card="${proj.id}"
                class="swipe-card-surface swipe-card-animate relative z-10 bg-gray-800 border ${isSelected ? 'border-blue-500 ring-1 ring-blue-500/40' : 'border-gray-700/80'} rounded-2xl p-4 cursor-grab active:cursor-grabbing"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="space-y-1 flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      ${isCompleted 
                        ? '<span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-gray-700 text-gray-300 border border-gray-600">Eski İş / Tamamlandı</span>'
                        : '<span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">Devam Ediyor</span>'
                      }
                      ${isSelected 
                        ? '<span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30">✓ Seçili Şantiye</span>' 
                        : ''
                      }
                    </div>
                    <h3 class="text-sm sm:text-base font-bold text-white truncate">${escapeHTML(proj.name)}</h3>
                    <p class="text-xs text-gray-400 flex items-center gap-1">
                      <svg class="w-3.5 h-3.5 text-gray-500 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      <span>${escapeHTML(proj.location)}</span>
                      <span class="text-gray-600">•</span>
                      <span>${escapeHTML(proj.dateRange || '')}</span>
                    </p>
                  </div>

                  <!-- Durum Değiştirme Butonu -->
                  <button 
                    type="button" 
                    onclick="toggleProjectStatus('${proj.id}', event)" 
                    title="${isCompleted ? 'Tekrar Aktif Yap' : 'Eski İş Olarak İşaretle'}"
                    class="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-gray-900/90 hover:bg-gray-700 text-gray-300 border border-gray-700 flex-shrink-0 transition"
                  >
                    ${isCompleted ? 'Aktifleştir' : 'Tamamla'}
                  </button>
                </div>

                <!-- İlerleme Çubuğu ve Alt Bilgi -->
                <div class="mt-3 pt-3 border-t border-gray-700/60 flex items-center justify-between gap-4">
                  <div class="flex-1">
                    <div class="flex justify-between text-[11px] mb-1">
                      <span class="text-gray-400">Fiziki İlerleme</span>
                      <span class="font-bold text-gray-200">%${proj.progress}</span>
                    </div>
                    <div class="w-full h-1.5 bg-gray-900 rounded-full overflow-hidden">
                      <div class="h-full ${isCompleted ? 'bg-gray-500' : 'bg-blue-500'} rounded-full" style="width: ${proj.progress}%"></div>
                    </div>
                  </div>
                  <span class="text-[10px] text-gray-500 flex items-center gap-1 flex-shrink-0">
                    ⇄ Silmek için kaydır
                  </span>
                </div>
              </div>
            </div>
          `;
        }).join('');

        attachSwipeHandlers();
      }

      // Dokunmatik (Touch) ve Fare (Mouse) ile Sağa/Sola Kaydırma Motoru
      function attachSwipeHandlers() {
        const cards = document.querySelectorAll('[data-swipe-card]');
        let currentlyOpenCard = null;

        cards.forEach(card => {
          const projectId = card.getAttribute('data-swipe-card');
          let startX = 0;
          let startY = 0;
          let baseOffset = 0;
          let currentOffset = 0;
          let isDragging = false;
          let isHorizontal = null;
          let movedDistance = 0;

          const getClientX = e => e.touches ? e.touches[0].clientX : e.clientX;
          const getClientY = e => e.touches ? e.touches[0].clientY : e.clientY;

          const onStart = e => {
            // Butonlara basıldıysa kaydırmayı başlatma
            if (e.target.closest('button')) return;

            // Açık olan başka bir kart varsa kapat
            if (currentlyOpenCard && currentlyOpenCard !== card) {
              currentlyOpenCard.style.transform = 'translateX(0px)';
              currentlyOpenCard.dataset.offset = '0';
              currentlyOpenCard = null;
            }

            startX = getClientX(e);
            startY = getClientY(e);
            baseOffset = parseFloat(card.dataset.offset || '0');
            currentOffset = baseOffset;
            isDragging = true;
            isHorizontal = null;
            movedDistance = 0;
            card.classList.remove('swipe-card-animate');
          };

          const onMove = e => {
            if (!isDragging) return;
            const dx = getClientX(e) - startX;
            const dy = getClientY(e) - startY;
            movedDistance = Math.max(movedDistance, Math.abs(dx));

            if (isHorizontal === null) {
              if (Math.abs(dx) > 7 || Math.abs(dy) > 7) {
                isHorizontal = Math.abs(dx) > Math.abs(dy);
              }
            }

            if (isHorizontal) {
              if (e.cancelable) e.preventDefault();
              // Hem sağa (+) hem sola (-) çekmeye izin ver, maksimum +-150px
              const nextOffset = Math.max(-150, Math.min(150, baseOffset + dx));
              currentOffset = nextOffset;
              card.style.transform = `translateX(${nextOffset}px)`;
            }
          };

          const onEnd = () => {
            if (!isDragging) return;
            isDragging = false;
            card.classList.add('swipe-card-animate');

            // Tıklama ise (kaydırma yapılmadıysa) aktif projeyi seç
            if (movedDistance < 8 && baseOffset === 0) {
              selectActiveProject(projectId);
              return;
            }

            // Çok fazla çekildiyse doğrudan silme onayını aç
            if (Math.abs(currentOffset) >= 135) {
              card.style.transform = 'translateX(0px)';
              card.dataset.offset = '0';
              currentlyOpenCard = null;
              promptDeleteProject(projectId);
              return;
            }

            // Sola (-45px altı) veya sağa (+45px üstü) çekildiyse çöp kutusu açık kalsın
            if (currentOffset <= -45) {
              card.style.transform = 'translateX(-88px)';
              card.dataset.offset = '-88';
              currentlyOpenCard = card;
            } else if (currentOffset >= 45) {
              card.style.transform = 'translateX(88px)';
              card.dataset.offset = '88';
              currentlyOpenCard = card;
            } else {
              card.style.transform = 'translateX(0px)';
              card.dataset.offset = '0';
              if (currentlyOpenCard === card) currentlyOpenCard = null;
            }
          };

          card.addEventListener('touchstart', onStart, { passive: true });
          card.addEventListener('touchmove', onMove, { passive: false });
          card.addEventListener('touchend', onEnd);

          card.addEventListener('mousedown', onStart);
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onEnd);
        });
      }

      function promptDeleteProject(id) {
        const proj = appState.projects.find(p => p.id === id);
        if (!proj) return;
        pendingDeleteProjectId = id;
        document.getElementById('delete-project-message').textContent = `"${proj.name}" projesini silmek istediğinize emin misiniz?`;
        document.getElementById('modal-delete-confirm').classList.remove('hidden');
      }

      function cancelDeleteProject() {
        pendingDeleteProjectId = null;
        document.getElementById('modal-delete-confirm').classList.add('hidden');
      }

      function confirmDeleteProject() {
        if (!pendingDeleteProjectId) return;
        const idx = appState.projects.findIndex(p => p.id === pendingDeleteProjectId);
        if (idx !== -1) {
          lastDeletedProject = { project: appState.projects[idx], index: idx };
          appState.projects.splice(idx, 1);

          if (appState.activeProjectId === pendingDeleteProjectId) {
            appState.activeProjectId = appState.projects[0]?.id || null;
          }
          saveState();
          updateHeaderSubtitle();
          renderPortfolio();
          showToast('Proje silindi', true);
        }
        pendingDeleteProjectId = null;
        document.getElementById('modal-delete-confirm').classList.add('hidden');
      }

      function undoLastDelete() {
        if (!lastDeletedProject) return;
        appState.projects.splice(lastDeletedProject.index, 0, lastDeletedProject.project);
        if (!appState.activeProjectId) {
          appState.activeProjectId = lastDeletedProject.project.id;
        }
        lastDeletedProject = null;
        saveState();
        updateHeaderSubtitle();
        renderPortfolio();
        showToast('Silinen proje geri yüklendi');
      }

      function openProjectModal() {
        document.getElementById('new-project-name').value = '';
        document.getElementById('new-project-location').value = '';
        document.getElementById('new-project-status').value = 'active';
        document.getElementById('modal-project').classList.remove('hidden');
      }

      function addProject() {
        const name = document.getElementById('new-project-name').value.trim();
        const location = document.getElementById('new-project-location').value.trim() || 'Belirtilmedi';
        const status = document.getElementById('new-project-status').value;

        if (!name) {
          showToast('Lütfen proje adını girin');
          return;
        }

        const newProj = {
          id: 'proj-' + Date.now(),
          name,
          location,
          status,
          progress: status === 'completed' ? 100 : 10,
          dateRange: status === 'completed' ? 'Tamamlandı' : 'Yeni Başladı'
        };

        appState.projects.unshift(newProj);
        if (status === 'active') {
          appState.activeProjectId = newProj.id;
        }
        saveState();
        updateHeaderSubtitle();
        renderPortfolio();
        closeModal('modal-project');
        showToast('Yeni proje portföye eklendi');
      }

      // ==========================================
      // 4. GÜNLÜK RAPOR & EKSİ SICAKLIK DESTEĞİ
      // ==========================================
      function handleTempInput(inputEl) {
        let raw = inputEl.value;
        // Virgülü noktaya çevir, sadece rakam, nokta ve eksi işaretine izin ver
        let cleaned = raw.replace(/,/g, '.').replace(/[^0-9.\-]/g, '');

        // Yalnızca en başta tek bir eksi (-) işaretine izin ver
        const startsWithMinus = cleaned.startsWith('-');
        cleaned = cleaned.replace(/-/g, '');

        // Birden fazla ondalık nokta varsa ilkini koru
        const parts = cleaned.split('.');
        if (parts.length > 2) {
          cleaned = parts[0] + '.' + parts.slice(1).join('');
        }

        inputEl.value = (startsWithMinus ? '-' : '') + cleaned;
        updateFrostWarning();
        saveCurrentReport();
      }

      function toggleTempSign(inputId) {
        const inputEl = document.getElementById(inputId);
        let val = inputEl.value.trim();
        if (val.startsWith('-')) {
          inputEl.value = val.substring(1);
        } else {
          inputEl.value = '-' + val;
        }
        inputEl.focus();
        updateFrostWarning();
        saveCurrentReport();
      }

      function stepTemp(inputId, delta) {
        const inputEl = document.getElementById(inputId);
        const current = parseFloat(inputEl.value);
        const base = isNaN(current) ? 0 : current;
        const next = Math.round((base + delta) * 10) / 10;
        inputEl.value = String(next);
        updateFrostWarning();
        saveCurrentReport();
      }

      function updateFrostWarning() {
        const dayVal = parseFloat(document.getElementById('report-temp-day').value);
        const nightVal = parseFloat(document.getElementById('report-temp-night').value);
        const badge = document.getElementById('frost-warning-badge');

        const isSubZero = (!isNaN(dayVal) && dayVal < 0) || (!isNaN(nightVal) && nightVal < 0);
        if (isSubZero) {
          badge.classList.remove('hidden');
          badge.classList.add('inline-flex');
        } else {
          badge.classList.add('hidden');
          badge.classList.remove('inline-flex');
        }
      }

      function getReportKey() {
        const projId = appState.activeProjectId || 'default';
        const date = document.getElementById('report-date').value || getTodayISO();
        return `${projId}_${date}`;
      }

      function loadCurrentReport() {
        const dateEl = document.getElementById('report-date');
        if (!dateEl.value) dateEl.value = getTodayISO();

        const key = getReportKey();
        const saved = appState.reports[key] || {
          weather: '🥶 Ayaz / Don',
          tempDay: '-2',
          tempNight: '-8',
          done: '',
          planned: '',
          notes: ''
        };

        document.getElementById('report-weather').value = saved.weather;
        document.getElementById('report-temp-day').value = saved.tempDay;
        document.getElementById('report-temp-night').value = saved.tempNight;
        document.getElementById('report-done').value = saved.done;
        document.getElementById('report-planned').value = saved.planned;
        document.getElementById('report-notes').value = saved.notes;
        updateFrostWarning();
      }

      function saveCurrentReport(notify = false) {
        const key = getReportKey();
        appState.reports[key] = {
          weather: document.getElementById('report-weather').value,
          tempDay: document.getElementById('report-temp-day').value,
          tempNight: document.getElementById('report-temp-night').value,
          done: document.getElementById('report-done').value,
          planned: document.getElementById('report-planned').value,
          notes: document.getElementById('report-notes').value
        };
        saveState();
        if (notify) showToast('Günlük saha raporu kaydedildi');
      }

      function copyReportToClipboard() {
        const proj = appState.projects.find(p => p.id === appState.activeProjectId);
        const projName = proj ? proj.name : 'Şantiye Raporu';
        const date = document.getElementById('report-date').value;
        const weather = document.getElementById('report-weather').value;
        const tempDay = document.getElementById('report-temp-day').value || '-';
        const tempNight = document.getElementById('report-temp-night').value || '-';
        const done = document.getElementById('report-done').value || 'Belirtilmedi';
        const planned = document.getElementById('report-planned').value || 'Belirtilmedi';
        const notes = document.getElementById('report-notes').value;

        const text = [
          `📋 *GÜNLÜK SAHA RAPORU*`,
          `🏗️ *Proje:* ${projName}`,
          `📅 *Tarih:* ${date}`,
          `🌡️ *Hava / Sıcaklık:* ${weather} | Gündüz: ${tempDay}°C / Gece: ${tempNight}°C`,
          ``,
          `✅ *Yapılan İmalatlar:*`,
          done,
          ``,
          `📌 *Planlanan İşler:*`,
          planned,
          notes ? `\n⚠️ *Notlar:* ${notes}` : ''
        ].filter(Boolean).join('\n');

        const tempArea = document.createElement('textarea');
        tempArea.value = text;
        document.body.appendChild(tempArea);
        tempArea.select();
        try {
          document.execCommand('copy');
          showToast('Rapor panoya kopyalandı');
        } catch (e) {
          showToast('Kopyalama başarısız oldu');
        }
        document.body.removeChild(tempArea);
      }

      // ==========================================
      // 5. PUANTAJ (FİRMA VE EKİP AYRI SEÇENEKLER)
      // ==========================================
      function populateCompanyAndTeamSelects() {
        const filterCompEl = document.getElementById('ts-filter-company');
        const filterTeamEl = document.getElementById('ts-filter-team');
        const prevComp = filterCompEl.value || 'ALL';
        const prevTeam = filterTeamEl.value || 'ALL';

        filterCompEl.innerHTML = `<option value="ALL">Tüm Firmalar (${appState.companies.length})</option>` +
          appState.companies.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');

        filterTeamEl.innerHTML = `<option value="ALL">Tüm Ekipler (${appState.teams.length})</option>` +
          appState.teams.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');

        filterCompEl.value = appState.companies.includes(prevComp) ? prevComp : 'ALL';
        filterTeamEl.value = appState.teams.includes(prevTeam) ? prevTeam : 'ALL';
      }

      function renderTimesheet() {
        const dateEl = document.getElementById('ts-date');
        if (!dateEl.value) dateEl.value = getTodayISO();
        const selectedDate = dateEl.value;

        populateCompanyAndTeamSelects();

        const selectedCompany = document.getElementById('ts-filter-company').value;
        const selectedTeam = document.getElementById('ts-filter-team').value;

        if (!appState.attendance[selectedDate]) {
          appState.attendance[selectedDate] = {};
        }
        const dayRecords = appState.attendance[selectedDate];

        // Firma ve Ekip filtrelerini birbirinden bağımsız uygula
        const filteredWorkers = appState.workers.filter(w => {
          const matchCompany = selectedCompany === 'ALL' || w.company === selectedCompany;
          const matchTeam = selectedTeam === 'ALL' || w.team === selectedTeam;
          return matchCompany && matchTeam;
        });

        // Özet hesaplamaları
        let totalManDays = 0;
        let totalOvertime = 0;

        filteredWorkers.forEach(w => {
          const rec = dayRecords[w.id] || { status: 1, overtime: 0 };
          totalManDays += Number(rec.status || 0);
          totalOvertime += Number(rec.overtime || 0);
        });

        document.getElementById('ts-stat-count').textContent = filteredWorkers.length;
        document.getElementById('ts-stat-mandays').textContent = totalManDays.toFixed(1);
        document.getElementById('ts-stat-overtime').textContent = `${totalOvertime} sa`;

        const listEl = document.getElementById('timesheet-list');

        if (filteredWorkers.length === 0) {
          listEl.innerHTML = `
            <div class="text-center py-10 bg-gray-800/50 border border-dashed border-gray-700 rounded-2xl px-4">
              <p class="text-sm text-gray-300 font-medium">Seçilen Firma ve Ekip kriterine uygun personel bulunamadı.</p>
              <p class="text-xs text-gray-500 mt-1">Filtreleri "Tümü" yapabilir veya yeni personel ekleyebilirsiniz.</p>
            </div>
          `;
          return;
        }

        listEl.innerHTML = filteredWorkers.map(w => {
          const rec = dayRecords[w.id] || { status: 1, overtime: 0 };
          const status = rec.status;
          const overtime = rec.overtime || 0;

          return `
            <div class="bg-gray-800/95 border border-gray-700/80 rounded-2xl p-4 space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <h4 class="text-sm font-bold text-white">${escapeHTML(w.name)}</h4>
                  <p class="text-xs text-gray-400">${escapeHTML(w.role)}</p>
                </div>
                <button type="button" onclick="deleteWorker('${w.id}')" title="Personeli Çıkar" class="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-gray-700/70 transition">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <!-- Firma ve Ekip Ayrı Seçim Rozetleri / Seçicileri -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div class="bg-blue-500/10 border border-blue-500/25 rounded-xl px-2.5 py-1.5">
                  <span class="block text-[10px] font-semibold uppercase tracking-wider text-blue-400">Firma</span>
                  <select onchange="updateWorkerAffiliation('${w.id}', 'company', this.value)" class="w-full bg-transparent text-xs font-semibold text-blue-100 focus:outline-none mt-0.5">
                    ${appState.companies.map(c => `<option class="bg-gray-900 text-white" value="${escapeHTML(c)}" ${w.company === c ? 'selected' : ''}>${escapeHTML(c)}</option>`).join('')}
                  </select>
                </div>

                <div class="bg-amber-500/10 border border-amber-500/25 rounded-xl px-2.5 py-1.5">
                  <span class="block text-[10px] font-semibold uppercase tracking-wider text-amber-400">Ekip</span>
                  <select onchange="updateWorkerAffiliation('${w.id}', 'team', this.value)" class="w-full bg-transparent text-xs font-semibold text-amber-100 focus:outline-none mt-0.5">
                    ${appState.teams.map(t => `<option class="bg-gray-900 text-white" value="${escapeHTML(t)}" ${w.team === t ? 'selected' : ''}>${escapeHTML(t)}</option>`).join('')}
                  </select>
                </div>
              </div>

              <!-- Yevmiye ve Mesai Kontrolleri -->
              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-700/60">
                <div class="flex items-center gap-1.5">
                  <button type="button" onclick="setWorkerAttendance('${w.id}', 1)" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${status === 1 ? 'bg-emerald-600 text-white shadow' : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-700'}">
                    Tam (1.0)
                  </button>
                  <button type="button" onclick="setWorkerAttendance('${w.id}', 0.5)" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${status === 0.5 ? 'bg-amber-600 text-white shadow' : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-700'}">
                    Yarım (0.5)
                  </button>
                  <button type="button" onclick="setWorkerAttendance('${w.id}', 0)" class="px-3 py-1.5 rounded-xl text-xs font-bold transition ${status === 0 ? 'bg-red-600 text-white shadow' : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-700'}">
                    Yok (0)
                  </button>
                </div>

                <!-- Fazla Mesai (+ Saat) -->
                <div class="flex items-center gap-1.5 bg-gray-900 border border-gray-700 rounded-xl px-2 py-1">
                  <span class="text-[11px] text-gray-400 font-medium">Mesai:</span>
                  <button type="button" onclick="changeWorkerOvertime('${w.id}', -1)" class="w-6 h-6 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs">−</button>
                  <span class="text-xs font-bold text-amber-400 min-w-[32px] text-center">${overtime}s</span>
                  <button type="button" onclick="changeWorkerOvertime('${w.id}', 1)" class="w-6 h-6 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs">+</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      }

      function setWorkerAttendance(workerId, statusVal) {
        const date = document.getElementById('ts-date').value || getTodayISO();
        if (!appState.attendance[date]) appState.attendance[date] = {};
        const prev = appState.attendance[date][workerId] || { status: 1, overtime: 0 };
        appState.attendance[date][workerId] = { ...prev, status: statusVal };
        saveState();
        renderTimesheet();
      }

      function changeWorkerOvertime(workerId, delta) {
        const date = document.getElementById('ts-date').value || getTodayISO();
        if (!appState.attendance[date]) appState.attendance[date] = {};
        const prev = appState.attendance[date][workerId] || { status: 1, overtime: 0 };
        const nextOt = Math.max(0, Math.min(16, (prev.overtime || 0) + delta));
        appState.attendance[date][workerId] = { ...prev, overtime: nextOt };
        saveState();
        renderTimesheet();
      }

      function updateWorkerAffiliation(workerId, field, newValue) {
        const worker = appState.workers.find(w => w.id === workerId);
        if (!worker) return;
        worker[field] = newValue;
        saveState();
        renderTimesheet();
        showToast(field === 'company' ? 'Personel firması güncellendi' : 'Personel ekibi güncellendi');
      }

      function markAllFilteredPresent() {
        const date = document.getElementById('ts-date').value || getTodayISO();
        const selectedCompany = document.getElementById('ts-filter-company').value;
        const selectedTeam = document.getElementById('ts-filter-team').value;

        if (!appState.attendance[date]) appState.attendance[date] = {};

        appState.workers.forEach(w => {
          const matchCompany = selectedCompany === 'ALL' || w.company === selectedCompany;
          const matchTeam = selectedTeam === 'ALL' || w.team === selectedTeam;
          if (matchCompany && matchTeam) {
            const prev = appState.attendance[date][w.id] || { overtime: 0 };
            appState.attendance[date][w.id] = { ...prev, status: 1 };
          }
        });

        saveState();
        renderTimesheet();
        showToast('Filtrelenen tüm personel tam gün işaretlendi');
      }

      function openWorkerModal() {
        document.getElementById('new-worker-name').value = '';
        document.getElementById('new-worker-role').value = '';

        const compSelect = document.getElementById('new-worker-company');
        const teamSelect = document.getElementById('new-worker-team');

        compSelect.innerHTML = appState.companies.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
        teamSelect.innerHTML = appState.teams.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');

        // Eğer üst filtrede belirli bir firma/ekip seçiliyse varsayılan olarak onu getir
        const activeFilterComp = document.getElementById('ts-filter-company').value;
        const activeFilterTeam = document.getElementById('ts-filter-team').value;
        if (activeFilterComp !== 'ALL') compSelect.value = activeFilterComp;
        if (activeFilterTeam !== 'ALL') teamSelect.value = activeFilterTeam;

        document.getElementById('modal-worker').classList.remove('hidden');
      }

      function addWorker() {
        const name = document.getElementById('new-worker-name').value.trim();
        const role = document.getElementById('new-worker-role').value.trim() || 'Saha Personeli';
        const company = document.getElementById('new-worker-company').value;
        const team = document.getElementById('new-worker-team').value;

        if (!name) {
          showToast('Lütfen personel adını girin');
          return;
        }

        appState.workers.unshift({
          id: 'w-' + Date.now(),
          name,
          role,
          company,
          team
        });

        saveState();
        renderTimesheet();
        closeModal('modal-worker');
        showToast('Personel puantaj listesine eklendi');
      }

      function deleteWorker(workerId) {
        appState.workers = appState.workers.filter(w => w.id !== workerId);
        saveState();
        renderTimesheet();
        showToast('Personel listeden çıkarıldı');
      }

      function openCategoryModal(type) {
        currentCategoryType = type;
        const titleEl = document.getElementById('modal-category-title');
        const labelEl = document.getElementById('modal-category-label');
        const inputEl = document.getElementById('new-category-name');
        inputEl.value = '';

        if (type === 'company') {
          titleEl.textContent = 'Yeni Firma Ekle';
          labelEl.textContent = 'Firma / Taşeron Unvanı';
          inputEl.placeholder = 'Örn: Yıldız Hafriyat & İnşaat Ltd.';
        } else {
          titleEl.textContent = 'Yeni Ekip Ekle';
          labelEl.textContent = 'Ekip Adı';
          inputEl.placeholder = 'Örn: Sıva & Boya Ekibi';
        }
        document.getElementById('modal-category').classList.remove('hidden');
      }

      function saveCategory() {
        const val = document.getElementById('new-category-name').value.trim();
        if (!val) {
          showToast('Lütfen bir isim girin');
          return;
        }

        if (currentCategoryType === 'company') {
          if (!appState.companies.includes(val)) {
            appState.companies.push(val);
            saveState();
            populateCompanyAndTeamSelects();
            document.getElementById('ts-filter-company').value = val;
            renderTimesheet();
            showToast('Yeni firma eklendi');
          }
        } else {
          if (!appState.teams.includes(val)) {
            appState.teams.push(val);
            saveState();
            populateCompanyAndTeamSelects();
            document.getElementById('ts-filter-team').value = val;
            renderTimesheet();
            showToast('Yeni ekip eklendi');
          }
        }
        closeModal('modal-category');
      }

      // ==========================================
      // 6. YARDIMCI ARAÇLAR (MODAL, TOAST, GÜVENLİK)
      // ==========================================
      function closeModal(modalId) {
        document.getElementById(modalId).classList.add('hidden');
      }

      function showToast(message, canUndo = false) {
        const box = document.getElementById('toast-box');
        const textEl = document.getElementById('toast-text');
        const undoBtn = document.getElementById('toast-undo-btn');

        textEl.textContent = message;
        if (canUndo) {
          undoBtn.classList.remove('hidden');
        } else {
          undoBtn.classList.add('hidden');
        }

        box.classList.remove('hidden');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          box.classList.add('hidden');
        }, canUndo ? 4500 : 2400);
      }

      function escapeHTML(str) {
        return String(str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      }

      function initUI() {
        document.getElementById('report-date').value = getTodayISO();
        document.getElementById('ts-date').value = getTodayISO();
        updateHeaderSubtitle();
        switchTab(appState.activeTab || 'portfolio');
      }

      window.addEventListener('DOMContentLoaded', initUI);
    </script>
  </body>
</html>
```
