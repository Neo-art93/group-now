import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive,
  ArrowLeftRight,
  Check,
  ChevronRight,
  Eye,
  FileText,
  FileSpreadsheet,
  History,
  Import,
  Maximize,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Shuffle,
  Sparkles,
  Trash2,
  Undo2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { createGroups, validateManualGroups } from './grouping'
import { normalizeSeatForMatch, parseFirstWorksheet } from './excelImport'
import { removeClassroom } from './classroom'
import { buildRecordExportModel, recordExportBaseName } from './recordExport'
import type { RecordExportFormat } from './recordExport'
import type {
  AppData,
  Classroom,
  Constraints,
  DisplayMode,
  Group,
  GroupingRecord,
  PairConstraintType,
  Student,
} from './types'

const emptyData: AppData = {
  version: 1,
  schoolName: '',
  classes: [],
  records: [],
  settings: { muted: false, volume: 0.55, reduceMotion: false, displayMode: 'seat-name' },
}

type Page = 'classes' | 'setup' | 'result' | 'history'

interface ImportState {
  fileName: string
  headers: string[]
  rows: string[][]
  seatColumn: number
  nameColumn: number
}

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function classLabel(classroom: Classroom) {
  return `${classroom.schoolYear}學年度 ${classroom.semester} ${classroom.name}${classroom.subject ? `・${classroom.subject}` : ''}`
}

function studentLabel(student: Student, mode: DisplayMode) {
  if (mode === 'seat') return `${student.seat} 號`
  if (mode === 'name') return student.name || `${student.seat} 號`
  return student.name ? `${student.seat}　${student.name}` : `${student.seat} 號`
}

function playRevealSound(volume: number) {
  const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AudioContextClass) return
  const context = new AudioContextClass()
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(420, context.currentTime)
  oscillator.frequency.exponentialRampToValueAtTime(760, context.currentTime + 0.16)
  gain.gain.setValueAtTime(Math.max(0.01, volume * 0.16), context.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.24)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start()
  oscillator.stop(context.currentTime + 0.25)
}

