const VERSION = 'v1.1.5';
const FRONTEND_ASSET_BASE = new URL('.', document.currentScript.src);

// Data source filter (Both / Japan only / Taiwan only)
// Filter rendering only; keep receiving and caching data for country switches.
const DATA_SOURCE_KEY = 'webquake_data_source';
let dataSourceFilter = localStorage.getItem(DATA_SOURCE_KEY) || 'both';
function showJapan()  { return dataSourceFilter !== 'tw'; }
function showTaiwan() { return dataSourceFilter !== 'jp'; }

function updateDataSourceFilterUI() {
    const ids = { both: 'ds-filter-both', jp: 'ds-filter-jp', tw: 'ds-filter-tw' };
    for (const [mode, id] of Object.entries(ids)) {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('active', dataSourceFilter === mode);
    }
}

function setDataSourceFilter(mode) {
    dataSourceFilter = mode;
    localStorage.setItem(DATA_SOURCE_KEY, mode);
    updateDataSourceFilterUI();
    reapplyDataSourceFilter();
    // Reset the sidebar override when the global filter changes.
    sidebarFilterOverride = null;
    try { localStorage.removeItem(SIDEBAR_FILTER_KEY); } catch(e) {}
    updateSidebarFilterUI();
    renderSidebar(lastQuakeData);
}

// Earthquake History sidebar filter (Both / JP / TW)
// Follow the global filter until a sidebar button sets an override.
// Changing the global filter resets that override.
const SIDEBAR_FILTER_KEY = 'webquake_sidebar_filter';
let sidebarFilterOverride = localStorage.getItem(SIDEBAR_FILTER_KEY) || null;

function effectiveSidebarFilter() {
    return sidebarFilterOverride || dataSourceFilter;
}

function updateSidebarFilterUI() {
    const ids = { both: 'sb-filter-both', jp: 'sb-filter-jp', tw: 'sb-filter-tw' };
    const eff = effectiveSidebarFilter();
    for (const [mode, id] of Object.entries(ids)) {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('active', eff === mode);
    }
}

function setSidebarFilter(mode) {
    sidebarFilterOverride = mode;
    try { localStorage.setItem(SIDEBAR_FILTER_KEY, mode); } catch(e) {}
    updateSidebarFilterUI();
    renderSidebar(lastQuakeData);
}

// OneSignal push notifications
const NOTIF_LANG_KEY = 'webquake_notif_lang';

function getNotificationLanguage() {
    // Chinese UI defaults to English notifications; only EN/JA content exists.
    const stored = localStorage.getItem(NOTIF_LANG_KEY);
    if (stored) return stored;
    return currentLanguage === 'zh' ? 'en' : currentLanguage;
}

function updateNotifLanguageUI(lang) {
    const enBtn = document.getElementById('notif-lang-en');
    const jaBtn = document.getElementById('notif-lang-ja');
    if (enBtn) enBtn.classList.toggle('active', lang === 'en');
    if (jaBtn) jaBtn.classList.toggle('active', lang === 'ja');
}

function setNotificationLanguage(lang) {
    localStorage.setItem(NOTIF_LANG_KEY, lang);
    updateNotifLanguageUI(lang);
    if (window.OneSignal) {
        window.OneSignal.User.setLanguage(lang);
    }
    updateNtfyUI();
}

async function refreshNotificationUI() {
    const OneSignal = window.OneSignal;
    if (!OneSignal) return;
    const optedIn = OneSignal.User.PushSubscription.optedIn;
    const enabledToggle = document.getElementById('tog-notif-enabled');
    const alertsToggle = document.getElementById('tog-notif-alerts');
    const forecastsToggle = document.getElementById('tog-notif-forecasts');
    if (enabledToggle) enabledToggle.checked = !!optedIn;
    const tagToggles = [alertsToggle, forecastsToggle].filter(Boolean);
    for (const toggle of tagToggles) toggle.disabled = !optedIn;
    if (optedIn) {
        const tags = await OneSignal.User.getTags();
        if (alertsToggle) alertsToggle.checked = tags['alerts'] === 'subscribed';
        if (forecastsToggle) forecastsToggle.checked = tags['forecasts'] === 'subscribed';
    } else {
        for (const toggle of tagToggles) toggle.checked = false;
    }
    updateNtfyUI();
}

// ntfy push notifications (self-hosted, parallel to OneSignal)
// These public topic names must match WEBQUAKE_NTFY_TOPIC_*_EN / *_JA.
// ntfy uses separate topics for each notification language.
const NTFY_SERVER = 'SERVER_URL';
const NTFY_TOPICS = {
    en: { alerts: 'webquake-alerts-en', forecasts: 'webquake-forecasts-en' },
    ja: { alerts: 'webquake-alerts-ja', forecasts: 'webquake-forecasts-ja' },
};
const NTFY_ENABLED_KEY = 'webquake_ntfy_enabled';
const NTFY_APP_LINKS = {
    ios: 'https://apps.apple.com/us/app/ntfy/id1625396347',
    android: 'https://play.google.com/store/apps/details?id=io.heckel.ntfy',
};

function detectPlatform() {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return 'desktop';
}

function renderNtfySubscribeLinks() {
    const container = document.getElementById('ntfy-subscribe-links');
    if (!container) return;
    const platform = detectPlatform();
    const lang = getNotificationLanguage();
    const langTopics = NTFY_TOPICS[lang] || NTFY_TOPICS.en;
    const topics = [
        { key: langTopics.alerts, en: 'EEW &amp; Tsunami Alerts', ja: '緊急地震速報・津波警報', zh: '緊急地震速報與海嘯警報' },
        { key: langTopics.forecasts, en: 'Earthquake Forecasts', ja: '地震動予測', zh: '地震動預測' },
    ];
    // Notification language is EN/JA; subscribe instructions follow the UI language.
    let html = `<div class="settings-note">
        <span class="en">Showing topics for notification language: ${lang.toUpperCase()}. Change it above to switch.</span>
        <span class="ja">通知言語: ${lang.toUpperCase()} のトピックを表示中です。上の設定で切り替えられます。</span>
        <span class="zh">目前顯示通知語言為 ${lang.toUpperCase()} 的主題。可於上方設定切換。</span>
    </div>`;
    if (platform === 'android') {
        // The Android app supports ntfy:// deep links straight to the subscribe screen.
        html += `<a class="ntfy-btn" href="${NTFY_APP_LINKS.android}" target="_blank" rel="noopener">
            <span class="en">Get the ntfy app</span><span class="ja">ntfyアプリを入手</span><span class="zh">取得ntfy應用程式</span>
        </a>`;
        for (const t of topics) {
            html += `<a class="ntfy-btn" href="ntfy://${NTFY_SERVER}/${t.key}">
                <span class="en">Subscribe: ${t.en}</span><span class="ja">登録: ${t.ja}</span><span class="zh">訂閱：${t.zh}</span>
            </a>`;
        }
        html += `<div class="settings-note">
            <span class="en">If the app isn't installed yet, install it first, then tap the subscribe links again. Server: ${NTFY_SERVER}</span>
            <span class="ja">アプリが未インストールの場合は、先にインストールしてから登録リンクを再度タップしてください。サーバー: ${NTFY_SERVER}</span>
            <span class="zh">若尚未安裝應用程式，請先安裝後再次點擊訂閱連結。伺服器：${NTFY_SERVER}</span>
        </div>`;
    } else if (platform === 'ios') {
        // On iOS, subscribe manually inside ntfy; these deep links are Android-only.
        html += `<a class="ntfy-btn" href="${NTFY_APP_LINKS.ios}" target="_blank" rel="noopener">
            <span class="en">Get the ntfy app</span><span class="ja">ntfyアプリを入手</span><span class="zh">取得ntfy應用程式</span>
        </a>`;
        html += `<div class="settings-note">
            <span class="en">The iOS app can't be deep-linked yet. After installing: open ntfy &rarr; Settings &rarr; Default Server, enter <code>https://${NTFY_SERVER}</code>, then tap "+" and subscribe to each topic below by name.</span>
            <span class="ja">iOS版アプリはまだディープリンクに対応していません。インストール後: ntfyを開く → 設定 → デフォルトサーバー に <code>https://${NTFY_SERVER}</code> を入力し、「+」をタップして以下のトピック名を登録してください。</span>
            <span class="zh">iOS版應用程式尚不支援深層連結。安裝後：開啟ntfy &rarr; 設定 &rarr; 預設伺服器，輸入 <code>https://${NTFY_SERVER}</code>，然後點擊「+」並依名稱訂閱下方各主題。</span>
        </div>`;
        for (const t of topics) {
            html += `<div class="ntfy-topic-row">
                <span class="ntfy-topic-name">${t.key}</span>
                <button type="button" class="ntfy-btn ntfy-copy-btn" data-topic="${t.key}">
                    <span class="en">Copy</span><span class="ja">コピー</span><span class="zh">複製</span>
                </button>
            </div>`;
        }
    } else {
        html += `<div class="settings-note">
            <span class="en">On desktop, ntfy still relies on browser push and has the same reliability limits as above. You can open these topics in a browser instead:</span>
            <span class="ja">デスクトップでは、ntfyもブラウザのプッシュ通知に依存するため上記と同じ制約があります。代わりにブラウザで以下のトピックを開くこともできます：</span>
            <span class="zh">在桌面版中，ntfy仍依賴瀏覽器推播通知，因此有與上述相同的可靠性限制。您也可以改用瀏覽器開啟以下主題：</span>
        </div>`;
        for (const t of topics) {
            html += `<a class="ntfy-btn" href="https://${NTFY_SERVER}/${t.key}" target="_blank" rel="noopener">
                <span class="en">Open: ${t.en}</span><span class="ja">開く: ${t.ja}</span><span class="zh">開啟：${t.zh}</span>
            </a>`;
        }
    }
    container.innerHTML = html;
    container.querySelectorAll('.ntfy-copy-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            navigator.clipboard?.writeText(btn.dataset.topic).catch(() => {});
        });
    });
}

function toggleNtfyEnabled() {
    const checkbox = document.getElementById('tog-ntfy-enabled');
    if (!checkbox) return;
    localStorage.setItem(NTFY_ENABLED_KEY, checkbox.checked ? '1' : '0');
    updateNtfyUI();
}

function updateNtfyUI() {
    const enabled = localStorage.getItem(NTFY_ENABLED_KEY) === '1';
    const checkbox = document.getElementById('tog-ntfy-enabled');
    if (checkbox) checkbox.checked = enabled;
    const linksContainer = document.getElementById('ntfy-subscribe-links');
    if (linksContainer) {
        linksContainer.style.display = enabled ? '' : 'none';
        if (enabled) renderNtfySubscribeLinks();
    }
    const warning = document.getElementById('ntfy-onesignal-warning');
    if (!warning) return;
    let oneSignalOptedIn = false;
    if (window.OneSignal) {
        // The OneSignal user API may still be initialising.
        try { oneSignalOptedIn = !!window.OneSignal.User.PushSubscription.optedIn; } catch (e) {}
    }
    warning.style.display = (enabled && oneSignalOptedIn) ? '' : 'none';
}

async function toggleNotifications() {
    const OneSignal = window.OneSignal;
    const checkbox = document.getElementById('tog-notif-enabled');
    if (!OneSignal) {
        if (checkbox) checkbox.checked = false;
        return;
    }
    try {
        if (checkbox.checked) {
            if (OneSignal.Notifications.permission !== true) {
                await OneSignal.Notifications.requestPermission();
            }
            if (OneSignal.Notifications.permission === true) {
                await OneSignal.User.PushSubscription.optIn();
                OneSignal.User.setLanguage(getNotificationLanguage());
            } else {
                alert(t(
                    'Notification permission was not granted. Please check your browser settings.',
                    '通知が許可されていません。ブラウザの設定を確認してください。',
                    '尚未取得通知權限，請檢查瀏覽器設定。'
                ));
            }
        } else {
            await OneSignal.User.PushSubscription.optOut();
        }
    } catch (error) {
        console.error('Failed to toggle notifications:', error);
    }
    await refreshNotificationUI();
}

async function toggleNotifTag(tagKey, checkboxId) {
    const OneSignal = window.OneSignal;
    const checkbox = document.getElementById(checkboxId);
    if (!OneSignal || !checkbox) return;
    try {
        if (checkbox.checked) {
            await OneSignal.User.addTag(tagKey, 'subscribed');
        } else {
            await OneSignal.User.removeTag(tagKey);
        }
    } catch (error) {
        console.error(`Failed to update '${tagKey}' subscription:`, error);
        checkbox.checked = !checkbox.checked;
    }
}

function toggleAlertsTag() {
    return toggleNotifTag('alerts', 'tog-notif-alerts');
}

function toggleForecastsTag() {
    return toggleNotifTag('forecasts', 'tog-notif-forecasts');
}

window.OneSignalDeferred = window.OneSignalDeferred || [];
OneSignalDeferred.push(async function(OneSignal) {
    window.OneSignal = OneSignal;
    updateNotifLanguageUI(getNotificationLanguage());
    OneSignal.User.setLanguage(getNotificationLanguage());
    await refreshNotificationUI();
    OneSignal.User.PushSubscription.addEventListener('change', refreshNotificationUI);
    OneSignal.Notifications.addEventListener('permissionChange', refreshNotificationUI);
});

updateNtfyUI();

document.getElementById('bottom-version').textContent = '– ' + VERSION;

// Audio
const sndNewQuake       = document.getElementById('snd-new-quake');
const sndNewInfo        = document.getElementById('snd-new-info');
const sndNewReport      = document.getElementById('snd-new-report');
const sndSecondaryQuake = document.getElementById('snd-secondary-quake');
const sndNewTsunami     = document.getElementById('snd-new-tsunami');
const sndTsunamiWarning = document.getElementById('snd-tsunami-warning');

function playSound(audio) {
    // never honk live alert sounds while showing historical data
    if (replayActive) return;
    audio.currentTime = 0;
    audio.play().catch(() => {});
}

let muteEewAlert       = false;
let muteEewReport      = false;
let muteReport         = false;
let muteTsunamiWarning = false;
let muteTsunamiAdvisory = false;

const QUAKE_SOUND_SETTINGS_KEY = 'webquake_dev_quake_sound_settings';
const SOUND_THRESHOLD_VALUES = ['all', '1', '2', '3', '4', '5-', '5+', '6-', '6+', '7'];
let quakeSoundSettings = loadQuakeSoundSettings();

function loadQuakeSoundSettings() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(QUAKE_SOUND_SETTINGS_KEY)); } catch (e) {}
    return {
        eewThreshold: SOUND_THRESHOLD_VALUES.includes(saved?.eewThreshold) ? saved.eewThreshold : 'all',
        reportThreshold: SOUND_THRESHOLD_VALUES.includes(saved?.reportThreshold) ? saved.reportThreshold : 'all',
        belowThreshold: saved?.belowThreshold === 'secondary' ? 'secondary' : 'silent'
    };
}

function setQuakeSoundSetting(name, value) {
    if (name === 'belowThreshold' ? !['silent', 'secondary'].includes(value) :
        !['eewThreshold', 'reportThreshold'].includes(name) || !SOUND_THRESHOLD_VALUES.includes(value)) return;
    quakeSoundSettings[name] = value;
    try { localStorage.setItem(QUAKE_SOUND_SETTINGS_KEY, JSON.stringify(quakeSoundSettings)); } catch (e) {}
}

function updateQuakeSoundSettingsUI() {
    for (const [id, name] of [['sound-eew-threshold', 'eewThreshold'], ['sound-report-threshold', 'reportThreshold']]) {
        const select = document.getElementById(id);
        select.replaceChildren(...SOUND_THRESHOLD_VALUES.map(value => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = value === 'all' ? t('All intensities', 'すべての震度', '所有震度') : value;
            return option;
        }));
        select.value = quakeSoundSettings[name];
    }
    const below = document.getElementById('sound-below-threshold');
    below.options[0].textContent = t('Silent', '無音', '靜音');
    below.options[1].textContent = t('Secondary sound', 'サブ音', '次要音效');
    below.value = quakeSoundSettings.belowThreshold;
}

function quakeSoundIntensity(data) {
    if (soundLocation && (data.area_intensities || []).length) {
        const code = findRegionCodeForPoint(soundLocation.lat, soundLocation.lon);
        return Math.max(-1, ...data.area_intensities
            .filter(area => code != null && String(area.code) === String(code))
            .map(area => intRank(area.max_int)));
    }
    return intRank(data.max_int);
}

function quakeSoundMode(data, threshold) {
    const intensity = quakeSoundIntensity(data);
    // An early report may not yet have an intensity estimate. Preserve its
    // normal sound until a known intensity can be compared with the threshold.
    if (threshold === 'all' || intensity < 0 || intensity >= intRank(threshold)) return 'normal';
    return quakeSoundSettings.belowThreshold;
}

// Local to this browser; never sent to the server or used by rendering filters.
const SOUND_LOCATION_KEY = 'webquake_dev_sound_location';
let soundLocation = null;
try {
    const saved = JSON.parse(localStorage.getItem(SOUND_LOCATION_KEY));
    if (validSoundLocation(saved)) soundLocation = saved;
} catch (e) {}
let soundLocationRevision = 0;
let choosingSoundLocation = false;
let soundLocationMark = null;

function validSoundLocation(point) {
    return point && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
        Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

function setSoundLocation(point) {
    if (point !== null && !validSoundLocation(point)) return;
    soundLocation = point;
    soundLocationRevision++;
    try {
        if (point) localStorage.setItem(SOUND_LOCATION_KEY, JSON.stringify(point));
        else localStorage.removeItem(SOUND_LOCATION_KEY);
    } catch (e) {}
    cancelSoundLocationSelection();
    updateSoundLocationUI();
}

function chooseSoundLocation() {
    choosingSoundLocation = true;
    document.getElementById('settings-popup').classList.remove('visible');
    collapseSidebarOnMobile();
    document.getElementById('sound-location-prompt').hidden = false;
    map.getContainer().classList.add('choosing-sound-location');
}

function cancelSoundLocationSelection() {
    choosingSoundLocation = false;
    document.getElementById('sound-location-prompt').hidden = true;
    map.getContainer().classList.remove('choosing-sound-location');
}

function updateSoundLocationUI() {
    document.getElementById('sound-location-coordinates').textContent = soundLocation
        ? `${soundLocation.lat.toFixed(4)}, ${soundLocation.lon.toFixed(4)}` : '';
    document.getElementById('clear-sound-location').disabled = !soundLocation;
    if (soundLocationMark) map.removeLayer(soundLocationMark);
    soundLocationMark = soundLocation ? L.circleMarker([soundLocation.lat, soundLocation.lon], {
        radius: 7, color: '#fff', weight: 2, fillColor: '#4a9eff', fillOpacity: 1,
        interactive: false, pane: 'markerPane'
    }).addTo(map) : null;
    updateSoundLocationMarkerSize();
}

function updateSoundLocationMarkerSize() {
    if (!soundLocationMark) return;
    const radius = Math.max(3, Math.min(7, 3 + (map.getZoom() - 5) * 0.8));
    soundLocationMark.setRadius(radius);
    soundLocationMark.setStyle({weight: radius < 5 ? 1 : 2});
}

// Heuristic epicentral radii in km, only for EEWs without regional estimates.
// These are sound-selection limits, not a shaking prediction or safety boundary.
const SOUND_RADIUS_KM = {
    '0': 0, '1': 50, '2': 100, '3': 150, '4': 250,
    '5-': 350, '5+': 450, '6-': 600, '6+': 750, '7': 1000
};

function quakeAffectsSoundLocation(data, allowDistance, point = soundLocation) {
    if (!point) return true;
    const areas = data.area_intensities || [];
    // The presence of regional data is authoritative, even if our region is
    // omitted or has an unknown intensity. Never fall back to distance then.
    if (areas.length) {
        const code = findRegionCodeForPoint(point.lat, point.lon);
        return code != null && areas.some(area => String(area.code) === String(code) && intRank(area.max_int) > 0);
    }
    if (!allowDistance || !validSoundLocation({lat: data.lat, lon: data.lon})) return false;
    const radius = SOUND_RADIUS_KM[data.max_int] || 0;
    return radius > 0 && L.latLng(point.lat, point.lon).distanceTo([data.lat, data.lon]) <= radius * 1000;
}

function withLocalizedQuakeSound(data, allowDistance, play) {
    if (replayActive) return;
    if (!soundLocation) { play(); return; }
    const revision = soundLocationRevision;
    const point = soundLocation;
    const check = () => {
        if (!replayActive && revision === soundLocationRevision &&
            quakeAffectsSoundLocation(data, allowDistance, point)) play();
    };
    // A report can arrive before the GeoJSON. Wait for the existing load rather
    // than silently discarding its regional match during startup.
    if ((data.area_intensities || []).length && !_regionFeatureBounds) japanRegionsReady.then(check);
    else check();
}

function playEewSounds(data, key) {
    withLocalizedQuakeSound(data, true, () => {
        const mode = quakeSoundMode(data, quakeSoundSettings.eewThreshold);
        if (mode !== 'normal') {
            if (mode === 'secondary' && (!muteEewReport || (!muteEewAlert && !seenSecondaryEewOrigins.has(key)))) {
                seenSecondaryEewOrigins.add(key);
                playSound(sndSecondaryQuake);
            }
            return;
        }
        if (!seenEewOrigins.has(key)) {
            seenEewOrigins.add(key);
            if (!muteEewAlert) playSound(sndNewQuake);
        }
        if (!muteEewReport) playSound(sndNewReport);
    });
}

function playQuakeInfoSound(data, key, ts, fp, suppress = false) {
    withLocalizedQuakeSound(data, false, () => {
        const mode = quakeSoundMode(data, quakeSoundSettings.reportThreshold);
        // Local intensity can cross the threshold without the event maximum
        // changing, so include it in the shared live/history fingerprint.
        fp = [fp, quakeSoundIntensity(data), mode].join('|');
        const matchKey = resolveQuakeSoundKey(key, ts);
        const prev = quakeInfoSoundState.get(matchKey);
        if ((!prev || prev.fp !== fp) && !muteReport && !suppress) {
            if (mode === 'normal') playSound(sndNewInfo);
            else if (mode === 'secondary') playSound(sndSecondaryQuake);
        }
        quakeInfoSoundState.set(matchKey, { ts, fp });
    });
}

function toggleSettings() {
    closeBarMenus();
    if (window.innerWidth <= 750 && !document.getElementById('settings-popup').classList.contains('visible')) {
        if (mobileRegionsOpen) setRegionSheetOpen(false);
        collapseSidebarOnMobile();
    }
    document.getElementById('settings-popup').classList.toggle('visible');
}

function closeBarMenus() {
    for (const name of ['language', 'links']) {
        document.getElementById(name + '-menu').hidden = true;
        document.getElementById(name + '-btn').setAttribute('aria-expanded', 'false');
    }
}

function toggleBarMenu(name) {
    const popup = document.getElementById(name + '-menu');
    const opening = popup.hidden;
    closeBarMenus();
    document.getElementById('settings-popup').classList.remove('visible');
    popup.hidden = !opening;
    document.getElementById(name + '-btn').setAttribute('aria-expanded', String(opening));
}

function selectBarLanguage(lang) {
    setLanguage(lang);
    closeBarMenus();
    document.getElementById('language-btn').focus();
}

document.addEventListener('click', event => {
    if (!event.target.closest('.bar-menu') || event.target.closest('.bar-menu-popup a')) closeBarMenus();
});
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    for (const name of ['language', 'links']) {
        if (!document.getElementById(name + '-menu').hidden) {
            event.preventDefault();
            closeBarMenus();
            document.getElementById(name + '-btn').focus();
            break;
        }
    }
});
const LIVE_REGION_COLOURING_KEY = 'webquake_live_region_colouring';
let liveRegionColouring = localStorage.getItem(LIVE_REGION_COLOURING_KEY) !== '0';

function setLiveRegionColouring(enabled) {
    liveRegionColouring = !!enabled;
    localStorage.setItem(LIVE_REGION_COLOURING_KEY, liveRegionColouring ? '1' : '0');
    document.getElementById('tog-live-regions').checked = liveRegionColouring;
    renderRegionColors();
}
document.addEventListener('click', e => {
    const popup = document.getElementById('settings-popup');
    const btn   = document.getElementById('settings-btn');
    if (popup.classList.contains('visible') && !popup.contains(e.target) && !btn.contains(e.target)) {
        popup.classList.remove('visible');
    }
});

// Intensity helpers
const INT_COLORS = {
    '0':'#E0E0E0',
    '1':'#A0D8EF','2':'#0000FF','3':'#00CC00','4':'#FFFF00',
    '5-':'#FF9900','5+':'#FF6600','6-':'#FF0000','6+':'#A50000','7':'#800080'
};
const INT_RANK = {'0':0,'1':1,'2':2,'3':3,'4':4,'5-':5,'5+':6,'6-':7,'6+':8,'7':9};
const INT_TEXT_DARK = new Set(['0','1','4','5-']);

function intColor(v) { return INT_COLORS[v] || '#555'; }
function intRank(v)  { return INT_RANK[v]  ?? -1; }
function intTextColor(v) { return INT_TEXT_DARK.has(v) ? '#111' : '#fff'; }

