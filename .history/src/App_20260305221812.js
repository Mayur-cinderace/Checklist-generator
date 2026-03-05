import { useState, useEffect, useRef } from 'react';
import {
  fetchAllChecklists,
  insertChecklist, updateChecklistTitle, deleteChecklistById,
  insertTask, insertManyTasks,
  updateTaskCompleted, updateTaskText, updateTaskOrder,
  deleteTaskById, deleteManyTasks,
} from './db';

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const uid = () => Math.random().toString(36).slice(2, 10);
const ts  = () => new Date().toISOString();

function parseBulk(raw) {
  return raw.split('\n')
    .map(l => l.trim()).filter(Boolean)
    .map(line => {
      if (/^[A-Za-z][\w\s&/()-]+:$/.test(line))
        return { type: 'section', text: line.replace(/:$/, '') };
      const text = line.replace(/^(\d+[.)]\s*|[-*\u2022]\s*)/, '').trim();
      return text ? { type: 'task', text } : null;
    }).filter(Boolean);
}

// ─────────────────────────────────────────────────────────────────────────────
// TEMPLATES
// ─────────────────────────────────────────────────────────────────────────────
const TEMPLATES = {
  '🚀 Project Setup':  ['Install Node.js','Init git repo','Setup database','Configure .env','Install dependencies','Write README','Add CI pipeline','Deploy to staging'],
  '✈️ Travel Packing': ['Passport & ID','Book flights','Book hotel','Phone charger','Travel adapter','Toiletries','Medications','Local currency','Travel insurance','Notify bank'],
  '📚 Exam Prep':      ['Review lecture notes','Practice past papers','Make summary sheets','Join study group','Prepare stationery','Rest night before'],
  '🌅 Daily Routine':  ['Morning exercise','Healthy breakfast','Check emails','Deep work block','Lunch break','Afternoon tasks','Review tomorrow','Wind-down'],
  '🏠 Home Move':      ['Hire movers','Pack by room','Label all boxes','Notify utilities','Update address','Clean old place','Setup internet'],
  '🎯 Product Launch': ['Define target audience','Finalise MVP','QA & bug fixes','Write launch copy','Setup analytics','Prepare social posts','Email newsletter','Monitor post-launch'],
};

// ─────────────────────────────────────────────────────────────────────────────
// AI
// ─────────────────────────────────────────────────────────────────────────────
async function aiGenerate(topic) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      messages: [{ role: 'user', content:
        `Create a detailed actionable checklist for: "${topic}".
Respond with ONLY valid JSON (no markdown, no extra text):
{"title":"<concise title>","sections":[{"name":"<section>","tasks":["task1","task2",...]}]}
Use 2-4 sections, 3-6 tasks each. Be specific and practical.` }]
    })
  });
  const data = await res.json();
  const text = (data.content || []).map(b => b.text || '').join('');
  return JSON.parse(text.replace(/```json|```/g, '').trim());
}

// ─────────────────────────────────────────────────────────────────────────────
// DESIGN TOKENS — "Warm Obsidian" theme
// Deep warm blacks, amber accents, Bricolage Grotesque + Instrument Sans
// ─────────────────────────────────────────────────────────────────────────────
const C = {
  bg:         '#0e0c0a',
  bgCard:     '#161412',
  bgHover:    '#1c1917',
  bgActive:   '#221e1a',
  border:     '#2a2520',
  borderHi:   '#3d3630',
  accent:     '#f59e0b',
  accentSoft: 'rgba(245,158,11,0.15)',
  text:       '#f0ebe4',
  textMid:    '#a09080',
  textDim:    '#5a4f44',
  textFaint:  '#2e2820',
  green:      '#34d399',
  red:        '#f87171',
  blue:       '#60a5fa',
};

// ─────────────────────────────────────────────────────────────────────────────
// ICONS
// ─────────────────────────────────────────────────────────────────────────────
const PATHS = {
  plus:     <path d="M12 5v14M5 12h14" strokeWidth="2.2" strokeLinecap="round"/>,
  trash:    <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></>,
  check:    <polyline points="20 6 9 17 4 12" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>,
  edit:     <><path d="M11 4H4a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/></>,
  x:        <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
  chevD:    <polyline points="6 9 12 15 18 9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>,
  chevR:    <polyline points="9 18 15 12 9 6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>,
  chevL:    <polyline points="15 18 9 12 15 6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>,
  list:     <><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="18" r="1" fill="currentColor" stroke="none"/></>,
  sparkles: <><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4" strokeLinecap="round"/></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
  search:   <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
  grip:     <><circle cx="8" cy="7" r="1.2" fill="currentColor" stroke="none"/><circle cx="16" cy="7" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="16" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="17" r="1.2" fill="currentColor" stroke="none"/><circle cx="16" cy="17" r="1.2" fill="currentColor" stroke="none"/></>,
  copy:     <><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>,
  json:     <><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></>,
  menu:     <><line x1="3" y1="7" x2="21" y2="7"/><line x1="3" y1="14" x2="15" y2="14"/></>,
  layers:   <><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></>,
};

function Icon({ n, size = 16, color, style: st = {} }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color || 'currentColor'} strokeWidth="1.8"
      style={{ display:'inline-block', flexShrink:0, verticalAlign:'middle', ...st }}>
      {PATHS[n]}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// UI COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────