export default function App() {
  const [data, setData] = useState<AppData>(emptyData)
  const [loaded, setLoaded] = useState(false)
  const [page, setPage] = useState<Page>('classes')
  const [activeClassId, setActiveClassId] = useState('')
  const [toast, setToast] = useState('')
  const [importState, setImportState] = useState<ImportState | null>(null)
  const [result, setResult] = useState<Group[]>([])
  const [revealed, setRevealed] = useState(0)
  const [isRevealing, setIsRevealing] = useState(false)
  const [manualAdjusted, setManualAdjusted] = useState(false)
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null)
  const [undoStack, setUndoStack] = useState<Group[][]>([])
  const [redoStack, setRedoStack] = useState<Group[][]>([])
  const [activityName, setActivityName] = useState('')
  const [groupSize, setGroupSize] = useState(4)
  const [presentIds, setPresentIds] = useState<string[]>([])
  const [sessionConstraints, setSessionConstraints] = useState<Constraints>({ pairs: [], balances: [] })
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Classroom | null>(null)
  const loadedRef = useRef(false)

  const activeClass = data.classes.find((item) => item.id === activeClassId)
  const studentsById = useMemo(
    () => new Map(activeClass?.students.map((student) => [student.id, student]) ?? []),
    [activeClass],
  )

  useEffect(() => {
    const load = async () => {
      try {
        const saved = window.groupNow
          ? await window.groupNow.loadData()
          : JSON.parse(localStorage.getItem('group-now-data') || 'null')
        if (saved) setData(saved)
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : '資料讀取失敗。')
      } finally {
        setLoaded(true)
        loadedRef.current = true
      }
    }
    void load()
  }, [])

  useEffect(() => {
    if (!loadedRef.current) return
    const timer = window.setTimeout(() => {
      if (window.groupNow) void window.groupNow.saveData(data).catch((saveError) => setError(String(saveError)))
      else localStorage.setItem('group-now-data', JSON.stringify(data))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [data])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!isRevealing) return
    if (revealed >= result.length) {
      setIsRevealing(false)
      return
    }
    const delay = data.settings.reduceMotion ? 80 : Math.max(450, 5200 / Math.max(result.length, 1))
    const timer = window.setTimeout(() => {
      setRevealed((current) => current + 1)
      if (!data.settings.muted) playRevealSound(data.settings.volume)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [isRevealing, revealed, result.length, data.settings])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'F11') {
        event.preventDefault()
        if (!document.fullscreenElement) void document.documentElement.requestFullscreen()
        else void document.exitFullscreen()
      }
      if (page === 'result' && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault()
        if (isRevealing) {
          setRevealed(result.length)
          setIsRevealing(false)
        } else if (revealed === 0) setIsRevealing(true)
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') undo()
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') redo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function updateSettings(patch: Partial<AppData['settings']>) {
    setData((current) => ({ ...current, settings: { ...current.settings, ...patch } }))
  }

  function confirmDeleteClassroom() {
    if (!deleteTarget) return
    setData((current) => removeClassroom(current, deleteTarget.id))
    if (activeClassId === deleteTarget.id) {
      setActiveClassId('')
      setImportState(null)
      setResult([])
      setPage('classes')
    }
    setToast(`已刪除班級「${deleteTarget.name}」；歷史紀錄已保留`)
    setDeleteTarget(null)
  }

  function createSeatClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const maxSeat = Number(form.get('maxSeat'))
    if (!name || !Number.isInteger(maxSeat) || maxSeat < 1 || maxSeat > 100) {
      setError('請輸入班級名稱，以及 1～100 的最大座號。')
      return
    }
    const classroom: Classroom = {
      id: uid('class'),
      schoolYear: String(form.get('schoolYear') ?? '').trim(),
      semester: String(form.get('semester') ?? '上學期'),
      name,
      subject: String(form.get('subject') ?? '').trim(),
      archived: false,
      students: Array.from({ length: maxSeat }, (_, index) => ({
        id: uid(`student-${index + 1}`),
        seat: String(index + 1),
        name: '',
        active: true,
        attributes: {},
      })),
      defaultConstraints: { pairs: [], balances: [] },
    }
    setData((current) => ({ ...current, classes: [...current.classes, classroom] }))
    setActiveClassId(classroom.id)
    setToast(`已建立 ${classroom.name}`)
    event.currentTarget.reset()
  }

  function openSetup(classroom: Classroom) {
    setActiveClassId(classroom.id)
    setPresentIds(classroom.students.filter((student) => student.active).map((student) => student.id))
    setSessionConstraints(structuredClone(classroom.defaultConstraints))
    const countToday = data.records.filter(
      (record) => record.classroomId === classroom.id && record.activityAt.slice(0, 10) === new Date().toISOString().slice(0, 10),
    ).length
    setActivityName(`${classroom.name}－${new Date().toLocaleDateString('sv-SE')}－第 ${countToday + 1} 次分組`)
    setResult([])
    setUndoStack([])
    setRedoStack([])
    setManualAdjusted(false)
    setPage('setup')
    setError('')
  }

  async function readExcel(file: File) {
    try {
      const parsed = await parseFirstWorksheet(await file.arrayBuffer())
      setImportState({
        fileName: `${file.name}・${parsed.sheetName}`,
        headers: parsed.headers,
        rows: parsed.rows,
        seatColumn: parsed.suggestedSeatColumn,
        nameColumn: parsed.suggestedNameColumn,
      })
      setError('')
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Excel 讀取失敗。')
    }
  }

  function commitImport() {
    if (!activeClass || !importState) return
    const incoming = importState.rows
      .map((row) => ({ seat: normalizeSeatForMatch(row[importState.seatColumn] ?? ''), name: row[importState.nameColumn]?.trim() }))
      .filter((row) => row.seat || row.name)
    const duplicateSeats = incoming.filter((row, index) => row.seat && incoming.findIndex((item) => item.seat === row.seat) !== index)
    if (duplicateSeats.length) {
      setError(`匯入中有重複座號：${[...new Set(duplicateSeats.map((row) => row.seat))].join('、')}`)
      return
    }
    setData((current) => ({
      ...current,
      classes: current.classes.map((classroom) => {
        if (classroom.id !== activeClass.id) return classroom
        const nextStudents = classroom.students.map((student) => ({ ...student, attributes: { ...student.attributes } }))
        for (const row of incoming) {
          const existing = nextStudents.find((student) => student.seat === row.seat)
          if (existing) existing.name = row.name
          else nextStudents.push({ id: uid('student'), seat: row.seat || String(nextStudents.length + 1), name: row.name, active: true, attributes: {} })
        }
        return { ...classroom, students: nextStudents.sort((a, b) => a.seat.localeCompare(b.seat, 'zh-Hant', { numeric: true })) }
      }),
    }))
    setImportState(null)
    setToast(`已匯入 ${incoming.length} 筆學生資料`)
  }

  function updateStudent(studentId: string, patch: Partial<Student>) {
    if (!activeClass) return
    setData((current) => ({
      ...current,
      classes: current.classes.map((classroom) =>
        classroom.id === activeClass.id
          ? { ...classroom, students: classroom.students.map((student) => (student.id === studentId ? { ...student, ...patch } : student)) }
          : classroom,
      ),
    }))
  }

  function addPairConstraint(type: PairConstraintType, first: string, second: string) {
    if (!first || !second || first === second) {
      setError('請選擇兩位不同的學生。')
      return
    }
    setSessionConstraints((current) => ({
      ...current,
      pairs: [...current.pairs, { id: uid('constraint'), type, studentIds: [first, second] }],
    }))
    setError('')
  }

  function addBalanceAttribute(attribute: string) {
    const trimmed = attribute.trim()
    if (!trimmed || sessionConstraints.balances.some((item) => item.attribute === trimmed)) return
    setSessionConstraints((current) => ({ ...current, balances: [...current.balances, { id: uid('balance'), attribute: trimmed }] }))
  }

  function runGrouping() {
    if (!activeClass) return
    const outcome = createGroups({
      students: activeClass.students,
      presentStudentIds: presentIds,
      groupSize,
      constraints: sessionConstraints,
    })
    if (!outcome.ok) {
      setError(outcome.error ?? '無法完成分組。')
      return
    }
    setResult(outcome.groups)
    setRevealed(0)
    setIsRevealing(true)
    setManualAdjusted(false)
    setUndoStack([])
    setRedoStack([])
    setPage('result')
    setError(outcome.notes.join(' '))
  }

  function pushResult(next: Group[]) {
    setUndoStack((stack) => [...stack, structuredClone(result)])
    setRedoStack([])
    setResult(next)
    setManualAdjusted(true)
  }

  function undo() {
    if (!undoStack.length || page !== 'result') return
    const previous = undoStack[undoStack.length - 1]
    setRedoStack((stack) => [...stack, structuredClone(result)])
    setUndoStack((stack) => stack.slice(0, -1))
    setResult(previous)
  }

  function redo() {
    if (!redoStack.length || page !== 'result') return
    const next = redoStack[redoStack.length - 1]
    setUndoStack((stack) => [...stack, structuredClone(result)])
    setRedoStack((stack) => stack.slice(0, -1))
    setResult(next)
  }

  function moveStudent(studentId: string, destinationGroupId: string) {
    const source = result.find((group) => group.studentIds.includes(studentId))
    if (!source || source.id === destinationGroupId) return
    pushResult(result.map((group) => {
      if (group.id === source.id) return { ...group, studentIds: group.studentIds.filter((id) => id !== studentId) }
      if (group.id === destinationGroupId) return { ...group, studentIds: [...group.studentIds, studentId] }
      return group
    }))
  }

  function selectForSwap(studentId: string) {
    if (!selectedStudent) {
      setSelectedStudent(studentId)
      return
    }
    if (selectedStudent === studentId) {
      setSelectedStudent(null)
      return
    }
    const firstGroup = result.find((group) => group.studentIds.includes(selectedStudent))
    const secondGroup = result.find((group) => group.studentIds.includes(studentId))
    if (!firstGroup || !secondGroup || firstGroup.id === secondGroup.id) {
      setSelectedStudent(null)
      return
    }
    pushResult(result.map((group) => ({
      ...group,
      studentIds: group.studentIds.map((id) => {
        if (group.id === firstGroup.id && id === selectedStudent) return studentId
        if (group.id === secondGroup.id && id === studentId) return selectedStudent
        return id
      }),
    })))
    setSelectedStudent(null)
  }

  function saveRecord() {
    if (!activeClass) return
    const warnings = validateManualGroups(result, sessionConstraints)
    if (warnings.length && !window.confirm(`${warnings.join('\n')}\n\n仍要覆寫限制並儲存嗎？`)) return
    const now = new Date()
    const record: GroupingRecord = {
      id: uid('record'),
      classroomId: activeClass.id,
      classroomLabel: classLabel(activeClass),
      activityName: activityName.trim() || `${activeClass.name}－${now.toLocaleDateString('sv-SE')}－分組`,
      activityAt: now.toISOString(),
      createdAt: now.toISOString(),
      groupSize,
      presentStudentIds: [...presentIds],
      absentStudentIds: activeClass.students.filter((student) => student.active && !presentIds.includes(student.id)).map((student) => student.id),
      studentSnapshot: structuredClone(activeClass.students),
      constraints: structuredClone(sessionConstraints),
      groups: structuredClone(result),
      manuallyAdjusted: manualAdjusted,
      overrides: warnings,
    }
    setData((current) => ({ ...current, records: [record, ...current.records] }))
    setToast('正式分組紀錄已儲存')
    setPage('history')
  }

  async function exportGroupingRecord(record: GroupingRecord, format: RecordExportFormat) {
    if (!window.groupNow?.exportRecord) {
      setError('請使用 Windows 可攜版匯出分組名單。')
      return
    }
    try {
      const response = await window.groupNow.exportRecord({
        format,
        model: buildRecordExportModel(record, data.schoolName),
        baseName: recordExportBaseName(record),
      })
      if (!response.canceled) setToast(`已匯出 ${format === 'xlsx' ? 'Excel' : 'PDF'}：${response.fileName || '分組名單'}`)
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : '分組名單匯出失敗。')
    }
  }

  if (!loaded) return <div className="loading"><Sparkles /> 正在準備分組工具…</div>

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setPage('classes')}>
          <span className="brand-mark"><Shuffle size={24} /></span>
          <span><strong>分組一下！</strong><small>{data.schoolName || '快速、公平、好上手'}</small></span>
        </button>
        <nav>
          <button className={page === 'classes' ? 'active' : ''} onClick={() => setPage('classes')}><Users size={18} />班級</button>
          <button className={page === 'history' ? 'active' : ''} onClick={() => setPage('history')}><History size={18} />歷史</button>
        </nav>
        <div className="quick-settings">
          <button className="icon-button" title="切換音效" onClick={() => updateSettings({ muted: !data.settings.muted })}>
            {data.settings.muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button className="icon-button" title="全螢幕 F11" onClick={() => void document.documentElement.requestFullscreen()}><Maximize /></button>
        </div>
      </header>

      <main>
        {error && <div className="alert" role="alert"><span>{error}</span><button onClick={() => setError('')}>×</button></div>}
        {toast && <div className="toast"><Check size={18} />{toast}</div>}

        {page === 'classes' && (
          <ClassesPage
            data={data}
            activeClass={activeClass}
            setData={setData}
            setActiveClassId={setActiveClassId}
            createSeatClass={createSeatClass}
            openSetup={openSetup}
            readExcel={readExcel}
            importState={importState}
            setImportState={setImportState}
            commitImport={commitImport}
            updateStudent={updateStudent}
            requestDeleteClassroom={setDeleteTarget}
          />
        )}

        {page === 'setup' && activeClass && (
          <SetupPage
            classroom={activeClass}
            activityName={activityName}
            setActivityName={setActivityName}
            groupSize={groupSize}
            setGroupSize={setGroupSize}
            presentIds={presentIds}
            setPresentIds={setPresentIds}
            constraints={sessionConstraints}
            setConstraints={setSessionConstraints}
            addPairConstraint={addPairConstraint}
            addBalanceAttribute={addBalanceAttribute}
            updateStudent={updateStudent}
            runGrouping={runGrouping}
            goBack={() => setPage('classes')}
          />
        )}

        {page === 'result' && activeClass && (
          <ResultPage
            classroom={activeClass}
            result={result}
            revealed={revealed}
            isRevealing={isRevealing}
            displayMode={data.settings.displayMode}
            setDisplayMode={(displayMode) => updateSettings({ displayMode })}
            selectedStudent={selectedStudent}
            studentsById={studentsById}
            moveStudent={moveStudent}
            selectForSwap={selectForSwap}
            warnings={validateManualGroups(result, sessionConstraints)}
            undo={undo}
            redo={redo}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            skip={() => { setRevealed(result.length); setIsRevealing(false) }}
            reveal={() => { setRevealed(0); setIsRevealing(true) }}
            saveRecord={saveRecord}
            goBack={() => setPage('setup')}
          />
        )}

        {page === 'history' && <HistoryPage data={data} onExport={exportGroupingRecord} />}
      </main>

      {deleteTarget && (
        <div className="modal-backdrop">
          <section className="modal delete-class-modal" role="dialog" aria-modal="true" aria-labelledby="delete-class-title">
            <span className="eyebrow danger">刪除班級</span>
            <h2 id="delete-class-title">確定刪除「{deleteTarget.name}」？</h2>
            <div className="delete-class-summary"><strong>{classLabel(deleteTarget)}</strong><span>{deleteTarget.students.filter((student) => student.active).length} 人</span></div>
            <p>班級名單與分組限制設定將會刪除，程式內無法復原。</p>
            <div className="history-kept"><History size={19} /><span>既有分組歷史紀錄會完整保留。</span></div>
            <div className="modal-actions">
              <button className="ghost" onClick={() => setDeleteTarget(null)}>取消</button>
              <button className="danger-button" onClick={confirmDeleteClassroom}><Trash2 size={18} />確認刪除班級</button>
            </div>
          </section>
        </div>
      )}

      {!data.schoolName && <Onboarding data={data} setData={setData} />}
    </div>
  )
}