// Representative continuous intensities for the existing discrete palette.
// Keep this separate from intColor: official reports and other station feeds
// still use discrete colours. Values below zero retain the faint zero colour.
const NIED_COLOR_STOPS = [
    [0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4'],
    [4.75, '5-'], [5.25, '5+'], [5.75, '6-'], [6.25, '6+'], [6.75, '7']
].map(([raw, intensity]) => ({
    raw,
    rgb: intColor(intensity).slice(1).match(/../g).map(channel => parseInt(channel, 16))
}));

function niedIntensityColor(raw, intensity) {
    // Older replay records and manual injections may only have a class value.
    if (!Number.isFinite(raw)) return intColor(intensity);
    let lower = NIED_COLOR_STOPS[0];
    for (const upper of NIED_COLOR_STOPS.slice(1)) {
        if (raw <= upper.raw) {
            const fraction = Math.max(0, (raw - lower.raw) / (upper.raw - lower.raw));
            const rgb = lower.rgb.map((channel, i) => Math.round(channel + fraction * (upper.rgb[i] - channel)));
            return `rgb(${rgb.join(',')})`;
        }
        lower = upper;
    }
    return `rgb(${lower.rgb.join(',')})`;
}

// LPGM (long-period ground motion) helpers
// JMA LPGM classes run from 1–4; hide class 0 (no long-period motion).
const LPGM_COLORS = { '1':'#FFE082', '2':'#FFB300', '3':'#FF6600', '4':'#D32F2F' };
const LPGM_TEXT_DARK = new Set(['1','2']);

// Normalizes max_lpgm (arrives as a string or a number depending on telegram)
// to a displayable class string, or null when there is nothing worth showing.
function lpgmClass(v) {
    if (v == null) return null;
    const s = String(v).trim();
    return LPGM_COLORS[s] ? s : null;
}
function lpgmColor(v)     { return LPGM_COLORS[v] || '#555'; }
function lpgmTextColor(v) { return LPGM_TEXT_DARK.has(v) ? '#111' : '#fff'; }

// PGA helpers
function pgaColor(gal) {
    if (gal == null) return '#555';
    if (gal >= 1000) return '#330000';
    if (gal >= 500)  return '#550000';
    if (gal >= 200)  return '#880000';
    if (gal >= 100)  return '#cc0000';
    if (gal >= 50)   return '#ff2200';
    if (gal >= 20)   return '#ff6600';
    if (gal >= 10)   return '#ffaa00';
    if (gal >= 5)    return '#ffff00';
    if (gal >= 2)    return '#66ff00';
    if (gal >= 1)    return '#00ff99';
    if (gal >= 0.5)  return '#00ffee';
    if (gal >= 0.2)  return '#00bbff';
    if (gal >= 0.1)  return '#0088ff';
    if (gal >= 0.05) return '#0033ff';
    if (gal >= 0.02) return '#001177';
    return '#111133';
}
function pgaTextColor(gal) {
    return (gal != null && gal >= 2 && gal < 50) ? '#111' : '#fff';
}
function formatPga(gal) {
    if (gal == null) return '–';
    if (gal >= 1000) return '>999 gal';
    if (gal >= 10) return Math.round(gal) + ' gal';
    if (gal >= 1)  return gal.toFixed(1) + ' gal';
    return gal.toFixed(2) + ' gal';
}

// Map init
const DEFAULT_CENTER = [38.5, 138.5];
const DEFAULT_ZOOM   = (window.innerWidth < window.innerHeight && window.innerWidth <= 750) ? 5 : 6;
const QUAKE_ZOOM     = 7;
const RYUKYU_CENTER  = [26.5, 128.0];
const RYUKYU_ZOOM    = 7;
// Ryukyu Islands bounding box (Okinawa chain, SW of Japan main islands)
function isRyukyuCoord(lat, lon) {
    return lat >= 24 && lat <= 29.5 && lon >= 122 && lon <= 132;
}
const TAIWAN_CENTER  = [23.7, 121.0];
const TAIWAN_ZOOM    = 7;
// Taiwan bounding box (main island + Penghu/Green I./Orchid I.). Overlaps
// isRyukyuCoord's western edge (122°E) slightly, so any Taiwan-vs-Ryukyu
// auto-zoom logic must check isTaiwanCoord first.
function isTaiwanCoord(lat, lon) {
    return lat >= 21.5 && lat <= 25.5 && lon >= 119.5 && lon <= 122.2;
}
let ryukyuEpicentre = false;
let ryukyuStations  = false;
function hasRyukyuActivity() { return ryukyuEpicentre || ryukyuStations; }
let niedZoomActive = false;
let niedZoomCoords = null;
const _niedLog = []; // {time: ms, hasPga: bool}
let _niedEverReceived = false;
let _niedWarningActive = false;
function _evalNiedWarning() {
    if (!_niedEverReceived) return;
    const el = document.getElementById('obs-nied-warning');
    if (replayActive) {
        if (el) el.style.display = 'none';
        return;
    }
    const now = Date.now();
    while (_niedLog.length && now - _niedLog[0].time > 8000) _niedLog.shift();
    if (!el) return;
    const lastUpdate = _niedLog.length ? _niedLog[_niedLog.length - 1].time : 0;
    const hasGap = now - lastUpdate > 5000;
    const recentEntries = _niedLog.slice(-5);
    const sustainedMissingPga = recentEntries.length >= 5 && recentEntries.every(e => !e.hasPga);
    const canClear = !hasGap && _niedLog.length >= 5 && _niedLog.slice(-5).every(e => e.hasPga);
    if (hasGap || sustainedMissingPga) _niedWarningActive = true;
    else if (_niedWarningActive && canClear) _niedWarningActive = false;
    el.style.display = _niedWarningActive ? 'block' : 'none';
}
setInterval(_evalNiedWarning, 1000);

const CARTO_API_KEY = 'CARTO_KEY';
const map = L.map('map', { center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM, zoomControl: false, preferCanvas: true });
map.on('click', event => {
    if (choosingSoundLocation) {
        setSoundLocation({lat: event.latlng.lat, lon: event.latlng.wrap().lng});
    }
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && choosingSoundLocation) cancelSoundLocationSelection();
});
updateSoundLocationUI();
map.on('zoomend', updateSoundLocationMarkerSize);
L.tileLayer(`https://{s}.basemaps.cartocdn.com/rastertiles/dark_nolabels/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`, {
    attribution: '&copy; <a href="https://carto.com/">CARTO</a> &copy; <a href="https://openstreetmap.org/">OSM</a>',
    subdomains: 'abcd', maxZoom: 19
}).addTo(map);
map.createPane('japanLabels');
map.getPane('japanLabels').style.zIndex = 250;
L.tileLayer(`https://{s}.basemaps.cartocdn.com/rastertiles/dark_only_labels/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`, {
    subdomains: 'abcd', maxZoom: 19,
    pane: 'japanLabels',
    bounds: [[24, 122], [46, 147]]
}).addTo(map);
// Polygon tracing Japan's western extent, stepping north-east to follow
// the Japan Sea coast, excluding Korea, Vladivostok, and Manchuria.
const JAPAN_CLIP_POLY = [
    [24, 122], // SW Ryukyu
    [31, 122], // NW Ryukyu
    [31, 128.5], // Ryukyu-Kyushu junction (includes Goto islands at 128.84°E)
    [34.5, 128.5], // includes Tsushima (129.3°E) and Iki (129.7°E)
    [35, 131], // step east past Korea (Busan 129.08°E excluded)
    [36, 132], // W Honshu south (Shimane coast)
    [38, 135], // W Honshu central (Niigata, Sea of Japan)
    [40, 138], // W Honshu north (Akita, Sea of Japan)
    [42, 139], // Honshu-Hokkaido junction
    [44, 141], // SW Hokkaido
    [46, 142], // NW Hokkaido
    [46, 147], // NE Hokkaido
    [24, 147], // SE corner
];
function updateJapanLabelClip() {
    const pane = map.getPane('japanLabels');
    const pts = JAPAN_CLIP_POLY.map(([lat, lon]) => {
        const p = map.latLngToLayerPoint([lat, lon]);
        return `${p.x}px ${p.y}px`;
    });
    pane.style.clipPath = `polygon(${pts.join(',')})`;
}
updateJapanLabelClip();
map.on('zoomend moveend', updateJapanLabelClip);

// Clip Taiwan labels independently from Japan labels.
map.createPane('taiwanLabels');
map.getPane('taiwanLabels').style.zIndex = 250;
L.tileLayer(`https://{s}.basemaps.cartocdn.com/rastertiles/dark_only_labels/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`, {
    subdomains: 'abcd', maxZoom: 19,
    pane: 'taiwanLabels',
    bounds: [[21, 118], [26, 123]]
}).addTo(map);
// Include Taiwan, Penghu, Green Island and Orchid Island in the label clip.
// Keep the northern edge tight to exclude nearby Fujian-coast labels.
// Allow wider southern margins so offset city labels are not cut mid-word.
const TAIWAN_CLIP_POLY = [
    [21.0, 118.3], // Southwest sea margin for offset city labels.
    [21.6, 121.9], // SE corner, includes Orchid I. (~121.55°E) and Green I.
    [23.0, 122.6], // east coast, offshore of Hualien/Taitung
    [25.5, 122.6], // NE corner, north of Keelung
    [25.5, 120.9], // Stay east of Matsu and Fujian labels.
    [24.3, 120.0], // down the west coast toward Taichung's longitude
    [23.6, 118.9], // bulge west for the Penghu Islands (~119.3-119.7°E), with margin
    [22.0, 118.4], // Southern margin for offset city labels.
];
function updateTaiwanLabelClip() {
    const pane = map.getPane('taiwanLabels');
    const pts = TAIWAN_CLIP_POLY.map(([lat, lon]) => {
        const p = map.latLngToLayerPoint([lat, lon]);
        return `${p.x}px ${p.y}px`;
    });
    pane.style.clipPath = `polygon(${pts.join(',')})`;
}
updateTaiwanLabelClip();
map.on('zoomend moveend', updateTaiwanLabelClip);

// Apply the country filter to labels, stations, markers and popups.
// Also run at startup to apply the saved choice before data arrives.
function reapplyDataSourceFilter() {
    map.getPane('japanLabels').style.display  = showJapan()  ? '' : 'none';
    map.getPane('taiwanLabels').style.display = showTaiwan() ? '' : 'none';
    scheduleRedrawStations();
    scheduleRedrawSnetStations();
    scheduleRedrawTwStations();
    scheduleRedrawJmaStations();
    scheduleRedrawTwPtsStations();
    applyEpicenterVisibility();
    renderEewPanels();
    // Wave circles apply the filter on their next animation frame.
    // The region layer may still be loading at startup.
    if (regionLayer) {
        if (showJapan() && !map.hasLayer(regionLayer)) map.addLayer(regionLayer);
        else if (!showJapan() && map.hasLayer(regionLayer)) map.removeLayer(regionLayer);
    }
    if (twRegionLayer) {
        if (showTaiwan() && !map.hasLayer(twRegionLayer)) map.addLayer(twRegionLayer);
        else if (!showTaiwan() && map.hasLayer(twRegionLayer)) map.removeLayer(twRegionLayer);
    }
    // Refresh JMA tsunami layers; each renderer applies showJapan().
    if (activeTsunamiData) drawTsunamiCoastlines(activeTsunamiData); else clearTsunamiCoastlines();
    if (activeTsunamiObs) drawOffshoreObsRegions(activeTsunamiObs); else clearOffshoreObsRegions();
    renderTsunamiCard();
    // Restore the filtered live summary immediately when Japan is shown again,
    // without waiting for another station diff.
    refreshNiedSpatialState();
    // Dismiss the shared station popup on any country change.
    // The Taiwan report popup only closes when Taiwan becomes hidden.
    dismissStationPopup();
    if (!showTaiwan()) dismissTwQuakePopup();
}

L.control.zoom({ position: 'bottomright' }).addTo(map);

// Layer state
let regionLayer   = null;
// Event key → marker; past keys: __past__, __tw_past__.
const epicenterMarks = new Map();
const activeEews     = new Map(); // key → EEW data object
const activeTwEews   = new Map(); // Event key → Taiwan EEW; marker/wave keys use tw:*.
const seenEewOrigins    = new Set(); // origin_times we've already sounded for
const seenSecondaryEewOrigins = new Set(); // Does not consume the normal alert on escalation.
// Canonical quake key → { ts, fp } of the last info sound.
// Share this across live and JMA history sources to avoid duplicate chimes.
const quakeInfoSoundState = new Map();
let hasPastQuakeData = false;
let activePastQuakeEventId = null;
let activePastQuakeTime = null;
let activePastQuakeAreaIntensities = null;
// Once VXSE53 reveals station points, later epicenter-only revisions keep them.
let pastQuakeStationsShown = false;

// Epicentre pane
// Leaflet's transformed map pane cannot stack above our station canvases.
// Place epicenter icons in a sibling DOM layer; keep the geographic PLUM
// ring in a Leaflet vector pane.
map.createPane('epicenterPane');
map.getPane('epicenterPane').style.zIndex = 620;

const epicenterLayer = document.createElement('div');
epicenterLayer.style.cssText = 'position:absolute;top:0;left:0;z-index:500;';
map.getContainer().appendChild(epicenterLayer);

function positionEpicenterMark(mark) {
    const pt = map.latLngToContainerPoint([mark.lat, mark.lon]);
    mark.el.style.transform = `translate(${pt.x - 13}px, ${pt.y - 13}px)`;
}
map.on('move zoom resize', () => {
    for (const mark of epicenterMarks.values()) {
        if (mark && mark._isDomMark) positionEpicenterMark(mark);
    }
});

function removeEpicenterMark(key) {
    const mark = epicenterMarks.get(key);
    if (!mark) return;
    if (mark._isDomMark) mark.el.remove();
    else map.removeLayer(mark);
    epicenterMarks.delete(key);
}

// Seismic wave pane
map.createPane('wavesPane');
map.getPane('wavesPane').style.zIndex = 300;
map.getPane('wavesPane').style.pointerEvents = 'none';

// Track map flights: Leaflet rebases vector transforms only on moveend.
// Repeated flyTo calls can restart a flight without firing moveend.
let mapIsMoving = false;
map.on('movestart', () => { mapIsMoving = true; });
map.on('moveend', () => { mapIsMoving = false; });

// Tsunami region colouring
let tsunamiLayer = null;
// region code → [lat, lon], from tsunami-regions.geojson coastlines
const tsunamiRegionCentroids = {};

function drawTsunamiCoastlines(data) {
    if (!tsunamiLayer) return;
    // tsunami is JMA-only, out of scope for Taiwan
    if (!showJapan()) { clearTsunamiCoastlines(); return; }
    const codes      = data.region_codes || [];
    const kindCodes  = data.kind_codes || [];
    const colorMap = {};
    codes.forEach((code, i) => {
        // A lifted coast (50/60/00) has nothing in force and must not stay coloured.
        // The backend already drops these; replayed history predates that.
        if (TSUNAMI_LIFTED_KINDS.has(kindCodes[i])) return;
        const col = kindColor(kindCodes[i]);
        if (col && code) colorMap[String(code)] = col;
    });
    tsunamiLayer.setStyle(feat => {
        const col = colorMap[String(feat.properties.code)];
        return col
            ? { color: col, weight: 4, opacity: 0.9, fillColor: col, fillOpacity: 0.18 }
            : { color: 'transparent', weight: 0, fillOpacity: 0 };
    });
}

function clearTsunamiCoastlines() {
    if (tsunamiLayer) tsunamiLayer.setStyle({ color: 'transparent', weight: 0, fillOpacity: 0 });
}

// Load regions GeoJSONs
// [{f, bbox:[minLon,minLat,maxLon,maxLat]}] for point-in-region lookups
let _regionFeatureBounds = null;
const regionLayersByCode = new Map();
// Bundle every coded region name so English never depends on a second fetch.
// Base names follow enums/eng_codes.py; island entries cover the remaining polygons.
const regionNamesEn = {
    "100": "Northern Ishikari District",
    "101": "Central Ishikari District",
    "102": "Southern Ishikari District",
    "105": "Northern Watashima District",
    "106": "Eastern Watashima",
    "107": "Western Watashima District",
    "110": "Hiyama District",
    "115": "Northern Goshi District",
    "116": "Eastern part of Goshi District",
    "117": "Western part of Goshi District",
    "119": "Okushiri Island, Hokkaido",
    "120": "Northern Sorachi District",
    "121": "Central Sorachi District",
    "122": "Southern Sorachi District",
    "125": "Northern Kamikawa district",
    "126": "Central part of Kamikawa district",
    "127": "Southern Kamikawa District",
    "130": "Northern part of Rumoi District",
    "131": "Southern Rumoi District",
    "135": "Northern Soya District",
    "136": "Southern Soya District",
    "139": "Rishiri and Rebun Islands, Hokkaido",
    "140": "Abashiri District",
    "141": "Kitami District",
    "142": "Monbetsu District",
    "145": "Western part of Iburi District",
    "146": "Middle East of Iburi District",
    "150": "Western Hidaka District",
    "151": "Central Hidaka District",
    "152": "Eastern Hidaka District",
    "155": "Northern Tokachi District",
    "156": "Central Tokachi District",
    "157": "Southern Tokachi District",
    "160": "Northern Kushiro District",
    "161": "Central and Southern Kushiro District",
    "165": "Northern Nemuro District",
    "166": "Central Nemuro District",
    "167": "Southern Nemuro District",
    "200": "Northern Tsugaru, Aomori",
    "201": "Southern Tsugaru, Aomori",
    "202": "Kamikita district, Sanpachi, Aomori",
    "203": "Shimokita District, Aomori Prefecture",
    "210": "Northern Iwate coast",
    "211": "Southern Iwate coast",
    "212": "Northern inland, Iwate",
    "213": "Southern inland Iwate",
    "220": "Northern Miyagi",
    "221": "Southern Miyagi",
    "222": "Central Miyagi",
    "230": "Northern Akita coast",
    "231": "Southern Akita coast",
    "232": "Northern inland Akita",
    "233": "Southern inland, Akita Pref.",
    "240": "Shonai District, Yamagata Prefecture",
    "241": "Yamagata Prefecture Mogami District",
    "242": "Murayama District, Yamagata Prefecture",
    "243": "Okitama District, Yamagata Prefecture",
    "250": "Nakadori, Fukushima",
    "251": "Hamadori, Fukushima",
    "252": "Aizu, Fukushima",
    "300": "Northern part of Ibaraki",
    "301": "Southern Ibaraki",
    "310": "Northern Tochigi",
    "311": "Southern Tochigi",
    "320": "Northern Gunma",
    "321": "Southern Gunma",
    "330": "Northern Saitama",
    "331": "Southern Saitama",
    "332": "Chichibu region, Saitama Prefecture",
    "340": "Northeastern Chiba Prefecture",
    "341": "Northwestern Chiba",
    "342": "Southern part of Chiba Prefecture",
    "350": "23 wards of Tokyo",
    "351": "Eastern Tama, Tokyo",
    "352": "Western Tama, Tokyo",
    "354": "Kozushima Island, Tokyo",
    "355": "Izu Oshima Island, Tokyo",
    "356": "Niijima Island, Tokyo",
    "357": "Miyakejima Island, Tokyo",
    "358": "Hachijojima Island, Tokyo",
    "359": "Ogasawara Islands, Tokyo",
    "360": "Eastern part of Kanagawa Pref.",
    "361": "Western part of Kanagawa Pref.",
    "370": "Joetsu District, Niigata Prefecture",
    "371": "Chuetsu District",
    "372": "Lower Niigata Prefecture",
    "375": "Sado Island, Niigata",
    "380": "Eastern Toyama",
    "381": "Western Toyama",
    "390": "Noto district, Ishikawa prefecture",
    "391": "Kaga district, Ishikawa prefecture",
    "400": "Reinan, Fukui",
    "401": "Reinan, Fukui",
    "411": "Central and Western Yamanashi",
    "412": "Eastern Yamanashi, Fuji Five Lakes",
    "420": "Northern Nagano",
    "421": "Central Nagano",
    "422": "Southern Nagano",
    "430": "Hida region, Gifu prefecture",
    "431": "Eastern Mino, Gifu Prefecture",
    "432": "Central and Western Mino, Gifu Prefecture",
    "440": "Izu Area, Shizuoka Prefecture",
    "441": "Eastern Shizuoka Prefecture",
    "442": "Central Shizuoka Prefecture",
    "443": "Western part of Shizuoka Prefecture",
    "450": "Eastern Aichi Prefecture",
    "451": "Western Aichi",
    "460": "Northern Mie",
    "461": "Central Mie",
    "462": "Southern Mie",
    "500": "Northern part of Shiga Pref.",
    "501": "Southern part of Shiga Pref.",
    "510": "Northern part of Kyoto Pref.",
    "511": "Southern part of Kyoto Pref.",
    "520": "Northern part of Osaka",
    "521": "Southern Osaka",
    "530": "Northern part of Hyogo Pref.",
    "531": "Southeast Hyogo",
    "532": "Southwest Hyogo",
    "535": "Awaji Island, Hyogo",
    "540": "Nara Pref.",
    "550": "Northern Wakayama Pref.",
    "551": "Southern Wakayama",
    "560": "Eastern Tottori",
    "562": "Central Tottori",
    "563": "Western Tottori",
    "570": "Eastern Shimane",
    "571": "Western Shimane",
    "575": "Oki Islands, Shimane",
    "580": "Northern Okayama",
    "581": "Southern Okayama",
    "590": "Northern Hiroshima",
    "591": "Southeast Hiroshima",
    "592": "Southwest Hiroshima",
    "600": "Northern Tokushima",
    "601": "Southern Tokushima",
    "610": "Eastern Kagawa",
    "611": "Western Kagawa",
    "620": "Toyo, Ehime",
    "621": "Central Ehime",
    "622": "Ehime Nanyo",
    "630": "Eastern Kochi",
    "631": "Central Kochi",
    "632": "Western Kochi",
    "700": "Northern part of Yamaguchi Pref.",
    "702": "Western part of Yamaguchi Pref.",
    "703": "Eastern Yamaguchi",
    "704": "Central part of Yamaguchi Pref.",
    "710": "Fukuoka, Fukuoka prefecture",
    "711": "Kitakyushu area, Fukuoka prefecture",
    "712": "Chikuho District, Fukuoka Prefecture",
    "713": "Chikugo District, Fukuoka Prefecture",
    "720": "Northern part of Saga Pref.",
    "721": "Southern Saga",
    "730": "Northern part of Nagasaki Prefecture",
    "731": "Southwestern Nagasaki",
    "732": "Shimabara Peninsula, Nagasaki",
    "735": "Tsushima Islands, Nagasaki",
    "736": "Iki Island, Nagasaki",
    "737": "Goto Islands, Nagasaki",
    "740": "Aso region, Kumamoto Prefecture",
    "741": "Kumamoto region, Kumamoto Prefecture",
    "742": "Kuma district, Kumamoto",
    "743": "Amakusa and Ashikita district, Kumamoto",
    "750": "Northern Oita Pref.",
    "751": "Central Oita",
    "752": "Southern Oita",
    "753": "Western Oita",
    "760": "Northern Miyazaki Plain",
    "761": "Northern Miyazaki Mountain",
    "762": "Southern Miyazaki Plain",
    "763": "Southern part of Miyazaki",
    "770": "Satsuma district, Kagoshima prefecture",
    "771": "Osumi district, Kagoshima prefecture",
    "774": "Toshima Village, Kagoshima",
    "775": "Koshiki Islands, Kagoshima",
    "776": "Tanegashima Island, Kagoshima",
    "777": "Yakushima Island, Kagoshima",
    "778": "Northern Amami, Kagoshima",
    "779": "Southern Amami, Kagoshima",
    "800": "Northern Okinawa Main Island",
    "801": "Central and Southern Okinawa Main Island",
    "802": "Kumejima Island, Okinawa",
    "803": "Daito Islands, Okinawa",
    "804": "Miyako Islands, Okinawa",
    "805": "Ishigaki Island, Okinawa",
    "806": "Yonaguni Island, Okinawa",
    "807": "Iriomote Island, Okinawa"
};

function _geometryBBox(geometry) {
    let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
    const rings = geometry.type === 'MultiPolygon' ? geometry.coordinates.flat() : geometry.coordinates;
    rings.forEach(ring => ring.forEach(([lon, lat]) => {
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
    }));
    return [minLon, minLat, maxLon, maxLat];
}

