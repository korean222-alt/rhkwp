/*
 * LectureLens 자료 구출 스크립트 (사이트가 열리지 않을 때)
 *
 * LectureLens는 강의 자료를 서버가 아니라 "브라우저 안(IndexedDB)"에 저장한다.
 * Vercel이 402 / DEPLOYMENT_DISABLED 같은 에러 페이지를 보여도, 그 페이지는
 * 원래 사이트와 같은 주소(origin)이므로 개발자 도구 콘솔에서 자료를 꺼낼 수 있다.
 *
 * 사용법
 *  1. 평소 LectureLens를 쓰던 "같은 PC, 같은 브라우저(크롬/엣지 등), 같은 주소"를 연다.
 *     예: https://lecturelens-blush.vercel.app  (에러 화면이 나와도 괜찮다)
 *  2. F12 → Console(콘솔) 탭. 크롬이 붙여넣기를 막으면 `allow pasting` 입력 후 Enter.
 *  3. 이 파일 내용 전체를 붙여넣고 Enter.
 *  4. 다운로드 2개가 생긴다.
 *     - LectureLens-backup-날짜.zip : 앱의 「백업 ZIP 가져오기」로 그대로 복원 가능한 전체 백업
 *     - LectureLens-readable-날짜.zip: 바로 열어 볼 수 있는 자막 TXT/SRT/Markdown + 장면 사진
 *
 * 이 스크립트는 자료를 읽기만 하고 아무것도 지우거나 바꾸지 않는다. 네트워크로 보내지도 않는다.
 */