function Onboarding({ data, setData }: { data: AppData; setData: React.Dispatch<React.SetStateAction<AppData>> }) {
  const [schoolName, setSchoolName] = useState('')
  return (
    <div className="modal-backdrop">
      <section className="modal onboarding">
        <span className="eyebrow">歡迎使用</span>
        <h1>準備好，讓分組更俐落。</h1>
        <p>資料只會保存在這個程式資料夾。USB 內將包含學生個人資料，請妥善保管。</p>
        <label>學校名稱<input autoFocus value={schoolName} onChange={(event) => setSchoolName(event.target.value)} placeholder="例如：晨光高中" /></label>
        <button className="primary" disabled={!schoolName.trim()} onClick={() => setData({ ...data, schoolName: schoolName.trim() })}>
          開始使用 <ChevronRight size={18} />
        </button>
      </section>
    </div>
  )
}

interface ClassesPageProps {
  data: AppData
  activeClass?: Classroom
  setData: React.Dispatch<React.SetStateAction<AppData>>
  setActiveClassId: (id: string) => void
  createSeatClass: (event: React.FormEvent<HTMLFormElement>) => void
  openSetup: (classroom: Classroom) => void
  readExcel: (file: File) => Promise<void>
  importState: ImportState | null
  setImportState: React.Dispatch<React.SetStateAction<ImportState | null>>
  commitImport: () => void
  updateStudent: (studentId: string, patch: Partial<Student>) => void
  requestDeleteClassroom: (classroom: Classroom) => void
}