function _pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        const intersect = ((yi > lat) !== (yj > lat)) &&
            (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function _pointInPolygonCoords(lon, lat, polygon) {
    if (!polygon.length || !_pointInRing(lon, lat, polygon[0])) return false;
    for (let i = 1; i < polygon.length; i++) if (_pointInRing(lon, lat, polygon[i])) return false;
    return true;
}

function _pointInGeometry(lon, lat, geometry) {
    if (geometry.type === 'Polygon') return _pointInPolygonCoords(lon, lat, geometry.coordinates);
    if (geometry.type === 'MultiPolygon') return geometry.coordinates.some(poly => _pointInPolygonCoords(lon, lat, poly));
    return false;
}

function findRegionCodeForPoint(lat, lon) {
    if (!_regionFeatureBounds) return null;
    for (const { f, bbox } of _regionFeatureBounds) {
        if (lon < bbox[0] || lon > bbox[2] || lat < bbox[1] || lat > bbox[3]) continue;
        if (_pointInGeometry(lon, lat, f.geometry)) return f.properties.code;
    }
    return null;
}

// When area_intensities are missing, use the highest station class per region.
function computeRegionIntensitiesFromStations(stations) {
    if (!_regionFeatureBounds || !stations || !stations.length) return [];
    const maxByCode = {};
    stations.forEach(st => {
        if (st.int == null || st.lat == null || st.lon == null) return;
        if (intRank(st.int) < 0) return;
        const code = findRegionCodeForPoint(st.lat, st.lon);
        if (!code) return;
        if (!(code in maxByCode) || intRank(st.int) > intRank(maxByCode[code])) maxByCode[code] = st.int;
    });
    return Object.entries(maxByCode).map(([code, max_int]) => ({ code, max_int }));
}

// Keep location knowledge separate from current readings: a missing station
// must not make its neighbours easier to accept. Reuse this catalogue across
// snapshots and replay seeks; rebuild cached neighbours only as locations change.
class NiedSpatialFilter {
    constructor() {
        this.locations = new Map();
        this.neighbours = new Map();
        this.regionCodes = new Map();
        this.regionGeometry = null;
    }

    stationKey(station) {
        return station.code ?? `${station.lat},${station.lon}`;
    }

    evaluate(stations) {
        const current = new Map();
        let locationsChanged = false;
        for (const station of stations) {
            if (!Number.isFinite(station.lat) || !Number.isFinite(station.lon) ||
                    Math.abs(station.lat) > 90 || Math.abs(station.lon) > 180) continue;
            const key = this.stationKey(station);
            current.set(key, station);
            const known = this.locations.get(key);
            if (!known || known.lat !== station.lat || known.lng !== station.lon) {
                this.locations.set(key, L.latLng(station.lat, station.lon));
                this.regionCodes.delete(key);
                locationsChanged = true;
            }
        }
        if (locationsChanged) this.neighbours.clear();
        if (this.regionGeometry !== _regionFeatureBounds) {
            this.regionGeometry = _regionFeatureBounds;
            this.regionCodes.clear();
        }

        const acceptedStations = [];
        const maxByRegion = new Map();
        for (const [key, station] of current) {
            if (intRank(station.int) < 1) continue;
            if (!this.neighbours.has(key)) {
                const point = this.locations.get(key);
                const nearby = [];
                for (const [otherKey, otherPoint] of this.locations) {
                    if (key === otherKey) continue;
                    const distance = point.distanceTo(otherPoint);
                    if (distance <= 50000) nearby.push({ key: otherKey, distance });
                }
                nearby.sort((a, b) => a.distance - b.distance || String(a.key).localeCompare(String(b.key)));
                this.neighbours.set(key, nearby.slice(0, 6).map(neighbour => neighbour.key));
            }
            const neighbours = this.neighbours.get(key);
            if (!neighbours.length) continue;
            // A small local quake may reach only a pair of stations. Require
            // one confirming neighbour rather than half the nearby network;
            // isolated spikes and missing readings still provide no support.
            const supported = neighbours.some(otherKey => intRank(current.get(otherKey)?.int) >= 1);
            if (!supported) continue;
            acceptedStations.push(station);

            if (!_regionFeatureBounds) continue;
            if (!this.regionCodes.has(key)) {
                this.regionCodes.set(key, findRegionCodeForPoint(station.lat, station.lon));
            }
            const code = this.regionCodes.get(key);
            if (code != null && intRank(station.int) > intRank(maxByRegion.get(String(code)))) {
                maxByRegion.set(String(code), station.int);
            }
        }
        return {
            acceptedStations,
            areaIntensities: [...maxByRegion].map(([code, max_int]) => ({ code, max_int }))
        };
    }
}

// Taiwan region coloring (county/city, from taiwan-regions.geojson)
// CWA supplies station readings without JMA-style region codes.
// Group stations by point-in-polygon to avoid matching translated place names.
let twRegionLayer = null;
let _twRegionFeatureBounds = null;
let _twAreaIntensities = []; // [{code: COUNTYNAME (Chinese), max_int}]

function findTwRegionCodeForPoint(lat, lon) {
    if (!_twRegionFeatureBounds) return null;
    for (const { f, bbox } of _twRegionFeatureBounds) {
        if (lon < bbox[0] || lon > bbox[2] || lat < bbox[1] || lat > bbox[3]) continue;
        if (_pointInGeometry(lon, lat, f.geometry)) return f.properties.COUNTYNAME;
    }
    return null;
}

function computeTwRegionIntensitiesFromStations(stations) {
    if (!_twRegionFeatureBounds || !stations || !stations.length) return [];
    const maxByCode = {};
    stations.forEach(st => {
        if (st.int == null || st.lat == null || st.lon == null) return;
        if (intRank(st.int) < 0) return;
        const code = findTwRegionCodeForPoint(st.lat, st.lon);
        if (!code) return;
        if (!(code in maxByCode) || intRank(st.int) > intRank(maxByCode[code])) maxByCode[code] = st.int;
    });
    return Object.entries(maxByCode).map(([code, max_int]) => ({ code, max_int }));
}

function renderTwRegionColors() {
    if (!twRegionLayer) return;
    const intMap = {};
    _twAreaIntensities.forEach(a => { if (a.code) intMap[a.code] = a.max_int; });
    twRegionLayer.setStyle(feat => {
        const maxInt = intMap[feat.properties.COUNTYNAME];
        return {
            fillColor:   maxInt ? intColor(maxInt) : '#1c1c1c',
            fillOpacity: maxInt ? 0.78 : 0.60,
            color:       maxInt ? '#111' : '#333',
            weight:      maxInt ? 0.4 : 0.5,
        };
    });
}

function updateTwRegionColors(areaIntensities) {
    _twAreaIntensities = areaIntensities;
    renderTwRegionColors();
}

function resetTwRegionColors() {
    _twAreaIntensities = [];
    renderTwRegionColors();
}

// Resolve against this script so /dev/ja/ and /dev/zh/ use the same development
// assets as /dev/, without falling back to production files or a language path.
const japanRegionsReady = fetch(new URL('japan-regions.geojson', FRONTEND_ASSET_BASE))
    .then(r => r.json())
    .then(gj => {
        _regionFeatureBounds = gj.features.map(f => ({ f, bbox: _geometryBBox(f.geometry) }));
        regionLayer = L.geoJSON(gj, {
            style: { color: '#333', weight: 0.5, fillColor: '#1c1c1c', fillOpacity: 0.65 }
        }).addTo(map);
        regionLayer.eachLayer(layer => {
            const code = String(layer.feature.properties.code);
            if (code) regionLayersByCode.set(code, layer);
        });
        // Loads async — if the user already switched to Taiwan-only before
        // this resolved, the layer would otherwise appear regardless.
        if (!showJapan()) map.removeLayer(regionLayer);
        refreshNiedSpatialState();
    }).catch(error => console.error('Could not load Japan regions', error));

fetch(new URL('tsunami-regions.geojson', FRONTEND_ASSET_BASE))
    .then(r => r.json())
    .then(gj => {
        tsunamiLayer = L.geoJSON(gj, {
            style: { color: 'transparent', weight: 0, fillOpacity: 0 }
        }).addTo(map);
        tsunamiLayer.eachLayer(layer => {
            const code = layer.feature && layer.feature.properties && layer.feature.properties.code;
            if (code != null && layer.getBounds) {
                const c = layer.getBounds().getCenter();
                tsunamiRegionCentroids[String(code)] = [c.lat, c.lng];
            }
        });
    });

fetch(new URL('taiwan-regions.geojson', FRONTEND_ASSET_BASE))
    .then(r => r.json())
    .then(gj => {
        _twRegionFeatureBounds = gj.features.map(f => ({ f, bbox: _geometryBBox(f.geometry) }));
        twRegionLayer = L.geoJSON(gj, {
            style: { color: '#333', weight: 0.5, fillColor: '#1c1c1c', fillOpacity: 0.65 }
        }).addTo(map);
        if (!showTaiwan()) map.removeLayer(twRegionLayer);
    });

// Tsunami region pin (clicking a forecast/observation row in the panel)
const TSUNAMI_REGION_ZOOM = 8;
let tsunamiRegionMark = null;
const TSUNAMI_PIN_HTML = '<div style="font-size:22px;width:24px;height:24px;display:flex;align-items:center;justify-content:center;color:#4fc3f7;text-shadow:0 0 6px #000,0 0 2px #000;line-height:1">📍</div>';
const TSUNAMI_PIN_ICON = () => L.divIcon({ html: TSUNAMI_PIN_HTML, className: '', iconSize: [24, 24], iconAnchor: [12, 22] });

function focusTsunamiRegion(code) {
    const centroid = tsunamiRegionCentroids[String(code)];
    if (!centroid) return;
    clearTsunamiRegionMark();
    tsunamiRegionMark = L.marker(centroid, { icon: TSUNAMI_PIN_ICON(), zIndexOffset: 1500 }).addTo(map);
    map.flyTo(centroid, Math.max(map.getZoom(), TSUNAMI_REGION_ZOOM), { animate: true, duration: 1 });
}

function clearTsunamiRegionMark() {
    if (tsunamiRegionMark) { map.removeLayer(tsunamiRegionMark); tsunamiRegionMark = null; }
}

map.on('click', clearTsunamiRegionMark);

document.getElementById('tsunami-panel').addEventListener('click', e => {
    const row = e.target.closest('.tsun-row[data-tsun-code]');
    if (!row) return;
    const code = row.getAttribute('data-tsun-code');
    if (code) focusTsunamiRegion(code);
});

// Region colouring
// code → {max_int, eventIds} for the highest active forecast
let eewRegionIntensities = new Map();
let reportRegionIntensities = new Map();
let reportRegionViewActive = false;
let _visibleRegionSources = 0; // live=1, EEW=2, official report=4

function eewEventKey(data) {
    return data.event_id || String(data.origin_time ?? data.quake_time ?? data.report_time ?? Date.now());
}

function hasRegionalForecast(data) {
    return (data.area_intensities || []).some(area => area.code != null && area.code !== '' && intRank(area.max_int) >= 0);
}

function aggregateEewRegions(events) {
    const regions = new Map();
    for (const [eventId, data] of events) {
        for (const area of (data.area_intensities || [])) {
            if (area.code == null || area.code === '' || intRank(area.max_int) < 0) continue;
            const code = String(area.code);
            const previous = regions.get(code);
            const rank = intRank(area.max_int);
            if (!previous || rank > intRank(previous.max_int)) {
                regions.set(code, {max_int: String(area.max_int), eventIds: [eventId]});
            } else if (rank === intRank(previous.max_int) && !previous.eventIds.includes(eventId)) {
                previous.eventIds.push(eventId);
            }
        }
    }
    return regions;
}

function refreshEewRegionColors() {
    eewRegionIntensities = aggregateEewRegions(activeEews);
    _maxEewIntRank = -1;
    for (const area of eewRegionIntensities.values()) {
        _maxEewIntRank = Math.max(_maxEewIntRank, intRank(area.max_int));
    }
    renderRegionColors();
}

function getRegionDisplayState(code) {
    if (!showJapan()) return {source: null, intensity: null};
    code = String(code);
    if (reportRegionViewActive) {
        const intensity = reportRegionIntensities.get(code);
        return {source: intensity != null ? 'report' : null, intensity};
    }
    const forecast = eewRegionIntensities.get(code);
    if (forecast) return {source: 'eew', intensity: forecast.max_int};
    if (liveRegionColouring && !liveStationsHidden && liveNiedRegionIntensities.has(code)) {
        return {source: 'live', intensity: liveNiedRegionIntensities.get(code)};
    }
    return {source: null, intensity: null};
}

function renderRegionColors() {
    _visibleRegionSources = 0;
    if (regionLayer) regionLayer.eachLayer(layer => {
        const code = String(layer.feature.properties.code);
        const {source, intensity} = getRegionDisplayState(code);
        // Fill and outline have independent priorities: retain the EEW fill,
        // while supported live shaking supplies the dashed outline and colour.
        const liveOutline = liveRegionColouring && !liveStationsHidden && (source === 'live' || source === 'eew')
            ? liveNiedRegionIntensities.get(code) ?? null : null;
        _visibleRegionSources |= source === 'live' ? 1 : source === 'eew' ? 2 : source === 'report' ? 4 : 0;
        if (liveOutline != null) _visibleRegionSources |= 1;
        const key = `${source}|${intensity}|${liveOutline}`;
        // A station raw value can change several times per second. Repaint a
        // polygon only when its displayed class or information source changes.
        if (layer._regionDisplayKey === key) return;
        layer._regionDisplayKey = key;
        layer.setStyle({
            fillColor: source ? intColor(intensity) : '#1c1c1c',
            fillOpacity: source === 'live' ? 0.30 : source ? 0.78 : 0.60,
            color: liveOutline != null ? intColor(liveOutline) : source ? '#111' : '#333',
            weight: liveOutline != null ? 1.2 : source ? 0.4 : 0.5,
            opacity: 1,
            dashArray: liveOutline != null ? '4 3' : null
        });
    });
    updateMapKey();
    renderRegionPanel();
}

function showReportRegionColors(areaIntensities) {
    reportRegionViewActive = true;
    reportRegionIntensities = new Map();
    _maxReportIntRank = -1;
    for (const area of areaIntensities) {
        if (area.code == null || intRank(area.max_int) < 0) continue;
        const code = String(area.code);
        if (intRank(area.max_int) > intRank(reportRegionIntensities.get(code))) {
            reportRegionIntensities.set(code, String(area.max_int));
        }
        _maxReportIntRank = Math.max(_maxReportIntRank, intRank(area.max_int));
    }
    renderRegionColors();
}

function clearReportRegionColors() {
    reportRegionViewActive = false;
    reportRegionIntensities.clear();
    _maxReportIntRank = -1;
    renderRegionColors();
}

// Regional comparison and explicit selection
let regionRows = [];
let regionRowElements = new Map();
let regionsCollapsed = false;
let mobileRegionsOpen = false;
let selectedRegionCode = null;
let selectedRegionAnchor = null;
let selectedRegionOutline = null;
let _regionPanelState = null;
map.createPane('regionSelection');
map.getPane('regionSelection').style.zIndex = 430;
map.getPane('regionSelection').style.pointerEvents = 'none';

function regionDisplayName(code) {
    code = String(code);
    const nativeName = regionLayersByCode.get(code)?.feature.properties.name || code;
    return currentLanguage === 'en' ? (regionNamesEn[code] || `Region ${code}`) : nativeName;
}

function getRegionRows() {
    if (!showJapan() || liveStationsHidden || reportRegionViewActive) return [];
    const codes = new Set([...liveNiedRegionIntensities.keys(), ...eewRegionIntensities.keys()]);
    return [...codes].filter(code => regionLayersByCode.has(code)).map(code => ({
        code,
        live: liveNiedRegionIntensities.get(code) ?? null,
        forecast: eewRegionIntensities.get(code)?.max_int ?? null
    })).sort((a, b) =>
        intRank(b.live) - intRank(a.live) ||
        a.code.localeCompare(b.code)
    );
}

function regionValueExplanation(source) {
    return source === 'live'
        ? t('No spatially supported live reading of intensity 1 or above', '周辺観測点で確認した震度1以上の値なし', '沒有獲鄰近站支持的震度1以上即時數值')
        : t('No regional EEW forecast available', '地域別の緊急地震速報の予測なし', '尚無區域地震速報預估');
}

function setRegionIntensityBadge(element, value, source) {
    element.className = 'region-intensity';
    element.textContent = value ?? '—';
    element.style.background = value != null ? intColor(value) : '#333';
    element.style.color = intTextColor(value);
    element.title = value == null ? regionValueExplanation(source) : '';
}

function renderRegionPanel() {
    regionRows = getRegionRows();
    if (!regionRows.length) mobileRegionsOpen = false;
    updateRegionPanelState();
    if (!regionRows.some(row => row.code === selectedRegionCode)) clearRegionSelection();
    document.getElementById('regions-count').textContent = regionRows.length;
    document.getElementById('regions-entry-count').textContent = regionRows.length;
    const signature = JSON.stringify([currentLanguage, regionRows.map(row => [row.code, row.live, row.forecast, regionDisplayName(row.code)])]);
    if (signature !== _regionPanelState) {
        _regionPanelState = signature;
        const content = document.getElementById('regions-content');
        const scrollTop = content.scrollTop;
        const focused = document.activeElement;
        const focusedCode = focused?.dataset.regionSelect ?? focused?.dataset.regionLocate;
        const focusedLocate = focused?.dataset.regionLocate != null;
        const fragment = document.createDocumentFragment();
        regionRowElements = new Map();
        for (const row of regionRows) {
            const tr = document.createElement('tr');
            tr.dataset.regionCode = row.code;
            const nameCell = document.createElement('td');
            const select = document.createElement('button');
            select.type = 'button';
            select.className = 'region-select';
            select.dataset.regionSelect = row.code;
            select.textContent = regionDisplayName(row.code);
            nameCell.appendChild(select);
            tr.appendChild(nameCell);
            for (const [source, value] of [['live', row.live], ['eew', row.forecast]]) {
                const cell = document.createElement('td');
                const badge = document.createElement('span');
                setRegionIntensityBadge(badge, value, source);
                cell.appendChild(badge);
                tr.appendChild(cell);
            }
            const locateCell = document.createElement('td');
            const locate = document.createElement('button');
            locate.type = 'button';
            locate.className = 'region-locate';
            locate.dataset.regionLocate = row.code;
            locate.textContent = '⌖';
            locate.title = `${t('Locate', '位置を表示', '定位')} ${regionDisplayName(row.code)}`;
            locate.setAttribute('aria-label', locate.title);
            locateCell.appendChild(locate);
            tr.appendChild(locateCell);
            regionRowElements.set(row.code, tr);
            fragment.appendChild(tr);
        }
        document.getElementById('regions-list').replaceChildren(fragment);
        content.scrollTop = scrollTop;
        if (focusedCode) {
            const row = regionRowElements.get(focusedCode);
            (row?.querySelector(focusedLocate ? '.region-locate' : '.region-select') || document.getElementById('regions-toggle')).focus({preventScroll: true});
        }
    }
    updateRegionSelectedRows();
    renderSelectedRegion();
    positionObsPanel();
}

function updateRegionSelectedRows() {
    for (const [code, row] of regionRowElements) {
        row.classList.toggle('region-selected', code === selectedRegionCode);
        row.querySelector('.region-select').setAttribute('aria-pressed', String(code === selectedRegionCode));
    }
}

function toggleRegionPanel() {
    if (window.matchMedia('(max-width: 750px)').matches) {
        setRegionSheetOpen(false);
        return;
    }
    regionsCollapsed = !regionsCollapsed;
    document.getElementById('regions-content').hidden = regionsCollapsed;
    document.getElementById('regions-toggle').setAttribute('aria-expanded', String(!regionsCollapsed));
    document.getElementById('regions-chevron').textContent = regionsCollapsed ? '▸' : '▾';
    positionTsunamiPanel();
}

function updateRegionPanelState() {
    const mobile = window.matchMedia('(max-width: 750px)').matches;
    const panel = document.getElementById('regions-panel');
    const entry = document.getElementById('regions-entry');
    const visible = regionRows.length > 0;
    entry.hidden = !mobile || !visible;
    const hidden = !visible || (mobile && !mobileRegionsOpen);
    if (hidden && panel.contains(document.activeElement)) {
        (entry.hidden ? document.getElementById('history-btn') : entry).focus({preventScroll: true});
    }
    panel.hidden = hidden;
    entry.setAttribute('aria-expanded', String(mobile && mobileRegionsOpen && visible));
    document.body.classList.toggle('has-regions', visible);
    document.getElementById('regions-content').hidden = !mobile && regionsCollapsed;
    document.getElementById('regions-toggle').setAttribute('aria-expanded', String(mobile || !regionsCollapsed));
}

function setRegionSheetOpen(open) {
    mobileRegionsOpen = open && regionRows.length > 0;
    if (mobileRegionsOpen) {
        closeBarMenus();
        collapseSidebarOnMobile();
    }
    updateRegionPanelState();
    positionObsPanel();
    if (mobileRegionsOpen) document.getElementById('regions-close').focus({preventScroll: true});
    updateMobilePanelOffsets();
}

function clearRegionSelection() {
    if (selectedRegionCode == null && !selectedRegionOutline) return;
    selectedRegionCode = null;
    selectedRegionAnchor = null;
    if (selectedRegionOutline) map.removeLayer(selectedRegionOutline);
    selectedRegionOutline = null;
    document.getElementById('region-popup').hidden = true;
    updateRegionSelectedRows();
}

function selectRegion(code, anchor) {
    const layer = regionLayersByCode.get(code);
    if (!layer || !regionRows.some(row => row.code === code)) return;
    dismissStationPopup();
    dismissTwQuakePopup();
    if (selectedRegionCode !== code) {
        if (selectedRegionOutline) map.removeLayer(selectedRegionOutline);
        selectedRegionOutline = L.geoJSON(layer.feature, {
            pane: 'regionSelection', interactive: false,
            style: {color: '#fff', weight: 2.5, opacity: 1, fill: false}
        }).addTo(map);
    }
    selectedRegionCode = code;
    selectedRegionAnchor = anchor || layer.getBounds().getCenter();
    updateRegionSelectedRows();
    const row = regionRowElements.get(code);
    if (row && !regionsCollapsed) {
        const content = document.getElementById('regions-content');
        const bounds = row.getBoundingClientRect();
        const visible = content.getBoundingClientRect();
        if (bounds.top < visible.top) content.scrollTop -= visible.top - bounds.top;
        else if (bounds.bottom > visible.bottom) content.scrollTop += bounds.bottom - visible.bottom;
    }
    renderSelectedRegion();
}

function renderSelectedRegion() {
    if (!selectedRegionCode) return;
    const row = regionRows.find(candidate => candidate.code === selectedRegionCode);
    if (!row) return;
    const popup = document.getElementById('region-popup');
    popup.hidden = false;
    document.getElementById('region-popup-name').textContent = regionDisplayName(row.code);
    setRegionIntensityBadge(document.getElementById('region-popup-live'), row.live, 'live');
    setRegionIntensityBadge(document.getElementById('region-popup-eew'), row.forecast, 'eew');
    popup.querySelector('.sp-close').setAttribute('aria-label', t('Close region details', '地域の詳細を閉じる', '關閉區域詳情'));
    const sources = (eewRegionIntensities.get(row.code)?.eventIds || []).map(id => {
        const data = activeEews.get(id);
        const location = (currentLanguage === 'en' ? data?.epi_location_en : data?.epi_location_jp)?.[0] || 'EEW';
        return `${location} #${data?.report_num ?? '—'}`;
    });
    const events = document.getElementById('region-popup-events');
    events.hidden = !sources.length;
    events.textContent = t('Forecast from: ', '予測の出典：', '預估來源：') + sources.join(' · ');
    const notes = [];
    if (row.live == null) notes.push(regionValueExplanation('live'));
    if (row.forecast == null) notes.push(regionValueExplanation('eew'));
    const note = document.getElementById('region-popup-note');
    note.hidden = !notes.length;
    note.textContent = notes.join(' · ');
    positionRegionPopup();
}

function regionMapSpace() {
    const size = map.getSize();
    const panels = ['eew-panel', 'obs-panel', window.innerWidth <= 750 ? 'regions-entry' : 'regions-panel', 'tsunami-panel'].map(id => document.getElementById(id))
        .filter(element => element.getClientRects().length).map(element => element.getBoundingClientRect());
    const mobile = size.x <= 750;
    const historySheetOpen = window.innerWidth <= 750 && !quakeSidebarCollapsed;
    const right = size.x - (!quakeSidebarCollapsed && !historySheetOpen ? Math.min(258, size.x - 120) : 0) - 12;
    let left = mobile ? 12 : Math.max(12, ...panels.map(rect => rect.right + 12));
    const top = mobile ? Math.max(12, ...panels.map(rect => rect.bottom + 12)) : 12;
    const timeline = document.getElementById('timeline-panel');
    let bottom = timeline.classList.contains('visible') && getComputedStyle(timeline).visibility !== 'hidden'
        ? timeline.getBoundingClientRect().top - 12 : size.y - (mobile ? 90 : 50);
    if (historySheetOpen) bottom = Math.min(bottom, document.getElementById('quake-sidebar').getBoundingClientRect().top - 12);
    if (window.innerWidth <= 750 && mobileRegionsOpen) bottom = Math.min(bottom, document.getElementById('regions-panel').getBoundingClientRect().top - 12);
    const zoom = document.querySelector('.leaflet-control-zoom');
    if (zoom) bottom = Math.min(bottom, zoom.getBoundingClientRect().top - 12);
    const key = document.getElementById('map-key');
    if (mobile && key.classList.contains('visible') && key.style.visibility !== 'hidden' && key.getBoundingClientRect().bottom > top) {
        left = Math.max(left, key.getBoundingClientRect().right + 12);
    }
    return {left: Math.min(left, right - 120), top: Math.min(top, bottom - 120), right, bottom};
}

function locateRegion(code) {
    collapseSidebarOnMobile();
    if (window.innerWidth <= 750) setRegionSheetOpen(false);
    selectRegion(code);
    const layer = regionLayersByCode.get(code);
    if (!layer || selectedRegionCode !== code) return;
    const size = map.getSize();
    const space = regionMapSpace();
    map.fitBounds(layer.getBounds(), {
        paddingTopLeft: [space.left + 12, space.top + 12],
        paddingBottomRight: [size.x - space.right + 12, size.y - space.bottom + 12],
        maxZoom: 10, animate: true, duration: 0.6
    });
}

function positionRegionPopup() {
    if (!selectedRegionAnchor || document.getElementById('region-popup').hidden) return;
    const popup = document.getElementById('region-popup');
    const space = regionMapSpace();
    popup.style.width = Math.min(240, space.right - space.left) + 'px';
    popup.style.maxHeight = (space.bottom - space.top) + 'px';
    const point = map.latLngToContainerPoint(selectedRegionAnchor);
    const width = popup.offsetWidth, height = popup.offsetHeight;
    popup.style.left = Math.max(space.left, Math.min(point.x + 12, space.right - width)) + 'px';
    popup.style.top = Math.max(space.top, Math.min(point.y - height - 12, space.bottom - height)) + 'px';
    scheduleRegionMapLabels();
}

function handleRegionMapClick(x, y) {
    dismissStationPopup();
    if (!showJapan() || liveStationsHidden || reportRegionViewActive) { clearRegionSelection(); return; }
    const anchor = map.containerPointToLatLng([x, y]);
    const code = findRegionCodeForPoint(anchor.lat, anchor.lng);
    if (code && regionRows.some(row => row.code === String(code))) selectRegion(String(code), anchor);
    else clearRegionSelection();
}

document.getElementById('regions-list').addEventListener('click', event => {
    const row = event.target.closest('tr[data-region-code]');
    if (!row) return;
    if (event.target.closest('.region-locate')) locateRegion(row.dataset.regionCode);
    else selectRegion(row.dataset.regionCode);
});
map.on('move zoom resize', positionRegionPopup);

// Collision-filtered regional map labels
const REGION_LABEL_GAP = 6;
const regionLabelShapeCache = new Map();
let placedRegionLabels = [];
let _regionLabelRedrawPending = false;
const regionLabelLayer = document.createElement('div');
regionLabelLayer.id = 'region-map-labels';
map.getContainer().appendChild(regionLabelLayer);

function regionLabelRectsOverlap(a, b, gap = REGION_LABEL_GAP) {
    return a.left - gap < b.right && a.right + gap > b.left &&
        a.top - gap < b.bottom && a.bottom + gap > b.top;
}

function regionLabelSegmentHitsRect(a, b, rect) {
    let start = 0, end = 1;
    for (const [axis, min, max] of [[0, rect.left, rect.right], [1, rect.top, rect.bottom]]) {
        const delta = b[axis] - a[axis];
        if (delta === 0) {
            if (a[axis] < min || a[axis] > max) return false;
        } else {
            const first = (min - a[axis]) / delta, last = (max - a[axis]) / delta;
            start = Math.max(start, Math.min(first, last));
            end = Math.min(end, Math.max(first, last));
            if (start > end) return false;
        }
    }
    return true;
}

function regionLabelRectFits(rect, polygon) {
    const corners = [[rect.left, rect.top], [rect.right, rect.top], [rect.right, rect.bottom], [rect.left, rect.bottom]];
    if (!corners.every(([x, y]) => _pointInPolygonCoords(x, y, polygon))) return false;
    // Corner checks alone miss a concavity cutting through the box, or a hole
    // enclosed by it. No polygon boundary may intersect the rectangle either.
    for (const ring of polygon) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            if (regionLabelSegmentHitsRect(ring[j], ring[i], rect)) return false;
        }
    }
    return true;
}

function regionLabelPolygonArea(polygon) {
    return polygon.reduce((area, ring, index) => {
        let sum = 0;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
        }
        return area + (index === 0 ? 1 : -1) * Math.abs(sum / 2);
    }, 0);
}

function regionLabelAnchor(polygon) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of polygon[0]) {
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    let cell = Math.max(maxX - minX, maxY - minY) / 16;
    if (!cell) return null;
    let best = null;
    // Mirrors the backend map's iterative interior-grid search, including holes.
    for (let pass = 0; pass < 6; pass++) {
        let distance = -1, next = null;
        for (let x = minX; x <= maxX; x += cell) for (let y = minY; y <= maxY; y += cell) {
            if (!_pointInPolygonCoords(x, y, polygon)) continue;
            let nearest = Infinity;
            for (const ring of polygon) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const a = ring[j], b = ring[i], dx = b[0] - a[0], dy = b[1] - a[1];
                const fraction = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
                nearest = Math.min(nearest, Math.hypot(x - a[0] - fraction * dx, y - a[1] - fraction * dy));
            }
            if (nearest > distance) { distance = nearest; next = [x, y]; }
        }
        if (next) {
            best = next;
            minX = next[0] - cell; maxX = next[0] + cell;
            minY = next[1] - cell; maxY = next[1] + cell;
        }
        cell /= 3;
    }
    return best;
}

function getRegionLabelShape(code) {
    const geometry = regionLayersByCode.get(code)?.feature.geometry;
    if (!geometry) return null;
    if (regionLabelShapeCache.get(code)?.geometry === geometry) return regionLabelShapeCache.get(code);
    const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
    let polygon = null, largest = -1;
    for (const coordinates of polygons) {
        const projected = coordinates.map(ring => ring.map(([lon, lat]) => {
            const point = map.project([lat, lon], 0);
            return [point.x, point.y];
        }));
        const area = regionLabelPolygonArea(projected);
        if (area > largest) { largest = area; polygon = projected; }
    }
    const shape = {geometry, polygon, anchor: polygon ? regionLabelAnchor(polygon) : null};
    regionLabelShapeCache.set(code, shape);
    return shape;
}

function regionLabelObstacles() {
    const obstacles = [], size = map.getSize(), zoom = map.getZoom();
    const mapRect = map.getContainer().getBoundingClientRect();
    const selectors = '#eew-panel,#obs-panel,#regions-entry,#regions-panel,#tsunami-panel,#map-key,#quake-sidebar,#quake-sidebar-toggle,#bottom-bar,#timeline-panel,#settings-popup,#station-popup,#tw-quake-popup,#region-popup,.leaflet-control,.leaflet-marker-icon';
    for (const element of [...document.querySelectorAll(selectors), ...epicenterLayer.children]) {
        if (!element.getClientRects().length) continue;
        const rect = element.getBoundingClientRect();
        if (rect.width && rect.height) obstacles.push({left: rect.left - mapRect.left, top: rect.top - mapRect.top, right: rect.right - mapRect.left, bottom: rect.bottom - mapRect.top});
    }
    const addStations = (stations, radius) => {
        for (const station of stations) {
            const point = map.latLngToContainerPoint(station._ll || [station.lat, station.lon]);
            const r = typeof radius === 'function' ? radius(station) : radius;
            if (point.x + r < 0 || point.y + r < 0 || point.x - r > size.x || point.y - r > size.y) continue;
            obstacles.push({left: point.x - r, top: point.y - r, right: point.x + r, bottom: point.y + r});
        }
    };
    const base = Math.max(6, Math.min(20, Math.round(zoom * 2 - 2)));
    if (showJapan() && !liveStationsHidden) {
        addStations(lastStations, Math.max(4, base - 3) / 2 + 0.5);
        if (snetVisible) addStations(lastSnetStations, Math.max(5, Math.min(16, Math.round(zoom * 2 - 3))) / 2 + 0.5);
    }
    if (showTaiwan() && !liveStationsHidden) {
        addStations(lastTwStations, station => (station.int === '0' || station.int == null ? Math.max(4, base - 3) : base) / 2 + 0.5);
    }
    const reportRadius = Math.max(7, Math.min(22, Math.round(zoom * 2))) / 2 + 1;
    if (showJapan() && jmaStationsVisible) addStations(jmaStations, reportRadius);
    if (showTaiwan() && twPtsStationsVisible) addStations(twPtsStations, reportRadius);
    return obstacles;
}

function clearRegionMapLabels() {
    if (regionLabelLayer.childElementCount) regionLabelLayer.replaceChildren();
    placedRegionLabels = [];
}

function scheduleRegionMapLabels() {
    if (mapIsMoving || map._animatingZoom) { clearRegionMapLabels(); return; }
    if (_regionLabelRedrawPending) return;
    _regionLabelRedrawPending = true;
    requestAnimationFrame(() => { _regionLabelRedrawPending = false; renderRegionMapLabels(); });
}

function renderRegionMapLabels() {
    clearRegionMapLabels();
    if (map.getZoom() < 8 || mapIsMoving || map._animatingZoom || !showJapan() || liveStationsHidden || reportRegionViewActive) return;
    const candidates = regionRows.map(row => ({...row, live: liveRegionColouring ? row.live : null}))
        .filter(row => (row.live != null || row.forecast != null) && map.getBounds().intersects(regionLayersByCode.get(row.code).getBounds()))
        .sort((a, b) => Math.max(intRank(b.live), intRank(b.forecast)) - Math.max(intRank(a.live), intRank(a.forecast)) || a.code.localeCompare(b.code));
    const fragment = document.createDocumentFragment();
    for (const row of candidates) {
        const element = document.createElement('div');
        element.className = 'region-map-label';
        element.dataset.regionCode = row.code;
        element.setAttribute('role', 'img');
        const description = [regionDisplayName(row.code)];
        for (const [source, value, text] of [['live', row.live, t('Live', '現在', '即時')], ['eew', row.forecast, 'EEW']]) {
            if (value == null) continue;
            const line = document.createElement('div');
            line.className = `region-map-label-row region-map-label-${source}`;
            const label = document.createElement('span');
            label.textContent = text;
            const badge = document.createElement('b');
            setRegionIntensityBadge(badge, value, source);
            line.append(label, badge);
            element.appendChild(line);
            description.push(`${text} ${value}`);
        }
        element.setAttribute('aria-label', description.join(' · '));
        row.element = element;
        fragment.appendChild(element);
    }
    regionLabelLayer.style.visibility = 'hidden';
    regionLabelLayer.appendChild(fragment);
    // Measure together before positioning so a row update needs one layout pass.
    for (const row of candidates) { row.width = row.element.offsetWidth; row.height = row.element.offsetHeight; }
    const obstacles = regionLabelObstacles(), size = map.getSize();
    const scale = map.getZoomScale(map.getZoom(), 0);
    const origin = map.project(map.containerPointToLatLng([0, 0]), 0);
    for (const row of candidates) {
        let placed = null;
        const shape = placedRegionLabels.length < 12 ? getRegionLabelShape(row.code) : null;
        if (shape?.anchor) {
            const point = map.latLngToContainerPoint(map.unproject(shape.anchor, 0));
            const dx = row.width / 2 + REGION_LABEL_GAP, dy = row.height / 2 + REGION_LABEL_GAP;
            const offsets = [[0, 0]];
            for (const step of [1, 2]) {
                for (const [x, y] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]) offsets.push([x * dx * step, y * dy * step]);
            }
            for (const [x, y] of offsets) {
                const rect = {left: point.x + x - row.width / 2, top: point.y + y - row.height / 2, right: point.x + x + row.width / 2, bottom: point.y + y + row.height / 2};
                if (rect.left < REGION_LABEL_GAP || rect.top < REGION_LABEL_GAP || rect.right > size.x - REGION_LABEL_GAP || rect.bottom > size.y - REGION_LABEL_GAP) continue;
                if (obstacles.some(other => regionLabelRectsOverlap(rect, other))) continue;
                const padded = {left: origin.x + (rect.left - REGION_LABEL_GAP) / scale, top: origin.y + (rect.top - REGION_LABEL_GAP) / scale, right: origin.x + (rect.right + REGION_LABEL_GAP) / scale, bottom: origin.y + (rect.bottom + REGION_LABEL_GAP) / scale};
                if (!regionLabelRectFits(padded, shape.polygon)) continue;
                placed = rect;
                break;
            }
        }
        if (placed) {
            row.element.style.transform = `translate(${placed.left}px, ${placed.top}px)`;
            placedRegionLabels.push({code: row.code, ...placed});
            obstacles.push(placed);
        } else row.element.remove();
    }
    regionLabelLayer.style.visibility = '';
}