(async () => {
  const DB = 'lecturelens-v1';
  const log = (...a) => console.log('%c[LectureLens 구출]', 'color:#0a7;font-weight:bold', ...a);
  const today = new Date().toISOString().slice(0, 10);

  // ---------- IndexedDB (버전을 지정하지 않아 기존 DB를 절대 업그레이드/생성하지 않음) ----------
  if (indexedDB.databases) {
    const list = await indexedDB.databases();
    if (!list.some(d => d.name === DB)) {
      console.error(`[LectureLens 구출] 이 주소(${location.origin})의 브라우저에는 LectureLens 자료가 없습니다.\n` +
        '평소 쓰던 정확한 주소(도메인)와 같은 브라우저·같은 프로필에서 다시 실행하세요. 발견된 DB:', list.map(d => d.name));
      return;
    }
  }
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open(DB);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    r.onupgradeneeded = () => { r.transaction.abort(); rej(new Error('LectureLens DB가 없습니다.')); };
  });
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const has = name => db.objectStoreNames.contains(name);
  const all = name => has(name) ? req(db.transaction(name).objectStore(name).getAll()) : Promise.resolve([]);
  const bySession = (name, id) => has(name) ? req(db.transaction(name).objectStore(name).index('sessionId').getAll(IDBKeyRange.only(id))) : Promise.resolve([]);
  const keysBySession = (name, id) => has(name) ? req(db.transaction(name).objectStore(name).index('sessionId').getAllKeys(IDBKeyRange.only(id))) : Promise.resolve([]);
  const get = (name, key) => req(db.transaction(name).objectStore(name).get(key));

  const sessions = (await all('sessions')).sort((a, b) => a.createdAt - b.createdAt);
  const folders = await all('folders');
  log(`강의 ${sessions.length}개, 폴더 ${folders.length}개를 찾았습니다.`);
  if (!sessions.length) { log('저장된 강의가 없습니다.'); return; }

  // ---------- 앱과 같은 설정 정규화 (src/lib/settings.ts) ----------
  const DEFAULT = { schemaVersion: 4, model: 'tiny', device: 'auto', language: 'korean', sceneThreshold: 14,
    snapshotMode: 'scene', ignoreBottom: 25, autoStopMinutes: 0, interval: 10, width: 640, quality: 0.55,
    saveImages: true, ocr: false, ocrWidth: 1920,
    keywords: ['보시면', '보이시죠', '이 그래프', '이 그림', '이 표', '여기', '화면', '슬라이드', '아래에', '위에', '다음 페이지', '예시'] };
  const normalize = value => {
    const raw = value && typeof value === 'object' ? value : {};
    const s = { ...DEFAULT, ...raw };
    if (Number(raw.schemaVersion ?? 0) < 2) { s.snapshotMode = 'scene'; s.ignoreBottom = 25; if (!raw.language || raw.language === 'auto') s.language = 'korean'; }
    s.schemaVersion = 4;
    if (!['tiny', 'base', 'small', 'large-v3-turbo'].includes(s.model)) s.model = DEFAULT.model;
    if (!['auto', 'wasm'].includes(s.device)) s.device = DEFAULT.device;
    if (!['auto', 'korean', 'english'].includes(s.language)) s.language = DEFAULT.language;
    if (!['scene', 'interval', 'manual'].includes(s.snapshotMode)) s.snapshotMode = 'scene';
    const b = (n, min, max, f) => Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : f;
    s.autoStopMinutes = Math.round(b(s.autoStopMinutes, 0, 120, 0));
    s.ignoreBottom = b(s.ignoreBottom, 0, 40, 25); s.sceneThreshold = b(s.sceneThreshold, 5, 45, 14);
    s.interval = b(s.interval, 5, 60, 10); s.width = b(s.width, 640, 1920, DEFAULT.width);
    s.quality = b(s.quality, .4, .9, DEFAULT.quality); s.ocrWidth = b(s.ocrWidth, 960, 2560, 1920);
    s.saveImages = true; s.ocr = false;
    s.keywords = Array.isArray(s.keywords) ? s.keywords.filter(v => typeof v === 'string') : [...DEFAULT.keywords];
    const out = {}; for (const k of Object.keys(DEFAULT)) out[k] = s[k]; return out; // 백업 스키마는 strict
  };
  const pick = (o, keys) => { const out = {}; for (const k of keys) if (o[k] !== undefined) out[k] = o[k]; return out; };

  // ---------- 비압축(STORE) ZIP 작성기 — 앱의 복원기가 요구하는 형식 ----------
  const crcTable = new Uint32Array(256).map((_, n) => { let v = n; for (let i = 0; i < 8; i++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1; return v >>> 0; });
  const crc32 = d => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = crcTable[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = new TextEncoder();
  function zipWriter(utf8Flag) {
    const parts = [], central = []; let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const flags = utf8Flag ? 0x800 : 0;
    return {
      add(name, data) {
        const n = enc.encode(name), crc = crc32(data);
        const h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, flags, true); h.setUint16(8, 0, true);
        h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
        h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
        parts.push(h.buffer, n, data);
        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, flags, true); c.setUint16(10, 0, true);
        c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
        c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, n.length, true);
        c.setUint32(42, offset, true);
        central.push(c.buffer, n);
        offset += 30 + n.length + data.length;
      },
      blob() {
        const size = central.reduce((s, p) => s + p.byteLength, 0), count = central.length / 2;
        const e = new DataView(new ArrayBuffer(22));
        e.setUint32(0, 0x06054b50, true); e.setUint16(8, count, true); e.setUint16(10, count, true);
        e.setUint32(12, size, true); e.setUint32(16, offset, true);
        return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
      },
    };
  }
  const sha256 = async d => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', d)), v => v.toString(16).padStart(2, '0')).join('');
  const download = (blob, name) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    (document.body || document.documentElement).appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000);
  };

  // ---------- 사람이 읽는 자료 ZIP용 도우미 ----------
  const clean = s => String(s || '이름없음').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').trim().slice(0, 80) || '이름없음';
  const folderMap = new Map(folders.map(f => [f.id, f]));
  const folderPath = id => { const out = [], seen = new Set(); let f = folderMap.get(id); while (f && !seen.has(f.id)) { seen.add(f.id); out.unshift(clean(f.name)); f = folderMap.get(f.parentId); } return out.join('/'); };
  const clock = t => { t = Math.max(0, Math.floor(t)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); };
  const srtTime = t => { const ms = Math.round(Math.max(0, t) * 1000); const p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
  const extOf = type => type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';

  // ---------- 1) 앱 복원용 전체 백업 ----------
  let settings = DEFAULT; try { settings = JSON.parse(localStorage.getItem('lens-settings') || '{}'); } catch { /* 기본값 */ }
  const manifest = { format: 'lecturelens-backup', version: 1, appVersion: '1.4.0', createdAt: Date.now(), settings: normalize(settings),
    folders: folders.map(f => pick(f, ['id', 'name', 'parentId', 'createdAt'])), sessions: [], transcripts: [], frames: [], chunks: [], attachments: [] };
  const backup = zipWriter(false), readable = zipWriter(true);
  let next = 0, skippedImages = 0;
  const attach = async (data, mime) => {
    const ext = mime === 'application/x-float32-le' ? 'f32' : mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : 'webp';
    const path = `data/${++next}.${ext}`;
    manifest.attachments.push({ path, bytes: data.length, mime, sha256: await sha256(data) }); backup.add(path, data); return path;
  };
  const usedNames = new Set();
  for (const [i, session] of sessions.entries()) {
    log(`(${i + 1}/${sessions.length}) ${session.name} 읽는 중…`);
    manifest.sessions.push({ ...pick(session, ['id', 'name', 'createdAt', 'updatedAt', 'status', 'duration', 'source', 'bytes', 'warning', 'showTimeline', 'folderId', 'expectedDuration', 'asrRate', 'imagesOptimized']), settings: normalize(session.settings) });
    const transcripts = (await bySession('transcripts', session.id)).sort((a, b) => a.start - b.start);
    manifest.transcripts.push(...transcripts.map(t => pick(t, ['id', 'sessionId', 'start', 'end', 'text'])));

    // 읽기용 폴더 이름
    let base = [folderPath(session.folderId), `${new Date(session.createdAt).toISOString().slice(0, 10)} ${clean(session.name)}`].filter(Boolean).join('/');
    for (let n = 2; usedNames.has(base); n++) base = base.replace(/( \(\d+\))?$/, ` (${n})`);
    usedNames.add(base);

    const frameRows = [];
    for (const key of await keysBySession('frames', session.id)) {
      const f = await get('frames', key); if (!f) continue;
      const row = pick(f, ['id', 'sessionId', 'sec', 'sceneId', 'type', 'ocr', 'ocrStatus']);
      if (typeof row.ocr !== 'string') row.ocr = '';
      for (const field of ['image', 'ocrImage']) {
        const blob = f[field]; if (!(blob instanceof Blob)) continue;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)) { skippedImages++; continue; }
        const bytes = new Uint8Array(await blob.arrayBuffer());
        row[field] = await attach(bytes, blob.type);
        if (field === 'image') readable.add(`${base}/사진/${String(frameRows.length + 1).padStart(3, '0')}_${clock(f.sec).replace(/:/g, '-')}.${extOf(blob.type)}`, bytes);
      }
      manifest.frames.push(row); frameRows.push(f);
    }
    for (const key of await keysBySession('chunks', session.id)) {
      const c = await get('chunks', key); if (!c) continue;
      const samples = c.samples instanceof Float32Array ? c.samples : new Float32Array(0);
      const row = pick(c, ['id', 'sessionId', 'start', 'duration', 'status', 'error']);
      if (samples.length) {
        const bytes = new Uint8Array(samples.length * 4), view = new DataView(bytes.buffer);
        for (let j = 0; j < samples.length; j++) view.setFloat32(j * 4, samples[j], true);
        row.samples = await attach(bytes, 'application/x-float32-le');
      }
      manifest.chunks.push(row);
    }

    // 읽기용 자막 파일
    const txt = transcripts.map(t => `[${clock(t.start)}] ${t.text}`).join('\n');
    const srt = transcripts.map((t, k) => `${k + 1}\n${srtTime(t.start)} --> ${srtTime(Math.max(t.end, t.start))}\n${t.text}\n`).join('\n');
    const events = [...transcripts.map(t => ({ sec: t.start, line: `**[${clock(t.start)}]** ${t.text}` })),
      ...frameRows.filter(f => f.image).map((f, k) => ({ sec: f.sec, line: `\n![장면 ${clock(f.sec)}](사진/${String(k + 1).padStart(3, '0')}_${clock(f.sec).replace(/:/g, '-')}.${extOf(f.image.type)})\n` }))]
      .sort((a, b) => a.sec - b.sec);
    const md = `# ${session.name}\n\n- 날짜: ${new Date(session.createdAt).toLocaleString('ko-KR')}\n- 길이: ${clock(session.duration || 0)}\n\n` + events.map(e => e.line).join('\n\n') + '\n';
    readable.add(`${base}/자막.txt`, enc.encode('﻿' + txt));
    readable.add(`${base}/자막.srt`, enc.encode('﻿' + srt));
    readable.add(`${base}/노트.md`, enc.encode(md));
  }
  backup.add('manifest.json', enc.encode(JSON.stringify(manifest)));

  const backupBlob = backup.blob(), readableBlob = readable.blob();
  download(backupBlob, `LectureLens-backup-${today}.zip`);
  setTimeout(() => download(readableBlob, `LectureLens-readable-${today}.zip`), 1500);
  const mb = b => (b.size / 1048576).toFixed(1) + 'MB';
  log(`완료! 강의 ${manifest.sessions.length}개 · 자막 ${manifest.transcripts.length}줄 · 사진 ${manifest.frames.length}장 · 미처리 음성 ${manifest.chunks.filter(c => c.samples).length}구간`);
  log(`전체 백업 ${mb(backupBlob)} / 읽기용 자료 ${mb(readableBlob)} 다운로드를 시작했습니다. (브라우저가 "여러 파일 다운로드"를 물으면 허용)`);
  if (skippedImages) log(`지원하지 않는 형식이라 건너뛴 이미지 ${skippedImages}개`);
  if (backupBlob.size > 1024 * 1048576) console.warn('[LectureLens 구출] 백업이 1GB를 넘어 앱에서 한 번에 복원되지 않을 수 있습니다. 읽기용 자료 ZIP은 그대로 사용할 수 있습니다.');
})().catch(e => console.error('[LectureLens 구출] 실패:', e));