function ClassesPage(props: ClassesPageProps) {
  const { data, activeClass, setActiveClassId, createSeatClass, openSetup, readExcel, importState, setImportState, commitImport, updateStudent, requestDeleteClassroom } = props
  return (
    <div className="page-grid">
      <section className="hero-panel">
        <span className="eyebrow">班級控制台</span>
        <h1>今天，要怎麼分？</h1>
        <p>選擇班級後，確認出席、設定人數與限制，就能開始。</p>
        <div className="class-grid">
          {data.classes.filter((item) => !item.archived).map((classroom) => (
            <article className={`class-card ${activeClass?.id === classroom.id ? 'selected' : ''}`} key={classroom.id} onClick={() => setActiveClassId(classroom.id)}>
              <div className="class-icon"><Users /></div>
              <div><h3>{classroom.name}</h3><p>{classroom.schoolYear}學年度・{classroom.semester}{classroom.subject ? `・${classroom.subject}` : ''}</p></div>
              <strong>{classroom.students.filter((student) => student.active).length}<small> 人</small></strong>
              <div className="class-card-actions">
                <button className="class-delete-button" aria-label={`刪除班級 ${classroom.name}`} title={`刪除班級 ${classroom.name}`} onClick={(event) => { event.stopPropagation(); requestDeleteClassroom(classroom) }}><Trash2 size={16} />刪除</button>
                <button className="primary compact" onClick={(event) => { event.stopPropagation(); openSetup(classroom) }}>開始分組 <ChevronRight size={17} /></button>
              </div>
            </article>
          ))}
          {!data.classes.length && <div className="empty-state"><Sparkles /><h3>先建立第一個班級</h3><p>沒有正式名單也沒關係，可以先用座號開始。</p></div>}
        </div>
      </section>

      <aside className="side-stack">
        <section className="panel">
          <div className="panel-title"><Plus /><div><h2>快速建立班級</h2><p>先用座號，姓名之後再補。</p></div></div>
          <form className="form-grid" onSubmit={createSeatClass}>
            <label>學年度<input name="schoolYear" defaultValue="115" required /></label>
            <label>學期<select name="semester" defaultValue="上學期"><option>上學期</option><option>下學期</option></select></label>
            <label className="wide">班級名稱<input name="name" placeholder="例如：高一 3 班" required /></label>
            <label>科目（選填）<input name="subject" placeholder="化學" /></label>
            <label>最大座號<input name="maxSeat" type="number" min="1" max="100" defaultValue="32" required /></label>
            <button className="primary wide" type="submit"><Plus size={18} />建立班級</button>
          </form>
        </section>

        <section className="panel">
          <div className="panel-title"><Import /><div><h2>匯入 Excel 名單</h2><p>先選班級，再選擇檔案。</p></div></div>
          <label className={`file-drop ${!activeClass ? 'disabled' : ''}`}>
            <FileSpreadsheet />
            <span>{activeClass ? `匯入到 ${activeClass.name}` : '請先選擇班級'}</span>
            <input type="file" accept=".xlsx,.xls" disabled={!activeClass} onChange={(event) => event.target.files?.[0] && void readExcel(event.target.files[0])} />
          </label>
        </section>

        {activeClass && (
          <section className="panel roster-panel">
            <div className="panel-title"><Settings2 /><div><h2>{activeClass.name} 名單</h2><p>可直接補上或修正姓名。</p></div></div>
            <div className="roster-list">
              {activeClass.students.map((student) => (
                <div className="roster-row" key={student.id}>
                  <input className="seat-input" value={student.seat} onChange={(event) => updateStudent(student.id, { seat: event.target.value })} aria-label="座號" />
                  <input value={student.name} onChange={(event) => updateStudent(student.id, { name: event.target.value })} placeholder={`${student.seat} 號學生`} aria-label="姓名" />
                  <button className={`status-dot ${student.active ? 'on' : ''}`} title={student.active ? '停用學生' : '啟用學生'} onClick={() => updateStudent(student.id, { active: !student.active })} />
                </div>
              ))}
            </div>
          </section>
        )}
      </aside>

      {importState && (
        <div className="modal-backdrop">
          <section className="modal import-modal">
            <span className="eyebrow">匯入預覽</span>
            <h2>{importState.fileName}</h2>
            <div className="mapping-row">
              <label>座號欄<select value={importState.seatColumn} onChange={(event) => setImportState({ ...importState, seatColumn: Number(event.target.value) })}>{importState.headers.map((header, index) => <option value={index} key={index}>{header}</option>)}</select></label>
              <label>姓名欄<select value={importState.nameColumn} onChange={(event) => setImportState({ ...importState, nameColumn: Number(event.target.value) })}>{importState.headers.map((header, index) => <option value={index} key={index}>{header}</option>)}</select></label>
            </div>
            <div className="import-table-wrap">
              <table><thead><tr><th>座號</th><th>姓名</th></tr></thead><tbody>
                {importState.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    <td><input value={row[importState.seatColumn] ?? ''} onChange={(event) => { const rows = structuredClone(importState.rows); rows[rowIndex][importState.seatColumn] = event.target.value; setImportState({ ...importState, rows }) }} /></td>
                    <td><input value={row[importState.nameColumn] ?? ''} onChange={(event) => { const rows = structuredClone(importState.rows); rows[rowIndex][importState.nameColumn] = event.target.value; setImportState({ ...importState, rows }) }} /></td>
                  </tr>
                ))}
              </tbody></table>
            </div>
            <div className="modal-actions"><button className="ghost" onClick={() => setImportState(null)}>取消</button><button className="primary" onClick={commitImport}><Check size={18} />確認匯入</button></div>
          </section>
        </div>
      )}
    </div>
  )
}