map.on('movestart zoomstart', clearRegionMapLabels);
map.on('moveend zoomend resize', scheduleRegionMapLabels);

// Adaptive map key / legend
// Show intensity and tsunami levels up to the highest currently displayed.
const INT_LEVELS = ['1','2','3','4','5-','5+','6-','6+','7'];
const TSUNAMI_LEVELS = ['Slight sea level change','Advisory','Warning','Major Warning'];
const TSUNAMI_LEVEL_LABELS_EN = {
    'Slight sea level change': 'Slight Sea Level Change',
    'Advisory':     'Tsunami Advisory',
    'Warning':      'Tsunami Warning',
    'Major Warning':'Major Tsunami Warning',
};
const TSUNAMI_LEVEL_LABELS_JA = {
    'Slight sea level change': '若干の海面変動',
    'Advisory':     '津波注意報',
    'Warning':      '津波警報',
    'Major Warning':'大津波警報',
};
const TSUNAMI_LEVEL_LABELS_ZH = {
    'Slight sea level change': '海面輕微變化',
    'Advisory':     '海嘯注意報',
    'Warning':      '海嘯警報',
    'Major Warning':'大海嘯警報',
};

// Cache maximum ranks when data changes; this runs on every canvas redraw.
let _maxEewIntRank = -1;
let _maxReportIntRank = -1;
let _maxLiveStationRank = -1;
let _maxJmaStationRank = -1;

function currentMaxIntRank() {
    // These intensity inputs are JMA-only; hide them in Taiwan-only mode.
    if (!showJapan()) return -1;
    let max = reportRegionViewActive ? _maxReportIntRank : _maxEewIntRank;
    if (!liveStationsHidden && _maxLiveStationRank > max) max = _maxLiveStationRank;
    if (jmaStationsVisible && _maxJmaStationRank > max) max = _maxJmaStationRank;
    return max;
}

function currentMaxTsunamiRank() {
    // Tsunami data is JMA-only.
    if (!showJapan() || !activeTsunamiData) return -1;
    return TSUNAMI_LEVELS.indexOf(activeTsunamiData.warning_level);
}

let _lastMapKeyState = null;

function updateMapKey() {
    const el = document.getElementById('map-key');
    if (!el) return;

    const maxIntRank = currentMaxIntRank();
    const maxTsuRank = currentMaxTsunamiRank();
    const state = `${maxIntRank}|${maxTsuRank}|${_visibleRegionSources}|${currentLanguage}`;
    if (state === _lastMapKeyState) return;
    _lastMapKeyState = state;

    let html = '';
    if (_visibleRegionSources) {
        html += '<div class="key-section">';
        html += '<div class="key-title"><span class="en">Regions</span><span class="ja">地域</span><span class="zh">區域</span></div>';
        if (_visibleRegionSources & 1) {
            html += '<div class="key-row"><span class="key-region-swatch key-region-live"></span><span class="key-label"><span class="en">Live estimate</span><span class="ja">現在の揺れ（目安）</span><span class="zh">即時震度估計</span></span></div>';
        }
        if (_visibleRegionSources & 2) {
            html += '<div class="key-row"><span class="key-region-swatch key-region-eew"></span><span class="key-label"><span class="en">EEW forecast</span><span class="ja">緊急地震速報の予測</span><span class="zh">地震速報預估</span></span></div>';
        }
        if (_visibleRegionSources & 4) {
            html += '<div class="key-row"><span class="key-region-swatch key-region-eew"></span><span class="key-label"><span class="en">Official report</span><span class="ja">公式の震度情報</span><span class="zh">官方震度報告</span></span></div>';
        }
        html += '</div>';
    }
    if (maxIntRank >= 1) {
        html += '<div class="key-section">';
        html += '<div class="key-title"><span class="en">Intensity</span><span class="ja">震度</span><span class="zh">震度</span></div>';
        for (let r = 1; r <= maxIntRank; r++) {
            const lvl = INT_LEVELS[r - 1];
            html += `<div class="key-row"><span class="key-swatch" style="background:${intColor(lvl)};color:${intTextColor(lvl)}">${lvl}</span></div>`;
        }
        html += '</div>';
    }

    if (maxTsuRank >= 0) {
        html += '<div class="key-section">';
        html += '<div class="key-title"><span class="en">Tsunami</span><span class="ja">津波</span><span class="zh">海嘯</span></div>';
        for (let r = 0; r <= maxTsuRank; r++) {
            const lvl = TSUNAMI_LEVELS[r];
            const c = tsunamiLevelColor(lvl), tc = tsunamiLevelTextColor(lvl);
            html += `<div class="key-row"><span class="key-swatch" style="background:${c};color:${tc}"></span>`
                  + `<span class="key-label"><span class="en">${TSUNAMI_LEVEL_LABELS_EN[lvl]}</span><span class="ja">${TSUNAMI_LEVEL_LABELS_JA[lvl]}</span><span class="zh">${TSUNAMI_LEVEL_LABELS_ZH[lvl]}</span></span></div>`;
        }
        html += '</div>';
    }

    el.innerHTML = html;
    el.classList.toggle('visible', html !== '');
    el.title = t('Map key', '凡例', '圖例');
}

// NIED station dots (canvas overlay)
let lastStations = [];
const niedSpatialFilter = new NiedSpatialFilter();
let supportedNiedStations = [];
let liveNiedAreaIntensities = [];
let liveNiedRegionIntensities = new Map();
// Pre-sort station views on data changes, avoiding a sort on every pan frame.
let _zeroStations = [];
let _activeStations = [];

// Keep full live station state during replay so exitReplay can restore
// unchanged stations absent from the buffered diffs.
const liveStationCache = new Map();
const liveEewCache = new Map(); // latest live JMA EEWs, kept separate from replay state
const liveSnetCache = new Map();
const liveTwStationCache = new Map();

// Keep live sidebar data separate from replay snapshots. History broadcasts
// only on changes, so exiting replay must restore these live copies.
let liveQuakeHistory = null;
let liveWsQuakeBuffer = null;
let liveTwQuakeHistory = null; // mirrors liveQuakeHistory for lastTwHistoryData

const stationCanvas = document.createElement('canvas');
stationCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:450;';
map.getContainer().appendChild(stationCanvas);

function zeroOpacity(rawInt) {
    const t = Math.max(0, Math.min(1, (rawInt + 3) / 3.5));
    return 0.12 + t * 0.33;
}

function resizeStationCanvas() {
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    stationCanvas.width  = sz.x * dpr;
    stationCanvas.height = sz.y * dpr;
    stationCanvas.style.width  = sz.x + 'px';
    stationCanvas.style.height = sz.y + 'px';
}

function redrawStations() {
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    const ctx = stationCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sz.x, sz.y);
    updateMapKey();
    if (!showJapan() || liveStationsHidden || !lastStations.length) return;

    const z    = map.getZoom();
    const base = Math.max(6, Math.min(20, Math.round(z * 2 - 2)));
    const diam = Math.max(4, base - 3);

    // Draw zero/null dots first (background layer), then active dots sorted
    // ascending by intensity. Both groups are precomputed in updateStations.
    for (const [group, isZero] of [[_zeroStations, true], [_activeStations, false]]) {
        group.forEach(st => {
            const pt     = map.latLngToContainerPoint(st._ll || [st.lat, st.lon]);
            // Cull off-screen stations before drawing.
            if (pt.x < -diam || pt.y < -diam || pt.x > sz.x + diam || pt.y > sz.y + diam) return;
            const r      = diam / 2;
            const opacity = isZero ? zeroOpacity(st.raw ?? -3) : 1;

            ctx.globalAlpha = opacity;
            ctx.fillStyle = st._surfaceColor;
            if (boreholeVisible && st.borehole_int != null) {
                const bRank = intRank(st.borehole_int);
                const bw = bRank >= 1 ? 1.5 : 0;
                ctx.beginPath();
                ctx.rect(pt.x - r, pt.y - r, diam, diam);
                ctx.fill();
                if (bw > 0) {
                    // Inset stroke so the border doesn't grow the shape
                    ctx.save();
                    ctx.clip();
                    ctx.strokeStyle = st._boreholeColor;
                    ctx.lineWidth = bw * 2;
                    ctx.stroke();
                    ctx.restore();
                }
            } else {
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = 'rgba(0,0,0,0.3)';
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }
        });
    }
    ctx.globalAlpha = 1;
}

// Coalesce map movement and station updates into one redraw per frame.
let _redrawStationsPending = false;
function scheduleRedrawStations() {
    if (_redrawStationsPending) return;
    _redrawStationsPending = true;
    requestAnimationFrame(() => { _redrawStationsPending = false; redrawStations(); });
}

resizeStationCanvas();
// Only the canvas backing buffer reallocation must run on an actual resize;
// pans/zooms just need a redraw at the new projection.
map.on('resize', () => { resizeStationCanvas(); scheduleRedrawStations(); dismissStationPopup && dismissStationPopup(); });
map.on('move zoom', () => { scheduleRedrawStations(); dismissStationPopup && dismissStationPopup(); });

// Borehole toggle
let boreholeVisible = true;

function toggleBoreholeVisible() {
    boreholeVisible = !boreholeVisible;
    const cb = document.getElementById('tog-borehole');
    if (cb) cb.checked = boreholeVisible;
    redrawStations();
}

// S-net seafloor station dots (canvas overlay)
let lastSnetStations = [];
// lastSnetStations sorted by intensity; recomputed on data change only
let _snetSorted = [];
let snetVisible = true;

function toggleSnetVisible() {
    snetVisible = !snetVisible;
    snetCanvas.style.display = snetVisible ? '' : 'none';
    const cb = document.getElementById('tog-snet');
    if (cb) cb.checked = snetVisible;
    scheduleRegionMapLabels();
}

const snetCanvas = document.createElement('canvas');
snetCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:449;';
map.getContainer().appendChild(snetCanvas);

function resizeSnetCanvas() {
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    snetCanvas.width  = sz.x * dpr;
    snetCanvas.height = sz.y * dpr;
    snetCanvas.style.width  = sz.x + 'px';
    snetCanvas.style.height = sz.y + 'px';
}

function redrawSnetStations() {
    scheduleRegionMapLabels();
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    const ctx = snetCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sz.x, sz.y);
    if (!showJapan() || !lastSnetStations.length || liveStationsHidden) return;
    const z    = map.getZoom();
    const base = Math.max(5, Math.min(16, Math.round(z * 2 - 3)));
    const r    = base / 2;
    _snetSorted.forEach(st => {
        const pt = map.latLngToContainerPoint(st._ll || [st.lat, st.lon]);
        if (pt.x < -r || pt.y < -r || pt.x > sz.x + r || pt.y > sz.y + r) return;
        // Draw as a diamond to distinguish seafloor stations from land stations
        ctx.globalAlpha = st.int === '0' ? 0.15 : 0.35;
        ctx.beginPath();
        ctx.moveTo(pt.x,     pt.y - r);
        ctx.lineTo(pt.x + r, pt.y    );
        ctx.lineTo(pt.x,     pt.y + r);
        ctx.lineTo(pt.x - r, pt.y    );
        ctx.closePath();
        ctx.fillStyle = intColor(st.int);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
    });
    ctx.globalAlpha = 1;
}

let _snetByCode = new Map(); // persistent code→station index, as for NIED stations

function updateSnetStations(stations) {
    _snetByCode = new Map(stations.map(s => [s.code, s]));
    _setSnetData(stations);
}

function _setSnetData(stations) {
    lastSnetStations = stations;
    for (const st of stations) if (!st._ll) st._ll = L.latLng(st.lat, st.lon);
    _snetSorted = [...stations].sort((a, b) => intRank(a.int) - intRank(b.int));
    scheduleRedrawSnetStations();
}

function applySnetDiff(changed, removed) {
    for (const code of (removed || [])) _snetByCode.delete(code);
    for (const entry of (changed || [])) _snetByCode.set(entry.code, entry);
    _setSnetData([..._snetByCode.values()]);
}

let _redrawSnetPending = false;
function scheduleRedrawSnetStations() {
    if (_redrawSnetPending) return;
    _redrawSnetPending = true;
    requestAnimationFrame(() => { _redrawSnetPending = false; redrawSnetStations(); });
}

resizeSnetCanvas();
map.on('resize', () => { resizeSnetCanvas(); scheduleRedrawSnetStations(); });
map.on('move zoom', scheduleRedrawSnetStations);

// Taiwan/ExpTech live station dots (canvas overlay)
// ExpTech station intensities arrive as JMA class strings, so reuse the
// shared intensity colour, rank and text helpers.
let lastTwStations = [];
let _twZeroStations = [];
let _twLabeledStations = [];
let _twStationsByCode = new Map();

const twStationCanvas = document.createElement('canvas');
twStationCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:452;';
map.getContainer().appendChild(twStationCanvas);

function resizeTwStationCanvas() {
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    twStationCanvas.width  = sz.x * dpr;
    twStationCanvas.height = sz.y * dpr;
    twStationCanvas.style.width  = sz.x + 'px';
    twStationCanvas.style.height = sz.y + 'px';
}

function redrawTwStations() {
    scheduleRegionMapLabels();
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    const ctx = twStationCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sz.x, sz.y);
    if (!showTaiwan() || liveStationsHidden || !lastTwStations.length) return;

    const z    = map.getZoom();
    const base = Math.max(6, Math.min(20, Math.round(z * 2 - 2)));
    const zeroDiam = Math.max(4, base - 3);

    for (const [group, isZero] of [[_twZeroStations, true], [_twLabeledStations, false]]) {
        group.forEach(st => {
            const diam = isZero ? zeroDiam : base;
            const pt   = map.latLngToContainerPoint(st._ll || [st.lat, st.lon]);
            if (pt.x < -diam || pt.y < -diam || pt.x > sz.x + diam || pt.y > sz.y + diam) return;
            const r = diam / 2;
            ctx.globalAlpha = isZero ? zeroOpacity(st.raw ?? -3) : 1;
            ctx.fillStyle = intColor(st.int);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.3)';
            ctx.lineWidth = 0.8;
            ctx.stroke();
            if (!isZero && st.int) {
                ctx.globalAlpha = 1;
                const lbl = st.int;
                const fs  = lbl.length > 1 ? diam * 0.5 : diam * 0.68;
                ctx.font = `700 ${fs}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = intTextColor(st.int);
                ctx.fillText(lbl, pt.x, pt.y);
            }
        });
    }
    ctx.globalAlpha = 1;
}

let _redrawTwStationsPending = false;
function scheduleRedrawTwStations() {
    if (_redrawTwStationsPending) return;
    _redrawTwStationsPending = true;
    requestAnimationFrame(() => { _redrawTwStationsPending = false; redrawTwStations(); });
}

function _setTwStationData(stations) {
    lastTwStations = stations;
    for (const st of stations) if (!st._ll) st._ll = L.latLng(st.lat, st.lon);
    _twZeroStations    = stations.filter(st => st.int === '0' || st.int == null);
    _twLabeledStations = stations
        .filter(st => st.int !== '0' && st.int != null)
        .sort((a, b) => intRank(a.int) - intRank(b.int));
    scheduleRedrawTwStations();
    if (selectedStationCode && stationPopup.style.display !== 'none') {
        const st = stations.find(s => s.code === selectedStationCode);
        if (st) {
            const pt = map.latLngToContainerPoint([st.lat, st.lon]);
            showStationPopup(st, pt.x, pt.y, 'exptech');
        }
    }
}

function updateTwStations(stations) {
    _twStationsByCode = new Map(stations.map(s => [s.code, s]));
    _setTwStationData(stations);
}

function applyTwStationsDiff(changed, removed) {
    for (const code of (removed || [])) _twStationsByCode.delete(code);
    for (const entry of (changed || [])) _twStationsByCode.set(entry.code, entry);
    _setTwStationData([..._twStationsByCode.values()]);
}

resizeTwStationCanvas();
map.on('resize', () => { resizeTwStationCanvas(); scheduleRedrawTwStations(); });
map.on('move zoom', scheduleRedrawTwStations);

// Taiwan/CWA past-quake station dots (own canvas, mirrors jmaCanvas below)
// Render CWA station snapshots from /api/tw_quake_points/<earthquake_no>.
// Use a separate canvas so showJapan() does not hide Taiwan report stations.
let twPtsStations = [];
let _twPtsSorted = [];
let twPtsStationsEventId = null; // the earthquake_no currently shown, or null
let twPtsStationsVisible = false;
let _twPtsClearTimer = null;

const twPtsCanvas = document.createElement('canvas');
twPtsCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:453;';
map.getContainer().appendChild(twPtsCanvas);

function resizeTwPtsCanvas() {
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    twPtsCanvas.width  = sz.x * dpr;
    twPtsCanvas.height = sz.y * dpr;
    twPtsCanvas.style.width  = sz.x + 'px';
    twPtsCanvas.style.height = sz.y + 'px';
}

function redrawTwPtsStations() {
    scheduleRegionMapLabels();
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    const ctx = twPtsCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sz.x, sz.y);
    if (!showTaiwan() || !twPtsStationsVisible || !twPtsStations.length) return;
    const z    = map.getZoom();
    const base = Math.max(7, Math.min(22, Math.round(z * 2)));
    const r    = base / 2;
    _twPtsSorted.forEach(st => {
        const pt = map.latLngToContainerPoint(st._ll || [st.lat, st.lon]);
        if (pt.x < -base || pt.y < -base || pt.x > sz.x + base || pt.y > sz.y + base) return;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fillStyle = intColor(st.int);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 1;
        ctx.stroke();
        if (base >= 12) {
            const lbl = st.int || '';
            const fs = lbl.length > 1 ? base * 0.5 : base * 0.68;
            ctx.font = `700 ${fs}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = intTextColor(st.int);
            ctx.fillText(lbl, pt.x, pt.y);
        }
    });
}

let _redrawTwPtsPending = false;
function scheduleRedrawTwPtsStations() {
    if (_redrawTwPtsPending) return;
    _redrawTwPtsPending = true;
    requestAnimationFrame(() => { _redrawTwPtsPending = false; redrawTwPtsStations(); });
}

resizeTwPtsCanvas();
map.on('resize', () => { resizeTwPtsCanvas(); scheduleRedrawTwPtsStations(); });
map.on('move zoom', scheduleRedrawTwPtsStations);

function clearTwPtsStations() {
    twPtsStations = [];
    twPtsStationsEventId = null;
    twPtsStationsVisible = false;
    if (_twPtsClearTimer) { clearTimeout(_twPtsClearTimer); _twPtsClearTimer = null; }
    redrawTwPtsStations();
}

async function fetchTwPoints(earthquakeNo) {
    if (!earthquakeNo) return;
    try {
        const resp = await fetch(`/api/tw_quake_points/${encodeURIComponent(earthquakeNo)}`);
        if (!resp.ok) return;
        const data = await resp.json();
        if (!data.stations || !data.stations.length) return;
        twPtsStations = data.stations;
        for (const st of twPtsStations) if (!st._ll) st._ll = L.latLng(st.lat, st.lon);
        _twPtsSorted = [...twPtsStations].sort((a, b) => intRank(a.int) - intRank(b.int));
        twPtsStationsEventId = earthquakeNo;
        twPtsStationsVisible = true;
        resizeTwPtsCanvas();
        redrawTwPtsStations();
    } catch(e) { console.warn('TW points fetch failed', e); }
}

// JMA station dots (past quake point data)
let jmaStations = [];
let _jmaSorted = []; // jmaStations sorted by intensity; recomputed on data change only
function setJmaStations(arr) {
    jmaStations = arr;
    for (const st of arr) if (!st._ll) st._ll = L.latLng(st.lat, st.lon);
    _jmaSorted = [...arr].sort((a, b) => intRank(a.int) - intRank(b.int));
    _maxJmaStationRank = _jmaSorted.length
        ? intRank(_jmaSorted[_jmaSorted.length - 1].int) : -1;
}
let jmaStationsEventId = null;
let jmaStationsVisible = false;
let jmaPointsIndex = []; // [{ts, lat, lon, st}] — events with epicenter/station data
let jmaSidebarActiveTs = null; // origin time (UTC unix sec) of sidebar-selected quake
let _jmaSidebarClearTimer = null;
// true only when user manually opens a past-quake map view
let liveStationsHidden = false;

const jmaCanvas = document.createElement('canvas');
jmaCanvas.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:451;';
map.getContainer().appendChild(jmaCanvas);

function resizeJmaCanvas() {
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    jmaCanvas.width  = sz.x * dpr;
    jmaCanvas.height = sz.y * dpr;
    jmaCanvas.style.width  = sz.x + 'px';
    jmaCanvas.style.height = sz.y + 'px';
}

