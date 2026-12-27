/* Заглушка среды Wails для локальной проверки интерфейса в обычном браузере.
   Подкладывает window.runtime и window.go с тестовыми данными.
   Живёт только в tools/ — в сборку приложения не попадает. */
(function () {
  var q = new URLSearchParams(location.search);
  var th = q.get('theme');
  if (th === 'light' || th === 'dark' || th === 'system') localStorage.setItem('wvlgcast-theme', th);

  var settings = {
    maxFps: 60, maxSize: 1920, videoBitRate: '12M', videoCodec: 'h264',
    audio: true, audioCodec: 'opus', audioBitRate: '128K',
    windowTitle: 'wvlgCast', borderless: false, fullscreen: false, alwaysOnTop: false,
    stayAwake: true, turnScreenOff: false, printFps: true, autoReconnect: true,
    settingsMode: 'preset', lastPreset: 'smooth60', lastMode: 'wifi', lastSerial: '',
    settingsVersion: 2
  };

  function mk(id, name, desc, over) {
    return { id: id, name: name, desc: desc, settings: Object.assign({}, settings, over) };
  }
  var presets = [
    mk('smooth60', 'Плавно (60 FPS)', '1920, 12 Мбит, H.264 — надёжно на USB и Wi-Fi', {}),
    mk('max120', 'Максимум FPS (120)', '1440, 40 Мбит, H.264 — для 120 Гц экранов', { maxFps: 120, maxSize: 1440, videoBitRate: '40M' }),
    mk('quality', 'Качество', 'Родное разрешение, 50 Мбит, H.265 — максимум картинки', { maxSize: 0, videoBitRate: '50M', videoCodec: 'h265' }),
    mk('eco', 'Эконом (слабый Wi-Fi)', '1280, 8 Мбит, H.264, без звука — для слабой сети', { maxSize: 1280, videoBitRate: '8M', audio: false })
  ];

  var state = q.get('state') || 'idle';
  var devices = state === 'idle' ? [] : [
    { serial: '192.168.1.50:37765', state: 'device', model: 'SM-S948B', product: 's26', transport: 'tcpip', address: '192.168.1.50:37765' }
  ];
  var status = {
    state: state, mode: 'wifi',
    serial: state === 'idle' ? '' : '192.168.1.50:37765',
    model: state === 'idle' ? '' : 'SM-S948B',
    fps: state === 'mirroring' ? 97 : 0,
    resolution: state === 'mirroring' ? '1440x3120' : '',
    error: ''
  };
  var logs = [
    { time: '21:04:11', level: 'info', message: 'adb: подключено устройство 192.168.1.50:37765' },
    { time: '21:04:12', level: 'debug', message: 'scrcpy: 1440x3120, 60 fps, h264, 12 Мбит/с' },
    { time: '21:04:12', level: 'info', message: 'трансляция идёт' }
  ];

  window.runtime = {
    EventsOnMultiple: function () {}, EventsOn: function () {}, EventsOff: function () {}, EventsOffAll: function () {},
    EventsEmit: function () {}, LogPrint: function () {}, LogTrace: function () {}, LogDebug: function () {},
    LogInfo: function () {}, LogWarning: function () {}, LogError: function () {}, LogFatal: function () {},
    WindowReload: function () {}, WindowReloadApp: function () {}, Quit: function () {}, ClipboardSetText: function () {},
    Environment: function () { return Promise.resolve({}); }, BrowserOpenURL: function () {}, BrowserOpenFile: function () {}
  };
  window.go = { main: { App: {
    GetStatus: function () { return Promise.resolve(status); },
    GetSettings: function () { return Promise.resolve(settings); },
    SaveSettings: function (s) { Object.assign(settings, s); return Promise.resolve(); },
    GetPresets: function () { return Promise.resolve(presets); },
    ApplyPreset: function (id) {
      var p = presets.filter(function (x) { return x.id === id; })[0];
      if (p) Object.assign(settings, p.settings, { lastPreset: id, settingsMode: 'preset' });
      return Promise.resolve(settings);
    },
    GetLogs: function () { return Promise.resolve(logs); },
    ClearLogs: function () { logs.length = 0; return Promise.resolve(); },
    ListDevices: function () { return Promise.resolve(devices); },
    MdnsServices: function () { return Promise.resolve([{ name: 'adb-R5GL0000001', service: '_adb-tls-connect._tcp.', address: '192.168.1.50:37765' }]); },
    PairDevice: function (a) { return Promise.resolve('Сопряжено с ' + a); },
    ConnectDevice: function () { return Promise.resolve('Подключено'); },
    DisconnectDevice: function () { return Promise.resolve(); },
    StartMirror: function () { return Promise.resolve(); },
    StopMirror: function () { return Promise.resolve(); },
    CopyText: function () { return Promise.resolve(); },
    Version: function () { return Promise.resolve('0.1.0'); }
  } } };
})();