interface SetupPageProps {
  classroom: Classroom
  activityName: string
  setActivityName: (value: string) => void
  groupSize: number
  setGroupSize: (value: number) => void
  presentIds: string[]
  setPresentIds: React.Dispatch<React.SetStateAction<string[]>>
  constraints: Constraints
  setConstraints: React.Dispatch<React.SetStateAction<Constraints>>
  addPairConstraint: (type: PairConstraintType, first: string, second: string) => void
  addBalanceAttribute: (attribute: string) => void
  updateStudent: (studentId: string, patch: Partial<Student>) => void
  runGrouping: () => void
  goBack: () => void
}

function SetupPage(props: SetupPageProps) {
  const { classroom, activityName, setActivityName, groupSize, setGroupSize, presentIds, setPresentIds, constraints, setConstraints, addPairConstraint, addBalanceAttribute, updateStudent, runGrouping, goBack } = props
  const activeStudents = classroom.students.filter((student) => student.active)
  const [pairType, setPairType] = useState<PairConstraintType>('apart')
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [attributeName, setAttributeName] = useState('程度')
  const estimatedGroups = presentIds.length ? Math.ceil(presentIds.length / Math.max(groupSize, 1)) : 0

  return (
    <div className="workflow-page">
      <button className="back-button" onClick={goBack}>‹ 返回班級</button>
      <div className="workflow-heading"><div><span className="eyebrow">分組設定</span><h1>{classroom.name}</h1></div><div className="estimate"><strong>{presentIds.length}</strong> 人出席 <span>→</span> <strong>{estimatedGroups}</strong> 組</div></div>
      <div className="setup-columns">
        <section className="panel setup-main">
          <h2>1　這次要怎麼分？</h2>
          <label>活動名稱<input value={activityName} onChange={(event) => setActivityName(event.target.value)} /></label>
          <div className="group-size-row"><span>每組人數</span>{[2, 3, 4, 5, 6, 8, 10].map((size) => <button className={groupSize === size ? 'active' : ''} onClick={() => setGroupSize(size)} key={size}>{size}</button>)}<input type="number" min="1" max={Math.max(1, presentIds.length)} value={groupSize} onChange={(event) => setGroupSize(Number(event.target.value))} /></div>

          <div className="section-heading"><div><h2>2　確認出席</h2><p>預設全選，點卡片切換出缺席。</p></div><div><button className="text-button" onClick={() => setPresentIds(activeStudents.map((student) => student.id))}>全選</button><button className="text-button" onClick={() => setPresentIds([])}>全不選</button></div></div>
          <div className="attendance-grid">
            {activeStudents.map((student) => {
              const present = presentIds.includes(student.id)
              return <button className={`attendance-card ${present ? 'present' : ''}`} key={student.id} onClick={() => setPresentIds((ids) => present ? ids.filter((id) => id !== student.id) : [...ids, student.id])}><span>{student.seat}</span><strong>{student.name || `${student.seat} 號`}</strong><small>{present ? '出席' : '缺席'}</small></button>
            })}
          </div>
        </section>

        <aside className="panel constraints-panel">
          <div className="panel-title"><Settings2 /><div><h2>3　特定限制</h2><p>未設定時就是完全隨機。</p></div></div>
          <div className="constraint-builder">
            <select value={pairType} onChange={(event) => setPairType(event.target.value as PairConstraintType)}><option value="apart">不可同組</option><option value="together">必須同組</option></select>
            <select value={first} onChange={(event) => setFirst(event.target.value)}><option value="">選擇學生</option>{activeStudents.map((student) => <option value={student.id} key={student.id}>{student.seat} {student.name}</option>)}</select>
            <select value={second} onChange={(event) => setSecond(event.target.value)}><option value="">選擇學生</option>{activeStudents.map((student) => <option value={student.id} key={student.id}>{student.seat} {student.name}</option>)}</select>
            <button className="secondary" onClick={() => { addPairConstraint(pairType, first, second); setFirst(''); setSecond('') }}><Plus size={16} />加入限制</button>
          </div>
          <div className="constraint-list">
            {constraints.pairs.map((constraint) => (
              <div className={`constraint-chip ${constraint.type}`} key={constraint.id}><span>{constraint.type === 'apart' ? '不可同組' : '必須同組'}：{constraint.studentIds.map((id) => classroom.students.find((student) => student.id === id)?.name || classroom.students.find((student) => student.id === id)?.seat).join(' ＋ ')}</span><button onClick={() => setConstraints((current) => ({ ...current, pairs: current.pairs.filter((item) => item.id !== constraint.id) }))}><Trash2 size={14} /></button></div>
            ))}
          </div>

          <hr />
          <h3>自訂屬性平均</h3>
          <div className="attribute-add"><input value={attributeName} onChange={(event) => setAttributeName(event.target.value)} placeholder="例如：程度" /><button className="secondary" onClick={() => addBalanceAttribute(attributeName)}><Plus size={16} />加入</button></div>
          {constraints.balances.map((balance) => (
            <div className="attribute-block" key={balance.id}>
              <div className="attribute-title"><strong>{balance.attribute}</strong><button onClick={() => setConstraints((current) => ({ ...current, balances: current.balances.filter((item) => item.id !== balance.id) }))}><Trash2 size={14} /></button></div>
              <div className="attribute-students">
                {activeStudents.map((student) => <label key={student.id}><span>{student.seat} {student.name || '號'}</span><input value={student.attributes[balance.attribute] ?? ''} placeholder="A / B / C" onChange={(event) => updateStudent(student.id, { attributes: { ...student.attributes, [balance.attribute]: event.target.value } })} /></label>)}
              </div>
            </div>
          ))}
          <button className="launch-button" onClick={runGrouping}><Shuffle size={22} />開始分組<span>平均分成 {estimatedGroups} 組</span></button>
        </aside>
      </div>
    </div>
  )
}