function redrawJmaStations() {
    scheduleRegionMapLabels();
    const sz  = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    const ctx = jmaCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sz.x, sz.y);
    updateMapKey();
    if (!showJapan() || !jmaStationsVisible || !jmaStations.length) return;
    const z    = map.getZoom();
    const base = Math.max(7, Math.min(22, Math.round(z * 2)));
    const r    = base / 2;
    _jmaSorted.forEach(st => {
        const pt = map.latLngToContainerPoint(st._ll || [st.lat, st.lon]);
        if (pt.x < -base || pt.y < -base || pt.x > sz.x + base || pt.y > sz.y + base) return;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fillStyle = intColor(st.int);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 1;
        ctx.stroke();
        if (base >= 12) {
            const lbl = st.int || '';
            const fs = lbl.length > 1 ? base * 0.5 : base * 0.68;
            ctx.font = `700 ${fs}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = intTextColor(st.int);
            ctx.fillText(lbl, pt.x, pt.y);
        }
    });
}

let _redrawJmaPending = false;
function scheduleRedrawJmaStations() {
    if (_redrawJmaPending) return;
    _redrawJmaPending = true;
    requestAnimationFrame(() => { _redrawJmaPending = false; redrawJmaStations(); });
}

resizeJmaCanvas();
map.on('resize', () => { resizeJmaCanvas(); scheduleRedrawJmaStations(); });
map.on('move zoom', scheduleRedrawJmaStations);

async function fetchJmaPoints(eventId) {
    if (!eventId) return;
    if (jmaStationsEventId === eventId) {
        jmaStationsVisible = !jmaStationsVisible;
        redrawJmaStations();
        return;
    }
    try {
        const resp = await fetch(`/api/quake_points/${encodeURIComponent(eventId)}`);
        if (!resp.ok) return;
        const data = await resp.json();
        if (!data.stations || !data.stations.length) return;
        setJmaStations(data.stations);
        jmaStationsEventId = eventId;
        jmaStationsVisible = true;
        resizeJmaCanvas();
        redrawJmaStations();
    } catch(e) { console.warn('JMA points fetch failed', e); }
}

async function fetchJmaPointsNear(isoTime) {
    if (!isoTime) return;
    const ts = Math.round(new Date(isoTime).getTime() / 1000);
    const cacheKey = `near:${ts}`;
    if (jmaStationsEventId === cacheKey) {
        jmaStationsVisible = !jmaStationsVisible;
        redrawJmaStations();
        return;
    }
    try {
        const resp = await fetch(`/api/quake_points_near/${ts}`);
        if (!resp.ok) return;
        const data = await resp.json();
        if (!data.stations || !data.stations.length) return;
        setJmaStations(data.stations);
        jmaStationsEventId = cacheKey;
        jmaStationsVisible = true;
        resizeJmaCanvas();
        redrawJmaStations();
    } catch(e) { console.warn('JMA points near fetch failed', e); }
}

function clearJmaStations() {
    if (_jmaSidebarClearTimer) { clearTimeout(_jmaSidebarClearTimer); _jmaSidebarClearTimer = null; }
    setJmaStations([]);
    jmaStationsEventId = null;
    jmaStationsVisible = false;
    jmaSidebarActiveTs = null;
    clearReportRegionColors();
    if (liveStationsHidden) {
        liveStationsHidden = false;
        document.getElementById('obs-live-hidden').style.display = 'none';
        renderRegionColors();
        redrawStations();
    }
    removeEpicenterMark('__jma_pts__');
    redrawJmaStations();
}

function findJmaIndexEntry(originTs) {
    if (!originTs) return null;
    // Allow 90s for minute-truncated JMA history timestamps (up to 59s drift).
    let best = null, bestDiff = Infinity;
    for (const e of jmaPointsIndex) {
        const d = Math.abs(e.ts - originTs);
        if (d <= 90 && d < bestDiff) { bestDiff = d; best = e; }
    }
    return best;
}


async function handleJmaMapBtn(e, originTs, epicLat, epicLon) {
    e.preventDefault();
    e.stopPropagation();
    if (jmaSidebarActiveTs === originTs) {
        clearJmaStations();
        removeEpicenterMark('__past__');
        renderSidebar(lastQuakeData);
        map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true, duration: 1 });
        return;
    }
    if (_jmaSidebarClearTimer) { clearTimeout(_jmaSidebarClearTimer); _jmaSidebarClearTimer = null; }
    setJmaStations([]);
    jmaStationsEventId = null;
    jmaStationsVisible = false;
    redrawJmaStations();
    removeEpicenterMark('__jma_pts__');
    jmaSidebarActiveTs = originTs;
    liveStationsHidden = true;
    showReportRegionColors([]);
    document.getElementById('obs-live-hidden').style.display = 'block';
    document.getElementById('obs-panel').classList.add('visible');
    positionObsPanel();
    redrawStations();
    _jmaSidebarClearTimer = setTimeout(() => {
        _jmaSidebarClearTimer = null;
        if (jmaSidebarActiveTs === originTs) { clearJmaStations(); renderSidebar(lastQuakeData); map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true, duration: 1 }); }
    }, 180000);
    const indexEntry = findJmaIndexEntry(originTs);
    if (indexEntry && indexEntry.st) {
        try {
            const resp = await fetch(`/api/quake_points_near/${originTs}`);
            if (resp.ok) {
                const body = await resp.json();
                if (jmaSidebarActiveTs !== originTs) return;
                if (body.stations && body.stations.length) {
                    setJmaStations(body.stations);
                    jmaStationsEventId = `near:${originTs}`;
                    jmaStationsVisible = true;
                    resizeJmaCanvas();
                    redrawJmaStations();
                }
            }
        } catch(err) { console.warn('JMA map btn fetch failed', err); }
    }
    if (jmaSidebarActiveTs !== originTs) return;
    // Epicenter — prefer explicit lat/lon from card, fall back to index entry
    const lat = epicLat ?? indexEntry?.lat ?? null;
    const lon = epicLon ?? indexEntry?.lon ?? null;
    if (lat != null && lon != null) placeMarker('__jma_pts__', lat, lon);
    // Show this report's region colours without clearing active EEW markers/waves.
    if (activePastQuakeAreaIntensities && activePastQuakeTime != null && Math.abs(originTs - activePastQuakeTime) < 90) {
        showReportRegionColors(activePastQuakeAreaIntensities);
    } else {
        const computed = computeRegionIntensitiesFromStations(jmaStations);
        showReportRegionColors(computed);
    }
    if (jmaStations.length) {
        const bounds = L.latLngBounds(jmaStations.map(s => [s.lat, s.lon]));
        if (lat != null && lon != null) bounds.extend([lat, lon]);
        map.fitBounds(bounds, { padding: [60, 60], animate: true, duration: 1, maxZoom: 8 });
    } else if (lat != null && lon != null) {
        map.flyTo([lat, lon], QUAKE_ZOOM, { animate: true, duration: 1 });
    }
    renderSidebar(lastQuakeData);
}

// Station popup on click
const stationPopup = document.getElementById('station-popup');
let selectedStationCode = null;
let snetDataTime = null; // ms timestamp of last snet update
let _snetAgeInterval = null;

function dismissStationPopup() {
    stationPopup.style.display = 'none';
    selectedStationCode = null;
    if (_snetAgeInterval) { clearInterval(_snetAgeInterval); _snetAgeInterval = null; }
}

function _formatAge(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (currentLanguage === 'ja') {
        if (s < 60) return `${s}秒前`;
        const m = Math.floor(s / 60), r = s % 60;
        return r > 0 ? `${m}分${r}秒前` : `${m}分前`;
    }
    if (currentLanguage === 'zh') {
        if (s < 60) return `${s}秒前`;
        const m = Math.floor(s / 60), r = s % 60;
        return r > 0 ? `${m}分${r}秒前` : `${m}分前`;
    }
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60), r = s % 60;
    return r > 0 ? `${m}m ${r}s ago` : `${m}m ago`;
}

function showStationPopup(st, px, py, source) {
    clearRegionSelection();
    document.getElementById('sp-name').textContent = st.code || st.name || '–';
    const badgeEl = document.getElementById('sp-source-badge');
    if (source === 'exptech') {
        badgeEl.textContent = 'TREM-Net';
        badgeEl.className = 'quake-source quake-source-exptech';
        badgeEl.title = t(
            'ExpTech TREM-Net (Taiwan) real-time station data — a community sensor network, not an official CWA source.',
            'ExpTech TREM-Net（台湾）のリアルタイム観測データ。中央気象署（CWA）の公式データではありません。',
            'ExpTech TREM-Net（台灣）即時觀測資料，屬社群感測網路，非中央氣象署（CWA）官方資料。'
        );
        badgeEl.style.display = '';
    } else {
        badgeEl.style.display = 'none';
    }
    const isSnet = source === 'snet';
    const intLabel = t('Int. ', '震度 ', '震度 ') + (st.raw != null ? st.raw : (st.int ?? '–'));
    document.getElementById('sp-int-label').textContent = intLabel;
    document.getElementById('sp-int-bar').style.background = intColor(st.int);
    const pgaRow = document.getElementById('sp-pga-row');
    if (st.pga != null) {
        document.getElementById('sp-pga-label').textContent = formatPga(st.pga);
        document.getElementById('sp-pga-bar').style.background = pgaColor(st.pga);
        pgaRow.style.display = 'flex';
    } else {
        pgaRow.style.display = 'none';
    }
    const boreholeRow = document.getElementById('sp-borehole-row');
    if (boreholeVisible && st.borehole_int != null) {
        const bLabel = t('Borehole ', '地中 ', '井下 ') + (st.borehole_raw != null ? st.borehole_raw : st.borehole_int);
        document.getElementById('sp-borehole-label').textContent = bLabel;
        document.getElementById('sp-borehole-bar').style.background = intColor(st.borehole_int);
        boreholeRow.style.display = 'flex';
    } else {
        boreholeRow.style.display = 'none';
    }
    const ageRow = document.getElementById('sp-age-row');
    if (_snetAgeInterval) { clearInterval(_snetAgeInterval); _snetAgeInterval = null; }
    if (isSnet && snetDataTime) {
        const prefix = t('Seafloor · ', '海底観測 · ', '海底觀測 · ');
        const tip = t(
            'Seafloor stations update every ~1 min. Colours are for illustration only and should not be compared directly with land-based stations, as seafloor observation conditions differ.',
            '海底観測点は約1分ごとに更新されます。色はあくまで参考表示です。海底と陸上では観測条件が異なるため、陸上の観測点の色と直接比較しないでください。',
            '海底觀測站約每1分鐘更新一次。顏色僅供示意。由於海底與陸地的觀測條件不同，請勿直接與陸地觀測站的顏色比較。'
        );
        const updateAge = () => {
            ageRow.innerHTML = `<span title="${tip}" style="text-decoration:underline dotted;text-underline-offset:2px;cursor:help">${prefix + _formatAge(snetDataTime)}</span>`;
        };
        updateAge();
        ageRow.style.display = 'block';
        _snetAgeInterval = setInterval(updateAge, 1000);
    } else {
        ageRow.style.display = 'none';
    }
    stationPopup.style.display = 'block';
    stationPopup.style.left = px + 'px';
    stationPopup.style.top  = py + 'px';
    scheduleRegionMapLabels();
}

// The Taiwan epicenter popup shows one report; station popups use hit-testing.
let activeTwQuakeData = null;
const twQuakePopup = document.getElementById('tw-quake-popup');

function dismissTwQuakePopup() {
    twQuakePopup.style.display = 'none';
}

function showTwQuakePopup(px, py) {
    if (!activeTwQuakeData) return;
    const d = activeTwQuakeData;
    document.getElementById('twp-loc').textContent = (currentLanguage === 'zh' && d.location_zh) ? d.location_zh : (d.location || '–');
    document.getElementById('twp-mag').innerHTML = 'M <b>' + (d.magnitude ?? '–') + '</b>';
    document.getElementById('twp-depth').innerHTML = t('Depth', '深さ', '深度') + ' <b>' + (d.depth != null ? d.depth + ' km' : '–') + '</b>';
    twQuakePopup.style.display = 'block';
    twQuakePopup.style.left = px + 'px';
    twQuakePopup.style.top  = py + 'px';
    scheduleRegionMapLabels();
}

map.getContainer().addEventListener('click', function(e) {
    if (e.target.closest('.leaflet-control')) return;
    if (e.target.closest('#station-popup')) return;
    if (e.target.closest('#tw-quake-popup')) return;
    dismissTwQuakePopup();

    const rect = map.getContainer().getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const z  = map.getZoom();

    // Check S-net stations first (they're below NIED z-index but we check by proximity)
    if (showJapan() && snetVisible && !liveStationsHidden && lastSnetStations.length) {
        const snetHitR = Math.max(5, Math.min(16, Math.round(z * 2 - 3))) / 2 + 4;
        let snetClosest = null, snetBest = Infinity;
        lastSnetStations.forEach(st => {
            const pt = map.latLngToContainerPoint(st._ll || [st.lat, st.lon]);
            const d  = Math.hypot(pt.x - mx, pt.y - my);
            if (d < snetHitR && d < snetBest) { snetBest = d; snetClosest = { st, pt }; }
        });
        if (snetClosest) {
            selectedStationCode = snetClosest.st.code;
            showStationPopup(snetClosest.st, snetClosest.pt.x, snetClosest.pt.y, 'snet');
            L.DomEvent.stopPropagation(e);
            return;
        }
    }

    if (showTaiwan() && lastTwStations.length && !liveStationsHidden) {
        const twHitR = Math.max(6, Math.min(20, Math.round(z * 2 - 2))) / 2 + 4;
        let twClosest = null, twBest = Infinity;
        lastTwStations.forEach(st => {
            const pt = map.latLngToContainerPoint(st._ll || [st.lat, st.lon]);
            const d  = Math.hypot(pt.x - mx, pt.y - my);
            if (d < twHitR && d < twBest) { twBest = d; twClosest = { st, pt }; }
        });
        if (twClosest) {
            selectedStationCode = twClosest.st.code;
            showStationPopup(twClosest.st, twClosest.pt.x, twClosest.pt.y, 'exptech');
            L.DomEvent.stopPropagation(e);
            return;
        }
    }

    if (!showJapan() || !lastStations.length || liveStationsHidden) { handleRegionMapClick(mx, my); return; }

    const hitR = Math.max(6, Math.min(20, Math.round(z * 2 - 2))) / 2 + 4;
    let closest = null, bestDist = Infinity;
    lastStations.forEach(st => {
        const pt = map.latLngToContainerPoint(st._ll || [st.lat, st.lon]);
        const d  = Math.hypot(pt.x - mx, pt.y - my);
        if (d < hitR && d < bestDist) { bestDist = d; closest = { st, pt }; }
    });

    if (closest) {
        selectedStationCode = closest.st.code;
        showStationPopup(closest.st, closest.pt.x, closest.pt.y, 'nied');
        L.DomEvent.stopPropagation(e);
    } else {
        handleRegionMapClick(mx, my);
    }
});

function getNiedActiveCoords() {
    return supportedNiedStations.length ? supportedNiedStations.map(st => [st.lat, st.lon]) : null;
}

function zoomToNiedStations() {
    if (!niedZoomCoords || niedZoomCoords.length === 0) return;
    if (niedZoomCoords.length === 1) {
        map.flyTo(niedZoomCoords[0], QUAKE_ZOOM, { animate: true, duration: 1 });
    } else {
        map.flyToBounds(L.latLngBounds(niedZoomCoords), { padding: [60, 60], animate: true, duration: 1, maxZoom: QUAKE_ZOOM });
    }
}

function zoomAfterClear() {
    const niedCoords = getNiedActiveCoords();
    if (niedCoords && niedCoords.length > 0 && !ryukyuStations && epicenterMarks.size === 0) {
        niedZoomActive = true;
        niedZoomCoords = niedCoords;
        zoomToNiedStations();
    } else if (!hasRyukyuActivity()) {
        map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true, duration: 1 });
    }
}

// Persistent code→station index behind lastStations, so ~3×/s diffs update in
// place instead of rebuilding the whole Map from the array on every message.
let _stationsByCode = new Map();

function updateStations(stations) {
    _stationsByCode = new Map(stations.map(s => [s.code, s]));
    _setStationData(stations);
}

function _setStationData(stations) {
    lastStations = stations;
    // Cache a LatLng per station: redraws run every frame during a pan, and
    // passing [lat, lon] arrays would allocate a fresh LatLng per dot per frame.
    for (const st of stations) {
        if (!st._ll) st._ll = L.latLng(st.lat, st.lon);
        // Calculate colours only when station data changes, not on every pan.
        st._surfaceColor = niedIntensityColor(st.raw, st.int);
        st._boreholeColor = niedIntensityColor(st.borehole_raw, st.borehole_int);
    }
    _zeroStations    = stations.filter(st => st.int === '0' || st.int == null);
    _activeStations = stations
        .filter(st => st.int !== '0' && st.int != null)
        .sort((a, b) => intRank(a.int) - intRank(b.int));
    _maxLiveStationRank = _activeStations.length
        ? intRank(_activeStations[_activeStations.length - 1].int) : -1;
    scheduleRedrawStations();
    if (selectedStationCode && stationPopup.style.display !== 'none') {
        const st = stations.find(s => s.code === selectedStationCode);
        if (st) {
            const pt = map.latLngToContainerPoint([st.lat, st.lon]);
            showStationPopup(st, pt.x, pt.y);
        }
    }
    let maxPga = null;
    stations.forEach(st => {
        if (st.pga != null && (maxPga == null || st.pga > maxPga)) maxPga = st.pga;
    });
    if (!replayActive) {
        _niedEverReceived = true;
        _niedLog.push({time: Date.now(), hasPga: maxPga !== null});
        _evalNiedWarning();
    }
    const pgaBox   = document.getElementById('obs-pga-box');
    const pgaLabel = document.getElementById('obs-pga-label');
    if (maxPga != null) {
        pgaBox.textContent      = formatPga(maxPga);
        pgaBox.style.background = maxPga >= 10 ? pgaColor(maxPga) : '#555';
        pgaBox.style.color      = maxPga >= 10 ? pgaTextColor(maxPga) : '#fff';
        pgaBox.style.display  = 'block';
        pgaLabel.style.display = 'block';
    } else {
        pgaBox.style.display   = 'none';
        pgaLabel.style.display = 'none';
    }
    refreshNiedSpatialState();
}

function refreshNiedSpatialState() {
    const result = niedSpatialFilter.evaluate(lastStations);
    supportedNiedStations = result.acceptedStations;
    liveNiedAreaIntensities = result.areaIntensities;
    liveNiedRegionIntensities = new Map(liveNiedAreaIntensities.map(area => [area.code, area.max_int]));
    renderRegionColors();
    let maxInt = null;
    for (const station of supportedNiedStations) {
        if (intRank(station.int) > intRank(maxInt)) maxInt = station.int;
    }
    // Zero means all available readings are quiet. An unsupported positive
    // reading is unknown, not proof of zero shaking; never leave an old peak.
    if (!maxInt && lastStations.length && lastStations.every(st => intRank(st.int) === 0)) maxInt = '0';
    const box = document.getElementById('obs-int-box');
    box.textContent = maxInt ?? '—';
    box.style.background = intColor(maxInt);
    box.style.color = intTextColor(maxInt);
    box.title = maxInt == null
        ? t('No spatially supported intensity of 1 or above', '周辺観測点で確認できる震度1以上の揺れなし', '沒有獲鄰近觀測站支持的震度1以上資料')
        : t('Current live maximum after checking nearby surface stations', '周辺の地表観測点で確認した現在の最大震度の目安', '經鄰近地表觀測站確認的目前最大震度估計');
    document.getElementById('obs-panel').classList.toggle('visible', showJapan() && (lastStations.length > 0 || liveStationsHidden));
    positionObsPanel();
    if (!showJapan()) return;
    const hadRyukyuStations = ryukyuStations;
    ryukyuStations = supportedNiedStations.some(st => isRyukyuCoord(st.lat, st.lon));
    if (ryukyuStations && !hadRyukyuStations && epicenterMarks.size === 0) {
        if (jmaSidebarActiveTs !== null) { clearJmaStations(); renderSidebar(lastQuakeData); }
        map.flyTo(RYUKYU_CENTER, RYUKYU_ZOOM, { animate: true, duration: 1 });
    } else if (!ryukyuStations && hadRyukyuStations && !hasRyukyuActivity()) {
        map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true, duration: 1 });
    }

    const hadNiedZoom = niedZoomActive;
    const niedCoords = getNiedActiveCoords();
    niedZoomActive = !!(niedCoords && niedCoords.length > 0);
    if (niedZoomActive) niedZoomCoords = niedCoords;

    if (niedZoomActive && !hadNiedZoom) {
        if (jmaSidebarActiveTs !== null) { clearJmaStations(); renderSidebar(lastQuakeData); }
    }
    if (niedZoomActive && !hadNiedZoom && epicenterMarks.size === 0 && !ryukyuStations) {
        zoomToNiedStations();
    } else if (!niedZoomActive && hadNiedZoom && epicenterMarks.size === 0 && !hasRyukyuActivity()) {
        niedZoomCoords = null;
        map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true, duration: 1 });
    }
}

function applyStationsDiff(changed, removed) {
    for (const code of (removed || [])) _stationsByCode.delete(code);
    for (const entry of (changed || [])) _stationsByCode.set(entry.code, entry);
    _setStationData([..._stationsByCode.values()]);
}

// P/S wave circles (computed client-side)
// Map keyed by event key → { lat, lon, depthKm, originTimeSec, pCircle, sCircle }
const waveMap = new Map();
let waveAnimFrame = null;

// Simplified depth-dependent velocity model; returns surface epicentral radius in km
function seismicRadiusKm(elapsedSec, depthKm, isS) {
    // Effective velocities include Pn head waves at typical EEW distances (100+ km).
    const vp = depthKm < 30 ? 6.5 : depthKm < 60 ? 7.0 : depthKm < 100 ? 7.5 : 8.0;
    const v  = isS ? vp / 1.73 : vp;
    const hypo = v * elapsedSec;
    return hypo > depthKm ? Math.sqrt(hypo * hypo - depthKm * depthKm) : 0;
}

function startWaveAnimation(key, lat, lon, depthKm, originTimeSec) {
    const existing = waveMap.get(key);
    if (existing) {
        // Same quake — update position/depth in case it refined
        existing.lat = lat; existing.lon = lon; existing.depthKm = depthKm;
        if (originTimeSec != null) existing.originTimeSec = originTimeSec;
        if (existing.pCircle) existing.pCircle.setLatLng([lat, lon]);
        if (existing.sCircle) existing.sCircle.setLatLng([lat, lon]);
        return;
    }
    waveMap.set(key, { lat, lon, depthKm, originTimeSec, pCircle: null, sCircle: null });
    if (!waveAnimFrame) animateWaves();
}

function clearWaveForKey(key) {
    const entry = waveMap.get(key);
    if (!entry) return;
    if (entry.pCircle) map.removeLayer(entry.pCircle);
    if (entry.sCircle) map.removeLayer(entry.sCircle);
    waveMap.delete(key);
    if (waveMap.size === 0 && waveAnimFrame) { cancelAnimationFrame(waveAnimFrame); waveAnimFrame = null; }
}

function clearWaveAnimation() {
    for (const entry of waveMap.values()) {
        if (entry.pCircle) { map.removeLayer(entry.pCircle); }
        if (entry.sCircle) { map.removeLayer(entry.sCircle); }
    }
    waveMap.clear();
    if (waveAnimFrame) { cancelAnimationFrame(waveAnimFrame); waveAnimFrame = null; }
}

function animateWaves() {
    if (waveMap.size === 0) { waveAnimFrame = null; return; }
    const now = (replayActive && replayClock != null) ? currentReplayClock() : Date.now() / 1000;
    let renderer = null;
    for (const [key, entry] of waveMap) {
        // Remove hidden-country circles and clear their handles so switching back
        // recreates them at the current wave radius.
        if ((key.startsWith('tw:') ? !showTaiwan() : !showJapan())) {
            if (entry.pCircle) { map.removeLayer(entry.pCircle); entry.pCircle = null; }
            if (entry.sCircle) { map.removeLayer(entry.sCircle); entry.sCircle = null; }
            continue;
        }
        const { lat, lon, depthKm, originTimeSec } = entry;
        const elapsed = now - originTimeSec;
        const pR = seismicRadiusKm(elapsed, depthKm, false) * 1000; // metres
        const sR = seismicRadiusKm(elapsed, depthKm, true)  * 1000;

        if (pR > 0) {
            if (!entry.pCircle) {
                entry.pCircle = L.circle([lat, lon], {
                    pane: 'wavesPane', radius: pR,
                    color: '#44aaff', weight: 2, fill: false, interactive: false
                }).addTo(map);
            } else {
                entry.pCircle.setLatLng([lat, lon]);
                entry.pCircle.setRadius(pR);
            }
            renderer = renderer || entry.pCircle._renderer;
        }
        if (sR > 0) {
            if (!entry.sCircle) {
                entry.sCircle = L.circle([lat, lon], {
                    pane: 'wavesPane', radius: sR,
                    color: '#ff6600', weight: 2,
                    fillColor: '#cc3300', fillOpacity: 0.25, interactive: false
                }).addTo(map);
            } else {
                entry.sCircle.setLatLng([lat, lon]);
                entry.sCircle.setRadius(sR);
            }
            renderer = renderer || entry.sCircle._renderer;
        }
    }
    if (renderer && (map._animatingZoom || mapIsMoving)) {
        // Resync Leaflet's vector renderer each frame during flyTo; otherwise its
        // cached transform double-shifts waves until moveend.
        renderer._update();
        renderer._updateTransform(renderer._center, renderer._zoom);
        for (const id in renderer._layers) {
            renderer._layers[id]._reset();
        }
    }
    waveAnimFrame = requestAnimationFrame(animateWaves);
}

// Epicentre markers
const EPICENTRE_HTML       = '<div style="font-size:24px;width:26px;height:26px;display:flex;align-items:center;justify-content:center;color:#fff;text-shadow:0 0 6px #000,0 0 2px #000;line-height:1">✕</div>';
const EPICENTRE_HTML_FLASH = '<div class="eew-epicentre-flash" style="font-size:24px;width:26px;height:26px;display:flex;align-items:center;justify-content:center;color:#fff;text-shadow:0 0 6px #000,0 0 2px #000;line-height:1">✕</div>';
const EPICENTRE_ICON       = ()      => L.divIcon({ html: EPICENTRE_HTML,       className: '', iconSize: [26, 26], iconAnchor: [13, 13] });
const EPICENTRE_ICON_FLASH = ()      => L.divIcon({ html: EPICENTRE_HTML_FLASH, className: '', iconSize: [26, 26], iconAnchor: [13, 13] });

function placeMarker(key, lat, lon, isPlum, isEew) {
    removeEpicenterMark(key);
    if (isPlum) {
        epicenterMarks.set(key, L.circle([lat, lon], {
            pane: 'epicenterPane',
            radius: 30000, color: '#ffffff', weight: 2,
            dashArray: '8 5', fill: false, interactive: false
        }).addTo(map));
    } else {
        const el = document.createElement('div');
        el.style.cssText = 'position:absolute;top:0;left:0;';
        el.innerHTML = isEew ? EPICENTRE_HTML_FLASH : EPICENTRE_HTML;
        if (key === '__tw_past__') {
            el.style.cursor = 'pointer';
            el.addEventListener('click', (e) => {
                const pt = map.latLngToContainerPoint([lat, lon]);
                showTwQuakePopup(pt.x, pt.y);
                e.stopPropagation();
            });
        }
        epicenterLayer.appendChild(el);
        const mark = { _isDomMark: true, el, lat, lon };
        positionEpicenterMark(mark);
        epicenterMarks.set(key, mark);
    }
    applyEpicenterVisibility(key);
}

// Taiwan keys are __tw_past__ and tw:*; other keys belong to Japan.
// Apply visibility after placement too, preventing hidden markers from flashing.
function isTwEpicenterKey(key) {
    return key === '__tw_past__' || key.startsWith('tw:');
}

function applyEpicenterVisibility(onlyKey) {
    const keys = onlyKey !== undefined ? [onlyKey] : [...epicenterMarks.keys()];
    for (const key of keys) {
        const mark = epicenterMarks.get(key);
        if (!mark) continue;
        const visible = isTwEpicenterKey(key) ? showTaiwan() : showJapan();
        if (mark._isDomMark) {
            mark.el.style.display = visible ? '' : 'none';
        } else {
            if (visible && !map.hasLayer(mark)) map.addLayer(mark);
            else if (!visible && map.hasLayer(mark)) map.removeLayer(mark);
        }
    }
}

function placeAllEpicenters() {
    for (const [key, data] of activeEews) {
        if (data.lat != null && data.lon != null) placeMarker(key, data.lat, data.lon, data.is_plum, true);
    }
    ryukyuEpicentre = [...activeEews.values()].some(d => d.lat != null && d.lon != null && isRyukyuCoord(d.lat, d.lon));
    const coords = [...activeEews.values()].filter(d => d.lat != null && d.lon != null).map(d => [d.lat, d.lon]);
    if (coords.length === 0) return;
    if (coords.length === 1) {
        const [lat, lon] = coords[0];
        if (isRyukyuCoord(lat, lon)) {
            map.flyTo([lat, lon], RYUKYU_ZOOM, { animate: true, duration: 1 });
        } else if (!hasRyukyuActivity()) {
            map.flyTo([lat, lon], QUAKE_ZOOM, { animate: true, duration: 1 });
        }
    } else {
        map.flyToBounds(L.latLngBounds(coords), { padding: [60, 60], animate: true, duration: 1, maxZoom: QUAKE_ZOOM });
    }
}

// Tsunami card
let activeTsunamiData = null;
let activeTsunamiObs  = null;
let lastTsunamiSoundFingerprint = null;

function tsunamiSoundFingerprint(data) {
    return JSON.stringify([
        data.report_time ?? null,
        data.quake_time ?? null,
        data.warning_level ?? null,
        data.region_codes || [],
        data.kind_codes || [],
        data.heights || [],
        data.height_conditions || [],
        data.height_over || [],
        data.conditions || [],
        data.arrival_times || [],
        data.obs_region_codes || [],
        data.obs_heights || [],
        data.obs_height_conditions || [],
        data.obs_height_over || [],
    ]);
}

// Offshore tsunami observation station regions
// JMA's offshore observation telegrams give a station name/code but no
// coordinates, so locations come from eng_codes.offshore_station_coords —
// some surveyed (GPS wave-gauge buoy positions), others geocoded estimates.
// Estimated ones are drawn as dashed circles with a disclaimer in their tooltip.
let offshoreObsCircles = [];

function clearOffshoreObsRegions() {
    offshoreObsCircles.forEach(c => map.removeLayer(c));
    offshoreObsCircles = [];
}

function drawOffshoreObsRegions(data) {
    clearOffshoreObsRegions();
    if (!showJapan()) return; // tsunami is JMA-only, out of scope for Taiwan
    const lats = data.obs_lats || [], lons = data.obs_lons || [], radii = data.obs_radii_km || [];
    const estimated = data.obs_loc_estimated || [];
    const namesEn = data.obs_station_names_en || [], namesJa = data.obs_station_names || [];
    for (let i = 0; i < lats.length; i++) {
        const lat = lats[i], lon = lons[i], radiusKm = radii[i];
        if (lat == null || lon == null || radiusKm == null) continue;
        const isEstimated = !!estimated[i];
        const circle = L.circle([lat, lon], {
            radius: radiusKm * 1000,
            color: '#81c995',
            weight: isEstimated ? 1.5 : 2,
            opacity: isEstimated ? 0.6 : 0.85,
            dashArray: isEstimated ? '6 5' : null,
            fill: true, fillColor: '#81c995', fillOpacity: isEstimated ? 0.05 : 0.1,
            interactive: true,
        }).addTo(map);
        const nameEn = namesEn[i] || '', nameJa = namesJa[i] || '';
        const disclaimer = isEstimated
            ? '<br><span style="color:#ffcc66">⚠ Estimated location — exact position unknown, area shown is a rough guess</span>'
            + '<br><span style="color:#ffcc66">⚠ 推定位置 — 正確な観測点位置は不明、表示範囲はおおよその目安</span>'
            : '';
        circle.bindTooltip(
            `<b>${nameEn}</b><br>${nameJa}${disclaimer}`,
            { direction: 'top', sticky: true }
        );
        offshoreObsCircles.push(circle);
    }
}

function tsunamiLevelColor(level) {
    if (level === 'Major Warning') return '#cc00ff';
    if (level === 'Warning')       return '#ff3300';
    if (level === 'Advisory')      return '#ffdd00';
    return '#4488ff';
}
function tsunamiLevelTextColor(level) {
    return (level === 'Advisory' || level === 'Slight sea level change') ? '#111' : '#fff';
}
// Keep kind codes in sync with TSUNAMI_KIND_LEVEL / TSUNAMI_LIFTED_KINDS
// in private/main.py. Both 52 and 53 mean major warning.
// Filter lifted codes (50/60/00) here too for older replay records.
const TSUNAMI_LIFTED_KINDS = new Set(['50', '60', '00']);
const TSUNAMI_KIND_TIER = { '53': 'major', '52': 'major', '51': 'warning', '62': 'advisory' };
function kindTier(code) {
    return TSUNAMI_KIND_TIER[code] || 'forecast'; // 71/72/73 若干の海面変動
}
function kindColor(code) {
    const t = kindTier(code);
    if (t === 'major')    return '#cc00ff';
    if (t === 'warning')  return '#ff3300';
    if (t === 'advisory') return '#ffdd00';
    return '#4488ff';
}
function kindTextColor(code) {
    const t = kindTier(code);
    return (t === 'advisory' || !code) ? '#111' : '#fff';
}
function kindLabelEn(code) {
    const t = kindTier(code);
    if (t === 'major')    return 'Major';
    if (t === 'warning')  return 'Warning';
    if (t === 'advisory') return 'Advisory';
    return 'Forecast';
}
function kindLabelJa(code) {
    const t = kindTier(code);
    if (t === 'major')    return '大津波';
    if (t === 'warning')  return '警報';
    if (t === 'advisory') return '注意報';
    return '予報';
}
function kindLabelZh(code) {
    const t = kindTier(code);
    if (t === 'major')    return '大海嘯';
    if (t === 'warning')  return '警報';
    if (t === 'advisory') return '注意報';
    return '預報';
}

let _lastTsunamiCardHtml = '';
let _lastWolfxTsunamiStale = null;

function getWolfxTsunamiSource() {
    return activeTsunamiData?.source === 'wolfx'
        ? activeTsunamiData
        : (activeTsunamiObs?.source === 'wolfx' ? activeTsunamiObs : null);
}

function isWolfxTsunamiStale(sourceData) {
    if (!sourceData) return false;
    const clock = replayActive && replayClock != null ? currentReplayClock() : Date.now() / 1000;
    return !sourceData.source_valid_until || clock >= sourceData.source_valid_until;
}

setInterval(() => {
    const sourceData = getWolfxTsunamiSource();
    if (!sourceData) return;
    if (isWolfxTsunamiStale(sourceData) !== _lastWolfxTsunamiStale) renderTsunamiCard();
}, 1000);

function renderTsunamiCard() {
    const panel = document.getElementById('tsunami-panel');
    if (!showJapan() || (!activeTsunamiData && !activeTsunamiObs)) {
        _lastTsunamiCardHtml = '';
        _lastWolfxTsunamiStale = null;
        panel.classList.remove('visible');
        positionTsunamiPanel();
        updateMapKey();
        return;
    }
    const d   = activeTsunamiData;
    const obs = activeTsunamiObs;
    let html = '<div class="tsun-card">';
    const sourceData = getWolfxTsunamiSource();
    const stale = isWolfxTsunamiStale(sourceData);
    _lastWolfxTsunamiStale = sourceData ? stale : null;
    if (sourceData && stale) {
        html += '<div class="tsun-time" role="status"><span class="en">Wolfx update unavailable. Last known report; check JMA for current warnings.</span><span class="ja">Wolfxの更新を確認できません。前回の情報です。最新の警報は気象庁で確認してください。</span><span class="zh">無法確認 Wolfx 更新。以下為上次資訊，請向日本氣象廳確認最新警報。</span></div>';
    }

    if (d) {
        const level = d.warning_level || '';
        const lc  = tsunamiLevelColor(level);
        const ltc = tsunamiLevelTextColor(level);
        const levelEn = {'Major Warning':'Major Tsunami Warning','Warning':'Tsunami Warning','Advisory':'Tsunami Advisory','Slight sea level change':'Slight Sea Level Change'}[level] || level;
        const levelJa = {'Major Warning':'大津波警報','Warning':'津波警報','Advisory':'津波注意報','Slight sea level change':'若干の海面変動'}[level] || level;
        const levelZh = {'Major Warning':'大海嘯警報','Warning':'海嘯警報','Advisory':'海嘯注意報','Slight sea level change':'海面輕微變化'}[level] || level;
        html += `<div class="tsun-header"><span class="tsun-level-badge" style="background:${lc};color:${ltc}"><span class="en">${levelEn}</span><span class="ja">${levelJa}</span><span class="zh">${levelZh}</span></span></div>`;
        html += `<div class="tsun-time">${formatJst(d.report_time)}</div>`;

        const KIND_PRIORITY = {'major':4,'warning':3,'advisory':2,'forecast':1};
        // Sort key: 巨大 (huge) > 高い (high) > numeric height > kind priority fallback
        function heightSortKey(h, hCond, code) {
            if (hCond === '巨大') return 100000;
            if (hCond === '高い') return 10000;
            if (h > 0) return h;
            return (KIND_PRIORITY[kindTier(code)] || 0) * 0.001;
        }
        // Display text for height: use condition label when no numeric value.
        // `over` marks JMA's "N m以上" form — the top forecast band (10m超) and
        // gauge-limited observations — so it must not render as a plain "Nm".
        function fmtHeight(h, hCond, over) {
            if (h > 0) return over
                ? `<span class="en">over ${h}m</span><span class="ja">${h}m超</span><span class="zh">超過${h}公尺</span>`
                : h + 'm';
            if (hCond === '巨大') return `<span class="en">Huge</span><span class="ja">巨大</span><span class="zh">巨大</span>`;
            if (hCond === '高い') return `<span class="en">High</span><span class="ja">高い</span><span class="zh">高</span>`;
            if (hCond === '微弱') return `<span class="en">Faint</span><span class="ja">微弱</span><span class="zh">微弱</span>`;
            if (hCond === '欠測') return `<span class="en">No Data</span><span class="ja">欠測</span><span class="zh">無資料</span>`;
            return '–';
        }
        // Compact "DD日HH:MM" JST formatting, matching JMA's own forecast displays
        function fmtCompactJst(unixSec) {
            const dt = new Date((unixSec + 9 * 3600) * 1000);
            const pad = n => String(n).padStart(2, '0');
            return `${pad(dt.getUTCDate())}日${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}`;
        }
        // Until height is known, show the estimated arrival time or arrival status.
        function fmtArrivalStatus(cond, arrivalTs) {
            if (cond === '津波到達中と推測') return `<span class="en">Tsunami presumed arriving</span><span class="ja">津波到達中と推測</span><span class="zh">推測海嘯已抵達</span>`;
            if (cond === '第１波の到達を確認') return `<span class="en">First wave confirmed</span><span class="ja">第１波の到達を確認</span><span class="zh">已確認第一波抵達</span>`;
            if (cond === '第１波識別不能') return `<span class="en">First wave unclear</span><span class="ja">第１波識別不能</span><span class="zh">無法辨識第一波</span>`;
            if (cond === '不明') return `<span class="en">Unknown</span><span class="ja">不明</span><span class="zh">不明</span>`;
            if (arrivalTs) {
                const t = fmtCompactJst(arrivalTs);
                return `<span class="en">Est. arrival ${t}</span><span class="ja">到達予想 ${t}</span><span class="zh">預估抵達 ${t}</span>`;
            }
            return '–';
        }

        if (d.regions_en && d.regions_en.length) {
            const rows = d.regions_en.map((en, i) => ({
                en, ja: (d.regions_jp || [])[i] || en,
                h: (d.heights || [])[i] ?? 0,
                hCond: (d.height_conditions || [])[i] || '',
                over: !!(d.height_over || [])[i],
                code: (d.kind_codes || [])[i] || '',
                fCond: (d.conditions || [])[i] || '',
                arrival: (d.arrival_times || [])[i] || null,
                regionCode: (d.region_codes || [])[i] || '',
            // stood-down coasts (replayed history)
            })).filter(r => !TSUNAMI_LIFTED_KINDS.has(r.code));
            rows.sort((a, b) => heightSortKey(b.h, b.hCond, b.code) - heightSortKey(a.h, a.hCond, a.code));
            html += `<div class="tsun-section-label"><span class="en">Forecast Regions</span><span class="ja">予報・警報地域</span><span class="zh">預報・警報地區</span></div><div class="tsun-list" data-tsun-list="forecast">`;
            rows.forEach(r => {
                const kc = kindColor(r.code), ktc = kindTextColor(r.code);
                // Before a max wave height/condition is reported, show the first-wave
                // arrival status (estimated arrival time, "presumed arriving", etc.)
                const heightCell = (r.h <= 0 && !r.hCond) ? fmtArrivalStatus(r.fCond, r.arrival) : fmtHeight(r.h, r.hCond, r.over);
                const clickable = tsunamiRegionCentroids[String(r.regionCode)] ? ' tsun-row-clickable' : '';
                // No Chinese region table exists; use the English fallback.
                html += `<div class="tsun-row${clickable}" data-tsun-code="${r.regionCode}"><span class="tsun-row-name"><span class="en">${r.en}</span><span class="ja">${r.ja}</span><span class="zh">${r.ja}</span></span><span class="tsun-row-height">${heightCell}</span><span class="tsun-row-kind" style="background:${kc};color:${ktc}"><span class="en">${kindLabelEn(r.code)}</span><span class="ja">${kindLabelJa(r.code)}</span><span class="zh">${kindLabelZh(r.code)}</span></span></div>`;
            });
            html += '</div>';
        }

        if (Array.isArray(d.obs_regions_en) && d.obs_regions_en.length) {
            const rows = d.obs_regions_en.map((en, i) => ({
                en, ja: (d.obs_regions_jp || [])[i] || en,
                h: (d.obs_heights || [])[i] ?? 0,
                hCond: (d.obs_height_conditions || [])[i] || '',
                over: !!(d.obs_height_over || [])[i],
                regionCode: (d.obs_region_codes || [])[i] || '',
            }));
            rows.sort((a, b) => heightSortKey(b.h, b.hCond, '') - heightSortKey(a.h, a.hCond, ''));
            html += `<div class="tsun-sep"></div><div class="tsun-section-label"><span class="en">Observations</span><span class="ja">観測</span><span class="zh">觀測</span></div><div class="tsun-list" data-tsun-list="obs">`;
            rows.forEach(r => {
                const clickable = tsunamiRegionCentroids[String(r.regionCode)] ? ' tsun-row-clickable' : '';
                html += `<div class="tsun-row${clickable}" data-tsun-code="${r.regionCode}"><span class="tsun-row-name"><span class="en">${r.en}</span><span class="ja">${r.ja}</span><span class="zh">${r.ja}</span></span><span class="tsun-row-height" style="color:#4fc3f7">${fmtHeight(r.h, r.hCond, r.over)}</span></div>`;
            });
            html += '</div>';
        }
    }

    if (obs && Array.isArray(obs.obs_station_names) && obs.obs_station_names.length) {
        const rows = obs.obs_station_names.map((nameJa, i) => ({
            nameJa, nameEn: (obs.obs_station_names_en || [])[i] || nameJa,
            h: (obs.obs_heights || [])[i] ?? 0,
            hCond: (obs.obs_height_conditions || [])[i] || '',
            over: !!(obs.obs_height_over || [])[i],
            estimated: !!(obs.obs_loc_estimated || [])[i],
        }));
        rows.sort((a, b) => heightSortKey(b.h, b.hCond, '') - heightSortKey(a.h, a.hCond, ''));
        if (d) html += '<div class="tsun-sep"></div>';
        html += `<div class="tsun-section-label"><span class="en">Offshore Obs.</span><span class="ja">沖合観測</span><span class="zh">近海觀測</span></div><div class="tsun-list" data-tsun-list="offshore">`;
        rows.forEach(r => {
            const estBadge = r.estimated
                ? '<span class="tsun-row-est-badge" title="Estimated location — exact station position unknown / 推定位置 — 観測点の正確な位置は不明 / 推估位置－確切觀測站位置不明">~</span>' : '';
            // Chinese uses the English name, falling back to Japanese when unavailable.
            html += `<div class="tsun-row"><span class="tsun-row-name"><span class="en">${r.nameEn}${estBadge}</span><span class="ja">${r.nameJa}${estBadge}</span><span class="zh">${r.nameJa}${estBadge}</span></span><span class="tsun-row-height" style="color:#81c995">${fmtHeight(r.h, r.hCond, r.over)}</span></div>`;
        });
        html += '</div>';
    }

    html += '</div>';
    if (html === _lastTsunamiCardHtml && panel.classList.contains('visible')) return;
    const savedScroll = new Map(
        [...panel.querySelectorAll('.tsun-list[data-tsun-list]')].map(el => [el.dataset.tsunList, el.scrollTop])
    );
    _lastTsunamiCardHtml = html;
    panel.innerHTML = html;
    panel.classList.add('visible');
    for (const el of panel.querySelectorAll('.tsun-list[data-tsun-list]')) {
        const top = savedScroll.get(el.dataset.tsunList);
        if (top) el.scrollTop = top;
    }
    setLanguage(currentLanguage);
    positionTsunamiPanel();
    updateMapKey();
}

const MOBILE_PANEL_GAP = 8;

// Mobile summary cards share a row, so following panels must clear both unless
// they fit horizontally to the left of #obs-panel.
function summaryPanelsBottom() {
    const eew = document.getElementById('eew-panel');
    const obs = document.getElementById('obs-panel');
    return Math.max(eew.getBoundingClientRect().bottom,
        obs.classList.contains('visible') ? obs.getBoundingClientRect().bottom : 0);
}

function panelTopBelowSummary(panelEl) {
    const eew = document.getElementById('eew-panel');
    const eewBottom = eew.getBoundingClientRect().bottom;
    if (!window.matchMedia('(max-width: 750px)').matches) return summaryPanelsBottom();
    const obs = document.getElementById('obs-panel');
    if (!obs.classList.contains('visible')) return eewBottom;
    const obsRect = obs.getBoundingClientRect();
    if (!panelEl) return Math.max(eewBottom, obsRect.bottom);
    if (panelEl.getBoundingClientRect().right + MOBILE_PANEL_GAP <= obsRect.left) return eewBottom;
    return Math.max(eewBottom, obsRect.bottom);
}

function positionTsunamiPanel() {
    positionRegionsPanel();
    const panel = document.getElementById('tsunami-panel');
    if (panel.classList.contains('visible')) {
        panel.style.left = '10px';
        const mobile = window.matchMedia('(max-width: 750px)').matches;
        const anchor = mobile ? document.getElementById('regions-entry') : document.getElementById('regions-panel');
        const summaryBottom = panelTopBelowSummary(panel);
        const anchorBottom = !anchor.hidden ? anchor.getBoundingClientRect().bottom : 0;
        const bottom = Math.max(summaryBottom, anchorBottom);
        panel.style.top = (bottom + 6) + 'px';
    }
    positionMapKey();
    positionRegionPopup();
    scheduleRegionMapLabels();
}

function positionRegionsPanel() {
    const panel = document.getElementById('regions-panel');
    const entry = document.getElementById('regions-entry');
    if (window.matchMedia('(max-width: 750px)').matches) {
        if (!entry.hidden) entry.style.top = (panelTopBelowSummary(entry) + 6) + 'px';
        panel.style.top = '';
        panel.style.maxHeight = '';
        return;
    }
    if (panel.hidden) return;
    const top = summaryPanelsBottom() + 6;
    const tsunami = document.getElementById('tsunami-panel');
    const tsunamiHeight = tsunami.classList.contains('visible') ? tsunami.offsetHeight + 6 : 0;
    const bottomReserve = window.innerWidth <= 750 ? 90 : 50;
    const key = document.getElementById('map-key');
    const bottom = key.classList.contains('visible')
        ? Math.min(window.innerHeight - bottomReserve, key.getBoundingClientRect().bottom - 80)
        : window.innerHeight - bottomReserve;
    panel.style.top = top + 'px';
    panel.style.maxHeight = Math.max(36, Math.min(240, bottom - top - tsunamiHeight - 12)) + 'px';
}

function positionMapKey() {
    const key = document.getElementById('map-key');
    if (!key.classList.contains('visible')) return;
    const bottom = Math.max(...['eew-panel', 'obs-panel', window.innerWidth <= 750 ? 'regions-entry' : 'regions-panel', 'tsunami-panel']
        .map(id => document.getElementById(id)).filter(element => element.getClientRects().length)
        .map(element => element.getBoundingClientRect().bottom));
    const available = key.getBoundingClientRect().bottom - bottom - 8;
    key.style.visibility = window.innerWidth <= 750 && available < 40 ? 'hidden' : '';
    key.style.maxHeight = Math.max(40, available) + 'px';
}

function updateMobilePanelOffsets() {
    const root = document.documentElement;
    if (window.innerWidth > 750) {
        root.style.removeProperty('--mobile-footer-offset');
        root.style.removeProperty('--mobile-map-bottom');
        document.body.classList.remove('mobile-sheet-open');
        positionMapKey();
        return;
    }
    const footerHeight = Math.ceil(document.getElementById('bottom-bar').getBoundingClientRect().height);
    root.style.setProperty('--mobile-footer-offset', footerHeight + 'px');
    const sheets = ['quake-sidebar', 'regions-panel'].map(id => document.getElementById(id))
        .filter(element => element.getClientRects().length);
    document.body.classList.toggle('mobile-sheet-open', sheets.length > 0);
    const replay = document.getElementById('timeline-panel');
    const overlays = [...sheets];
    if (!sheets.length && replay.classList.contains('visible')) overlays.push(replay);
    const bottom = Math.max(footerHeight, ...overlays.map(element =>
        Math.ceil(window.innerHeight - element.getBoundingClientRect().top + 8)));
    root.style.setProperty('--mobile-map-bottom', bottom + 'px');
    positionMapKey();
    positionRegionPopup();
    scheduleRegionMapLabels();
}

// EEW panel
function buildEewCard(data) {
    const isPlum     = !!data.is_plum;
    const isFlash    = !isPlum && !!data.is_flash;
    const isWarning  = data.warning;
    const typeEnText = isPlum ? 'EEW (PLUM Method)' : isFlash ? 'EEW (Flash Report)' : (isWarning ? 'EEW (Warning)' : 'EEW (Forecast)');
    const typeJaText = isPlum ? '緊急地震速報（PLUM法）' : isFlash ? '緊急地震速報（速報）' : (isWarning ? '緊急地震速報（警報）' : '緊急地震速報（予報）');
    const typeZhText = isPlum ? '緊急地震速報（PLUM法）' : isFlash ? '緊急地震速報（速報）' : (isWarning ? '緊急地震速報（警報）' : '緊急地震速報（預報）');
    const reportNo   = data.report_num || '–';
    const maxInt     = (isPlum || isFlash) ? '?' : (data.max_int != null ? String(data.max_int) : '–');
    const locEn      = (data.epi_location_en && data.epi_location_en.length ? data.epi_location_en[0] : '–');
    const locJa      = (data.epi_location_jp && data.epi_location_jp.length ? data.epi_location_jp[0] : '–');
    const mag        = isPlum ? '–' : (data.magnitude != null ? data.magnitude : '–');
    const depth      = isPlum ? '–' : (data.depth != null ? data.depth : '–');
    const quakeTime  = (data.origin_time ?? data.quake_time) ? formatJst(data.origin_time ?? data.quake_time) : '–';
    // Hide LgInt for PLUM/flash reports, which lack a computed forecast.
    const lpgm       = (isPlum || isFlash) ? null : lpgmClass(data.max_lpgm);
    const finalEn    = data.last_report ? '  [Final]' : '';
    const finalJa    = data.last_report ? '  [最終]' : '';
    const finalZh    = data.last_report ? '  [最終]' : '';
    const div = document.createElement('div');
    div.className = 'eew-card';
    div.innerHTML =
        `<div class="eew-type"><span class="en">${typeEnText}  #${reportNo}${finalEn}</span><span class="ja">${typeJaText}  第${reportNo}報${finalJa}</span><span class="zh">${typeZhText}  第${reportNo}報${finalZh}</span></div>` +
        `<div class="eew-int-box" style="background:${(isPlum || isFlash) ? '#555' : intColor(maxInt)};color:${(isPlum || isFlash) ? '#aaa' : intTextColor(maxInt)}">${maxInt}</div>` +
        (lpgm ? `<div class="eew-lpgm-box" style="background:${lpgmColor(lpgm)};color:${lpgmTextColor(lpgm)}">` +
                    `<span class="eew-lpgm-label">` +
                        `<span class="en">Est. max long-period<br>ground motion class</span>` +
                        `<span class="ja">推定 最大長周期<br>地震動階級</span>` +
                        `<span class="zh">預估 最大長週期<br>地震動階級</span>` +
                    `</span>` +
                    `<span class="eew-lpgm-val">${lpgm}</span>` +
                `</div>` : '') +
        `<div class="eew-location"><span class="en">${locEn}</span><span class="ja">${locJa}</span><span class="zh">${locJa}</span></div>` +
        `<div class="eew-detail">M ${mag}  <span class="en">Depth</span><span class="ja">深さ</span><span class="zh">深度</span> ${depth} km</div>` +
        (isPlum ? `<div class="eew-detail" style="color:#aaa;font-style:italic"><span class="en">Hypothetical source – no detailed info</span><span class="ja">仮定震源要素</span><span class="zh">假定震源要素</span></div>` : '') +
        (isFlash ? `<div class="eew-detail" style="color:#aaa;font-style:italic"><span class="en">Intensity forecast not yet available</span><span class="ja">震度予測未計算</span><span class="zh">震度預測尚未計算</span></div>` : '') +
        `<div class="eew-region-status">` +
            (hasRegionalForecast(data)
                ? '<span class="en">Regional forecasts available</span><span class="ja">地域別の予測震度あり</span><span class="zh">有區域震度預估</span>'
                : '<span class="en">Regional forecast unavailable</span><span class="ja">地域別の予測震度なし</span><span class="zh">尚無區域震度預估</span>') +
        `</div>` +
        `<div class="eew-time">${quakeTime}</div>`;
    return div;
}

// ExpTech's 0–9 index maps to JMA classes: 0–4, 5−, 5+, 6−, 6+, 7.
const TW_MAX_INT_LABELS = ['0','1','2','3','4','5-','5+','6-','6+','7'];
function twMaxIntLabel(n) {
    return (n != null && TW_MAX_INT_LABELS[n] != null) ? TW_MAX_INT_LABELS[n] : null;
}

// Taiwan is UTC+8 (not JST's +9) — eq.time from ExpTech is epoch milliseconds,
// unlike JMA's unix-seconds convention, so this can't reuse formatJst() as-is.
function formatCwaTime(epochMs) {
    const d = new Date(epochMs + 8 * 3600 * 1000);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}/${pad(d.getUTCMonth()+1)}/${pad(d.getUTCDate())} ` +
           `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} CST`;
}

function buildTwEewCard(data) {
    const eq = data.eq || {};
    const isCwa = data.author === 'cwa';
    const maxLabel = twMaxIntLabel(eq.max);
    const div = document.createElement('div');
    div.className = 'eew-card';
    div.innerHTML =
        `<div class="eew-type"><span class="en">Taiwan EEW</span><span class="ja">台湾EEW</span><span class="zh">台灣地震速報</span>  #${data.serial ?? '–'}` +
            (isCwa ? ` <span class="quake-source quake-source-cwa" style="font-size:0.85em">CWA</span>` : '') +
        `</div>` +
        `<div class="eew-int-box" style="background:${maxLabel ? intColor(maxLabel) : '#555'};color:${maxLabel ? intTextColor(maxLabel) : '#aaa'}">${maxLabel ?? '?'}</div>` +
        `<div class="eew-location">${eq.loc || '–'}</div>` +
        `<div class="eew-detail">M ${eq.mag ?? '–'}  <span class="en">Depth</span><span class="ja">深さ</span><span class="zh">深度</span> ${eq.depth ?? '–'} km</div>` +
        `<div class="eew-time">${eq.time != null ? formatCwaTime(eq.time) : '–'}</div>`;
    return div;
}