function ProgressRing({ done, total, size = 52 }) {
  const pct   = total === 0 ? 0 : done / total;
  const r     = (size - 7) / 2;
  const circ  = 2 * Math.PI * r;
  const color = pct === 1 ? C.green : pct >= 0.6 ? C.accent : C.blue;
  return (
    <svg width={size} height={size} style={{ transform:'rotate(-90deg)', flexShrink:0 }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={C.border} strokeWidth="5.5"/>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth="5.5"
        strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)}
        strokeLinecap="round"
        style={{ transition:'stroke-dashoffset 0.6s cubic-bezier(.4,0,.2,1), stroke 0.3s' }}/>
    </svg>
  );
}

function ProgressBar({ done, total }) {
  const pct   = total === 0 ? 0 : Math.round((done / total) * 100);
  const color = pct === 100 ? C.green : pct >= 60 ? C.accent : C.blue;
  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:11.5,
        color: C.textMid, marginBottom:7 }}>
        <span>{done} of {total} complete</span>
        <span style={{ fontWeight:700, color }}>{pct}%</span>
      </div>
      <div style={{ background: C.border, borderRadius:99, height:5, overflow:'hidden' }}>
        <div style={{ width:`${pct}%`, height:'100%', borderRadius:99,
          background:`linear-gradient(90deg,${color}bb,${color})`,
          transition:'width 0.6s cubic-bezier(.4,0,.2,1)',
          boxShadow: pct > 0 ? `0 0 8px ${color}66` : 'none' }}/>
      </div>
    </div>
  );
}

function Checkbox({ checked, onChange }) {
  return (
    <button onClick={onChange} style={{
      width:22, height:22, minWidth:22, borderRadius:6,
      border:`1.5px solid ${checked ? C.accent : C.borderHi}`,
      background: checked ? C.accent : 'transparent',
      display:'flex', alignItems:'center', justifyContent:'center',
      cursor:'pointer', transition:'all 0.18s', flexShrink:0,
      boxShadow: checked ? `0 0 14px ${C.accentSoft}` : 'none',
    }}>
      {checked && <Icon n="check" size={12} color={C.bg}/>}
    </button>
  );
}

function TaskRow({ task, onToggle, onDelete, onEdit, onDragStart, onDragEnter, onDragEnd }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal]         = useState(task.text);
  const inputRef              = useRef();

  useEffect(() => { if (editing) inputRef.current?.focus(); }, [editing]);
  useEffect(() => { setVal(task.text); }, [task.text]);

  function commit() {
    const v = val.trim();
    if (v && v !== task.text) onEdit(v);
    setEditing(false);
  }

  return (
    <div draggable
      onDragStart={onDragStart} onDragEnter={onDragEnter}
      onDragEnd={onDragEnd}     onDragOver={e => e.preventDefault()}
      className="task-row"
      style={{
        display:'flex', alignItems:'center', gap:10,
        padding:'10px 12px', borderRadius:10, marginBottom:4,
        background: task.completed ? 'transparent' : C.bgCard,
        border:`1px solid ${task.completed ? C.textFaint : C.border}`,
        opacity: task.completed ? 0.5 : 1, transition:'all 0.18s', cursor:'grab',
      }}>
      <span style={{ color: C.textFaint, lineHeight:0, cursor:'grab', flexShrink:0 }}><Icon n="grip" size={14}/></span>
      <Checkbox checked={task.completed} onChange={onToggle}/>
      {editing
        ? <input ref={inputRef} value={val}
            onChange={e => setVal(e.target.value)}
            onBlur={commit}
            onKeyDown={e => { if (e.key==='Enter') commit(); if (e.key==='Escape') { setVal(task.text); setEditing(false); }}}
            style={{ flex:1, background:'transparent', border:'none', outline:'none',
              color: C.text, fontSize:13.5, fontFamily:'inherit' }}/>
        : <span onDoubleClick={() => setEditing(true)}
            style={{ flex:1, fontSize:13.5, color: task.completed ? C.textDim : C.textMid,
              cursor:'text', lineHeight:1.5,
              textDecoration: task.completed ? 'line-through' : 'none' }}>
            {task.text}
          </span>}
      <div className="task-acts" style={{ display:'flex', gap:2, flexShrink:0 }}>
        <button onClick={() => setEditing(true)}
          style={{ background:'none', border:'none', color: C.textDim, cursor:'pointer', padding:'3px 4px', borderRadius:5, lineHeight:0 }}>
          <Icon n="edit" size={13}/>
        </button>
        <button onClick={onDelete}
          style={{ background:'none', border:'none', color: C.red, cursor:'pointer', padding:'3px 4px', borderRadius:5, lineHeight:0 }}>
          <Icon n="trash" size={13}/>
        </button>
      </div>
    </div>
  );
}

function Pill({ active: isAct, onClick, children }) {
  return (
    <button onClick={onClick} style={{
      padding:'6px 14px', borderRadius:99, fontSize:12, fontWeight:600, cursor:'pointer',
      border: isAct ? 'none' : `1px solid ${C.border}`,
      background: isAct ? C.accent : C.bgHover,
      color: isAct ? C.bg : C.textMid,
      transition:'all 0.18s',
      boxShadow: isAct ? `0 0 16px ${C.accentSoft}` : 'none',
    }}>{children}</button>
  );
}

function Lbl({ children }) {
  return <p style={{ fontSize:10, fontWeight:700, letterSpacing:'0.12em', color: C.textDim,
    marginBottom:8, textTransform:'uppercase' }}>{children}</p>;
}