interface ResultPageProps {
  classroom: Classroom
  result: Group[]
  revealed: number
  isRevealing: boolean
  displayMode: DisplayMode
  setDisplayMode: (mode: DisplayMode) => void
  selectedStudent: string | null
  studentsById: Map<string, Student>
  moveStudent: (studentId: string, destinationGroupId: string) => void
  selectForSwap: (studentId: string) => void
  warnings: string[]
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  skip: () => void
  reveal: () => void
  saveRecord: () => void
  goBack: () => void
}

function ResultPage(props: ResultPageProps) {
  const { classroom, result, revealed, isRevealing, displayMode, setDisplayMode, selectedStudent, studentsById, moveStudent, selectForSwap, warnings, undo, redo, canUndo, canRedo, skip, reveal, saveRecord, goBack } = props
  return (
    <div className="result-page">
      <div className="result-toolbar">
        <div><span className="eyebrow">{isRevealing ? '正在揭曉' : '分組完成'}</span><h1>{classroom.name}</h1></div>
        <div className="toolbar-actions">
          <select value={displayMode} onChange={(event) => setDisplayMode(event.target.value as DisplayMode)}><option value="seat-name">座號＋姓名</option><option value="name">僅姓名</option><option value="seat">僅座號</option></select>
          <button className="icon-button bordered" disabled={!canUndo} onClick={undo} title="復原"><Undo2 /></button>
          <button className="icon-button bordered" disabled={!canRedo} onClick={redo} title="重做"><RotateCcw /></button>
          <button className="secondary" onClick={reveal}><Play size={17} />重新揭曉</button>
          <button className="primary" onClick={saveRecord}><Save size={17} />確認並儲存</button>
        </div>
      </div>
      {warnings.length > 0 && <div className="warning-strip">{warnings.join('　')}</div>}
      <div className="groups-board">
        {result.map((group, index) => (
          <section
            className={`group-card accent-${index % 5} ${index < revealed ? 'revealed' : ''}`}
            key={group.id}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => moveStudent(event.dataTransfer.getData('student-id'), group.id)}
          >
            <header><span>{String(index + 1).padStart(2, '0')}</span><h2>{group.name}</h2><small>{group.studentIds.length} 人</small></header>
            <div className="group-members">
              {group.studentIds.map((studentId) => {
                const student = studentsById.get(studentId)
                if (!student) return null
                return <button draggable className={`student-card ${selectedStudent === studentId ? 'selected' : ''}`} key={studentId} onDragStart={(event) => event.dataTransfer.setData('student-id', studentId)} onClick={() => selectForSwap(studentId)}>{studentLabel(student, displayMode)}</button>
              })}
            </div>
          </section>
        ))}
      </div>
      {isRevealing && <button className="skip-reveal" onClick={skip}>立即顯示全部 <ChevronRight /></button>}
      {!isRevealing && <div className="result-help"><ArrowLeftRight size={18} />拖曳卡片移動學生，或依序點選兩位學生交換。<button className="text-button" onClick={goBack}>返回修改條件</button></div>}
    </div>
  )
}