// Taiwan EEW coordinates are nested under eq, unlike the flat JMA payload.
function placeAllTwEewEpicenters() {
    for (const [key, data] of activeTwEews) {
        const eq = data.eq || {};
        if (eq.lat != null && eq.lon != null) placeMarker('tw:' + key, eq.lat, eq.lon, false, true);
    }
}

function clearTwEewDisplay(key) {
    if (key !== undefined) {
        activeTwEews.delete(key);
        removeEpicenterMark('tw:' + key);
        clearWaveForKey('tw:' + key);
    } else {
        for (const k of activeTwEews.keys()) {
            removeEpicenterMark('tw:' + k);
            clearWaveForKey('tw:' + k);
        }
        activeTwEews.clear();
    }
    renderEewPanels();
}

function renderEewPanels() {
    refreshEewRegionColors();
    const container = document.getElementById('eew-cards');
    container.innerHTML = '';
    const jpEews   = showJapan()  ? activeEews   : new Map();
    const twEews   = showTaiwan() ? activeTwEews : new Map();
    // CWA reports use markers, region colours and sidebar entries; this panel
    // is reserved for live EEW.
    if (jpEews.size === 0 && twEews.size === 0) {
        document.getElementById('no-eew-msg').style.display = '';
        setLanguage(currentLanguage);
        positionObsPanel();
        return;
    }
    document.getElementById('no-eew-msg').style.display = 'none';
    let first = true;
    for (const data of jpEews.values()) {
        if (!first) {
            const sep = document.createElement('div');
            sep.className = 'eew-card-sep';
            container.appendChild(sep);
        }
        container.appendChild(buildEewCard(data));
        first = false;
    }
    for (const data of twEews.values()) {
        if (!first) {
            const sep = document.createElement('div');
            sep.className = 'eew-card-sep';
            container.appendChild(sep);
        }
        container.appendChild(buildTwEewCard(data));
        first = false;
    }
    setLanguage(currentLanguage);
    positionObsPanel();
}

function positionObsPanel() {
    const eewEl = document.getElementById('eew-panel');
    const obsEl = document.getElementById('obs-panel');
    const rect  = eewEl.getBoundingClientRect();
    const mobile = window.matchMedia('(max-width: 750px)').matches;
    obsEl.style.top = (mobile ? rect.top : rect.bottom + 6) + 'px';
    obsEl.style.left = mobile ? '' : '10px';
    positionTsunamiPanel();
}

function formatJst(unixSec) {
    const d = new Date((unixSec + 9 * 3600) * 1000);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}/${pad(d.getUTCMonth()+1)}/${pad(d.getUTCDate())} ` +
           `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} JST`;
}

// Language toggle
let currentLanguage = 'en';
let lastQuakeData = [];
let lastTwHistoryData = []; // Taiwan/CWA equivalent of lastQuakeData, fed by tw_history
const wsQuakeBuffer = new Map(); // quake_time (unix seconds) → ws entry

// Translate JS strings; CSS language rules handle the static language spans.
function t(en, ja, zh) {
    return currentLanguage === 'ja' ? ja : currentLanguage === 'zh' ? zh : en;
}

function setLanguage(lang) {
    currentLanguage = lang;
    updateQuakeSoundSettingsUI();
    document.documentElement.lang = lang;
    document.getElementById('language-btn').textContent = lang.toUpperCase() + ' ▾';
    for (const button of document.querySelectorAll('[data-language]')) {
        button.setAttribute('aria-pressed', String(button.dataset.language === lang));
    }
    const boreholeRow = document.getElementById('sp-borehole-row');
    if (boreholeRow) boreholeRow.title = t(
        'Underground station. Colours are for illustration only and should not be compared directly with surface stations, as underground observation conditions differ.',
        '地中観測点。色はあくまで参考表示です。地中と地表では観測条件が異なるため、地表の観測点の色と直接比較しないでください。',
        '井下觀測站。顏色僅供示意。由於地下與地表的觀測條件不同，請勿直接與地表觀測站的顏色比較。'
    );
    const mapKey = document.getElementById('map-key');
    if (mapKey) mapKey.title = t('Map key', '凡例', '圖例');
    renderSidebar(lastQuakeData);
    // Follow the UI language unless notifications have an explicit override.
    // Chinese falls back to English because notification content is EN/JA only.
    if (!localStorage.getItem(NOTIF_LANG_KEY)) {
        const notifLang = lang === 'zh' ? 'en' : lang;
        updateNotifLanguageUI(notifLang);
        if (window.OneSignal) window.OneSignal.User.setLanguage(notifLang);
    }
    updateMapKey();
    renderRegionPanel();
}

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('tog-live-regions').checked = liveRegionColouring;
    setLanguage(window.__WEBQUAKE_LANG === 'ja' ? 'ja' : window.__WEBQUAKE_LANG === 'zh' ? 'zh' : 'en');
    updateDataSourceFilterUI();
    updateSidebarFilterUI();
    reapplyDataSourceFilter();
    loadTimelineMarkersAndGaps();
    // Periodic fallback; displayData refreshes immediately for new events.
    if (!_timelineRefreshTimer) _timelineRefreshTimer = setInterval(loadTimelineMarkersAndGaps, 300000);
    const panelResize = new ResizeObserver(positionObsPanel);
    for (const id of ['eew-panel', 'obs-panel', 'regions-entry', 'regions-panel', 'tsunami-panel']) panelResize.observe(document.getElementById(id));
    window.addEventListener('resize', positionObsPanel);
    const mobileOverlayResize = new ResizeObserver(() => requestAnimationFrame(updateMobilePanelOffsets));
    for (const id of ['bottom-bar', 'timeline-panel', 'quake-sidebar', 'regions-panel']) mobileOverlayResize.observe(document.getElementById(id));
    window.addEventListener('resize', updateMobilePanelOffsets);
    updateMobilePanelOffsets();
    const labelResize = new ResizeObserver(scheduleRegionMapLabels);
    for (const element of document.querySelectorAll('#settings-popup,#timeline-panel,#station-popup,#tw-quake-popup,#region-popup,.leaflet-control')) labelResize.observe(element);
    document.getElementById('quake-sidebar').addEventListener('transitionend', scheduleRegionMapLabels);
});

// WebSocket
let lastMessageTime = Date.now();
let connectionAttempts = 0;
let reconnectTimer = null;

function updateConnectionStatus(text, bg) {
    const el = document.getElementById('connection-status');
    el.title = text;
    el.textContent = text;
    el.style.background = bg;
    el.style.color = bg === '#8f8' ? '#000' : '#fff';
}

function monitorConnection() {
    const age = Date.now() - lastMessageTime;
    if (age < 1500) {
        updateConnectionStatus(t('Connected', '接続中', '已連線'), '#8f8');
    } else if (age < 5000) {
        updateConnectionStatus(t('Unstable', '不安定', '不穩定'), '#ff8');
    } else {
        updateConnectionStatus(t('Disconnected', '切断', '已斷線'), '#f44');
    }
}
setInterval(monitorConnection, 1000);

function createWebSocket() {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    updateConnectionStatus(t('Connecting…', '接続しています…', '連線中…'), '#555');

    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${proto}://${location.host}/ws`);

    const pingInterval = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send('!ping');
    }, 6000);

    socket.addEventListener('open', () => {
        lastMessageTime = Date.now();
        connectionAttempts = 0;
        updateConnectionStatus(t('Connected', '接続中', '已連線'), '#8f8');
    });

    socket.addEventListener('error', e => console.error('WS error', e));

    socket.addEventListener('close', () => {
        clearInterval(pingInterval);
        connectionAttempts++;
        const delay = Math.min(1000 * connectionAttempts, 30000);
        updateConnectionStatus(t(`Reconnecting… (${connectionAttempts})`, `再接続しています… (${connectionAttempts})`, `重新連線中…（${connectionAttempts}）`), '#f80');
        reconnectTimer = setTimeout(createWebSocket, delay);
    });

    socket.addEventListener('message', e => {
        lastMessageTime = Date.now();
        let data;
        try { data = JSON.parse(e.data); } catch { return; }
        // Update live mirrors before replay diverts messages away from displayData.
        if (data.type === 'nied_stations') {
            liveStationCache.clear();
            data.stations.forEach(s => liveStationCache.set(s.code, s));
        } else if (data.type === 'nied_stations_diff') {
            (data.removed || []).forEach(code => liveStationCache.delete(code));
            (data.stations || []).forEach(s => liveStationCache.set(s.code, s));
        } else if (data.type === 'snet_stations') {
            liveSnetCache.clear();
            data.stations.forEach(s => liveSnetCache.set(s.code, s));
        } else if (data.type === 'snet_stations_diff') {
            (data.removed || []).forEach(code => liveSnetCache.delete(code));
            (data.stations || []).forEach(s => liveSnetCache.set(s.code, s));
        } else if (data.type === 'exptech_stations') {
            liveTwStationCache.clear();
            data.stations.forEach(s => liveTwStationCache.set(s.code, s));
        } else if (data.type === 'exptech_stations_diff') {
            (data.removed || []).forEach(code => liveTwStationCache.delete(code));
            (data.stations || []).forEach(s => liveTwStationCache.set(s.code, s));
        } else if (data.type === 'jma_history') {
            liveQuakeHistory = data.quakes;
        } else if (data.type === 'tw_history') {
            liveTwQuakeHistory = data.quakes;
        } else if (data.type === 'earthquake' && data.last_report !== undefined) {
            const key = eewEventKey(data);
            liveEewCache.set(key, liveEewCache.get(key)?.warning ? {...data, warning: true} : data);
        } else if (data.type === 'eew_clear') {
            if (data.key === undefined) liveEewCache.clear();
            else liveEewCache.delete(data.key);
        }
        if (replayActive) {
            replayLiveBuffer.push(data);
            if (replayLiveBuffer.length > 1000) replayLiveBuffer.shift();
            if (!lockTimelineOnReplay && REPLAY_DISMISS_TYPES.has(data.type) && !data.source_refresh_only) exitReplay();
            return;
        }
        displayData(data);
    });
}