// ─────────────────────────────────────────────────────────────────────────────
// APP
// ─────────────────────────────────────────────────────────────────────────────
export default function App() {
  const [checklists,   setChecklists]   = useState([]);
  const [activeId,     setActiveId]     = useState(null);
  const [dbStatus,     setDbStatus]     = useState('loading');
  const [mobileView,   setMobileView]   = useState('lists'); // lists|detail|add
  const [isMobile,     setIsMobile]     = useState(window.innerWidth < 768);
  const [sidebarOpen,  setSidebarOpen]  = useState(true);

  const [showNew,      setShowNew]      = useState(false);
  const [newTitle,     setNewTitle]     = useState('');
  const [mode,         setMode]         = useState('single');
  const [taskInput,    setTaskInput]    = useState('');
  const [bulkInput,    setBulkInput]    = useState('');
  const [aiTopic,      setAiTopic]      = useState('');
  const [aiLoading,    setAiLoading]    = useState(false);
  const [search,       setSearch]       = useState('');
  const [filter,       setFilter]       = useState('all');
  const [editTitle,    setEditTitle]    = useState(false);
  const [titleVal,     setTitleVal]     = useState('');
  const [collapsed,    setCollapsed]    = useState({});
  const [toast,        setToast]        = useState(null);

  const dragFrom   = useRef(null);
  const dragTo     = useRef(null);
  const titleRef   = useRef();
  const newRef     = useRef();

  useEffect(() => {
    const fn = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', fn);
    return () => window.removeEventListener('resize', fn);
  }, []);

  useEffect(() => {
    fetchAllChecklists()
      .then(data => { setChecklists(data); if (data.length) setActiveId(data[0].id); setDbStatus('ready'); })
      .catch(() => setDbStatus('error'));
  }, []);

  useEffect(() => { if (showNew) newRef.current?.focus(); }, [showNew]);
  useEffect(() => { if (editTitle) titleRef.current?.focus(); }, [editTitle]);

  function showToast(msg, type = 'ok') { setToast({ msg, type }); setTimeout(() => setToast(null), 2800); }

  async function withStatus(fn) {
    setDbStatus('saving');
    try { await fn(); setDbStatus('saved'); }
    catch (e) { console.error(e); setDbStatus('error'); showToast('DB error', 'err'); }
  }

  const active = checklists.find(c => c.id === activeId) || null;
  function localUpdate(fn) { setChecklists(p => p.map(c => c.id === activeId ? fn(c) : c)); }

  // ── Checklist ops ─────────────────────────────────────────────────────────
  async function createChecklist(title, tasks = []) {
    const id = uid();
    setChecklists(p => [...p, { id, title, tasks, created_at: ts() }]);
    setActiveId(id);
    setShowNew(false); setNewTitle('');
    if (isMobile) setMobileView('detail');
    await withStatus(async () => {
      await insertChecklist({ id, title });
      if (tasks.length) await insertManyTasks(tasks.map((t, i) => ({
        id: t.id, checklist_id: id, text: t.text, completed: false, section: t.section || null, order_index: i,
      })));
    });
  }

  async function handleDeleteChecklist(id) {
    setChecklists(p => p.filter(c => c.id !== id));
    setActiveId(p => p === id ? null : p);
    if (isMobile) setMobileView('lists');
    await withStatus(() => deleteChecklistById(id));
  }

  async function handleRename(id, title) {
    setChecklists(p => p.map(c => c.id === id ? { ...c, title } : c));
    await withStatus(() => updateChecklistTitle(id, title));
  }

  // ── Task ops ──────────────────────────────────────────────────────────────
  async function addTask(text, section = null) {
    if (!active) return;
    const id = uid(), order_index = active.tasks.length;
    localUpdate(c => ({ ...c, tasks: [...c.tasks, { id, text, completed: false, section, order_index, created_at: ts() }] }));
    await withStatus(() => insertTask({ id, checklist_id: active.id, text, section, order_index }));
  }

  async function addBulk() {
    if (!active) return;
    const items = parseBulk(bulkInput);
    let sec = null, rows = [], off = active.tasks.length;
    items.forEach((item, i) => {
      if (item.type === 'section') sec = item.text;
      else rows.push({ id: uid(), text: item.text, completed: false, section: sec, order_index: off + i, created_at: ts() });
    });
    localUpdate(c => ({ ...c, tasks: [...c.tasks, ...rows] }));
    setBulkInput('');
    showToast(`Added ${rows.length} tasks!`);
    await withStatus(() => insertManyTasks(rows.map(t => ({
      id: t.id, checklist_id: active.id, text: t.text, completed: false, section: t.section || null, order_index: t.order_index,
    }))));
  }

  async function handleToggle(id) {
    const task = active?.tasks.find(t => t.id === id);
    if (!task) return;
    localUpdate(c => ({ ...c, tasks: c.tasks.map(t => t.id===id ? {...t, completed:!t.completed} : t) }));
    await withStatus(() => updateTaskCompleted(id, !task.completed));
  }

  async function handleDelete(id) {
    localUpdate(c => ({ ...c, tasks: c.tasks.filter(t => t.id !== id) }));
    await withStatus(() => deleteTaskById(id));
  }

  async function handleEdit(id, text) {
    localUpdate(c => ({ ...c, tasks: c.tasks.map(t => t.id===id ? {...t,text} : t) }));
    await withStatus(() => updateTaskText(id, text));
  }

  async function onDragEnd() {
    if (!active || dragFrom.current === dragTo.current) return;
    const tasks = [...active.tasks];
    const fi = tasks.findIndex(t => t.id === dragFrom.current);
    const ti = tasks.findIndex(t => t.id === dragTo.current);
    if (fi < 0 || ti < 0) return;
    const [moved] = tasks.splice(fi, 1); tasks.splice(ti, 0, moved);
    localUpdate(c => ({ ...c, tasks }));
    dragFrom.current = dragTo.current = null;
    await withStatus(() => updateTaskOrder(tasks));
  }

  async function handleAI() {
    if (!aiTopic.trim()) return;
    setAiLoading(true);
    try {
      const result = await aiGenerate(aiTopic.trim());
      const tasks = [];
      (result.sections || []).forEach(sec =>
        (sec.tasks || []).forEach(text => tasks.push({ id: uid(), text, completed: false, section: sec.name, created_at: ts() }))
      );
      await createChecklist(result.title || aiTopic, tasks);
      setAiTopic('');
      showToast(`✨ "${result.title}" — ${tasks.length} tasks created!`);
    } catch { showToast('AI failed — try again', 'err'); }
    finally { setAiLoading(false); }
  }

  async function applyTemplate(name) {
    const tasks = TEMPLATES[name].map(text => ({ id: uid(), text, completed: false, section: null, created_at: ts() }));
    await createChecklist(name.replace(/^\S+\s/, ''), tasks);
    showToast('Template applied!');
  }

  async function markAll(completed) {
    localUpdate(c => ({ ...c, tasks: c.tasks.map(t => ({...t, completed})) }));
    await withStatus(async () => { await Promise.all((active?.tasks||[]).map(t => updateTaskCompleted(t.id, completed))); });
  }

  async function deleteCompleted() {
    const ids = (active?.tasks||[]).filter(t => t.completed).map(t => t.id);
    if (!ids.length) return;
    localUpdate(c => ({ ...c, tasks: c.tasks.filter(t => !t.completed) }));
    await withStatus(() => deleteManyTasks(ids));
  }

  function dl(filename, content, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename; a.click();
  }
  function exportMD()   { if(!active) return; dl(`${active.title}.md`, `# ${active.title}\n\n`+active.tasks.map(t=>`- [${t.completed?'x':' '}] ${t.text}`).join('\n'), 'text/markdown'); showToast('Exported!'); }
  function exportJSON()  { if(!active) return; dl(`${active.title}.json`, JSON.stringify(active,null,2), 'application/json'); showToast('Exported JSON!'); }
  function copyText()    { if(!active) return; navigator.clipboard.writeText(`${active.title}\n\n`+active.tasks.map(t=>`${t.completed?'☑':'☐'} ${t.text}`).join('\n')); showToast('Copied!'); }

  // ── Display ───────────────────────────────────────────────────────────────
  const displayTasks = (active?.tasks || []).filter(t => {
    if (filter==='done'    && !t.completed) return false;
    if (filter==='pending' &&  t.completed) return false;
    if (search && !t.text.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const grouped = displayTasks.reduce((acc, t) => {
    const k = t.section || '__';
    (acc[k] = acc[k] || []).push(t); return acc;
  }, {});

  const totalTasks = active?.tasks.length || 0;
  const doneTasks  = active?.tasks.filter(t => t.completed).length || 0;

  const dbDot = { loading: C.textDim, ready: C.green, saving: C.accent, saved: C.green, error: C.red }[dbStatus];
  const dbLbl = { loading:'Connecting', ready:'Live', saving:'Saving…', saved:'Saved', error:'Error' }[dbStatus];

  // ─────────────────────────────────────────────────────────────────────────
  // PANELS
  // ─────────────────────────────────────────────────────────────────────────
  const SidebarPanel = (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden' }}>
      {/* Logo */}
      <div style={{ padding:'20px 16px 14px', borderBottom:`1px solid ${C.border}` }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:16 }}>
          <div style={{ display:'flex', alignItems:'center', gap:9 }}>
            <div style={{ width:30, height:30, borderRadius:9, background: C.accent,
              display:'flex', alignItems:'center', justifyContent:'center',
              boxShadow:`0 0 20px ${C.accentSoft}` }}>
              <Icon n="layers" size={15} color={C.bg}/>
            </div>
            <span style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:800,
              fontSize:18, color: C.text, letterSpacing:'-0.5px' }}>CheckFlow</span>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:5 }}>
            <div style={{ width:6, height:6, borderRadius:99, background: dbDot,
              boxShadow: dbStatus==='saved'||dbStatus==='ready' ? `0 0 6px ${dbDot}` : 'none' }}/>
            <span style={{ fontSize:10.5, color: dbDot, fontWeight:600 }}>{dbLbl}</span>
          </div>
        </div>

        {showNew ? (
          <div style={{ display:'flex', gap:6 }}>
            <input ref={newRef} value={newTitle} onChange={e => setNewTitle(e.target.value)}
              onKeyDown={e => {
                if (e.key==='Enter' && newTitle.trim()) createChecklist(newTitle.trim());
                if (e.key==='Escape') { setShowNew(false); setNewTitle(''); }
              }}
              placeholder="Checklist name…"
              style={{ flex:1, background: C.bgHover, border:`1px solid ${C.borderHi}`,
                borderRadius:8, padding:'8px 11px', fontSize:13, color: C.text, outline:'none' }}/>
            <button onClick={() => newTitle.trim() && createChecklist(newTitle.trim())}
              style={{ background: C.accent, border:'none', borderRadius:8, padding:'8px 11px',
                cursor:'pointer', lineHeight:0 }}>
              <Icon n="plus" size={15} color={C.bg}/>
            </button>
            <button onClick={() => { setShowNew(false); setNewTitle(''); }}
              style={{ background: C.bgHover, border:`1px solid ${C.border}`, borderRadius:8,
                padding:'8px', color: C.textDim, cursor:'pointer', lineHeight:0 }}>
              <Icon n="x" size={13}/>
            </button>
          </div>
        ) : (
          <button onClick={() => setShowNew(true)} className="new-cl-btn" style={{
            width:'100%', padding:'9px 12px', background:'transparent',
            border:`1.5px dashed ${C.borderHi}`, borderRadius:9, color: C.textDim,
            cursor:'pointer', fontSize:13, display:'flex', alignItems:'center', gap:8,
            transition:'all 0.15s',
          }}>
            <Icon n="plus" size={14}/> New checklist
          </button>
        )}
      </div>

      {/* Checklist items */}
      <div style={{ flex:1, overflowY:'auto', padding:'8px 8px' }}>
        {dbStatus === 'loading' && (
          <div style={{ padding:'28px', textAlign:'center', color: C.textDim, fontSize:12 }}>Loading…</div>
        )}
        {checklists.length === 0 && dbStatus !== 'loading' && (
          <div style={{ padding:'28px 14px', textAlign:'center', color: C.textDim, fontSize:12, lineHeight:1.9 }}>
            No lists yet.<br/>Create one above or use a template below.
          </div>
        )}
        {checklists.map(cl => {
          const done = cl.tasks.filter(t => t.completed).length;
          const total = cl.tasks.length;
          const isAct = cl.id === activeId;
          const pct = total ? Math.round((done/total)*100) : 0;
          return (
            <div key={cl.id} className="cl-row" onClick={() => { setActiveId(cl.id); if(isMobile) setMobileView('detail'); }}
              style={{ padding:'11px 12px', borderRadius:10, marginBottom:3, cursor:'pointer',
                background: isAct ? C.bgActive : 'transparent',
                border:`1px solid ${isAct ? C.borderHi : 'transparent'}`,
                transition:'all 0.15s' }}>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom: total ? 6 : 0 }}>
                <span style={{ fontSize:13.5, fontWeight: isAct ? 600 : 400,
                  color: isAct ? C.text : C.textMid, flex:1,
                  overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                  {cl.title}
                </span>
                <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                  {total > 0 && <span style={{ fontSize:10, color: pct===100 ? C.green : C.textDim, fontWeight:600 }}>{pct}%</span>}
                  <button className="del-cl" onClick={e => { e.stopPropagation(); handleDeleteChecklist(cl.id); }}
                    style={{ background:'none', border:'none', color: C.red, cursor:'pointer', padding:2, lineHeight:0, opacity:0 }}>
                    <Icon n="trash" size={12}/>
                  </button>
                </div>
              </div>
              {total > 0 && (
                <div style={{ background: C.border, borderRadius:99, height:2 }}>
                  <div style={{ width:`${pct}%`, height:'100%', borderRadius:99,
                    background: pct===100 ? C.green : isAct ? C.accent : C.textDim, transition:'width 0.4s' }}/>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Template chips */}
      <div style={{ padding:'10px 10px', borderTop:`1px solid ${C.border}` }}>
        <p style={{ fontSize:10, color: C.textDim, fontWeight:700, letterSpacing:'0.1em', marginBottom:7 }}>TEMPLATES</p>
        <div style={{ display:'flex', flexWrap:'wrap', gap:5 }}>
          {Object.keys(TEMPLATES).map(name => (
            <button key={name} onClick={() => applyTemplate(name)} className="chip" style={{
              padding:'4px 10px', borderRadius:99, fontSize:11, cursor:'pointer',
              background: C.bgHover, border:`1px solid ${C.border}`, color: C.textMid, transition:'all 0.15s',
            }}>{name.split(' ').slice(1).join(' ')}</button>
          ))}
        </div>
      </div>
    </div>
  );

  const AddPanel = (
    <div style={{ height:'100%', overflowY:'auto', padding:'16px' }}>
      <div style={{ display:'flex', gap:6, marginBottom:18, flexWrap:'wrap' }}>
        {[['single','Single'],['bulk','Bulk'],['ai','✨ AI'],['template','Templates']].map(([m,lbl]) => (
          <Pill key={m} active={mode===m} onClick={() => setMode(m)}>{lbl}</Pill>
        ))}
      </div>

      {mode === 'single' && <>
        <Lbl>Add Task</Lbl>
        <textarea value={taskInput} onChange={e => setTaskInput(e.target.value)}
          onKeyDown={e => { if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(taskInput.trim()){addTask(taskInput.trim());setTaskInput('');}}}}
          placeholder="What needs to be done? (Enter to add)" rows={3} style={S.ta}/>
        <button onClick={() => { if(taskInput.trim()){addTask(taskInput.trim());setTaskInput('');}}} style={S.btn}>
          <Icon n="plus" size={14} color={C.bg}/> Add Task
        </button>
      </>}

      {mode === 'bulk' && <>
        <Lbl>Bulk Import</Lbl>
        <p style={{ fontSize:12, color: C.textDim, marginBottom:10, lineHeight:1.7 }}>
          Paste numbered, bulleted or plain lines. End a line with{' '}
          <code style={{ color: C.accent, background: C.bgHover, padding:'1px 5px', borderRadius:4 }}>:</code>{' '}
          to create a section.
        </p>
        <textarea value={bulkInput} onChange={e => setBulkInput(e.target.value)}
          placeholder={'Setup:\n1. Install Node\n2. Configure DB\n\nDeploy:\n- Build app'}
          rows={9} style={{...S.ta, fontFamily:'monospace', fontSize:12}}/>
        <button onClick={addBulk} style={S.btn} disabled={!bulkInput.trim()}>
          <Icon n="list" size={14} color={C.bg}/> Parse &amp; Add All
        </button>
      </>}

      {mode === 'ai' && <>
        <Lbl>AI Generator</Lbl>
        <p style={{ fontSize:12, color: C.textDim, marginBottom:10, lineHeight:1.7 }}>
          Describe your goal — AI builds a full structured checklist instantly.
        </p>
        <textarea value={aiTopic} onChange={e => setAiTopic(e.target.value)}
          placeholder="e.g. Launch a SaaS startup, plan a product sprint…"
          rows={4} style={S.ta}/>
        <button onClick={handleAI} disabled={aiLoading||!aiTopic.trim()} style={{
          ...S.btn,
          background: aiLoading ? C.bgHover : `linear-gradient(135deg,${C.accent},#fb923c)`,
          opacity: !aiTopic.trim()&&!aiLoading ? 0.4 : 1,
          color: aiLoading ? C.textMid : C.bg,
          boxShadow: aiLoading ? 'none' : `0 4px 20px ${C.accentSoft}`,
        }}>
          {aiLoading
            ? <><span style={{display:'inline-block',animation:'spin 1s linear infinite'}}>✦</span> Generating…</>
            : <><Icon n="sparkles" size={14} color={C.bg}/> Generate with AI</>}
        </button>
      </>}

      {mode === 'template' && <>
        <Lbl>Starter Templates</Lbl>
        {Object.entries(TEMPLATES).map(([name, tasks]) => (
          <button key={name} onClick={() => applyTemplate(name)} className="tmpl-row" style={{
            display:'flex', justifyContent:'space-between', alignItems:'center',
            padding:'12px 14px', borderRadius:10, cursor:'pointer', width:'100%',
            background: C.bgCard, border:`1px solid ${C.border}`,
            color: C.textMid, fontSize:13, transition:'all 0.15s', marginBottom:6,
          }}>
            <span>{name}</span>
            <span style={{ fontSize:11, color: C.textDim }}>{tasks.length} →</span>
          </button>
        ))}
      </>}

      {active && active.tasks.length > 0 && (
        <div style={{ marginTop:20, paddingTop:16, borderTop:`1px solid ${C.border}` }}>
          <Lbl>Quick Actions</Lbl>
          <button onClick={() => markAll(true)}    style={S.ghost}>✓ Mark all complete</button>
          <button onClick={() => markAll(false)}   style={{...S.ghost,marginTop:5}}>○ Clear all checks</button>
          <button onClick={deleteCompleted}        style={{...S.ghost,marginTop:5,color:C.red}}>
            <Icon n="trash" size={13}/> Delete completed ({doneTasks})
          </button>
        </div>
      )}
    </div>
  );

  const DetailView = (
    <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      {/* Topbar */}
      <div style={{ padding:'13px 16px', borderBottom:`1px solid ${C.border}`,
        display:'flex', alignItems:'center', gap:10, flexShrink:0 }}>
        {isMobile ? (
          <button onClick={() => setMobileView('lists')}
            style={{ background:'none', border:'none', color: C.textDim, cursor:'pointer', lineHeight:0, padding:'4px' }}>
            <Icon n="chevL" size={20}/>
          </button>
        ) : !sidebarOpen ? (
          <button onClick={() => setSidebarOpen(true)}
            style={{ background:'none', border:'none', color: C.textDim, cursor:'pointer', lineHeight:0, padding:'4px' }}>
            <Icon n="menu" size={18}/>
          </button>
        ) : null}

        {editTitle
          ? <input ref={titleRef} value={titleVal}
              onChange={e => setTitleVal(e.target.value)}
              onBlur={() => { handleRename(activeId, titleVal); setEditTitle(false); }}
              onKeyDown={e => { if(e.key==='Enter'){handleRename(activeId,titleVal);setEditTitle(false);} }}
              style={{ flex:1, fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:700,
                fontSize: isMobile ? 16 : 19, background:'transparent', border:'none',
                borderBottom:`2px solid ${C.accent}`, outline:'none', color: C.text, minWidth:0 }}/>
          : <h1 onDoubleClick={() => { setTitleVal(active?.title||''); setEditTitle(true); }}
              style={{ flex:1, fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:700,
                fontSize: isMobile ? 16 : 19, color: C.text, cursor:'text', letterSpacing:'-0.3px',
                display:'flex', alignItems:'center', gap:8, overflow:'hidden',
                textOverflow:'ellipsis', whiteSpace:'nowrap', minWidth:0 }}>
              {active?.title||'Untitled'}
              <Icon n="edit" size={13} color={C.textDim} style={{ flexShrink:0 }}/>
            </h1>}

        <div style={{ display:'flex', gap:5, flexShrink:0 }}>
          <button onClick={copyText}   style={S.ib} title="Copy">   <Icon n="copy"     size={14}/></button>
          <button onClick={exportMD}   style={S.ib} title="Markdown"><Icon n="download" size={14}/></button>
          <button onClick={exportJSON} style={S.ib} title="JSON">   <Icon n="json"     size={14}/></button>
        </div>

        {isMobile && (
          <button onClick={() => setMobileView('add')} style={{
            background: C.accent, border:'none', borderRadius:8, padding:'7px 12px',
            color: C.bg, cursor:'pointer', fontSize:12, fontWeight:700,
            display:'flex', alignItems:'center', gap:5, flexShrink:0,
          }}>
            <Icon n="plus" size={13} color={C.bg}/> Add
          </button>
        )}
      </div>

      {/* Progress */}
      <div style={{ margin:'12px 16px 0', padding:'14px 16px', background: C.bgCard,
        borderRadius:12, border:`1px solid ${C.border}`, display:'flex', alignItems:'center', gap:14, flexShrink:0 }}>
        <ProgressRing done={doneTasks} total={totalTasks}/>
        <div style={{ flex:1, minWidth:0 }}>
          <ProgressBar done={doneTasks} total={totalTasks}/>
          {doneTasks===totalTasks && totalTasks>0 && (
            <p style={{ marginTop:6, fontSize:12, color: C.green, fontWeight:700 }}>🎉 All done!</p>
          )}
        </div>
      </div>

      {/* Search + filter */}
      <div style={{ padding:'10px 16px', display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', flexShrink:0 }}>
        <div style={{ flex:1, minWidth:120, position:'relative' }}>
          <span style={{ position:'absolute', left:9, top:'50%', transform:'translateY(-50%)',
            color: C.textDim, lineHeight:0, pointerEvents:'none' }}>
            <Icon n="search" size={13}/>
          </span>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…"
            style={{ width:'100%', background: C.bgCard, border:`1px solid ${C.border}`,
              borderRadius:8, padding:'7px 10px 7px 30px', fontSize:12.5, color: C.text, outline:'none' }}/>
        </div>
        <div style={{ display:'flex', gap:5 }}>
          {['all','pending','done'].map(f => (
            <Pill key={f} active={filter===f} onClick={() => setFilter(f)}>
              {f.charAt(0).toUpperCase()+f.slice(1)}
            </Pill>
          ))}
        </div>
      </div>

      {/* Tasks */}
      <div style={{ flex:1, overflowY:'auto', padding:'2px 16px 16px' }}>
        {Object.entries(grouped).map(([sec, tasks]) => (
          <div key={sec} style={{ marginBottom:12 }}>
            {sec !== '__' && (
              <button onClick={() => setCollapsed(p => ({...p,[sec]:!p[sec]}))} style={{
                display:'flex', alignItems:'center', gap:6, background:'none', border:'none',
                cursor:'pointer', color: C.accent, fontSize:11, fontWeight:700,
                letterSpacing:'0.08em', textTransform:'uppercase', marginBottom:6,
              }}>
                <Icon n={collapsed[sec]?'chevR':'chevD'} size={11} color={C.accent}/>
                {sec}
                <span style={{ color: C.textDim, fontWeight:400, textTransform:'none' }}>({tasks.length})</span>
              </button>
            )}
            {!collapsed[sec] && tasks.map(task => (
              <TaskRow key={task.id} task={task}
                onToggle   ={() => handleToggle(task.id)}
                onDelete   ={() => handleDelete(task.id)}
                onEdit     ={(v) => handleEdit(task.id, v)}
                onDragStart={() => { dragFrom.current = task.id; }}
                onDragEnter={() => { dragTo.current   = task.id; }}
                onDragEnd  ={onDragEnd}
              />
            ))}
          </div>
        ))}
        {displayTasks.length === 0 && (
          <div style={{ textAlign:'center', padding:'48px 20px', color: C.textDim, fontSize:13 }}>
            {active?.tasks.length===0
              ? isMobile ? 'Tap "+ Add" above to add tasks' : 'Add tasks using the panel →'
              : 'No tasks match your filter.'}
          </div>
        )}
      </div>
    </div>
  );

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div style={{ display:'flex', height:'100vh', background: C.bg, color: C.text,
      fontFamily:"'Instrument Sans', system-ui, sans-serif", overflow:'hidden' }}>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Instrument+Sans:wght@400;500;600;700&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:3px}::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${C.border};border-radius:99px}
        input::placeholder,textarea::placeholder{color:${C.textFaint}}
        textarea{resize:none}button{font-family:inherit}
        .task-row:hover{background:${C.bgHover}!important;border-color:${C.borderHi}!important}
        .task-row .task-acts{opacity:0;transition:opacity 0.15s}
        .task-row:hover .task-acts{opacity:1}
        .cl-row:hover{background:${C.bgHover}!important;border-color:${C.border}!important}
        .cl-row:hover .del-cl{opacity:0.65!important}
        .chip:hover,.new-cl-btn:hover{background:${C.bgActive}!important;border-color:${C.borderHi}!important;color:${C.text}!important}
        .tmpl-row:hover{background:${C.bgHover}!important;border-color:${C.borderHi}!important;color:${C.text}!important}
        @keyframes fi{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}
        @keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
        .fade{animation:fi 0.22s ease}
      `}</style>

      {/* Toast */}
      {toast && (
        <div className="fade" style={{
          position:'fixed', top:16, right:16, zIndex:9999, padding:'10px 16px',
          borderRadius:10, fontSize:13, fontWeight:700,
          background: toast.type==='err' ? C.red : C.green,
          color: C.bg, boxShadow:'0 8px 30px rgba(0,0,0,0.5)',
        }}>{toast.msg}</div>
      )}

      {/* ══ DESKTOP ══ */}
      {!isMobile && (
        <>
          {sidebarOpen && (
            <div style={{ width:258, minWidth:258, background: C.bgCard,
              borderRight:`1px solid ${C.border}`, overflow:'hidden',
              display:'flex', flexDirection:'column', position:'relative' }}>
              {SidebarPanel}
              <button onClick={() => setSidebarOpen(false)} style={{
                position:'absolute', right:-1, top:22, zIndex:10,
                background: C.bgCard, border:`1px solid ${C.border}`,
                borderRadius:'0 6px 6px 0', padding:'6px 4px', color: C.textDim, cursor:'pointer', lineHeight:0,
              }}>
                <Icon n="chevL" size={13}/>
              </button>
            </div>
          )}

          <div style={{ flex:1, display:'flex', overflow:'hidden' }}>
            {active ? (
              <>
                {DetailView}
                <div style={{ width:285, minWidth:285, background: C.bgCard,
                  borderLeft:`1px solid ${C.border}`, overflow:'hidden', display:'flex', flexDirection:'column' }}>
                  {AddPanel}
                </div>
              </>
            ) : (
              // Empty state
              <div style={{ flex:1, display:'flex', flexDirection:'column',
                alignItems:'center', justifyContent:'center', gap:18, padding:32 }}>
                <div style={{ width:68, height:68, borderRadius:20, background: C.bgCard,
                  border:`1px solid ${C.border}`, display:'flex', alignItems:'center', justifyContent:'center',
                  boxShadow:`0 0 40px ${C.accentSoft}` }}>
                  <Icon n="layers" size={30} color={C.accent}/>
                </div>
                <div style={{ textAlign:'center' }}>
                  <h2 style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:800,
                    fontSize:26, color: C.text, marginBottom:8, letterSpacing:'-0.5px' }}>CheckFlow</h2>
                  <p style={{ color: C.textDim, fontSize:13.5, lineHeight:1.9 }}>
                    {dbStatus==='loading' ? 'Connecting to database…' : 'Select a list or start fresh below'}
                  </p>
                </div>
                {dbStatus !== 'loading' && (
                  <>
                    <button onClick={() => { setShowNew(true); setSidebarOpen(true); }} style={{
                      padding:'11px 24px', background: C.accent, border:'none', borderRadius:10,
                      color: C.bg, fontWeight:700, fontSize:13.5, cursor:'pointer',
                      boxShadow:`0 0 24px ${C.accentSoft}`,
                    }}>+ Create checklist</button>
                    <div style={{ display:'flex', flexWrap:'wrap', gap:8, justifyContent:'center', maxWidth:380 }}>
                      {Object.keys(TEMPLATES).map(t => (
                        <button key={t} onClick={() => applyTemplate(t)} className="chip" style={{
                          padding:'6px 14px', borderRadius:99, fontSize:12, cursor:'pointer',
                          background: C.bgCard, border:`1px solid ${C.border}`,
                          color: C.textMid, transition:'all 0.15s',
                        }}>{t}</button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* ══ MOBILE ══ */}
      {isMobile && (
        <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
          {mobileView === 'lists' && (
            <div style={{ flex:1, background: C.bgCard, display:'flex', flexDirection:'column', overflow:'hidden' }}>
              {SidebarPanel}
            </div>
          )}
          {mobileView === 'detail' && active && (
            <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
              {DetailView}
            </div>
          )}
          {mobileView === 'add' && active && (
            <div style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden', background: C.bgCard }}>
              <div style={{ padding:'14px 16px', borderBottom:`1px solid ${C.border}`,
                display:'flex', alignItems:'center', gap:10 }}>
                <button onClick={() => setMobileView('detail')}
                  style={{ background:'none', border:'none', color: C.textDim, cursor:'pointer', lineHeight:0 }}>
                  <Icon n="chevL" size={20}/>
                </button>
                <span style={{ fontFamily:"'Bricolage Grotesque',sans-serif", fontWeight:700,
                  fontSize:16, color: C.text }}>Add to "{active.title}"</span>
              </div>
              <div style={{ flex:1, overflowY:'auto' }}>{AddPanel}</div>
            </div>
          )}

          {/* Bottom nav — show when a checklist is active */}
          {active && (
            <div style={{ display:'flex', borderTop:`1px solid ${C.border}`,
              background: C.bgCard, paddingBottom:'env(safe-area-inset-bottom,0px)' }}>
              {[['lists','layers','Lists'],['detail','list','Tasks'],['add','plus','Add']].map(([v,ic,lb]) => (
                <button key={v} onClick={() => setMobileView(v)} style={{
                  flex:1, padding:'11px 4px 9px', background:'none', border:'none',
                  display:'flex', flexDirection:'column', alignItems:'center', gap:3,
                  color: mobileView===v ? C.accent : C.textDim, cursor:'pointer', transition:'color 0.15s',
                }}>
                  <Icon n={ic} size={19} color={mobileView===v ? C.accent : C.textDim}/>
                  <span style={{ fontSize:10, fontWeight:600 }}>{lb}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARED STYLES
// ─────────────────────────────────────────────────────────────────────────────
const S = {
  btn: {
    width:'100%', padding:'11px 16px', background: C.accent, border:'none', borderRadius:10,
    color: C.bg, fontWeight:700, fontSize:13, cursor:'pointer',
    display:'flex', alignItems:'center', justifyContent:'center', gap:7,
    transition:'opacity 0.15s', boxShadow:`0 4px 20px ${C.accentSoft}`,
  },
  ghost: {
    width:'100%', padding:'9px 12px', background:'transparent',
    border:`1px solid ${C.border}`, borderRadius:8, color: C.textMid,
    fontSize:12, cursor:'pointer', display:'flex', alignItems:'center', gap:7,
    transition:'all 0.15s',
  },
  ib: {
    background: C.bgHover, border:`1px solid ${C.border}`, borderRadius:7,
    padding:'6px 8px', color: C.textDim, cursor:'pointer',
    display:'flex', alignItems:'center', lineHeight:0, transition:'all 0.15s',
  },
  ta: {
    width:'100%', background: C.bgHover, border:`1px solid ${C.border}`,
    borderRadius:10, padding:'10px 12px', fontSize:13, color: C.text,
    outline:'none', marginBottom:10, display:'block', lineHeight:1.6,
  },
};