function HistoryPage({ data, onExport }: { data: AppData; onExport: (record: GroupingRecord, format: RecordExportFormat) => Promise<void> }) {
  const [expandedId, setExpandedId] = useState(data.records[0]?.id ?? '')
  const [exporting, setExporting] = useState('')

  async function handleExport(record: GroupingRecord, format: RecordExportFormat) {
    setExporting(`${record.id}-${format}`)
    try {
      await onExport(record, format)
    } finally {
      setExporting('')
    }
  }

  return (
    <div className="history-page">
      <span className="eyebrow">正式紀錄</span>
      <h1>每一次分組，都找得到。</h1>
      <p className="history-lead">展開名單可再次投影給學生查看，也可以匯出 Excel 或 PDF 留存與分享。</p>
      <div className="record-list">
        {data.records.map((record) => {
          const exportModel = buildRecordExportModel(record, data.schoolName)
          const expanded = expandedId === record.id
          return (
            <article className={`record-card ${expanded ? 'expanded' : ''}`} key={record.id}>
              <div className="record-date"><strong>{new Date(record.activityAt).getDate()}</strong><span>{new Date(record.activityAt).toLocaleDateString('zh-TW', { month: 'short' })}</span></div>
              <div className="record-info"><h3>{record.activityName}</h3><p>{record.classroomLabel}・{exportModel.presentCount} 人・{record.groups.length} 組</p>{record.overrides.length > 0 && <small>含人工覆寫</small>}</div>
              <div className="record-groups">{record.groups.map((group) => <span key={group.id}>{group.name}<strong>{group.studentIds.length}</strong></span>)}</div>
              <div className="record-actions">
                <button className="secondary compact" aria-expanded={expanded} onClick={() => setExpandedId(expanded ? '' : record.id)}><Eye size={15} />{expanded ? '收合名單' : '查看名單'}</button>
                <button className="secondary compact" disabled={Boolean(exporting)} onClick={() => void handleExport(record, 'xlsx')}><FileSpreadsheet size={15} />{exporting === `${record.id}-xlsx` ? '匯出中…' : 'Excel'}</button>
                <button className="secondary compact" disabled={Boolean(exporting)} onClick={() => void handleExport(record, 'pdf')}><FileText size={15} />{exporting === `${record.id}-pdf` ? '匯出中…' : 'PDF'}</button>
              </div>
              {expanded && (
                <div className="record-roster" role="region" aria-label={`${record.activityName}分組名單`}>
                  {exportModel.groups.map((group, groupIndex) => (
                    <section className={`record-roster-group accent-${groupIndex % 5}`} key={`${record.id}-${group.name}-${groupIndex}`}>
                      <header><h4>{group.name}</h4><span>{group.members.length} 人</span></header>
                      <ol>{group.members.map((member, memberIndex) => <li key={`${member.seat}-${member.name}-${memberIndex}`}><strong>{member.seat || '—'}</strong><span>{member.name || `${member.seat} 號`}</span></li>)}</ol>
                    </section>
                  ))}
                </div>
              )}
            </article>
          )
        })}
        {!data.records.length && <div className="empty-state"><Archive /><h3>還沒有正式紀錄</h3><p>完成分組並按下「確認並儲存」後，紀錄會出現在這裡。</p></div>}
      </div>
    </div>
  )
}