createWebSocket();

// Earthquake history sidebar
const mobileHistoryLayout = window.matchMedia('(max-width: 750px)');
let quakeSidebarCollapsed = mobileHistoryLayout.matches;
updateQuakeSidebarState();

function updateQuakeSidebarState() {
    document.getElementById('history-btn').setAttribute('aria-expanded', String(!quakeSidebarCollapsed));
    const sb  = document.getElementById('quake-sidebar');
    const btn = document.getElementById('quake-sidebar-toggle');
    if (quakeSidebarCollapsed && sb.contains(document.activeElement)) document.getElementById('history-btn').focus();
    sb.inert = quakeSidebarCollapsed;
    sb.classList.toggle('collapsed', quakeSidebarCollapsed);
    btn.classList.toggle('sidebar-collapsed', quakeSidebarCollapsed);
    btn.textContent = quakeSidebarCollapsed ? '◀' : '▶';
    const leafletRight = document.querySelector('.leaflet-bottom.leaflet-right');
    if (leafletRight) leafletRight.style.right = quakeSidebarCollapsed || mobileHistoryLayout.matches ? '0' : '262px';
}

function toggleQuakeSidebar() {
    closeBarMenus();
    if (mobileHistoryLayout.matches && quakeSidebarCollapsed && mobileRegionsOpen) setRegionSheetOpen(false);
    quakeSidebarCollapsed = !quakeSidebarCollapsed;
    if (!quakeSidebarCollapsed && mobileHistoryLayout.matches) setHistoryExpanded(false);
    updateQuakeSidebarState();
    if (!quakeSidebarCollapsed && mobileHistoryLayout.matches) document.getElementById('history-expand-btn').focus();
    updateMobilePanelOffsets();
    positionRegionPopup();
    scheduleRegionMapLabels();
}

function setHistoryExpanded(expanded) {
    document.getElementById('quake-sidebar').classList.toggle('history-expanded', expanded);
    const button = document.getElementById('history-expand-btn');
    button.setAttribute('aria-expanded', String(expanded));
    button.querySelector('.history-expand-label').hidden = expanded;
    button.querySelector('.history-shrink-label').hidden = !expanded;
}

function toggleHistoryExpanded() {
    const sidebar = document.getElementById('quake-sidebar');
    setHistoryExpanded(!sidebar.classList.contains('history-expanded'));
}

mobileHistoryLayout.addEventListener('change', () => {
    closeBarMenus();
    mobileRegionsOpen = false;
    updateRegionPanelState();
    positionObsPanel();
    if (mobileHistoryLayout.matches) quakeSidebarCollapsed = true;
    setHistoryExpanded(false);
    updateQuakeSidebarState();
    positionRegionPopup();
    scheduleRegionMapLabels();
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && mobileHistoryLayout.matches && mobileRegionsOpen) {
        event.preventDefault();
        setRegionSheetOpen(false);
    }
    if (event.key === 'Escape' && !event.defaultPrevented && mobileHistoryLayout.matches && !quakeSidebarCollapsed) {
        event.preventDefault();
        toggleQuakeSidebar();
    }
});

// Capture outside clicks before Leaflet or other controls stop propagation.
document.addEventListener('click', event => {
    if (!mobileHistoryLayout.matches) return;
    if (mobileRegionsOpen && !event.target.closest('#regions-panel, #regions-entry')) {
        setRegionSheetOpen(false);
    }
    if (!quakeSidebarCollapsed && !event.target.closest('#quake-sidebar, #history-btn')) {
        toggleQuakeSidebar();
    }
}, true);

// Collapses the quake history sidebar after a map/replay action on mobile,
// where it overlays the map and would otherwise block the view.
function collapseSidebarOnMobile() {
    if (mobileHistoryLayout.matches && !quakeSidebarCollapsed) toggleQuakeSidebar();
}

function parseQuakeDepth(cod) {
    const m = (cod || '').match(/([+-]\d+)\/$/);
    return m ? Math.round(Math.abs(parseInt(m[1])) / 1000) : null;
}

// Normalise key report fields so live and JMA history updates can be compared.
function quakeSoundFingerprint({ at, quakeTimeSec, intensity, mag, depth, loc }) {
    const tsMin = at != null ? Math.round(new Date(at).getTime() / 60000)
                : (quakeTimeSec != null ? Math.round(quakeTimeSec / 60) : null);
    const magNum = (mag != null && mag !== '') ? Number(mag).toFixed(1) : null;
    const depthNum = depth != null ? Math.round(depth) : null;
    return [tsMin, intensity || null, magNum, depthNum, loc || null].join('|');
}

// Prefer an exact quake ID, then a time match within 90s to account for
// minute-truncated JMA history timestamps.
function resolveQuakeSoundKey(candidateKey, tsSeconds) {
    if (candidateKey != null && quakeInfoSoundState.has(candidateKey)) return candidateKey;
    if (tsSeconds != null) {
        for (const [k, v] of quakeInfoSoundState) {
            if (v.ts != null && Math.abs(v.ts - tsSeconds) < 90) return k;
        }
    }
    return candidateKey;
}

function formatQuakeTime(isoStr) {
    const d = new Date(new Date(isoStr).getTime() + 9 * 3600 * 1000);
    const y = d.getUTCFullYear();
    const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dy = String(d.getUTCDate()).padStart(2, '0');
    const h  = String(d.getUTCHours()).padStart(2, '0');
    const mi = String(d.getUTCMinutes()).padStart(2, '0');
    return `${y}/${mo}/${dy} ${h}:${mi}`;
}

function addWsQuakeToSidebar(data) {
    const key = data.event_id || data.quake_time;
    if (!key) return;
    const existing = wsQuakeBuffer.get(key) || {};
    wsQuakeBuffer.set(key, {
        event_id:   data.event_id  ?? existing.event_id  ?? null,
        quake_time: data.quake_time ?? existing.quake_time ?? null,
        max_int:    data.max_int    ?? existing.max_int    ?? '0',
        magnitude:  data.magnitude  ?? existing.magnitude  ?? null,
        depth:      data.depth      ?? existing.depth      ?? null,
        is_volcanic: data.is_volcanic ?? existing.is_volcanic ?? false,
        loc_en:     (data.epi_location_en && data.epi_location_en[0]) || existing.loc_en || null,
        loc_jp:     (data.epi_location_jp && data.epi_location_jp[0]) || existing.loc_jp || null,
        matched_tw: data.matched_tw ?? existing.matched_tw ?? null,
    });
    renderSidebar(lastQuakeData);
}

// Closes any open multi-source JMA popover when the user clicks elsewhere.
if (!window._jmaPopoverDocListenerAdded) {
    window._jmaPopoverDocListenerAdded = true;
    document.addEventListener('click', e => {
        if (e.target.closest('.quake-jma-multi') || e.target.closest('.quake-jma-popover')) return;
        document.querySelectorAll('.quake-jma-popover').forEach(p => p.classList.add('hidden'));
    });
}

function formatCttTime(ctt) {
    if (!ctt || ctt.length < 12) return '';
    return `${ctt.slice(8, 10)}:${ctt.slice(10, 12)}`;
}

// JMA has no Chinese site - zh mode reuses the Japanese page (useJp), same as
// it reuses the Japanese place name below rather than showing an English one.
function jmaDetailUrl(ctt, useJp) {
    return `https://www.data.jma.go.jp/multi/quake/quake_detail.html?eventID=${ctt}&lang=${useJp ? 'jp' : 'en'}`;
}

// Normalise both sources while retaining field provenance for merged reports.
function normalizeJmaCandidate(q, useJp) {
    return {
        kind: 'jma', ctt: q.ctt,
        intensity: (q.maxi && q.maxi !== '0') ? q.maxi : null,
        depth: parseQuakeDepth(q.cod),
        mag: q.mag ?? null,
        is_volcanic: !!q.is_volcanic,
        // Use native Japanese place names in Chinese; no Chinese code table exists.
        loc: (useJp ? q.anm : (q.en_anm || '').replace(/ Prefecture/gi, '').replace(/ Pref\./gi, '')) || q.anm || null,
        at: q.at,
        lat: null, lon: null,
        url: jmaDetailUrl(q.ctt, useJp),
    };
}
function normalizeWsCandidate(ws) {
    return {
        kind: 'ws', ctt: null,
        intensity: (ws.max_int && ws.max_int !== '0') ? ws.max_int : null,
        depth: ws.depth ?? null,
        mag: ws.magnitude ?? null,
        is_volcanic: !!ws.is_volcanic,
        loc: (currentLanguage !== 'en' ? ws.loc_jp : ws.loc_en) || null,
        at: ws.quake_time ? new Date(ws.quake_time * 1000).toISOString() : null,
        lat: ws.lat ?? null, lon: ws.lon ?? null,
        url: null,
    };
}
function pickField(priorityList, key) {
    for (const c of priorityList) {
        if (c[key] != null) return { value: c[key], source: c };
    }
    return { value: null, source: null };
}

function renderSidebar(quakes) {
    const list = document.getElementById('quake-sidebar-list');
    list.innerHTML = '';

    const unknownTip  = t('Detailed info not released (yet) by JMA.', 'JMAがまだ詳細情報を公表していません。', '氣象廳（JMA）尚未公布詳細資訊。');
    const wqTip       = t('Official report originated from WebQuake as info was received before JMA data.', '公式情報。JMAデータより先に情報を受信したWebQuakeが発信した速報です。', '官方資訊。因WebQuake先於JMA資料收到消息而發出的速報。');
    const wqjmaTip    = t('JMA report combined with WebQuake data, as JMA report is preliminary.', 'JMAの速報とWebQuakeのデータを統合した情報です。JMAの情報が速報のため、欠損フィールドはWebQuakeで補完されています。', 'JMA速報與WebQuake資料整合而成的資訊。因JMA資訊為初步速報，缺漏欄位由WebQuake補足。');
    const fieldLabels = {
        intensity: t('Max intensity', '最大震度', '最大震度'),
        depth:     t('Depth', '深さ', '深度'),
        mag:       t('Magnitude', 'マグニチュード', '規模'),
        loc:       t('Location', '震源地', '震央位置'),
    };
    const wqStaticLabel = t('WebQuake (live telegram data)', 'WebQuake（速報データ）', 'WebQuake（即時電文資料）');
    const sourcesTitle  = t('Data sources', '情報の出典', '資料來源');

    const sidebarFilter = effectiveSidebarFilter();
    const renderItems = []; // { ts, el } — sorted newest-first before being appended

    // Cluster live and JMA reports by event_id or origin time within 90s.
    // Keep unmatched JMA entries as single-candidate clusters.
    const usedJmaIdx = new Set();
    const clusters = [];
    if (sidebarFilter !== 'tw') {
    for (const [wsKey, ws] of wsQuakeBuffer) {
        const jmaIdxs = [];
        quakes.forEach((q, idx) => {
            const jt = q.at ? Math.round(new Date(q.at).getTime() / 1000) : null;
            const idMatch = q.ctt && ws.event_id && q.ctt === ws.event_id;
            const timeMatch = jt && ws.quake_time && Math.abs(jt - ws.quake_time) < 90;
            if (idMatch || timeMatch) { jmaIdxs.push(idx); usedJmaIdx.add(idx); }
        });
        clusters.push({ ws, jmaIdxs, ts: ws.quake_time || 0 });
    }
    quakes.forEach((q, idx) => {
        if (usedJmaIdx.has(idx)) return;
        const ts = q.at ? Math.round(new Date(q.at).getTime() / 1000) : 0;
        clusters.push({ ws: null, jmaIdxs: [idx], ts });
    });

    clusters.forEach(cluster => {
        // Prefer JMA over WS; for each field, break ties by the latest report ctt
        // (a YYYYMMDDHHMMSS string).
        const jmaCandidates = cluster.jmaIdxs
            .map(idx => normalizeJmaCandidate(quakes[idx], currentLanguage !== 'en'))
            .sort((a, b) => String(b.ctt || '').localeCompare(String(a.ctt || '')));
        const wsCandidate = cluster.ws ? normalizeWsCandidate(cluster.ws) : null;
        const priorityList = wsCandidate ? [...jmaCandidates, wsCandidate] : jmaCandidates;

        const fIntensity = pickField(priorityList, 'intensity');
        const fDepth      = pickField(priorityList, 'depth');
        const fMag        = pickField(priorityList, 'mag');
        const fLoc        = pickField(priorityList, 'loc');
        const atSource = fLoc.source || fIntensity.source || fMag.source || fDepth.source || priorityList[0] || null;

        // Group fields by contributing source for the breakdown popover.
        const sourceGroups = new Map();
        [['intensity', fIntensity], ['depth', fDepth], ['mag', fMag], ['loc', fLoc]].forEach(([key, f]) => {
            if (!f.source) return;
            const groupKey = f.source.kind === 'jma' ? `jma:${f.source.ctt}` : 'ws';
            if (!sourceGroups.has(groupKey)) sourceGroups.set(groupKey, { kind: f.source.kind, ctt: f.source.ctt, url: f.source.url, fields: [] });
            sourceGroups.get(groupKey).fields.push(fieldLabels[key]);
        });
        const sources = [...sourceGroups.values()];
        const jmaSources = sources.filter(s => s.kind === 'jma');
        const hasWs = sources.some(s => s.kind === 'ws');
        const hasJma = jmaSources.length > 0;

        const maxi  = fIntensity.value || '0';
        const badge = maxi === '0' ? '?' : maxi;
        const bg    = intColor(maxi);
        const fg    = intTextColor(maxi);
        const loc   = fLoc.value || '–';
        const timeStr = atSource && atSource.at ? formatQuakeTime(atSource.at) : '–';
        const mag   = fMag.value;
        const depth = fDepth.value;
        const depthLabel = fieldLabels.depth;
        const isVolcanic = priorityList.some(c => c.is_volcanic);
        const depthPart = depth != null
            ? `&ensp;${depthLabel}: <b>${depth} km</b>`
            : mag != null ? `&ensp;<span title="${unknownTip}">${depthLabel}: <b>?</b></span>` : '';
        const magStr = isVolcanic
            ? `<b>${t('Volcanic Eruption', '火山噴火', '火山噴發')}</b>`
            : mag != null
                ? `<b>M ${mag}</b>${depthPart}`
                : `<span title="${unknownTip}">–</span>`;
        const badgeHtml = badge === '?'
            ? `<div class="quake-int-badge" style="background:${bg};color:${fg}" title="${unknownTip}">${badge}</div>`
            : `<div class="quake-int-badge" style="background:${bg};color:${fg}">${badge}</div>`;

        const ws = cluster.ws;
        const originTs = ws ? (ws.quake_time || null) : null;
        const jmaIndexEntry = (!ws && atSource && atSource.at) ? findJmaIndexEntry(Math.round(new Date(atSource.at).getTime() / 1000)) : null;
        const mapTs = originTs || (jmaIndexEntry ? jmaIndexEntry.ts : (atSource && atSource.at ? Math.round(new Date(atSource.at).getTime() / 1000) : null));
        const mapLat = ws ? ws.lat ?? jmaIndexEntry?.lat ?? null : jmaIndexEntry?.lat ?? null;
        const mapLon = ws ? ws.lon ?? jmaIndexEntry?.lon ?? null : jmaIndexEntry?.lon ?? null;
        const mapActive = mapTs && jmaSidebarActiveTs === mapTs;
        const replayMarker = mapTs ? findReplayMarkerForTs(mapTs) : null;

        const a = document.createElement('a');
        const isActive = hasPastQuakeData && (
            (activePastQuakeEventId && ((ws && ws.event_id === activePastQuakeEventId) || jmaSources.some(s => s.ctt === activePastQuakeEventId))) ||
            (activePastQuakeTime && mapTs && Math.abs(mapTs - activePastQuakeTime) < 90)
        );
        a.className = 'quake-entry' + (isActive ? ' quake-entry-active' : '');

        const sourceLabel = hasWs
            ? (hasJma
                ? `<span class="quake-source quake-source-wqjma" title="${wqjmaTip}">WQ+</span>`
                : `<span class="quake-source quake-source-ws" title="${wqTip}">WQ</span>`)
            : '';

        let jmaBtnHtml = '';
        let jmaPopoverHtml = '';
        if (jmaSources.length === 1) {
            jmaBtnHtml = `<a class="quake-jma-btn" href="${jmaSources[0].url}" target="_blank" rel="noopener noreferrer" title="${t('Open on JMA website', 'JMAのウェブサイトで開く', '在JMA網站開啟')}">JMA ↗</a>`;
        } else if (jmaSources.length > 1 || (hasJma && hasWs)) {
            const popoverItems = sources.map(s => {
                if (s.kind === 'jma') {
                    const timeLabel = formatCttTime(s.ctt);
                    const reportLabel = t(
                        `JMA report${timeLabel ? ` (${timeLabel})` : ''} ↗`,
                        `JMA速報${timeLabel ? ` (${timeLabel})` : ''} ↗`,
                        `JMA報告${timeLabel ? ` (${timeLabel})` : ''} ↗`
                    );
                    return `<a class="quake-jma-popover-item" href="${s.url}" target="_blank" rel="noopener noreferrer">${s.fields.join(', ')} — ${reportLabel}</a>`;
                }
                return `<div class="quake-jma-popover-item quake-jma-popover-static">${s.fields.join(', ')} — ${wqStaticLabel}</div>`;
            }).join('');
            jmaBtnHtml = `<button type="button" class="quake-jma-btn quake-jma-multi" title="${sourcesTitle}">JMA ▾</button>`;
            jmaPopoverHtml = `<div class="quake-jma-popover hidden"><div class="quake-jma-popover-title">${sourcesTitle}</div>${popoverItems}</div>`;
        }

        // For backend-confirmed CWA matches, show a note; CWA owns the map marker.
        const matchedTw = cluster.ws && cluster.ws.matched_tw;
        const matchedTwTip = t('Also felt in Taiwan', 'この地震は台湾でも観測されました', '此地震在台灣也有觀測到');
        const matchedTwHtml = matchedTw
            ? (matchedTw.web
                ? `<a class="quake-jma-btn" href="${matchedTw.web}" target="_blank" rel="noopener noreferrer" title="${matchedTwTip}">CWA ↗</a>`
                : `<span class="quake-source quake-source-cwa" title="${matchedTwTip}">CWA</span>`)
            : '';

        const mapPin = '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="13" viewBox="0 0 11 13" fill="currentColor"><path d="M5.5 0C3.02 0 1 2.02 1 4.5c0 3.38 4.5 8.5 4.5 8.5s4.5-5.12 4.5-8.5C10 2.02 7.98 0 5.5 0zm0 6.1a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z"/></svg>';
        const mapBtnHtml = mapTs
            ? `<button class="quake-map-btn${mapActive ? ' active' : ''}" title="${mapActive ? t('Hide on map', '地図から隠す', '從地圖隱藏') : t('Show on map', '地図に表示', '在地圖顯示')}">${mapActive ? '✕' : mapPin}</button>`
            : '';
        const replayIcon = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="11" viewBox="0 0 10 11" fill="currentColor"><path d="M0 0l10 5.5L0 11z"/></svg>';
        const replayBtnHtml = replayMarker
            ? `<button class="quake-replay-btn" title="${t('View in replay', 'リプレイで確認', '在重播中檢視')}">${replayIcon}</button>`
            : '';

        a.innerHTML =
            badgeHtml +
            `<div class="quake-info">` +
            `<div class="quake-location" title="${loc}">${loc}</div>` +
            `<div class="quake-time">` +
            `<span>${timeStr}</span>` +
            `<div class="quake-time-btns">` + mapBtnHtml + replayBtnHtml + `</div>` +
            `</div>` +
            `<div class="quake-mag">` +
            `<span>${magStr}</span>` +
            `<div class="quake-source-row">` + sourceLabel + jmaBtnHtml + matchedTwHtml + `</div>` +
            `</div>` +
            jmaPopoverHtml +
            `</div>`;

        if (mapTs) {
            a.querySelector('.quake-map-btn').addEventListener('click', e => { handleJmaMapBtn(e, mapTs, mapLat, mapLon); collapseSidebarOnMobile(); });
            a.addEventListener('click', e => {
                if (e.target.closest('.quake-jma-btn') || e.target.closest('.quake-jma-popover') || e.target.closest('.quake-map-btn') || e.target.closest('.quake-replay-btn')) return;
                handleJmaMapBtn(e, mapTs, mapLat, mapLon);
                collapseSidebarOnMobile();
            });
        }
        if (replayMarker) {
            a.querySelector('.quake-replay-btn').addEventListener('click', e => {
                e.preventDefault();
                e.stopPropagation();
                // Jump before receipt to avoid waiting from a truncated origin time.
                jumpReplayTo((replayMarker.ts ?? replayMarker.event_ts) - 5).then(() => { openTimelinePanel(); playReplay(); });
                collapseSidebarOnMobile();
            });
        }
        const multiBtn = a.querySelector('.quake-jma-multi');
        if (multiBtn) {
            multiBtn.addEventListener('click', e => {
                e.preventDefault();
                e.stopPropagation();
                const popover = a.querySelector('.quake-jma-popover');
                document.querySelectorAll('.quake-jma-popover').forEach(p => { if (p !== popover) p.classList.add('hidden'); });
                popover.classList.toggle('hidden');
            });
        }

        renderItems.push({ ts: cluster.ts, el: a });
    });
    } // sidebarFilter !== 'tw'

    if (sidebarFilter !== 'jp') {
        lastTwHistoryData.forEach(q => {
            renderItems.push({ ts: q.ts, el: buildTwHistoryEntry(q) });
        });
    }

    renderItems.sort((a, b) => b.ts - a.ts);
    renderItems.forEach(({ el }) => list.appendChild(el));
}

function renderQuakeHistory(quakes) {
    lastQuakeData = quakes;
    renderSidebar(quakes);
}

// CWA entries already contain coordinates and need no JMA source merging.
// Key the map toggle by earthquake_no; origin timestamps may not be unique.
let twSidebarActiveKey = null;

function handleTwMapBtn(q) {
    if (twSidebarActiveKey === q.earthquake_no) {
        twSidebarActiveKey = null;
        clearTwPtsStations();
        removeEpicenterMark('tw:pts');
        if (liveStationsHidden) {
            liveStationsHidden = false;
            document.getElementById('obs-live-hidden').style.display = 'none';
            renderRegionColors();
            redrawStations();
            redrawTwStations();
        }
        renderSidebar(lastQuakeData);
        map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true, duration: 1 });
        return;
    }
    twSidebarActiveKey = q.earthquake_no;
    renderSidebar(lastQuakeData);
    if (q.lat != null && q.lon != null) {
        placeMarker('tw:pts', q.lat, q.lon);
        map.flyTo([q.lat, q.lon], QUAKE_ZOOM, { animate: true, duration: 1 });
    }
    // Show the CWA report snapshot and hide live dots, matching the JMA view.
    liveStationsHidden = true;
    renderRegionColors();
    document.getElementById('obs-live-hidden').style.display = 'block';
    document.getElementById('obs-panel').classList.add('visible');
    positionObsPanel();
    redrawStations();
    redrawTwStations();
    fetchTwPoints(q.earthquake_no);
    if (_twPtsClearTimer) clearTimeout(_twPtsClearTimer);
    _twPtsClearTimer = setTimeout(() => {
        _twPtsClearTimer = null;
        if (twSidebarActiveKey === q.earthquake_no) {
            twSidebarActiveKey = null;
            clearTwPtsStations();
            removeEpicenterMark('tw:pts');
            liveStationsHidden = false;
            document.getElementById('obs-live-hidden').style.display = 'none';
            renderRegionColors();
            redrawStations();
            redrawTwStations();
            renderSidebar(lastQuakeData);
            map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true, duration: 1 });
        }
    }, 180000);
}

function buildTwHistoryEntry(q) {
    const maxi = q.max_int || '0';
    const badge = maxi === '0' ? '?' : maxi;
    const bg = intColor(maxi);
    const fg = intTextColor(maxi);
    const loc = (currentLanguage === 'zh' && q.location_zh) ? q.location_zh : (q.location || '–');
    const timeStr = q.ts ? formatQuakeTime(new Date(q.ts * 1000).toISOString()) : '–';
    const depthLabel = t('Depth', '深さ', '深度');
    const depthPart = q.depth != null ? `&ensp;${depthLabel}: <b>${q.depth} km</b>` : '';
    const magStr = q.magnitude != null ? `<b>M ${q.magnitude}</b>${depthPart}` : '<span>–</span>';
    const badgeHtml = badge === '?'
        ? `<div class="quake-int-badge" style="background:${bg};color:${fg}" title="${t('Detailed info not released (yet) by CWA.', 'CWAが詳細情報を公表していません。', 'CWA尚未公布詳細資訊。')}">${badge}</div>`
        : `<div class="quake-int-badge" style="background:${bg};color:${fg}">${badge}</div>`;

    const a = document.createElement('a');
    const isActive = activeTwQuakeData && activeTwQuakeData.earthquake_no === q.earthquake_no;
    a.className = 'quake-entry quake-entry-tw' + (isActive ? ' quake-entry-active' : '');

    const cwaBtnHtml = q.web
        ? `<a class="quake-jma-btn" href="${q.web}" target="_blank" rel="noopener noreferrer" title="${t('Open on CWA website', 'CWAのウェブサイトで開く', '在CWA網站開啟')}">CWA ↗</a>`
        : `<span class="quake-source quake-source-cwa">CWA</span>`;

    const mapPin = '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="13" viewBox="0 0 11 13" fill="currentColor"><path d="M5.5 0C3.02 0 1 2.02 1 4.5c0 3.38 4.5 8.5 4.5 8.5s4.5-5.12 4.5-8.5C10 2.02 7.98 0 5.5 0zm0 6.1a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z"/></svg>';
    const hasCoords = q.lat != null && q.lon != null;
    const mapActive = hasCoords && twSidebarActiveKey === q.earthquake_no;
    const mapBtnHtml = hasCoords
        ? `<button class="quake-map-btn${mapActive ? ' active' : ''}" title="${mapActive ? t('Hide on map', '地図から隠す', '從地圖隱藏') : t('Show on map', '地図に表示', '在地圖顯示')}">${mapActive ? '✕' : mapPin}</button>`
        : '';

    a.innerHTML =
        badgeHtml +
        `<div class="quake-info">` +
        `<div class="quake-location" title="${loc}">${loc}</div>` +
        `<div class="quake-time">` +
        `<span>${timeStr}</span>` +
        `<div class="quake-time-btns">` + mapBtnHtml + `</div>` +
        `</div>` +
        `<div class="quake-mag">` +
        `<span>${magStr}</span>` +
        `<div class="quake-source-row">` + cwaBtnHtml + `</div>` +
        `</div>` +
        `</div>`;

    if (hasCoords) {
        a.querySelector('.quake-map-btn').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); handleTwMapBtn(q); collapseSidebarOnMobile(); });
        a.addEventListener('click', e => {
            if (e.target.closest('.quake-jma-btn') || e.target.closest('.quake-map-btn')) return;
            handleTwMapBtn(q);
            collapseSidebarOnMobile();
        });
    }
    return a;
}


// Audio state
// suppresses a chime for the first (cached) jma_history snapshot on connect
let jmaHistoryReceived = false;

// EEW / wave clear
function clearEewDisplay(key) {
    if (key !== undefined && activeEews.has(key)) {
        activeEews.delete(key);
        removeEpicenterMark(key);
        clearWaveForKey(key);
        ryukyuEpicentre = [...activeEews.values()].some(d => d.lat != null && d.lon != null && isRyukyuCoord(d.lat, d.lon));
        if (activeEews.size > 0) {
            renderEewPanels();
            placeAllEpicenters();
            return;
        }
    } else if (key === undefined) {
        for (const k of [...epicenterMarks.keys()]) {
            if (k !== '__past__') removeEpicenterMark(k);
        }
        activeEews.clear();
    } else {
        // The EEW was already removed; clean up any remaining wave.
        clearWaveForKey(key);
        return;
    }
    clearWaveAnimation();
    if (!hasPastQuakeData) {
        ryukyuEpicentre = false;
        zoomAfterClear();
    }
    renderEewPanels();
    refreshNiedSpatialState();
    redrawStations();
}

// Main message dispatcher
function displayData(data) {
    if (data.type === 'jma_history') {
        const top = data.quakes.length > 0 ? data.quakes[0] : null;
        // History summaries have no regional intensities. Localized sounds use
        // the full report, and must not have their dedup state consumed here.
        if (top && !soundLocation) {
            const tsSeconds = top.at ? Math.round(new Date(top.at).getTime() / 1000) : null;
            const matchKey = resolveQuakeSoundKey(top.ctt || top.at, tsSeconds);
            const fp = quakeSoundFingerprint({
                at: top.at,
                intensity: (top.maxi && top.maxi !== '0') ? top.maxi : null,
                mag: top.mag,
                depth: parseQuakeDepth(top.cod),
                loc: top.en_anm || top.anm || null,
            });
            playQuakeInfoSound({max_int: top.maxi}, matchKey, tsSeconds, fp, !jmaHistoryReceived);
        }
        jmaHistoryReceived = true;
        renderQuakeHistory(data.quakes);
        return;
    }
    if (data.type === 'quake_points_index') {
        jmaPointsIndex = data.events || [];
        renderSidebar(lastQuakeData);
        return;
    }
    if (data.type === 'nied_stations') {
        updateStations(data.stations);
        return;
    }
    if (data.type === 'nied_stations_diff') {
        applyStationsDiff(data.stations, data.removed);
        return;
    }
    if (data.type === 'snet_stations') {
        snetDataTime = Date.now();
        updateSnetStations(data.stations);
        return;
    }
    if (data.type === 'snet_stations_diff') {
        snetDataTime = Date.now();
        applySnetDiff(data.stations, data.removed);
        return;
    }
    if (data.type === 'exptech_stations') {
        updateTwStations(data.stations);
        return;
    }
    if (data.type === 'exptech_stations_diff') {
        applyTwStationsDiff(data.stations, data.removed);
        return;
    }
    if (data.type === 'pswaves') {
        return; // now computed client-side
    }
    if (data.type === 'eew_clear') {
        clearEewDisplay(data.key);
        return;
    }
    if (data.type === 'past_quake_clear') {
        hasPastQuakeData = false;
        activePastQuakeEventId = null;
        activePastQuakeTime = null;
        activePastQuakeAreaIntensities = null;
        pastQuakeStationsShown = false;
        ryukyuEpicentre = false;
        removeEpicenterMark('__past__');
        clearJmaStations();
        renderSidebar(lastQuakeData);
        clearReportRegionColors();
        zoomAfterClear();
        return;
    }
    if (data.jst_time) {
        document.getElementById('jst-time').textContent = data.jst_time;
    }
    if (data.type === 'earthquake' && data.last_report !== undefined) {
        hasPastQuakeData = false;
        if (jmaSidebarActiveTs !== null || liveStationsHidden) { clearJmaStations(); renderSidebar(lastQuakeData); }
        const key = eewEventKey(data);
        playEewSounds(data, key);
        if (activeEews.get(key)?.warning) data = { ...data, warning: true };
        activeEews.set(key, data);
        renderEewPanels();
        if (data.lat != null && data.lon != null) {
            placeAllEpicenters();
            if (!data.is_plum) {
                const waveOriginTime = data.origin_time ?? data.quake_time;
                const depthKm = parseFloat(data.depth) || 10;
                startWaveAnimation(key, data.lat, data.lon, depthKm, waveOriginTime);
            }
        }
        if (data.max_int && data.max_int !== '0') loadTimelineMarkersAndGaps();
    } else if (data.type === 'earthquake') {
        // Past earthquake info (VXSE51/52/53)
        if (jmaSidebarActiveTs !== null || liveStationsHidden) { clearJmaStations(); renderSidebar(lastQuakeData); }
        const pastKey = data.event_id || data.quake_time;
        if (pastKey) {
            const tsSeconds = data.quake_time ?? null;
            const matchKey = resolveQuakeSoundKey(pastKey, tsSeconds);
            const loc = (data.epi_location_en && data.epi_location_en[0]) || (data.epi_location_jp && data.epi_location_jp[0]) || null;
            const fp = quakeSoundFingerprint({
                quakeTimeSec: data.quake_time,
                intensity: (data.max_int && data.max_int !== '0') ? data.max_int : null,
                mag: data.magnitude,
                depth: data.depth,
                loc,
            });
            playQuakeInfoSound(data, matchKey, tsSeconds, fp);
        }
        if (data.max_int && data.max_int !== '0') loadTimelineMarkersAndGaps();
        hasPastQuakeData = true;
        activePastQuakeEventId = data.event_id || null;
        activePastQuakeTime = data.quake_time || null;
        activePastQuakeAreaIntensities = (data.area_intensities && data.area_intensities.length) ? data.area_intensities : null;
        if (!liveStationsHidden) {
            liveStationsHidden = true;
            document.getElementById('obs-live-hidden').style.display = 'block';
            redrawStations();
        }
        addWsQuakeToSidebar(data);
        // Always resync region colours to this past quake's own report (or clear
        // them if it has none) so a prior EEW's shading doesn't linger.
        showReportRegionColors(activePastQuakeAreaIntensities || []);
        // Matched JMA/CWA reports share the CWA marker and flyTo target.
        // Keep the JMA sidebar entry with its matched_tw note.
        if (data.matched_tw) {
            removeEpicenterMark('__past__');
        } else if (data.lat != null && data.lon != null) {
            placeMarker('__past__', data.lat, data.lon);
            if (isRyukyuCoord(data.lat, data.lon)) {
                ryukyuEpicentre = true;
                map.flyTo(RYUKYU_CENTER, RYUKYU_ZOOM, { animate: true, duration: 1 });
            } else if (!hasRyukyuActivity()) {
                map.flyTo([data.lat, data.lon], QUAKE_ZOOM, { animate: true, duration: 1 });
            }
        }
        // Reveal station points only after VXSE53 arrives; earlier replay messages
        // must not expose data persisted by a later report. Keep points visible
        // for subsequent epicenter-only revisions of the same event.
        if (data.quake_time && (activePastQuakeAreaIntensities || pastQuakeStationsShown)) {
            const _ts = data.quake_time, _lat = data.lat, _lon = data.lon;
            (async () => {
                try {
                    const resp = await fetch(`/api/quake_points_near/${_ts}`);
                    if (!resp.ok) return;
                    const body = await resp.json();
                    // A newer EEW or a different selected report supersedes
                    // this request; its late response must not repaint that view.
                    if (!hasPastQuakeData || activePastQuakeTime !== _ts || !liveStationsHidden ||
                            (jmaSidebarActiveTs != null && jmaSidebarActiveTs !== _ts)) return;
                    if (!body.stations || !body.stations.length) return;
                    setJmaStations(body.stations);
                    jmaStationsEventId = `near:${_ts}`;
                    jmaStationsVisible = true;
                    jmaSidebarActiveTs = _ts;
                    pastQuakeStationsShown = true;
                    resizeJmaCanvas();
                    redrawJmaStations();
                    if (!activePastQuakeAreaIntensities) {
                        const computed = computeRegionIntensitiesFromStations(jmaStations);
                        showReportRegionColors(computed);
                    }
                    renderSidebar(lastQuakeData);
                    if (!(_lat != null && isRyukyuCoord(_lat, _lon)) && !hasRyukyuActivity()) {
                        const bounds = L.latLngBounds(jmaStations.map(s => [s.lat, s.lon]));
                        if (_lat != null && _lon != null) bounds.extend([_lat, _lon]);
                        map.fitBounds(bounds, { padding: [60, 60], animate: true, duration: 1, maxZoom: 8 });
                    }
                } catch(e) { /* station data unavailable */ }
            })();
        }
    } else if (data.type === 'tsunami') {
        activeTsunamiData = data;
        drawTsunamiCoastlines(data);
        renderTsunamiCard();
        if (!data.source_refresh_only) {
            const fp = tsunamiSoundFingerprint(data);
            const isNewTsunami = fp !== lastTsunamiSoundFingerprint;
            if (!replayActive) lastTsunamiSoundFingerprint = fp;
            if (isNewTsunami) {
                if (data.warning_level === 'Warning' || data.warning_level === 'Major Warning') {
                    if (!muteTsunamiWarning) playSound(sndTsunamiWarning);
                } else {
                    if (!muteTsunamiAdvisory) playSound(sndNewTsunami);
                }
                if (data.warning_level) loadTimelineMarkersAndGaps();
            }
        }
    } else if (data.type === 'tsunami_obs') {
        activeTsunamiObs = data;
        drawOffshoreObsRegions(data);
        renderTsunamiCard();
    } else if (data.type === 'tsunami_clear') {
        activeTsunamiData = null;
        activeTsunamiObs  = null;
        if (!replayActive) lastTsunamiSoundFingerprint = null;
        clearTsunamiCoastlines();
        clearOffshoreObsRegions();
        renderTsunamiCard();
    } else if (data.type === 'tsunami_obs_clear') {
        activeTsunamiObs = null;
        clearOffshoreObsRegions();
        renderTsunamiCard();
    } else if (data.type === 'tsunami_source_status') {
        let changed = false;
        if (activeTsunamiData && activeTsunamiData.source === data.source) {
            activeTsunamiData = { ...activeTsunamiData, source_valid_until: data.source_valid_until };
            changed = true;
        }
        if (activeTsunamiObs && activeTsunamiObs.source === data.source) {
            activeTsunamiObs = { ...activeTsunamiObs, source_valid_until: data.source_valid_until };
            changed = true;
        }
        if (changed) renderTsunamiCard();
    } else if (data.type === 'tw_earthquake') {
        // Show the CWA report on the map and in history; keep it out of the EEW panel.
        activeTwQuakeData = data;
        if (data.stations && data.stations.length) {
            updateTwRegionColors(computeTwRegionIntensitiesFromStations(data.stations));
        } else {
            resetTwRegionColors();
        }
        if (data.lat != null && data.lon != null) {
            placeMarker('__tw_past__', data.lat, data.lon);
            if (showTaiwan() && !hasRyukyuActivity()) {
                map.flyTo([data.lat, data.lon], QUAKE_ZOOM, { animate: true, duration: 1 });
            }
        }
    } else if (data.type === 'tw_past_quake_clear') {
        activeTwQuakeData = null;
        dismissTwQuakePopup();
        removeEpicenterMark('__tw_past__');
        resetTwRegionColors();
    } else if (data.type === 'tw_eew') {
        // ExpTech live EEW uses nested eq fields. Missing coordinates suppress
        // marker and wave rendering.
        const key = String(data.id ?? data.serial ?? Date.now());
        activeTwEews.set(key, data);
        renderEewPanels();
        placeAllTwEewEpicenters();
        const eq = data.eq || {};
        if (eq.lat != null && eq.lon != null) {
            startWaveAnimation('tw:' + key, eq.lat, eq.lon, parseFloat(eq.depth) || 10, eq.time != null ? eq.time / 1000 : Date.now() / 1000);
            if (showTaiwan() && !hasRyukyuActivity()) {
                map.flyTo([eq.lat, eq.lon], QUAKE_ZOOM, { animate: true, duration: 1 });
            }
        }
    } else if (data.type === 'tw_eew_clear') {
        clearTwEewDisplay(data.key);
    } else if (data.type === 'tw_history') {
        lastTwHistoryData = data.quakes;
        renderSidebar(lastQuakeData);
    }
}

// 48h history replay
// Replay uses displayData; buffer live messages until replay exits.
// must match backend HISTORY_RETENTION_SECONDS
const HISTORY_RETENTION_SECONDS = 48 * 3600;
// Match the slider thumb width in style.css. Tick/gap positions need the
// same half-thumb inset as the native range input.
const TIMELINE_THUMB_PX = 16;

// Maps a timestamp to a left-offset percentage that matches where the native
// #timeline-range thumb would sit for that value, given the track's rendered width.
function timelineTsToPercent(ts, from, span, trackWidthPx) {
    const pct = (ts - from) / span;
    if (!trackWidthPx) return pct * 100;
    const usablePx = trackWidthPx - TIMELINE_THUMB_PX;
    const centerPx = TIMELINE_THUMB_PX / 2 + pct * usablePx;
    return (centerPx / trackWidthPx) * 100;
}
let replayActive = false;
let replayPlaying = false;
// true while jumpReplayTo is fetching the target position's state
let replayLoading = false;
let replayClock = null; // virtual unix ts currently displayed
// Date.now() at which replayClock was last set, for sub-second interpolation
let replayClockAnchorMs = null;
let replayBuffer = []; // upcoming {ts, data} messages, ts ascending
let replayBufferUntil = 0; // we've fetched window data up to this ts
let replayGen = 0; // bumped on each jump; stale in-flight fetches discard themselves
// a window fetch is in flight; prevents overlapping refills
let replayRefilling = false;
// AbortController for the current jump's fetches; aborted when a newer jump starts
let replayAbort = null;
let replayLiveBuffer = []; // live messages received while replay is active
let replayTickTimer = null;
let lockTimelineOnReplay = false;
let hideTimelineFeature = false;
const REPLAY_DISMISS_TYPES = new Set([
    'earthquake', 'tsunami', 'tsunami_obs',
    'eew_clear', 'tsunami_clear', 'tsunami_obs_clear', 'past_quake_clear'
]);

// Sub-second-accurate replay clock for smooth per-frame animation (replayClock
// itself only advances in whole-second ticks).
function currentReplayClock() {
    if (replayClock == null) return null;
    if (!replayPlaying || replayClockAnchorMs == null) return replayClock;
    return replayClock + (Date.now() - replayClockAnchorMs) / 1000;
}

function formatReplayClock(tsSeconds) {
    const d = new Date((tsSeconds + 9 * 3600) * 1000);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} JST`;
}

function resetToNeutralState() {
    clearEewDisplay(undefined);
    hasPastQuakeData = false;
    activePastQuakeEventId = null;
    activePastQuakeTime = null;
    activePastQuakeAreaIntensities = null;
    pastQuakeStationsShown = false;
    removeEpicenterMark('__past__');
    clearJmaStations();
    clearReportRegionColors();
    activeTsunamiData = null;
    activeTsunamiObs = null;
    clearTsunamiCoastlines();
    clearOffshoreObsRegions();
    renderTsunamiCard();
    updateStations([]);
    updateSnetStations([]);
    renderSidebar(lastQuakeData);
}

async function fetchHistoryState(at, signal) {
    try {
        const resp = await fetch(`/api/history/state?at=${at}`, { signal });
        if (!resp.ok) return null;
        return await resp.json();
    } catch { return null; }
}

async function fetchHistoryWindow(from, to, signal) {
    try {
        const resp = await fetch(`/api/history/window?from=${from}&to=${to}`, { signal });
        if (!resp.ok) return [];
        const body = await resp.json();
        return body.messages || [];
    } catch { return []; }
}

async function refillReplayBuffer(span = 600) {
    if (replayRefilling) return; // a fetch is already in flight
    if (replayBufferUntil - replayClock > 120) return; // still plenty buffered
    const from = replayBufferUntil || replayClock;
    const to = Math.min(from + span, Date.now() / 1000);
    if (to <= from) return;
    const gen = replayGen;
    replayRefilling = true;
    try {
        const messages = await fetchHistoryWindow(from, to, replayAbort && replayAbort.signal);
        if (gen !== replayGen) return; // a newer jump superseded this fetch
        replayBuffer.push(...messages);
        replayBufferUntil = to;
    } finally {
        if (gen === replayGen) replayRefilling = false;
    }
}

async function jumpReplayTo(ts) {
    const now = Date.now() / 1000;
    ts = Math.max(now - HISTORY_RETENTION_SECONDS, Math.min(ts, now));
    pauseReplay();
    const gen = ++replayGen;
    if (replayAbort) replayAbort.abort(); // Cancel fetches from the previous seek.
    replayAbort = new AbortController();
    const signal = replayAbort.signal;
    replayRefilling = false; // abandon any in-flight fetch from a previous jump
    replayLoading = true;
    updateTimelineUI();
    // Only snapshot on the initial jump into replay — later jumps within an
    // already-active replay must not overwrite the snapshot with polluted data.
    if (!replayActive) {
        liveWsQuakeBuffer = new Map(wsQuakeBuffer);
        liveEewCache.clear();
        for (const [key, data] of activeEews) liveEewCache.set(key, data);
    }
    replayActive = true;
    replayClock = ts;
    replayClockAnchorMs = Date.now();
    replayBuffer = [];
    replayBufferUntil = ts;
    resetToNeutralState();
    // Seed known stations as no-data dots; diffs only include changed readings.
    updateStations([...liveStationCache.values()].map(s => ({ code: s.code, lat: s.lat, lon: s.lon, int: '0', raw: -3 })));
    updateSnetStations([...liveSnetCache.values()].map(s => ({ code: s.code, lat: s.lat, lon: s.lon, int: '0', raw: -3 })));
    updateTwStations([...liveTwStationCache.values()].map(s => ({ code: s.code, lat: s.lat, lon: s.lon, int: '0', raw: -3 })));
    // Fetch state and the initial 90s buffer in parallel, then prefetch the rest.
    const statePromise = fetchHistoryState(ts, signal);
    const refillPromise = refillReplayBuffer(90);
    const state = await statePromise;
    if (gen !== replayGen) return; // a newer jump started while we were fetching
    if (state && state.messages) state.messages.forEach(displayData);
    await refillPromise;
    if (gen !== replayGen) return;
    replayLoading = false;
    updateTimelineUI();
    refillReplayBuffer(600); // top up the buffer without blocking the start
}

function replayTick() {
    if (!replayActive || !replayPlaying) return;
    replayClock += 1;
    replayClockAnchorMs = Date.now();
    const now = Date.now() / 1000;
    if (replayClock >= now) {
        exitReplay();
        return;
    }
    while (replayBuffer.length && replayBuffer[0].ts <= replayClock) {
        displayData(replayBuffer.shift().data);
    }
    refillReplayBuffer(); // cheap no-op unless the buffer is running low
    updateTimelineUI();
}

function playReplay() {
    if (!replayActive) return;
    replayPlaying = true;
    if (!replayTickTimer) replayTickTimer = setInterval(replayTick, 1000);
    updateTimelineUI();
}

function pauseReplay() {
    replayPlaying = false;
    if (replayTickTimer) { clearInterval(replayTickTimer); replayTickTimer = null; }
    updateTimelineUI();
}

function stepReplay(deltaSeconds) {
    const target = replayActive ? replayClock + deltaSeconds : Date.now() / 1000 + deltaSeconds;
    jumpReplayTo(target).then(playReplay);
}

function exitReplay() {
    pauseReplay();
    replayGen++; // discard any in-flight buffer fetch from the last jump
    if (replayAbort) { replayAbort.abort(); replayAbort = null; }
    replayRefilling = false;
    const buffered = replayLiveBuffer.slice();
    replayLiveBuffer = [];
    replayActive = false;
    replayClock = null;
    replayBuffer = [];
    // Replay playback overwrites lastQuakeData/wsQuakeBuffer with historical
    // snapshots; restore the true live state before re-rendering the sidebar.
    if (liveQuakeHistory !== null) lastQuakeData = liveQuakeHistory;
    if (liveTwQuakeHistory !== null) lastTwHistoryData = liveTwQuakeHistory;
    if (liveWsQuakeBuffer !== null) { wsQuakeBuffer.clear(); liveWsQuakeBuffer.forEach((v, k) => wsQuakeBuffer.set(k, v)); }
    liveWsQuakeBuffer = null;
    resetToNeutralState();
    // EEWs already active before replay may have no messages in the buffer.
    // Restore their latest live revisions without sounding another alert.
    for (const [key, data] of liveEewCache) {
        activeEews.set(key, data);
        if (data.lat != null && data.lon != null && !data.is_plum) {
            startWaveAnimation(key, data.lat, data.lon, parseFloat(data.depth) || 10, data.origin_time ?? data.quake_time);
        }
    }
    renderEewPanels();
    placeAllEpicenters();
    buffered.forEach(displayData);
    // Buffered nied/snet messages may be diffs-only, leaving unchanged
    // stations missing — restore the full live snapshot to be sure.
    updateStations([...liveStationCache.values()]);
    updateSnetStations([...liveSnetCache.values()]);
    updateTwStations([...liveTwStationCache.values()]);
    updateTimelineUI();
    closeTimelinePanel();
    map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true, duration: 1 });
}

function enterReplay() {
    if (replayActive) return;
    jumpReplayTo(Date.now() / 1000 - 600);
}

// Timeline UI
let timelinePanelOpen = false;
let timelineMarkers = [];
let timelineGaps = [];
let _timelineRefreshTimer = null;

function setLockTimelineOnReplay(checked) {
    lockTimelineOnReplay = checked;
}

function setHideTimelineFeature(checked) {
    hideTimelineFeature = checked;
    const btn = document.getElementById('timeline-btn');
    if (btn) btn.style.display = checked ? 'none' : '';
    if (checked) {
        if (replayActive) exitReplay();
        closeTimelinePanel();
    }
}

function openTimelinePanel() {
    if (hideTimelineFeature) return;
    if (window.innerWidth <= 750 && mobileRegionsOpen) setRegionSheetOpen(false);
    collapseSidebarOnMobile();
    closeBarMenus();
    if (!timelinePanelOpen) setTimelineDetails(false);
    timelinePanelOpen = true;
    document.getElementById('timeline-panel').classList.add('visible');
    renderTimelineOverlays();
    if (!replayActive) enterReplay();
    else updateTimelineUI();
    updateMobilePanelOffsets();
}

function closeTimelinePanel() {
    timelinePanelOpen = false;
    document.getElementById('timeline-panel').classList.remove('visible');
    setTimelineDetails(false);
    updateMobilePanelOffsets();
}

function setTimelineDetails(expanded) {
    document.getElementById('timeline-panel').classList.toggle('timeline-expanded', expanded);
    const button = document.getElementById('timeline-details-btn');
    button.setAttribute('aria-expanded', String(expanded));
    button.querySelector('.timeline-more-label').hidden = expanded;
    button.querySelector('.timeline-less-label').hidden = !expanded;
}

function toggleTimelineDetails() {
    const panel = document.getElementById('timeline-panel');
    setTimelineDetails(!panel.classList.contains('timeline-expanded'));
    updateMobilePanelOffsets();
}

function toggleTimelinePanel() {
    if (timelinePanelOpen) {
        if (replayActive) exitReplay();
        else closeTimelinePanel();
    } else {
        openTimelinePanel();
    }
}

document.addEventListener('keydown', (e) => {
    if (!timelinePanelOpen) return;
    if (window.innerWidth <= 750 && document.body.classList.contains('mobile-sheet-open')) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepReplay(-10);
    } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepReplay(10);
    }
});

async function loadTimelineMarkersAndGaps() {
    const now = Date.now() / 1000;
    const from = now - HISTORY_RETENTION_SECONDS;
    try {
        const [mResp, gResp] = await Promise.all([
            fetch(`/api/history/markers?from=${from}&to=${now}`),
            fetch(`/api/history/gaps?from=${from}&to=${now}`)
        ]);
        timelineMarkers = mResp.ok ? (await mResp.json()).markers || [] : [];
        timelineGaps = gResp.ok ? (await gResp.json()).gaps || [] : [];
    } catch { /* keep previous markers/gaps on failure */ }
    renderTimelineOverlays();
    renderSidebar(lastQuakeData);
}

// Rebuild ticks/gaps on open, resize and periodic refresh, not every second.
// Drift between refreshes is under a pixel across the 48h track.
function renderTimelineOverlays() {
    renderTimelineMarkers();
    renderTimelineTicks();
}

function renderTimelineMarkers() {
    const now = Date.now() / 1000;
    const from = now - HISTORY_RETENTION_SECONDS;
    const span = now - from;
    const gapLayer = document.getElementById('timeline-gap-layer');
    if (!gapLayer) return;
    const trackWidthPx = gapLayer.getBoundingClientRect().width;
    gapLayer.innerHTML = '';
    timelineGaps.forEach(g => {
        const el = document.createElement('div');
        el.className = 'tl-gap';
        const leftPct = timelineTsToPercent(g.start, from, span, trackWidthPx);
        const rightPct = timelineTsToPercent(g.end, from, span, trackWidthPx);
        el.style.left = `${leftPct}%`;
        el.style.width = `${Math.max(rightPct - leftPct, 0.3)}%`;
        el.title = 'Data gap (backend down or no updates received)';
        gapLayer.appendChild(el);
    });
}

// Finds the most recent quake marker (from the last 48h of recorded history)
// whose origin time is close to `ts`, so the sidebar can offer a "view in
// replay" shortcut for history-list entries that are still in the replay window.
function findReplayMarkerForTs(ts) {
    if (!ts) return null;
    return timelineMarkers.find(m => m.kind === 'quake' && Math.abs((m.event_ts ?? m.ts) - ts) < 90) || null;
}

// Choose the smallest tick spacing that avoids overlap at the current width.
const TIMELINE_TICK_STEP_HOURS = [3, 6, 12, 24];

function jumpReplayToTick(ts) {
    jumpReplayTo(ts).then(playReplay);
}

function renderTimelineTicks() {
    const layer = document.getElementById('timeline-ticks');
    if (!layer) return;
    const now = Date.now() / 1000;
    const from = now - HISTORY_RETENTION_SECONDS;
    const span = now - from;
    const widthPx = layer.getBoundingClientRect().width;
    if (widthPx <= 0) return;
    const MIN_LABEL_SPACING_PX = 48;
    let stepHours = TIMELINE_TICK_STEP_HOURS[TIMELINE_TICK_STEP_HOURS.length - 1];
    for (const candidate of TIMELINE_TICK_STEP_HOURS) {
        const stepPx = (candidate * 3600 / span) * widthPx;
        if (stepPx >= MIN_LABEL_SPACING_PX) { stepHours = candidate; break; }
    }
    const stepSeconds = stepHours * 3600;
    const JST_OFFSET = 9 * 3600;
    // Align ticks to JST clock boundaries.
    const firstJst = Math.ceil((from + JST_OFFSET) / stepSeconds) * stepSeconds;
    layer.innerHTML = '';
    for (let tsJst = firstJst; tsJst - JST_OFFSET <= now; tsJst += stepSeconds) {
        const ts = tsJst - JST_OFFSET;
        const leftPct = timelineTsToPercent(ts, from, span, widthPx);
        const d = new Date(tsJst * 1000);
        const hour = d.getUTCHours();
        const isDayStart = hour === 0;
        const pad = n => String(n).padStart(2, '0');
        const text = isDayStart ? `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}` : `${pad(hour)}:00`;
        const btn = document.createElement('button');
        btn.className = 'tl-tick' + (isDayStart ? ' tl-tick-day' : '');
        btn.textContent = text;
        btn.title = formatReplayClock(ts);
        btn.style.left = `${leftPct}%`;
        btn.style.transform = leftPct < 5 ? 'translateX(0)' : leftPct > 95 ? 'translateX(-100%)' : 'translateX(-50%)';
        btn.onclick = () => jumpReplayToTick(ts);
        layer.appendChild(btn);
    }
}

window.addEventListener('resize', () => { if (timelinePanelOpen) renderTimelineOverlays(); });

const TIMELINE_PLAY_ICON_D = 'M8 5v14l11-7z';
const TIMELINE_PAUSE_ICON_D = 'M7 5h4v14H7zM13 5h4v14h-4z';

// States: play, pause, loading. Loading lasts until a timeline seek resolves.
function setTimelinePlayPauseIcon(state) {
    const btn = document.getElementById('timeline-playpause');
    const playPauseSvg = document.getElementById('timeline-playpause-svg');
    const loadingSvg = document.getElementById('timeline-loading-svg');
    const icon = document.getElementById('timeline-playpause-icon');
    if (!btn || !icon) return;
    if (state === 'loading') {
        playPauseSvg.style.display = 'none';
        loadingSvg.style.display = '';
        btn.setAttribute('aria-label', 'Loading');
    } else {
        playPauseSvg.style.display = '';
        loadingSvg.style.display = 'none';
        icon.setAttribute('d', state === 'pause' ? TIMELINE_PAUSE_ICON_D : TIMELINE_PLAY_ICON_D);
        btn.setAttribute('aria-label', state === 'pause' ? 'Pause' : 'Play');
    }
}

function updateTimelineUI() {
    const slider = document.getElementById('timeline-range');
    const label = document.getElementById('timeline-label');
    const liveBtn = document.getElementById('timeline-live-btn');
    if (!slider) return;
    const now = Date.now() / 1000;
    const from = now - HISTORY_RETENTION_SECONDS;
    slider.min = from;
    slider.max = now;
    if (replayActive && replayClock != null) {
        slider.value = replayClock;
        label.textContent = formatReplayClock(replayClock);
        setTimelinePlayPauseIcon(replayLoading ? 'loading' : (replayPlaying ? 'pause' : 'play'));
        liveBtn.classList.add('tl-replaying');
    } else {
        slider.value = now;
        label.textContent = t('Live', 'ライブ', '即時');
        setTimelinePlayPauseIcon(replayLoading ? 'loading' : 'play');
        liveBtn.classList.remove('tl-replaying');
    }
}

let _timelineScrubTimer = null;

function onTimelineScrub(value) {
    const ts = parseFloat(value);
    const label = document.getElementById('timeline-label');
    if (label) label.textContent = formatReplayClock(ts);
    if (_timelineScrubTimer) clearTimeout(_timelineScrubTimer);
    _timelineScrubTimer = setTimeout(() => {
        _timelineScrubTimer = null;
        jumpReplayTo(ts).then(playReplay);
    }, 500);
}

function onTimelinePlayPause() {
    if (!replayActive) { enterReplay(); return; }
    if (replayPlaying) pauseReplay(); else playReplay();
}

